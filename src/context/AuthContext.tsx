import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
  type UserCredential,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  youtubeGoogleProvider,
} from '../lib/firebase';
import { ApiError, apiRequest } from '../lib/api';
import type {
  AppPage,
  AppUser,
  ProfileAccentColor,
  ProfileAvatarFrame,
  ProfileCardTheme,
} from '../types/app';

export interface ProfileCustomizationInput {
  fullName: string;
  photoUrl: string;
  gamingHandle: string;
  bio: string;
  favoriteGame: string;
  squadTag: string;
  discordTag: string;
  cardTheme: ProfileCardTheme;
  accentColor: ProfileAccentColor;
  avatarFrame: ProfileAvatarFrame;
  showHandlePublic: boolean;
  showGamePublic: boolean;
}

interface ClientYouTubeProfile {
  channelId: string;
  channelTitle: string;
  channelHandle: string;
  channelAvatar: string;
  channelUrl: string;
  subscriberCount: number;
}

interface AuthContextValue {
  firebaseUser: FirebaseUser | null;
  user: AppUser | null;
  loading: boolean;
  authBusy: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: (onNavigate?: (page: AppPage) => void) => Promise<void>;
  connectYouTubeChannel: () => Promise<{ connected: boolean; noChannel?: boolean; message?: string }>;
  linkYouTubeChannel: (channelInput: string) => Promise<{ connected: boolean; message?: string }>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<AppUser | null>;
  updateProfile: (input: ProfileCustomizationInput) => Promise<AppUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const syncInFlightByUid = new Map<string, Promise<void>>();
const FALLBACK_ADMIN_EMAILS = new Set(['rtmgamertamil@gmail.com', 'teamsodacrafttamil@gmail.com']);

function buildSafeFullName(rawName: string | null | undefined, email: string): string {
  const emailFallback = (email.split('@')[0] || 'Member').trim();
  const candidate = (rawName || '').trim() || emailFallback || 'Member';
  return candidate.slice(0, 120);
}

async function fetchYouTubeProfileClientSide(accessToken: string): Promise<ClientYouTubeProfile | null> {
  if (!accessToken) return null;
  try {
    const res = await fetch(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      items?: Array<{
        id?: string;
        snippet?: {
          title?: string;
          customUrl?: string;
          thumbnails?: {
            high?: { url?: string };
            medium?: { url?: string };
            default?: { url?: string };
          };
        };
        statistics?: { subscriberCount?: string };
      }>;
    };
    const ch = data.items?.[0];
    if (!ch || !ch.id) return null;
    const rawHandle = String(ch.snippet?.customUrl || '').trim();
    const channelHandle = rawHandle
      ? (rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`).slice(0, 64)
      : '';
    const channelId = String(ch.id).slice(0, 128);
    const channelTitle = String(ch.snippet?.title || '').trim().slice(0, 120);
    const channelAvatar = String(
      ch.snippet?.thumbnails?.high?.url ||
        ch.snippet?.thumbnails?.medium?.url ||
        ch.snippet?.thumbnails?.default?.url ||
        ''
    ).slice(0, 1024);
    const channelUrl = channelHandle
      ? `https://www.youtube.com/${channelHandle}`
      : `https://www.youtube.com/channel/${channelId}`;
    const subscriberCount = Number.parseInt(ch.statistics?.subscriberCount || '0', 10) || 0;
    return {
      channelId,
      channelTitle,
      channelHandle,
      channelAvatar,
      channelUrl,
      subscriberCount,
    };
  } catch {
    return null;
  }
}

async function buildFallbackUserFromFirebase(
  fbUser: FirebaseUser,
  ytProfile?: ClientYouTubeProfile | null
): Promise<AppUser> {
  const email = (fbUser.email || '').toLowerCase();
  let storedName = '';
  let storedPhoto = '';
  try {
    const snap = await getDoc(doc(db, 'user_profiles', fbUser.uid));
    if (snap.exists()) {
      const data = snap.data();
      if (typeof data.fullName === 'string') storedName = data.fullName.trim();
      if (typeof data.photoUrl === 'string') storedPhoto = data.photoUrl.trim();
    }
  } catch {
    // Non-fatal fallback
  }

  const fullName =
    ytProfile?.channelTitle ||
    storedName ||
    buildSafeFullName(fbUser.displayName, email || 'member@youtube.local');
  const photoUrl = ytProfile?.channelAvatar || storedPhoto || (fbUser.photoURL || '').trim();
  const nowIso = new Date().toISOString();

  return {
    id: fbUser.uid,
    fullName,
    email,
    photoUrl,
    registerNumber: null,
    rollNumber: null,
    status: 'approved',
    role: FALLBACK_ADMIN_EMAILS.has(email) ? 'admin' : 'member',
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
    youtubeChannelId: ytProfile?.channelId || '',
    youtubeChannelTitle: ytProfile?.channelTitle || '',
    youtubeChannelHandle: ytProfile?.channelHandle || '',
    youtubeChannelAvatar: ytProfile?.channelAvatar || '',
    youtubeChannelUrl: ytProfile?.channelUrl || '',
    youtubeSubscriberCount: ytProfile?.subscriberCount || 0,
    registeredAt: nowIso,
    createdAt: nowIso,
  };
}

async function syncFirestoreProfile(
  fbUser: FirebaseUser,
  overrides?: { fullName?: string; photoUrl?: string }
): Promise<void> {
  if (!fbUser.email || !fbUser.emailVerified) return;

  const existingPromise = syncInFlightByUid.get(fbUser.uid);
  if (existingPromise) {
    await existingPromise;
    if (!overrides?.fullName && !overrides?.photoUrl) {
      return;
    }
  }

  const syncTask = (async () => {
    const profilePath = `user_profiles/${fbUser.uid}`;
    const ref = doc(db, 'user_profiles', fbUser.uid);
    const safeName = buildSafeFullName(overrides?.fullName || fbUser.displayName, fbUser.email!);
    const safePhoto = (overrides?.photoUrl || fbUser.photoURL || '').trim().slice(0, 1024);

    try {
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        await setDoc(ref, {
          uid: fbUser.uid,
          fullName: safeName,
          email: fbUser.email!.toLowerCase().slice(0, 254),
          photoUrl: safePhoto,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const data = existing.data();
        const shouldUpdate =
          Boolean(overrides?.fullName || overrides?.photoUrl) ||
          (!data.fullName && data.uid === fbUser.uid && data.email && data.createdAt);
        if (shouldUpdate && data.uid === fbUser.uid && data.email && data.createdAt) {
          await updateDoc(ref, {
            fullName: overrides?.fullName ? safeName : data.fullName || safeName,
            photoUrl: (
              overrides?.photoUrl ||
              (typeof data.photoUrl === 'string' && data.photoUrl.trim() ? data.photoUrl : safePhoto)
            )
              .trim()
              .slice(0, 1024),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, profilePath);
      } catch {
        // Structured info logged inside handleFirestoreError
      }
    }
  })();

  syncInFlightByUid.set(fbUser.uid, syncTask);
  try {
    await syncTask;
  } finally {
    if (syncInFlightByUid.get(fbUser.uid) === syncTask) {
      syncInFlightByUid.delete(fbUser.uid);
    }
  }
}

async function persistFirestoreCustomization(
  fbUser: FirebaseUser,
  fullName: string,
  photoUrl: string
): Promise<void> {
  if (!fbUser.email || !fbUser.emailVerified) return;

  const pendingSync = syncInFlightByUid.get(fbUser.uid);
  if (pendingSync) {
    await pendingSync;
  }

  const profilePath = `user_profiles/${fbUser.uid}`;
  const ref = doc(db, 'user_profiles', fbUser.uid);
  const safeName = buildSafeFullName(fullName, fbUser.email);
  const safePhoto = (photoUrl || '').trim().slice(0, 1024);

  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: fbUser.uid,
        fullName: safeName,
        email: fbUser.email.toLowerCase().slice(0, 254),
        photoUrl: safePhoto,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        fullName: safeName,
        photoUrl: safePhoto,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.UPDATE, profilePath);
    } catch {
      // Structured info logged inside handleFirestoreError
    }
  }
}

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

  const fetchBackendUser = useCallback(async (ytFallback?: ClientYouTubeProfile | null): Promise<AppUser | null> => {
    const currentFb = auth.currentUser;
    if (!currentFb) {
      setUser(null);
      return null;
    }
    try {
      const res = await apiRequest<{ user: AppUser }>('/api/auth/me', { requireAuth: true });
      setUser(res.user);
      return res.user;
    } catch (err) {
      if (err instanceof ApiError && err.isBackendUnavailable) {
        const fallbackUser = await buildFallbackUserFromFirebase(currentFb, ytFallback);
        setUser(fallbackUser);
        return fallbackUser;
      }
      throw err;
    }
  }, []);

  const syncYouTubeFromCredential = useCallback(
    async (fbUser: FirebaseUser, accessToken?: string) => {
      if (!accessToken) {
        return {
          connected: false,
          user: null as AppUser | null,
          message: 'No Google OAuth token received for YouTube.',
        };
      }
      try {
        const res = await apiRequest<{
          connected: boolean;
          noChannel?: boolean;
          message?: string;
          error?: string;
          user: AppUser;
        }>('/api/auth/youtube-sync', {
          method: 'POST',
          requireAuth: true,
          body: { accessToken },
        });
        if (res.user) {
          setUser(res.user);
          if (res.connected) {
            await persistFirestoreCustomization(
              fbUser,
              res.user.youtubeChannelTitle || res.user.fullName,
              res.user.youtubeChannelAvatar || res.user.photoUrl
            );
          }
        }
        return {
          connected: res.connected,
          noChannel: res.noChannel,
          user: res.user || null,
          message: res.message || res.error,
        };
      } catch (err) {
        // Fallback: if backend API is unavailable on a static deployment, still fetch YouTube Profile client-side
        if (err instanceof ApiError && err.isBackendUnavailable) {
          const clientYt = await fetchYouTubeProfileClientSide(accessToken);
          if (clientYt) {
            await persistFirestoreCustomization(fbUser, clientYt.channelTitle, clientYt.channelAvatar);
            const fallbackUser = await buildFallbackUserFromFirebase(fbUser, clientYt);
            setUser(fallbackUser);
            return {
              connected: true,
              user: fallbackUser,
              message: `Connected YouTube channel ${clientYt.channelTitle}${clientYt.channelHandle ? ` (${clientYt.channelHandle})` : ''}.`,
            };
          }
        }
        return {
          connected: false,
          user: null as AppUser | null,
          message: err instanceof Error ? err.message : 'Unable to sync YouTube channel.',
        };
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }

      try {
        await syncFirestoreProfile(fbUser);
        await fetchBackendUser();
      } catch (err) {
        // Avoid locking out an already authenticated Firebase user on transient API errors
        const fallbackUser = await buildFallbackUserFromFirebase(fbUser);
        setUser(fallbackUser);
        if (!(err instanceof ApiError && err.isBackendUnavailable)) {
          setAuthError(err instanceof Error ? err.message : 'Failed to sync profile with server.');
        }
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [fetchBackendUser]);

  const signInWithGoogle = useCallback(
    async (onNavigate?: (page: AppPage) => void) => {
      setAuthError(null);
      setAuthBusy(true);
      try {
        let cred: UserCredential;
        let ytAccessToken: string | undefined;

        // Request Google + YouTube profile in one seamless popup, falling back to plain Google login if scope is blocked
        try {
          youtubeGoogleProvider.setCustomParameters({
            prompt: 'select_account',
            include_granted_scopes: 'true',
          });
          cred = await signInWithPopup(auth, youtubeGoogleProvider);
          ytAccessToken = GoogleAuthProvider.credentialFromResult(cred)?.accessToken;
        } catch (ytErr: any) {
          if (
            ytErr?.code === 'auth/popup-closed-by-user' ||
            ytErr?.code === 'auth/cancelled-popup-request' ||
            ytErr?.code === 'auth/popup-blocked' ||
            ytErr?.code === 'auth/unauthorized-domain'
          ) {
            throw ytErr;
          }
          // Fallback to standard Google login if YouTube OAuth scope is restricted on the project
          cred = await signInWithPopup(auth, googleProvider);
          ytAccessToken = GoogleAuthProvider.credentialFromResult(cred)?.accessToken;
        }

        await syncFirestoreProfile(cred.user);

        let loadedUser: AppUser | null = null;
        if (ytAccessToken) {
          const ytSync = await syncYouTubeFromCredential(cred.user, ytAccessToken);
          if (ytSync.user) {
            loadedUser = ytSync.user;
          }
        }

        if (!loadedUser) {
          const clientYt = ytAccessToken ? await fetchYouTubeProfileClientSide(ytAccessToken) : null;
          if (clientYt) {
            await syncFirestoreProfile(cred.user, {
              fullName: clientYt.channelTitle,
              photoUrl: clientYt.channelAvatar,
            });
          }
          loadedUser = await fetchBackendUser(clientYt);
        }

        if (loadedUser) {
          if (onNavigate) {
            onNavigate('dashboard');
          } else {
            onAutoRouteAfterLogin(loadedUser);
          }
        }
      } catch (err: any) {
        if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
          setAuthError('Google sign-in window was closed before completing.');
        } else if (err?.code === 'auth/popup-blocked') {
          setAuthError('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
        } else if (err?.code === 'auth/unauthorized-domain') {
          setAuthError(
            'This domain is not yet authorized in Firebase Authentication for sodacrafttamil-data. Add it under Firebase Console → Authentication → Settings → Authorized domains.'
          );
        } else {
          setAuthError(err instanceof Error ? err.message : 'YouTube sign-in failed.');
        }
      } finally {
        setAuthBusy(false);
      }
    },
    [fetchBackendUser, onAutoRouteAfterLogin, syncYouTubeFromCredential]
  );

  const connectYouTubeChannel = useCallback(async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      youtubeGoogleProvider.setCustomParameters({
        prompt: 'consent select_account',
        include_granted_scopes: 'true',
        ...(auth.currentUser?.email ? { login_hint: auth.currentUser.email } : {}),
      });
      const cred = await signInWithPopup(auth, youtubeGoogleProvider);
      const oauthCredential = GoogleAuthProvider.credentialFromResult(cred);
      await syncFirestoreProfile(cred.user);
      if (!oauthCredential?.accessToken) {
        await fetchBackendUser();
        return {
          connected: false,
          message: 'Please allow YouTube channel permission in the Google sign-in window or link via your @handle below.',
        };
      }
      const syncResult = await syncYouTubeFromCredential(cred.user, oauthCredential.accessToken);
      if (!syncResult.user) {
        await fetchBackendUser();
      }
      return {
        connected: syncResult.connected,
        noChannel: syncResult.noChannel,
        message: syncResult.message,
      };
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        return {
          connected: false,
          message: 'Google OAuth window was closed. You can link your YouTube channel directly using your @handle or URL.',
        };
      }
      return {
        connected: false,
        message:
          'Google OAuth access was blocked or unavailable for this project. Link your YouTube channel directly using your @handle or URL below.',
      };
    } finally {
      setAuthBusy(false);
    }
  }, [fetchBackendUser, syncYouTubeFromCredential]);

  const linkYouTubeChannel = useCallback(
    async (channelInput: string) => {
      setAuthError(null);
      setAuthBusy(true);
      try {
        const res = await apiRequest<{
          connected: boolean;
          message?: string;
          error?: string;
          user: AppUser;
        }>('/api/auth/youtube-link', {
          method: 'POST',
          requireAuth: true,
          body: { channel: channelInput.trim() },
        });
        if (res.user) {
          setUser(res.user);
          if (auth.currentUser && res.connected) {
            await persistFirestoreCustomization(
              auth.currentUser,
              res.user.youtubeChannelTitle || res.user.fullName,
              res.user.youtubeChannelAvatar || res.user.photoUrl
            );
          }
        }
        return {
          connected: Boolean(res.connected),
          message: res.message || res.error,
        };
      } catch (err) {
        return {
          connected: false,
          message: err instanceof Error ? err.message : 'Unable to link YouTube channel.',
        };
      } finally {
        setAuthBusy(false);
      }
    },
    []
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (input: ProfileCustomizationInput): Promise<AppUser> => {
    const res = await apiRequest<{ user: AppUser; message: string }>('/api/profile', {
      method: 'PATCH',
      requireAuth: true,
      body: input,
    });
    setUser(res.user);
    if (auth.currentUser) {
      await persistFirestoreCustomization(auth.currentUser, res.user.fullName, res.user.photoUrl);
    }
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
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        connectYouTubeChannel,
        linkYouTubeChannel,
        logout,
        refreshProfile: () => fetchBackendUser(),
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
