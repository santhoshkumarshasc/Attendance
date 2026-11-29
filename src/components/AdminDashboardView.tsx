import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  KeyRound,
  Megaphone,
  Pin,
  PinOff,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, downloadAuthenticatedCsv, uploadLocalImage } from '../lib/api';
import { BRAND_LOGO_URL } from '../lib/brandAssets';
import { subscribeToAdminLiveCollections } from '../lib/firebaseBackend';
import { CustomBadgeEmblem, getBadgeTierCardStyle, renderBadgeIcon } from './AchievementBadgeEmblem';
import type {
  AdminAttendanceRow,
  AdminOverviewResponse,
  AppUser,
  AuditLogEntry,
  BadgeTier,
  CommunityHubResponse,
  CommunityNotice,
  CommunityPoll,
  CustomBadge,
  CustomBadgeIcon,
  LiveStream,
  UserBadgeAward,
  YouTubeDetectionResult,
} from '../types/app';

type AdminTab = 'overview' | 'livestreams' | 'users' | 'attendance' | 'community' | 'badges' | 'settings';

const BADGE_TIER_OPTIONS: { id: BadgeTier; label: string }[] = [
  { id: 'gold', label: 'Gold' },
  { id: 'crimson', label: 'Crimson' },
  { id: 'emerald', label: 'Emerald' },
  { id: 'silver', label: 'Silver' },
  { id: 'bronze', label: 'Bronze' },
];

const BADGE_ICON_OPTIONS: { id: CustomBadgeIcon; label: string }[] = [
  { id: 'crown', label: 'Crown' },
  { id: 'trophy', label: 'Trophy' },
  { id: 'flame', label: 'Flame' },
  { id: 'award', label: 'Medal' },
  { id: 'star', label: 'Star' },
  { id: 'gem', label: 'Gem' },
  { id: 'zap', label: 'Bolt' },
  { id: 'shield', label: 'Shield' },
  { id: 'heart', label: 'Heart' },
  { id: 'sparkles', label: 'Sparkles' },
];

export function AdminDashboardView({
  onRefreshGlobalLive,
}: {
  onRefreshGlobalLive: () => Promise<void>;
}) {
  const { user, firebaseUser } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [livestreams, setLivestreams] = useState<LiveStream[]>([]);
  const [attendanceRows, setAttendanceRows] = useState<AdminAttendanceRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [notices, setNotices] = useState<CommunityNotice[]>([]);
  const [polls, setPolls] = useState<CommunityPoll[]>([]);

  const [userSearch, setUserSearch] = useState('');
  const [userStatusFilter, setUserStatusFilter] = useState('all');
  const [attSearch, setAttSearch] = useState('');
  const [attVideoFilter, setAttVideoFilter] = useState('all');

  // Active stream & YouTube Live activation state
  const [liveYoutubeUrl, setLiveYoutubeUrl] = useState('');
  const [liveStreamTitle, setLiveStreamTitle] = useState('');
  const [customCode, setCustomCode] = useState('');
  const [generatedCodeReveal, setGeneratedCodeReveal] = useState<{
    code: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [ytDetection, setYtDetection] = useState<YouTubeDetectionResult | null>(null);
  const [syncingYouTube, setSyncingYouTube] = useState(false);

  // Edit user modal state
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editRollNumber, setEditRollNumber] = useState('');
  const [editRegisterNumber, setEditRegisterNumber] = useState('');
  const [editRole, setEditRole] = useState<'member' | 'admin'>('member');

  // Manual attendance form state
  const [manualUserId, setManualUserId] = useState('');
  const [manualVideoId, setManualVideoId] = useState('');
  const [manualReason, setManualReason] = useState('');

  // Community notice form state
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeCategory, setNoticeCategory] = useState<'Event' | 'Schedule' | 'Giveaway' | 'Update'>('Schedule');
  const [noticeEventDate, setNoticeEventDate] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticePinned, setNoticePinned] = useState(true);

  // Community poll form state
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  // Custom Badges & User Awards state
  const [customBadges, setCustomBadges] = useState<CustomBadge[]>([]);
  const [badgeAwards, setBadgeAwards] = useState<UserBadgeAward[]>([]);
  const [editingBadgeId, setEditingBadgeId] = useState<string | null>(null);
  const [badgeTitle, setBadgeTitle] = useState('');
  const [badgeDescription, setBadgeDescription] = useState('');
  const [badgeTier, setBadgeTier] = useState<BadgeTier>('gold');
  const [badgeIcon, setBadgeIcon] = useState<CustomBadgeIcon>('crown');
  const [badgeImageUrl, setBadgeImageUrl] = useState('');
  const [badgeShowBorder, setBadgeShowBorder] = useState(true);
  const [uploadingBadgeImage, setUploadingBadgeImage] = useState(false);

  // Award Custom Badge to User state
  const [awardBadgeId, setAwardBadgeId] = useState('');
  const [awardUserId, setAwardUserId] = useState('');
  const [awardNote, setAwardNote] = useState('');
  const [awardFilterSearch, setAwardFilterSearch] = useState('');

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
  };

  const loadOverview = useCallback(async () => {
    const res = await apiRequest<AdminOverviewResponse>('/api/admin/overview', { requireAuth: true });
    setOverview(res);
  }, []);

  const loadUsers = useCallback(async () => {
    const params = new URLSearchParams();
    if (userSearch.trim()) params.set('search', userSearch.trim());
    if (userStatusFilter !== 'all') params.set('status', userStatusFilter);
    const res = await apiRequest<{ users: AppUser[] }>(`/api/admin/users?${params.toString()}`, {
      requireAuth: true,
    });
    setUsers(res.users);
  }, [userSearch, userStatusFilter]);

  const loadLivestreams = useCallback(async () => {
    const res = await apiRequest<{ livestreams: LiveStream[] }>('/api/livestreams');
    setLivestreams(res.livestreams);
  }, []);

  const loadAttendance = useCallback(async () => {
    const params = new URLSearchParams();
    if (attSearch.trim()) params.set('search', attSearch.trim());
    if (attVideoFilter !== 'all') params.set('videoId', attVideoFilter);
    const res = await apiRequest<{ records: AdminAttendanceRow[] }>(
      `/api/admin/attendance?${params.toString()}`,
      { requireAuth: true }
    );
    setAttendanceRows(res.records);
  }, [attSearch, attVideoFilter]);

  const loadCommunityHub = useCallback(async () => {
    const res = await apiRequest<CommunityHubResponse>('/api/community', { requireAuth: true });
    setNotices(res.notices);
    setPolls(res.polls);
  }, []);

  const loadCustomBadges = useCallback(async () => {
    const res = await apiRequest<{ badges: CustomBadge[]; awards: UserBadgeAward[] }>('/api/admin/badges', {
      requireAuth: true,
    });
    setCustomBadges(res.badges || []);
    setBadgeAwards(res.awards || []);
  }, []);

  const loadAuditAndSettings = useCallback(async () => {
    const [logsRes, settingsRes] = await Promise.all([
      apiRequest<{ logs: AuditLogEntry[] }>('/api/admin/audit-logs', { requireAuth: true }),
      apiRequest<{ settings: Record<string, string> }>('/api/admin/settings', { requireAuth: true }),
    ]);
    setAuditLogs(logsRes.logs);
    setSettings(settingsRes.settings);
  }, []);

  useEffect(() => {
    if (!user || !firebaseUser || user.role !== 'admin') return;
    void loadOverview().catch(() => {});
    void loadLivestreams().catch(() => {});
    void loadUsers().catch(() => {});
  }, [user, firebaseUser?.uid, loadOverview, loadLivestreams, loadUsers]);

  useEffect(() => {
    if (!user || !firebaseUser || user.role !== 'admin') return;
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribeToAdminLiveCollections(() => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        void loadOverview().catch(() => {});
        void loadLivestreams().catch(() => {});
        if (tab === 'users' || tab === 'attendance' || tab === 'badges') {
          void loadUsers().catch(() => {});
        }
        if (tab === 'attendance') {
          void loadAttendance().catch(() => {});
        }
      }, 250);
    });
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsub();
    };
  }, [user, firebaseUser?.uid, tab, loadOverview, loadLivestreams, loadUsers, loadAttendance]);

  useEffect(() => {
    if (!user || !firebaseUser || user.role !== 'admin') return;
    if (tab === 'users') void loadUsers().catch(() => {});
    if (tab === 'attendance') {
      void loadAttendance().catch(() => {});
      void loadUsers().catch(() => {});
      void loadLivestreams().catch(() => {});
    }
    if (tab === 'community') void loadCommunityHub().catch(() => {});
    if (tab === 'badges') {
      void loadCustomBadges().catch(() => {});
      void loadUsers().catch(() => {});
    }
    if (tab === 'settings') void loadAuditAndSettings().catch(() => {});
  }, [tab, user, firebaseUser?.uid, loadUsers, loadAttendance, loadLivestreams, loadCommunityHub, loadCustomBadges, loadAuditAndSettings]);

  useEffect(() => {
    if (!user || !firebaseUser || user.role !== 'admin' || tab !== 'livestreams') return;
    let cancelled = false;
    const runAutoDetect = async () => {
      setSyncingYouTube(true);
      try {
        const poll = await apiRequest<{
          liveStream: LiveStream | null;
          code?: string;
          autoActivated?: boolean;
          autoEnded?: boolean;
          endedTitle?: string;
          detected?: YouTubeDetectionResult | null;
          error: string | null;
        }>('/api/admin/livestreams/refresh', {
          method: 'POST',
          requireAuth: true,
          body: { force: false },
        });
        if (cancelled) return;
        if (poll.detected) {
          setYtDetection(poll.detected);
        }
        if (poll.autoActivated && poll.liveStream) {
          if (poll.code) setGeneratedCodeReveal({ code: poll.code });
          await Promise.all([loadOverview(), loadLivestreams(), onRefreshGlobalLive()]);
          showNotice(
            'success',
            `Auto-detected YouTube Live "${poll.liveStream.title}" and opened attendance${poll.code ? ` (Code: ${poll.code})` : ''}!`
          );
        } else if (poll.autoEnded) {
          setGeneratedCodeReveal(null);
          await Promise.all([loadOverview(), loadLivestreams(), onRefreshGlobalLive()]);
          showNotice(
            'success',
            `YouTube livestream "${poll.endedTitle || 'session'}" ended — attendance closed automatically.`
          );
        }
      } catch {
        // Non-fatal background check
      } finally {
        if (!cancelled) setSyncingYouTube(false);
      }
    };
    void runAutoDetect();
    const timer = setInterval(() => {
      void runAutoDetect();
    }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [tab, user, loadOverview, loadLivestreams, onRefreshGlobalLive]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="crimson-card rounded-[28px] p-8 text-center text-[#2B0B10]">
          <Shield className="w-8 h-8 text-[#7C1826] mx-auto mb-3" />
          <h1 className="font-display text-2xl font-bold uppercase text-[#6E1420]">
            Admin Access Required
          </h1>
          <p className="text-sm text-[#6E1420]/80 mt-2">
            This area is restricted to authorized SodaCraftTamil administrators.
          </p>
        </div>
      </div>
    );
  }

  const handleCopyCode = async (codeText: string) => {
    try {
      await navigator.clipboard.writeText(codeText);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showNotice('error', 'Unable to copy to clipboard.');
    }
  };

  const handleUserStatus = async (userId: string, status: AppUser['status']) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        requireAuth: true,
        body: { status },
      });
      await Promise.all([loadUsers(), loadOverview()]);
      showNotice('success', `Member status updated to ${status}.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to update user.');
    } finally {
      setBusy(false);
    }
  };

  const handleApproveAllPending = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ approvedCount: number }>('/api/admin/users/approve-all', {
        method: 'POST',
        requireAuth: true,
      });
      await Promise.all([loadUsers(), loadOverview()]);
      showNotice(
        'success',
        res.approvedCount > 0
          ? `Approved ${res.approvedCount} pending member(s).`
          : 'There were no pending registrations to approve.'
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to approve pending users.');
    } finally {
      setBusy(false);
    }
  };

  const openEditUser = (u: AppUser) => {
    setEditingUser(u);
    setEditFullName(u.fullName);
    setEditRollNumber(u.rollNumber || '');
    setEditRegisterNumber(u.registerNumber || '');
    setEditRole(u.role);
  };

  const saveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setBusy(true);
    try {
      await apiRequest(`/api/admin/users/${editingUser.id}`, {
        method: 'PATCH',
        requireAuth: true,
        body: {
          fullName: editFullName.trim(),
          rollNumber: editRollNumber.trim().toUpperCase(),
          registerNumber: editRegisterNumber.trim().toUpperCase(),
          role: editRole,
        },
      });
      setEditingUser(null);
      await Promise.all([loadUsers(), loadOverview(), loadAttendance()]);
      showNotice('success', 'Member details, Roll No, and Register Number saved.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to update member details.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshYouTube = async () => {
    setBusy(true);
    setSyncingYouTube(true);
    try {
      const poll = await apiRequest<{
        liveStream: LiveStream | null;
        code?: string;
        autoActivated?: boolean;
        autoEnded?: boolean;
        endedTitle?: string;
        detected?: YouTubeDetectionResult | null;
        error: string | null;
      }>('/api/admin/livestreams/refresh', {
        method: 'POST',
        requireAuth: true,
        body: { force: true },
      });
      if (poll.detected) {
        setYtDetection(poll.detected);
      }
      if (poll.autoActivated && poll.code) {
        setGeneratedCodeReveal({ code: poll.code });
      }
      if (poll.autoEnded) {
        setGeneratedCodeReveal(null);
      }
      await Promise.all([loadOverview(), loadLivestreams(), onRefreshGlobalLive()]);
      if (poll.error) {
        showNotice('error', poll.error);
      } else if (poll.autoActivated && poll.liveStream) {
        showNotice(
          'success',
          `Auto-detected YouTube Live "${poll.liveStream.title}"! Attendance opened with code ${poll.code || 'active'}.`
        );
      } else if (poll.autoEnded) {
        showNotice(
          'success',
          `Detected "${poll.endedTitle || 'livestream'}" ended on YouTube. Attendance closed automatically.`
        );
      } else if (poll.liveStream) {
        showNotice(
          'success',
          `YouTube Live active: ${poll.liveStream.title}${poll.liveStream.watchingText ? ` (${poll.liveStream.watchingText})` : ''}`
        );
      } else {
        showNotice(
          'success',
          `Checked ${poll.detected?.channel.channelHandle || '@SodaCraftTamil'} on YouTube: Channel is currently offline.`
        );
      }
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'YouTube auto-detection failed.');
    } finally {
      setBusy(false);
      setSyncingYouTube(false);
    }
  };

  const handleActivateYouTubeStream = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveYoutubeUrl.trim()) return;
    setBusy(true);
    try {
      const res = await apiRequest<{ liveStream: LiveStream; code: string }>(
        '/api/admin/livestreams/activate',
        {
          method: 'POST',
          requireAuth: true,
          body: {
            youtubeUrl: liveYoutubeUrl.trim(),
            title: liveStreamTitle.trim() || 'SodaCraftTamil Live Stream',
            customCode: customCode.trim() || undefined,
          },
        }
      );
      setGeneratedCodeReveal({ code: res.code });
      setLiveYoutubeUrl('');
      setLiveStreamTitle('');
      setCustomCode('');
      await Promise.all([loadOverview(), loadLivestreams(), onRefreshGlobalLive()]);
      showNotice('success', `Livestream "${res.liveStream.title}" is now LIVE with code ${res.code}!`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Unable to activate YouTube livestream.');
    } finally {
      setBusy(false);
    }
  };

  const handleEndLivestream = async (videoId: string) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/livestreams/${videoId}/end`, {
        method: 'POST',
        requireAuth: true,
      });
      setGeneratedCodeReveal(null);
      await Promise.all([loadOverview(), loadLivestreams(), onRefreshGlobalLive()]);
      showNotice('success', 'Livestream session ended and attendance closed.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to end livestream.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overview?.activeStream) return;
    setBusy(true);
    try {
      const res = await apiRequest<{
        code: string;
      }>(`/api/admin/livestreams/${overview.activeStream.videoId}/code`, {
        method: 'POST',
        requireAuth: true,
        body: {
          customCode: customCode.trim() || undefined,
          openAttendance: true,
        },
      });
      setGeneratedCodeReveal({ code: res.code });
      setCustomCode('');
      await Promise.all([loadOverview(), onRefreshGlobalLive()]);
      showNotice(
        'success',
        `Today's attendance code (${res.code}) activated in Firebase (valid until livestream ends).`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to generate code.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAttendance = async (videoId: string, open: boolean) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/livestreams/${videoId}/attendance-toggle`, {
        method: 'POST',
        requireAuth: true,
        body: { open },
      });
      await Promise.all([loadOverview(), loadLivestreams(), onRefreshGlobalLive()]);
      showNotice('success', open ? 'Attendance opened.' : 'Attendance closed.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to toggle attendance.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUser = async (targetUser: AppUser) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/users/${targetUser.id}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await Promise.all([loadUsers(), loadOverview(), loadAttendance()]);
      showNotice('success', `Deleted member ${targetUser.fullName}.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to delete member.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLivestream = async (videoId: string, title: string) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/livestreams/${encodeURIComponent(videoId)}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await Promise.all([loadOverview(), loadLivestreams(), loadAttendance(), onRefreshGlobalLive()]);
      showNotice('success', `Deleted livestream "${title}" and recalculated attendance points.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to delete livestream.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearEndedLivestreams = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ deletedCount: number }>('/api/admin/livestreams?scope=ended', {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await Promise.all([loadOverview(), loadLivestreams(), loadAttendance(), onRefreshGlobalLive()]);
      showNotice(
        'success',
        res.deletedCount > 0
          ? `Cleared ${res.deletedCount} ended livestream session(s) from history.`
          : 'No ended livestream sessions to clear.'
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to clear livestream history.');
    } finally {
      setBusy(false);
    }
  };

  const handleManualAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin/attendance/manual', {
        method: 'POST',
        requireAuth: true,
        body: {
          userId: manualUserId,
          videoId: manualVideoId,
          reason: manualReason.trim(),
        },
      });
      setManualReason('');
      await Promise.all([loadAttendance(), loadOverview(), loadUsers()]);
      showNotice('success', 'Manual attendance recorded and audited.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Manual attendance failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAttendance = async (recordId: string) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/attendance/${encodeURIComponent(recordId)}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await Promise.all([loadAttendance(), loadOverview(), loadUsers()]);
      showNotice('success', 'Attendance record removed.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to remove record.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearAttendanceHistory = async (videoId = 'all') => {
    setBusy(true);
    try {
      const query = videoId && videoId !== 'all' ? `?videoId=${encodeURIComponent(videoId)}` : '?videoId=all';
      const res = await apiRequest<{ deletedCount: number }>(`/api/admin/attendance${query}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await Promise.all([loadAttendance(), loadOverview(), loadUsers(), loadLivestreams()]);
      showNotice(
        'success',
        res.deletedCount > 0
          ? `Cleared ${res.deletedCount} attendance record(s) from history.`
          : 'No matching attendance records to clear.'
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to clear attendance history.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin/community/notices', {
        method: 'POST',
        requireAuth: true,
        body: {
          title: noticeTitle.trim(),
          category: noticeCategory,
          eventDate: noticeEventDate.trim() || undefined,
          body: noticeBody.trim(),
          isPinned: noticePinned,
        },
      });
      setNoticeTitle('');
      setNoticeEventDate('');
      setNoticeBody('');
      setNoticePinned(true);
      await loadCommunityHub();
      showNotice('success', 'Community notice published.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to publish notice.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleNoticePinned = async (item: CommunityNotice) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/community/notices/${item.id}`, {
        method: 'PATCH',
        requireAuth: true,
        body: { isPinned: !item.isPinned },
      });
      await loadCommunityHub();
      showNotice('success', item.isPinned ? 'Notice unpinned.' : 'Notice pinned.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to update notice.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteNotice = async (noticeId: number) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/community/notices/${noticeId}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await loadCommunityHub();
      showNotice('success', 'Notice deleted.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to delete notice.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearNotices = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ deletedCount: number }>('/api/admin/community/notices', {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await loadCommunityHub();
      showNotice('success', `Cleared ${res.deletedCount} notice(s).`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to clear notices.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (cleanedOptions.length < 2) {
      showNotice('error', 'Please enter at least 2 poll options.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/api/admin/community/polls', {
        method: 'POST',
        requireAuth: true,
        body: {
          question: pollQuestion.trim(),
          options: cleanedOptions,
        },
      });
      setPollQuestion('');
      setPollOptions(['', '']);
      await loadCommunityHub();
      showNotice('success', 'Live community poll published.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to publish poll.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePollOpen = async (poll: CommunityPoll) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/community/polls/${poll.id}`, {
        method: 'PATCH',
        requireAuth: true,
        body: { isOpen: !poll.isOpen },
      });
      await loadCommunityHub();
      showNotice('success', poll.isOpen ? 'Poll closed.' : 'Poll reopened.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to update poll.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePoll = async (pollId: number) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/community/polls/${pollId}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await loadCommunityHub();
      showNotice('success', 'Poll deleted.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to delete poll.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearClosedPolls = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ deletedCount: number }>('/api/admin/community/polls?scope=closed', {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await loadCommunityHub();
      showNotice(
        'success',
        res.deletedCount > 0 ? `Cleared ${res.deletedCount} closed poll(s).` : 'No closed polls to clear.'
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to clear closed polls.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAuditLog = async (logId: number) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/audit-logs/${logId}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await loadAuditAndSettings();
      showNotice('success', 'Audit log entry deleted.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to delete audit log entry.');
    } finally {
      setBusy(false);
    }
  };

  const handleClearAuditLogs = async () => {
    setBusy(true);
    try {
      await apiRequest('/api/admin/audit-logs', {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await loadAuditAndSettings();
      showNotice('success', 'Audit log history cleared.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to clear audit logs.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PUT',
        requireAuth: true,
        body: { settings },
      });
      await Promise.all([loadAuditAndSettings(), onRefreshGlobalLive()]);
      showNotice('success', 'Firebase portal settings saved.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setBusy(false);
    }
  };

  const resetCustomBadgeForm = () => {
    setEditingBadgeId(null);
    setBadgeTitle('');
    setBadgeDescription('');
    setBadgeTier('gold');
    setBadgeIcon('crown');
    setBadgeImageUrl('');
    setBadgeShowBorder(true);
  };

  const startEditCustomBadge = (badge: CustomBadge) => {
    setEditingBadgeId(badge.id);
    setBadgeTitle(badge.title);
    setBadgeDescription(badge.description);
    setBadgeTier(badge.tier);
    setBadgeIcon(badge.icon);
    setBadgeImageUrl(badge.imageUrl || '');
    setBadgeShowBorder(badge.showBorder !== false);
  };

  const handleUploadBadgeArtwork = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBadgeImage(true);
    try {
      const url = await uploadLocalImage(file);
      setBadgeImageUrl(url);
      showNotice('success', 'Custom badge artwork uploaded from your device.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to upload badge artwork.');
    } finally {
      setUploadingBadgeImage(false);
    }
  };

  const handleSaveCustomBadge = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        title: badgeTitle.trim(),
        description: badgeDescription.trim(),
        tier: badgeTier,
        icon: badgeIcon,
        imageUrl: badgeImageUrl.trim(),
        showBorder: badgeShowBorder,
      };
      if (editingBadgeId) {
        await apiRequest(`/api/admin/badges/${encodeURIComponent(editingBadgeId)}`, {
          method: 'PATCH',
          requireAuth: true,
          body: payload,
        });
        showNotice('success', 'Custom badge updated and synced across all awarded members.');
      } else {
        const created = await apiRequest<{ badge: CustomBadge }>('/api/admin/badges', {
          method: 'POST',
          requireAuth: true,
          body: payload,
        });
        if (!awardBadgeId && created.badge?.id) {
          setAwardBadgeId(created.badge.id);
        }
        showNotice('success', `Custom badge "${payload.title}" created! You can now award it to any user.`);
      }
      resetCustomBadgeForm();
      await loadCustomBadges();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to save custom badge.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCustomBadge = async (badgeId: string) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/badges/${encodeURIComponent(badgeId)}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      if (editingBadgeId === badgeId) {
        resetCustomBadgeForm();
      }
      if (awardBadgeId === badgeId) {
        setAwardBadgeId('');
      }
      await loadCustomBadges();
      showNotice('success', 'Custom badge deleted and removed from holders.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to delete custom badge.');
    } finally {
      setBusy(false);
    }
  };

  const handleAwardCustomBadge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!awardBadgeId || !awardUserId) {
      showNotice('error', 'Select both a custom badge and a member to award.');
      return;
    }
    setBusy(true);
    try {
      await apiRequest('/api/admin/badges/award', {
        method: 'POST',
        requireAuth: true,
        body: {
          badgeId: awardBadgeId,
          userId: awardUserId,
          note: awardNote.trim() || undefined,
        },
      });
      setAwardNote('');
      await loadCustomBadges();
      showNotice('success', 'Custom badge awarded to member! It now appears on their Dashboard, Leaderboard & Squad Roster.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to award custom badge.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeCustomBadge = async (awardId: string) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/badges/awards/${encodeURIComponent(awardId)}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      await loadCustomBadges();
      showNotice('success', 'Custom badge revoked from member.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to revoke custom badge.');
    } finally {
      setBusy(false);
    }
  };

  const filteredBadgeAwards = badgeAwards.filter((award) => {
    const q = awardFilterSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      award.badgeTitle.toLowerCase().includes(q) ||
      (award.userName || '').toLowerCase().includes(q) ||
      (award.userEmail || '').toLowerCase().includes(q) ||
      (award.userRollNumber || '').toLowerCase().includes(q) ||
      (award.note || '').toLowerCase().includes(q)
    );
  });

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'livestreams', label: 'Livestreams & Codes' },
    { id: 'users', label: 'Users' },
    { id: 'attendance', label: 'Attendance' },
    { id: 'community', label: 'Community & Polls' },
    { id: 'badges', label: 'Custom Badges' },
    { id: 'settings', label: 'Audit & Settings' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8 text-[#2B0B10]">
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#7C1826]">
              Protected Administration Console
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight text-[#2B0B10] mt-1">
              Admin Dashboard
            </h1>
          </div>
          <p className="text-xs text-[#6E1420]/75">
            Manage livestreams, members, attendance records, community polls, and custom badges.
          </p>
        </div>

        <div className="w-full overflow-x-auto pb-1">
          <div className="inline-flex min-w-full lg:flex lg:w-full items-center gap-1.5 p-1.5 rounded-2xl crimson-card">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap shrink-0 lg:flex-1 text-center cursor-pointer ${
                  tab === t.id
                    ? 'bg-[#7C1826] text-white shadow-xs'
                    : 'text-[#6E1420] hover:bg-[#FDF4F4]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`p-4 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs uppercase font-bold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      <div>
        {tab === 'overview' && (
          <div className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="crimson-card rounded-[24px] p-6">
                <p className="text-xs font-bold uppercase text-[#6E1420]/70">Total Connected Accounts</p>
                <p className="font-display text-4xl font-extrabold text-[#2B0B10] mt-2 tabular-nums">
                  {overview?.stats.totalUsers ?? 0}
                </p>
                <p className="text-xs font-semibold text-[#7C1826] mt-1 tabular-nums">
                  {overview?.stats.pendingUsers ?? 0} pending review
                </p>
              </div>
              <div className="crimson-card rounded-[24px] p-6">
                <p className="text-xs font-bold uppercase text-[#6E1420]/70">Total Livestreams</p>
                <p className="font-display text-4xl font-extrabold text-[#2B0B10] mt-2 tabular-nums">
                  {overview?.stats.totalLivestreams ?? 0}
                </p>
              </div>
              <div className="crimson-card rounded-[24px] p-6">
                <p className="text-xs font-bold uppercase text-[#6E1420]/70">Total Attendance Records</p>
                <p className="font-display text-4xl font-extrabold text-[#2B0B10] mt-2 tabular-nums">
                  {overview?.stats.totalAttendance ?? 0}
                </p>
              </div>
              <div className="crimson-panel border border-white/25 text-white rounded-[24px] p-6">
                <p className="text-xs font-bold uppercase text-[#FFB3BD]">Active Stream Attendance</p>
                <p className="font-display text-4xl font-extrabold text-white mt-2 tabular-nums">
                  {overview?.activeStream ? overview.stats.currentAttendanceCount : 'Offline'}
                </p>
                <button
                  type="button"
                  onClick={() => setTab('livestreams')}
                  className="mt-2 text-xs font-bold uppercase tracking-wider text-[#FFF5F5] hover:text-white underline cursor-pointer"
                >
                  {overview?.activeStream ? 'Manage Stream & Code' : 'Check YouTube Live Status'}
                </button>
              </div>
            </div>

            <div className="crimson-card rounded-[24px] overflow-hidden">
              <div className="px-6 py-5 border-b border-[#7C1826]/12 flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                  Recent Google &amp; YouTube Members
                </h2>
                <button
                  type="button"
                  onClick={() => setTab('users')}
                  className="text-xs font-bold uppercase text-[#7C1826] hover:underline cursor-pointer"
                >
                  Manage All Users
                </button>
              </div>
              {!overview || overview.recentRegistrations.length === 0 ? (
                <div className="p-8 text-sm text-[#6E1420]/75">No connected members yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#7C1826]/12 text-xs font-bold uppercase text-[#6E1420]/70 bg-[#FDF4F4]/60">
                        <th className="py-3 px-6">Member</th>
                        <th className="py-3 px-4">Roll / Reg No</th>
                        <th className="py-3 px-4">YouTube Channel</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#7C1826]/10 text-sm">
                      {overview.recentRegistrations.map((u) => (
                        <tr key={u.id} className="hover:bg-[#FDF4F4]/70">
                          <td className="py-3 px-6">
                            <p className="font-semibold text-[#2B0B10]">{u.fullName}</p>
                            <p className="text-xs text-[#6E1420]/70">{u.email}</p>
                          </td>
                          <td className="py-3 px-4 text-xs font-mono tabular-nums">
                            <button
                              type="button"
                              onClick={() => openEditUser(u)}
                              title="Edit Roll No & Register Number"
                              className="text-left hover:underline cursor-pointer"
                            >
                              <span className="block text-[#2B0B10] font-semibold">
                                Roll: {u.rollNumber || '—'}
                              </span>
                              <span className="block text-[#6E1420]/75">
                                Reg: {u.registerNumber || '—'}
                              </span>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-[#2B0B10]">
                            <p>{u.youtubeChannelTitle || 'Not synced'}</p>
                            {u.youtubeChannelHandle && (
                              <p className="font-mono text-[#6E1420]/75">{u.youtubeChannelHandle}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-xs font-bold uppercase text-[#6E1420]">
                            {u.status}
                          </td>
                          <td className="py-3 px-6 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              title="Edit Roll No, Register No & Role"
                              onClick={() => openEditUser(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] hover:bg-[#FDF4F4] text-xs font-bold uppercase cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            {u.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => void handleUserStatus(u.id, 'approved')}
                                className="px-3 py-1 rounded-xl bg-emerald-700 text-white text-xs font-bold uppercase cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            {u.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => void handleUserStatus(u.id, 'rejected')}
                                className="px-3 py-1 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase cursor-pointer"
                              >
                                Reject
                              </button>
                            )}
                            {u.id !== user.id &&
                              (confirmKey === `ov-user:${u.id}` ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleDeleteUser(u)}
                                    className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white text-[11px] font-bold uppercase cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmKey(null)}
                                    className="px-2 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] text-[11px] font-bold uppercase cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  title="Delete member"
                                  onClick={() => setConfirmKey(`ov-user:${u.id}`)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#7C1826]/25 text-[#7C1826] hover:bg-[#FDF4F4] text-xs font-bold uppercase cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete</span>
                                </button>
                              ))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Recent History Panels on Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Recent Livestream History */}
              <div className="crimson-card rounded-[24px] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#7C1826]/12 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold uppercase text-[#6E1420]">
                    Recent Livestream History
                  </h2>
                  <div className="flex items-center gap-2">
                    {overview && overview.recentLivestreams.some((s) => s.status === 'ended') &&
                      (confirmKey === 'ov-clear-streams' ? (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleClearEndedLivestreams()}
                            className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white text-[11px] font-bold uppercase cursor-pointer"
                          >
                            Confirm Clear Ended
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmKey(null)}
                            className="px-2 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] text-[11px] font-bold uppercase cursor-pointer"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmKey('ov-clear-streams')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#7C1826]/25 text-[#7C1826] hover:bg-[#FDF4F4] text-[11px] font-bold uppercase cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear Ended</span>
                        </button>
                      ))}
                    <button
                      type="button"
                      onClick={() => setTab('livestreams')}
                      className="text-xs font-bold uppercase text-[#7C1826] hover:underline cursor-pointer"
                    >
                      View All
                    </button>
                  </div>
                </div>
                {!overview || overview.recentLivestreams.length === 0 ? (
                  <div className="p-6 text-sm text-[#6E1420]/75">No livestream history yet.</div>
                ) : (
                  <div className="divide-y divide-[#7C1826]/10 max-h-96 overflow-y-auto">
                    {overview.recentLivestreams.map((s) => (
                      <div
                        key={s.videoId}
                        className="px-6 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FDF4F4]/70"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#2B0B10] truncate">{s.title}</p>
                          <p className="text-xs text-[#6E1420]/75 tabular-nums">
                            {new Date(s.startedAt).toLocaleDateString()} ·{' '}
                            <span className={s.status === 'live' ? 'font-bold text-[#9E1F2E]' : ''}>
                              {s.status.toUpperCase()}
                            </span>{' '}
                            · {s.attendanceCount ?? 0} attendees
                          </p>
                        </div>
                        {confirmKey === `ov-stream:${s.videoId}` ? (
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteLivestream(s.videoId, s.title)}
                              className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white text-[11px] font-bold uppercase cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmKey(null)}
                              className="px-2 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] text-[11px] font-bold uppercase cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            title={`Delete ${s.title}`}
                            onClick={() => setConfirmKey(`ov-stream:${s.videoId}`)}
                            className="p-1.5 rounded-lg text-[#7C1826] hover:bg-[#FDF4F4] border border-transparent hover:border-[#7C1826]/20 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Attendance History */}
              <div className="crimson-card rounded-[24px] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#7C1826]/12 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold uppercase text-[#6E1420]">
                    Recent Attendance History
                  </h2>
                  <div className="flex items-center gap-2">
                    {overview && overview.recentAttendance.length > 0 &&
                      (confirmKey === 'ov-clear-attendance' ? (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleClearAttendanceHistory('all')}
                            className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white text-[11px] font-bold uppercase cursor-pointer"
                          >
                            Confirm Clear All
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmKey(null)}
                            className="px-2 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] text-[11px] font-bold uppercase cursor-pointer"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmKey('ov-clear-attendance')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#7C1826]/25 text-[#7C1826] hover:bg-[#FDF4F4] text-[11px] font-bold uppercase cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear History</span>
                        </button>
                      ))}
                    <button
                      type="button"
                      onClick={() => setTab('attendance')}
                      className="text-xs font-bold uppercase text-[#7C1826] hover:underline cursor-pointer"
                    >
                      View All
                    </button>
                  </div>
                </div>
                {!overview || overview.recentAttendance.length === 0 ? (
                  <div className="p-6 text-sm text-[#6E1420]/75">No attendance history yet.</div>
                ) : (
                  <div className="divide-y divide-[#7C1826]/10 max-h-96 overflow-y-auto">
                    {overview.recentAttendance.map((row) => (
                      <div
                        key={row.id}
                        className="px-6 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FDF4F4]/70"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#2B0B10] truncate">
                            {row.youtubeChannelTitle || row.fullName}{' '}
                            <span className="font-mono text-xs text-[#7C1826]">
                              +{row.pointsAwarded} pts
                            </span>
                          </p>
                          <p className="text-xs text-[#6E1420]/75 truncate tabular-nums">
                            {row.streamTitle} · {new Date(row.markedAt).toLocaleString()}
                          </p>
                        </div>
                        {confirmKey === `ov-att:${row.id}` ? (
                          <span className="inline-flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteAttendance(row.id)}
                              className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white text-[11px] font-bold uppercase cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmKey(null)}
                              className="px-2 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] text-[11px] font-bold uppercase cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            title="Delete attendance record"
                            onClick={() => setConfirmKey(`ov-att:${row.id}`)}
                            className="p-1.5 rounded-lg text-[#7C1826] hover:bg-[#FDF4F4] border border-transparent hover:border-[#7C1826]/20 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: LIVESTREAMS & ATTENDANCE CODES */}
        {tab === 'livestreams' && (
          <div className="space-y-6">
            <div className="crimson-card rounded-[28px] p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold uppercase text-[#6E1420]">
                    Livestream &amp; Today&apos;s Attendance Code
                  </h2>
                  <p className="text-xs text-[#6E1420]/80 mt-1">
                    Auto-detecting YouTube Live every 30s (no API key needed) · Synced to <strong className="text-[#2B0B10]">Firebase Firestore</strong>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy || syncingYouTube}
                  onClick={() => void handleRefreshYouTube()}
                  className="btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy || syncingYouTube ? 'animate-spin' : ''}`} />
                  <span>{syncingYouTube ? 'Checking YouTube...' : 'Detect YouTube Live Now'}</span>
                </button>
              </div>

              {/* YouTube Auto-Detector Status Strip */}
              <div className="rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/18 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      ytDetection?.liveStream ? 'bg-emerald-500 animate-pulse' : 'bg-[#7C1826]/40'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-[#2B0B10] truncate">
                      YouTube Auto-Detector:{' '}
                      <span className="text-[#7C1826]">
                        {ytDetection?.channel.channelName || 'SodaCraftTamil'}{' '}
                        ({ytDetection?.channel.channelHandle || '@SodaCraftTamil'})
                      </span>
                    </p>
                    <p className="text-[11px] text-[#6E1420]/75">
                      {ytDetection?.liveStream
                        ? `LIVE detected: "${ytDetection.liveStream.title}"${
                            ytDetection.liveStream.watchingText ? ` · ${ytDetection.liveStream.watchingText}` : ''
                          }`
                        : ytDetection
                        ? `Channel offline · Checked ${new Date(ytDetection.checkedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })} · Auto-opens when live`
                        : 'Checking YouTube channel streams automatically...'}
                    </p>
                  </div>
                </div>
                {ytDetection?.channel.channelId && (
                  <span className="font-mono text-[11px] text-[#6E1420]/75 px-2.5 py-1 rounded-lg bg-white border border-[#7C1826]/15 shrink-0">
                    {ytDetection.channel.channelId}
                  </span>
                )}
              </div>

              {overview?.activeStream ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-2">
                  {/* Active Stream Control Card */}
                  <div className="lg:col-span-6 p-6 rounded-2xl crimson-panel border border-white/25 text-white space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FFB3BD]">
                        <span className="w-2 h-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
                        <span>LIVESTREAM ACTIVE</span>
                      </span>
                      <span className="text-xs font-mono text-white/75">
                        ID: {overview.activeStream.videoId}
                      </span>
                    </div>
                    <h3 className="font-display text-2xl font-bold uppercase">
                      {overview.activeStream.title}
                    </h3>
                    <p className="text-xs text-[#FFF5F5]/85 tabular-nums">
                      Verified Attendees: <strong className="text-white">{overview.stats.currentAttendanceCount}</strong> · Gate:{' '}
                      <strong className={overview.activeStream.attendanceOpen ? 'text-emerald-300' : 'text-[#FFB3BD]'}>
                        {overview.activeStream.attendanceOpen ? 'OPEN' : 'CLOSED'}
                      </strong>
                    </p>
                    {overview.activeCodeMeta && (
                      <div className="p-3.5 rounded-xl bg-white/10 border border-white/20 flex items-center justify-between gap-3">
                        <div className="text-xs font-mono text-[#FFF5F5]">
                          <p className="text-[10px] uppercase tracking-wider text-[#FFB3BD] font-bold">
                            Active Live Code (Admin Only)
                          </p>
                          <p className="text-lg font-bold text-white tracking-wider mt-0.5">
                            {overview.activeCodeMeta.plaintextCode || overview.activeCodeMeta.codeHint}
                          </p>
                        </div>
                        {overview.activeCodeMeta.plaintextCode && (
                          <button
                            type="button"
                            onClick={() => void handleCopyCode(overview.activeCodeMeta!.plaintextCode!)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#6E1420] text-xs font-bold uppercase cursor-pointer shrink-0"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{copiedCode ? 'Copied!' : 'Copy'}</span>
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2.5 pt-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void handleToggleAttendance(
                            overview.activeStream!.videoId,
                            !overview.activeStream!.attendanceOpen
                          )
                        }
                        className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider text-white whitespace-nowrap shrink-0 cursor-pointer ${
                          overview.activeStream.attendanceOpen
                            ? 'bg-[#520F18] hover:bg-black/40 border border-white/25'
                            : 'bg-emerald-700 hover:bg-emerald-800'
                        }`}
                      >
                        {overview.activeStream.attendanceOpen ? 'Close Attendance' : 'Open Attendance'}
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleEndLivestream(overview.activeStream!.videoId)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2B080D] border border-white/25 text-white text-xs font-bold uppercase tracking-wider hover:bg-black whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>End Livestream</span>
                      </button>
                    </div>
                  </div>

                  {/* Generate / Rotate Code Form for Active Stream */}
                  <form
                    onSubmit={handleGenerateCode}
                    className="lg:col-span-6 p-6 rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/20 space-y-4 text-[#2B0B10]"
                  >
                    <div className="flex items-center gap-2 text-[#6E1420]">
                      <KeyRound className="w-4 h-4 text-[#7C1826]" />
                      <h3 className="font-display font-bold text-lg uppercase">
                        Rotate Today&apos;s Attendance Code
                      </h3>
                    </div>

                    <div>
                      <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                        Custom Code (Optional · Valid Until Livestream Ends)
                      </label>
                      <input
                        type="text"
                        placeholder="Auto-generate SCT-XXXXXX if empty"
                        value={customCode}
                        onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] placeholder:text-[#6E1420]/45 font-mono text-xs uppercase focus:outline-none focus:border-[#7C1826]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="btn-smooth w-full py-3 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
                    >
                      Generate &amp; Save Live Code
                    </button>

                    {generatedCodeReveal && (
                      <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-[11px] font-bold uppercase text-emerald-800">
                            Active Live Code (Valid Until Stream Ends):
                          </p>
                          <p className="font-mono text-2xl font-bold text-emerald-950 tracking-wider mt-0.5">
                            {generatedCodeReveal.code}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyCode(generatedCodeReveal.code)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-emerald-300 text-xs font-bold uppercase text-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copiedCode ? 'Copied!' : 'Copy'}</span>
                        </button>
                      </div>
                    )}
                  </form>
                </div>
              ) : (
                <form
                  onSubmit={handleActivateYouTubeStream}
                  className="p-6 sm:p-7 rounded-3xl crimson-panel border border-white/25 text-white space-y-5"
                >
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#FFB3BD]">
                      <Radio className="w-4 h-4" />
                      <span>Firebase YouTube Live Control</span>
                    </span>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-white">
                      Activate a YouTube Livestream
                    </h3>
                    <p className="text-xs sm:text-sm text-[#FFF5F5]/80 max-w-2xl leading-relaxed">
                      Paste your real YouTube Live URL or Video ID to open live attendance in Firebase and auto-generate today&apos;s hashed secret code.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#FFB3BD] mb-1">
                        YouTube Live URL or Video ID *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="https://youtube.com/live/..."
                        value={liveYoutubeUrl}
                        onChange={(e) => setLiveYoutubeUrl(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white text-[#2B0B10] placeholder:text-[#6E1420]/45 text-xs font-mono focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#FFB3BD] mb-1">
                        Livestream Title *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        placeholder="e.g. Minecraft SMP Live Episode 24"
                        value={liveStreamTitle}
                        onChange={(e) => setLiveStreamTitle(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white text-[#2B0B10] placeholder:text-[#6E1420]/45 text-xs focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#FFB3BD] mb-1">
                        Custom Code (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={32}
                        placeholder="Auto SCT-XXXXXX if empty"
                        value={customCode}
                        onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white text-[#2B0B10] placeholder:text-[#6E1420]/45 text-xs font-mono uppercase focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={busy || !liveYoutubeUrl.trim() || !liveStreamTitle.trim()}
                      className="btn-smooth inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FFF5F5] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Radio className="w-3.5 h-3.5 text-[#7C1826]" />
                      <span>{busy ? 'Activating...' : 'Go Live & Open Attendance'}</span>
                    </button>
                  </div>

                  {ytDetection && ytDetection.recentStreams.length > 0 && (
                    <div className="pt-4 border-t border-white/15 space-y-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#FFB3BD]">
                        Recent Streams Detected on {ytDetection.channel.channelHandle} (Click to Pre-fill)
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        {ytDetection.recentStreams.slice(0, 3).map((rs) => (
                          <button
                            key={rs.videoId}
                            type="button"
                            onClick={() => {
                              setLiveYoutubeUrl(rs.youtubeUrl);
                              setLiveStreamTitle(rs.title);
                            }}
                            className="text-left p-2.5 rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 flex items-center gap-2.5 transition-colors cursor-pointer"
                          >
                            <img
                              src={rs.thumbnailUrl}
                              alt={rs.title}
                              referrerPolicy="no-referrer"
                              className="w-16 h-10 rounded-lg object-cover shrink-0 bg-black/30"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-white line-clamp-1">{rs.title}</p>
                              <p className="text-[10px] text-[#FFB3BD] truncate">{rs.metaText || rs.videoId}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </form>
              )}
            </div>

            {/* Livestream History Table */}
            <div className="crimson-card rounded-[24px] overflow-hidden">
              <div className="px-6 py-5 border-b border-[#7C1826]/12 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                  Livestream Session History ({livestreams.length})
                </h2>
                {livestreams.some((s) => s.status === 'ended') &&
                  (confirmKey === 'ls-clear-ended' ? (
                    <span className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleClearEndedLivestreams()}
                        className="px-3.5 py-2 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase cursor-pointer"
                      >
                        Confirm Clear Ended
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmKey(null)}
                        className="px-3 py-2 rounded-xl border border-[#7C1826]/25 text-[#6E1420] text-xs font-bold uppercase cursor-pointer"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmKey('ls-clear-ended')}
                      className="btn-smooth inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#7C1826]/25 bg-[#FDF4F4] text-[#7C1826] hover:bg-[#FDE4E6] text-xs font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Ended History</span>
                    </button>
                  ))}
              </div>
              {livestreams.length === 0 ? (
                <div className="p-8 text-sm text-[#6E1420]/75">No livestream sessions recorded yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#7C1826]/12 text-xs font-bold uppercase text-[#6E1420]/70 bg-[#FDF4F4]/60">
                        <th className="py-3 px-6">Title</th>
                        <th className="py-3 px-4">Started</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Attendees</th>
                        <th className="py-3 px-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#7C1826]/10 text-sm">
                      {livestreams.map((s) => (
                        <tr key={s.videoId} className="hover:bg-[#FDF4F4]/70">
                          <td className="py-3 px-6 font-semibold text-[#2B0B10]">{s.title}</td>
                          <td className="py-3 px-4 text-xs text-[#6E1420]/80 tabular-nums whitespace-nowrap">
                            {new Date(s.startedAt).toLocaleString()}
                          </td>
                          <td className="py-3 px-4 text-xs font-bold uppercase">
                            <span className={s.status === 'live' ? 'text-[#9E1F2E]' : 'text-[#6E1420]/65'}>
                              {s.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-[#2B0B10] tabular-nums">
                            {s.attendanceCount ?? 0}
                          </td>
                          <td className="py-3 px-6 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              {s.status === 'live' && (
                                <button
                                  type="button"
                                  onClick={() => void handleEndLivestream(s.videoId)}
                                  className="text-xs font-bold uppercase text-[#6E1420] hover:underline cursor-pointer"
                                >
                                  End Stream
                                </button>
                              )}
                              {confirmKey === `ls-del:${s.videoId}` ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleDeleteLivestream(s.videoId, s.title)}
                                    className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white text-[11px] font-bold uppercase cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmKey(null)}
                                    className="px-2 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] text-[11px] font-bold uppercase cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  title={`Delete ${s.title}`}
                                  onClick={() => setConfirmKey(`ls-del:${s.videoId}`)}
                                  className="p-1.5 rounded-lg text-[#7C1826] hover:bg-[#FDF4F4] cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: USERS */}
        {tab === 'users' && (
          <div className="space-y-5">
            <div className="crimson-card rounded-2xl p-4 flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#6E1420]/55 absolute left-3.5 top-3" />
                <input
                  type="text"
                  placeholder="Search by Name, Roll No, Register No, Gmail, or YouTube..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] placeholder:text-[#6E1420]/45 text-sm focus:outline-none focus:border-[#7C1826]"
                />
              </div>
              <select
                value={userStatusFilter}
                onChange={(e) => setUserStatusFilter(e.target.value)}
                className="px-4 py-2.5 rounded-xl border border-[#7C1826]/20 text-sm bg-white text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
              >
                <option value="all">All Statuses</option>
                <option value="approved">Approved</option>
                <option value="pending">Pending</option>
                <option value="rejected">Rejected</option>
                <option value="suspended">Suspended</option>
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleApproveAllPending()}
                className="btn-smooth inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider hover:bg-emerald-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span>Approve Pending</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void downloadAuthenticatedCsv(
                    '/api/admin/users/export',
                    'sodacrafttamil-members.csv'
                  )
                }
                className="btn-smooth inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="crimson-card rounded-[24px] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#7C1826]/12 text-xs font-bold uppercase text-[#6E1420]/70 bg-[#FDF4F4]/60">
                      <th className="py-3.5 px-6">Member</th>
                      <th className="py-3.5 px-4">Roll / Reg No</th>
                      <th className="py-3.5 px-4">YouTube Channel</th>
                      <th className="py-3.5 px-4">Role / Status</th>
                      <th className="py-3.5 px-4 text-right">Points</th>
                      <th className="py-3.5 px-6 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#7C1826]/10 text-sm">
                    {users.map((u) => (
                      <tr key={u.id} className="hover:bg-[#FDF4F4]/70">
                        <td className="py-3.5 px-6">
                          <p className="font-semibold text-[#2B0B10]">{u.fullName}</p>
                          <p className="text-xs text-[#6E1420]/70">{u.email}</p>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs tabular-nums">
                          <button
                            type="button"
                            onClick={() => openEditUser(u)}
                            title="Click to edit Roll No & Register Number"
                            className="text-left hover:underline cursor-pointer"
                          >
                            <span className="block font-semibold text-[#2B0B10]">
                              Roll: {u.rollNumber || '—'}
                            </span>
                            <span className="block text-[#6E1420]/75">
                              Reg: {u.registerNumber || '—'}
                            </span>
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold text-[#2B0B10]">
                          <p>{u.youtubeChannelTitle || 'Not synced'}</p>
                          {u.youtubeChannelHandle && (
                            <p className="font-mono text-[#6E1420]/75">{u.youtubeChannelHandle}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <span className="font-bold uppercase text-[#7C1826]">{u.role}</span> ·{' '}
                          <span className="capitalize text-[#2B0B10]">{u.status}</span>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs font-bold tabular-nums text-[#2B0B10]">
                          {u.points}
                        </td>
                        <td className="py-3.5 px-6 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              title="Edit Roll No, Register No & Member Details"
                              onClick={() => openEditUser(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#7C1826]/25 text-[#6E1420] hover:bg-[#FDF4F4] text-xs font-bold uppercase cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            {u.status !== 'approved' && (
                              <button
                                type="button"
                                title="Approve"
                                onClick={() => void handleUserStatus(u.id, 'approved')}
                                className="p-1.5 rounded-xl bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {u.status !== 'suspended' && (
                              <button
                                type="button"
                                title="Suspend"
                                onClick={() => void handleUserStatus(u.id, 'suspended')}
                                className="p-1.5 rounded-xl bg-[#7C1826] text-white hover:bg-[#6E1420] cursor-pointer"
                              >
                                <UserX className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {u.id !== user.id &&
                              (confirmKey === `user-del:${u.id}` ? (
                                <span className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleDeleteUser(u)}
                                    className="px-2 py-1 rounded-lg bg-[#7C1826] text-white text-[10px] font-bold uppercase cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmKey(null)}
                                    className="px-2 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] text-[10px] font-bold uppercase cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  title="Delete member account & history"
                                  onClick={() => setConfirmKey(`user-del:${u.id}`)}
                                  className="p-1.5 rounded-xl border border-[#7C1826]/25 text-[#7C1826] hover:bg-[#FDF4F4] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: ATTENDANCE MANAGEMENT */}
        {tab === 'attendance' && (
          <div className="space-y-6">
            <form
              onSubmit={handleManualAttendance}
              className="crimson-card rounded-[24px] p-6 space-y-4"
            >
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#7C1826]" />
                <h2 className="font-display text-lg font-bold uppercase text-[#6E1420]">
                  Manually Add Attendance (Audited)
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  required
                  value={manualUserId}
                  onChange={(e) => setManualUserId(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-[#7C1826]/20 text-xs bg-white text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
                >
                  <option value="">Select Member...</option>
                  {users
                    .filter((u) => u.status === 'approved')
                    .map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.youtubeChannelHandle || u.email})
                      </option>
                    ))}
                </select>

                <select
                  required
                  value={manualVideoId}
                  onChange={(e) => setManualVideoId(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-[#7C1826]/20 text-xs bg-white text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
                >
                  <option value="">Select Livestream...</option>
                  {livestreams.map((s) => (
                    <option key={s.videoId} value={s.videoId}>
                      {s.title}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  required
                  minLength={3}
                  placeholder="Audit reason (e.g. Stream lag during code window)"
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  className="px-3.5 py-2.5 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] placeholder:text-[#6E1420]/45 text-xs focus:outline-none focus:border-[#7C1826]"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="btn-smooth px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
              >
                Add Audited Attendance
              </button>
            </form>

            <div className="crimson-card rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-1 gap-3">
                <input
                  type="text"
                  placeholder="Search name, Roll No, Register No, Gmail, or YouTube..."
                  value={attSearch}
                  onChange={(e) => setAttSearch(e.target.value)}
                  className="flex-1 px-4 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] placeholder:text-[#6E1420]/45 text-xs focus:outline-none focus:border-[#7C1826]"
                />
                <select
                  value={attVideoFilter}
                  onChange={(e) => setAttVideoFilter(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-[#7C1826]/20 text-xs bg-white text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
                >
                  <option value="all">All Livestreams</option>
                  {livestreams.map((s) => (
                    <option key={s.videoId} value={s.videoId}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {attendanceRows.length > 0 &&
                  (confirmKey === 'att-clear' ? (
                    <span className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleClearAttendanceHistory(attVideoFilter)}
                        className="px-3.5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Confirm Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmKey(null)}
                        className="px-3 py-2.5 rounded-xl border border-[#7C1826]/25 text-[#6E1420] text-xs font-bold uppercase cursor-pointer"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmKey('att-clear')}
                      className="btn-smooth inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#7C1826]/25 bg-[#FDF4F4] text-[#7C1826] text-xs font-bold uppercase tracking-wider hover:bg-[#FDE4E6] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{attVideoFilter === 'all' ? 'Clear All History' : 'Clear Stream History'}</span>
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() =>
                    void downloadAuthenticatedCsv(
                      `/api/admin/attendance?format=csv&videoId=${encodeURIComponent(attVideoFilter)}`,
                      'sodacrafttamil-admin-attendance.csv'
                    )
                  }
                  className="btn-smooth inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="crimson-card rounded-[24px] overflow-hidden">
              {attendanceRows.length === 0 ? (
                <div className="p-8 text-sm text-[#6E1420]/75">No attendance records match your filter.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#7C1826]/12 text-xs font-bold uppercase text-[#6E1420]/70 bg-[#FDF4F4]/60">
                        <th className="py-3.5 px-6">Member</th>
                        <th className="py-3.5 px-4">YouTube Channel</th>
                        <th className="py-3.5 px-4">Livestream</th>
                        <th className="py-3.5 px-4">Timestamp</th>
                        <th className="py-3.5 px-6 text-right">Remove</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#7C1826]/10 text-sm">
                      {attendanceRows.map((row) => (
                        <tr key={row.id} className="hover:bg-[#FDF4F4]/70">
                          <td className="py-3 px-6">
                            <p className="font-semibold text-[#2B0B10]">{row.fullName}</p>
                            <p className="text-xs text-[#6E1420]/70">{row.email}</p>
                            {(row.rollNumber || row.registerNumber) && (
                              <p className="text-[11px] font-mono text-[#7C1826] tabular-nums mt-0.5">
                                {row.rollNumber ? `Roll: ${row.rollNumber}` : ''}
                                {row.rollNumber && row.registerNumber ? ' · ' : ''}
                                {row.registerNumber ? `Reg: ${row.registerNumber}` : ''}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#2B0B10]">
                            {row.youtubeChannelHandle || row.youtubeChannelTitle || '—'}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#2B0B10] font-medium">{row.streamTitle}</td>
                          <td className="py-3 px-4 font-mono text-xs text-[#6E1420]/80 tabular-nums">
                            {new Date(row.markedAt).toLocaleString()} ({row.source})
                          </td>
                          <td className="py-3 px-6 text-right whitespace-nowrap">
                            {confirmKey === `att-del:${row.id}` ? (
                              <span className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteAttendance(row.id)}
                                  className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white text-[11px] font-bold uppercase cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmKey(null)}
                                  className="px-2 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] text-[11px] font-bold uppercase cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmKey(`att-del:${row.id}`)}
                                className="p-1.5 rounded-xl text-[#7C1826] hover:bg-[#FDF4F4] cursor-pointer"
                                title="Remove attendance record"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: COMMUNITY NOTICES & POLLS */}
        {tab === 'community' && (
          <div className="space-y-6">
            <div className="crimson-panel border border-white/25 text-white rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 font-bold uppercase tracking-wider">
                <Shield className="w-4 h-4 text-[#FFB3BD]" />
                <span>Admin-Only Publishing Controls</span>
              </div>
              <span className="text-[#FFF5F5]/85">
                Only administrators can create, pin, close, or delete polls, posts, and notices.
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Notice & Schedule Publisher */}
              <div className="lg:col-span-6 crimson-card rounded-[28px] p-6 space-y-5">
                <div className="flex items-center gap-2.5">
                  <Megaphone className="w-5 h-5 text-[#7C1826]" />
                  <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                    Notice &amp; Post Publisher
                  </h2>
                </div>

                <form onSubmit={handleCreateNotice} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                        Notice Title
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={120}
                        placeholder="Sunday SMP Boss Fight"
                        value={noticeTitle}
                        onChange={(e) => setNoticeTitle(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                        Category
                      </label>
                      <select
                        value={noticeCategory}
                        onChange={(e) =>
                          setNoticeCategory(e.target.value as 'Event' | 'Schedule' | 'Giveaway' | 'Update')
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
                      >
                        <option value="Schedule">Schedule</option>
                        <option value="Event">Event</option>
                        <option value="Giveaway">Giveaway</option>
                        <option value="Update">Update</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                      Event Date / Time (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={64}
                      placeholder="e.g. Saturday 8:00 PM IST"
                      value={noticeEventDate}
                      onChange={(e) => setNoticeEventDate(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                      Announcement Details
                    </label>
                    <textarea
                      required
                      minLength={5}
                      maxLength={400}
                      rows={3}
                      placeholder="Share livestream schedule, SMP event rules, or giveaway details..."
                      value={noticeBody}
                      onChange={(e) => setNoticeBody(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] focus:outline-none focus:border-[#7C1826] resize-none"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-semibold text-[#2B0B10] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noticePinned}
                      onChange={(e) => setNoticePinned(e.target.checked)}
                      className="accent-[#7C1826]"
                    />
                    <span>Pin this notice at the top of Community Hub</span>
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-smooth w-full py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
                  >
                    Publish Notice
                  </button>
                </form>

                <div className="space-y-2.5 pt-2 border-t border-[#7C1826]/12">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase text-[#6E1420]/75">
                      Published Notices ({notices.length})
                    </p>
                    {notices.length > 0 &&
                      (confirmKey === 'clear-notices' ? (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleClearNotices()}
                            className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white text-[10px] font-bold uppercase cursor-pointer"
                          >
                            Confirm Clear
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmKey(null)}
                            className="px-2 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] text-[10px] font-bold uppercase cursor-pointer"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmKey('clear-notices')}
                          className="text-[11px] font-bold uppercase text-[#7C1826] hover:underline cursor-pointer"
                        >
                          Clear All
                        </button>
                      ))}
                  </div>
                  {notices.length === 0 ? (
                    <p className="text-xs text-[#6E1420]/70">No notices published yet.</p>
                  ) : (
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {notices.map((n) => (
                        <div
                          key={n.id}
                          className="rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15 p-3.5 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="text-[11px] font-bold uppercase text-[#7C1826]">
                              {n.category}
                              {n.isPinned ? ' · Pinned' : ''}
                              {n.eventDate ? ` · ${n.eventDate}` : ''}
                            </p>
                            <p className="text-xs font-bold text-[#2B0B10]">{n.title}</p>
                            <p className="text-xs text-[#2B0B10]/75 line-clamp-2">{n.body}</p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleToggleNoticePinned(n)}
                              title={n.isPinned ? 'Unpin notice' : 'Pin notice'}
                              className="p-1.5 rounded-lg text-[#6E1420] hover:bg-white cursor-pointer"
                            >
                              {n.isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteNotice(n.id)}
                              aria-label={`Delete ${n.title}`}
                              className="p-1.5 rounded-lg text-[#7C1826] hover:bg-white cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Live Polls Manager */}
              <div className="lg:col-span-6 crimson-card rounded-[28px] p-6 space-y-5">
                <div className="flex items-center gap-2.5">
                  <BarChart3 className="w-5 h-5 text-[#7C1826]" />
                  <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                    Live Polls Manager
                  </h2>
                </div>

                <form onSubmit={handleCreatePoll} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                      Poll Question
                    </label>
                    <input
                      type="text"
                      required
                      minLength={5}
                      maxLength={160}
                      placeholder="Which game should we play on Friday's livestream?"
                      value={pollQuestion}
                      onChange={(e) => setPollQuestion(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-[#6E1420]">
                        Poll Options ({pollOptions.length}/6)
                      </span>
                      {pollOptions.length < 6 && (
                        <button
                          type="button"
                          onClick={() => setPollOptions((opts) => [...opts, ''])}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#7C1826] hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Option</span>
                        </button>
                      )}
                    </div>
                    {pollOptions.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          required
                          maxLength={60}
                          placeholder={`Option ${idx + 1}`}
                          value={opt}
                          onChange={(e) =>
                            setPollOptions((prev) =>
                              prev.map((item, i) => (i === idx ? e.target.value : item))
                            )
                          }
                          className="flex-1 px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
                        />
                        {pollOptions.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove option ${idx + 1}`}
                            className="p-2 rounded-xl text-[#7C1826] hover:bg-[#FDF4F4] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="btn-smooth w-full py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
                  >
                    Launch Community Poll
                  </button>
                </form>

                <div className="space-y-2.5 pt-2 border-t border-[#7C1826]/12">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase text-[#6E1420]/75">
                      Active &amp; Past Polls ({polls.length})
                    </p>
                    {polls.some((p) => !p.isOpen) &&
                      (confirmKey === 'clear-closed-polls' ? (
                        <span className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleClearClosedPolls()}
                            className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white text-[10px] font-bold uppercase cursor-pointer"
                          >
                            Confirm Clear
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmKey(null)}
                            className="px-2 py-1 rounded-lg border border-[#7C1826]/25 text-[#6E1420] text-[10px] font-bold uppercase cursor-pointer"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmKey('clear-closed-polls')}
                          className="text-[11px] font-bold uppercase text-[#7C1826] hover:underline cursor-pointer"
                        >
                          Clear Closed
                        </button>
                      ))}
                  </div>
                  {polls.length === 0 ? (
                    <p className="text-xs text-[#6E1420]/70">No polls created yet.</p>
                  ) : (
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {polls.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15 p-3.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-[#2B0B10]">{p.question}</p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => void handleTogglePollOpen(p)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase cursor-pointer ${
                                  p.isOpen
                                    ? 'bg-emerald-700 text-white'
                                    : 'bg-[#7C1826]/15 text-[#6E1420]'
                                }`}
                              >
                                {p.isOpen ? 'Open' : 'Closed'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeletePoll(p.id)}
                                aria-label={`Delete poll ${p.question}`}
                                className="p-1.5 rounded-lg text-[#7C1826] hover:bg-white cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          <p className="text-[11px] font-mono text-[#6E1420]/80 tabular-nums">
                            {p.totalVotes} votes · {p.options.map((o) => `${o.label} (${o.votes})`).join(' / ')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: AUDIT LOGS & SETTINGS */}
        {tab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleSaveSettings}
              className="lg:col-span-5 crimson-card rounded-[24px] p-6 space-y-4 h-fit text-[#2B0B10]"
            >
              <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                Platform Settings
              </h2>

              <div>
                <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                  YouTube Channel Handle
                </label>
                <input
                  type="text"
                  value={settings.youtube_channel_handle || ''}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, youtube_channel_handle: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-xs focus:outline-none focus:border-[#7C1826]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                  YouTube Channel ID (Auto-resolved or manual)
                </label>
                <input
                  type="text"
                  value={settings.youtube_channel_id || ''}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, youtube_channel_id: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] font-mono text-xs focus:outline-none focus:border-[#7C1826]"
                />
              </div>

              {settings.youtube_channel_name && (
                <div className="p-3 rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15 flex items-center gap-3">
                  <img
                    src={settings.youtube_channel_logo || BRAND_LOGO_URL}
                    alt={settings.youtube_channel_name}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-xl object-cover border border-[#7C1826]/20"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase text-[#7C1826]">
                      Synced YouTube Channel Profile
                    </p>
                    <p className="text-sm font-bold text-[#2B0B10] truncate">
                      {settings.youtube_channel_name} ({settings.youtube_channel_handle || '@SodaCraftTamil'})
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                  YouTube Channel Display Name
                </label>
                <input
                  type="text"
                  placeholder="SodaCraftTamil"
                  value={settings.youtube_channel_name || ''}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, youtube_channel_name: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] placeholder:text-[#6E1420]/45 text-xs focus:outline-none focus:border-[#7C1826]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                  Points Per Attendance
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={settings.points_per_attendance || '10'}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, points_per_attendance: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-xs tabular-nums focus:outline-none focus:border-[#7C1826]"
                />
              </div>

              <div className="space-y-2 pt-1 text-xs text-[#2B0B10]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.auto_approve_registrations !== 'false'}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        auto_approve_registrations: e.target.checked ? 'true' : 'false',
                      }))
                    }
                    className="accent-[#7C1826]"
                  />
                  <span>Auto-approve new member registrations</span>
                </label>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-smooth px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
                >
                  Save Firebase Settings
                </button>
              </div>
            </form>

            {/* Audit Logs */}
            <div className="lg:col-span-7 crimson-card rounded-[24px] overflow-hidden text-[#2B0B10]">
              <div className="px-6 py-5 border-b border-[#7C1826]/12 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                  Admin Activity Audit Log ({auditLogs.length})
                </h2>
                {auditLogs.length > 0 &&
                  (confirmKey === 'clear-audit' ? (
                    <span className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleClearAuditLogs()}
                        className="px-3 py-1.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase cursor-pointer"
                      >
                        Confirm Clear
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmKey(null)}
                        className="px-2.5 py-1.5 rounded-xl border border-[#7C1826]/25 text-[#6E1420] text-xs font-bold uppercase cursor-pointer"
                      >
                        Cancel
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmKey('clear-audit')}
                      className="btn-smooth inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#7C1826]/25 bg-[#FDF4F4] text-[#7C1826] hover:bg-[#FDE4E6] text-xs font-bold uppercase cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear Audit History</span>
                    </button>
                  ))}
              </div>
              <div className="max-h-[540px] overflow-y-auto divide-y divide-[#7C1826]/10">
                {auditLogs.length === 0 ? (
                  <div className="p-8 text-sm text-[#6E1420]/75">No administrative actions logged yet.</div>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log.id} className="px-6 py-3.5 text-xs flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold uppercase text-[#7C1826]">{log.action}</span>
                          <span className="font-mono text-[#6E1420]/70 tabular-nums">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[#2B0B10] font-medium">{log.details}</p>
                        <p className="text-[#6E1420]/70">Actor: {log.actorEmail}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAuditLog(log.id)}
                        title="Delete audit entry"
                        className="p-1.5 rounded-lg text-[#7C1826] hover:bg-[#FDF4F4] cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'badges' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Create / Edit Custom Badge Form */}
              <form
                onSubmit={handleSaveCustomBadge}
                className="lg:col-span-6 crimson-card rounded-[24px] p-6 space-y-4 text-[#2B0B10]"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Award className="w-5 h-5 text-[#7C1826]" />
                    <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                      {editingBadgeId ? 'Edit Custom Badge' : 'Create Custom Badge'}
                    </h2>
                  </div>
                  {editingBadgeId && (
                    <button
                      type="button"
                      onClick={resetCustomBadgeForm}
                      className="px-3 py-1 rounded-xl border border-[#7C1826]/25 text-xs font-bold uppercase text-[#6E1420] hover:bg-[#FDF4F4] cursor-pointer"
                    >
                      New Badge
                    </button>
                  )}
                </div>

                <p className="text-xs text-[#6E1420]/80 leading-relaxed">
                  Design exclusive SodaCraftTamil badges (VIP Supporter, Event Winner, OG Member, Moderator) and award them directly to users.
                </p>

                {/* Live Badge Preview */}
                <div
                  className={`rounded-2xl p-4 flex items-center gap-4 ${
                    badgeShowBorder
                      ? `border ${getBadgeTierCardStyle(badgeTier).cardTint}`
                      : 'bg-[#FDF4F4]/60'
                  }`}
                >
                  <CustomBadgeEmblem
                    title={badgeTitle.trim() || 'Custom Badge'}
                    tier={badgeTier}
                    icon={badgeIcon}
                    imageUrl={badgeImageUrl.trim()}
                    showBorder={badgeShowBorder}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="font-display text-lg font-extrabold uppercase text-[#2B0B10] truncate">
                        {badgeTitle.trim() || 'MVP Supporter'}
                      </p>
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                          getBadgeTierCardStyle(badgeTier).label
                        }`}
                      >
                        {badgeTier} · {badgeShowBorder ? 'Admin' : 'No Border'}
                      </span>
                    </div>
                    <p className="text-xs text-[#6E1420]/80 line-clamp-2">
                      {badgeDescription.trim() || 'Special badge awarded by SodaCraftTamil Admin.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                      Badge Title
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      placeholder="e.g. Tournament Champ"
                      value={badgeTitle}
                      onChange={(e) => setBadgeTitle(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                      Badge Tier Color
                    </label>
                    <select
                      value={badgeTier}
                      onChange={(e) => setBadgeTier(e.target.value as BadgeTier)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
                    >
                      {BADGE_TIER_OPTIONS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                    Badge Description
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    placeholder="e.g. Awarded for winning the Sunday SMP Bedwars event"
                    value={badgeDescription}
                    onChange={(e) => setBadgeDescription(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
                  />
                </div>

                {/* Icon Picker */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold uppercase text-[#6E1420]">
                    Badge Emblem Icon
                  </label>
                  <div className="grid grid-cols-5 gap-2">
                    {BADGE_ICON_OPTIONS.map((opt) => {
                      const active = badgeIcon === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBadgeIcon(opt.id)}
                          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[10px] font-bold uppercase cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#7C1826] text-white border-[#7C1826]'
                              : 'bg-white text-[#6E1420] border-[#7C1826]/20 hover:bg-[#FDF4F4]'
                          }`}
                        >
                          {renderBadgeIcon(opt.id, 'w-4 h-4')}
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Custom Artwork Upload */}
                <div className="rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase text-[#6E1420]">
                      Custom Badge Image (Optional)
                    </span>
                    <label className="btn-smooth inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingBadgeImage ? 'Uploading...' : 'Upload Icon Image'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        disabled={uploadingBadgeImage}
                        onChange={(e) => void handleUploadBadgeArtwork(e)}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Leave blank to use icon emblem, or paste/upload an image"
                      value={badgeImageUrl}
                      onChange={(e) => setBadgeImageUrl(e.target.value)}
                      className="flex-1 px-3 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-xs focus:outline-none focus:border-[#7C1826]"
                    />
                    {badgeImageUrl && (
                      <button
                        type="button"
                        onClick={() => setBadgeImageUrl('')}
                        aria-label="Clear custom badge image"
                        className="p-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#7C1826] hover:bg-[#FDE4E6] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional Badge Border Toggle */}
                <div className="rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="block text-xs font-bold uppercase text-[#6E1420]">
                      Badge Border (Optional)
                    </span>
                    <p className="text-[11px] text-[#6E1420]/75">
                      Turn off for borderless custom PNG badges or a clean frameless look.
                    </p>
                  </div>
                  <div className="inline-flex items-center rounded-xl border border-[#7C1826]/20 bg-white p-0.5">
                    <button
                      type="button"
                      onClick={() => setBadgeShowBorder(true)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                        badgeShowBorder
                          ? 'bg-[#7C1826] text-white'
                          : 'text-[#6E1420] hover:bg-[#FDF4F4]'
                      }`}
                    >
                      With Border
                    </button>
                    <button
                      type="button"
                      onClick={() => setBadgeShowBorder(false)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                        !badgeShowBorder
                          ? 'bg-[#7C1826] text-white'
                          : 'text-[#6E1420] hover:bg-[#FDF4F4]'
                      }`}
                    >
                      No Border
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={busy || uploadingBadgeImage}
                    className="btn-smooth px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Saving...' : editingBadgeId ? 'Update Custom Badge' : 'Create Custom Badge'}
                  </button>
                  {editingBadgeId && (
                    <button
                      type="button"
                      onClick={resetCustomBadgeForm}
                      className="px-4 py-2.5 rounded-xl border border-[#7C1826]/25 text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FDF4F4] cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </form>

              {/* Award Custom Badge to Member Form */}
              <div className="lg:col-span-6 space-y-6">
                <form
                  onSubmit={handleAwardCustomBadge}
                  className="crimson-card rounded-[24px] p-6 space-y-4 text-[#2B0B10]"
                >
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-[#7C1826]" />
                    <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                      Give Badge to User
                    </h2>
                  </div>
                  <p className="text-xs text-[#6E1420]/80 leading-relaxed">
                    Select any custom badge and grant it directly to a registered member. It appears instantly on their Dashboard, Member Card, Leaderboard, and Squad Roster.
                  </p>

                  <div>
                    <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                      Select Custom Badge
                    </label>
                    <select
                      required
                      value={awardBadgeId}
                      onChange={(e) => setAwardBadgeId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
                    >
                      <option value="">— Choose a custom badge —</option>
                      {customBadges.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.title} ({b.tier.toUpperCase()} · {b.awardCount} holders)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                      Select Member ({users.length} registered)
                    </label>
                    <select
                      required
                      value={awardUserId}
                      onChange={(e) => setAwardUserId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
                    >
                      <option value="">— Choose a user —</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.youtubeChannelTitle || u.fullName}
                          {u.rollNumber ? ` [${u.rollNumber}]` : ''}
                          {u.youtubeChannelHandle ? ` · ${u.youtubeChannelHandle}` : ''} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                      Award Note / Reason (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      placeholder="e.g. Top supporter in Friday Night Minecraft Live!"
                      value={awardNote}
                      onChange={(e) => setAwardNote(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy || customBadges.length === 0 || users.length === 0}
                    className="btn-smooth w-full py-2.5 px-5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Awarding...' : 'Award Custom Badge to User'}
                  </button>
                </form>

                {/* Created Custom Badges Catalog */}
                <div className="crimson-card rounded-[24px] overflow-hidden text-[#2B0B10]">
                  <div className="px-6 py-4 border-b border-[#7C1826]/12 flex items-center justify-between gap-3">
                    <h2 className="font-display text-lg font-bold uppercase text-[#6E1420]">
                      Badge Catalog ({customBadges.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => void loadCustomBadges()}
                      className="p-2 rounded-xl border border-[#7C1826]/20 text-[#6E1420] hover:bg-[#FDF4F4] cursor-pointer"
                      title="Refresh custom badges"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="divide-y divide-[#7C1826]/10 max-h-[340px] overflow-y-auto">
                    {customBadges.length === 0 ? (
                      <div className="p-6 text-center space-y-1.5 text-xs text-[#6E1420]/75">
                        <Award className="w-7 h-7 text-[#7C1826]/45 mx-auto" />
                        <p className="font-semibold text-[#2B0B10]">No custom badges created yet.</p>
                        <p>Create your first custom badge on the left, then award it to users.</p>
                      </div>
                    ) : (
                      customBadges.map((b) => (
                        <div key={b.id} className="p-4 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <CustomBadgeEmblem
                              title={b.title}
                              tier={b.tier}
                              icon={b.icon}
                              imageUrl={b.imageUrl}
                              showBorder={b.showBorder}
                              size="md"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="font-display text-base font-bold uppercase text-[#2B0B10] truncate">
                                  {b.title}
                                </p>
                                <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-[#FDF4F4] border border-[#7C1826]/15 text-[#7C1826]">
                                  {b.awardCount} awarded
                                </span>
                                {b.showBorder === false && (
                                  <span className="text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                    No Border
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[#6E1420]/75 truncate">{b.description}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setAwardBadgeId(b.id);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FDF4F4] border border-[#7C1826]/20 text-[#7C1826] hover:bg-[#FDE4E6] text-[11px] font-bold uppercase cursor-pointer"
                            >
                              Give
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditCustomBadge(b)}
                              className="p-1.5 rounded-lg border border-[#7C1826]/20 text-[#6E1420] hover:bg-[#FDF4F4] cursor-pointer"
                              title="Edit badge"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {confirmKey === `delete-badge-${b.id}` ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDeleteCustomBadge(b.id)}
                                  className="px-2 py-1 rounded-lg bg-[#7C1826] text-white text-[10px] font-bold uppercase cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmKey(null)}
                                  className="px-2 py-1 rounded-lg border border-[#7C1826]/20 text-[#6E1420] text-[10px] font-bold uppercase cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmKey(`delete-badge-${b.id}`)}
                                className="p-1.5 rounded-lg border border-[#7C1826]/20 text-[#7C1826] hover:bg-[#FDF4F4] cursor-pointer"
                                title="Delete badge"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Awarded User Badges Table */}
            <div className="crimson-card rounded-[24px] overflow-hidden text-[#2B0B10]">
              <div className="px-6 py-5 border-b border-[#7C1826]/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                    Badges Awarded to Users ({filteredBadgeAwards.length})
                  </h2>
                  <p className="text-xs text-[#6E1420]/75">
                    Every custom badge awarded below is live on the member&apos;s Dashboard, Leaderboard, and Squad Roster.
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-[#6E1420]/55 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search user, roll no, badge..."
                    value={awardFilterSearch}
                    onChange={(e) => setAwardFilterSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-xs text-[#2B0B10] focus:outline-none focus:border-[#7C1826]"
                  />
                </div>
              </div>

              {filteredBadgeAwards.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#6E1420]/75">
                  No custom badges have been awarded yet. Use &ldquo;Give Badge to User&rdquo; above to award one.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#7C1826]/12 text-xs font-bold uppercase text-[#6E1420]/70 bg-[#FDF4F4]/70">
                        <th className="py-3.5 px-6">Badge</th>
                        <th className="py-3.5 px-4">Member</th>
                        <th className="py-3.5 px-4">Award Note</th>
                        <th className="py-3.5 px-4">Awarded Date</th>
                        <th className="py-3.5 px-6 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#7C1826]/10 text-sm">
                      {filteredBadgeAwards.map((award) => (
                        <tr key={award.id} className="hover:bg-[#FDF4F4]/60">
                          <td className="py-3.5 px-6">
                            <div className="flex items-center gap-2.5">
                              <CustomBadgeEmblem
                                title={award.badgeTitle}
                                tier={award.badgeTier}
                                icon={award.badgeIcon}
                                imageUrl={award.badgeImageUrl}
                                showBorder={award.badgeShowBorder}
                                size="sm"
                              />
                              <div>
                                <p className="font-bold text-xs uppercase text-[#2B0B10]">
                                  {award.badgeTitle}
                                </p>
                                <p className="text-[10px] font-mono uppercase text-[#7C1826]">
                                  {award.badgeTier}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-xs text-[#2B0B10]">{award.userName || 'Member'}</p>
                            <p className="text-[11px] font-mono text-[#6E1420]/75">
                              {award.userRollNumber ? `${award.userRollNumber} · ` : ''}
                              {award.userEmail || award.userId}
                            </p>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#6E1420]/85 max-w-xs truncate">
                            {award.note || award.badgeDescription}
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono text-[#6E1420]/75 tabular-nums whitespace-nowrap">
                            {new Date(award.awardedAt).toLocaleDateString()}
                          </td>
                          <td className="py-3.5 px-6 text-right">
                            {confirmKey === `revoke-award-${award.id}` ? (
                              <span className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleRevokeCustomBadge(award.id)}
                                  className="px-2.5 py-1 rounded-lg bg-[#7C1826] text-white text-[11px] font-bold uppercase cursor-pointer"
                                >
                                  Revoke
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmKey(null)}
                                  className="px-2 py-1 rounded-lg border border-[#7C1826]/20 text-[#6E1420] text-[11px] font-bold uppercase cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmKey(`revoke-award-${award.id}`)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#7C1826]/20 text-[#7C1826] hover:bg-[#FDF4F4] text-[11px] font-bold uppercase cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Revoke</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#2B0B10]/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={saveEditUser}
            className="max-w-md w-full bg-[#FFFDFD] text-[#2B0B10] rounded-3xl p-6 space-y-4 shadow-2xl border border-[#7C1826]/25"
          >
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#7C1826]">
                Admin Member Editor
              </p>
              <h3 className="font-display text-xl font-bold uppercase text-[#6E1420] truncate">
                {editingUser.fullName}
              </h3>
              <p className="text-xs text-[#6E1420]/75 truncate">{editingUser.email}</p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                Full Name / Channel Name
              </label>
              <input
                type="text"
                required
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                  Roll No
                </label>
                <input
                  type="text"
                  maxLength={32}
                  placeholder="e.g. 01 or SCT-01"
                  value={editRollNumber}
                  onChange={(e) => setEditRollNumber(e.target.value.toUpperCase())}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 text-[#2B0B10] font-mono text-sm uppercase placeholder:text-[#6E1420]/40 focus:outline-none focus:border-[#7C1826]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                  Register Number
                </label>
                <input
                  type="text"
                  maxLength={32}
                  placeholder="e.g. REG202601"
                  value={editRegisterNumber}
                  onChange={(e) => setEditRegisterNumber(e.target.value.toUpperCase())}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 text-[#2B0B10] font-mono text-sm uppercase placeholder:text-[#6E1420]/40 focus:outline-none focus:border-[#7C1826]"
                />
              </div>
            </div>
            <p className="text-[11px] text-[#6E1420]/70 -mt-2">
              Unique per member (letters, numbers, -, _, .). Leave blank to clear.
            </p>

            <div className="rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15 p-3 text-xs flex items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <p className="font-bold uppercase text-[#7C1826]">Linked YouTube Channel</p>
                <p className="text-[#2B0B10] font-semibold truncate">
                  {editingUser.youtubeChannelTitle || 'Not connected'}
                  {editingUser.youtubeChannelHandle ? ` (${editingUser.youtubeChannelHandle})` : ''}
                </p>
              </div>
              {editingUser.youtubeChannelId && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const updated = await apiRequest<{ user: AppUser }>(`/api/admin/users/${editingUser.id}`, {
                        method: 'PATCH',
                        requireAuth: true,
                        body: { unlinkYouTube: true },
                      });
                      setEditingUser(updated.user);
                      await Promise.all([loadUsers(), loadOverview()]);
                      showNotice('success', 'Member YouTube channel unlinked. They can enter a new handle now.');
                    } catch (err) {
                      showNotice('error', err instanceof Error ? err.message : 'Failed to unlink YouTube channel.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#7C1826]/25 bg-white text-[#7C1826] hover:bg-[#7C1826] hover:text-white text-[11px] font-bold uppercase shrink-0 cursor-pointer disabled:opacity-50"
                >
                  Unlink
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">Role</label>
              <div className="w-full px-3.5 py-2.5 rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15 text-[#2B0B10] text-sm font-semibold flex items-center justify-between">
                <span>
                  {editingUser.email.toLowerCase().trim() === 'teamsodacrafttamil@gmail.com'
                    ? 'Administrator (Channel Owner)'
                    : 'Member'}
                </span>
                <span className="text-[11px] text-[#6E1420]/70 font-normal">
                  Admin locked to teamsodacrafttamil@gmail.com
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-xl border border-[#7C1826]/20 text-[#6E1420] hover:bg-[#FDF4F4] text-xs font-bold uppercase cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="btn-smooth px-4 py-2 rounded-xl bg-[#7C1826] text-white hover:bg-[#6E1420] text-xs font-bold uppercase cursor-pointer"
              >
                {busy ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
