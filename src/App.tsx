import React, { useCallback, useEffect, useState } from 'react';
import { Home, Radio, Trophy, User as UserIcon, Users } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { HomeView } from './components/HomeView';
import { RegistrationView } from './components/RegistrationView';
import { LiveAttendanceView } from './components/LiveAttendanceView';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { LeaderboardView } from './components/LeaderboardView';
import { CommunityView } from './components/CommunityView';
import { AboutView } from './components/AboutView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { apiRequest } from './lib/api';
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
  const { authError, clearAuthError, user, signInWithGoogle } = useAuth();

  useEffect(() => {
    if (user && user.status === 'unregistered' && (currentPage === 'dashboard' || currentPage === 'history')) {
      onNavigate('register');
    }
  }, [user, currentPage, onNavigate]);

  const handleProfileNav = () => {
    if (!user) {
      void signInWithGoogle(onNavigate);
    } else if (user.status === 'unregistered') {
      onNavigate('register');
    } else {
      onNavigate('dashboard');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-crimson-grid text-[#2B0B10] pb-20 md:pb-0">
      <Navbar
        currentPage={currentPage}
        onNavigate={onNavigate}
        onOpenCustomizeProfile={onOpenCustomizeProfile}
        liveStatus={liveStatus}
      />

      {authError && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="p-3.5 rounded-xl crimson-card text-[#2B0B10] text-xs font-medium flex items-center justify-between gap-3">
            <span>{authError}</span>
            <button
              type="button"
              onClick={clearAuthError}
              className="underline font-bold cursor-pointer text-[#7C1826]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {currentPage === 'home' && <HomeView liveStatus={liveStatus} onNavigate={onNavigate} />}
        {currentPage === 'register' && <RegistrationView onNavigate={onNavigate} />}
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
          (user?.role === 'admin' ? (
            <AdminDashboardView onRefreshGlobalLive={onRefreshLive} />
          ) : (
            <DashboardView
              liveStatus={liveStatus}
              onRefreshLive={onRefreshLive}
              onNavigate={onNavigate}
              openCustomizeSignal={customizeSignal}
            />
          ))}
      </main>

      <footer className="crimson-bar text-white py-10 px-4 sm:px-6 mt-12 border-t border-white/15">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 text-xs text-white/80">
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-3">
              <img
                src={liveStatus?.channelInfo.channelLogo || '/assets/aistudio/image_59f0ecd8.png'}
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
              Live &amp; upcoming streams sync automatically with Discord DM attendance code alerts.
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
          className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            currentPage === 'home' ? 'text-[#FFB3BD]' : 'text-white/75'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('leaderboard')}
          className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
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
          className="relative -top-2.5 w-14 h-12 rounded-2xl bg-white text-[#7C1826] shadow-lg border-2 border-[#7C1826] flex flex-col items-center justify-center cursor-pointer"
        >
          <Radio className="w-4 h-4" />
          <span className="text-[9px] font-bold leading-none mt-0.5 uppercase">Live</span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('community')}
          className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            currentPage === 'community' ? 'text-[#FFB3BD]' : 'text-white/75'
          }`}
        >
          <Users className="w-5 h-5" />
          <span>Squad</span>
        </button>

        <button
          type="button"
          onClick={handleProfileNav}
          className={`flex flex-col items-center gap-0.5 text-[11px] font-semibold cursor-pointer ${
            currentPage === 'dashboard' || currentPage === 'register' ? 'text-[#FFB3BD]' : 'text-white/75'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span>{user ? 'Profile' : 'Login'}</span>
        </button>
      </nav>
    </div>
  );
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<AppPage>('home');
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
    void fetchLiveStatus();
    const timer = setInterval(() => {
      void fetchLiveStatus();
    }, 45_000);
    return () => clearInterval(timer);
  }, [fetchLiveStatus]);

  const handleNavigate = useCallback((page: AppPage) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenCustomizeProfile = useCallback(() => {
    setCustomizeSignal((prev) => prev + 1);
    handleNavigate('dashboard');
  }, [handleNavigate]);

  // After login: unregistered -> Registration; registered & active livestream -> Live Attendance (to enter code); else -> Dashboard
  const handleAutoRouteAfterLogin = useCallback(
    (user: AppUser) => {
      if (user.status === 'unregistered') {
        handleNavigate('register');
        return;
      }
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
