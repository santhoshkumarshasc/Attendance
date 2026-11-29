import React, { useCallback, useEffect, useState } from 'react';
import { Home, Radio, Trophy, User as UserIcon, Users } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { LiveAttendanceView } from './components/LiveAttendanceView';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { LeaderboardView } from './components/LeaderboardView';
import { CommunityView } from './components/CommunityView';
import { AboutView } from './components/AboutView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { YouTubeOnboardingModal } from './components/YouTubeOnboardingModal';
import { apiRequest } from './lib/api';
import { BRAND_LOGO_URL } from './lib/brandAssets';
import {
  getLiveStatus,
  PRIMARY_ADMIN_EMAIL,
  subscribeToPublicLivestreams,
  subscribeToPublicProfilesChanges,
} from './lib/firebaseBackend';
import type { AppPage, AppUser, LiveStatusResponse } from './types/app';

function AppShell({
  currentPage,
  onNavigate,
  onOpenCustomizeProfile,
  customizeSignal,
  liveStatus,
  onRefreshLive,
}: {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  onOpenCustomizeProfile: () => void;
  customizeSignal: number;
  liveStatus: LiveStatusResponse | null;
  onRefreshLive: () => Promise<void>;
}) {
  const {
    authError,
    popupBlocked,
    clearAuthError,
    user,
    firebaseUser,
    loading: authLoading,
    authBusy,
    signInWithGoogle,
    signInWithGoogleRedirect,
  } = useAuth();

  const isExclusiveAdmin =
    Boolean(user && user.role === 'admin' && user.email.toLowerCase().trim() === PRIMARY_ADMIN_EMAIL);

  useEffect(() => {
    if (!authLoading && currentPage === 'admin' && !isExclusiveAdmin) {
      onNavigate(user ? 'dashboard' : 'home');
    }
  }, [authLoading, currentPage, isExclusiveAdmin, user, onNavigate]);

  useEffect(() => {
    if (!user || !firebaseUser || !isExclusiveAdmin) return;
    let cancelled = false;
    const syncYouTube = async () => {
      try {
        const res = await apiRequest<{ autoActivated?: boolean; autoEnded?: boolean }>(
          '/api/admin/livestreams/refresh',
          { method: 'POST', requireAuth: true, body: { force: false } }
        );
        if (!cancelled && (res.autoActivated || res.autoEnded)) {
          await onRefreshLive();
        }
      } catch {
        // Non-fatal background check
      }
    };
    void syncYouTube();
    const timer = setInterval(() => {
      void syncYouTube();
    }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user?.id, isExclusiveAdmin, firebaseUser?.uid, onRefreshLive]);

  const handleProfileNav = () => {
    if (!user) {
      void signInWithGoogle(onNavigate);
    } else {
      onNavigate('dashboard');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-crimson-grid text-[#2B0B10] overflow-x-clip">
      <Navbar
        currentPage={currentPage}
        onNavigate={onNavigate}
        onOpenCustomizeProfile={onOpenCustomizeProfile}
        liveStatus={liveStatus}
      />

      {authError && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="p-3.5 rounded-xl crimson-card text-[#2B0B10] text-xs font-medium flex flex-wrap items-center justify-between gap-3">
            <span className="flex-1 min-w-[200px]">{authError}</span>
            <div className="flex items-center gap-2 shrink-0">
              {popupBlocked && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void signInWithGoogleRedirect()}
                  className="px-3 py-1.5 rounded-lg bg-[#7C1826] text-white font-bold uppercase tracking-wider cursor-pointer"
                >
                  Use Redirect Login
                </button>
              )}
              {!user && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void signInWithGoogle()}
                  className="px-3 py-1.5 rounded-lg border border-[#7C1826]/30 text-[#7C1826] hover:bg-[#FDF4F4] font-bold uppercase tracking-wider cursor-pointer"
                >
                  Try Again
                </button>
              )}
              <button
                type="button"
                onClick={clearAuthError}
                className="underline font-bold cursor-pointer text-[#7C1826] px-1"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      <YouTubeOnboardingModal />

      <main className="flex-1 w-full min-w-0">
        {currentPage === 'home' && <HomeView liveStatus={liveStatus} onNavigate={onNavigate} />}
        {currentPage === 'live' && (
          <LiveAttendanceView
            liveStatus={liveStatus}
            onRefreshLive={onRefreshLive}
            onNavigate={onNavigate}
          />
        )}
        {currentPage === 'dashboard' && (
          <DashboardView
            liveStatus={liveStatus}
            onRefreshLive={onRefreshLive}
            onNavigate={onNavigate}
            openCustomizeSignal={customizeSignal}
          />
        )}
        {currentPage === 'history' && <HistoryView />}
        {currentPage === 'leaderboard' && <LeaderboardView />}
        {currentPage === 'community' && <CommunityView onNavigate={onNavigate} />}
        {currentPage === 'about' && <AboutView liveStatus={liveStatus} onNavigate={onNavigate} />}
        {currentPage === 'admin' &&
          (isExclusiveAdmin ? (
            <AdminDashboardView onRefreshGlobalLive={onRefreshLive} />
          ) : authLoading ? (
            <div className="max-w-3xl mx-auto px-4 py-20 text-center">
              <div className="crimson-card rounded-[28px] p-8 text-sm font-semibold text-[#6E1420]">
                Restoring your session...
              </div>
            </div>
          ) : (
            <DashboardView
              liveStatus={liveStatus}
              onRefreshLive={onRefreshLive}
              onNavigate={onNavigate}
              openCustomizeSignal={customizeSignal}
            />
          ))}
      </main>

      <footer className="crimson-bar text-white pt-10 pb-24 md:py-10 px-4 sm:px-6 mt-12 border-t border-white/15">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 text-xs text-white/80">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-3">
              <img
                src={liveStatus?.channelInfo.channelLogo || BRAND_LOGO_URL}
                alt={liveStatus?.channelInfo.channelName || 'SodaCraftTamil'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-xl object-cover border border-white/25"
              />
              <span className="font-display font-bold text-lg tracking-wide text-white uppercase">
                {liveStatus?.channelInfo.channelName || 'SodaCraftTamil'}
              </span>
            </div>
            <p className="text-xs text-[#FFF5F5]/75 max-w-sm leading-relaxed">
              Official livestream attendance portal for {liveStatus?.channelInfo.channelHandle || '@SodaCraftTamil'} viewers on YouTube.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2">
            <p className="font-bold uppercase tracking-wider text-[#FFB3BD]">Portal</p>
            <div className="flex flex-col items-start gap-1.5">
              <button type="button" onClick={() => onNavigate('home')} className="hover:text-white cursor-pointer">
                Home
              </button>
              <button type="button" onClick={() => onNavigate('live')} className="hover:text-white cursor-pointer">
                Live Attendance
              </button>
              <button type="button" onClick={() => onNavigate('leaderboard')} className="hover:text-white cursor-pointer">
                Leaderboard
              </button>
              <button type="button" onClick={() => onNavigate('community')} className="hover:text-white cursor-pointer">
                Community Hub
              </button>
              <button type="button" onClick={() => onNavigate('about')} className="hover:text-white cursor-pointer">
                About
              </button>
            </div>
          </div>

          <div className="md:col-span-4 space-y-2">
            <p className="font-bold uppercase tracking-wider text-[#FFB3BD]">Channel</p>
            <p className="text-[#FFF5F5]/75">
              Live attendance, verified codes, badges, and leaderboards powered 100% by Firebase.
            </p>
            <a
              href={liveStatus?.channelInfo.channelUrl || 'https://www.youtube.com/@SodaCraftTamil'}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-smooth inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-[#6E1420] font-bold uppercase tracking-wider hover:bg-[#FFF5F5] transition-colors mt-1"
            >
              Visit YouTube Channel
            </a>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 crimson-bar border-t border-white/20 px-3 h-16 flex items-center justify-around text-white shadow-lg"
      >
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            currentPage === 'home' ? 'text-[#FFB3BD]' : 'text-white/75'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('leaderboard')}
          className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            currentPage === 'leaderboard' ? 'text-[#FFB3BD]' : 'text-white/75'
          }`}
        >
          <Trophy className="w-5 h-5" />
          <span>Ranks</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('live')}
          aria-label="Live Attendance"
          className={`min-h-[44px] w-14 h-11 rounded-xl shadow-md flex flex-col items-center justify-center cursor-pointer transition-colors ${
            currentPage === 'live'
              ? 'bg-[#FFB3BD] text-[#520F18]'
              : 'bg-white text-[#7C1826]'
          }`}
        >
          <Radio className="w-4 h-4" />
          <span className="text-[9px] font-bold leading-none mt-0.5 uppercase">Live</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('community')}
          className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            currentPage === 'community' ? 'text-[#FFB3BD]' : 'text-white/75'
          }`}
        >
          <Users className="w-5 h-5" />
          <span>Squad</span>
        </button>

        <button
          type="button"
          onClick={handleProfileNav}
          className={`min-h-[44px] min-w-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            currentPage === 'dashboard' ? 'text-[#FFB3BD]' : 'text-white/75'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span>{user ? 'Profile' : 'Login'}</span>
        </button>
      </nav>
    </div>
  );
}

const VALID_PAGES: AppPage[] = [
  'home',
  'live',
  'dashboard',
  'history',
  'leaderboard',
  'community',
  'about',
  'admin',
];

function readInitialPage(): AppPage {
  try {
    const saved = window.sessionStorage.getItem('sct_active_page_v1') as AppPage | null;
    if (saved && VALID_PAGES.includes(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'home';
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>(readInitialPage);
  const [customizeSignal, setCustomizeSignal] = useState(0);
  const [liveStatus, setLiveStatus] = useState<LiveStatusResponse | null>(null);

  const fetchLiveStatus = useCallback(async () => {
    try {
      const res = await apiRequest<LiveStatusResponse>('/api/live/status');
      setLiveStatus(res);
    } catch {
      // Non-fatal; retry on next poll
    }
  }, []);

  useEffect(() => {
    let active = true;
    const unsubStreams = subscribeToPublicLivestreams((streams) => {
      void getLiveStatus({ streamsOverride: streams, skipYouTubeFetch: true })
        .then((fastStatus) => {
          if (active) setLiveStatus(fastStatus);
        })
        .catch(() => {});
    });
    const unsubProfiles = subscribeToPublicProfilesChanges(() => {
      void getLiveStatus({ skipYouTubeFetch: true })
        .then((fastStatus) => {
          if (active) setLiveStatus(fastStatus);
        })
        .catch(() => {});
    });
    void fetchLiveStatus();
    const timer = setInterval(() => {
      void fetchLiveStatus();
    }, 30_000);
    return () => {
      active = false;
      unsubStreams();
      unsubProfiles();
      clearInterval(timer);
    };
  }, [fetchLiveStatus]);

  const handleNavigate = useCallback((page: AppPage) => {
    setCurrentPage(page);
    try {
      window.sessionStorage.setItem('sct_active_page_v1', page);
    } catch {
      // Ignore storage errors
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenCustomizeProfile = useCallback(() => {
    setCustomizeSignal((prev) => prev + 1);
    handleNavigate('dashboard');
  }, [handleNavigate]);

  // After login: active livestream -> Live Attendance (to enter code); else -> Dashboard
  const handleAutoRouteAfterLogin = useCallback(
    (_user: AppUser) => {
      if (liveStatus?.liveStream && liveStatus.liveStream.status === 'live') {
        handleNavigate('live');
      } else {
        handleNavigate('dashboard');
      }
    },
    [handleNavigate, liveStatus]
  );

  return (
    <ErrorBoundary>
      <AuthProvider onAutoRouteAfterLogin={handleAutoRouteAfterLogin}>
        <AppShell
          currentPage={currentPage}
          onNavigate={handleNavigate}
          onOpenCustomizeProfile={handleOpenCustomizeProfile}
          customizeSignal={customizeSignal}
          liveStatus={liveStatus}
          onRefreshLive={fetchLiveStatus}
        />
      </AuthProvider>
    </ErrorBoundary>
  );
}
