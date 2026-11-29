import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { BRAND_LOGO_B64, HERO_ARTWORK_B64 } from './src/lib/brandAssets.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface DetectedLiveStream {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  youtubeUrl: string;
  concurrentViewers?: number;
  watchingText?: string;
}

interface DetectedUpcomingStream {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  youtubeUrl: string;
  scheduledStartTime: string | null;
}

interface DetectedRecentStream {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  youtubeUrl: string;
  metaText: string;
}

interface YouTubeDetectPayload {
  ok: boolean;
  checkedAt: string;
  channel: {
    channelId: string;
    channelHandle: string;
    channelName: string;
    channelLogo: string;
    channelUrl: string;
    subscriberCount?: number;
  };
  liveStream: DetectedLiveStream | null;
  upcomingStreams: DetectedUpcomingStream[];
  recentStreams: DetectedRecentStream[];
}

const CACHE_TTL_MS = 20_000;
const FORCE_COOLDOWN_MS = 4_000;
const detectionCache = new Map<string, { fetchedAt: number; payload: YouTubeDetectPayload }>();

const CHANNEL_ID_RE = /^UC[a-zA-Z0-9_-]{20,28}$/;
const HANDLE_RE = /^@?([a-zA-Z0-9._-]{2,60})$/;
const VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

function sanitizeYouTubeImageUrl(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('https://')) return fallback;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'i.ytimg.com' ||
      host === 'i9.ytimg.com' ||
      host === 'yt3.googleusercontent.com' ||
      host === 'yt3.ggpht.com' ||
      host === 'lh3.googleusercontent.com'
    ) {
      return parsed.toString().slice(0, 1024);
    }
  } catch {
    return fallback;
  }
  return fallback;
}

function parseViewerCount(text: string): number | undefined {
  const match = text.match(/([\d.,]+)\s*([KMB])?\s*watching/i);
  if (!match) return undefined;
  const num = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0) return undefined;
  const suffix = (match[2] || '').toUpperCase();
  if (suffix === 'K') return Math.round(num * 1_000);
  if (suffix === 'M') return Math.round(num * 1_000_000);
  if (suffix === 'B') return Math.round(num * 1_000_000_000);
  return Math.round(num);
}

function parseSubscriberCount(text: string): number | undefined {
  const match = text.match(/([\d.,]+)\s*([KMB])?\s*subscribers?/i);
  if (!match) return undefined;
  const num = Number(match[1].replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0) return undefined;
  const suffix = (match[2] || '').toUpperCase();
  if (suffix === 'K') return Math.round(num * 1_000);
  if (suffix === 'M') return Math.round(num * 1_000_000);
  if (suffix === 'B') return Math.round(num * 1_000_000_000);
  return Math.round(num);
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function extractBalancedJson(html: string, marker: string): unknown | null {
  const markerIdx = html.indexOf(marker);
  if (markerIdx === -1) return null;
  const start = html.indexOf('{', markerIdx + marker.length);
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function parseStreamsFromInitialData(initialData: unknown): {
  liveStream: DetectedLiveStream | null;
  upcomingStreams: DetectedUpcomingStream[];
  recentStreams: DetectedRecentStream[];
} {
  let liveStream: DetectedLiveStream | null = null;
  const upcomingStreams: DetectedUpcomingStream[] = [];
  const recentStreams: DetectedRecentStream[] = [];
  const seenIds = new Set<string>();

  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }

    const record = node as Record<string, unknown>;

    // 1. Modern YouTube lockupViewModel format
    if (record.lockupViewModel && typeof record.lockupViewModel === 'object') {
      const lm = record.lockupViewModel as Record<string, any>;
      const videoId = typeof lm.contentId === 'string' ? lm.contentId.trim() : '';
      if (VIDEO_ID_RE.test(videoId) && !seenIds.has(videoId)) {
        seenIds.add(videoId);
        const title = String(lm.metadata?.lockupMetadataViewModel?.title?.content || '').trim();
        const sources: Array<{ url?: string }> =
          lm.contentImage?.thumbnailViewModel?.image?.sources || [];
        const rawThumb = sources[sources.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
        const thumbnailUrl = sanitizeYouTubeImageUrl(
          rawThumb,
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
        );

        const overlays: any[] = lm.contentImage?.thumbnailViewModel?.overlays || [];
        const badges: any[] = overlays.flatMap((o) => [
          ...(o?.thumbnailBottomOverlayViewModel?.badges || []),
          ...(o?.thumbnailOverlayBadgeViewModel?.thumbnailBadges || []),
        ]);

        const badgeTexts: string[] = [];
        const badgeStyles: string[] = [];
        for (const b of badges) {
          const vm = b?.thumbnailBadgeViewModel;
          if (!vm) continue;
          if (typeof vm.text === 'string') badgeTexts.push(vm.text.trim().toUpperCase());
          if (typeof vm.badgeStyle === 'string') badgeStyles.push(vm.badgeStyle.trim().toUpperCase());
        }

        const metadataRows: any[] =
          lm.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel?.metadataRows || [];
        const metaParts: string[] = [];
        for (const row of metadataRows) {
          for (const part of row?.metadataParts || []) {
            const text = part?.text?.content;
            if (typeof text === 'string' && text.trim()) {
              metaParts.push(text.trim());
            }
          }
        }
        const metaText = metaParts.join(' · ');

        const isLive =
          badgeStyles.some((s) => s.includes('LIVE')) ||
          badgeTexts.includes('LIVE') ||
          /\bwatching\b/i.test(metaText);

        const isUpcoming =
          !isLive &&
          (badgeStyles.some((s) => s.includes('UPCOMING')) ||
            badgeTexts.includes('UPCOMING') ||
            /\b(scheduled|premieres|waiting)\b/i.test(metaText));

        const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`;

        if (isLive && !liveStream) {
          const watchingPart = metaParts.find((p) => /watching/i.test(p));
          liveStream = {
            videoId,
            title: title || 'YouTube Live Stream',
            thumbnailUrl,
            youtubeUrl,
            concurrentViewers: watchingPart ? parseViewerCount(watchingPart) : undefined,
            watchingText: watchingPart,
          };
        } else if (isUpcoming && upcomingStreams.length < 6) {
          upcomingStreams.push({
            videoId,
            title: title || 'Upcoming Livestream',
            thumbnailUrl,
            youtubeUrl,
            scheduledStartTime: null,
          });
        } else if (!isLive && recentStreams.length < 6) {
          recentStreams.push({
            videoId,
            title: title || 'Past Livestream',
            thumbnailUrl,
            youtubeUrl,
            metaText,
          });
        }
      }
      return;
    }

    // 2. Legacy YouTube videoRenderer / gridVideoRenderer format
    const vr = (record.videoRenderer || record.gridVideoRenderer) as Record<string, any> | undefined;
    if (vr && typeof vr === 'object') {
      const videoId = typeof vr.videoId === 'string' ? vr.videoId.trim() : '';
      if (VIDEO_ID_RE.test(videoId) && !seenIds.has(videoId)) {
        seenIds.add(videoId);
        const title = String(
          vr.title?.runs?.map((r: any) => r?.text || '').join('') || vr.title?.simpleText || ''
        ).trim();
        const thumbs: Array<{ url?: string }> = vr.thumbnail?.thumbnails || [];
        const rawThumb = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
        const thumbnailUrl = sanitizeYouTubeImageUrl(
          rawThumb,
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
        );

        const overlays: any[] = vr.thumbnailOverlays || [];
        const badges: any[] = vr.badges || [];
        const viewText = String(
          vr.viewCountText?.runs?.map((r: any) => r?.text || '').join('') ||
            vr.viewCountText?.simpleText ||
            ''
        ).trim();
        const pubText = String(vr.publishedTimeText?.simpleText || '').trim();
        const metaText = [viewText, pubText].filter(Boolean).join(' · ');

        const isLive =
          overlays.some((o) => o?.thumbnailOverlayTimeStatusRenderer?.style === 'LIVE') ||
          badges.some(
            (b) =>
              b?.metadataBadgeRenderer?.style === 'BADGE_STYLE_TYPE_LIVE_NOW' ||
              String(b?.metadataBadgeRenderer?.label || '').toUpperCase() === 'LIVE'
          ) ||
          /\bwatching\b/i.test(viewText);

        const upcomingStartSec = Number(vr.upcomingEventData?.startTime || 0);
        const isUpcoming =
          !isLive &&
          (upcomingStartSec > 0 ||
            overlays.some((o) => o?.thumbnailOverlayTimeStatusRenderer?.style === 'UPCOMING'));

        const youtubeUrl = `https://www.youtube.com/watch?v=${videoId}`;

        if (isLive && !liveStream) {
          liveStream = {
            videoId,
            title: title || 'YouTube Live Stream',
            thumbnailUrl,
            youtubeUrl,
            concurrentViewers: parseViewerCount(viewText),
            watchingText: /\bwatching\b/i.test(viewText) ? viewText : undefined,
          };
        } else if (isUpcoming && upcomingStreams.length < 6) {
          upcomingStreams.push({
            videoId,
            title: title || 'Upcoming Livestream',
            thumbnailUrl,
            youtubeUrl,
            scheduledStartTime:
              upcomingStartSec > 0 ? new Date(upcomingStartSec * 1000).toISOString() : null,
          });
        } else if (!isLive && recentStreams.length < 6) {
          recentStreams.push({
            videoId,
            title: title || 'Past Livestream',
            thumbnailUrl,
            youtubeUrl,
            metaText,
          });
        }
      }
      return;
    }

    for (const val of Object.values(record)) {
      walk(val);
    }
  };

  walk(initialData);
  return { liveStream, upcomingStreams, recentStreams };
}

async function fetchYouTubeChannelLiveState(params: {
  handle?: string;
  channelId?: string;
}): Promise<YouTubeDetectPayload> {
  const cleanChannelId =
    params.channelId && CHANNEL_ID_RE.test(params.channelId.trim()) ? params.channelId.trim() : '';
  const handleMatch = params.handle ? params.handle.trim().match(HANDLE_RE) : null;
  const cleanHandle = handleMatch ? handleMatch[1] : 'SodaCraftTamil';

  // Hardcoded host: strictly https://www.youtube.com only
  const baseChannelUrl = cleanChannelId
    ? `https://www.youtube.com/channel/${cleanChannelId}`
    : `https://www.youtube.com/@${cleanHandle}`;
  const streamsUrl = `${baseChannelUrl}/streams`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);

  const fetchHeaders = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept-Language': 'en-US,en;q=0.9',
  };

  try {
    let res = await fetch(streamsUrl, {
      signal: controller.signal,
      headers: fetchHeaders,
    });

    if (!res.ok) {
      res = await fetch(baseChannelUrl, {
        signal: controller.signal,
        headers: fetchHeaders,
      });
    }

    if (!res.ok) {
      throw new Error(`YouTube returned HTTP ${res.status}`);
    }

    const html = await res.text();
    const canonicalChannelId =
      html.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{20,28})"/)?.[1] ||
      html.match(/"externalId":"(UC[a-zA-Z0-9_-]{20,28})"/)?.[1] ||
      cleanChannelId;
    const detectedHandle =
      html.match(/"canonicalBaseUrl":"\/(@[a-zA-Z0-9._-]{2,60})"/)?.[1] ||
      html.match(/https:\/\/www\.youtube\.com\/(@[a-zA-Z0-9._-]{2,60})/)?.[1] ||
      (handleMatch ? `@${cleanHandle}` : '');
    const rawChannelName = html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] || '';
    const rawChannelLogo = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1] || '';
    const rawSubscriberText = html.match(/"([0-9.,]+\s*[KMB]?\s*subscribers?)"/i)?.[1] || '';
    const subscriberCount = rawSubscriberText ? parseSubscriberCount(rawSubscriberText) : undefined;

    const channelName = decodeHtmlEntities(rawChannelName).trim().slice(0, 120) || cleanHandle;
    const channelLogo = sanitizeYouTubeImageUrl(rawChannelLogo, '');
    const channelHandle = detectedHandle || `@${cleanHandle}`;
    const channelUrl = canonicalChannelId
      ? `https://www.youtube.com/channel/${canonicalChannelId}`
      : `https://www.youtube.com/${channelHandle}`;

    const initialData = extractBalancedJson(html, 'var ytInitialData =');
    const parsed = initialData
      ? parseStreamsFromInitialData(initialData)
      : { liveStream: null, upcomingStreams: [], recentStreams: [] };

    return {
      ok: true,
      checkedAt: new Date().toISOString(),
      channel: {
        channelId: canonicalChannelId,
        channelHandle,
        channelName,
        channelLogo,
        channelUrl,
        subscriberCount,
      },
      liveStream: parsed.liveStream,
      upcomingStreams: parsed.upcomingStreams,
      recentStreams: parsed.recentStreams,
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  const logoBuffer = Buffer.from(BRAND_LOGO_B64, 'base64');
  const heroBuffer = Buffer.from(HERO_ARTWORK_B64, 'base64');

  app.get('/assets/aistudio/image_59f0ecd8.png', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(logoBuffer);
  });

  app.get('/assets/aistudio/1000067237-removebg-preview_932a6211.png', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(heroBuffer);
  });

  app.get('/api/youtube/detect-live', async (req: Request, res: Response) => {
    const rawChannel = typeof req.query.channel === 'string' ? req.query.channel.trim() : '';
    const rawChannelId = typeof req.query.channelId === 'string' ? req.query.channelId.trim() : '';
    const force = req.query.force === '1' || req.query.force === 'true';

    if (rawChannel && !HANDLE_RE.test(rawChannel)) {
      res.status(400).json({ ok: false, error: 'Invalid YouTube channel handle format.' });
      return;
    }
    if (rawChannelId && !CHANNEL_ID_RE.test(rawChannelId)) {
      res.status(400).json({ ok: false, error: 'Invalid YouTube channel ID format.' });
      return;
    }

    const cacheKey = `${rawChannelId || ''}|${(rawChannel || '@SodaCraftTamil').toLowerCase()}`;
    const now = Date.now();
    const cached = detectionCache.get(cacheKey);
    const maxAge = force ? FORCE_COOLDOWN_MS : CACHE_TTL_MS;

    if (cached && now - cached.fetchedAt < maxAge) {
      res.json(cached.payload);
      return;
    }

    try {
      const payload = await fetchYouTubeChannelLiveState({
        handle: rawChannel || '@SodaCraftTamil',
        channelId: rawChannelId || undefined,
      });
      detectionCache.set(cacheKey, { fetchedAt: now, payload });
      res.json(payload);
    } catch (err) {
      if (cached) {
        res.json(cached.payload);
        return;
      }
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach YouTube channel streams page.',
      });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SodaCraftTamil server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
