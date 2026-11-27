import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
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
import { apiRequest } from '../lib/api';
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

function buildSafeFullName(rawName: string | null | undefined, email: string): string {
  const emailFallback = (email.split('@')[0] || 'Member').trim();
  const candidate = (rawName || '').trim() || emailFallback || 'Member';
  return candidate.slice(0, 120);
}

async function syncFirestoreProfile(fbUser: FirebaseUser): Promise<void> {
  if (!fbUser.email || !fbUser.emailVerified) return;

  const existingPromise = syncInFlightByUid.get(fbUser.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const syncTask = (async () => {
    const profilePath = `user_profiles/${fbUser.uid}`;
    const ref = doc(db, 'user_profiles', fbUser.uid);
    const safeName = buildSafeFullName(fbUser.displayName, fbUser.email!);
    const safePhoto = (fbUser.photoURL || '').trim().slice(0, 1024);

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
        if (!data.fullName && data.uid === fbUser.uid && data.email && data.createdAt) {
          await updateDoc(ref, {
            fullName: safeName,
            photoUrl: (typeof data.photoUrl === 'string' && data.photoUrl.trim() ? data.photoUrl : safePhoto)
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

  const fetchBackendUser = useCallback(async (): Promise<AppUser | null> => {
    if (!auth.currentUser) {
      setUser(null);
      return null;
    }
    const res = await apiRequest<{ user: AppUser }>('/api/auth/me', { requireAuth: true });
    setUser(res.user);
    return res.user;
  }, []);

  const syncYouTubeFromCredential = useCallback(
    async (fbUser: FirebaseUser, accessToken?: string) => {
      if (!accessToken) {
        return { connected: false, message: 'No Google OAuth token received for YouTube.' };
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
            await persistFirestoreCustomization(fbUser, res.user.fullName, res.user.photoUrl);
          }
        }
        return {
          connected: res.connected,
          noChannel: res.noChannel,
          message: res.message || res.error,
        };
      } catch (err) {
        return {
          connected: false,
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
        setAuthError(err instanceof Error ? err.message : 'Failed to load profile.');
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
        const cred = await signInWithPopup(auth, googleProvider);
        await syncFirestoreProfile(cred.user);
        const loadedUser = await fetchBackendUser();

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
          setAuthError(err instanceof Error ? err.message : 'Google authentication failed.');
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
      if (auth.currentUser?.email) {
        youtubeGoogleProvider.setCustomParameters({
          prompt: 'consent select_account',
          include_granted_scopes: 'true',
          login_hint: auth.currentUser.email,
        });
      }
      const cred = await signInWithPopup(auth, youtubeGoogleProvider);
      const oauthCredential = GoogleAuthProvider.credentialFromResult(cred);
      await syncFirestoreProfile(cred.user);
      await fetchBackendUser();
      if (!oauthCredential?.accessToken) {
        return {
          connected: false,
          message: 'Please allow YouTube channel permission in the Google sign-in window or link via your @handle below.',
        };
      }
      const syncResult = await syncYouTubeFromCredential(cred.user, oauthCredential.accessToken);
      await fetchBackendUser();
      return syncResult;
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
            await persistFirestoreCustomization(auth.currentUser, res.user.fullName, res.user.photoUrl);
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
        refreshProfile: fetchBackendUser,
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
