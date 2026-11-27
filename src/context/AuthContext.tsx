import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider } from '../lib/firebase';
import {
  getOrCreateCurrentUser,
  linkYouTubeChannelInFirestore,
  syncLinkedYouTubeProfileInFirestore,
  updateCurrentUserProfile,
  type ProfileCustomizationPayload,
} from '../lib/firebaseBackend';
import type { AppPage, AppUser } from '../types/app';

export type ProfileCustomizationInput = ProfileCustomizationPayload;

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
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [needsYouTubePrompt, setNeedsYouTubePrompt] = useState(false);

  const profileFetchInFlightRef = useRef<Promise<AppUser | null> | null>(null);
  const fetchSeqRef = useRef(0);
  const autoRouteRef = useRef(onAutoRouteAfterLogin);
  autoRouteRef.current = onAutoRouteAfterLogin;

  const loadFirebaseUser = useCallback(async (forceNew = false): Promise<AppUser | null> => {
    const currentFb = auth.currentUser;
    if (!currentFb) {
      setUser(null);
      return null;
    }
    if (!forceNew && profileFetchInFlightRef.current) {
      return profileFetchInFlightRef.current;
    }

    const seq = ++fetchSeqRef.current;
    const task = (async (): Promise<AppUser | null> => {
      try {
        const loaded = await getOrCreateCurrentUser();
        setUser(loaded);
        return loaded;
      } finally {
        if (fetchSeqRef.current === seq) {
          profileFetchInFlightRef.current = null;
        }
      }
    })();

    profileFetchInFlightRef.current = task;
    return task;
  }, []);

  // Complete any pending Firebase redirect sign-in on mount
  useEffect(() => {
    getRedirectResult(auth)
      .then(async (result) => {
        if (!result?.user) return;
        const loadedUser = await loadFirebaseUser(true);
        if (loadedUser) {
          if (!loadedUser.youtubeChannelId) {
            setNeedsYouTubePrompt(true);
          }
          autoRouteRef.current(loadedUser);
        }
      })
      .catch((err: any) => {
        if (err?.code === 'auth/unauthorized-domain') {
          setAuthError(
            'This domain is not yet added under Firebase Authentication → Settings → Authorized domains.'
          );
        }
      });
  }, [loadFirebaseUser]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUser(null);
        setNeedsYouTubePrompt(false);
        setLoading(false);
        return;
      }

      try {
        await loadFirebaseUser();
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to load your Firebase member profile.'
        );
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [loadFirebaseUser]);

  const signInWithGoogleRedirect = useCallback(async () => {
    setAuthError(null);
    setPopupBlocked(false);
    setAuthBusy(true);
    try {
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
      try {
        await signInWithPopup(auth, googleProvider);
        const loadedUser = await loadFirebaseUser(true);
        if (loadedUser) {
          if (!loadedUser.youtubeChannelId) {
            setNeedsYouTubePrompt(true);
          }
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
          setAuthError(err instanceof Error ? err.message : 'Firebase sign-in failed. Please try again.');
        }
      } finally {
        setAuthBusy(false);
      }
    },
    [loadFirebaseUser]
  );

  const linkYouTubeChannel = useCallback(async (channelInput: string) => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await linkYouTubeChannelInFirestore(channelInput);
      setUser(res.user);
      if (res.connected) {
        setNeedsYouTubePrompt(false);
      }
      return { connected: res.connected, message: res.message };
    } catch (err) {
      return {
        connected: false,
        message: err instanceof Error ? err.message : 'Unable to link YouTube channel.',
      };
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const syncYouTubeProfile = useCallback(async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await syncLinkedYouTubeProfileInFirestore();
      setUser(res.user);
      return { connected: res.connected, message: res.message };
    } catch (err) {
      return {
        connected: false,
        message: err instanceof Error ? err.message : 'Unable to sync profile from YouTube.',
      };
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setNeedsYouTubePrompt(false);
    setAuthError(null);
    await signOut(auth);
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (input: ProfileCustomizationInput): Promise<AppUser> => {
    const res = await updateCurrentUserProfile(input);
    setUser(res.user);
    return res.user;
  }, []);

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
