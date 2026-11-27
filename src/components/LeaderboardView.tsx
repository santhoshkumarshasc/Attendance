import React, { useEffect, useMemo, useState } from 'react';
import { Award, Crown, Gamepad2, Medal, Search, Sparkles, Tag, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import type { LeaderboardEntry, ProfileAccentColor } from '../types/app';

const ACCENT_BADGE_BG: Record<ProfileAccentColor, string> = {
  red: 'bg-[#7C1826] text-white',
  gold: 'bg-amber-500 text-[#2B0B10]',
  emerald: 'bg-emerald-600 text-white',
  cyan: 'bg-cyan-600 text-white',
  violet: 'bg-violet-600 text-white',
};

export function LeaderboardView() {
  const { user } = useAuth();
  const [period, setPeriod] = useState<'all' | 'monthly' | 'weekly'>('all');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [gameFilter, setGameFilter] = useState('all');
  const [selectedEntry, setSelectedEntry] = useState<LeaderboardEntry | null>(null);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ entries: LeaderboardEntry[] }>(`/api/leaderboard?period=${period}`)
      .then((res) => setEntries(res.entries))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [period]);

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

  const topThree = filteredEntries.slice(0, 3);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8 text-[#2B0B10]">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#7C1826]">
            SodaCraftTamil Community Rankings
          </p>
          <h1 className="font-display text-4xl font-extrabold uppercase tracking-tight text-[#2B0B10] mt-1">
            Attendance Leaderboard
          </h1>
        </div>

        {/* Segmented Period Filter */}
        <div className="inline-flex items-center gap-1 p-1.5 rounded-xl crimson-card self-start sm:self-auto">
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
              className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                period === tab.id
                  ? 'bg-[#7C1826] text-white'
                  : 'text-[#6E1420] hover:bg-[#FDF4F4]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Personal Rank Highlight + Search/Game Filters */}
      <div className="crimson-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-[#2B0B10]">
        {myRankEntry ? (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white font-mono font-bold">
              Your Rank #{myRankEntry.rank}
            </span>
            <span className="font-semibold text-[#2B0B10]">{myRankEntry.fullName}</span>
            <span className="text-[#6E1420]/50">·</span>
            <span className="font-mono text-[#6E1420] tabular-nums">
              {myRankEntry.points} pts ({myRankEntry.streamsAttended} streams)
            </span>
          </div>
        ) : (
          <p className="text-xs text-[#6E1420]/80">
            Click any community member to preview their customized public squad card.
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-[#6E1420]/55 absolute left-3.5 top-3" />
            <input
              type="text"
              placeholder="Search name, @handle, squad..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
            />
          </div>
          <select
            aria-label="Filter by favorite game"
            value={gameFilter}
            onChange={(e) => setGameFilter(e.target.value)}
            className="px-4 py-2.5 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
          >
            <option value="all">All Games</option>
            {uniqueGames.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Top 3 Podium Cards */}
      {!loading && topThree.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {topThree.map((member) => {
            const isFirst = member.rank === 1;
            const accent = member.accentColor || 'red';
            return (
              <button
                key={member.memberId}
                type="button"
                onClick={() => setSelectedEntry(member)}
                className={`text-left rounded-[26px] p-7 flex flex-col justify-between gap-5 cursor-pointer transition-all ${
                  isFirst
                    ? 'crimson-panel crimson-panel-hover border border-white/25 text-white'
                    : 'crimson-card crimson-card-hover text-[#2B0B10]'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`font-display text-base font-bold uppercase ${
                      isFirst ? 'text-[#FFB3BD]' : 'text-[#7C1826]'
                    }`}
                  >
                    Rank #{member.rank}
                  </span>
                  {member.rank === 1 ? (
                    <Crown className="w-5 h-5 text-amber-300" />
                  ) : member.rank === 2 ? (
                    <Medal className="w-5 h-5 text-[#6E1420]/70" />
                  ) : (
                    <Award className="w-5 h-5 text-amber-600" />
                  )}
                </div>

                <div className="flex items-center gap-4">
                  {member.photoUrl ? (
                    <img
                      src={member.photoUrl}
                      alt={member.fullName}
                      referrerPolicy="no-referrer"
                      className={`w-14 h-14 rounded-xl object-cover border ${
                        isFirst ? 'border-white/30' : 'border-[#7C1826]/20'
                      }`}
                    />
                  ) : (
                    <div
                      className={`w-14 h-14 rounded-xl font-display font-bold text-xl flex items-center justify-center ${ACCENT_BADGE_BG[accent]}`}
                    >
                      {member.fullName.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2
                        className={`font-display text-xl font-bold uppercase truncate ${
                          isFirst ? 'text-white' : 'text-[#2B0B10]'
                        }`}
                      >
                        {member.fullName}
                      </h2>
                      {member.squadTag && (
                        <span
                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${
                            isFirst
                              ? 'bg-white/15 text-white border-white/25'
                              : 'bg-[#FDF4F4] text-[#6E1420] border-[#7C1826]/20'
                          }`}
                        >
                          {member.squadTag}
                        </span>
                      )}
                    </div>
                    {(member.gamingHandle || member.favoriteGame) && (
                      <p
                        className={`text-xs font-mono truncate ${
                          isFirst ? 'text-[#FFB3BD]' : 'text-[#7C1826]'
                        }`}
                      >
                        {[member.gamingHandle, member.favoriteGame].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    <p
                      className={`text-xs tabular-nums ${
                        isFirst ? 'text-white/80' : 'text-[#6E1420]/75'
                      }`}
                    >
                      {member.streamsAttended} livestreams attended
                    </p>
                  </div>
                </div>

                <div
                  className={`pt-4 border-t flex items-center justify-between text-xs w-full ${
                    isFirst ? 'border-white/15' : 'border-[#7C1826]/12'
                  }`}
                >
                  <span
                    className={`uppercase font-bold ${
                      isFirst ? 'text-white/75' : 'text-[#6E1420]/70'
                    }`}
                  >
                    {member.rankTier || 'Attendance Points'}
                  </span>
                  <span
                    className={`font-display text-2xl font-bold tabular-nums ${
                      isFirst ? 'text-white' : 'text-[#2B0B10]'
                    }`}
                  >
                    {member.points} pts
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Full Leaderboard Table */}
      <div className="crimson-card rounded-[24px] overflow-hidden text-[#2B0B10]">
        {loading ? (
          <div className="p-8 text-sm text-[#6E1420]/75">Loading leaderboard rankings...</div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6E1420]/75">
            No matching community members found for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#7C1826]/12 text-xs font-bold uppercase text-[#6E1420]/70 bg-[#FDF4F4]/60">
                  <th className="py-3.5 px-6">Rank</th>
                  <th className="py-3.5 px-4">Community Member</th>
                  <th className="py-3.5 px-4">Tier</th>
                  <th className="py-3.5 px-4 text-right">Streams</th>
                  <th className="py-3.5 px-6 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#7C1826]/10 text-sm">
                {filteredEntries.map((entry) => {
                  const accent = entry.accentColor || 'red';
                  return (
                    <tr
                      key={entry.memberId}
                      onClick={() => setSelectedEntry(entry)}
                      className="hover:bg-[#FDF4F4]/70 cursor-pointer"
                    >
                      <td className="py-3.5 px-6 font-mono font-bold text-[#7C1826] tabular-nums">
                        #{entry.rank}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          {entry.photoUrl ? (
                            <img
                              src={entry.photoUrl}
                              alt={entry.fullName}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-xl object-cover border border-[#7C1826]/20"
                            />
                          ) : (
                            <span
                              className={`w-8 h-8 rounded-xl text-xs font-bold flex items-center justify-center ${ACCENT_BADGE_BG[accent]}`}
                            >
                              {entry.fullName.charAt(0).toUpperCase()}
                            </span>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-[#2B0B10]">{entry.fullName}</span>
                              {entry.squadTag && (
                                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#FDF4F4] text-[#6E1420] border border-[#7C1826]/20">
                                  {entry.squadTag}
                                </span>
                              )}
                            </div>
                            {(entry.gamingHandle || entry.favoriteGame) && (
                              <span className="text-[11px] font-mono text-[#7C1826] block">
                                {[entry.gamingHandle, entry.favoriteGame].filter(Boolean).join(' · ')}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#6E1420]/80 whitespace-nowrap">
                        {entry.rankTier || 'Bronze Viewer'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#6E1420]/80 tabular-nums">
                        {entry.streamsAttended}
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono font-bold text-[#2B0B10] tabular-nums">
                        {entry.points}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs text-[#6E1420]/75 text-center">
        Member Gmail addresses, Register Numbers, Roll Numbers, and Discord IDs are kept private and are never shown on the public leaderboard.
      </p>

      {/* Public Member Card Inspector */}
      {selectedEntry && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#2B0B10]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            className={`max-w-md w-full rounded-3xl border p-6 space-y-5 shadow-2xl ${
              selectedEntry.cardTheme === 'red'
                ? 'crimson-panel border-white/25 text-white'
                : selectedEntry.cardTheme === 'black'
                ? 'bg-[#18070A] border-[#7C1826]/40 text-white'
                : 'bg-[#FFFDFD] border-[#7C1826]/25 text-[#2B0B10]'
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                {selectedEntry.photoUrl ? (
                  <img
                    src={selectedEntry.photoUrl}
                    alt={selectedEntry.fullName}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-2xl object-cover border border-white/25 shrink-0"
                  />
                ) : (
                  <div
                    className={`w-16 h-16 rounded-2xl font-display text-2xl font-bold flex items-center justify-center shrink-0 ${
                      ACCENT_BADGE_BG[selectedEntry.accentColor || 'red']
                    }`}
                  >
                    {selectedEntry.fullName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-mono uppercase opacity-75">Rank #{selectedEntry.rank}</p>
                  <h3 className="font-display text-2xl font-bold uppercase truncate">
                    {selectedEntry.fullName}
                  </h3>
                  {selectedEntry.gamingHandle && (
                    <p className="text-xs font-mono opacity-90 flex items-center gap-1.5">
                      <Gamepad2 className="w-3.5 h-3.5" />
                      <span>{selectedEntry.gamingHandle}</span>
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEntry(null)}
                aria-label="Close member preview"
                className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedEntry.bio && (
              <p className="text-xs opacity-90 leading-relaxed">{selectedEntry.bio}</p>
            )}

            <div className="grid grid-cols-3 gap-3 text-center text-xs pt-1">
              <div className="rounded-xl bg-black/10 border border-current/15 p-3">
                <p className="opacity-70 text-[10px] uppercase font-bold">Tier</p>
                <p className="font-bold mt-0.5 truncate">{selectedEntry.rankTier || 'Viewer'}</p>
              </div>
              <div className="rounded-xl bg-black/10 border border-current/15 p-3">
                <p className="opacity-70 text-[10px] uppercase font-bold">Points</p>
                <p className="font-mono font-bold mt-0.5 tabular-nums">{selectedEntry.points}</p>
              </div>
              <div className="rounded-xl bg-black/10 border border-current/15 p-3">
                <p className="opacity-70 text-[10px] uppercase font-bold">Streams</p>
                <p className="font-mono font-bold mt-0.5 tabular-nums">
                  {selectedEntry.streamsAttended}
                </p>
              </div>
            </div>

            {(selectedEntry.squadTag || selectedEntry.favoriteGame) && (
              <div className="flex flex-wrap items-center gap-3 text-xs pt-2 border-t border-current/15 opacity-90">
                {selectedEntry.squadTag && (
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Tag className="w-3.5 h-3.5" />
                    <span>{selectedEntry.squadTag}</span>
                  </span>
                )}
                {selectedEntry.favoriteGame && (
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Main: {selectedEntry.favoriteGame}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
