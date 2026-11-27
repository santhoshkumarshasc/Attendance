import React from 'react';
import {
  ArrowRight,
  Award,
  Flame,
  Gamepad2,
  KeyRound,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { AppPage, LiveStatusResponse } from '../types/app';

const BRAND_IMAGE_URL = '/assets/aistudio/image_59f0ecd8.png';
const HERO_ARTWORK_URL = '/assets/aistudio/1000067237-removebg-preview_932a6211.png';

const HERO_BADGES = [
  { icon: Radio, label: 'Live Sync' },
  { icon: KeyRound, label: 'Auto Codes' },
  { icon: Flame, label: 'Streaks' },
  { icon: Trophy, label: 'Rankings' },
  { icon: Award, label: 'Badges' },
  { icon: ShieldCheck, label: 'Auto Roll ID' },
];

interface HomeViewProps {
  liveStatus: LiveStatusResponse | null;
  onNavigate: (page: AppPage) => void;
}

export function HomeView({ liveStatus, onNavigate }: HomeViewProps) {
  const { user, signInWithGoogle, authBusy } = useAuth();
  const liveStream = liveStatus?.liveStream;
  const isLive = Boolean(liveStream && liveStream.status === 'live');
  const nextUpcoming = !isLive ? liveStatus?.upcomingStreams?.[0] : undefined;
  const channelLogo = liveStatus?.channelInfo.channelLogo || BRAND_IMAGE_URL;
  const channelName = liveStatus?.channelInfo.channelName || 'SodaCraftTamil';
  const channelHandle = liveStatus?.channelInfo.channelHandle || '@SodaCraftTamil';
  const stats = liveStatus?.communityStats || {
    registeredMembers: 0,
    livestreamsTracked: 0,
    totalAttendanceMarked: 0,
  };

  return (
    <div className="space-y-12 pb-16 pt-6 sm:pt-10 text-[#2B0B10]">
      {/* Royal Crimson Split Hero Panel on Crimson Grid */}
      <section className="px-4 sm:px-6">
        <div className="max-w-7xl mx-auto crimson-panel rounded-[30px] border border-white/25 p-6 sm:p-10 lg:p-12 text-white relative overflow-hidden">
          <div className="absolute inset-0 bg-pixel-grid opacity-10 pointer-events-none" aria-hidden="true" />
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-8 xl:gap-10 items-center">
            {/* Left Column */}
            <div className="lg:col-span-6 min-w-0 space-y-6">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#FFB3BD]">
                <Radio className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{channelName} · Live Attendance Platform</span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl lg:text-[2.75rem] xl:text-[3.5rem] font-extrabold uppercase tracking-tight leading-[1.02] text-white break-words">
                Navigating Every
                <br />
                {channelName}
                <br />
                <span className="inline-block bg-[#520F18] border border-white/20 px-3.5 py-1 rounded-xl mt-1.5 text-[#FFB3BD]">
                  Livestream
                </span>
              </h1>

              <p className="text-sm sm:text-base text-[#FFF5F5]/85 max-w-lg leading-relaxed">
                Sign in with your YouTube channel profile account, verify your attendance automatically, enter today&apos;s live code, and climb the community leaderboard.
              </p>

              {/* Dual CTA Buttons */}
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                {!user ? (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void signInWithGoogle()}
                    className="btn-smooth inline-flex items-center gap-3 pl-6 pr-2.5 py-2.5 rounded-full bg-white text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FFF5F5] disabled:opacity-60 cursor-pointer shadow-md"
                  >
                    <span>{authBusy ? 'Connecting YouTube...' : 'Sign in with YouTube'}</span>
                    <span className="w-7 h-7 rounded-full bg-[#7C1826] text-white flex items-center justify-center">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate(isLive ? 'live' : 'dashboard')}
                    className="btn-smooth inline-flex items-center gap-3 pl-6 pr-2.5 py-2.5 rounded-full bg-white text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FFF5F5] cursor-pointer shadow-md"
                  >
                    <span>
                      {isLive ? 'Enter Stream Code' : 'Open Dashboard'}
                    </span>
                    <span className="w-7 h-7 rounded-full bg-[#7C1826] text-white flex items-center justify-center">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('live')}
                  className="btn-smooth inline-flex items-center gap-2.5 px-5 py-3 rounded-full bg-white/10 border border-white/30 text-white text-xs font-bold uppercase tracking-wider hover:bg-white/20 cursor-pointer"
                >
                  <span>Live Attendance</span>
                  <Play className="w-3.5 h-3.5 fill-current" />
                </button>
              </div>
            </div>

            {/* Right Column: Centerpiece Hero Artwork + Auto-Scrolling Feature Badges */}
            <div className="lg:col-span-6 min-w-0">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-8 lg:col-span-7 xl:col-span-8 min-w-0 rounded-3xl bg-[#520F18]/85 border border-white/20 p-4 shadow-xl space-y-4 text-white">
                  <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[radial-gradient(circle_at_50%_42%,rgba(168,32,49,0.55)_0%,rgba(68,12,20,0.92)_62%,rgba(34,7,11,1)_100%)] border border-white/15">
                    <img
                      src={HERO_ARTWORK_URL}
                      alt={`${channelName} 100K YouTube Play Button showcase`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain object-bottom pt-6 px-2 drop-shadow-[0_14px_24px_rgba(0,0,0,0.55)]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#2B080D]/90 via-transparent to-black/15 pointer-events-none" />
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#520F18]/90 border border-white/20 text-[11px] font-bold uppercase max-w-full truncate">
                        <img
                          src={channelLogo}
                          alt={channelName}
                          referrerPolicy="no-referrer"
                          className="w-4 h-4 rounded-full object-cover shrink-0"
                        />
                        <span className="truncate">{channelName}</span>
                      </span>
                      {isLive && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-[#7C1826] text-[11px] font-bold uppercase shrink-0">
                          <span className="w-2 h-2 rounded-full bg-[#C8283B] animate-pulse" />
                          <span>Live</span>
                        </span>
                      )}
                    </div>
                    <div className="absolute bottom-3 left-3 right-3">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#FFB3BD]">
                        {isLive
                          ? 'Current Livestream'
                          : nextUpcoming
                          ? 'Upcoming Stream'
                          : 'YouTube Sync Active'}
                      </p>
                      <p className="font-display text-base xl:text-lg font-bold uppercase leading-snug text-white line-clamp-2">
                        {isLive && liveStream
                          ? liveStream.title
                          : nextUpcoming
                          ? nextUpcoming.title
                          : `${channelHandle} Live & Upcoming Ready`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('live')}
                    className="w-full py-2.5 px-4 rounded-xl bg-white text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FFF5F5] flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <span className="truncate">
                      {isLive && liveStream?.attendanceOpen
                        ? 'Code Open Until Stream Ends'
                        : 'Check Live Stream Status'}
                    </span>
                    <ArrowRight className="w-4 h-4 text-[#7C1826] shrink-0" />
                  </button>
                </div>

                {/* Right Auto-Scrolling Feature Badges (Vertical on sm+, Horizontal on mobile) */}
                <div className="sm:col-span-4 lg:col-span-5 xl:col-span-4 min-w-0">
                  {/* Mobile Horizontal Auto-Scroll */}
                  <div className="sm:hidden overflow-hidden hero-mask-x py-1">
                    <div className="flex w-max gap-3 hero-marquee-x">
                      {[...HERO_BADGES, ...HERO_BADGES].map((badge, idx) => {
                        const Icon = badge.icon;
                        return (
                          <div
                            key={`mob-${badge.label}-${idx}`}
                            className="flex items-center gap-2.5 bg-[#FFFDFD]/95 border border-white/40 rounded-2xl px-3.5 py-2.5 text-[#2B0B10] shadow-md shrink-0"
                          >
                            <span className="w-8 h-8 rounded-full bg-[#7C1826] text-white flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4 text-white" />
                            </span>
                            <span className="text-xs font-bold uppercase tracking-wide text-[#6E1420] whitespace-nowrap">
                              {badge.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Desktop Vertical Auto-Scroll */}
                  <div className="hidden sm:block h-[292px] overflow-hidden hero-mask-y">
                    <div className="flex flex-col gap-3 hero-marquee-y">
                      {[...HERO_BADGES, ...HERO_BADGES].map((badge, idx) => {
                        const Icon = badge.icon;
                        return (
                          <div
                            key={`desk-${badge.label}-${idx}`}
                            className="flex items-center gap-2.5 bg-[#FFFDFD]/95 border border-white/40 rounded-2xl px-3 py-2.5 text-[#2B0B10] shadow-md shrink-0 min-w-0"
                          >
                            <span className="w-8 h-8 rounded-full bg-[#7C1826] text-white flex items-center justify-center shrink-0">
                              <Icon className="w-4 h-4 text-white" />
                            </span>
                            <span className="text-[11px] xl:text-xs font-bold uppercase tracking-wide text-[#6E1420] truncate">
                              {badge.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Crimson Pill Feature Strip */}
      <section className="px-4 sm:px-6">
        <div className="max-w-7xl mx-auto crimson-pill-bar rounded-[24px] xl:rounded-full border-2 border-white/30 px-6 py-4 flex flex-wrap items-center justify-center xl:justify-between gap-x-5 gap-y-2 text-xs sm:text-sm font-display font-bold uppercase tracking-wider text-[#FFF5F5]">
          <span>{channelHandle}</span>
          <span className="text-white/35 hidden xl:inline">·</span>
          <span>Auto Live &amp; Upcoming Fetch</span>
          <span className="text-white/35 hidden xl:inline">·</span>
          <span>Non-Expiring Stream Codes</span>
          <span className="text-white/35 hidden xl:inline">·</span>
          <span>YouTube Channel Sign-In</span>
          <span className="text-white/35 hidden xl:inline">·</span>
          <span>Profile Customization</span>
        </div>
      </section>

      {/* Centered 4-Card Section on Ivory-Crimson Grid */}
      <section className="px-4 sm:px-6">
        <div className="max-w-7xl mx-auto space-y-8">
          <div className="text-center max-w-xl mx-auto space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-widest text-[#7C1826]">
              Portal Tools
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-[#2B0B10]">
              Everything For Your Live Attendance
            </h2>
            <p className="text-xs sm:text-sm text-[#6E1420]/80 leading-relaxed">
              Designed for {channelHandle} community members to check in fast, personalize their card, and track verified participation.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                icon: ShieldCheck,
                title: 'YouTube Channel Sync',
                desc: 'Sign in with your Google account to automatically show and connect your YouTube channel.',
                actionLabel: user ? 'Open Dashboard' : 'Connect YouTube',
                onClick: () => (user ? onNavigate('dashboard') : void signInWithGoogle()),
              },
              {
                icon: KeyRound,
                title: 'Live Code Check-In',
                desc: 'Enter today’s live attendance code anytime while the broadcast is live.',
                actionLabel: 'Enter Code',
                onClick: () => onNavigate('live'),
              },
              {
                icon: Gamepad2,
                title: 'Profile Customization',
                desc: 'Customize your display name, gaming handle, avatar, bio, and card theme.',
                actionLabel: 'Customize',
                onClick: () => (user ? onNavigate('dashboard') : void signInWithGoogle()),
              },
              {
                icon: Trophy,
                title: 'Leaderboard & Polls',
                desc: 'Climb weekly rankings, vote in live community polls, and browse the squad roster.',
                actionLabel: 'Open Community',
                onClick: () => onNavigate('community'),
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="crimson-card crimson-card-hover rounded-[24px] p-6 flex flex-col justify-between gap-6 text-[#2B0B10]"
                >
                  <div className="space-y-4">
                    <div className="h-24 rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 flex items-center justify-center">
                      <div className="w-12 h-12 rounded-2xl bg-[#7C1826] text-white flex items-center justify-center shadow-sm">
                        <Icon className="w-6 h-6 text-white" />
                      </div>
                    </div>
                    <h3 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                      {card.title}
                    </h3>
                    <p className="text-xs text-[#2B0B10]/80 leading-relaxed">{card.desc}</p>
                  </div>

                  <button
                    type="button"
                    onClick={card.onClick}
                    className="inline-flex items-center justify-between w-full text-xs font-bold uppercase tracking-wider text-[#6E1420] hover:text-[#9E1F2E] cursor-pointer pt-3 border-t border-[#7C1826]/12"
                  >
                    <span>{card.actionLabel}</span>
                    <span className="w-7 h-7 rounded-full bg-[#7C1826] text-white flex items-center justify-center">
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Soft Royal Crimson CTA Banner Card */}
      <section className="px-4 sm:px-6">
        <div className="max-w-7xl mx-auto crimson-panel-soft rounded-[30px] border border-white/25 p-7 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-8 text-white">
          <div className="space-y-4 max-w-xl">
            <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#FFB3BD]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isLive ? 'Stream Active Right Now' : 'Ready For Next Stream'}</span>
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-white leading-tight">
              {isLive && liveStream ? liveStream.title : 'Make Every Livestream Count'}
            </h2>
            <p className="text-xs sm:text-sm text-[#FFF5F5]/85 leading-relaxed">
              {isLive
                ? `Attendance is open for ${channelName}. Log in and submit your live code before the broadcast wraps up.`
                : `Join ${channelName} on YouTube and check back during livestreams to claim verified attendance points.`}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('live')}
                className="btn-smooth inline-flex items-center gap-2.5 pl-5 pr-2.5 py-2.5 rounded-full bg-white text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FFF5F5] cursor-pointer"
              >
                <span>{isLive ? 'Enter Today’s Code' : 'Open Live Page'}</span>
                <span className="w-6 h-6 rounded-full bg-[#7C1826] text-white flex items-center justify-center">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </button>
              <a
                href={liveStatus?.channelInfo.channelUrl || 'https://www.youtube.com/@SodaCraftTamil'}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-smooth px-5 py-3 rounded-full border border-white/35 text-white text-xs font-bold uppercase tracking-wider hover:bg-white/15"
              >
                Open YouTube Channel
              </a>
            </div>
          </div>

          <div className="shrink-0">
            <div className="w-36 h-36 sm:w-44 sm:h-44 rounded-3xl bg-[#520F18] p-2 border border-white/25 shadow-lg">
              <img
                src={channelLogo}
                alt={channelName}
                referrerPolicy="no-referrer"
                className="w-full h-full rounded-2xl object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 3-Column Community Stats Row */}
      <section className="px-4 sm:px-6">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#7C1826]">
                Community Stats
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-extrabold uppercase text-[#2B0B10] mt-1">
                Verified Stream Activity
              </h2>
            </div>
            <p className="text-xs text-[#6E1420]/80 max-w-xs">
              Real-time community totals synced directly from verified attendance submissions.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                icon: Users,
                label: 'Connected Channels',
                value: `${stats.registeredMembers}+`,
                note: 'YouTube channel accounts connected via Google login.',
              },
              {
                icon: Radio,
                label: 'Streams Tracked',
                value: `${stats.livestreamsTracked}+`,
                note: `YouTube livestreams logged for ${channelHandle}.`,
              },
              {
                icon: Award,
                label: 'Verified Check-Ins',
                value: `${stats.totalAttendanceMarked}+`,
                note: 'Validated attendance records across community streams.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="crimson-card rounded-[24px] p-6 flex items-start gap-4 text-[#2B0B10]"
                >
                  <span className="w-11 h-11 rounded-xl bg-[#7C1826] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-white" />
                  </span>
                  <div className="space-y-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#7C1826]">
                      {item.label}
                    </p>
                    <p className="font-display text-3xl font-extrabold tabular-nums text-[#2B0B10]">
                      {item.value}
                    </p>
                    <p className="text-xs text-[#6E1420]/75 leading-relaxed">{item.note}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
