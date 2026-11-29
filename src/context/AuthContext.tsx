import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, ensureAuthPersistence, formatUserFriendlyError, googleProvider } from '../lib/firebase';
import {
  clearClientSessionCaches,
  getOrCreateCurrentUser,
  linkYouTubeChannelInFirestore,
  PRIMARY_ADMIN_EMAIL,
  subscribeToCurrentUserProfile,
  syncLinkedYouTubeProfileInFirestore,
  updateCurrentUserProfile,
  type ProfileCustomizationPayload,
} from '../lib/firebaseBackend';
import type { AppPage, AppUser } from '../types/app';

export type ProfileCustomizationInput = ProfileCustomizationPayload;

const SESSION_CACHE_KEY = 'sct_session_user_v1';
const ACTIVE_PAGE_KEY = 'sct_active_page_v1';

interface CachedSessionPayload {
  uid: string;
  user: AppUser;
  savedAt: number;
}

function normalizeUserAdminRole(user: AppUser): AppUser {
  const email = (user.email || '').toLowerCase().trim();
  const role = email === PRIMARY_ADMIN_EMAIL ? 'admin' : 'member';
  return user.role === role ? user : { ...user, role };
}

function readCachedSession(): CachedSessionPayload | null {
  try {
    const raw =
      window.sessionStorage.getItem(SESSION_CACHE_KEY) ||
      window.localStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedSessionPayload>;
    if (!parsed?.uid || !parsed?.user?.id || parsed.user.id !== parsed.uid) {
      return null;
    }
    const normalizedUser = normalizeUserAdminRole(parsed.user as AppUser);
    return {
      uid: parsed.uid,
      user: normalizedUser,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function writeCachedSession(rawUser: AppUser): void {
  const user = normalizeUserAdminRole(rawUser);
  const payload: CachedSessionPayload = {
    uid: user.id,
    user,
    savedAt: Date.now(),
  };
  const serialized = JSON.stringify(payload);
  try {
    window.sessionStorage.setItem(SESSION_CACHE_KEY, serialized);
  } catch {
    // Storage may be restricted in private mode
  }
  try {
    window.localStorage.setItem(SESSION_CACHE_KEY, serialized);
  } catch {
    // Storage may be restricted in private mode
  }
}

function clearCachedSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
  try {
    window.localStorage.removeItem(SESSION_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function buildFallbackSessionUser(fbUser: FirebaseUser): AppUser {
  const email = (fbUser.email || '').toLowerCase();
  const fullName = fbUser.displayName?.trim() || email.split('@')[0] || 'Member';
  const nowIso = new Date().toISOString();
  return {
    id: fbUser.uid,
    fullName,
    email,
    photoUrl: fbUser.photoURL || '',
    rollNumber: '',
    registerNumber: '',
    status: 'approved',
    role: 'member',
    points: 0,
    bio: '',
    gamingHandle: '',
    favoriteGame: '',
    squadTag: '',
    discordTag: '',
    cardTheme: 'black',
    accentColor: 'red',
    avatarFrame: 'none',
    showHandlePublic: true,
    showGamePublic: true,
    registeredAt: nowIso,
    createdAt: nowIso,
  };
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  user: AppUser | null;
  loading: boolean;
  authBusy: boolean;
  authError: string | null;
  popupBlocked: boolean;
  needsYouTubePrompt: boolean;
  dismissYouTubePrompt: () => void;
  clearAuthError: () => void;
  signInWithGoogle: (onNavigate?: (page: AppPage) => void) => Promise<void>;
  signInWithGoogleRedirect: () => Promise<void>;
  linkYouTubeChannel: (channelInput: string) => Promise<{ connected: boolean; message?: string }>;
  syncYouTubeProfile: () => Promise<{ connected: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<AppUser | null>;
  updateProfile: (input: ProfileCustomizationInput) => Promise<AppUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  onAutoRouteAfterLogin,
}: {
  children: React.ReactNode;
  onAutoRouteAfterLogin: (user: AppUser) => void;
}) {
  const initialCached = readCachedSession();
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [user, setUser] = useState<AppUser | null>(initialCached?.user ?? null);
  const [loading, setLoading] = useState<boolean>(!initialCached?.user);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [needsYouTubePrompt, setNeedsYouTubePrompt] = useState(false);

  const profileFetchInFlightRef = useRef<Promise<AppUser | null> | null>(null);
  const fetchSeqRef = useRef(0);
  const authReadyRef = useRef(false);
  const manualSignOutRef = useRef(false);
  const nullConfirmTimerRef = useRef<number | null>(null);
  const autoRouteRef = useRef(onAutoRouteAfterLogin);
  autoRouteRef.current = onAutoRouteAfterLogin;

  const userRef = useRef<AppUser | null>(user);
  userRef.current = user;

  const commitUser = useCallback((nextUser: AppUser | null) => {
    userRef.current = nextUser;
    setUser(nextUser);
    if (nextUser) {
      writeCachedSession(nextUser);
    } else {
      clearCachedSession();
    }
  }, []);

  const loadFirebaseUser = useCallback(
    async (forceNew = false): Promise<AppUser | null> => {
      await auth.authStateReady();
      const currentFb = auth.currentUser;
      if (!currentFb) {
        return null;
      }
      if (!forceNew && profileFetchInFlightRef.current) {
        return profileFetchInFlightRef.current;
      }

      const seq = ++fetchSeqRef.current;
      const task = (async (): Promise<AppUser | null> => {
        try {
          let loaded: AppUser;
          try {
            loaded = await getOrCreateCurrentUser();
          } catch (firstErr) {
            // Retry once after a short backoff in case Firestore or token is still warming up
            await new Promise((resolve) => setTimeout(resolve, 650));
            if (!auth.currentUser || auth.currentUser.uid !== currentFb.uid) {
              throw firstErr;
            }
            loaded = await getOrCreateCurrentUser();
          }
          commitUser(loaded);
          setAuthError(null);
          return loaded;
        } catch (err) {
          // Never auto-sign-out an authenticated Firebase user on transient Firestore errors
          const cached = readCachedSession();
          if (cached && cached.uid === currentFb.uid) {
            setUser(cached.user);
            return cached.user;
          }
          const fallback = buildFallbackSessionUser(currentFb);
          setUser((prev) => (prev && prev.id === currentFb.uid ? prev : fallback));
          throw err;
        } finally {
          if (fetchSeqRef.current === seq) {
            profileFetchInFlightRef.current = null;
          }
        }
      })();

      profileFetchInFlightRef.current = task;
      return task;
    },
    [commitUser]
  );

  // Unified session bootstrap: configure persistence, settle redirect & authStateReady, then track live session
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    const clearPendingNullCheck = () => {
      if (nullConfirmTimerRef.current !== null) {
        window.clearTimeout(nullConfirmTimerRef.current);
        nullConfirmTimerRef.current = null;
      }
    };

    const handleAuthenticatedUser = async (fbUser: FirebaseUser) => {
      clearPendingNullCheck();
      manualSignOutRef.current = false;
      setFirebaseUser(fbUser);

      // Immediately restore matching cached session profile so UI never flashes logged out
      const cached = readCachedSession();
      if (cached && cached.uid === fbUser.uid) {
        setUser((prev) => prev || cached.user);
      }

      try {
        await loadFirebaseUser();
      } catch (err) {
        if (active) {
          setAuthError(
            formatUserFriendlyError(
              err,
              'Reconnecting your Firebase session — your login is still active.'
            )
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    const initSession = async () => {
      // Check for any returning redirect login and wait for Firebase to hydrate existing session first
      let redirectedUser: FirebaseUser | null = null;
      try {
        const redirectResult = await getRedirectResult(auth);
        if (redirectResult?.user) {
          redirectedUser = redirectResult.user;
        }
      } catch (err: any) {
        if (active && err?.code === 'auth/unauthorized-domain') {
          setAuthError(
            'This domain is not yet added under Firebase Authentication → Settings → Authorized domains.'
          );
        }
      }

      await auth.authStateReady();
      if (!active) return;

      // Ensure session persistence is locked to browser storage (localStorage -> sessionStorage)
      await ensureAuthPersistence();
      if (!active) return;

      authReadyRef.current = true;

      if (redirectedUser) {
        try {
          const loadedUser = await loadFirebaseUser(false);
          if (active && loadedUser) {
            autoRouteRef.current(loadedUser);
          }
        } catch {
          // Handled inside loadFirebaseUser
        }
      }

      unsubscribe = onAuthStateChanged(auth, (fbUser) => {
        if (!active) return;

        if (fbUser) {
          void handleAuthenticatedUser(fbUser);
          return;
        }

        // Ignore transient null events until Firebase confirms session is genuinely signed out
        if (manualSignOutRef.current) {
          clearPendingNullCheck();
          setFirebaseUser(null);
          commitUser(null);
          setNeedsYouTubePrompt(false);
          setLoading(false);
          return;
        }

        clearPendingNullCheck();
        nullConfirmTimerRef.current = window.setTimeout(() => {
          nullConfirmTimerRef.current = null;
          if (!active) return;
          if (auth.currentUser) {
            void handleAuthenticatedUser(auth.currentUser);
            return;
          }
          if (authReadyRef.current) {
            setFirebaseUser(null);
            commitUser(null);
            setNeedsYouTubePrompt(false);
            setLoading(false);
          }
        }, 250);
      });
    };

    void initSession();

    // Keep long-running livestream sessions alive by quietly refreshing the ID token on focus / online / interval
    const refreshSessionToken = () => {
      const current = auth.currentUser;
      if (!current) return;
      void current.getIdToken(false).catch(() => {
        // Non-fatal; Firebase SDK retries automatically when back online
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshSessionToken();
      }
    };

    window.addEventListener('online', refreshSessionToken);
    window.addEventListener('focus', refreshSessionToken);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    const keepAliveTimer = window.setInterval(refreshSessionToken, 40 * 60 * 1000);

    return () => {
      active = false;
      clearPendingNullCheck();
      window.removeEventListener('online', refreshSessionToken);
      window.removeEventListener('focus', refreshSessionToken);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.clearInterval(keepAliveTimer);
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [commitUser, loadFirebaseUser]);

  // Real-time Firestore listener for current user profile so points, status, and YouTube updates sync instantly
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) return;
    return subscribeToCurrentUserProfile(uid, (liveUser) => {
      commitUser(liveUser);
    });
  }, [firebaseUser?.uid, commitUser]);

  const signInWithGoogleRedirect = useCallback(async () => {
    setAuthError(null);
    setPopupBlocked(false);
    setAuthBusy(true);
    manualSignOutRef.current = false;
    try {
      await ensureAuthPersistence();
      await signInWithRedirect(auth, googleProvider);
    } catch (err: any) {
      setAuthBusy(false);
      setAuthError(err instanceof Error ? err.message : 'Firebase redirect sign-in failed.');
    }
  }, []);

  const signInWithGoogle = useCallback(
    async (onNavigate?: (page: AppPage) => void) => {
      setAuthError(null);
      setPopupBlocked(false);
      setAuthBusy(true);
      manualSignOutRef.current = false;
      try {
        await ensureAuthPersistence();
        await signInWithPopup(auth, googleProvider);
        const loadedUser = await loadFirebaseUser(false);
        if (loadedUser) {
          if (onNavigate) {
            onNavigate('dashboard');
          } else {
            autoRouteRef.current(loadedUser);
          }
        }
      } catch (err: any) {
        if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
          setAuthError('Sign-in popup was closed before completing. Click Try Again to sign in.');
        } else if (
          err?.code === 'auth/popup-blocked' ||
          err?.code === 'auth/operation-not-supported-in-this-environment'
        ) {
          setPopupBlocked(true);
          setAuthError('Your browser blocked the sign-in pop-up. Allow pop-ups or use Redirect Login.');
        } else if (err?.code === 'auth/unauthorized-domain') {
          setAuthError(
            'This domain is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.'
          );
        } else {
          setAuthError(formatUserFriendlyError(err, 'Firebase sign-in failed. Please try again.'));
        }
      } finally {
        setAuthBusy(false);
      }
    },
    [loadFirebaseUser]
  );

  const linkYouTubeChannel = useCallback(
    async (channelInput: string) => {
      setAuthError(null);
      setAuthBusy(true);
      try {
        const res = await linkYouTubeChannelInFirestore(channelInput);
        commitUser(res.user);
        if (res.connected) {
          setNeedsYouTubePrompt(false);
        }
        return { connected: res.connected, message: res.message };
      } catch (err) {
        return {
          connected: false,
          message: formatUserFriendlyError(err, 'Unable to link YouTube channel.'),
        };
      } finally {
        setAuthBusy(false);
      }
    },
    [commitUser]
  );

  const syncYouTubeProfile = useCallback(async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await syncLinkedYouTubeProfileInFirestore();
      commitUser(res.user);
      return { connected: res.connected, message: res.message };
    } catch (err) {
      return {
        connected: false,
        message: formatUserFriendlyError(err, 'Unable to sync profile from YouTube.'),
      };
    } finally {
      setAuthBusy(false);
    }
  }, [commitUser]);

  const logout = useCallback(async () => {
    manualSignOutRef.current = true;
    setNeedsYouTubePrompt(false);
    setAuthError(null);
    clearCachedSession();
    clearClientSessionCaches();
    try {
      window.sessionStorage.removeItem(ACTIVE_PAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    await signOut(auth);
    setFirebaseUser(null);
    userRef.current = null;
    setUser(null);
  }, []);

  const updateProfile = useCallback(
    async (input: ProfileCustomizationInput): Promise<AppUser> => {
      const prevUser = userRef.current;
      if (prevUser && input.fullName.trim()) {
        commitUser({
          ...prevUser,
          fullName: input.fullName.trim().slice(0, 120),
          photoUrl: input.photoUrl.trim(),
          gamingHandle: input.gamingHandle.trim(),
          bio: input.bio.trim(),
          favoriteGame: input.favoriteGame.trim(),
          squadTag: input.squadTag.trim(),
          discordTag: input.discordTag.trim(),
          cardTheme: input.cardTheme,
          accentColor: input.accentColor,
          avatarFrame: input.avatarFrame,
          avatarShape: input.avatarShape ?? prevUser.avatarShape,
          fontStyle: input.fontStyle ?? prevUser.fontStyle,
          customFontName: input.customFontName ?? prevUser.customFontName,
          bannerUrl: input.bannerUrl ?? prevUser.bannerUrl,
          bannerPreset: input.bannerPreset ?? prevUser.bannerPreset,
          cardAnimation: input.cardAnimation ?? prevUser.cardAnimation,
          customAnimationUrl: input.customAnimationUrl ?? prevUser.customAnimationUrl,
          animationOpacity: input.animationOpacity ?? prevUser.animationOpacity,
          nameEffect: input.nameEffect ?? prevUser.nameEffect,
          statusMood: input.statusMood ?? prevUser.statusMood,
          showHandlePublic: input.showHandlePublic,
          showGamePublic: input.showGamePublic,
        });
      }
      try {
        const res = await updateCurrentUserProfile(input);
        commitUser(res.user);
        return res.user;
      } catch (err) {
        if (prevUser) {
          commitUser(prevUser);
        }
        throw new Error(formatUserFriendlyError(err, 'Could not save profile changes.'));
      }
    },
    [commitUser]
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        user,
        loading,
        authBusy,
        authError,
        popupBlocked,
        needsYouTubePrompt,
        dismissYouTubePrompt: () => setNeedsYouTubePrompt(false),
        clearAuthError: () => {
          setAuthError(null);
          setPopupBlocked(false);
        },
        signInWithGoogle,
        signInWithGoogleRedirect,
        linkYouTubeChannel,
        syncYouTubeProfile,
        logout,
        refreshProfile: () => loadFirebaseUser(true),
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
