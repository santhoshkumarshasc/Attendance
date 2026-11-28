import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Gamepad2,
  Megaphone,
  Search,
  Sparkles,
  Tag,
  Users,
  X,
  Youtube,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import { subscribeToCommunityChanges } from '../lib/firebaseBackend';
import { CustomBadgeEmblem, PublicCustomBadgesRow } from './AchievementBadgeEmblem';
import type {
  AppPage,
  CommunityHubResponse,
  ProfileAccentColor,
  PublicRosterMember,
} from '../types/app';

interface CommunityViewProps {
  onNavigate: (page: AppPage) => void;
}

const ACCENT_AVATAR_BG: Record<ProfileAccentColor, string> = {
  red: 'bg-[#7C1826] text-white',
  gold: 'bg-amber-500 text-[#2B0B10]',
  emerald: 'bg-emerald-600 text-white',
  cyan: 'bg-cyan-600 text-white',
  violet: 'bg-violet-600 text-white',
};

const ACCENT_TEXT: Record<ProfileAccentColor, string> = {
  red: 'text-[#7C1826]',
  gold: 'text-amber-700',
  emerald: 'text-emerald-700',
  cyan: 'text-cyan-700',
  violet: 'text-violet-700',
};

export function CommunityView({ onNavigate }: CommunityViewProps) {
  const { user, signInWithGoogle, authBusy } = useAuth();
  const [hub, setHub] = useState<CommunityHubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [votingPollId, setVotingPollId] = useState<number | null>(null);
  const [voteNotice, setVoteNotice] = useState<string | null>(null);
  const [voteError, setVoteError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [gameFilter, setGameFilter] = useState('all');
  const [selectedMember, setSelectedMember] = useState<PublicRosterMember | null>(null);

  const loadHub = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest<CommunityHubResponse>('/api/community', {
          requireAuth: Boolean(user),
        });
        setHub(res);
      } catch {
        // Non-fatal
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user]
  );

  useEffect(() => {
    void loadHub(false);
    let debounceTimer: number | null = null;
    const unsubscribe = subscribeToCommunityChanges(() => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        void loadHub(true);
      }, 250);
    });
    return () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, [loadHub]);

  const handleVote = async (pollId: number, optionIndex: number) => {
    setVoteError(null);
    setVoteNotice(null);
    if (!user) {
      void signInWithGoogle();
      return;
    }
    if (user.status !== 'approved') {
      setVoteError('Only active accounts can vote in community polls.');
      return;
    }
    setVotingPollId(pollId);
    try {
      const res = await apiRequest<{ message: string }>(`/api/community/polls/${pollId}/vote`, {
        method: 'POST',
        requireAuth: true,
        body: { optionIndex },
      });
      setVoteNotice(res.message);
      await loadHub();
    } catch (err) {
      setVoteError(err instanceof Error ? err.message : 'Unable to submit your vote.');
    } finally {
      setVotingPollId(null);
    }
  };

  const uniqueGames = useMemo(() => {
    const games = new Set<string>();
    for (const m of hub?.roster || []) {
      if (m.favoriteGame) games.add(m.favoriteGame);
    }
    return Array.from(games).sort((a, b) => a.localeCompare(b));
  }, [hub]);

  const filteredRoster = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (hub?.roster || []).filter((m) => {
      if (gameFilter !== 'all' && m.favoriteGame !== gameFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        (m.youtubeChannelTitle || '').toLowerCase().includes(q) ||
        (m.youtubeChannelHandle || '').toLowerCase().includes(q) ||
        m.gamingHandle.toLowerCase().includes(q) ||
        m.favoriteGame.toLowerCase().includes(q) ||
        m.squadTag.toLowerCase().includes(q)
      );
    });
  }, [hub, search, gameFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10 text-[#2B0B10]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#7C1826]">
            SodaCraftTamil Squad Center
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-[#2B0B10] mt-1">
            Community Hub
          </h1>
          <p className="text-sm text-[#6E1420]/80 mt-2 max-w-2xl">
            Vote in stream polls, follow upcoming schedules and community events, and explore the verified member roster.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {user?.role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="btn-smooth px-4 py-2.5 rounded-xl crimson-card text-xs font-bold uppercase tracking-wider text-[#6E1420] hover:bg-white cursor-pointer"
            >
              Manage Polls &amp; Notices
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('live')}
            className="btn-smooth px-4 py-2.5 rounded-xl bg-[#7C1826] text-xs font-bold uppercase tracking-wider text-white hover:bg-[#6E1420] cursor-pointer"
          >
            Live Attendance
          </button>
        </div>
      </div>

      {/* Notices & Polls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Schedule & Community Notices */}
        <div className="lg:col-span-6 crimson-card rounded-[28px] p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Megaphone className="w-5 h-5 text-[#7C1826]" />
              <h2 className="font-display text-2xl font-bold uppercase text-[#6E1420]">
                Notices &amp; Stream Schedule
              </h2>
            </div>
            <span className="text-xs font-mono text-[#6E1420]/70 tabular-nums">
              Admin Posts · {hub?.notices.length ?? 0}
            </span>
          </div>

          {loading ? (
            <p className="text-sm text-[#6E1420]/75">Loading community notices...</p>
          ) : !hub || hub.notices.length === 0 ? (
            <div className="rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 p-6 text-center space-y-2">
              <p className="text-sm text-[#6E1420]/80">
                No announcements or event schedules have been posted yet.
              </p>
              {user?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="btn-smooth px-4 py-2 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase cursor-pointer mt-2"
                >
                  Post First Notice
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              {hub.notices.map((notice) => (
                <div
                  key={notice.id}
                  className="rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold uppercase tracking-wider text-[#7C1826]">
                      {notice.category}
                      {notice.isPinned ? ' · Pinned' : ''}
                    </span>
                    <span className="text-[#6E1420]/70 font-mono tabular-nums">
                      {notice.eventDate
                        ? `Event: ${notice.eventDate}`
                        : new Date(notice.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold uppercase text-[#2B0B10]">
                    {notice.title}
                  </h3>
                  <p className="text-xs text-[#2B0B10]/80 leading-relaxed">{notice.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Community Polls */}
        <div className="lg:col-span-6 crimson-card rounded-[28px] p-6 sm:p-7 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BarChart3 className="w-5 h-5 text-[#7C1826]" />
              <h2 className="font-display text-2xl font-bold uppercase text-[#6E1420]">
                Live Community Polls
              </h2>
            </div>
            <span className="text-xs font-mono text-[#6E1420]/70 tabular-nums">
              Admin Polls · {hub?.polls.length ?? 0}
            </span>
          </div>

          {voteNotice && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-900 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{voteNotice}</span>
            </div>
          )}
          {voteError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-900">
              {voteError}
            </div>
          )}

          {loading ? (
            <p className="text-sm text-[#6E1420]/75">Loading polls...</p>
          ) : !hub || hub.polls.length === 0 ? (
            <div className="rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 p-6 text-center space-y-2">
              <p className="text-sm text-[#6E1420]/80">
                No community polls are active right now. Check back before the next livestream!
              </p>
              {user?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="btn-smooth px-4 py-2 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase cursor-pointer mt-2"
                >
                  Create a Poll
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {hub.polls.map((poll) => (
                <div
                  key={poll.id}
                  className="rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-lg font-bold uppercase text-[#2B0B10] leading-snug">
                      {poll.question}
                    </h3>
                    <span
                      className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded shrink-0 ${
                        poll.isOpen
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-[#7C1826]/10 text-[#6E1420]/70'
                      }`}
                    >
                      {poll.isOpen ? 'Open' : 'Closed'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {poll.options.map((opt) => {
                      const pct =
                        poll.totalVotes > 0 ? Math.round((opt.votes / poll.totalVotes) * 100) : 0;
                      const isMyVote = poll.myVote === opt.index;
                      return (
                        <button
                          key={opt.index}
                          type="button"
                          disabled={!poll.isOpen || votingPollId === poll.id || authBusy}
                          onClick={() => void handleVote(poll.id, opt.index)}
                          className={`w-full text-left relative overflow-hidden rounded-xl border p-3 transition-colors cursor-pointer disabled:cursor-default ${
                            isMyVote
                              ? 'border-[#7C1826] bg-white'
                              : 'border-[#7C1826]/20 bg-white hover:border-[#7C1826]/50'
                          }`}
                        >
                          <div
                            className="absolute inset-y-0 left-0 bg-[#7C1826]/15 transition-all"
                            style={{ width: `${pct}%` }}
                            aria-hidden="true"
                          />
                          <div className="relative flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#2B0B10] flex items-center gap-2">
                              <span>{opt.label}</span>
                              {isMyVote && (
                                <span className="text-[10px] font-bold uppercase text-[#7C1826]">
                                  (Voted)
                                </span>
                              )}
                            </span>
                            <span className="font-mono text-[#6E1420] tabular-nums shrink-0">
                              {pct}% ({opt.votes})
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-[#6E1420]/75 pt-1">
                    <span className="font-mono tabular-nums">{poll.totalVotes} total votes</span>
                    {!user && poll.isOpen && (
                      <button
                        type="button"
                        onClick={() => void signInWithGoogle()}
                        className="text-[#7C1826] font-bold uppercase hover:underline cursor-pointer"
                      >
                        Sign in to vote
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Verified Squad Roster */}
      <div className="crimson-card rounded-[28px] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#7C1826]">
              <Users className="w-4 h-4" />
              <span>Verified Squad Roster</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-[#2B0B10]">
              Community Members ({filteredRoster.length})
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-[#6E1420]/55 absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Search name, @handle, squad..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 text-xs text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
              />
            </div>
            <select
              aria-label="Filter by favorite game"
              value={gameFilter}
              onChange={(e) => setGameFilter(e.target.value)}
              className="px-4 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 text-xs text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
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

        {loading ? (
          <p className="text-sm text-[#6E1420]/75">Loading verified squad roster...</p>
        ) : filteredRoster.length === 0 ? (
          <p className="text-sm text-[#6E1420]/75 py-6 text-center">
            No verified members match your search or game filter.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRoster.map((member) => (
              <button
                key={member.memberId}
                type="button"
                onClick={() => setSelectedMember(member)}
                className="text-left rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 hover:border-[#7C1826]/50 p-5 space-y-3 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3.5">
                  {member.photoUrl ? (
                    <img
                      src={member.photoUrl}
                      alt={member.fullName}
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-xl object-cover border border-[#7C1826]/20 shrink-0"
                    />
                  ) : (
                    <div
                      className={`w-12 h-12 rounded-xl font-display font-bold text-lg flex items-center justify-center shrink-0 ${
                        ACCENT_AVATAR_BG[member.accentColor]
                      }`}
                    >
                      {member.fullName.charAt(0).toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="font-display text-lg font-bold uppercase text-[#2B0B10] truncate">
                      {member.youtubeChannelTitle || member.fullName}
                    </p>
                    <p className={`text-xs font-mono truncate flex items-center gap-1.5 ${ACCENT_TEXT[member.accentColor]}`}>
                      {member.youtubeChannelHandle && <Youtube className="w-3.5 h-3.5 text-red-600 shrink-0" />}
                      <span className="truncate">
                        {member.youtubeChannelHandle || member.gamingHandle || member.rankTier}
                      </span>
                    </p>
                  </div>
                </div>

                {member.bio && (
                  <p className="text-xs text-[#2B0B10]/80 line-clamp-2 leading-relaxed">{member.bio}</p>
                )}

                {member.customBadges && member.customBadges.length > 0 && (
                  <PublicCustomBadgesRow customBadges={member.customBadges} maxVisible={2} />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#7C1826]/10 text-[11px] text-[#6E1420]/80">
                  <span className="truncate">
                    {[member.squadTag, member.favoriteGame, member.rankTier].filter(Boolean).join(' · ')}
                  </span>
                  <span className="font-mono font-bold text-[#2B0B10] tabular-nums shrink-0">
                    {member.points} pts
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}

        <p className="text-xs text-[#6E1420]/70 text-center pt-2">
          Personal Gmail addresses and private Discord usernames are never displayed publicly.
        </p>
      </div>

      {/* Public Member Card Modal */}
      {selectedMember && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#2B0B10]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            className={`max-w-md w-full rounded-3xl border p-6 space-y-5 shadow-2xl ${
              selectedMember.cardTheme === 'red'
                ? 'crimson-panel border-white/25 text-white'
                : selectedMember.cardTheme === 'black'
                ? 'bg-[#18070A] border-[#7C1826]/40 text-white'
                : 'bg-[#FFFDFD] border-[#7C1826]/25 text-[#2B0B10]'
            }`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                {selectedMember.photoUrl ? (
                  <img
                    src={selectedMember.photoUrl}
                    alt={selectedMember.fullName}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-2xl object-cover border border-white/25 shrink-0"
                  />
                ) : (
                  <div
                    className={`w-16 h-16 rounded-2xl font-display text-2xl font-bold flex items-center justify-center shrink-0 ${
                      ACCENT_AVATAR_BG[selectedMember.accentColor]
                    }`}
                  >
                    {selectedMember.fullName.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="font-display text-2xl font-bold uppercase truncate">
                    {selectedMember.youtubeChannelTitle || selectedMember.fullName}
                  </h3>
                  {selectedMember.youtubeChannelHandle ? (
                    <p className="text-xs font-mono opacity-90 flex items-center gap-1.5">
                      <Youtube className="w-3.5 h-3.5 text-red-500" />
                      <span>{selectedMember.youtubeChannelHandle}</span>
                    </p>
                  ) : selectedMember.gamingHandle ? (
                    <p className="text-xs font-mono opacity-90 flex items-center gap-1.5">
                      <Gamepad2 className="w-3.5 h-3.5" />
                      <span>{selectedMember.gamingHandle}</span>
                    </p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMember(null)}
                aria-label="Close member card"
                className="p-1.5 rounded-lg hover:bg-black/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedMember.bio && (
              <p className="text-xs opacity-90 leading-relaxed">{selectedMember.bio}</p>
            )}

            <div className="grid grid-cols-3 gap-3 text-center text-xs pt-2">
              <div className="rounded-xl bg-black/10 border border-current/15 p-3">
                <p className="opacity-70 text-[10px] uppercase font-bold">Tier</p>
                <p className="font-bold mt-0.5 truncate">{selectedMember.rankTier}</p>
              </div>
              <div className="rounded-xl bg-black/10 border border-current/15 p-3">
                <p className="opacity-70 text-[10px] uppercase font-bold">Points</p>
                <p className="font-mono font-bold mt-0.5 tabular-nums">{selectedMember.points}</p>
              </div>
              <div className="rounded-xl bg-black/10 border border-current/15 p-3">
                <p className="opacity-70 text-[10px] uppercase font-bold">Streams</p>
                <p className="font-mono font-bold mt-0.5 tabular-nums">
                  {selectedMember.streamsAttended}
                </p>
              </div>
            </div>

            {selectedMember.customBadges && selectedMember.customBadges.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-current/15">
                <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                  Admin Awarded Badges ({selectedMember.customBadges.length})
                </p>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {selectedMember.customBadges.map((award) => {
                    const hasBorder = award.badgeShowBorder !== false;
                    return (
                      <div
                        key={award.id}
                        className={`rounded-xl bg-black/10 p-2 flex items-center gap-2.5 ${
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
                          <p className="text-[11px] opacity-80 truncate">
                            {award.note || award.badgeDescription}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(selectedMember.squadTag || selectedMember.favoriteGame || selectedMember.youtubeChannelUrl) && (
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-current/15 opacity-90">
                <div className="flex flex-wrap items-center gap-3">
                  {selectedMember.squadTag && (
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Tag className="w-3.5 h-3.5" />
                      <span>{selectedMember.squadTag}</span>
                    </span>
                  )}
                  {selectedMember.favoriteGame && (
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Main: {selectedMember.favoriteGame}</span>
                    </span>
                  )}
                </div>
                {selectedMember.youtubeChannelUrl && (
                  <a
                    href={selectedMember.youtubeChannelUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-bold hover:underline"
                  >
                    <span>YouTube Channel</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
