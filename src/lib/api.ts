import { auth, formatUserFriendlyError } from './firebase';
import {
  adminApproveAllPending,
  adminAwardCustomBadge,
  adminClearAttendance,
  adminClearAuditLogs,
  adminClearClosedPolls,
  adminClearEndedLivestreams,
  adminClearNotices,
  adminCreateCustomBadge,
  adminCreateNotice,
  adminCreatePoll,
  adminDeleteAttendanceRecord,
  adminDeleteAuditLog,
  adminDeleteCustomBadge,
  adminDeleteLivestream,
  adminDeleteNotice,
  adminDeletePoll,
  adminDeleteUser,
  adminEndLivestream,
  adminGenerateStreamCode,
  adminGetAuditLogs,
  adminGetSettings,
  adminListCustomBadgesAndAwards,
  adminManualAttendance,
  adminRevokeCustomBadge,
  adminSaveSettings,
  adminStartYouTubeLivestream,
  adminSyncYouTubeLivestream,
  adminToggleStreamAttendance,
  adminUpdateCustomBadge,
  adminUpdateNotice,
  adminUpdatePoll,
  adminUpdateUser,
  compressLocalImageToDataUrl,
  getAdminAttendance,
  getAdminOverview,
  getAdminUsers,
  getCommunityHub,
  getDashboardData,
  getFilteredAttendanceHistory,
  getLeaderboard,
  getLiveStatus,
  getOrCreateCurrentUser,
  linkYouTubeChannelInFirestore,
  listLivestreams,
  markAttendanceWithCode,
  syncLinkedYouTubeProfileInFirestore,
  triggerCsvDownload,
  updateCurrentUserProfile,
  voteOnCommunityPoll,
} from './firebaseBackend';

export class ApiError extends Error {
  status: number;
  isBackendUnavailable: boolean;
  constructor(message: string, status = 400, isBackendUnavailable = false) {
    super(message);
    this.status = status;
    this.isBackendUnavailable = isBackendUnavailable;
  }
}

function parseUrl(rawUrl: string): { path: string; params: URLSearchParams } {
  const [pathPart, queryPart] = rawUrl.split('?');
  return {
    path: pathPart.replace(/\/+$/, '') || '/',
    params: new URLSearchParams(queryPart || ''),
  };
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: any;
    requireAuth?: boolean;
  } = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body || {};
  const { path, params } = parseUrl(url);

  try {
    if (options.requireAuth || path === '/api/community') {
      await auth.authStateReady();
    }

    // Public & Member endpoints (100% Firebase Firestore)
    if (path === '/api/live/status' && method === 'GET') {
      return (await getLiveStatus()) as unknown as T;
    }
    if (path === '/api/livestreams' && method === 'GET') {
      const livestreams = await listLivestreams();
      return { livestreams } as unknown as T;
    }
    if (path === '/api/leaderboard' && method === 'GET') {
      const rawPeriod = params.get('period');
      const period = rawPeriod === 'weekly' || rawPeriod === 'monthly' ? rawPeriod : 'all';
      return (await getLeaderboard(period)) as unknown as T;
    }
    if (path === '/api/community' && method === 'GET') {
      return (await getCommunityHub()) as unknown as T;
    }
    if (path === '/api/auth/me' && method === 'GET') {
      const user = await getOrCreateCurrentUser();
      return { user } as unknown as T;
    }
    if (path === '/api/auth/youtube-link' && method === 'POST') {
      return (await linkYouTubeChannelInFirestore(String(body.channel || ''))) as unknown as T;
    }
    if (path === '/api/auth/youtube-sync' && method === 'POST') {
      return (await syncLinkedYouTubeProfileInFirestore()) as unknown as T;
    }
    if (path === '/api/profile' && method === 'PATCH') {
      return (await updateCurrentUserProfile(body)) as unknown as T;
    }
    if (path === '/api/dashboard' && method === 'GET') {
      return (await getDashboardData()) as unknown as T;
    }
    if (path === '/api/attendance/mark' && method === 'POST') {
      return (await markAttendanceWithCode(String(body.code || ''))) as unknown as T;
    }
    if (path === '/api/attendance/history' && method === 'GET') {
      return (await getFilteredAttendanceHistory({
        search: params.get('search') || undefined,
        from: params.get('from') || undefined,
        to: params.get('to') || undefined,
        sort: params.get('sort') || undefined,
      })) as unknown as T;
    }

    const voteMatch = path.match(/^\/api\/community\/polls\/(\d+)\/vote$/);
    if (voteMatch && method === 'POST') {
      return (await voteOnCommunityPoll(Number(voteMatch[1]), Number(body.optionIndex))) as unknown as T;
    }

    // Admin endpoints (100% Firebase Firestore)
    if (path === '/api/admin/overview' && method === 'GET') {
      return (await getAdminOverview()) as unknown as T;
    }
    if (path === '/api/admin/users' && method === 'GET') {
      return (await getAdminUsers({
        search: params.get('search') || undefined,
        status: params.get('status') || undefined,
      })) as unknown as T;
    }
    if (path === '/api/admin/users/approve-all' && method === 'POST') {
      return (await adminApproveAllPending()) as unknown as T;
    }
    const adminUserMatch = path.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (adminUserMatch) {
      const userId = decodeURIComponent(adminUserMatch[1]);
      if (method === 'PATCH') {
        return (await adminUpdateUser(userId, body)) as unknown as T;
      }
      if (method === 'DELETE') {
        return (await adminDeleteUser(userId)) as unknown as T;
      }
    }

    if (path === '/api/admin/livestreams/activate' && method === 'POST') {
      return (await adminStartYouTubeLivestream({
        youtubeUrl: String(body.youtubeUrl || ''),
        title: String(body.title || ''),
        customCode: body.customCode ? String(body.customCode) : undefined,
      })) as unknown as T;
    }
    if (path === '/api/admin/livestreams/refresh' && method === 'POST') {
      return (await adminSyncYouTubeLivestream(Boolean(body.force))) as unknown as T;
    }
    if (path === '/api/admin/livestreams' && method === 'DELETE') {
      return (await adminClearEndedLivestreams()) as unknown as T;
    }
    const streamEndMatch = path.match(/^\/api\/admin\/livestreams\/([^/]+)\/end$/);
    if (streamEndMatch && method === 'POST') {
      return (await adminEndLivestream(decodeURIComponent(streamEndMatch[1]))) as unknown as T;
    }
    const streamCodeMatch = path.match(/^\/api\/admin\/livestreams\/([^/]+)\/code$/);
    if (streamCodeMatch && method === 'POST') {
      return (await adminGenerateStreamCode(
        decodeURIComponent(streamCodeMatch[1]),
        body.customCode ? String(body.customCode) : undefined
      )) as unknown as T;
    }
    const streamToggleMatch = path.match(/^\/api\/admin\/livestreams\/([^/]+)\/attendance-toggle$/);
    if (streamToggleMatch && method === 'POST') {
      return (await adminToggleStreamAttendance(
        decodeURIComponent(streamToggleMatch[1]),
        Boolean(body.open)
      )) as unknown as T;
    }
    const streamDelMatch = path.match(/^\/api\/admin\/livestreams\/([^/]+)$/);
    if (streamDelMatch && method === 'DELETE') {
      return (await adminDeleteLivestream(decodeURIComponent(streamDelMatch[1]))) as unknown as T;
    }

    if (path === '/api/admin/attendance' && method === 'GET') {
      return (await getAdminAttendance({
        search: params.get('search') || undefined,
        videoId: params.get('videoId') || undefined,
      })) as unknown as T;
    }
    if (path === '/api/admin/attendance' && method === 'DELETE') {
      return (await adminClearAttendance(params.get('videoId') || undefined)) as unknown as T;
    }
    if (path === '/api/admin/attendance/manual' && method === 'POST') {
      return (await adminManualAttendance(body)) as unknown as T;
    }
    const attDelMatch = path.match(/^\/api\/admin\/attendance\/([^/]+)$/);
    if (attDelMatch && method === 'DELETE') {
      return (await adminDeleteAttendanceRecord(decodeURIComponent(attDelMatch[1]))) as unknown as T;
    }

    if (path === '/api/admin/community/notices' && method === 'POST') {
      return (await adminCreateNotice(body)) as unknown as T;
    }
    if (path === '/api/admin/community/notices' && method === 'DELETE') {
      return (await adminClearNotices()) as unknown as T;
    }
    const noticeMatch = path.match(/^\/api\/admin\/community\/notices\/(\d+)$/);
    if (noticeMatch) {
      if (method === 'PATCH') return (await adminUpdateNotice(Number(noticeMatch[1]), body)) as unknown as T;
      if (method === 'DELETE') return (await adminDeleteNotice(Number(noticeMatch[1]))) as unknown as T;
    }

    if (path === '/api/admin/community/polls' && method === 'POST') {
      return (await adminCreatePoll(body)) as unknown as T;
    }
    if (path === '/api/admin/community/polls' && method === 'DELETE') {
      return (await adminClearClosedPolls()) as unknown as T;
    }
    const pollMatch = path.match(/^\/api\/admin\/community\/polls\/(\d+)$/);
    if (pollMatch) {
      if (method === 'PATCH') return (await adminUpdatePoll(Number(pollMatch[1]), body)) as unknown as T;
      if (method === 'DELETE') return (await adminDeletePoll(Number(pollMatch[1]))) as unknown as T;
    }

    if (path === '/api/admin/badges' && method === 'GET') {
      return (await adminListCustomBadgesAndAwards()) as unknown as T;
    }
    if (path === '/api/admin/badges' && method === 'POST') {
      return (await adminCreateCustomBadge(body)) as unknown as T;
    }
    if (path === '/api/admin/badges/award' && method === 'POST') {
      return (await adminAwardCustomBadge(body)) as unknown as T;
    }
    const revokeAwardMatch = path.match(/^\/api\/admin\/badges\/awards\/([^/]+)$/);
    if (revokeAwardMatch && method === 'DELETE') {
      return (await adminRevokeCustomBadge(decodeURIComponent(revokeAwardMatch[1]))) as unknown as T;
    }
    const badgeMatch = path.match(/^\/api\/admin\/badges\/([^/]+)$/);
    if (badgeMatch) {
      const badgeId = decodeURIComponent(badgeMatch[1]);
      if (method === 'PATCH') return (await adminUpdateCustomBadge(badgeId, body)) as unknown as T;
      if (method === 'DELETE') return (await adminDeleteCustomBadge(badgeId)) as unknown as T;
    }

    if (path === '/api/admin/audit-logs' && method === 'GET') {
      return (await adminGetAuditLogs()) as unknown as T;
    }
    if (path === '/api/admin/audit-logs' && method === 'DELETE') {
      return (await adminClearAuditLogs()) as unknown as T;
    }
    const logMatch = path.match(/^\/api\/admin\/audit-logs\/(\d+)$/);
    if (logMatch && method === 'DELETE') {
      return (await adminDeleteAuditLog(Number(logMatch[1]))) as unknown as T;
    }

    if (path === '/api/admin/settings' && method === 'GET') {
      return (await adminGetSettings()) as unknown as T;
    }
    if (path === '/api/admin/settings' && method === 'PUT') {
      return (await adminSaveSettings(body.settings || body)) as unknown as T;
    }

    throw new ApiError(`Unsupported operation: ${method} ${path}`, 404);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const msg = formatUserFriendlyError(err, 'Firebase request failed.');
    throw new ApiError(msg, 400);
  }
}

export async function downloadAuthenticatedCsv(url: string, filename: string): Promise<void> {
  const { path, params } = parseUrl(url);
  await auth.authStateReady();

  try {
    if (path === '/api/attendance/history') {
    const res = await getFilteredAttendanceHistory({
      search: params.get('search') || undefined,
      from: params.get('from') || undefined,
      to: params.get('to') || undefined,
      sort: params.get('sort') || undefined,
    });
    triggerCsvDownload(
      ['S.No', 'Livestream Title', 'Stream Date', 'Marked At', 'Points', 'Source'],
      res.records.map((r, i) => [
        i + 1,
        r.title,
        new Date(r.streamDate).toLocaleDateString(),
        new Date(r.markedAt).toLocaleString(),
        r.pointsAwarded,
        r.source,
      ]),
      filename
    );
    return;
  }

  if (path === '/api/admin/users/export') {
    const res = await getAdminUsers();
    triggerCsvDownload(
      ['Full Name', 'Email', 'Roll No', 'Register No', 'YouTube Channel', 'YouTube Handle', 'Status', 'Role', 'Points', 'Joined'],
      res.users.map((u) => [
        u.fullName,
        u.email,
        u.rollNumber || '',
        u.registerNumber || '',
        u.youtubeChannelTitle || '',
        u.youtubeChannelHandle || '',
        u.status,
        u.role,
        u.points,
        new Date(u.createdAt).toLocaleString(),
      ]),
      filename
    );
    return;
  }

  if (path === '/api/admin/attendance') {
    const res = await getAdminAttendance({
      search: params.get('search') || undefined,
      videoId: params.get('videoId') || undefined,
    });
    triggerCsvDownload(
      ['Member Name', 'Email', 'Roll No', 'Register No', 'YouTube Handle', 'Livestream Title', 'Points', 'Source', 'Marked At'],
      res.records.map((r) => [
        r.fullName,
        r.email,
        r.rollNumber || '',
        r.registerNumber || '',
        r.youtubeChannelHandle || '',
        r.streamTitle,
        r.pointsAwarded,
        r.source,
        new Date(r.markedAt).toLocaleString(),
      ]),
      filename
    );
    return;
  }

    throw new Error('Unknown CSV export endpoint.');
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(formatUserFriendlyError(err, 'Unable to export CSV right now.'), 400);
  }
}

export async function uploadLocalImage(file: File): Promise<string> {
  return compressLocalImageToDataUrl(file, 960, 140_000);
}
