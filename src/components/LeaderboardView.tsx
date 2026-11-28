import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronUp,
  Coins,
  Crown,
  ExternalLink,
  Gamepad2,
  Search,
  Sparkles,
  Tag,
  X,
  Youtube,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { subscribeToPublicProfilesChanges } from '../lib/firebaseBackend';
import {
  ACCENT_STYLES,
  getNameEffectClass,
  resolveProfileFontFamily,
  sanitizeAccentColor,
  sanitizeCardTheme,
  THEME_CARD_STYLES,
  useDynamicGoogleFont,
} from '../lib/profileStyles';
import { CustomBadgeEmblem, PublicCustomBadgesRow } from './AchievementBadgeEmblem';
import {
  ProfileAnimationLayer,
  ProfileBannerStrip,
  StyledProfileAvatar,
} from './ProfileAnimationLayer';
import type { LeaderboardEntry, ProfileAccentColor } from '../types/app';

function formatCompactPoints(points: number): string {
  if (points >= 1_000_000_000) return `${(points / 1_000_000_000).toFixed(2).replace(/\.00$/, '')}B`;
  if (points >= 1_000_000) return `${(points / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  return points.toLocaleString();
}

function MemberAvatar({
  src,
  name,
  accent = 'red',
  className,
}: {
  src?: string;
  name: string;
  accent?: ProfileAccentColor;
  className: string;
}) {
  const [failed, setFailed] = useState(false);
  const safeAccent = sanitizeAccentColor(accent);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${className} object-cover`}
      />
    );
  }

  return (
    <div
      className={`${className} font-display font-extrabold flex items-center justify-center ${ACCENT_STYLES[safeAccent].avatarBg}`}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}

export function LeaderboardView() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<'all' | 'monthly' | 'weekly'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [totalTracked, setTotalTracked] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [gameFilter, setGameFilter] = useState('all');
  const [selectedEntry, setSelectedEntry] = useState<LeaderboardEntry | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchBoard = (showLoader: boolean) => {
      if (showLoader) setLoading(true);
      apiRequest<{ entries: LeaderboardEntry[]; totalTracked?: number }>(`/api/leaderboard?period=${period}`)
        .then((res) => {
          if (!active) return;
          setEntries(res.entries || []);
          setTotalTracked(res.totalTracked ?? res.entries?.length ?? 0);
        })
        .catch(() => {})
        .finally(() => {
          if (active && showLoader) setLoading(false);
        });
    };

    fetchBoard(true);
    let debounceTimer: number | null = null;
    const unsubscribe = subscribeToPublicProfilesChanges(() => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        fetchBoard(false);
      }, 250);
    });
    return () => {
      active = false;
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [period]);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 260);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const uniqueGames = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.favoriteGame) set.add(e.favoriteGame);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (gameFilter !== 'all' && e.favoriteGame !== gameFilter) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        (e.youtubeChannelTitle || '').toLowerCase().includes(q) ||
        (e.youtubeChannelHandle || '').toLowerCase().includes(q) ||
        (e.gamingHandle || '').toLowerCase().includes(q) ||
        (e.squadTag || '').toLowerCase().includes(q) ||
        (e.favoriteGame || '').toLowerCase().includes(q)
      );
    });
  }, [entries, search, gameFilter]);

  const myRankEntry = useMemo(
    () => (user ? entries.find((e) => e.memberId === user.id) || null : null),
    [entries, user]
  );

  const isFiltered = Boolean(search.trim() || gameFilter !== 'all');
  const podiumEntries = !isFiltered ? filteredEntries.slice(0, 3) : [];
  const listEntries = !isFiltered ? filteredEntries.slice(3) : filteredEntries;

  const first = podiumEntries.find((e) => e.rank === 1) || podiumEntries[0] || null;
  const second = podiumEntries.find((e) => e.rank === 2) || podiumEntries[1] || null;
  const third = podiumEntries.find((e) => e.rank === 3) || podiumEntries[2] || null;

  const maxPoints = useMemo(() => {
    if (entries.length === 0) return 0;
    return Math.max(...entries.map((e) => e.points), 0);
  }, [entries]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 text-[#2B0B10]">
      {/* Main Leaderboard Container Preserving SodaCraftTamil Crimson Theme */}
      <div className="relative overflow-hidden rounded-[28px] crimson-card p-5 sm:p-8 space-y-6">
        {/* Top Subtle Spotlight Wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[420px] h-[300px] bg-radial from-[#9E1F2E]/12 via-[#7C1826]/4 to-transparent blur-2xl"
        />

        {/* Header Row Aligned Like Reference */}
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#7C1826] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Coins className="w-5 h-5" />
            </span>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-[#6E1420]">
                Top Viewers
              </h1>
              <p className="text-[11px] text-[#6E1420]/75">
                SodaCraftTamil YouTube Attendance Rankings
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
            <span className="text-xs sm:text-sm text-[#6E1420]/80 font-semibold tabular-nums">
              {totalTracked.toLocaleString()} {totalTracked === 1 ? 'channel' : 'channels'} tracked
            </span>

            {/* Period Filter Tabs */}
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15">
              {(
                [
                  { id: 'all', label: 'All Time' },
                  { id: 'monthly', label: 'Monthly' },
                  { id: 'weekly', label: 'Weekly' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPeriod(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    period === tab.id
                      ? 'bg-[#7C1826] text-white'
                      : 'text-[#6E1420] hover:bg-[#7C1826]/10'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Search, Game Filter & Personal Rank */}
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-[#FDF4F4] border border-[#7C1826]/15 rounded-2xl p-3">
          {myRankEntry ? (
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white font-mono font-extrabold tabular-nums">
                Rank #{myRankEntry.rank}
              </span>
              <span className="font-bold text-[#2B0B10] truncate max-w-[180px]">
                {myRankEntry.youtubeChannelTitle || myRankEntry.fullName}
              </span>
              <span className="text-[#6E1420]/45">·</span>
              <span className="font-mono font-bold text-[#7C1826] tabular-nums">
                {myRankEntry.points} pts
              </span>
            </div>
          ) : (
            <p className="text-xs text-[#6E1420]/80">
              Tap any channel card to view connected YouTube stats &amp; rank details.
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-[#6E1420]/55 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search YouTube channel..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
              />
            </div>
            {uniqueGames.length > 0 && (
              <select
                aria-label="Filter by favorite game"
                value={gameFilter}
                onChange={(e) => setGameFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
              >
                <option value="all">All Games</option>
                {uniqueGames.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Loading / Empty State */}
        {loading ? (
          <div className="relative z-10 py-14 text-center text-sm text-[#6E1420]/75">
            Loading YouTube channel rankings...
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="relative z-10 py-14 px-4 text-center space-y-2 rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15">
            <Youtube className="w-8 h-8 text-[#7C1826] mx-auto" />
            <p className="font-display text-lg font-bold uppercase text-[#2B0B10]">
              {entries.length === 0 ? 'No YouTube Channels Ranked Yet' : 'No Matching Channels Found'}
            </p>
            <p className="text-xs text-[#6E1420]/75 max-w-md mx-auto">
              {entries.length === 0
                ? 'Sign in with your Google account to connect your YouTube channel and earn livestream attendance points.'
                : 'Try clearing your search or game filter to see all ranked channels.'}
            </p>
          </div>
        ) : (
          <>
            {/* Top 3 Podium Stage (2 — 1 — 3 Alignment) */}
            {podiumEntries.length > 0 && (
              <div className="relative z-10 pt-8 pb-1">
                {/* Vertical Spotlight Beam Behind #1 */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-1/3 h-56 bg-gradient-to-b from-[#7C1826]/14 via-[#9E1F2E]/5 to-transparent blur-sm"
                  style={{ clipPath: 'polygon(22% 0%, 78% 0%, 100% 100%, 0% 100%)' }}
                />

                <div className="grid grid-cols-3 gap-2.5 sm:gap-6 items-end max-w-4xl mx-auto">
                  {/* RANK #2 (LEFT) */}
                  <div className="flex flex-col">
                    {second ? (
                      <button
                        type="button"
                        onClick={() => setSelectedEntry(second)}
                        className="group relative text-center rounded-2xl bg-[#FFFDFD] border-2 border-[#7C1826]/25 hover:border-[#7C1826]/60 overflow-hidden transition-all cursor-pointer shadow-md"
                      >
                        <div className="px-2 sm:px-4 pt-4 sm:pt-6 pb-3 sm:pb-4 space-y-2">
                          <div className="w-12 h-12 sm:w-20 sm:h-20 mx-auto rounded-2xl p-0.5 bg-[#7C1826]/25 shadow-sm">
                            <MemberAvatar
                              src={second.youtubeChannelAvatar || second.photoUrl}
                              name={second.youtubeChannelTitle || second.fullName}
                              accent={second.accentColor || 'red'}
                              className="w-full h-full rounded-[14px] text-lg sm:text-2xl"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-display font-bold text-xs sm:text-base text-[#2B0B10] truncate">
                              {second.youtubeChannelTitle || second.fullName}
                            </p>
                            {(second.youtubeChannelHandle || second.gamingHandle) && (
                              <p className="text-[10px] sm:text-xs font-mono text-[#6E1420]/70 truncate">
                                {second.youtubeChannelHandle || second.gamingHandle}
                              </p>
                            )}
                          </div>
                          <div>
                            <p className="font-display font-extrabold text-base sm:text-xl text-[#7C1826] tabular-nums leading-none">
                              {formatCompactPoints(second.points)}
                            </p>
                            <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-[#6E1420]/60 mt-1">
                              POINTS
                            </p>
                          </div>
                        </div>

                        {/* Rank 2 Striped Pedestal */}
                        <div
                          className="h-14 sm:h-20 border-t border-[#7C1826]/20 flex items-center justify-center"
                          style={{
                            backgroundImage:
                              'repeating-linear-gradient(-45deg, rgba(124,24,38,0.12), rgba(124,24,38,0.12) 10px, rgba(124,24,38,0.03) 10px, rgba(124,24,38,0.03) 20px)',
                          }}
                        >
                          <span className="font-display font-black text-2xl sm:text-4xl text-[#7C1826]/80">
                            2
                          </span>
                        </div>
                      </button>
                    ) : (
                      <div />
                    )}
                  </div>

                  {/* RANK #1 (CENTER, TALLEST, CROWN) */}
                  <div className="flex flex-col relative">
                    {first && (
                      <div className="relative">
                        <div className="absolute -top-6 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
                          <Crown className="w-7 h-7 sm:w-8 sm:h-8 text-[#7C1826] fill-[#7C1826] drop-shadow-sm" />
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedEntry(first)}
                          className="w-full group relative text-center rounded-2xl crimson-panel border border-white/25 hover:border-white/50 text-white overflow-hidden transition-all cursor-pointer shadow-xl"
                        >
                          <div className="px-2 sm:px-5 pt-5 sm:pt-7 pb-3 sm:pb-5 space-y-2.5">
                            <div className="w-14 h-14 sm:w-24 sm:h-24 mx-auto rounded-2xl p-0.5 bg-white/85 shadow-lg">
                              <MemberAvatar
                                src={first.youtubeChannelAvatar || first.photoUrl}
                                name={first.youtubeChannelTitle || first.fullName}
                                accent={first.accentColor || 'red'}
                                className="w-full h-full rounded-[14px] text-xl sm:text-3xl"
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="font-display font-extrabold text-xs sm:text-lg text-white truncate">
                                {first.youtubeChannelTitle || first.fullName}
                              </p>
                              {(first.youtubeChannelHandle || first.gamingHandle) && (
                                <p className="text-[10px] sm:text-xs font-mono text-[#FFB3BD] truncate">
                                  {first.youtubeChannelHandle || first.gamingHandle}
                                </p>
                              )}
                            </div>
                            <div>
                              <p className="font-display font-extrabold text-lg sm:text-2xl text-[#FFB3BD] tabular-nums leading-none">
                                {formatCompactPoints(first.points)}
                              </p>
                              <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-white/75 mt-1">
                                POINTS
                              </p>
                            </div>
                          </div>

                          {/* Rank 1 Striped Pedestal */}
                          <div
                            className="h-20 sm:h-28 border-t border-white/20 flex items-center justify-center"
                            style={{
                              backgroundImage:
                                'repeating-linear-gradient(-45deg, rgba(255,255,255,0.16), rgba(255,255,255,0.16) 10px, rgba(255,255,255,0.04) 10px, rgba(255,255,255,0.04) 20px)',
                            }}
                          >
                            <span className="font-display font-black text-3xl sm:text-5xl text-white">
                              1
                            </span>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* RANK #3 (RIGHT) */}
                  <div className="flex flex-col">
                    {third ? (
                      <button
                        type="button"
                        onClick={() => setSelectedEntry(third)}
                        className="group relative text-center rounded-2xl bg-[#FDF4F4] border-2 border-[#7C1826]/20 hover:border-[#7C1826]/55 overflow-hidden transition-all cursor-pointer shadow-md"
                      >
                        <div className="px-2 sm:px-4 pt-4 sm:pt-5 pb-3 sm:pb-4 space-y-2">
                          <div className="w-12 h-12 sm:w-20 sm:h-20 mx-auto rounded-2xl p-0.5 bg-[#7C1826]/20 shadow-sm">
                            <MemberAvatar
                              src={third.youtubeChannelAvatar || third.photoUrl}
                              name={third.youtubeChannelTitle || third.fullName}
                              accent={third.accentColor || 'red'}
                              className="w-full h-full rounded-[14px] text-lg sm:text-2xl"
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="font-display font-bold text-xs sm:text-base text-[#2B0B10] truncate">
                              {third.youtubeChannelTitle || third.fullName}
                            </p>
                            {(third.youtubeChannelHandle || third.gamingHandle) && (
                              <p className="text-[10px] sm:text-xs font-mono text-[#6E1420]/70 truncate">
                                {third.youtubeChannelHandle || third.gamingHandle}
                              </p>
                            )}
                          </div>
                          <div>
                            <p className="font-display font-extrabold text-base sm:text-xl text-[#7C1826] tabular-nums leading-none">
                              {formatCompactPoints(third.points)}
                            </p>
                            <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-widest text-[#6E1420]/60 mt-1">
                              POINTS
                            </p>
                          </div>
                        </div>

                        {/* Rank 3 Striped Pedestal */}
                        <div
                          className="h-11 sm:h-16 border-t border-[#7C1826]/18 flex items-center justify-center"
                          style={{
                            backgroundImage:
                              'repeating-linear-gradient(-45deg, rgba(124,24,38,0.10), rgba(124,24,38,0.10) 10px, rgba(124,24,38,0.02) 10px, rgba(124,24,38,0.02) 20px)',
                          }}
                        >
                          <span className="font-display font-black text-2xl sm:text-4xl text-[#7C1826]/70">
                            3
                          </span>
                        </div>
                      </button>
                    ) : (
                      <div />
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Ranked List Rows (#4+ or Filtered Results) */}
            {listEntries.length > 0 && (
              <div className="relative z-10 space-y-2.5 max-w-4xl mx-auto pt-2">
                {listEntries.map((entry) => {
                  const displayName = entry.youtubeChannelTitle || entry.fullName;
                  const displayAvatar = entry.youtubeChannelAvatar || entry.photoUrl;
                  const subtitleParts = [
                    entry.youtubeChannelHandle || entry.gamingHandle,
                    `${entry.streamsAttended} ${entry.streamsAttended === 1 ? 'stream' : 'streams'}`,
                  ].filter(Boolean);
                  const barPercent =
                    maxPoints > 0 ? Math.max(4, Math.min(100, Math.round((entry.points / maxPoints) * 100))) : 0;
                  const isTopTen = entry.rank <= 10;

                  return (
                    <button
                      key={entry.memberId}
                      type="button"
                      onClick={() => setSelectedEntry(entry)}
                      className="w-full text-left rounded-2xl bg-[#FDF4F4] hover:bg-white border border-[#7C1826]/18 hover:border-[#7C1826]/50 overflow-hidden transition-colors cursor-pointer block shadow-xs"
                    >
                      <div className="px-3.5 sm:px-5 py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl font-mono font-bold text-xs sm:text-sm flex items-center justify-center shrink-0 tabular-nums ${
                              isTopTen
                                ? 'bg-[#7C1826]/10 border border-[#7C1826]/35 text-[#7C1826]'
                                : 'bg-white border border-[#7C1826]/15 text-[#6E1420]/75'
                            }`}
                          >
                            {entry.rank}
                          </span>

                          <MemberAvatar
                            src={displayAvatar}
                            name={displayName}
                            accent={entry.accentColor || 'red'}
                            className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-[#7C1826]/20 shrink-0 text-sm"
                          />

                          <div className="min-w-0 space-y-1">
                            <p className="font-display font-bold text-sm sm:text-base text-[#2B0B10] truncate">
                              {displayName}
                            </p>
                            {subtitleParts.length > 0 && (
                              <p className="text-[11px] text-[#6E1420]/70 truncate">
                                {subtitleParts.join(' · ')}
                              </p>
                            )}
                            {entry.customBadges && entry.customBadges.length > 0 && (
                              <PublicCustomBadgesRow customBadges={entry.customBadges} maxVisible={2} />
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="font-display font-extrabold text-sm sm:text-lg text-[#7C1826] tabular-nums">
                            {formatCompactPoints(entry.points)}
                          </span>
                        </div>
                      </div>

                      {/* Bottom Progress Bar */}
                      <div className="h-[3px] w-full bg-[#7C1826]/10">
                        <div
                          className="h-full bg-gradient-to-r from-[#520F18] via-[#7C1826] to-[#9E1F2E] transition-all"
                          style={{ width: `${barPercent}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      <p className="text-xs text-[#6E1420]/75 text-center mt-4">
        Rankings reflect verified livestream attendance points for connected YouTube channels. Gmail addresses remain private.
      </p>

      {/* Floating Scroll-To-Top Button */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll back to top"
          className="fixed bottom-20 md:bottom-6 right-5 z-30 w-11 h-11 rounded-full bg-[#7C1826] text-white shadow-xl flex items-center justify-center hover:bg-[#520F18] transition-colors cursor-pointer"
        >
          <ChevronUp className="w-5 h-5" />
        </button>
      )}

      {/* YouTube Channel / Viewer Preview Modal */}
      {selectedEntry && (
        <LeaderboardMemberModal entry={selectedEntry} onClose={() => setSelectedEntry(null)} />
      )}
    </div>
  );
}

function LeaderboardMemberModal({
  entry,
  onClose,
}: {
  entry: LeaderboardEntry;
  onClose: () => void;
}) {
  useDynamicGoogleFont(entry.customFontName);
  const safeTheme = sanitizeCardTheme(entry.cardTheme || 'white');
  const safeAccent = sanitizeAccentColor(entry.accentColor || 'red');
  const themeStyle = THEME_CARD_STYLES[safeTheme];
  const fontMeta = resolveProfileFontFamily(entry.fontStyle, entry.customFontName);
  const nameEffectClass = getNameEffectClass(entry.nameEffect, safeAccent, themeStyle.isLight);
  const hasBanner = Boolean(entry.bannerUrl || (entry.bannerPreset && entry.bannerPreset !== 'none'));

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-[#2B0B10]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        className={`relative max-w-md w-full rounded-3xl border shadow-2xl overflow-hidden my-auto ${themeStyle.container}`}
      >
        <ProfileAnimationLayer
          animation={entry.cardAnimation}
          customAnimationUrl={entry.customAnimationUrl}
          animationOpacity={entry.animationOpacity}
          accentColor={safeAccent}
        />

        {hasBanner && (
          <ProfileBannerStrip
            bannerUrl={entry.bannerUrl}
            bannerPreset={entry.bannerPreset}
            heightClass="h-28"
            overlayText={entry.statusMood || undefined}
          />
        )}

        <div className={`relative z-10 p-6 space-y-5 ${hasBanner ? 'pt-4' : ''}`}>
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className={hasBanner ? '-mt-10' : ''}>
                <StyledProfileAvatar
                  photoUrl={entry.photoUrl || entry.youtubeChannelAvatar}
                  name={entry.youtubeChannelTitle || entry.fullName}
                  accentColor={safeAccent}
                  avatarFrame={entry.avatarFrame}
                  avatarShape={entry.avatarShape}
                  sizeClass="w-16 h-16"
                  textSizeClass="text-2xl"
                />
              </div>
              <div className="min-w-0">
                <p className={`text-[11px] font-mono uppercase font-bold ${themeStyle.metaText}`}>
                  Rank #{entry.rank} · {entry.rankTier || 'Viewer'}
                </p>
                <h3
                  style={{ fontFamily: fontMeta.fontFamily }}
                  className={`text-xl font-extrabold uppercase truncate mt-0.5 ${fontMeta.scaleClass} ${themeStyle.heading} ${nameEffectClass}`}
                >
                  {entry.youtubeChannelTitle || entry.fullName}
                </h3>
                {(entry.youtubeChannelHandle || entry.gamingHandle) && (
                  <p className={`text-xs font-mono truncate flex items-center gap-1.5 mt-0.5 ${themeStyle.subtext}`}>
                    {entry.youtubeChannelHandle ? (
                      <Youtube className="w-3.5 h-3.5 text-red-500 shrink-0" />
                    ) : (
                      <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{entry.youtubeChannelHandle || entry.gamingHandle}</span>
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close channel preview"
              className="p-1.5 rounded-lg opacity-75 hover:opacity-100 hover:bg-black/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!hasBanner && entry.statusMood && (
            <p className={`text-xs font-semibold ${themeStyle.metaText}`}>{entry.statusMood}</p>
          )}

          {entry.bio && <p className={`text-xs leading-relaxed ${themeStyle.subtext}`}>{entry.bio}</p>}

          <div className="grid grid-cols-3 gap-3 text-center text-xs">
            <div className="rounded-xl bg-black/10 border border-current/15 p-3">
              <p className="opacity-70 text-[10px] uppercase font-bold">Points</p>
              <p className="font-mono font-bold mt-0.5 tabular-nums">{entry.points.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-black/10 border border-current/15 p-3">
              <p className="opacity-70 text-[10px] uppercase font-bold">Streams</p>
              <p className="font-mono font-bold mt-0.5 tabular-nums">{entry.streamsAttended}</p>
            </div>
            <div className="rounded-xl bg-black/10 border border-current/15 p-3">
              <p className="opacity-70 text-[10px] uppercase font-bold">Subscribers</p>
              <p className="font-mono font-bold mt-0.5 tabular-nums">
                {entry.youtubeSubscriberCount ? formatCompactPoints(entry.youtubeSubscriberCount) : '—'}
              </p>
            </div>
          </div>

          {entry.customBadges && entry.customBadges.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-current/15">
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                Admin Awarded Badges ({entry.customBadges.length})
              </p>
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {entry.customBadges.map((award) => {
                  const hasBorder = award.badgeShowBorder !== false;
                  return (
                    <div
                      key={award.id}
                      className={`rounded-xl bg-black/10 p-2.5 flex items-center gap-2.5 ${
                        hasBorder ? 'border border-current/15' : ''
                      }`}
                    >
                      <CustomBadgeEmblem
                        title={award.badgeTitle}
                        tier={award.badgeTier}
                        icon={award.badgeIcon}
                        imageUrl={award.badgeImageUrl}
                        showBorder={hasBorder}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-extrabold uppercase truncate">{award.badgeTitle}</p>
                        <p className="text-[11px] opacity-80 truncate">{award.note || award.badgeDescription}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(entry.squadTag || entry.favoriteGame) && (
            <div className="flex flex-wrap items-center gap-3 text-xs pt-2 border-t border-current/15 opacity-90">
              {entry.squadTag && (
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Tag className="w-3.5 h-3.5" />
                  <span>{entry.squadTag}</span>
                </span>
              )}
              {entry.favoriteGame && (
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Main: {entry.favoriteGame}</span>
                </span>
              )}
            </div>
          )}

          {entry.youtubeChannelUrl && (
            <a
              href={entry.youtubeChannelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-smooth w-full py-2.5 px-4 rounded-xl bg-[#7C1826] hover:bg-[#6E1420] text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
            >
              <Youtube className="w-4 h-4" />
              <span>Open YouTube Channel</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
