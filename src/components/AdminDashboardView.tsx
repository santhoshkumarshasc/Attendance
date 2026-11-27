import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Megaphone,
  Pin,
  PinOff,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Send,
  Shield,
  Square,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest, downloadAuthenticatedCsv, uploadLocalImage } from '../lib/api';
import type {
  AdminAttendanceRow,
  AdminOverviewResponse,
  AppUser,
  AuditLogEntry,
  CommunityHubResponse,
  CommunityNotice,
  CommunityPoll,
  CustomPage,
  LiveStream,
} from '../types/app';

type AdminTab = 'overview' | 'livestreams' | 'users' | 'attendance' | 'community' | 'pages' | 'settings';

export function AdminDashboardView({
  onRefreshGlobalLive,
  onRefreshCustomPages,
  onOpenCustomPage,
}: {
  onRefreshGlobalLive: () => Promise<void>;
  onRefreshCustomPages?: () => Promise<void>;
  onOpenCustomPage?: (slug: string) => void;
}) {
  const { user } = useAuth();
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

  // Active stream code generation form state
  const [customCode, setCustomCode] = useState('');
  const [generatedCodeReveal, setGeneratedCodeReveal] = useState<{
    code: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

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

  // Custom Pages state
  const [customPages, setCustomPages] = useState<CustomPage[]>([]);
  const [editingPageId, setEditingPageId] = useState<number | null>(null);
  const [pageTitle, setPageTitle] = useState('');
  const [pageSlug, setPageSlug] = useState('');
  const [pageNavLabel, setPageNavLabel] = useState('');
  const [pageSubtitle, setPageSubtitle] = useState('');
  const [pageCategory, setPageCategory] = useState('Info');
  const [pageCoverUrl, setPageCoverUrl] = useState('');
  const [pageContent, setPageContent] = useState('');
  const [pageGallery, setPageGallery] = useState<string[]>([]);
  const [pageCtaLabel, setPageCtaLabel] = useState('');
  const [pageCtaUrl, setPageCtaUrl] = useState('');
  const [pagePublished, setPagePublished] = useState(true);
  const [pageShowInNav, setPageShowInNav] = useState(true);
  const [pageSortOrder, setPageSortOrder] = useState('0');
  const [uploadingPageImage, setUploadingPageImage] = useState<'cover' | 'gallery' | null>(null);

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

  const loadCustomPages = useCallback(async () => {
    const res = await apiRequest<{ pages: CustomPage[] }>('/api/admin/pages', { requireAuth: true });
    setCustomPages(res.pages);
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
    if (!user || user.role !== 'admin') return;
    void loadOverview().catch(() => {});
    void loadLivestreams().catch(() => {});
    void loadUsers().catch(() => {});
  }, [user, loadOverview, loadLivestreams, loadUsers]);

  useEffect(() => {
    if (!user || user.role !== 'admin') return;
    if (tab === 'users') void loadUsers().catch(() => {});
    if (tab === 'attendance') {
      void loadAttendance().catch(() => {});
      void loadUsers().catch(() => {});
      void loadLivestreams().catch(() => {});
    }
    if (tab === 'community') void loadCommunityHub().catch(() => {});
    if (tab === 'pages') void loadCustomPages().catch(() => {});
    if (tab === 'settings') void loadAuditAndSettings().catch(() => {});
  }, [tab, user, loadUsers, loadAttendance, loadLivestreams, loadCommunityHub, loadCustomPages, loadAuditAndSettings]);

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
    try {
      const poll = await apiRequest<{ liveStream: LiveStream | null; error: string | null }>(
        '/api/admin/livestreams/refresh',
        { method: 'POST', requireAuth: true }
      );
      await Promise.all([loadOverview(), loadLivestreams(), onRefreshGlobalLive()]);
      if (poll.error) {
        showNotice('error', poll.error);
      } else if (poll.liveStream) {
        showNotice('success', `Detected active livestream: ${poll.liveStream.title}`);
      } else {
        showNotice('success', 'YouTube checked: No active livestream right now.');
      }
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'YouTube poll failed.');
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
        discordResult?: { sent: boolean; reason?: string };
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
        `Today's attendance code activated (valid until livestream ends).${
          res.discordResult?.sent ? ' Code DM sent on Discord!' : ''
        }`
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

  const handleSendDiscordSummary = async (videoId: string) => {
    setBusy(true);
    try {
      const res = await apiRequest<{ sent: boolean; reason?: string }>(
        `/api/admin/livestreams/${videoId}/discord-summary`,
        { method: 'POST', requireAuth: true }
      );
      if (res.sent) {
        showNotice('success', 'Attendance summary sent to your Discord DM.');
      } else {
        showNotice('error', res.reason || 'Discord DM could not be sent.');
      }
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Discord summary DM failed.');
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

  const handleDeleteAttendance = async (recordId: number) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/attendance/${recordId}`, {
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
      showNotice('success', 'Admin settings saved & YouTube channel profile synced.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestDiscord = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ sent: boolean; reason?: string }>('/api/admin/discord/test', {
        method: 'POST',
        requireAuth: true,
      });
      if (res.sent) {
        showNotice('success', 'Test Discord DM delivered!');
      } else {
        showNotice('error', res.reason || 'Discord DM test failed.');
      }
      await loadAuditAndSettings();
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Discord DM test failed.');
    } finally {
      setBusy(false);
    }
  };

  const resetCustomPageForm = () => {
    setEditingPageId(null);
    setPageTitle('');
    setPageSlug('');
    setPageNavLabel('');
    setPageSubtitle('');
    setPageCategory('Info');
    setPageCoverUrl('');
    setPageContent('');
    setPageGallery([]);
    setPageCtaLabel('');
    setPageCtaUrl('');
    setPagePublished(true);
    setPageShowInNav(true);
    setPageSortOrder('0');
  };

  const startEditCustomPage = (page: CustomPage) => {
    setEditingPageId(page.id);
    setPageTitle(page.title);
    setPageSlug(page.slug);
    setPageNavLabel(page.navLabel);
    setPageSubtitle(page.subtitle || '');
    setPageCategory(page.category || 'Info');
    setPageCoverUrl(page.coverImageUrl || '');
    setPageContent(page.content);
    setPageGallery(page.galleryImages || []);
    setPageCtaLabel(page.ctaLabel || '');
    setPageCtaUrl(page.ctaUrl || '');
    setPagePublished(page.isPublished);
    setPageShowInNav(page.showInNav);
    setPageSortOrder(String(page.sortOrder ?? 0));
  };

  const handleUploadPageCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPageImage('cover');
    try {
      const url = await uploadLocalImage(file);
      setPageCoverUrl(url);
      showNotice('success', 'Cover image uploaded from your device.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to upload cover image.');
    } finally {
      setUploadingPageImage(null);
    }
  };

  const handleUploadPageGallery = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 12 - pageGallery.length);
    if (remainingSlots === 0) {
      showNotice('error', 'Gallery supports up to 12 images per custom page.');
      return;
    }
    setUploadingPageImage('gallery');
    try {
      const uploadedUrls: string[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        const url = await uploadLocalImage(file);
        uploadedUrls.push(url);
      }
      setPageGallery((prev) => [...prev, ...uploadedUrls].slice(0, 12));
      showNotice('success', `Uploaded ${uploadedUrls.length} gallery image(s).`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to upload gallery image.');
    } finally {
      setUploadingPageImage(null);
    }
  };

  const handleSaveCustomPage = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = {
        title: pageTitle.trim(),
        slug: pageSlug.trim() || undefined,
        navLabel: pageNavLabel.trim() || pageTitle.trim(),
        subtitle: pageSubtitle.trim() || null,
        category: pageCategory.trim() || 'Info',
        coverImageUrl: pageCoverUrl.trim() || null,
        content: pageContent.trim(),
        galleryImages: pageGallery,
        ctaLabel: pageCtaLabel.trim() || null,
        ctaUrl: pageCtaUrl.trim() || null,
        isPublished: pagePublished,
        showInNav: pageShowInNav,
        sortOrder: Number(pageSortOrder) || 0,
      };
      if (editingPageId) {
        await apiRequest(`/api/admin/pages/${editingPageId}`, {
          method: 'PATCH',
          requireAuth: true,
          body: payload,
        });
        showNotice('success', 'Custom page updated.');
      } else {
        await apiRequest('/api/admin/pages', {
          method: 'POST',
          requireAuth: true,
          body: payload,
        });
        showNotice('success', 'Custom page created and published.');
      }
      resetCustomPageForm();
      await Promise.all([loadCustomPages(), onRefreshCustomPages ? onRefreshCustomPages() : Promise.resolve()]);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to save custom page.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePagePublished = async (page: CustomPage) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/pages/${page.id}`, {
        method: 'PATCH',
        requireAuth: true,
        body: { isPublished: !page.isPublished },
      });
      await Promise.all([loadCustomPages(), onRefreshCustomPages ? onRefreshCustomPages() : Promise.resolve()]);
      showNotice('success', page.isPublished ? 'Page moved to draft.' : 'Page published.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to update page status.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePageNav = async (page: CustomPage) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/pages/${page.id}`, {
        method: 'PATCH',
        requireAuth: true,
        body: { showInNav: !page.showInNav },
      });
      await Promise.all([loadCustomPages(), onRefreshCustomPages ? onRefreshCustomPages() : Promise.resolve()]);
      showNotice('success', page.showInNav ? 'Hidden from navigation menu.' : 'Shown in navigation menu.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to update page navigation visibility.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCustomPage = async (pageId: number) => {
    setBusy(true);
    try {
      await apiRequest(`/api/admin/pages/${pageId}`, {
        method: 'DELETE',
        requireAuth: true,
      });
      setConfirmKey(null);
      if (editingPageId === pageId) {
        resetCustomPageForm();
      }
      await Promise.all([loadCustomPages(), onRefreshCustomPages ? onRefreshCustomPages() : Promise.resolve()]);
      showNotice('success', 'Custom page deleted.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Failed to delete custom page.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'livestreams', label: 'Livestreams & Codes' },
    { id: 'users', label: 'Users' },
    { id: 'attendance', label: 'Attendance' },
    { id: 'community', label: 'Community & Polls' },
    { id: 'pages', label: 'Custom Pages' },
    { id: 'settings', label: 'Audit & Settings' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8 text-[#2B0B10]">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#7C1826]">
            Protected Administration Console
          </p>
          <h1 className="font-display text-4xl font-extrabold uppercase tracking-tight text-[#2B0B10] mt-1">
            Admin Dashboard
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl crimson-card">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id
                  ? 'bg-[#7C1826] text-white'
                  : 'text-[#6E1420] hover:bg-[#FDF4F4]'
              }`}
            >
              {t.label}
            </button>
          ))}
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
                    YouTube API Configured:{' '}
                    <strong className="text-[#2B0B10]">
                      {overview?.integrations.youtubeConfigured ? 'Yes' : 'No (Optional)'}
                    </strong>{' '}
                    · Discord Bot:{' '}
                    <strong className="text-[#2B0B10]">
                      {overview?.integrations.discordConfigured ? 'Connected' : 'Not Set'}
                    </strong>
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRefreshYouTube()}
                  className="btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  <span>Poll YouTube Live</span>
                </button>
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
                      <div className="p-3 rounded-xl bg-white/10 border border-white/20 text-xs font-mono text-[#FFF5F5]">
                        Active Code Hint: <strong className="text-white">{overview.activeCodeMeta.codeHint}</strong> (Valid until livestream ends)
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
                        onClick={() => void handleSendDiscordSummary(overview.activeStream!.videoId)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FFF5F5] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5 text-[#7C1826]" />
                        <span>DM Summary</span>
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
                        Generate Code for Today&apos;s Attendance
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
                      Generate Code &amp; DM Admin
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
                <div className="p-6 sm:p-7 rounded-3xl crimson-panel border border-white/25 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#FFB3BD]">
                      <Radio className="w-4 h-4" />
                      <span>YouTube Auto-Sync Monitor</span>
                    </span>
                    <h3 className="font-display text-2xl sm:text-3xl font-bold uppercase text-white">
                      No Active YouTube Livestream
                    </h3>
                    <p className="text-xs sm:text-sm text-[#FFF5F5]/80 max-w-2xl leading-relaxed">
                      Attendance opens automatically and generates a live code only when your YouTube channel goes live. Temporary manual stream creation is disabled.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleRefreshYouTube()}
                    className="btn-smooth inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FFF5F5] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                    <span>{busy ? 'Checking YouTube...' : 'Sync YouTube Live Now'}</span>
                  </button>
                </div>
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
                              <button
                                type="button"
                                onClick={() => void handleSendDiscordSummary(s.videoId)}
                                className="text-xs font-bold uppercase text-[#7C1826] hover:underline cursor-pointer"
                              >
                                DM Summary
                              </button>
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
                    src={settings.youtube_channel_logo || '/assets/aistudio/image_59f0ecd8.png'}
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
                  Admin Discord User ID (for Live Code DM)
                </label>
                <input
                  type="text"
                  placeholder="Numeric Discord User ID (e.g. 123456789012345678)"
                  value={settings.discord_admin_user_id || ''}
                  onChange={(e) =>
                    setSettings((s) => ({ ...s, discord_admin_user_id: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] placeholder:text-[#6E1420]/45 font-mono text-xs focus:outline-none focus:border-[#7C1826]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                  Points Per Attendance
                </label>
                <input
                  type="number"
                  min={1}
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
                    checked={settings.auto_approve_registrations === 'true'}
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

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.discord_dm_code_on_live !== 'false'}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        discord_dm_code_on_live: e.target.checked ? 'true' : 'false',
                      }))
                    }
                    className="accent-[#7C1826]"
                  />
                  <span>Auto-DM attendance code to admin when livestream starts</span>
                </label>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-smooth px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
                >
                  Save &amp; Sync Channel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleTestDiscord()}
                  className="btn-smooth px-4 py-2.5 rounded-xl border border-[#7C1826]/25 bg-[#FDF4F4] text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FDE4E6] cursor-pointer"
                >
                  Send Test Discord DM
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

        {tab === 'pages' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Create / Edit Custom Page Form */}
            <form
              onSubmit={handleSaveCustomPage}
              className="lg:col-span-6 crimson-card rounded-[24px] p-6 space-y-4 text-[#2B0B10]"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#7C1826]" />
                  <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                    {editingPageId ? 'Edit Custom Page' : 'Create Custom Page'}
                  </h2>
                </div>
                {editingPageId && (
                  <button
                    type="button"
                    onClick={resetCustomPageForm}
                    className="px-3 py-1 rounded-xl border border-[#7C1826]/25 text-xs font-bold uppercase text-[#6E1420] hover:bg-[#FDF4F4] cursor-pointer"
                  >
                    New Page
                  </button>
                )}
              </div>

              <p className="text-xs text-[#6E1420]/80 leading-relaxed">
                Build custom info pages, rules, event guides, or sponsor pages for members. Upload cover banners and gallery photos directly from your device.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                    Page Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="e.g. SMP Rules & Server IP"
                    value={pageTitle}
                    onChange={(e) => setPageTitle(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                    Nav Label
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="Short menu label"
                    value={pageNavLabel}
                    onChange={(e) => setPageNavLabel(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                    URL Slug (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    placeholder="smp-rules"
                    value={pageSlug}
                    onChange={(e) => setPageSlug(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] font-mono text-xs focus:outline-none focus:border-[#7C1826]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="Info / Guide / Event"
                    value={pageCategory}
                    onChange={(e) => setPageCategory(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-xs focus:outline-none focus:border-[#7C1826]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                    Sort Order
                  </label>
                  <input
                    type="number"
                    value={pageSortOrder}
                    onChange={(e) => setPageSortOrder(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-xs tabular-nums focus:outline-none focus:border-[#7C1826]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                  Subtitle (Optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  placeholder="Short description shown in the page hero banner"
                  value={pageSubtitle}
                  onChange={(e) => setPageSubtitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
                />
              </div>

              {/* Cover Image Upload */}
              <div className="rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase text-[#6E1420]">
                    Cover Banner Image
                  </span>
                  <label className="btn-smooth inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingPageImage === 'cover' ? 'Uploading...' : 'Upload Local Image'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={uploadingPageImage !== null}
                      onChange={(e) => void handleUploadPageCover(e)}
                      className="sr-only"
                    />
                  </label>
                </div>

                <input
                  type="text"
                  placeholder="Or paste image URL (https://... or /uploads/...)"
                  value={pageCoverUrl}
                  onChange={(e) => setPageCoverUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-xs focus:outline-none focus:border-[#7C1826]"
                />

                {pageCoverUrl && (
                  <div className="relative rounded-xl overflow-hidden border border-[#7C1826]/20 bg-[#2B080D] max-h-40">
                    <img
                      src={pageCoverUrl}
                      alt="Cover preview"
                      referrerPolicy="no-referrer"
                      className="w-full max-h-40 object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPageCoverUrl('')}
                      aria-label="Remove cover image"
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/70 text-white hover:bg-black cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                  Page Content (Use ## Heading and - bullet items)
                </label>
                <textarea
                  required
                  rows={6}
                  placeholder={`## Welcome to SodaCraftTamil SMP\n\n- Join live streams on YouTube to earn attendance points.\n- Keep chat friendly and respectful.`}
                  value={pageContent}
                  onChange={(e) => setPageContent(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
                />
              </div>

              {/* Gallery Images Upload */}
              <div className="rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-[#6E1420]">
                    <ImageIcon className="w-3.5 h-3.5 text-[#7C1826]" />
                    <span>Gallery Images ({pageGallery.length}/12)</span>
                  </span>
                  <label className="btn-smooth inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#7C1826]/25 bg-white text-[#7C1826] text-xs font-bold uppercase tracking-wider hover:bg-[#FDE4E6] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingPageImage === 'gallery' ? 'Uploading...' : 'Add Local Photos'}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={uploadingPageImage !== null || pageGallery.length >= 12}
                      onChange={(e) => void handleUploadPageGallery(e)}
                      className="sr-only"
                    />
                  </label>
                </div>

                {pageGallery.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {pageGallery.map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className="relative aspect-square rounded-xl overflow-hidden border border-[#7C1826]/20 bg-white"
                      >
                        <img
                          src={imgUrl}
                          alt={`Gallery item ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPageGallery((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove gallery photo"
                          className="absolute top-1 right-1 p-1 rounded-md bg-black/70 text-white hover:bg-black cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                    Action Button Text (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={50}
                    placeholder="e.g. Join Discord Server"
                    value={pageCtaLabel}
                    onChange={(e) => setPageCtaLabel(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-xs focus:outline-none focus:border-[#7C1826]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">
                    Action Button URL
                  </label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={pageCtaUrl}
                    onChange={(e) => setPageCtaUrl(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#7C1826]/20 bg-white text-[#2B0B10] text-xs focus:outline-none focus:border-[#7C1826]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-xs text-[#2B0B10]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pagePublished}
                    onChange={(e) => setPagePublished(e.target.checked)}
                    className="accent-[#7C1826]"
                  />
                  <span>Publish immediately</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pageShowInNav}
                    onChange={(e) => setPageShowInNav(e.target.checked)}
                    className="accent-[#7C1826]"
                  />
                  <span>Show in Navbar Pages menu</span>
                </label>
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={busy || uploadingPageImage !== null}
                  className="btn-smooth px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-60 cursor-pointer"
                >
                  {busy ? 'Saving...' : editingPageId ? 'Update Custom Page' : 'Publish Custom Page'}
                </button>
                {editingPageId && (
                  <button
                    type="button"
                    onClick={resetCustomPageForm}
                    className="px-4 py-2.5 rounded-xl border border-[#7C1826]/25 text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FDF4F4] cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>

            {/* Existing Custom Pages List */}
            <div className="lg:col-span-6 crimson-card rounded-[24px] overflow-hidden text-[#2B0B10]">
              <div className="px-6 py-5 border-b border-[#7C1826]/12 flex items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
                  Admin Custom Pages ({customPages.length})
                </h2>
                <button
                  type="button"
                  onClick={() => void loadCustomPages()}
                  className="p-2 rounded-xl border border-[#7C1826]/20 text-[#6E1420] hover:bg-[#FDF4F4] cursor-pointer"
                  title="Refresh custom pages"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>

              <div className="divide-y divide-[#7C1826]/10 max-h-[760px] overflow-y-auto">
                {customPages.length === 0 ? (
                  <div className="p-8 text-center space-y-2 text-sm text-[#6E1420]/75">
                    <FileText className="w-8 h-8 text-[#7C1826]/50 mx-auto" />
                    <p className="font-semibold text-[#2B0B10]">No custom pages created yet.</p>
                    <p className="text-xs">
                      Create your first custom page on the left — published pages appear automatically in the Navbar &amp; Footer.
                    </p>
                  </div>
                ) : (
                  customPages.map((pg) => (
                    <div key={pg.id} className="p-5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          {pg.coverImageUrl ? (
                            <img
                              src={pg.coverImageUrl}
                              alt={pg.title}
                              referrerPolicy="no-referrer"
                              className="w-16 h-12 rounded-xl object-cover border border-[#7C1826]/20 shrink-0"
                            />
                          ) : (
                            <div className="w-16 h-12 rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15 flex items-center justify-center shrink-0">
                              <FileText className="w-5 h-5 text-[#7C1826]/60" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-display text-lg font-bold uppercase text-[#2B0B10] truncate">
                                {pg.title}
                              </p>
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                                  pg.isPublished
                                    ? 'bg-[#ECFDF5] text-[#047857]'
                                    : 'bg-[#FDF4F4] text-[#7C1826]'
                                }`}
                              >
                                {pg.isPublished ? 'Published' : 'Draft'}
                              </span>
                              {pg.showInNav && (
                                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-[#7C1826]/10 text-[#6E1420]">
                                  In Nav
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#6E1420]/75 font-mono truncate">
                              /{pg.slug} · {pg.category} · {pg.galleryImages.length} photo(s)
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {onOpenCustomPage && pg.isPublished && (
                          <button
                            type="button"
                            onClick={() => onOpenCustomPage(pg.slug)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FDF4F4] border border-[#7C1826]/20 text-[#7C1826] hover:bg-[#FDE4E6] text-[11px] font-bold uppercase cursor-pointer"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>View</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEditCustomPage(pg)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#7C1826]/20 text-[#6E1420] hover:bg-[#FDF4F4] text-[11px] font-bold uppercase cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTogglePagePublished(pg)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#7C1826]/20 text-[#6E1420] hover:bg-[#FDF4F4] text-[11px] font-bold uppercase cursor-pointer"
                        >
                          {pg.isPublished ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          <span>{pg.isPublished ? 'Unpublish' : 'Publish'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleTogglePageNav(pg)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#7C1826]/20 text-[#6E1420] hover:bg-[#FDF4F4] text-[11px] font-bold uppercase cursor-pointer"
                        >
                          <span>{pg.showInNav ? 'Hide Nav' : 'Show Nav'}</span>
                        </button>

                        {confirmKey === `delete-page-${pg.id}` ? (
                          <span className="inline-flex items-center gap-1.5 ml-auto">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteCustomPage(pg.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#7C1826] text-white text-[11px] font-bold uppercase cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmKey(null)}
                              className="px-2 py-1.5 rounded-lg border border-[#7C1826]/20 text-[#6E1420] text-[11px] font-bold uppercase cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmKey(`delete-page-${pg.id}`)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#7C1826]/20 text-[#7C1826] hover:bg-[#FDF4F4] text-[11px] font-bold uppercase ml-auto cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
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

            <div className="rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15 p-3 text-xs space-y-1">
              <p className="font-bold uppercase text-[#7C1826]">Linked YouTube Channel</p>
              <p className="text-[#2B0B10] font-semibold">
                {editingUser.youtubeChannelTitle || 'Not connected'}
                {editingUser.youtubeChannelHandle ? ` (${editingUser.youtubeChannelHandle})` : ''}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-[#6E1420] mb-1">Role</label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as 'member' | 'admin')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 text-[#2B0B10] text-sm focus:outline-none focus:border-[#7C1826]"
              >
                <option value="member">Member</option>
                <option value="admin">Administrator</option>
              </select>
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
