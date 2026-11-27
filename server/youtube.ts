import { issueLiveAttendanceCode } from './codes.ts';
import { db, getSetting, setSetting } from './db.ts';
import { sendLiveCodeDm } from './discord.ts';

export interface LiveStreamRecord {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  channelId: string;
  channelName: string;
  channelLogo: string;
  youtubeUrl: string;
  startedAt: string;
  endedAt: string | null;
  status: 'live' | 'ended';
  attendanceOpen: boolean;
  concurrentViewers: number;
}

export interface UpcomingStreamRecord {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  youtubeUrl: string;
  scheduledStartTime: string | null;
}

export interface ChannelInfo {
  channelId: string;
  channelHandle: string;
  channelName: string;
  channelLogo: string;
  channelUrl: string;
}

export interface YouTubePollResult {
  configured: boolean;
  error: string | null;
  lastCheckedAt: string;
  channelInfo: ChannelInfo;
  liveStream: LiveStreamRecord | null;
  upcomingStreams: UpcomingStreamRecord[];
}

let cachedPoll: YouTubePollResult | null = null;
let cachedAtMs = 0;
const CACHE_TTL_MS = 45_000;

function mapStreamRow(row: any): LiveStreamRecord {
  return {
    videoId: row.video_id,
    title: row.title,
    thumbnailUrl: row.thumbnail_url,
    channelId: row.channel_id,
    channelName: row.channel_name,
    channelLogo: row.channel_logo,
    youtubeUrl: row.youtube_url,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    status: row.status === 'live' ? 'live' : 'ended',
    attendanceOpen: Boolean(row.attendance_open),
    concurrentViewers: Number(row.concurrent_viewers || 0),
  };
}

export function getLocalChannelInfo(): ChannelInfo {
  const handle = getSetting('youtube_channel_handle', '@SodaCraftTamil');
  const channelId = getSetting('youtube_channel_id', process.env.YOUTUBE_CHANNEL_ID || '');
  const channelName = getSetting('youtube_channel_name', 'SodaCraftTamil');
  const channelLogo = getSetting('youtube_channel_logo', '');
  return {
    channelId,
    channelHandle: handle,
    channelName,
    channelLogo,
    channelUrl: channelId
      ? `https://www.youtube.com/channel/${channelId}`
      : `https://www.youtube.com/${handle.startsWith('@') ? handle : `@${handle}`}`,
  };
}

export function getActiveStreamFromDb(): LiveStreamRecord | null {
  const row = db
    .prepare("SELECT * FROM livestreams WHERE status = 'live' ORDER BY started_at DESC LIMIT 1")
    .get();
  return row ? mapStreamRow(row) : null;
}

export function isYouTubeConfigured(): boolean {
  return Boolean((process.env.YOUTUBE_API_KEY || '').trim());
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

async function resolvePublicChannelFallback(): Promise<ChannelInfo> {
  const local = getLocalChannelInfo();
  const cleanHandle = local.channelHandle.trim().replace(/^@/, '');
  const validHandle = /^[A-Za-z0-9_.-]{2,64}$/.test(cleanHandle);
  const validChannelId = /^UC[A-Za-z0-9_-]{18,32}$/.test(local.channelId.trim());

  if (!validHandle && !validChannelId) {
    return local;
  }

  const targetUrl = validChannelId
    ? `https://www.youtube.com/channel/${encodeURIComponent(local.channelId.trim())}`
    : `https://www.youtube.com/@${encodeURIComponent(cleanHandle)}`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(targetUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SodaCraftTamilPortal/1.0)',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return local;

    const html = await res.text();
    const titleMatch =
      html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i) ||
      html.match(/<meta\s+content=["']([^"']+)["']\s+property=["']og:title["']/i);
    const imageMatch =
      html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i) ||
      html.match(/<meta\s+content=["']([^"']+)["']\s+property=["']og:image["']/i);

    const resolvedName = titleMatch?.[1]
      ? decodeHtmlEntities(titleMatch[1]).replace(/\s*-\s*YouTube$/i, '').trim()
      : local.channelName;
    const rawLogo = imageMatch?.[1] ? decodeHtmlEntities(imageMatch[1]).trim() : '';
    const resolvedLogo =
      rawLogo && /^https:\/\/yt3\.(googleusercontent\.com|ggpht\.com)\//.test(rawLogo)
        ? rawLogo
        : local.channelLogo;

    if (resolvedName) setSetting('youtube_channel_name', resolvedName);
    if (resolvedLogo) setSetting('youtube_channel_logo', resolvedLogo);

    return {
      ...local,
      channelName: resolvedName || local.channelName,
      channelLogo: resolvedLogo || local.channelLogo,
    };
  } catch {
    return local;
  }
}

async function resolveChannelDetails(apiKey: string): Promise<ChannelInfo> {
  const local = getLocalChannelInfo();
  let url = '';
  if (local.channelId) {
    url = `https://www.googleapis.com/youtube/v3/channels?part=snippet&id=${encodeURIComponent(local.channelId)}&key=${encodeURIComponent(apiKey)}`;
  } else {
    const cleanHandle = local.channelHandle.replace(/^@/, '');
    url = `https://www.googleapis.com/youtube/v3/channels?part=snippet&forHandle=${encodeURIComponent(cleanHandle)}&key=${encodeURIComponent(apiKey)}`;
  }

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`YouTube channels.list failed (${res.status})`);
  }
  const data = (await res.json()) as any;
  const item = data?.items?.[0];
  if (!item) {
    return local;
  }

  const resolvedId = String(item.id || local.channelId);
  const resolvedName = String(item.snippet?.title || local.channelName);
  const resolvedHandleRaw = String(item.snippet?.customUrl || local.channelHandle || '@SodaCraftTamil');
  const resolvedHandle = resolvedHandleRaw.startsWith('@')
    ? resolvedHandleRaw
    : `@${resolvedHandleRaw}`;
  const resolvedLogo = String(
    item.snippet?.thumbnails?.high?.url ||
    item.snippet?.thumbnails?.medium?.url ||
    item.snippet?.thumbnails?.default?.url ||
    local.channelLogo
  );

  if (resolvedId) setSetting('youtube_channel_id', resolvedId);
  if (resolvedHandle) setSetting('youtube_channel_handle', resolvedHandle);
  if (resolvedName) setSetting('youtube_channel_name', resolvedName);
  if (resolvedLogo) setSetting('youtube_channel_logo', resolvedLogo);

  return {
    channelId: resolvedId,
    channelHandle: resolvedHandle,
    channelName: resolvedName,
    channelLogo: resolvedLogo,
    channelUrl: `https://www.youtube.com/channel/${resolvedId}`,
  };
}

async function fetchUpcomingStreams(
  apiKey: string,
  channelId: string
): Promise<UpcomingStreamRecord[]> {
  try {
    const upcomingSearchUrl =
      `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${encodeURIComponent(channelId)}` +
      `&eventType=upcoming&type=video&order=date&maxResults=3&key=${encodeURIComponent(apiKey)}`;
    const searchRes = await fetch(upcomingSearchUrl);
    if (!searchRes.ok) {
      return [];
    }
    const searchData = (await searchRes.json()) as any;
    const candidateIds: string[] = (searchData?.items || [])
      .map((item: any) => item?.id?.videoId)
      .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0);

    if (candidateIds.length === 0) {
      return [];
    }

    const videosUrl =
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,liveStreamingDetails` +
      `&id=${encodeURIComponent(candidateIds.join(','))}&key=${encodeURIComponent(apiKey)}`;
    const videosRes = await fetch(videosUrl);
    if (!videosRes.ok) {
      return [];
    }
    const videosData = (await videosRes.json()) as any;
    const items: any[] = Array.isArray(videosData?.items) ? videosData.items : [];

    const upcoming: UpcomingStreamRecord[] = items
      .filter((v) => v?.snippet?.liveBroadcastContent === 'upcoming')
      .map((v) => ({
        videoId: String(v.id),
        title: String(v.snippet?.title || 'Upcoming SodaCraftTamil Livestream'),
        thumbnailUrl: String(
          v.snippet?.thumbnails?.maxres?.url ||
          v.snippet?.thumbnails?.high?.url ||
          v.snippet?.thumbnails?.medium?.url ||
          v.snippet?.thumbnails?.default?.url ||
          ''
        ),
        youtubeUrl: `https://www.youtube.com/watch?v=${v.id}`,
        scheduledStartTime: v.liveStreamingDetails?.scheduledStartTime
          ? String(v.liveStreamingDetails.scheduledStartTime)
          : null,
      }));

    upcoming.sort((a, b) => {
      const tA = a.scheduledStartTime ? new Date(a.scheduledStartTime).getTime() : Number.MAX_SAFE_INTEGER;
      const tB = b.scheduledStartTime ? new Date(b.scheduledStartTime).getTime() : Number.MAX_SAFE_INTEGER;
      return tA - tB;
    });

    return upcoming;
  } catch {
    return [];
  }
}

function closeEndedYouTubeStreams(checkedAt: string): void {
  const activeYtRows = db
    .prepare("SELECT video_id FROM livestreams WHERE status = 'live' AND video_id NOT LIKE 'LOCAL-%'")
    .all() as { video_id: string }[];
  if (activeYtRows.length === 0) return;

  db.transaction(() => {
    db.prepare(
      "UPDATE livestreams SET status = 'ended', ended_at = ?, attendance_open = 0 WHERE status = 'live' AND video_id NOT LIKE 'LOCAL-%'"
    ).run(checkedAt);
    for (const r of activeYtRows) {
      db.prepare('UPDATE attendance_codes SET is_active = 0 WHERE video_id = ?').run(r.video_id);
    }
  })();
}

export async function pollYouTubeLiveStatus(forceRefresh = false): Promise<YouTubePollResult> {
  const nowMs = Date.now();
  if (!forceRefresh && cachedPoll && nowMs - cachedAtMs < CACHE_TTL_MS) {
    const dbLive = getActiveStreamFromDb();
    return {
      ...cachedPoll,
      liveStream: dbLive,
    };
  }

  const apiKey = (process.env.YOUTUBE_API_KEY || '').trim();
  const checkedAt = new Date().toISOString();

  if (!apiKey) {
    const channelInfo = await resolvePublicChannelFallback();
    const result: YouTubePollResult = {
      configured: false,
      error: null,
      lastCheckedAt: checkedAt,
      channelInfo,
      liveStream: getActiveStreamFromDb(),
      upcomingStreams: [],
    };
    cachedPoll = result;
    cachedAtMs = nowMs;
    return result;
  }

  try {
    const channelInfo = await resolveChannelDetails(apiKey);
    if (!channelInfo.channelId) {
      const result: YouTubePollResult = {
        configured: true,
        error: 'Unable to resolve SodaCraftTamil YouTube Channel ID.',
        lastCheckedAt: checkedAt,
        channelInfo,
        liveStream: getActiveStreamFromDb(),
        upcomingStreams: [],
      };
      cachedPoll = result;
      cachedAtMs = nowMs;
      return result;
    }

    const [liveSearchRes, upcomingStreams] = await Promise.all([
      fetch(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&channelId=${encodeURIComponent(
          channelInfo.channelId
        )}&eventType=live&type=video&maxResults=1&key=${encodeURIComponent(apiKey)}`
      ),
      fetchUpcomingStreams(apiKey, channelInfo.channelId),
    ]);

    if (!liveSearchRes.ok) {
      throw new Error(`YouTube search.list failed (${liveSearchRes.status})`);
    }
    const searchData = (await liveSearchRes.json()) as any;
    const liveCandidateId: string | undefined = searchData?.items?.[0]?.id?.videoId;

    if (!liveCandidateId) {
      closeEndedYouTubeStreams(checkedAt);
      const remainingLocal = getActiveStreamFromDb();
      const result: YouTubePollResult = {
        configured: true,
        error: null,
        lastCheckedAt: checkedAt,
        channelInfo,
        liveStream: remainingLocal,
        upcomingStreams,
      };
      cachedPoll = result;
      cachedAtMs = nowMs;
      return result;
    }

    const videoUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,liveStreamingDetails,statistics&id=${encodeURIComponent(
      liveCandidateId
    )}&key=${encodeURIComponent(apiKey)}`;
    const videoRes = await fetch(videoUrl);
    if (!videoRes.ok) {
      throw new Error(`YouTube videos.list failed (${videoRes.status})`);
    }
    const videoData = (await videoRes.json()) as any;
    const videoItem = videoData?.items?.[0];

    if (!videoItem || videoItem.snippet?.liveBroadcastContent !== 'live') {
      closeEndedYouTubeStreams(checkedAt);
      const result: YouTubePollResult = {
        configured: true,
        error: null,
        lastCheckedAt: checkedAt,
        channelInfo,
        liveStream: getActiveStreamFromDb(),
        upcomingStreams,
      };
      cachedPoll = result;
      cachedAtMs = nowMs;
      return result;
    }

    const title = String(videoItem.snippet?.title || 'SodaCraftTamil Live');
    const thumbnailUrl = String(
      videoItem.snippet?.thumbnails?.maxres?.url ||
      videoItem.snippet?.thumbnails?.high?.url ||
      videoItem.snippet?.thumbnails?.medium?.url ||
      ''
    );
    const startedAt = String(
      videoItem.liveStreamingDetails?.actualStartTime ||
      videoItem.snippet?.publishedAt ||
      checkedAt
    );
    const concurrentViewers = Number(videoItem.liveStreamingDetails?.concurrentViewers || 0);
    const youtubeUrl = `https://www.youtube.com/watch?v=${liveCandidateId}`;

    // End any previously live streams and deactivate their codes
    const olderLive = db
      .prepare("SELECT video_id FROM livestreams WHERE status = 'live' AND video_id != ?")
      .all(liveCandidateId) as { video_id: string }[];
    if (olderLive.length > 0) {
      db.transaction(() => {
        db.prepare(
          "UPDATE livestreams SET status = 'ended', ended_at = ?, attendance_open = 0 WHERE status = 'live' AND video_id != ?"
        ).run(checkedAt, liveCandidateId);
        for (const old of olderLive) {
          db.prepare('UPDATE attendance_codes SET is_active = 0 WHERE video_id = ?').run(old.video_id);
        }
      })();
    }

    const existing = db.prepare('SELECT * FROM livestreams WHERE video_id = ?').get(liveCandidateId) as any;
    const newlyGoneLive = !existing || existing.status !== 'live';

    if (!existing) {
      db.prepare(`
        INSERT INTO livestreams (
          video_id, title, thumbnail_url, channel_id, channel_name, channel_logo,
          youtube_url, started_at, ended_at, status, attendance_open, concurrent_viewers,
          discord_live_notified, discord_summary_sent, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'live', 1, ?, 0, 0, ?)
      `).run(
        liveCandidateId,
        title,
        thumbnailUrl,
        channelInfo.channelId,
        channelInfo.channelName,
        channelInfo.channelLogo,
        youtubeUrl,
        startedAt,
        concurrentViewers,
        checkedAt
      );
    } else {
      db.prepare(`
        UPDATE livestreams
        SET title = ?, thumbnail_url = ?, channel_name = ?, channel_logo = ?,
            started_at = ?, status = 'live', ended_at = NULL, concurrent_viewers = ?
        WHERE video_id = ?
      `).run(
        title,
        thumbnailUrl,
        channelInfo.channelName,
        channelInfo.channelLogo,
        startedAt,
        concurrentViewers,
        liveCandidateId
      );
    }

    // Automatically generate a non-expiring attendance code & DM admin when stream goes live
    const existingActiveCode = db
      .prepare('SELECT id FROM attendance_codes WHERE video_id = ? AND is_active = 1 LIMIT 1')
      .get(liveCandidateId) as { id: number } | undefined;

    if (!existingActiveCode && (newlyGoneLive || !existing?.discord_live_notified)) {
      const issued = issueLiveAttendanceCode({
        videoId: liveCandidateId,
        createdBy: 'auto-youtube-live',
        openAttendance: true,
      });

      if (getSetting('discord_dm_code_on_live', 'true') === 'true') {
        const dmResult = await sendLiveCodeDm(
          { title, youtubeUrl },
          issued.code,
          process.env.APP_URL || ''
        );
        if (dmResult.sent) {
          db.prepare('UPDATE livestreams SET discord_live_notified = 1 WHERE video_id = ?').run(
            liveCandidateId
          );
        }
      }
    }

    const activeStream = getActiveStreamFromDb();
    const result: YouTubePollResult = {
      configured: true,
      error: null,
      lastCheckedAt: checkedAt,
      channelInfo,
      liveStream: activeStream,
      upcomingStreams: upcomingStreams.filter((u) => u.videoId !== liveCandidateId),
    };
    cachedPoll = result;
    cachedAtMs = nowMs;
    return result;
  } catch (error) {
    const result: YouTubePollResult = {
      configured: true,
      error: error instanceof Error ? error.message : 'Failed to poll YouTube Data API.',
      lastCheckedAt: checkedAt,
      channelInfo: getLocalChannelInfo(),
      liveStream: getActiveStreamFromDb(),
      upcomingStreams: cachedPoll?.upcomingStreams || [],
    };
    cachedPoll = result;
    cachedAtMs = nowMs;
    return result;
  }
}

export function clearYouTubeCache(): void {
  cachedPoll = null;
  cachedAtMs = 0;
}
