import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  Lock,
  Radio,
  RefreshCw,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import {
  subscribeToPublicLivestreams,
  subscribeToUserAttendanceForStream,
} from '../lib/firebaseBackend';
import { AchievementBadgeEmblem } from './AchievementBadgeEmblem';
import { BRAND_LOGO_URL as BRAND_IMAGE_URL } from '../lib/brandAssets';
import type { AchievementBadge, AppPage, LiveStatusResponse, LiveStream } from '../types/app';

interface LiveAttendanceViewProps {
  liveStatus: LiveStatusResponse | null;
  onRefreshLive: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
}

export function LiveAttendanceView({
  liveStatus,
  onRefreshLive,
  onNavigate,
}: LiveAttendanceViewProps) {
  const { user, firebaseUser, signInWithGoogle, authBusy, refreshProfile } = useAuth();
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [unlockedBadges, setUnlockedBadges] = useState<AchievementBadge[]>([]);
  const [alreadyMarked, setAlreadyMarked] = useState(false);
  const [pastStreams, setPastStreams] = useState<LiveStream[]>([]);
  const [streamSearch, setStreamSearch] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);
  const [confirmDeleteVideoId, setConfirmDeleteVideoId] = useState<string | null>(null);
  const [deletingStream, setDeletingStream] = useState(false);

  const liveStream = liveStatus?.liveStream;
  const upcomingStreams = liveStatus?.upcomingStreams || [];
  const channelName = liveStatus?.channelInfo.channelName || 'SodaCraftTamil';
  const channelHandle = liveStatus?.channelInfo.channelHandle || '@SodaCraftTamil';
  const channelLogo = liveStatus?.channelInfo.channelLogo || BRAND_IMAGE_URL;
  const isLive = Boolean(liveStream && liveStream.status === 'live');
  const attendanceOpen = Boolean(liveStream?.attendanceOpen);

  useEffect(() => {
    const unsubscribe = subscribeToPublicLivestreams((streams) => {
      setPastStreams(streams);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!firebaseUser || !user || !isLive || !liveStream?.videoId) {
      setAlreadyMarked(false);
      return;
    }
    const unsubscribe = subscribeToUserAttendanceForStream(
      firebaseUser.uid,
      liveStream.videoId,
      (marked) => setAlreadyMarked(marked)
    );
    return () => unsubscribe();
  }, [firebaseUser?.uid, user?.id, isLive, liveStream?.videoId]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshLive();
    } finally {
      setRefreshing(false);
    }
  };

  const handleCopyPortalLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const mergedPastStreams = React.useMemo(() => {
    const byId = new Map<string, LiveStream>();
    for (const s of pastStreams) {
      if (s.videoId) byId.set(s.videoId, s);
    }
    if (liveStream?.videoId && !byId.has(liveStream.videoId)) {
      byId.set(liveStream.videoId, liveStream);
    }
    for (const yt of liveStatus?.recentYouTubeStreams || []) {
      if (!yt.videoId || byId.has(yt.videoId)) continue;
      byId.set(yt.videoId, {
        videoId: yt.videoId,
        title: yt.title,
        thumbnailUrl: yt.thumbnailUrl,
        channelId: liveStatus?.channelInfo.channelId || '',
        channelName,
        channelLogo,
        youtubeUrl: yt.youtubeUrl,
        startedAt: liveStatus?.lastCheckedAt || new Date().toISOString(),
        endedAt: liveStatus?.lastCheckedAt || null,
        status: 'ended',
        attendanceOpen: false,
        attendanceCount: 0,
      });
    }
    return Array.from(byId.values()).sort(
      (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
    );
  }, [pastStreams, liveStream, liveStatus?.recentYouTubeStreams, liveStatus?.channelInfo.channelId, liveStatus?.lastCheckedAt, channelName, channelLogo]);

  const filteredPastStreams = mergedPastStreams.filter((s) =>
    streamSearch.trim() ? s.title.toLowerCase().includes(streamSearch.trim().toLowerCase()) : true
  );

  const handleAdminDeleteStream = async (videoId: string) => {
    setDeletingStream(true);
    try {
      await apiRequest(`/api/admin/livestreams/${encodeURIComponent(videoId)}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmDeleteVideoId(null);
      setPastStreams((prev) => prev.filter((s) => s.videoId !== videoId));
      await onRefreshLive();
    } catch {
      // Non-fatal
    } finally {
      setDeletingStream(false);
    }
  };

  const handleMarkAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSuccessBanner(null);
    setSubmitting(true);

    try {
      const res = await apiRequest<{
        message: string;
        markedAt: string;
        pointsAwarded: number;
        newlyUnlockedBadges?: AchievementBadge[];
      }>('/api/attendance/mark', {
        method: 'POST',
        requireAuth: true,
        body: { code: code.trim() },
      });
      setSuccessBanner(res.message);
      setUnlockedBadges(res.newlyUnlockedBadges || []);
      setAlreadyMarked(true);
      setCode('');
      // Real-time Firestore listeners update user profile & live count immediately; trigger background sync without blocking UI
      void refreshProfile().catch(() => {});
      void onRefreshLive().catch(() => {});
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to mark attendance.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10 text-[#2B0B10]">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#7C1826]">
            {channelHandle} Current &amp; Upcoming Livestream
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-extrabold uppercase tracking-tight text-[#2B0B10] mt-1">
            Livestream &amp; Attendance
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void handleCopyPortalLink()}
            className="btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl crimson-card text-xs font-bold uppercase tracking-wide text-[#6E1420] hover:bg-white cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5 text-[#7C1826]" />
            <span>{linkCopied ? 'Link Copied!' : 'Share Portal'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing}
            className="btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wide hover:bg-[#6E1420] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Checking Stream...' : 'Refresh Live Status'}</span>
          </button>
        </div>
      </div>

      {/* Studio Split Stage */}
      {isLive && liveStream ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Livestream Video Player / Broadcast Stage */}
          <div className="lg:col-span-7 rounded-[28px] crimson-panel text-white overflow-hidden border border-white/25 flex flex-col">
            <div className="aspect-video w-full bg-[#18070A] relative">
              <iframe
                src={`https://www.youtube.com/embed/${liveStream.videoId}`}
                title={liveStream.title}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>

            <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-white/15">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5 text-xs text-[#FFB3BD] font-bold uppercase tracking-wider">
                  <Radio className="w-3.5 h-3.5" />
                  <span>LIVE NOW</span>
                  {liveStream.watchingText && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-white tabular-nums">{liveStream.watchingText}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="text-white/80 tabular-nums">
                    Started{' '}
                    {new Date(liveStream.startedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="font-display text-xl font-bold uppercase">{liveStream.title}</p>
              </div>
              <a
                href={liveStream.youtubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-white hover:text-[#FFB3BD] whitespace-nowrap shrink-0"
              >
                <span>Open on YouTube</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Right: Enter Code Card */}
          <div className="lg:col-span-5 rounded-[28px] crimson-card text-[#2B0B10] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#7C1826]">
                  <KeyRound className="w-4 h-4" />
                  <span>Today&apos;s Attendance</span>
                </span>
                <span className="px-3 py-1 rounded-xl bg-[#FDF4F4] border border-[#7C1826]/20 text-xs font-mono font-bold tabular-nums text-[#6E1420]">
                  {liveStatus?.currentAttendanceCount ?? 0} Verified
                </span>
              </div>

              <h2 className="font-display text-3xl font-extrabold uppercase leading-tight text-[#2B0B10]">
                Enter Current Livestream Code
              </h2>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-[#FDF4F4] border border-[#7C1826]/15 rounded-xl p-3.5">
                  <p className="text-[#6E1420]/70 uppercase text-[11px] font-bold">Attendance Gate</p>
                  <p className="font-bold text-sm mt-1 text-[#2B0B10]">
                    {attendanceOpen ? 'Open Now' : 'Waiting for Code'}
                  </p>
                </div>
                <div className="bg-[#FDF4F4] border border-[#7C1826]/15 rounded-xl p-3.5">
                  <p className="text-[#6E1420]/70 uppercase text-[11px] font-bold">Code Validity</p>
                  <p className="font-bold text-sm mt-1 text-[#2B0B10]">
                    {attendanceOpen ? 'Until Live Ends' : '—'}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-[#FDF4F4] border border-[#7C1826]/20 text-[#2B0B10] rounded-2xl p-6 space-y-4">
              {successBanner || alreadyMarked ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5 text-emerald-700">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <p className="font-bold text-sm text-[#2B0B10]">
                      {successBanner || 'Congratulations! Your Attendance Has Been Successfully Marked.'}
                    </p>
                  </div>
                  <p className="text-xs text-[#6E1420]/80">
                    Your attendance is saved with a server timestamp and added to your leaderboard points.
                  </p>
                  {unlockedBadges.length > 0 && (
                    <div className="rounded-xl bg-white border border-amber-300/80 p-3 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                        Achievement Badge{unlockedBadges.length > 1 ? 's' : ''} Unlocked!
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {unlockedBadges.map((b) => (
                          <div
                            key={b.id}
                            className="inline-flex items-center gap-2 pr-3 pl-1 py-1 rounded-xl bg-[#FDF4F4] border border-[#7C1826]/20"
                          >
                            <AchievementBadgeEmblem badge={b} size="sm" />
                            <div>
                              <p className="text-xs font-bold text-[#2B0B10] leading-tight">
                                {b.badgeTitle || b.label}
                              </p>
                              <p className="text-[10px] uppercase font-semibold text-[#7C1826]">
                                {b.tier} Badge
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="btn-smooth w-full py-3 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
                  >
                    View My Dashboard
                  </button>
                </div>
              ) : !user ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#6E1420]/80 leading-relaxed">
                    Sign in with your YouTube channel account first, then enter today&apos;s attendance code for the current livestream.
                  </p>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void signInWithGoogle()}
                    className="btn-smooth w-full py-3.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
                  >
                    {authBusy ? 'Connecting YouTube...' : 'Sign in with YouTube to Enter Code'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleMarkAttendance} className="space-y-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold uppercase tracking-wide text-[#6E1420]">
                      Attendance Code
                    </span>
                    <span className="font-mono text-[#6E1420]/75 truncate max-w-[180px]">
                      {user.youtubeChannelHandle || user.youtubeChannelTitle || user.fullName}
                    </span>
                  </div>

                  <input
                    id="attendance-code"
                    type="text"
                    required
                    disabled={!attendanceOpen || submitting}
                    placeholder={attendanceOpen ? 'ENTER STREAM CODE' : 'CODE NOT OPENED YET'}
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.toUpperCase());
                      if (submitError) setSubmitError(null);
                    }}
                    className="w-full px-4 py-3.5 rounded-xl border-2 border-[#7C1826]/25 bg-white font-mono text-base font-bold tracking-widest text-center uppercase text-[#2B0B10] placeholder:text-[#6E1420]/40 focus:outline-none focus:border-[#7C1826] disabled:opacity-50"
                  />

                  {!attendanceOpen && liveStream.autoDetected && (
                    <div className="p-3 rounded-xl bg-white border border-[#7C1826]/20 text-xs text-[#6E1420] space-y-2">
                      <p>
                        Auto-detected live on YouTube. The attendance code box unlocks automatically once an Admin opens attendance.
                      </p>
                      {user.role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => onNavigate('admin')}
                          className="btn-smooth w-full py-2 rounded-lg bg-[#7C1826] text-white text-[11px] font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
                        >
                          Open Admin Panel to View Code
                        </button>
                      )}
                    </div>
                  )}

                  {submitError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={!attendanceOpen || submitting || !code.trim()}
                    className="btn-smooth w-full py-3.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {submitting ? 'Verifying Code...' : 'Mark Attendance'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Offline State */
        <div className="space-y-6">
          <div className="rounded-[28px] crimson-card overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-7 relative min-h-[290px] bg-[#2B080D]">
                <img
                  src={upcomingStreams[0]?.thumbnailUrl || channelLogo}
                  alt={upcomingStreams[0]?.title || `${channelName} livestream`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#2B080D]/95 via-[#2B080D]/55 to-transparent flex flex-col justify-end p-8 text-white">
                  <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#FFB3BD] mb-2">
                    <Radio className="w-4 h-4" />
                    <span>{upcomingStreams[0] ? 'Upcoming Livestream Scheduled' : 'YouTube Live Monitor'}</span>
                  </span>
                  <h2 className="font-display text-3xl sm:text-4xl font-bold uppercase text-white">
                    {upcomingStreams[0] ? upcomingStreams[0].title : 'NO ACTIVE LIVESTREAM'}
                  </h2>
                  <p className="text-sm text-[#FFF5F5]/85 mt-1 max-w-md">
                    {upcomingStreams[0]?.scheduledStartTime
                      ? `Scheduled for ${new Date(upcomingStreams[0].scheduledStartTime).toLocaleString()}. Attendance opens automatically when ${channelName} goes live.`
                      : `Stay Tuned! Our Next Livestream Is Coming Soon. Attendance opens automatically when ${channelName} starts a stream.`}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-5 p-8 flex flex-col justify-center space-y-5">
                <div className="flex items-center gap-2.5 text-[#7C1826]">
                  <Lock className="w-5 h-5" />
                  <h3 className="font-display text-xl font-bold uppercase text-[#2B0B10]">
                    Attendance Code Form Offline
                  </h3>
                </div>
                <p className="text-sm text-[#6E1420]/80 leading-relaxed">
                  Attendance submissions open automatically when {channelName} goes live and remain valid until the livestream ends.
                </p>

                <div className="space-y-3 opacity-60 pointer-events-none">
                  <input
                    type="text"
                    disabled
                    placeholder="ENTER STREAM CODE"
                    className="w-full px-4 py-3 rounded-xl border border-[#7C1826]/20 bg-[#FDF4F4] text-[#2B0B10] font-mono text-center text-sm placeholder:text-[#6E1420]/45"
                  />
                  <button
                    type="button"
                    disabled
                    className="w-full py-3 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider"
                  >
                    Mark Attendance
                  </button>
                </div>

                {user?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="btn-smooth px-4 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
                  >
                    Open Admin Livestream Panel
                  </button>
                )}

                {liveStatus?.error && (
                  <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    {liveStatus.error}
                  </p>
                )}
              </div>
            </div>
          </div>

          {upcomingStreams.length > 0 && (
            <div className="crimson-card rounded-[24px] overflow-hidden text-[#2B0B10]">
              <div className="px-6 py-5 border-b border-[#7C1826]/12 flex items-center justify-between gap-4">
                <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                  Upcoming {channelName} Livestreams
                </h2>
                <span className="text-xs font-mono text-[#6E1420]/70 tabular-nums">
                  {upcomingStreams.length} scheduled
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 p-6">
                {upcomingStreams.map((u) => (
                  <div
                    key={u.videoId}
                    className="rounded-2xl border border-[#7C1826]/15 overflow-hidden bg-[#FDF4F4] flex flex-col justify-between"
                  >
                    <div className="aspect-video bg-[#2B080D]">
                      <img
                        src={u.thumbnailUrl || channelLogo}
                        alt={u.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#7C1826] inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          <span>
                            {u.scheduledStartTime
                              ? new Date(u.scheduledStartTime).toLocaleString()
                              : 'Scheduled Soon'}
                          </span>
                        </p>
                        <h3 className="font-display text-base font-bold uppercase text-[#2B0B10] line-clamp-2">
                          {u.title}
                        </h3>
                      </div>
                      <a
                        href={u.youtubeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-smooth inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420]"
                      >
                        <span>Watch / Notify on YouTube</span>
                        <ExternalLink className="w-3.5 h-3.5 text-white" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Livestreams Table */}
      <div className="crimson-card rounded-[24px] overflow-hidden text-[#2B0B10]">
        <div className="px-6 py-5 border-b border-[#7C1826]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
              Recent {channelName} Livestreams
            </h2>
            <span className="text-xs font-mono text-[#6E1420]/70 tabular-nums">
              {filteredPastStreams.length} shown
            </span>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#6E1420]/55 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search past streams..."
              value={streamSearch}
              onChange={(e) => setStreamSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
            />
          </div>
        </div>

        {filteredPastStreams.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#6E1420]/75">
            No livestreams match your filter yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#7C1826]/12 text-xs font-bold uppercase text-[#6E1420]/70 bg-[#FDF4F4]/60">
                    <th className="py-3.5 px-6">Livestream Title</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Attendees</th>
                    <th className="py-3.5 px-6 text-right">Watch</th>
                    {user?.role === 'admin' && <th className="py-3.5 px-6 text-right">Admin</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#7C1826]/10 text-sm">
                  {filteredPastStreams.map((stream) => (
                    <tr key={stream.videoId} className="hover:bg-[#FDF4F4]/70">
                      <td className="py-3.5 px-6 font-semibold text-[#2B0B10]">{stream.title}</td>
                      <td className="py-3.5 px-4 text-xs text-[#6E1420]/80 tabular-nums whitespace-nowrap">
                        {new Date(stream.startedAt).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-bold uppercase">
                        <span className={stream.status === 'live' ? 'text-[#9E1F2E]' : 'text-[#6E1420]/65'}>
                          {stream.status === 'live' ? 'LIVE NOW' : 'Ended'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#2B0B10] tabular-nums">
                        {stream.attendanceCount ?? 0}
                      </td>
                      <td className="py-3.5 px-6 text-right">
                        <a
                          href={stream.youtubeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold uppercase text-[#7C1826] hover:underline"
                        >
                          <span>YouTube</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                      {user?.role === 'admin' && (
                        <td className="py-3.5 px-6 text-right whitespace-nowrap">
                          {confirmDeleteVideoId === stream.videoId ? (
                            <span className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingStream}
                                onClick={() => void handleAdminDeleteStream(stream.videoId)}
                                className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white text-[11px] font-bold uppercase cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteVideoId(null)}
                                className="px-2 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] text-[11px] font-bold uppercase cursor-pointer"
                              >
                                Cancel
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              title={`Delete ${stream.title}`}
                              onClick={() => setConfirmDeleteVideoId(stream.videoId)}
                              className="p-1.5 rounded-lg text-[#7C1826] hover:bg-[#FDF4F4] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
