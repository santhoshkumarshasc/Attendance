import React, { useState } from 'react';
import { ChevronDown, LogOut, Menu, ShieldCheck, SlidersHorizontal, User as UserIcon, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage, CustomPage, LiveStatusResponse } from '../types/app';

const LOGO_URL = '/assets/aistudio/image_59f0ecd8.png';

interface NavbarProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  onOpenCustomizeProfile?: () => void;
  liveStatus: LiveStatusResponse | null;
  customPages?: CustomPage[];
  activeCustomPageSlug?: string | null;
  onSelectCustomPage?: (slug: string) => void;
}

export function Navbar({
  currentPage,
  onNavigate,
  onOpenCustomizeProfile,
  liveStatus,
  customPages = [],
  activeCustomPageSlug = null,
  onSelectCustomPage,
}: NavbarProps) {
  const { user, signInWithGoogle, logout, authBusy } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [pagesMenuOpen, setPagesMenuOpen] = useState(false);

  const isLive = Boolean(liveStatus?.liveStream && liveStatus.liveStream.status === 'live');
  const attendanceOpen = Boolean(liveStatus?.liveStream?.attendanceOpen);
  const channelLogo = liveStatus?.channelInfo.channelLogo || LOGO_URL;
  const channelName = liveStatus?.channelInfo.channelName || 'SodaCraftTamil';
  const navCustomPages = customPages.filter((p) => p.isPublished && p.showInNav);

  const handleNav = (page: AppPage) => {
    onNavigate(page);
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    setPagesMenuOpen(false);
  };

  const handleCustomPageClick = (slug: string) => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    setPagesMenuOpen(false);
    onSelectCustomPage?.(slug);
  };

  const handleCustomize = () => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    if (onOpenCustomizeProfile) {
      onOpenCustomizeProfile();
    } else {
      onNavigate('dashboard');
    }
  };

  const navItems: { id: AppPage; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'live', label: 'Live Attendance' },
    { id: 'leaderboard', label: 'Leaderboard' },
    { id: 'community', label: 'Community' },
    { id: 'about', label: 'About' },
  ];

  return (
    <header className="sticky top-0 z-40 crimson-bar text-white shadow-md border-b border-white/15">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Brand Wordmark & Synced YouTube Channel Logo */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="flex items-center gap-3 text-left whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
        >
          <img
            src={channelLogo}
            alt={`${channelName} YouTube logo`}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-xl object-cover border border-white/30"
          />
          <span className="font-display text-xl font-bold tracking-tight uppercase text-white">
            {channelName}
          </span>
        </button>

        {/* Zone 2: Clean Center Navigation Links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary navigation">
          {navItems.map((item) => {
            const active = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-active={active}
                onClick={() => handleNav(item.id)}
                className={`nav-link-smooth text-xs tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'font-bold text-white' : 'font-medium text-white/80 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}

          {navCustomPages.length > 0 && (
            <div className="relative">
              <button
                type="button"
                data-active={currentPage === 'custom-page'}
                onClick={() => {
                  setPagesMenuOpen((v) => !v);
                  setProfileMenuOpen(false);
                }}
                className={`nav-link-smooth inline-flex items-center gap-1 text-xs tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  currentPage === 'custom-page'
                    ? 'font-bold text-white'
                    : 'font-medium text-white/80 hover:text-white'
                }`}
              >
                <span>Pages</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {pagesMenuOpen && (
                <div className="absolute left-0 top-9 w-56 bg-[#FFFDFD] text-[#2B0B10] border border-[#7C1826]/20 shadow-2xl py-2 z-50 rounded-2xl">
                  {navCustomPages.map((pg) => {
                    const isSelected = currentPage === 'custom-page' && activeCustomPageSlug === pg.slug;
                    return (
                      <button
                        key={pg.id}
                        type="button"
                        onClick={() => handleCustomPageClick(pg.slug)}
                        className={`w-full px-4 py-2 text-left text-xs flex flex-col gap-0.5 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#FDF4F4] font-bold text-[#7C1826]'
                            : 'font-semibold text-[#2B0B10] hover:bg-[#FDF4F4]'
                        }`}
                      >
                        <span className="truncate">{pg.navLabel || pg.title}</span>
                        <span className="text-[10px] font-medium uppercase tracking-wider text-[#6E1420]/65">
                          {pg.category}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </nav>

        {/* Zone 3: Live Indicator & Primary Action / User Profile */}
        <div className="flex items-center gap-3 shrink-0">
          {isLive && (
            <button
              type="button"
              onClick={() => handleNav('live')}
              className="hidden lg:inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white text-[#7C1826] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <span className="w-2 h-2 rounded-full bg-[#C8283B] animate-pulse" aria-hidden="true" />
              <span>{attendanceOpen ? 'Live · Enter Code' : 'Live Now'}</span>
            </button>
          )}

          {!user ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void signInWithGoogle()}
              className="btn-smooth hidden sm:inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#6E1420] text-xs font-bold uppercase tracking-wide hover:bg-[#FFF5F5] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{authBusy ? 'Connecting YouTube...' : 'Sign in with YouTube'}</span>
            </button>
          ) : (
            <div className="hidden sm:flex items-center gap-2.5 relative">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleNav('dashboard')}
                  className={`btn-smooth text-xs font-bold uppercase tracking-wide px-3.5 py-2 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    currentPage === 'dashboard' || currentPage === 'history'
                      ? 'bg-white text-[#6E1420]'
                      : 'bg-[#520F18]/80 text-white hover:bg-[#520F18] border border-white/25'
                  }`}
                >
                  Dashboard
                </button>

                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-xl border border-white/30 hover:border-white bg-white/10 text-white transition-colors cursor-pointer"
                >
                  {(user.youtubeChannelAvatar || user.photoUrl) ? (
                    <img
                      src={user.youtubeChannelAvatar || user.photoUrl}
                      alt={user.youtubeChannelTitle || user.fullName}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-lg object-cover"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-lg bg-white text-[#6E1420] text-xs font-bold flex items-center justify-center">
                      {(user.youtubeChannelTitle || user.fullName).charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="text-xs font-semibold text-white max-w-[120px] truncate">
                    {user.youtubeChannelTitle || user.fullName}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-white/80" />
                </button>

                <button
                  type="button"
                  onClick={() => void logout().then(() => handleNav('home'))}
                  title="Sign Out"
                  className="p-2 rounded-xl border border-white/30 text-white hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>

              {profileMenuOpen && (
                <div className="absolute right-0 top-12 w-60 bg-[#FFFDFD] text-[#2B0B10] border border-[#7C1826]/20 shadow-2xl py-2 z-50 rounded-2xl">
                  <div className="px-4 py-2 border-b border-[#7C1826]/10">
                    <p className="text-xs font-bold text-[#2B0B10] truncate">
                      {user.youtubeChannelTitle || user.fullName}
                    </p>
                    {user.youtubeChannelHandle ? (
                      <p className="text-[11px] font-semibold text-[#7C1826] truncate">
                        {user.youtubeChannelHandle}
                      </p>
                    ) : null}
                    <p className="text-[11px] text-[#6E1420]/70 truncate">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNav('dashboard')}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-[#2B0B10] hover:bg-[#FDF4F4] flex items-center gap-2 cursor-pointer"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-[#7C1826]" />
                    <span>My Dashboard</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCustomize}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-[#2B0B10] hover:bg-[#FDF4F4] flex items-center gap-2 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#7C1826]" />
                    <span>Customize Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNav('history')}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-[#2B0B10] hover:bg-[#FDF4F4] flex items-center gap-2 cursor-pointer"
                  >
                    <UserIcon className="w-3.5 h-3.5 text-[#7C1826]" />
                    <span>Attendance History</span>
                  </button>
                  {user.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => handleNav('admin')}
                      className="w-full px-4 py-2 text-left text-xs font-bold text-[#7C1826] hover:bg-[#FDF4F4] flex items-center gap-2 cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Admin Panel</span>
                    </button>
                  )}
                  <div className="my-1 border-t border-[#7C1826]/10" />
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      void logout().then(() => handleNav('home'));
                    }}
                    className="w-full px-4 py-2 text-left text-xs font-semibold text-[#6E1420]/75 hover:text-[#9E1F2E] hover:bg-[#FDF4F4] flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-xl border border-white/25 text-white hover:bg-white/10 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-white/15 bg-[#520F18] px-4 py-4 space-y-2 text-white">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
                currentPage === item.id
                  ? 'bg-white text-[#6E1420]'
                  : 'text-white hover:bg-white/10'
              }`}
            >
              {item.label}
            </button>
          ))}

          {navCustomPages.length > 0 && (
            <div className="pt-2 border-t border-white/15 space-y-1.5">
              <p className="px-3 text-[10px] font-bold uppercase tracking-widest text-[#FFB3BD]">
                Custom Pages
              </p>
              {navCustomPages.map((pg) => (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => handleCustomPageClick(pg.slug)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
                    currentPage === 'custom-page' && activeCustomPageSlug === pg.slug
                      ? 'bg-white text-[#6E1420]'
                      : 'text-white/90 hover:bg-white/10'
                  }`}
                >
                  {pg.navLabel || pg.title}
                </button>
              ))}
            </div>
          )}

          {user ? (
            <>
              <button
                type="button"
                onClick={() => handleNav('dashboard')}
                className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold text-[#6E1420] bg-white cursor-pointer"
              >
                My Dashboard
              </button>
              <button
                type="button"
                onClick={handleCustomize}
                className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                Customize Profile
              </button>
              <button
                type="button"
                onClick={() => handleNav('history')}
                className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-white hover:bg-white/10 cursor-pointer"
              >
                Attendance History
              </button>
              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => handleNav('admin')}
                  className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-bold text-[#FFB3BD] hover:bg-white/10 cursor-pointer"
                >
                  Admin Panel
                </button>
              )}
              <button
                type="button"
                onClick={() => void logout().then(() => handleNav('home'))}
                className="w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium text-white/80 hover:bg-white/10 cursor-pointer"
              >
                Sign Out
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void signInWithGoogle()}
              className="w-full px-4 py-2.5 rounded-xl bg-white text-[#6E1420] text-sm font-bold uppercase hover:bg-[#FFF5F5] cursor-pointer"
            >
              {authBusy ? 'Connecting YouTube...' : 'Sign in with YouTube'}
            </button>
          )}
        </div>
      )}
    </header>
  );
}
