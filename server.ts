import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import {
  db,
  generateNextRegisterNumber,
  generateNextRollNumber,
  getSetting,
  initDatabase,
  setSetting,
  writeAuditLog,
} from './server/db.ts';
import { issueLiveAttendanceCode, verifyAttendanceCode } from './server/codes.ts';
import {
  isDiscordConfigured,
  sendAttendanceSummaryDm,
  sendDiscordDm,
  sendLiveCodeDm,
  type DiscordSendResult,
} from './server/discord.ts';
import {
  clearYouTubeCache,
  getActiveStreamFromDb,
  isYouTubeConfigured,
  pollYouTubeLiveStatus,
} from './server/youtube.ts';

interface FirebaseAppletConfig {
  projectId: string;
}

function loadFirebaseProjectId(): string {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (parsed.projectId && parsed.projectId !== 'remixed-project-id') {
      return parsed.projectId;
    }
  }
  return process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT || '';
}

const firebaseProjectId = loadFirebaseProjectId();
const firebaseAdminApp = getApps().length
  ? getApp()
  : initializeApp(firebaseProjectId ? { projectId: firebaseProjectId } : undefined);
const firebaseAdminAuth = getAuth(firebaseAdminApp);

initDatabase();

const UPLOADS_DIR = path.resolve(process.cwd(), 'data', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function isAllowedImageUrl(rawUrl: string): string | null {
  const cleaned = rawUrl.trim();
  if (!cleaned) return '';
  if (cleaned.length > 1024) return null;
  if (/^\/uploads\/[a-zA-Z0-9._-]+\.(png|jpe?g|webp|gif)$/i.test(cleaned)) {
    return cleaned;
  }
  if (/^\/assets\/[a-zA-Z0-9/._-]+\.(png|jpe?g|webp|gif|svg)$/i.test(cleaned)) {
    return cleaned;
  }
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function slugifyCustomPage(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function formatCustomPage(row: any) {
  let galleryImages: string[] = [];
  try {
    const parsed = JSON.parse(row.gallery_images_json || '[]');
    if (Array.isArray(parsed)) {
      galleryImages = parsed.filter((item): item is string => typeof item === 'string' && Boolean(item));
    }
  } catch {
    galleryImages = [];
  }
  return {
    id: Number(row.id),
    slug: String(row.slug),
    title: String(row.title),
    subtitle: String(row.subtitle || ''),
    navLabel: String(row.nav_label || row.title),
    category: String(row.category || 'Custom'),
    coverImageUrl: String(row.cover_image_url || ''),
    content: String(row.content || ''),
    galleryImages,
    ctaLabel: String(row.cta_label || ''),
    ctaUrl: String(row.cta_url || ''),
    isPublished: row.is_published !== 0,
    showInNav: row.show_in_nav !== 0,
    sortOrder: Number(row.sort_order || 0),
    createdBy: String(row.created_by || ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

interface DbUser {
  id: string;
  full_name: string;
  email: string;
  photo_url: string;
  register_number: string | null;
  roll_number: string | null;
  status: 'unregistered' | 'pending' | 'approved' | 'rejected' | 'suspended';
  role: 'member' | 'admin';
  points: number;
  bio: string;
  gaming_handle: string;
  favorite_game: string;
  squad_tag: string;
  discord_tag: string;
  card_theme: string;
  accent_color: string;
  avatar_frame: string;
  show_handle_public: number;
  show_game_public: number;
  youtube_channel_id: string;
  youtube_channel_title: string;
  youtube_channel_handle: string;
  youtube_channel_avatar: string;
  youtube_channel_url: string;
  youtube_subscriber_count: number;
  registered_at: string | null;
  created_at: string;
  updated_at: string;
}

interface AuthedRequest extends Request {
  user?: DbUser;
}

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'rtmgamertamil@gmail.com',
  'teamsodacrafttamil@gmail.com',
  ...(process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
]);

// Sliding window rate limiter
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}`;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment before trying again.',
      });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

const apiRateLimiter = createRateLimiter(120, 60_000);
const attendanceRateLimiter = createRateLimiter(8, 5 * 60_000);

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatUserPublic(u: DbUser) {
  const safeTheme = u.card_theme === 'white' || u.card_theme === 'red' ? u.card_theme : 'black';
  const safeAccent =
    u.accent_color === 'gold' ||
    u.accent_color === 'emerald' ||
    u.accent_color === 'cyan' ||
    u.accent_color === 'violet'
      ? u.accent_color
      : 'red';
  const safeFrame =
    u.avatar_frame === 'accent' || u.avatar_frame === 'gold' || u.avatar_frame === 'glow'
      ? u.avatar_frame
      : 'none';
  return {
    id: u.id,
    fullName: u.full_name,
    email: u.email,
    photoUrl: u.photo_url,
    registerNumber: u.register_number,
    rollNumber: u.roll_number,
    status: u.status,
    role: u.role,
    points: u.points,
    bio: u.bio || '',
    gamingHandle: u.gaming_handle || '',
    favoriteGame: u.favorite_game || '',
    squadTag: u.squad_tag || '',
    discordTag: u.discord_tag || '',
    cardTheme: safeTheme as 'white' | 'black' | 'red',
    accentColor: safeAccent as 'red' | 'gold' | 'emerald' | 'cyan' | 'violet',
    avatarFrame: safeFrame as 'none' | 'accent' | 'gold' | 'glow',
    showHandlePublic: u.show_handle_public !== 0,
    showGamePublic: u.show_game_public !== 0,
    youtubeChannelId: u.youtube_channel_id || '',
    youtubeChannelTitle: u.youtube_channel_title || '',
    youtubeChannelHandle: u.youtube_channel_handle || '',
    youtubeChannelAvatar: u.youtube_channel_avatar || '',
    youtubeChannelUrl: u.youtube_channel_url || '',
    youtubeSubscriberCount: Number(u.youtube_subscriber_count || 0),
    registeredAt: u.registered_at,
    createdAt: u.created_at,
  };
}

function computeRankTier(points: number) {
  const tiers = [
    { name: 'Bronze Viewer', min: 0 },
    { name: 'Silver Regular', min: 30 },
    { name: 'Gold Supporter', min: 100 },
    { name: 'Platinum Squad', min: 250 },
    { name: 'Diamond Legend', min: 500 },
  ];
  let idx = 0;
  for (let i = 0; i < tiers.length; i++) {
    if (points >= tiers[i].min) idx = i;
  }
  const current = tiers[idx];
  const next = idx < tiers.length - 1 ? tiers[idx + 1] : null;
  const progressPercent = next
    ? Math.min(100, Math.max(0, Math.round(((points - current.min) / (next.min - current.min)) * 100)))
    : 100;
  return {
    name: current.name,
    currentPoints: points,
    nextTierName: next ? next.name : null,
    nextTierPoints: next ? next.min : null,
    progressPercent,
  };
}

function computeAchievements(u: DbUser, totalAttended: number, streak: number) {
  return [
    {
      id: 'first-stream',
      label: 'First Check-In',
      badgeTitle: 'Rookie Flame',
      tier: 'bronze' as const,
      icon: 'first-stream',
      description: 'Marked attendance on your first livestream',
      unlocked: totalAttended >= 1,
    },
    {
      id: 'regular',
      label: 'Stream Regular',
      badgeTitle: 'Silver Regular',
      tier: 'silver' as const,
      icon: 'regular',
      description: 'Attended 5 or more community livestreams',
      unlocked: totalAttended >= 5,
    },
    {
      id: 'veteran',
      label: 'Stream Veteran',
      badgeTitle: 'Golden Veteran',
      tier: 'gold' as const,
      icon: 'veteran',
      description: 'Attended 10 or more community livestreams',
      unlocked: totalAttended >= 10,
    },
    {
      id: 'streak-3',
      label: 'Hot Streak',
      badgeTitle: 'Streak Igniter',
      tier: 'crimson' as const,
      icon: 'streak-3',
      description: 'Reached a 3-livestream attendance streak',
      unlocked: streak >= 3,
    },
    {
      id: 'streak-7',
      label: 'Unstoppable',
      badgeTitle: 'Unbroken Legend',
      tier: 'gold' as const,
      icon: 'streak-7',
      description: 'Reached a 7-livestream attendance streak',
      unlocked: streak >= 7,
    },
    {
      id: 'centurion',
      label: '100 Points Club',
      badgeTitle: 'Centurion Crest',
      tier: 'emerald' as const,
      icon: 'centurion',
      description: 'Earned 100+ verified attendance points',
      unlocked: u.points >= 100,
    },
    {
      id: 'youtube-connected',
      label: 'YouTube Connected',
      badgeTitle: 'Channel Verified',
      tier: 'crimson' as const,
      icon: 'youtube',
      description: 'Connected your YouTube channel from your Google account',
      unlocked: Boolean(u.youtube_channel_id),
    },
    {
      id: 'styled-profile',
      label: 'Profile Styled',
      badgeTitle: 'Identity Crafter',
      tier: 'silver' as const,
      icon: 'styled',
      description: 'Customized your gaming handle, game, or bio',
      unlocked: Boolean(u.gaming_handle || u.favorite_game || u.bio),
    },
  ];
}

async function getOptionalAuthUserId(req: Request): Promise<string | null> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return null;
  try {
    const decoded = await firebaseAdminAuth.verifyIdToken(token);
    return decoded.uid || null;
  } catch {
    return null;
  }
}

function isFullNameTaken(candidate: string, excludeUserId?: string): boolean {
  const cleaned = candidate.trim();
  const row = excludeUserId
    ? db
        .prepare(
          "SELECT id FROM users WHERE (LOWER(full_name) = LOWER(?) OR (youtube_channel_title != '' AND LOWER(youtube_channel_title) = LOWER(?))) AND id != ?"
        )
        .get(cleaned, cleaned, excludeUserId)
    : db
        .prepare(
          "SELECT id FROM users WHERE LOWER(full_name) = LOWER(?) OR (youtube_channel_title != '' AND LOWER(youtube_channel_title) = LOWER(?))"
        )
        .get(cleaned, cleaned);
  return Boolean(row);
}

function ensureUniqueFullName(baseName: string, email: string, excludeUserId?: string): string {
  const cleaned = (baseName || email.split('@')[0] || 'YouTube Viewer').trim().slice(0, 90) || 'YouTube Viewer';
  if (!isFullNameTaken(cleaned, excludeUserId)) {
    return cleaned;
  }
  const emailTag = (email.split('@')[0] || 'user').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 20);
  if (emailTag) {
    const withEmail = `${cleaned.slice(0, 74)} (${emailTag})`;
    if (!isFullNameTaken(withEmail, excludeUserId)) {
      return withEmail;
    }
  }
  for (let i = 2; i < 1000; i++) {
    const candidate = `${cleaned.slice(0, 88)} #${i}`;
    if (!isFullNameTaken(candidate, excludeUserId)) {
      return candidate;
    }
  }
  return `${cleaned.slice(0, 80)} #${Date.now().toString(36).slice(-5)}`;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in with Google.' });
    return;
  }

  let decoded: Awaited<ReturnType<typeof firebaseAdminAuth.verifyIdToken>>;
  try {
    decoded = await firebaseAdminAuth.verifyIdToken(token);
  } catch (err) {
    console.error('Firebase ID token verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    return;
  }

  if (!decoded.email || decoded.email_verified !== true) {
    res.status(403).json({ error: 'A verified Google email address is required.' });
    return;
  }

  try {
    const uid = decoded.uid;
    const email = decoded.email.toLowerCase();
    const name = (decoded.name || email.split('@')[0] || 'YouTube Viewer').slice(0, 120);
    const picture = (decoded.picture || '').slice(0, 1024);
    const now = new Date().toISOString();

    let user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as DbUser | undefined;
    const isBootAdmin = BOOTSTRAPPED_ADMIN_EMAILS.has(email);
    const role: 'admin' | 'member' = isBootAdmin ? 'admin' : 'member';

    if (!user) {
      // Check if this verified email already has an account under a previous UID (e.g. Firebase project migration)
      const existingByEmail = db
        .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
        .get(email) as DbUser | undefined;

      if (existingByEmail) {
        const preservedRole: 'admin' | 'member' = isBootAdmin ? 'admin' : existingByEmail.role;
        const preservedStatus = existingByEmail.status === 'suspended' ? 'suspended' : 'approved';
        const ensuredRoll =
          existingByEmail.roll_number && existingByEmail.roll_number.trim()
            ? existingByEmail.roll_number
            : generateNextRollNumber();
        const ensuredReg =
          existingByEmail.register_number && existingByEmail.register_number.trim()
            ? existingByEmail.register_number
            : generateNextRegisterNumber();
        const tempEmail = `migrating-${existingByEmail.id}-${Date.now()}@local.invalid`;

        db.transaction(() => {
          db.prepare('UPDATE users SET email = ? WHERE id = ?').run(tempEmail, existingByEmail.id);
          db.prepare(`
            INSERT INTO users (
              id, full_name, email, photo_url, register_number, roll_number, status, role, points,
              bio, gaming_handle, card_theme, favorite_game, squad_tag, discord_tag, accent_color,
              avatar_frame, show_handle_public, show_game_public,
              youtube_channel_id, youtube_channel_title, youtube_channel_handle,
              youtube_channel_avatar, youtube_channel_url, youtube_subscriber_count,
              registered_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            uid,
            existingByEmail.full_name,
            email,
            existingByEmail.photo_url || picture,
            ensuredReg,
            ensuredRoll,
            preservedStatus,
            preservedRole,
            existingByEmail.points,
            existingByEmail.bio || '',
            existingByEmail.gaming_handle || '',
            existingByEmail.card_theme || 'black',
            existingByEmail.favorite_game || '',
            existingByEmail.squad_tag || '',
            existingByEmail.discord_tag || '',
            existingByEmail.accent_color || 'red',
            existingByEmail.avatar_frame || 'none',
            existingByEmail.show_handle_public ?? 1,
            existingByEmail.show_game_public ?? 1,
            existingByEmail.youtube_channel_id || '',
            existingByEmail.youtube_channel_title || '',
            existingByEmail.youtube_channel_handle || '',
            existingByEmail.youtube_channel_avatar || '',
            existingByEmail.youtube_channel_url || '',
            existingByEmail.youtube_subscriber_count || 0,
            existingByEmail.registered_at,
            existingByEmail.created_at,
            now
          );
          db.prepare('UPDATE attendance_records SET user_id = ? WHERE user_id = ?').run(uid, existingByEmail.id);
          db.prepare('UPDATE community_poll_votes SET user_id = ? WHERE user_id = ?').run(uid, existingByEmail.id);
          db.prepare('DELETE FROM users WHERE id = ?').run(existingByEmail.id);
        })();
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as DbUser;
      } else {
        const uniqueName = ensureUniqueFullName(name, email);
        const autoRoll = generateNextRollNumber();
        const autoReg = generateNextRegisterNumber();
        db.prepare(`
          INSERT INTO users (id, full_name, email, photo_url, status, role, points, register_number, roll_number, registered_at, created_at, updated_at)
          VALUES (?, ?, ?, ?, 'approved', ?, 0, ?, ?, ?, ?, ?)
        `).run(uid, uniqueName, email, picture, role, autoReg, autoRoll, now, now, now);
        user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as DbUser;
      }
    } else {
      const preservedRole: 'admin' | 'member' = isBootAdmin ? 'admin' : user.role;
      const preservedStatus = user.status === 'suspended' ? 'suspended' : 'approved';
      const ensuredRoll = user.roll_number && user.roll_number.trim() ? user.roll_number : generateNextRollNumber();
      const ensuredReg =
        user.register_number && user.register_number.trim() ? user.register_number : generateNextRegisterNumber();
      db.prepare(`
        UPDATE users
        SET photo_url = CASE WHEN photo_url = '' THEN ? ELSE photo_url END,
            roll_number = ?,
            register_number = ?,
            role = ?,
            status = ?,
            updated_at = ?
        WHERE id = ?
      `).run(picture || '', ensuredRoll, ensuredReg, preservedRole, preservedStatus, now, uid);
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as DbUser;
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('Auth user sync failed:', error);
    res.status(500).json({ error: 'Failed to load user profile on server. Please try again.' });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}

function calculateStreak(userId: string): number {
  const streams = db
    .prepare("SELECT video_id FROM livestreams ORDER BY started_at DESC LIMIT 30")
    .all() as { video_id: string }[];
  if (streams.length === 0) return 0;

  const attendedRows = db
    .prepare('SELECT video_id FROM attendance_records WHERE user_id = ?')
    .all(userId) as { video_id: string }[];
  const attendedSet = new Set(attendedRows.map((r) => r.video_id));

  let streak = 0;
  for (let i = 0; i < streams.length; i++) {
    const s = streams[i];
    if (attendedSet.has(s.video_id)) {
      streak++;
    } else if (i === 0) {
      // Allow current active/latest stream not yet marked without breaking previous streak
      const active = getActiveStreamFromDb();
      if (active && active.videoId === s.video_id) {
        continue;
      }
      break;
    } else {
      break;
    }
  }
  return streak;
}

const app = express();
app.set('trust proxy', 1);

const PUBLIC_APP_URL = (process.env.APP_URL || 'https://sodacrafttamilattendance.vercel.app').replace(/\/+$/, '');
const ALLOWED_CORS_ORIGINS = new Set<string>([
  'https://sodacrafttamilattendance.vercel.app',
  PUBLIC_APP_URL,
  ...(process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean),
]);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const origin = typeof req.headers.origin === 'string' ? req.headers.origin.replace(/\/+$/, '') : '';
  if (origin && ALLOWED_CORS_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
  }
  next();
});

// Serve locally uploaded images safely
app.get('/uploads/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!/^[a-zA-Z0-9._-]+\.(png|jpe?g|webp|gif)$/i.test(filename)) {
    res.status(404).end();
    return;
  }
  const filePath = path.resolve(UPLOADS_DIR, filename);
  if (!filePath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(filePath)) {
    res.status(404).end();
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const mime =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
      ? 'image/webp'
      : ext === '.gif'
      ? 'image/gif'
      : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.sendFile(filePath);
});

// Upload local image (available to signed-in users for avatars & admins for custom pages)
app.post(
  '/api/uploads/image',
  apiRateLimiter,
  express.json({ limit: '7mb' }),
  requireAuth,
  (req: AuthedRequest, res) => {
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) {
      res.status(400).json({ error: 'Please upload a valid PNG, JPG, WEBP, or GIF image file.' });
      return;
    }

    const rawExt = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
    const buffer = Buffer.from(match[2], 'base64');
    if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
      res.status(400).json({ error: 'Image size must be 5 MB or smaller.' });
      return;
    }

    // Verify image file magic bytes
    const isPng = buffer.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    const isGif = buffer.subarray(0, 4).toString('ascii') === 'GIF8';
    const isWebp =
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    if (
      (rawExt === 'png' && !isPng) ||
      (rawExt === 'jpg' && !isJpg) ||
      (rawExt === 'gif' && !isGif) ||
      (rawExt === 'webp' && !isWebp)
    ) {
      res.status(400).json({ error: 'Uploaded file does not match a valid image signature.' });
      return;
    }

    const filename = `img-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${rawExt}`;
    const targetPath = path.join(UPLOADS_DIR, filename);
    fs.writeFileSync(targetPath, buffer);

    res.status(201).json({
      url: `/uploads/${filename}`,
      filename,
      bytes: buffer.length,
    });
  }
);

app.use(express.json({ limit: '256kb' }));
app.use('/api', apiRateLimiter);

// Health & integration status (public, no secrets exposed)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    youtubeConfigured: isYouTubeConfigured(),
    discordConfigured: isDiscordConfigured(),
  });
});

// Public live stream & community summary
app.get('/api/live/status', async (_req, res) => {
  const poll = await pollYouTubeLiveStatus(false);

  const memberCountRow = db
    .prepare("SELECT COUNT(*) as count FROM users WHERE status = 'approved'")
    .get() as { count: number };
  const streamCountRow = db
    .prepare('SELECT COUNT(*) as count FROM livestreams')
    .get() as { count: number };
  const attendanceCountRow = db
    .prepare('SELECT COUNT(*) as count FROM attendance_records')
    .get() as { count: number };

  let currentAttendanceCount = 0;
  if (poll.liveStream) {
    const row = db
      .prepare('SELECT COUNT(*) as count FROM attendance_records WHERE video_id = ?')
      .get(poll.liveStream.videoId) as { count: number };
    currentAttendanceCount = row.count;
  }

  res.json({
    configured: poll.configured,
    error: poll.error,
    lastCheckedAt: poll.lastCheckedAt,
    channelInfo: poll.channelInfo,
    liveStream: poll.liveStream,
    upcomingStreams: poll.upcomingStreams,
    currentAttendanceCount,
    activeCodeExpiresAt: null,
    communityStats: {
      registeredMembers: memberCountRow.count,
      livestreamsTracked: streamCountRow.count,
      totalAttendanceMarked: attendanceCountRow.count,
    },
  });
});

app.get('/api/livestreams', (_req, res) => {
  const rows = db
    .prepare(`
      SELECT l.*, COUNT(a.id) as attendance_count
      FROM livestreams l
      LEFT JOIN attendance_records a ON a.video_id = l.video_id
      GROUP BY l.video_id
      ORDER BY l.started_at DESC
      LIMIT 25
    `)
    .all() as any[];

  res.json({
    livestreams: rows.map((r) => ({
      videoId: r.video_id,
      title: r.title,
      thumbnailUrl: r.thumbnail_url,
      channelName: r.channel_name,
      youtubeUrl: r.youtube_url,
      startedAt: r.started_at,
      endedAt: r.ended_at,
      status: r.status,
      attendanceOpen: Boolean(r.attendance_open),
      attendanceCount: Number(r.attendance_count || 0),
    })),
  });
});

// Public Leaderboard (strictly hides email, register_number, roll_number)
app.get('/api/leaderboard', (req, res) => {
  const period = String(req.query.period || 'all').toLowerCase();
  let sinceIso: string | null = null;
  const now = Date.now();
  if (period === 'weekly') {
    sinceIso = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  } else if (period === 'monthly') {
    sinceIso = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  }

  let rows: any[];
  if (sinceIso) {
    rows = db
      .prepare(`
        SELECT
          u.id,
          u.full_name,
          u.photo_url,
          u.gaming_handle,
          u.favorite_game,
          u.squad_tag,
          u.bio,
          u.card_theme,
          u.accent_color,
          u.avatar_frame,
          u.show_handle_public,
          u.show_game_public,
          u.youtube_channel_id,
          u.youtube_channel_title,
          u.youtube_channel_handle,
          u.youtube_channel_avatar,
          u.youtube_channel_url,
          u.youtube_subscriber_count,
          u.points as total_points,
          COUNT(a.id) as streams_attended,
          COALESCE(SUM(a.points_awarded), 0) as period_points
        FROM users u
        INNER JOIN attendance_records a ON a.user_id = u.id
        WHERE u.status = 'approved' AND a.marked_at >= ?
        GROUP BY u.id
        ORDER BY period_points DESC, streams_attended DESC, u.full_name ASC
        LIMIT 100
      `)
      .all(sinceIso);
  } else {
    rows = db
      .prepare(`
        SELECT
          u.id,
          u.full_name,
          u.photo_url,
          u.gaming_handle,
          u.favorite_game,
          u.squad_tag,
          u.bio,
          u.card_theme,
          u.accent_color,
          u.avatar_frame,
          u.show_handle_public,
          u.show_game_public,
          u.youtube_channel_id,
          u.youtube_channel_title,
          u.youtube_channel_handle,
          u.youtube_channel_avatar,
          u.youtube_channel_url,
          u.youtube_subscriber_count,
          u.points as total_points,
          COUNT(a.id) as streams_attended,
          u.points as period_points
        FROM users u
        LEFT JOIN attendance_records a ON a.user_id = u.id
        WHERE u.status = 'approved'
        GROUP BY u.id
        ORDER BY period_points DESC, streams_attended DESC, u.full_name ASC
        LIMIT 100
      `)
      .all();
  }

  const totalTrackedRow = db
    .prepare("SELECT COUNT(*) as c FROM users WHERE status = 'approved'")
    .get() as { c: number };

  res.json({
    period,
    totalTracked: Number(totalTrackedRow?.c || rows.length),
    entries: rows.map((r, index) => {
      const safeTheme = r.card_theme === 'white' || r.card_theme === 'red' ? r.card_theme : 'black';
      const safeAccent =
        r.accent_color === 'gold' ||
        r.accent_color === 'emerald' ||
        r.accent_color === 'cyan' ||
        r.accent_color === 'violet'
          ? r.accent_color
          : 'red';
      const safeFrame =
        r.avatar_frame === 'accent' || r.avatar_frame === 'gold' || r.avatar_frame === 'glow'
          ? r.avatar_frame
          : 'none';
      const displayTitle = r.youtube_channel_title || r.full_name;
      const displayAvatar = r.youtube_channel_avatar || r.photo_url;
      return {
        rank: index + 1,
        memberId: r.id,
        fullName: displayTitle,
        photoUrl: displayAvatar,
        gamingHandle: r.show_handle_public === 0 ? '' : r.gaming_handle || '',
        favoriteGame: r.show_game_public === 0 ? '' : r.favorite_game || '',
        squadTag: r.squad_tag || '',
        bio: r.bio || '',
        cardTheme: safeTheme,
        accentColor: safeAccent,
        avatarFrame: safeFrame,
        youtubeChannelId: r.youtube_channel_id || '',
        youtubeChannelTitle: r.youtube_channel_title || '',
        youtubeChannelHandle: r.youtube_channel_handle || '',
        youtubeChannelAvatar: r.youtube_channel_avatar || '',
        youtubeChannelUrl: r.youtube_channel_url || '',
        youtubeSubscriberCount: Number(r.youtube_subscriber_count || 0),
        rankTier: computeRankTier(Number(r.total_points || 0)).name,
        streamsAttended: Number(r.streams_attended || 0),
        points: Number(r.period_points || 0),
      };
    }),
  });
});

// Community Hub: Pinned Notices/Schedule, Live Polls, and Verified Public Squad Roster (Zero PII)
app.get('/api/community', async (req, res) => {
  const viewerId = await getOptionalAuthUserId(req);

  const noticesRows = db
    .prepare('SELECT * FROM community_notices ORDER BY is_pinned DESC, id DESC LIMIT 20')
    .all() as any[];

  const pollRows = db
    .prepare('SELECT * FROM community_polls ORDER BY is_open DESC, id DESC LIMIT 20')
    .all() as any[];

  const polls = pollRows.map((p) => {
    let labels: string[] = [];
    try {
      const parsed = JSON.parse(p.options_json);
      if (Array.isArray(parsed)) labels = parsed.map((item) => String(item));
    } catch {
      labels = [];
    }

    const voteCounts = db
      .prepare('SELECT option_index, COUNT(*) as c FROM community_poll_votes WHERE poll_id = ? GROUP BY option_index')
      .all(p.id) as { option_index: number; c: number }[];
    const countMap = new Map<number, number>();
    let totalVotes = 0;
    for (const row of voteCounts) {
      countMap.set(row.option_index, row.c);
      totalVotes += row.c;
    }

    let myVote: number | null = null;
    if (viewerId) {
      const mine = db
        .prepare('SELECT option_index FROM community_poll_votes WHERE poll_id = ? AND user_id = ?')
        .get(p.id, viewerId) as { option_index: number } | undefined;
      if (mine) myVote = mine.option_index;
    }

    return {
      id: p.id,
      question: p.question,
      options: labels.map((label, index) => ({
        index,
        label,
        votes: countMap.get(index) || 0,
      })),
      totalVotes,
      isOpen: Boolean(p.is_open),
      myVote,
      createdAt: p.created_at,
    };
  });

  const rosterRows = db
    .prepare(`
      SELECT
        u.id,
        u.full_name,
        u.photo_url,
        u.gaming_handle,
        u.favorite_game,
        u.squad_tag,
        u.bio,
        u.card_theme,
        u.accent_color,
        u.avatar_frame,
        u.show_handle_public,
        u.show_game_public,
        u.youtube_channel_id,
        u.youtube_channel_title,
        u.youtube_channel_handle,
        u.youtube_channel_avatar,
        u.youtube_channel_url,
        u.youtube_subscriber_count,
        u.points,
        COUNT(a.id) as streams_attended
      FROM users u
      LEFT JOIN attendance_records a ON a.user_id = u.id
      WHERE u.status = 'approved'
      GROUP BY u.id
      ORDER BY u.points DESC, streams_attended DESC, u.full_name ASC
      LIMIT 150
    `)
    .all() as any[];

  res.json({
    notices: noticesRows.map((n) => ({
      id: n.id,
      title: n.title,
      category: n.category,
      body: n.body,
      eventDate: n.event_date || null,
      isPinned: Boolean(n.is_pinned),
      createdAt: n.created_at,
    })),
    polls,
    roster: rosterRows.map((r) => {
      const safeTheme = r.card_theme === 'white' || r.card_theme === 'red' ? r.card_theme : 'black';
      const safeAccent =
        r.accent_color === 'gold' ||
        r.accent_color === 'emerald' ||
        r.accent_color === 'cyan' ||
        r.accent_color === 'violet'
          ? r.accent_color
          : 'red';
      const safeFrame =
        r.avatar_frame === 'accent' || r.avatar_frame === 'gold' || r.avatar_frame === 'glow'
          ? r.avatar_frame
          : 'none';
      return {
        memberId: r.id,
        fullName: r.youtube_channel_title || r.full_name,
        photoUrl: r.youtube_channel_avatar || r.photo_url,
        gamingHandle: r.show_handle_public === 0 ? '' : r.gaming_handle || '',
        favoriteGame: r.show_game_public === 0 ? '' : r.favorite_game || '',
        squadTag: r.squad_tag || '',
        bio: r.bio || '',
        cardTheme: safeTheme,
        accentColor: safeAccent,
        avatarFrame: safeFrame,
        youtubeChannelId: r.youtube_channel_id || '',
        youtubeChannelTitle: r.youtube_channel_title || '',
        youtubeChannelHandle: r.youtube_channel_handle || '',
        youtubeChannelAvatar: r.youtube_channel_avatar || '',
        youtubeChannelUrl: r.youtube_channel_url || '',
        youtubeSubscriberCount: Number(r.youtube_subscriber_count || 0),
        points: Number(r.points || 0),
        streamsAttended: Number(r.streams_attended || 0),
        rankTier: computeRankTier(Number(r.points || 0)).name,
      };
    }),
  });
});

// Member Poll Vote
app.post('/api/community/polls/:pollId/vote', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  if (user.status !== 'approved') {
    res.status(403).json({ error: 'Only registered and approved members can vote in community polls.' });
    return;
  }

  const pollId = Number(req.params.pollId);
  const optionIndex = Number(req.body?.optionIndex);
  if (!Number.isInteger(pollId) || pollId <= 0 || !Number.isInteger(optionIndex) || optionIndex < 0) {
    res.status(400).json({ error: 'Invalid poll or option.' });
    return;
  }

  const poll = db.prepare('SELECT * FROM community_polls WHERE id = ?').get(pollId) as any;
  if (!poll) {
    res.status(404).json({ error: 'Poll not found.' });
    return;
  }
  if (!poll.is_open) {
    res.status(400).json({ error: 'Voting is closed for this poll.' });
    return;
  }

  let labels: string[] = [];
  try {
    labels = JSON.parse(poll.options_json);
  } catch {
    labels = [];
  }
  if (optionIndex >= labels.length) {
    res.status(400).json({ error: 'Selected poll option does not exist.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO community_poll_votes (poll_id, user_id, option_index, voted_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(poll_id, user_id) DO UPDATE SET option_index = excluded.option_index, voted_at = excluded.voted_at
  `).run(pollId, user.id, optionIndex, now);

  res.json({ ok: true, optionIndex, message: 'Your vote has been recorded!' });
});

// Authenticated user session profile
app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: formatUserPublic(req.user!) });
});

// Sync YouTube Channel from authenticated Google OAuth access token
app.post('/api/auth/youtube-sync', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const accessToken = typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
  if (!accessToken) {
    res.status(400).json({ error: 'Google OAuth access token is required to fetch your YouTube channel.' });
    return;
  }

  try {
    const ytRes = await fetch(
      'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true',
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!ytRes.ok) {
      let reason = '';
      try {
        const errJson = (await ytRes.json()) as any;
        reason = String(
          errJson?.error?.errors?.[0]?.reason ||
            errJson?.error?.details?.[0]?.reason ||
            errJson?.error?.status ||
            ''
        );
      } catch {
        reason = '';
      }

      const isApiDisabled =
        reason === 'accessNotConfigured' || reason === 'SERVICE_DISABLED' || ytRes.status === 403;
      res.json({
        connected: false,
        message: isApiDisabled
          ? 'Google YouTube OAuth requires YouTube Data API v3 to be enabled in the Firebase project. You can link your YouTube channel immediately below using your @handle or URL.'
          : 'Unable to read your YouTube channel from Google OAuth. Please link your YouTube channel using your @handle or URL below.',
        user: formatUserPublic(user),
      });
      return;
    }

    const ytData = (await ytRes.json()) as {
      items?: Array<{
        id: string;
        snippet?: {
          title?: string;
          customUrl?: string;
          thumbnails?: {
            high?: { url?: string };
            medium?: { url?: string };
            default?: { url?: string };
          };
        };
        statistics?: {
          subscriberCount?: string;
        };
      }>;
    };

    const channel = ytData.items?.[0];
    if (!channel) {
      res.json({
        connected: false,
        noChannel: true,
        message: 'No YouTube channel was found on this Google account.',
        user: formatUserPublic(user),
      });
      return;
    }

    const channelId = String(channel.id || '').slice(0, 128);
    const channelTitle = String(channel.snippet?.title || user.full_name).trim().slice(0, 120);
    const rawHandle = String(channel.snippet?.customUrl || '').trim();
    const channelHandle = rawHandle
      ? (rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`).slice(0, 64)
      : '';
    const channelAvatar = String(
      channel.snippet?.thumbnails?.high?.url ||
        channel.snippet?.thumbnails?.medium?.url ||
        channel.snippet?.thumbnails?.default?.url ||
        user.photo_url ||
        ''
    ).slice(0, 1024);
    const channelUrl = channelHandle
      ? `https://www.youtube.com/${channelHandle}`
      : `https://www.youtube.com/channel/${channelId}`;
    const subscriberCount = Number.parseInt(channel.statistics?.subscriberCount || '0', 10) || 0;
    const now = new Date().toISOString();

    const dupChannel = db
      .prepare(`
        SELECT id FROM users
        WHERE id != ? AND (
          (youtube_channel_id != '' AND LOWER(youtube_channel_id) = LOWER(?))
          OR (? != '' AND youtube_channel_handle != '' AND LOWER(youtube_channel_handle) = LOWER(?))
        )
      `)
      .get(user.id, channelId, channelHandle, channelHandle);
    if (dupChannel) {
      res.status(409).json({
        connected: false,
        error: 'This YouTube channel is already connected to another account.',
        user: formatUserPublic(user),
      });
      return;
    }

    const nextFullName = ensureUniqueFullName(channelTitle || user.full_name, user.email, user.id);

    db.prepare(`
      UPDATE users
      SET full_name = ?,
          photo_url = CASE WHEN ? != '' THEN ? ELSE photo_url END,
          youtube_channel_id = ?,
          youtube_channel_title = ?,
          youtube_channel_handle = ?,
          youtube_channel_avatar = ?,
          youtube_channel_url = ?,
          youtube_subscriber_count = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      nextFullName,
      channelAvatar,
      channelAvatar,
      channelId,
      channelTitle,
      channelHandle,
      channelAvatar,
      channelUrl,
      subscriberCount,
      now,
      user.id
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as DbUser;
    res.json({
      connected: true,
      message: `Connected YouTube channel ${channelTitle}${channelHandle ? ` (${channelHandle})` : ''}.`,
      user: formatUserPublic(updated),
    });
  } catch (err) {
    console.error('YouTube sync error:', err);
    res.status(500).json({
      connected: false,
      error: 'Failed to connect YouTube channel from Google account.',
      user: formatUserPublic(user),
    });
  }
});

// Connect/link a member's YouTube channel by @handle, URL, or UC... Channel ID
app.post('/api/auth/youtube-link', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const rawInput = typeof req.body?.channel === 'string' ? req.body.channel.trim() : '';
  if (!rawInput) {
    res.status(400).json({ error: 'Please enter your YouTube @handle, channel URL, or Channel ID.' });
    return;
  }

  let channelIdQuery = '';
  let handleQuery = '';

  const directChannelMatch = rawInput.match(/^(UC[A-Za-z0-9_-]{18,32})$/);
  const urlChannelMatch = rawInput.match(
    /^https?:\/\/(?:www\.|m\.)?youtube\.com\/channel\/(UC[A-Za-z0-9_-]{18,32})(?:[/?#].*)?$/i
  );
  const urlHandleMatch = rawInput.match(
    /^https?:\/\/(?:www\.|m\.)?youtube\.com\/@([A-Za-z0-9_.-]{2,64})(?:[/?#].*)?$/i
  );
  const directHandleMatch = rawInput.match(/^@?([A-Za-z0-9_.-]{2,64})$/);

  if (directChannelMatch) {
    channelIdQuery = directChannelMatch[1];
  } else if (urlChannelMatch) {
    channelIdQuery = urlChannelMatch[1];
  } else if (urlHandleMatch) {
    handleQuery = urlHandleMatch[1];
  } else if (directHandleMatch) {
    handleQuery = directHandleMatch[1];
  } else {
    res.status(400).json({
      error: 'Enter a valid YouTube @handle (e.g. @SodaCraftTamil), channel URL, or UC... Channel ID.',
    });
    return;
  }

  try {
    let channelId = channelIdQuery;
    let channelHandle = handleQuery ? `@${handleQuery}` : '';
    let channelTitle = '';
    let channelAvatar = '';
    let subscriberCount = 0;

    const apiKey = (process.env.YOUTUBE_API_KEY || '').trim();
    if (apiKey) {
      const apiUrl = channelIdQuery
        ? `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${encodeURIComponent(
            channelIdQuery
          )}&key=${encodeURIComponent(apiKey)}`
        : `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&forHandle=${encodeURIComponent(
            handleQuery
          )}&key=${encodeURIComponent(apiKey)}`;

      const apiRes = await fetch(apiUrl);
      if (apiRes.ok) {
        const apiData = (await apiRes.json()) as any;
        const item = apiData?.items?.[0];
        if (item) {
          channelId = String(item.id || channelId).slice(0, 128);
          channelTitle = String(item.snippet?.title || '').trim().slice(0, 120);
          const customUrl = String(item.snippet?.customUrl || '').trim();
          if (customUrl) {
            channelHandle = (customUrl.startsWith('@') ? customUrl : `@${customUrl}`).slice(0, 64);
          }
          channelAvatar = String(
            item.snippet?.thumbnails?.high?.url ||
              item.snippet?.thumbnails?.medium?.url ||
              item.snippet?.thumbnails?.default?.url ||
              ''
          ).slice(0, 1024);
          subscriberCount = Number.parseInt(item.statistics?.subscriberCount || '0', 10) || 0;
        }
      }
    }

    if (!channelTitle) {
      const targetUrl = channelIdQuery
        ? `https://www.youtube.com/channel/${encodeURIComponent(channelIdQuery)}`
        : `https://www.youtube.com/@${encodeURIComponent(handleQuery)}`;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const pageRes = await fetch(targetUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; SodaCraftTamilPortal/1.0)',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
      clearTimeout(timer);

      if (!pageRes.ok) {
        res.status(404).json({
          error: 'YouTube channel was not found. Double-check the @handle, URL, or Channel ID.',
        });
        return;
      }

      const html = await pageRes.text();
      const titleMatch =
        html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i) ||
        html.match(/<meta\s+content=["']([^"']+)["']\s+property=["']og:title["']/i);
      const imageMatch =
        html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i) ||
        html.match(/<meta\s+content=["']([^"']+)["']\s+property=["']og:image["']/i);
      const canonicalMatch = html.match(
        /<link\s+rel=["']canonical["']\s+href=["']https:\/\/www\.youtube\.com\/channel\/(UC[A-Za-z0-9_-]{18,32})["']/i
      );
      const externalIdMatch = html.match(/"externalId":"(UC[A-Za-z0-9_-]{18,32})"/);

      if (titleMatch?.[1]) {
        channelTitle = titleMatch[1]
          .replace(/&amp;/g, '&')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/\s*-\s*YouTube$/i, '')
          .trim()
          .slice(0, 120);
      }
      if (!channelId) {
        channelId = (canonicalMatch?.[1] || externalIdMatch?.[1] || '').slice(0, 128);
      }
      const rawImg = imageMatch?.[1]?.trim() || '';
      if (rawImg && /^https:\/\/yt3\.(googleusercontent\.com|ggpht\.com)\//.test(rawImg)) {
        channelAvatar = rawImg.slice(0, 1024);
      }
    }

    if (!channelTitle && !channelId) {
      res.status(404).json({
        error: 'Could not verify that YouTube channel. Please check the @handle or Channel ID.',
      });
      return;
    }

    const finalTitle = channelTitle || channelHandle || channelId;
    const finalId = channelId || `yt:${channelHandle.replace(/^@/, '').toLowerCase()}`;
    const channelUrl = channelHandle
      ? `https://www.youtube.com/${channelHandle}`
      : `https://www.youtube.com/channel/${finalId}`;
    const now = new Date().toISOString();

    const dupChannel = db
      .prepare(`
        SELECT id FROM users
        WHERE id != ? AND (
          (youtube_channel_id != '' AND LOWER(youtube_channel_id) = LOWER(?))
          OR (? != '' AND youtube_channel_handle != '' AND LOWER(youtube_channel_handle) = LOWER(?))
        )
      `)
      .get(user.id, finalId, channelHandle, channelHandle);
    if (dupChannel) {
      res.status(409).json({
        error: 'This YouTube channel is already linked to another member account. Duplicate accounts for the same channel are not allowed.',
      });
      return;
    }

    const dupSameName = db
      .prepare('SELECT id FROM users WHERE id != ? AND (LOWER(full_name) = LOWER(?) OR (youtube_channel_title != \'\' AND LOWER(youtube_channel_title) = LOWER(?)))')
      .get(user.id, finalTitle, finalTitle);
    if (dupSameName && !channelHandle) {
      res.status(409).json({
        error: 'An account with this exact channel name already exists.',
      });
      return;
    }

    const uniqueFullName = ensureUniqueFullName(
      dupSameName && channelHandle ? `${finalTitle} (${channelHandle})` : finalTitle,
      user.email,
      user.id
    );

    db.prepare(`
      UPDATE users
      SET full_name = ?,
          photo_url = CASE WHEN ? != '' THEN ? ELSE photo_url END,
          youtube_channel_id = ?,
          youtube_channel_title = ?,
          youtube_channel_handle = ?,
          youtube_channel_avatar = ?,
          youtube_channel_url = ?,
          youtube_subscriber_count = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      uniqueFullName,
      channelAvatar,
      channelAvatar,
      finalId,
      uniqueFullName,
      channelHandle,
      channelAvatar,
      channelUrl,
      subscriberCount,
      now,
      user.id
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as DbUser;
    res.json({
      connected: true,
      message: `Connected YouTube channel ${finalTitle}${channelHandle ? ` (${channelHandle})` : ''}.`,
      user: formatUserPublic(updated),
    });
  } catch (err) {
    console.error('YouTube handle link error:', err);
    res.status(500).json({ error: 'Unable to look up YouTube channel right now.' });
  }
});

// Customize authenticated member's own profile
app.patch('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const body = req.body || {};

  const rawFullName = typeof body.fullName === 'string' ? body.fullName.trim() : user.full_name;
  if (!rawFullName || rawFullName.length < 2 || rawFullName.length > 100) {
    res.status(400).json({ error: 'Display Name must be between 2 and 100 characters.' });
    return;
  }

  if (isFullNameTaken(rawFullName, user.id)) {
    res.status(409).json({
      error: 'Display Name is already taken by another account (case-insensitive check). Please choose a unique name.',
    });
    return;
  }

  let nextPhotoUrl = user.photo_url;
  if (typeof body.photoUrl === 'string') {
    const cleanedUrl = body.photoUrl.trim();
    if (cleanedUrl === '') {
      nextPhotoUrl = '';
    } else {
      const safeImage = isAllowedImageUrl(cleanedUrl);
      if (!safeImage) {
        res.status(400).json({
          error: 'Avatar must be a locally uploaded image or a valid HTTPS image URL (max 1024 chars).',
        });
        return;
      }
      nextPhotoUrl = safeImage;
    }
  }

  let nextGamingHandle = user.gaming_handle || '';
  if (typeof body.gamingHandle === 'string') {
    const cleanedHandle = body.gamingHandle.trim();
    if (cleanedHandle.length > 40) {
      res.status(400).json({ error: 'Gaming handle must be 40 characters or fewer.' });
      return;
    }
    if (cleanedHandle && !/^[A-Za-z0-9_.\-@ ]{1,40}$/.test(cleanedHandle)) {
      res.status(400).json({
        error: 'Gaming handle can only include letters, numbers, spaces, @, ., -, and _.',
      });
      return;
    }
    nextGamingHandle = cleanedHandle;
  }

  if (nextGamingHandle) {
    const dupHandle = db
      .prepare('SELECT id FROM users WHERE LOWER(gaming_handle) = LOWER(?) AND id != ?')
      .get(nextGamingHandle, user.id);
    if (dupHandle) {
      res.status(409).json({
        error: 'Gaming handle is already taken by another member (case-insensitive check: SodaCraftTamil / sodacrafttamil are identical).',
      });
      return;
    }
  }

  let nextBio = user.bio || '';
  if (typeof body.bio === 'string') {
    const cleanedBio = body.bio.trim();
    if (cleanedBio.length > 160) {
      res.status(400).json({ error: 'Community bio must be 160 characters or fewer.' });
      return;
    }
    nextBio = cleanedBio;
  }

  let nextFavoriteGame = user.favorite_game || '';
  if (typeof body.favoriteGame === 'string') {
    const cleanedGame = body.favoriteGame.trim();
    if (cleanedGame.length > 40) {
      res.status(400).json({ error: 'Favorite game must be 40 characters or fewer.' });
      return;
    }
    nextFavoriteGame = cleanedGame;
  }

  let nextSquadTag = user.squad_tag || '';
  if (typeof body.squadTag === 'string') {
    const cleanedTag = body.squadTag.trim();
    if (cleanedTag.length > 24) {
      res.status(400).json({ error: 'Squad role tag must be 24 characters or fewer.' });
      return;
    }
    nextSquadTag = cleanedTag;
  }

  let nextDiscordTag = user.discord_tag || '';
  if (typeof body.discordTag === 'string') {
    const cleanedDiscord = body.discordTag.trim();
    if (cleanedDiscord.length > 40) {
      res.status(400).json({ error: 'Discord username must be 40 characters or fewer.' });
      return;
    }
    nextDiscordTag = cleanedDiscord;
  }

  let nextCardTheme = user.card_theme || 'black';
  if (typeof body.cardTheme === 'string') {
    if (body.cardTheme !== 'white' && body.cardTheme !== 'black' && body.cardTheme !== 'red') {
      res.status(400).json({ error: 'Invalid profile card theme selected.' });
      return;
    }
    nextCardTheme = body.cardTheme;
  }

  let nextAccentColor = user.accent_color || 'red';
  if (typeof body.accentColor === 'string') {
    if (
      body.accentColor !== 'red' &&
      body.accentColor !== 'gold' &&
      body.accentColor !== 'emerald' &&
      body.accentColor !== 'cyan' &&
      body.accentColor !== 'violet'
    ) {
      res.status(400).json({ error: 'Invalid accent color selected.' });
      return;
    }
    nextAccentColor = body.accentColor;
  }

  let nextAvatarFrame = user.avatar_frame || 'none';
  if (typeof body.avatarFrame === 'string') {
    if (
      body.avatarFrame !== 'none' &&
      body.avatarFrame !== 'accent' &&
      body.avatarFrame !== 'gold' &&
      body.avatarFrame !== 'glow'
    ) {
      res.status(400).json({ error: 'Invalid avatar frame style selected.' });
      return;
    }
    nextAvatarFrame = body.avatarFrame;
  }

  const nextShowHandlePublic =
    typeof body.showHandlePublic === 'boolean'
      ? body.showHandlePublic
        ? 1
        : 0
      : user.show_handle_public ?? 1;
  const nextShowGamePublic =
    typeof body.showGamePublic === 'boolean'
      ? body.showGamePublic
        ? 1
        : 0
      : user.show_game_public ?? 1;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE users
    SET full_name = ?,
        photo_url = ?,
        gaming_handle = ?,
        bio = ?,
        favorite_game = ?,
        squad_tag = ?,
        discord_tag = ?,
        card_theme = ?,
        accent_color = ?,
        avatar_frame = ?,
        show_handle_public = ?,
        show_game_public = ?,
        updated_at = ?
    WHERE id = ?
  `).run(
    rawFullName,
    nextPhotoUrl,
    nextGamingHandle,
    nextBio,
    nextFavoriteGame,
    nextSquadTag,
    nextDiscordTag,
    nextCardTheme,
    nextAccentColor,
    nextAvatarFrame,
    nextShowHandlePublic,
    nextShowGamePublic,
    now,
    user.id
  );

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as DbUser;
  res.json({
    user: formatUserPublic(updated),
    message: 'Profile customization saved.',
  });
});

// User self-delete account
app.delete('/api/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  db.transaction(() => {
    db.prepare('DELETE FROM attendance_records WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM community_poll_votes WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    writeAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: 'SELF_DELETE_ACCOUNT',
      targetType: 'user',
      targetId: user.id,
      details: `User self-deleted account ${user.email}`,
    });
  })();
  res.json({ ok: true });
});

// User dashboard stats & recent activity
app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const totalStreamsRow = db.prepare('SELECT COUNT(*) as count FROM livestreams').get() as { count: number };
  const attendedRows = db
    .prepare(`
      SELECT a.id, a.video_id, a.points_awarded, a.source, a.marked_at,
             l.title, l.started_at, l.youtube_url, l.thumbnail_url
      FROM attendance_records a
      INNER JOIN livestreams l ON l.video_id = a.video_id
      WHERE a.user_id = ?
      ORDER BY a.marked_at DESC
    `)
    .all(user.id) as any[];

  const totalAttended = attendedRows.length;
  const totalStreams = totalStreamsRow.count;
  const attendancePercentage = totalStreams > 0 ? Math.min(100, Math.round((totalAttended / totalStreams) * 100)) : 0;
  const streak = calculateStreak(user.id);

  const active = getActiveStreamFromDb();
  let alreadyMarkedCurrent = false;
  if (active) {
    const check = db
      .prepare('SELECT id FROM attendance_records WHERE user_id = ? AND video_id = ?')
      .get(user.id, active.videoId);
    alreadyMarkedCurrent = Boolean(check);
  }

  res.json({
    user: formatUserPublic(user),
    stats: {
      totalAttended,
      totalPoints: user.points,
      streak,
      attendancePercentage,
    },
    rankTier: computeRankTier(user.points),
    achievements: computeAchievements(user, totalAttended, streak),
    alreadyMarkedCurrent,
    recentActivity: attendedRows.slice(0, 10).map((r) => ({
      id: r.id,
      videoId: r.video_id,
      title: r.title,
      streamDate: r.started_at,
      markedAt: r.marked_at,
      pointsAwarded: r.points_awarded,
      source: r.source,
      youtubeUrl: r.youtube_url,
      thumbnailUrl: r.thumbnail_url,
    })),
  });
});

// Personal attendance history + CSV download
app.get('/api/attendance/history', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const search = String(req.query.search || '').trim().toLowerCase();
  const from = String(req.query.from || '').trim();
  const to = String(req.query.to || '').trim();
  const sort = String(req.query.sort || 'newest').toLowerCase();
  const format = String(req.query.format || 'json').toLowerCase();

  let orderBy = 'a.marked_at DESC';
  if (sort === 'oldest') orderBy = 'a.marked_at ASC';
  if (sort === 'title') orderBy = 'l.title ASC';

  const rows = db
    .prepare(`
      SELECT a.id, a.video_id, a.points_awarded, a.source, a.marked_at,
             l.title, l.started_at, l.youtube_url
      FROM attendance_records a
      INNER JOIN livestreams l ON l.video_id = a.video_id
      WHERE a.user_id = ?
      ORDER BY ${orderBy}
    `)
    .all(user.id) as any[];

  const filtered = rows.filter((r) => {
    if (search && !String(r.title).toLowerCase().includes(search)) return false;
    const dateKey = String(r.started_at || r.marked_at).slice(0, 10);
    if (from && dateKey < from) return false;
    if (to && dateKey > to) return false;
    return true;
  });

  if (format === 'csv') {
    const header = ['Serial No', 'Livestream Title', 'Livestream Date', 'Attendance Timestamp', 'Points', 'Status'];
    const lines = [header.map(escapeCsvCell).join(',')];
    filtered.forEach((r, idx) => {
      lines.push(
        [
          idx + 1,
          r.title,
          String(r.started_at).slice(0, 10),
          r.marked_at,
          r.points_awarded,
          'Verified Present',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sodacrafttamil-attendance-report.csv"');
    res.send(lines.join('\n'));
    return;
  }

  res.json({
    records: filtered.map((r, idx) => ({
      serialNumber: idx + 1,
      id: r.id,
      videoId: r.video_id,
      title: r.title,
      streamDate: r.started_at,
      markedAt: r.marked_at,
      pointsAwarded: r.points_awarded,
      source: r.source,
      status: 'Verified Present',
      youtubeUrl: r.youtube_url,
    })),
  });
});

// Mark Attendance during active livestream (strictly validated on server)
app.post('/api/attendance/mark', attendanceRateLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  if (user.status === 'suspended') {
    res.status(403).json({ error: 'Your account is suspended. Please contact an administrator.' });
    return;
  }
  if (user.status !== 'approved') {
    res.status(403).json({ error: 'Only registered and approved members can mark attendance.' });
    return;
  }

  const submittedCode = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!submittedCode || submittedCode.length < 3 || submittedCode.length > 64) {
    res.status(400).json({ error: 'Please enter a valid attendance code.' });
    return;
  }

  // Always verify livestream status server-side
  const poll = await pollYouTubeLiveStatus(false);
  const liveStream = poll.liveStream;
  if (!liveStream || liveStream.status !== 'live') {
    res.status(400).json({ error: 'NO ACTIVE LIVESTREAM. Attendance can only be marked while SodaCraftTamil is live.' });
    return;
  }
  if (!liveStream.attendanceOpen) {
    res.status(400).json({ error: 'Attendance is currently closed for this livestream.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM attendance_records WHERE user_id = ? AND video_id = ?')
    .get(user.id, liveStream.videoId);
  if (existing) {
    res.status(409).json({ error: 'You have already marked attendance for this livestream.' });
    return;
  }

  const codeRow = db
    .prepare('SELECT * FROM attendance_codes WHERE video_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1')
    .get(liveStream.videoId) as
    | { id: number; code_salt: string; code_hash: string; expires_at: string }
    | undefined;

  if (!codeRow) {
    res.status(400).json({ error: 'No active attendance code has been opened for this livestream.' });
    return;
  }

  const now = new Date();
  if (!verifyAttendanceCode(submittedCode, codeRow.code_salt, codeRow.code_hash)) {
    res.status(400).json({ error: 'Invalid attendance code. Please check the code announced on stream.' });
    return;
  }

  const pointsToAward = Math.max(1, Number(getSetting('points_per_attendance', '10')) || 10);
  const serverTimestamp = now.toISOString();

  const beforeAttendedCount = (
    db.prepare('SELECT COUNT(*) as c FROM attendance_records WHERE user_id = ?').get(user.id) as { c: number }
  ).c;
  const beforeStreak = calculateStreak(user.id);
  const beforeBadges = computeAchievements(user, beforeAttendedCount, beforeStreak);
  const unlockedBeforeIds = new Set(beforeBadges.filter((b) => b.unlocked).map((b) => b.id));

  const tx = db.transaction(() => {
    db.prepare(`
      INSERT INTO attendance_records (user_id, video_id, points_awarded, source, marked_at, ip_address)
      VALUES (?, ?, ?, 'code', ?, ?)
    `).run(user.id, liveStream.videoId, pointsToAward, serverTimestamp, req.ip || '');

    db.prepare('UPDATE users SET points = points + ?, updated_at = ? WHERE id = ?').run(
      pointsToAward,
      serverTimestamp,
      user.id
    );
  });

  try {
    tx();
  } catch (err: any) {
    if (String(err?.message || '').includes('UNIQUE')) {
      res.status(409).json({ error: 'You have already marked attendance for this livestream.' });
      return;
    }
    throw err;
  }

  const updatedUser = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id) as DbUser;
  const afterAttendedCount = beforeAttendedCount + 1;
  const afterStreak = calculateStreak(user.id);
  const afterBadges = computeAchievements(updatedUser, afterAttendedCount, afterStreak);
  const newlyUnlockedBadges = afterBadges.filter((b) => b.unlocked && !unlockedBeforeIds.has(b.id));

  res.status(201).json({
    message: 'Congratulations! Your Attendance Has Been Successfully Marked.',
    markedAt: serverTimestamp,
    pointsAwarded: pointsToAward,
    totalPoints: updatedUser.points,
    videoId: liveStream.videoId,
    newlyUnlockedBadges,
  });
});

// Live Chat !present Attendance Handler (Sync via Live Chat by User Type !present - Mark Attendance Single Time Only, Spam = Silent Ignore)
app.post('/api/live/chat-command', async (req: Request, res) => {
  const { channelUsername, email, message } = req.body || {};
  const chatText = String(message || '').trim().toLowerCase();
  if (!chatText.includes('!present')) {
    res.json({ handled: false });
    return;
  }

  const activeStream = getActiveStreamFromDb();
  if (!activeStream || !activeStream.attendanceOpen) {
    res.json({ handled: true, success: false, reason: 'No active livestream attendance open' });
    return;
  }

  let user: DbUser | undefined;
  if (email && typeof email === 'string') {
    user = db.prepare('SELECT * FROM users WHERE LOWER(email) = ?').get(email.trim().toLowerCase()) as DbUser | undefined;
  }
  if (!user && channelUsername && typeof channelUsername === 'string') {
    const cleanHandle = channelUsername.trim().replace(/^@/, '');
    user = db.prepare('SELECT * FROM users WHERE LOWER(gaming_handle) = ? OR LOWER(full_name) = ?')
      .get(cleanHandle.toLowerCase(), cleanHandle.toLowerCase()) as DbUser | undefined;
  }

  if (!user || user.status !== 'approved') {
    // Silent ignore for unapproved or unknown users
    res.json({ handled: true, success: false, reason: 'User not found or unapproved' });
    return;
  }

  const existing = db.prepare('SELECT id FROM attendance_records WHERE user_id = ? AND video_id = ?').get(user.id, activeStream.videoId);
  if (existing) {
    // Already marked attendance: SILENT IGNORE (no error or message sent)
    res.json({ handled: true, success: true, alreadyMarked: true });
    return;
  }

  const points = Math.max(1, Number(getSetting('points_per_attendance', '10')) || 10);
  const now = new Date().toISOString();

  try {
    db.transaction(() => {
      db.prepare(`
        INSERT INTO attendance_records (user_id, video_id, points_awarded, source, marked_at, ip_address)
        VALUES (?, ?, ?, 'chat', ?, 'live-chat-sync')
      `).run(user.id, activeStream.videoId, points, now);

      db.prepare('UPDATE users SET points = points + ?, updated_at = ? WHERE id = ?').run(points, now, user.id);
    })();
    res.json({ handled: true, success: true, pointsAwarded: points });
  } catch {
    // Silent ignore on duplicate or race condition
    res.json({ handled: true, success: true, alreadyMarked: true });
  }
});

// ========================
// ADMIN PROTECTED ROUTES
// ========================

app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req, res) => {
  const totalUsers = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  const pendingUsers = (db.prepare("SELECT COUNT(*) as c FROM users WHERE status = 'pending'").get() as { c: number }).c;
  const totalLivestreams = (db.prepare('SELECT COUNT(*) as c FROM livestreams').get() as { c: number }).c;
  const totalAttendance = (db.prepare('SELECT COUNT(*) as c FROM attendance_records').get() as { c: number }).c;

  const activeStream = getActiveStreamFromDb();
  let currentAttendanceCount = 0;
  let activeCodeMeta: { codeHint: string; expiresAt: string | null; isActive: boolean } | null = null;

  if (activeStream) {
    currentAttendanceCount = (
      db.prepare('SELECT COUNT(*) as c FROM attendance_records WHERE video_id = ?').get(activeStream.videoId) as { c: number }
    ).c;
    const codeRow = db
      .prepare('SELECT code_hint, is_active FROM attendance_codes WHERE video_id = ? AND is_active = 1 ORDER BY id DESC LIMIT 1')
      .get(activeStream.videoId) as { code_hint: string; is_active: number } | undefined;
    if (codeRow) {
      activeCodeMeta = {
        codeHint: codeRow.code_hint,
        expiresAt: null,
        isActive: Boolean(codeRow.is_active),
      };
    }
  }

  const recentRegistrations = db
    .prepare("SELECT * FROM users WHERE status != 'unregistered' ORDER BY COALESCE(registered_at, created_at) DESC LIMIT 8")
    .all() as DbUser[];

  const recentStreamRows = db
    .prepare(`
      SELECT l.*, COUNT(a.id) as attendance_count
      FROM livestreams l
      LEFT JOIN attendance_records a ON a.video_id = l.video_id
      GROUP BY l.video_id
      ORDER BY l.started_at DESC
      LIMIT 10
    `)
    .all() as any[];

  const recentAttendanceRows = db
    .prepare(`
      SELECT a.id, a.user_id, a.video_id, a.points_awarded, a.source, a.marked_at,
             u.full_name, u.email, u.register_number, u.roll_number,
             u.youtube_channel_title, u.youtube_channel_handle,
             l.title as stream_title, l.started_at as stream_date
      FROM attendance_records a
      INNER JOIN users u ON u.id = a.user_id
      INNER JOIN livestreams l ON l.video_id = a.video_id
      ORDER BY a.marked_at DESC
      LIMIT 12
    `)
    .all() as any[];

  res.json({
    stats: {
      totalUsers,
      pendingUsers,
      totalLivestreams,
      totalAttendance,
      currentAttendanceCount,
    },
    activeStream,
    activeCodeMeta,
    recentRegistrations: recentRegistrations.map(formatUserPublic),
    recentLivestreams: recentStreamRows.map((s) => ({
      videoId: s.video_id,
      title: s.title,
      thumbnailUrl: s.thumbnail_url,
      channelId: s.channel_id,
      channelName: s.channel_name,
      channelLogo: s.channel_logo,
      youtubeUrl: s.youtube_url,
      startedAt: s.started_at,
      endedAt: s.ended_at,
      status: s.status,
      attendanceOpen: Boolean(s.attendance_open),
      concurrentViewers: s.concurrent_viewers || 0,
      attendanceCount: s.attendance_count || 0,
    })),
    recentAttendance: recentAttendanceRows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      videoId: r.video_id,
      fullName: r.full_name,
      email: r.email,
      registerNumber: r.register_number,
      rollNumber: r.roll_number,
      youtubeChannelTitle: r.youtube_channel_title || null,
      youtubeChannelHandle: r.youtube_channel_handle || null,
      streamTitle: r.stream_title,
      streamDate: r.stream_date,
      pointsAwarded: r.points_awarded,
      source: r.source,
      markedAt: r.marked_at,
    })),
    integrations: {
      youtubeConfigured: isYouTubeConfigured(),
      discordConfigured: isDiscordConfigured(),
    },
  });
});

app.get('/api/admin/users', requireAuth, requireAdmin, (req, res) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || 'all').toLowerCase();

  const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all() as DbUser[];
  const filtered = rows.filter((u) => {
    if (statusFilter !== 'all' && u.status !== statusFilter) return false;
    if (!search) return true;
    return (
      u.full_name.toLowerCase().includes(search) ||
      u.email.toLowerCase().includes(search) ||
      (u.roll_number || '').toLowerCase().includes(search) ||
      (u.register_number || '').toLowerCase().includes(search) ||
      (u.youtube_channel_title || '').toLowerCase().includes(search) ||
      (u.youtube_channel_handle || '').toLowerCase().includes(search)
    );
  });

  res.json({ users: filtered.map(formatUserPublic) });
});

app.patch('/api/admin/users/:userId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.user!;
  const targetId = req.params.userId;
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as DbUser | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const { fullName, registerNumber, rollNumber, status, role } = req.body || {};
  const nextFullName = typeof fullName === 'string' && fullName.trim() ? fullName.trim().slice(0, 100) : target.full_name;

  let nextReg = target.register_number;
  let nextRoll = target.roll_number;

  if (registerNumber !== undefined) {
    const trimmedReg = typeof registerNumber === 'string' ? registerNumber.trim() : '';
    if (!trimmedReg) {
      nextReg = null;
    } else {
      const cleaned = trimmedReg.toUpperCase();
      if (!/^[A-Z0-9_.-]{1,32}$/.test(cleaned)) {
        res.status(400).json({ error: 'Register Number must be 1-32 characters (letters, numbers, hyphens, underscores, dots).' });
        return;
      }
      nextReg = cleaned;
    }
  }
  if (rollNumber !== undefined) {
    const trimmedRoll = typeof rollNumber === 'string' ? rollNumber.trim() : '';
    if (!trimmedRoll) {
      nextRoll = null;
    } else {
      const cleaned = trimmedRoll.toUpperCase();
      if (!/^[A-Z0-9_.-]{1,32}$/.test(cleaned)) {
        res.status(400).json({ error: 'Roll Number must be 1-32 characters (letters, numbers, hyphens, underscores, dots).' });
        return;
      }
      nextRoll = cleaned;
    }
  }

  const allowedStatuses = new Set(['unregistered', 'pending', 'approved', 'rejected', 'suspended']);
  const nextStatus = typeof status === 'string' && allowedStatuses.has(status) ? status : target.status;

  const allowedRoles = new Set(['member', 'admin']);
  const nextRole = typeof role === 'string' && allowedRoles.has(role) ? role : target.role;

  const dupFullName = db
    .prepare('SELECT id FROM users WHERE LOWER(full_name) = LOWER(?) AND id != ?')
    .get(nextFullName, targetId);
  if (dupFullName) {
    res.status(409).json({ error: 'Display Name already belongs to another member.' });
    return;
  }

  if (nextReg) {
    const dup = db
      .prepare('SELECT id FROM users WHERE UPPER(register_number) = ? AND id != ?')
      .get(nextReg, targetId);
    if (dup) {
      res.status(409).json({ error: 'Register Number already belongs to another member.' });
      return;
    }
  }
  if (nextRoll) {
    const dup = db
      .prepare('SELECT id FROM users WHERE UPPER(roll_number) = ? AND id != ?')
      .get(nextRoll, targetId);
    if (dup) {
      res.status(409).json({ error: 'Roll Number already belongs to another member.' });
      return;
    }
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE users
    SET full_name = ?, register_number = ?, roll_number = ?, status = ?, role = ?, updated_at = ?
    WHERE id = ?
  `).run(nextFullName, nextReg, nextRoll, nextStatus, nextRole, now, targetId);

  writeAuditLog({
    actorId: admin.id,
    actorEmail: admin.email,
    action: 'UPDATE_USER',
    targetType: 'user',
    targetId,
    details: `Status=${nextStatus}, Role=${nextRole}, Reg=${nextReg || '-'}, Roll=${nextRoll || '-'}`,
  });

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as DbUser;
  res.json({ user: formatUserPublic(updated) });
});

// Admin delete user account
app.delete('/api/admin/users/:userId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const admin = req.user!;
  const targetId = req.params.userId;
  if (targetId === admin.id) {
    res.status(400).json({ error: 'Cannot delete your own administrator account.' });
    return;
  }
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as DbUser | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  db.transaction(() => {
    db.prepare('DELETE FROM attendance_records WHERE user_id = ?').run(targetId);
    db.prepare('DELETE FROM community_poll_votes WHERE user_id = ?').run(targetId);
    db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
    writeAuditLog({
      actorId: admin.id,
      actorEmail: admin.email,
      action: 'DELETE_USER',
      targetType: 'user',
      targetId,
      details: `Deleted user ${target.full_name} (${target.email})`,
    });
  })();

  res.json({ ok: true });
});

// End an active livestream session
app.post('/api/admin/livestreams/:videoId/end', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const { videoId } = req.params;
  const stream = db.prepare('SELECT * FROM livestreams WHERE video_id = ?').get(videoId) as any;
  if (!stream) {
    res.status(404).json({ error: 'Livestream not found.' });
    return;
  }

  const nowIso = new Date().toISOString();
  db.transaction(() => {
    db.prepare("UPDATE livestreams SET status = 'ended', ended_at = ?, attendance_open = 0 WHERE video_id = ?").run(
      nowIso,
      videoId
    );
    db.prepare('UPDATE attendance_codes SET is_active = 0 WHERE video_id = ?').run(videoId);
  })();

  clearYouTubeCache();
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'END_LIVESTREAM_SESSION',
    targetType: 'livestream',
    targetId: videoId,
    details: `Ended livestream "${stream.title}"`,
  });

  res.json({ ok: true });
});

// Delete a single livestream session and recompute affected users' points
app.delete('/api/admin/livestreams/:videoId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const { videoId } = req.params;
  const stream = db.prepare('SELECT * FROM livestreams WHERE video_id = ?').get(videoId) as any;
  if (!stream) {
    res.status(404).json({ error: 'Livestream not found.' });
    return;
  }

  const now = new Date().toISOString();
  let removedAttendance = 0;

  db.transaction(() => {
    const affectedUsers = db
      .prepare('SELECT DISTINCT user_id FROM attendance_records WHERE video_id = ?')
      .all(videoId) as { user_id: string }[];

    const countRow = db
      .prepare('SELECT COUNT(*) as c FROM attendance_records WHERE video_id = ?')
      .get(videoId) as { c: number };
    removedAttendance = countRow.c;

    db.prepare('DELETE FROM attendance_records WHERE video_id = ?').run(videoId);
    db.prepare('DELETE FROM attendance_codes WHERE video_id = ?').run(videoId);
    db.prepare('DELETE FROM livestreams WHERE video_id = ?').run(videoId);

    const recomputeStmt = db.prepare(`
      UPDATE users
      SET points = COALESCE((SELECT SUM(points_awarded) FROM attendance_records WHERE user_id = users.id), 0),
          updated_at = ?
      WHERE id = ?
    `);
    for (const u of affectedUsers) {
      recomputeStmt.run(now, u.user_id);
    }

    writeAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'DELETE_LIVESTREAM_SESSION',
      targetType: 'livestream',
      targetId: videoId,
      details: `Deleted livestream "${stream.title}" and ${removedAttendance} attendance record(s)`,
    });
  })();

  clearYouTubeCache();
  res.json({ ok: true, removedAttendance });
});

// Bulk delete ended (or all) livestream history
app.delete('/api/admin/livestreams', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const scope = String(req.query.scope || 'ended').toLowerCase() === 'all' ? 'all' : 'ended';
  const now = new Date().toISOString();
  let deletedCount = 0;

  db.transaction(() => {
    const whereClause = scope === 'all' ? '' : "WHERE status = 'ended'";
    const targetStreams = db
      .prepare(`SELECT video_id FROM livestreams ${whereClause}`)
      .all() as { video_id: string }[];
    deletedCount = targetStreams.length;

    if (deletedCount > 0) {
      if (scope === 'all') {
        db.prepare('DELETE FROM attendance_records').run();
        db.prepare('DELETE FROM attendance_codes').run();
        db.prepare('DELETE FROM livestreams').run();
      } else {
        db.prepare("DELETE FROM attendance_records WHERE video_id IN (SELECT video_id FROM livestreams WHERE status = 'ended')").run();
        db.prepare("DELETE FROM attendance_codes WHERE video_id IN (SELECT video_id FROM livestreams WHERE status = 'ended')").run();
        db.prepare("DELETE FROM livestreams WHERE status = 'ended'").run();
      }

      db.prepare(`
        UPDATE users
        SET points = COALESCE((SELECT SUM(points_awarded) FROM attendance_records WHERE user_id = users.id), 0),
            updated_at = ?
      `).run(now);
    }

    writeAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'CLEAR_LIVESTREAM_HISTORY',
      targetType: 'livestream',
      targetId: scope,
      details: `Cleared ${deletedCount} ${scope === 'all' ? '' : 'ended '}livestream session(s)`,
    });
  })();

  clearYouTubeCache();
  res.json({ ok: true, deletedCount });
});

// Force YouTube poll
app.post('/api/admin/livestreams/refresh', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
  clearYouTubeCache();
  const poll = await pollYouTubeLiveStatus(true);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'REFRESH_YOUTUBE_LIVE',
    targetType: 'youtube',
    targetId: poll.channelInfo.channelId || poll.channelInfo.channelHandle,
    details: poll.liveStream ? `Detected live: ${poll.liveStream.videoId}` : 'No active livestream detected',
  });
  res.json(poll);
});

// Open / Close attendance on an active livestream
app.post('/api/admin/livestreams/:videoId/attendance-toggle', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const { videoId } = req.params;
  const open = Boolean(req.body?.open);
  const stream = db.prepare('SELECT * FROM livestreams WHERE video_id = ?').get(videoId) as any;
  if (!stream) {
    res.status(404).json({ error: 'Livestream not found.' });
    return;
  }
  if (open && stream.status !== 'live') {
    res.status(400).json({ error: 'Cannot open attendance for an ended livestream.' });
    return;
  }

  db.prepare('UPDATE livestreams SET attendance_open = ? WHERE video_id = ?').run(open ? 1 : 0, videoId);
  if (!open) {
    db.prepare('UPDATE attendance_codes SET is_active = 0 WHERE video_id = ?').run(videoId);
  }

  clearYouTubeCache();
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: open ? 'OPEN_ATTENDANCE' : 'CLOSE_ATTENDANCE',
    targetType: 'livestream',
    targetId: videoId,
    details: `${open ? 'Opened' : 'Closed'} attendance for ${stream.title}`,
  });

  res.json({ attendanceOpen: open });
});

// Generate / set hashed attendance code (valid until livestream ends) and DM admin
app.post('/api/admin/livestreams/:videoId/code', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
  const { videoId } = req.params;
  const stream = db.prepare('SELECT * FROM livestreams WHERE video_id = ?').get(videoId) as any;
  if (!stream) {
    res.status(404).json({ error: 'Livestream not found.' });
    return;
  }
  if (stream.status !== 'live') {
    res.status(400).json({ error: 'Cannot generate an attendance code for an ended livestream.' });
    return;
  }

  const customCode = typeof req.body?.customCode === 'string' ? req.body.customCode.trim().toUpperCase() : '';
  const autoOpen = req.body?.openAttendance !== false;

  const issued = issueLiveAttendanceCode({
    videoId,
    createdBy: req.user!.email,
    customCode,
    openAttendance: autoOpen,
  });

  clearYouTubeCache();
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'GENERATE_ATTENDANCE_CODE',
    targetType: 'livestream',
    targetId: videoId,
    details: `Generated code (${issued.codeHint}) valid until livestream ends`,
  });

  let discordResult: DiscordSendResult = { sent: false };
  if (autoOpen && getSetting('discord_dm_code_on_live', 'true') === 'true') {
    discordResult = await sendLiveCodeDm(
      { title: stream.title, youtubeUrl: stream.youtube_url },
      issued.code,
      PUBLIC_APP_URL
    );
    if (discordResult.sent) {
      db.prepare('UPDATE livestreams SET discord_live_notified = 1 WHERE video_id = ?').run(videoId);
    }
  }

  res.status(201).json({
    code: issued.code,
    codeHint: issued.codeHint,
    expiresAt: null,
    attendanceOpen: autoOpen ? true : Boolean(stream.attendance_open),
    discordResult,
  });
});

// Send final attendance summary to admin Discord DM
app.post('/api/admin/livestreams/:videoId/discord-summary', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
  const { videoId } = req.params;
  const stream = db.prepare('SELECT * FROM livestreams WHERE video_id = ?').get(videoId) as any;
  if (!stream) {
    res.status(404).json({ error: 'Livestream not found.' });
    return;
  }

  const attendees = db
    .prepare(`
      SELECT u.full_name
      FROM attendance_records a
      INNER JOIN users u ON u.id = a.user_id
      WHERE a.video_id = ?
      ORDER BY a.marked_at ASC
    `)
    .all(videoId) as { full_name: string }[];

  const result = await sendAttendanceSummaryDm(
    { title: stream.title, youtubeUrl: stream.youtube_url },
    attendees.length,
    attendees.map((a) => a.full_name)
  );

  if (result.sent) {
    db.prepare('UPDATE livestreams SET discord_summary_sent = 1 WHERE video_id = ?').run(videoId);
    writeAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'SEND_DISCORD_DM_SUMMARY',
      targetType: 'livestream',
      targetId: videoId,
      details: `Sent attendance summary (${attendees.length} attendees) via Discord DM`,
    });
  }

  res.json(result);
});

// Admin attendance records list & CSV export
app.get('/api/admin/attendance', requireAuth, requireAdmin, (req, res) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const videoId = String(req.query.videoId || 'all');
  const format = String(req.query.format || 'json').toLowerCase();

  const rows = db
    .prepare(`
      SELECT a.id, a.user_id, a.video_id, a.points_awarded, a.source, a.marked_at,
             u.full_name, u.email, u.register_number, u.roll_number,
             u.youtube_channel_title, u.youtube_channel_handle,
             l.title as stream_title, l.started_at as stream_date
      FROM attendance_records a
      INNER JOIN users u ON u.id = a.user_id
      INNER JOIN livestreams l ON l.video_id = a.video_id
      ORDER BY a.marked_at DESC
    `)
    .all() as any[];

  const filtered = rows.filter((r) => {
    if (videoId !== 'all' && r.video_id !== videoId) return false;
    if (!search) return true;
    return (
      String(r.full_name).toLowerCase().includes(search) ||
      String(r.email).toLowerCase().includes(search) ||
      String(r.roll_number || '').toLowerCase().includes(search) ||
      String(r.register_number || '').toLowerCase().includes(search) ||
      String(r.youtube_channel_title || '').toLowerCase().includes(search) ||
      String(r.youtube_channel_handle || '').toLowerCase().includes(search) ||
      String(r.stream_title).toLowerCase().includes(search)
    );
  });

  if (format === 'csv') {
    const header = [
      'Record ID',
      'Full Name',
      'Roll No',
      'Register Number',
      'Gmail',
      'YouTube Channel',
      'YouTube Handle',
      'Livestream Title',
      'Livestream ID',
      'Points',
      'Source',
      'Marked At',
    ];
    const lines = [header.map(escapeCsvCell).join(',')];
    for (const r of filtered) {
      lines.push(
        [
          r.id,
          r.full_name,
          r.roll_number || '',
          r.register_number || '',
          r.email,
          r.youtube_channel_title || '',
          r.youtube_channel_handle || '',
          r.stream_title,
          r.video_id,
          r.points_awarded,
          r.source,
          r.marked_at,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="sodacrafttamil-admin-attendance.csv"');
    res.send(lines.join('\n'));
    return;
  }

  res.json({
    records: filtered.map((r) => ({
      id: r.id,
      userId: r.user_id,
      videoId: r.video_id,
      fullName: r.full_name,
      email: r.email,
      registerNumber: r.register_number,
      rollNumber: r.roll_number,
      youtubeChannelTitle: r.youtube_channel_title || null,
      youtubeChannelHandle: r.youtube_channel_handle || null,
      streamTitle: r.stream_title,
      streamDate: r.stream_date,
      pointsAwarded: r.points_awarded,
      source: r.source,
      markedAt: r.marked_at,
    })),
  });
});

// Manually add attendance (with audit log)
app.post('/api/admin/attendance/manual', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const { userId, videoId, reason } = req.body || {};
  if (typeof userId !== 'string' || typeof videoId !== 'string' || typeof reason !== 'string' || reason.trim().length < 3) {
    res.status(400).json({ error: 'User, livestream, and a clear audit reason (min 3 chars) are required.' });
    return;
  }

  const targetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as DbUser | undefined;
  const targetStream = db.prepare('SELECT * FROM livestreams WHERE video_id = ?').get(videoId) as any;
  if (!targetUser || !targetStream) {
    res.status(404).json({ error: 'Selected user or livestream was not found.' });
    return;
  }

  const dup = db
    .prepare('SELECT id FROM attendance_records WHERE user_id = ? AND video_id = ?')
    .get(userId, videoId);
  if (dup) {
    res.status(409).json({ error: 'Attendance is already recorded for this user on that livestream.' });
    return;
  }

  const points = Math.max(1, Number(getSetting('points_per_attendance', '10')) || 10);
  const now = new Date().toISOString();

  db.transaction(() => {
    db.prepare(`
      INSERT INTO attendance_records (user_id, video_id, points_awarded, source, marked_at, ip_address)
      VALUES (?, ?, ?, 'manual', ?, 'admin-manual')
    `).run(userId, videoId, points, now);

    db.prepare('UPDATE users SET points = points + ?, updated_at = ? WHERE id = ?').run(points, now, userId);

    writeAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'MANUAL_ADD_ATTENDANCE',
      targetType: 'attendance',
      targetId: `${userId}:${videoId}`,
      details: `Added ${targetUser.full_name} (${targetUser.register_number || targetUser.email}) to "${targetStream.title}". Reason: ${reason.trim()}`,
    });
  })();

  res.status(201).json({ message: 'Manual attendance recorded and logged.' });
});

// Remove invalid attendance record
app.delete('/api/admin/attendance/:recordId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const recordId = Number(req.params.recordId);
  if (!Number.isInteger(recordId) || recordId <= 0) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }

  const record = db.prepare('SELECT * FROM attendance_records WHERE id = ?').get(recordId) as any;
  if (!record) {
    res.status(404).json({ error: 'Attendance record not found.' });
    return;
  }

  const now = new Date().toISOString();
  db.transaction(() => {
    db.prepare('DELETE FROM attendance_records WHERE id = ?').run(recordId);
    db.prepare('UPDATE users SET points = MAX(0, points - ?), updated_at = ? WHERE id = ?').run(
      record.points_awarded,
      now,
      record.user_id
    );
    writeAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'REMOVE_ATTENDANCE',
      targetType: 'attendance',
      targetId: String(recordId),
      details: `Removed attendance record #${recordId} (user=${record.user_id}, video=${record.video_id})`,
    });
  })();

  res.json({ ok: true });
});

// Bulk clear attendance history (all or filtered by videoId)
app.delete('/api/admin/attendance', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const videoId = String(req.query.videoId || 'all').trim();
  const now = new Date().toISOString();
  let deletedCount = 0;

  db.transaction(() => {
    if (videoId && videoId !== 'all') {
      const info = db.prepare('DELETE FROM attendance_records WHERE video_id = ?').run(videoId);
      deletedCount = info.changes;
    } else {
      const info = db.prepare('DELETE FROM attendance_records').run();
      deletedCount = info.changes;
    }

    db.prepare(`
      UPDATE users
      SET points = COALESCE((SELECT SUM(points_awarded) FROM attendance_records WHERE user_id = users.id), 0),
          updated_at = ?
    `).run(now);

    writeAuditLog({
      actorId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'CLEAR_ATTENDANCE_HISTORY',
      targetType: 'attendance',
      targetId: videoId || 'all',
      details: `Cleared ${deletedCount} attendance record(s) (scope=${videoId || 'all'})`,
    });
  })();

  res.json({ ok: true, deletedCount });
});

// Delete Attendance Code
app.delete('/api/admin/attendance-codes/:codeId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const codeId = Number(req.params.codeId);
  if (!Number.isInteger(codeId) || codeId <= 0) {
    res.status(400).json({ error: 'Invalid attendance code ID.' });
    return;
  }
  const codeRow = db.prepare('SELECT * FROM attendance_codes WHERE id = ?').get(codeId) as any;
  if (!codeRow) {
    res.status(404).json({ error: 'Attendance code not found.' });
    return;
  }

  db.prepare('DELETE FROM attendance_codes WHERE id = ?').run(codeId);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'DELETE_ATTENDANCE_CODE',
    targetType: 'attendance_code',
    targetId: String(codeId),
    details: `Deleted attendance code ID ${codeId} for video ${codeRow.video_id}`,
  });
  res.json({ ok: true });
});

// Delete a single Audit Log entry
app.delete('/api/admin/audit-logs/:logId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const logId = Number(req.params.logId);
  if (!Number.isInteger(logId) || logId <= 0) {
    res.status(400).json({ error: 'Invalid audit log ID.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM audit_logs WHERE id = ?').get(logId);
  if (!existing) {
    res.status(404).json({ error: 'Audit log entry not found.' });
    return;
  }
  db.prepare('DELETE FROM audit_logs WHERE id = ?').run(logId);
  res.json({ ok: true });
});

// Clear Audit Logs
app.delete('/api/admin/audit-logs', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM audit_logs').run();
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'CLEAR_AUDIT_LOGS',
    targetType: 'audit_logs',
    targetId: 'all',
    details: 'Cleared all system audit logs',
  });
  res.json({ ok: true });
});

app.get('/api/admin/audit-logs', requireAuth, requireAdmin, (_req, res) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100').all() as any[];
  res.json({
    logs: logs.map((l) => ({
      id: l.id,
      actorEmail: l.actor_email,
      action: l.action,
      targetType: l.target_type,
      targetId: l.target_id,
      details: l.details,
      createdAt: l.created_at,
    })),
  });
});

app.get('/api/admin/settings', requireAuth, requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  res.json({
    settings: map,
    integrations: {
      youtubeConfigured: isYouTubeConfigured(),
      discordConfigured: isDiscordConfigured(),
    },
  });
});

app.put('/api/admin/settings', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
  const allowedKeys = new Set([
    'youtube_channel_handle',
    'youtube_channel_id',
    'discord_admin_user_id',
    'auto_approve_registrations',
    'points_per_attendance',
    'discord_dm_code_on_live',
  ]);

  const incoming = req.body?.settings;
  if (!incoming || typeof incoming !== 'object') {
    res.status(400).json({ error: 'Invalid settings payload.' });
    return;
  }

  const prevHandle = getSetting('youtube_channel_handle', '@SodaCraftTamil');
  const prevChannelId = getSetting('youtube_channel_id', '');

  const changed: string[] = [];
  for (const [key, rawVal] of Object.entries(incoming)) {
    if (!allowedKeys.has(key)) continue;
    const val = String(rawVal ?? '').trim().slice(0, 128);
    setSetting(key, val);
    changed.push(`${key}=${val}`);
  }

  const nextHandle = getSetting('youtube_channel_handle', '@SodaCraftTamil');
  const nextChannelId = getSetting('youtube_channel_id', '');
  if (nextHandle !== prevHandle && nextChannelId === prevChannelId) {
    setSetting('youtube_channel_id', '');
    setSetting('youtube_channel_logo', '');
  }

  clearYouTubeCache();
  await pollYouTubeLiveStatus(true);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'UPDATE_SETTINGS',
    targetType: 'settings',
    targetId: 'system',
    details: changed.join('; ') || 'No changes',
  });

  res.json({ ok: true });
});

app.post('/api/admin/discord/test', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
  const appUrl = PUBLIC_APP_URL;
  const result = await sendDiscordDm(
    `✅ **SodaCraftTamil Discord DM Connected**\nVerified by ${req.user!.full_name}. When a livestream starts, your live attendance code will be DM'd here automatically.\nPortal: ${appUrl}`
  );
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'TEST_DISCORD_DM',
    targetType: 'discord',
    targetId: getSetting('discord_admin_user_id', process.env.DISCORD_ADMIN_USER_ID || ''),
    details: result.sent ? 'Test DM delivered' : `Failed: ${result.reason}`,
  });
  res.json(result);
});

// Admin: Approve all pending users
app.post('/api/admin/users/approve-all', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const now = new Date().toISOString();
  const info = db
    .prepare("UPDATE users SET status = 'approved', updated_at = ? WHERE status = 'pending'")
    .run(now);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'BULK_APPROVE_USERS',
    targetType: 'user',
    targetId: 'pending',
    details: `Approved ${info.changes} pending member(s)`,
  });

  res.json({ approvedCount: info.changes });
});

// Admin: Export connected members as CSV
app.get('/api/admin/users/export', requireAuth, requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all() as DbUser[];
  const header = [
    'Full Name',
    'Roll No',
    'Register Number',
    'Gmail',
    'YouTube Channel',
    'YouTube Handle',
    'Gaming Handle',
    'Favorite Game',
    'Squad Tag',
    'Status',
    'Role',
    'Points',
    'Connected At',
  ];
  const lines = [header.map(escapeCsvCell).join(',')];
  for (const u of rows) {
    lines.push(
      [
        u.full_name,
        u.roll_number || '',
        u.register_number || '',
        u.email,
        u.youtube_channel_title || '',
        u.youtube_channel_handle || '',
        u.gaming_handle || '',
        u.favorite_game || '',
        u.squad_tag || '',
        u.status,
        u.role,
        u.points,
        u.registered_at || u.created_at,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="sodacrafttamil-members.csv"');
  res.send(lines.join('\n'));
});

// Admin: Community Polls management
app.post('/api/admin/community/polls', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  const rawOptions = Array.isArray(req.body?.options) ? req.body.options : [];
  const options = rawOptions
    .map((o: unknown) => (typeof o === 'string' ? o.trim().slice(0, 60) : ''))
    .filter(Boolean)
    .slice(0, 6);

  if (question.length < 5 || question.length > 160) {
    res.status(400).json({ error: 'Poll question must be 5 to 160 characters.' });
    return;
  }
  if (options.length < 2) {
    res.status(400).json({ error: 'Please provide at least 2 poll options.' });
    return;
  }

  const now = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO community_polls (question, options_json, is_open, created_by, created_at)
      VALUES (?, ?, 1, ?, ?)
    `)
    .run(question, JSON.stringify(options), req.user!.email, now);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'CREATE_COMMUNITY_POLL',
    targetType: 'poll',
    targetId: String(info.lastInsertRowid),
    details: question,
  });

  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.patch('/api/admin/community/polls/:pollId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const pollId = Number(req.params.pollId);
  const isOpen = Boolean(req.body?.isOpen);
  if (!Number.isInteger(pollId) || pollId <= 0) {
    res.status(400).json({ error: 'Invalid poll ID.' });
    return;
  }
  db.prepare('UPDATE community_polls SET is_open = ? WHERE id = ?').run(isOpen ? 1 : 0, pollId);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: isOpen ? 'REOPEN_COMMUNITY_POLL' : 'CLOSE_COMMUNITY_POLL',
    targetType: 'poll',
    targetId: String(pollId),
    details: `Set poll #${pollId} isOpen=${isOpen}`,
  });
  res.json({ ok: true, isOpen });
});

app.delete('/api/admin/community/polls/:pollId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const pollId = Number(req.params.pollId);
  if (!Number.isInteger(pollId) || pollId <= 0) {
    res.status(400).json({ error: 'Invalid poll ID.' });
    return;
  }
  db.prepare('DELETE FROM community_polls WHERE id = ?').run(pollId);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'DELETE_COMMUNITY_POLL',
    targetType: 'poll',
    targetId: String(pollId),
    details: `Deleted poll #${pollId}`,
  });
  res.json({ ok: true });
});

app.delete('/api/admin/community/polls', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const scope = String(req.query.scope || 'closed').toLowerCase() === 'all' ? 'all' : 'closed';
  const info =
    scope === 'all'
      ? db.prepare('DELETE FROM community_polls').run()
      : db.prepare('DELETE FROM community_polls WHERE is_open = 0').run();
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'CLEAR_COMMUNITY_POLLS',
    targetType: 'poll',
    targetId: scope,
    details: `Cleared ${info.changes} ${scope} poll(s)`,
  });
  res.json({ ok: true, deletedCount: info.changes });
});

// Admin: Community Notices & Schedule management
app.post('/api/admin/community/notices', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  const bodyText = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  const rawCategory = typeof req.body?.category === 'string' ? req.body.category.trim() : 'Update';
  const category = ['Event', 'Schedule', 'Giveaway', 'Update'].includes(rawCategory) ? rawCategory : 'Update';
  const eventDate =
    typeof req.body?.eventDate === 'string' && req.body.eventDate.trim()
      ? req.body.eventDate.trim().slice(0, 64)
      : null;
  const isPinned = req.body?.isPinned !== false ? 1 : 0;

  if (title.length < 3 || title.length > 120) {
    res.status(400).json({ error: 'Notice title must be 3 to 120 characters.' });
    return;
  }
  if (bodyText.length < 5 || bodyText.length > 400) {
    res.status(400).json({ error: 'Notice details must be 5 to 400 characters.' });
    return;
  }

  const now = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO community_notices (title, category, body, event_date, is_pinned, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(title, category, bodyText, eventDate, isPinned, req.user!.email, now);

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'CREATE_COMMUNITY_NOTICE',
    targetType: 'notice',
    targetId: String(info.lastInsertRowid),
    details: `[${category}] ${title}`,
  });

  res.status(201).json({ id: Number(info.lastInsertRowid), ok: true });
});

app.patch('/api/admin/community/notices/:noticeId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const noticeId = Number(req.params.noticeId);
  if (!Number.isInteger(noticeId) || noticeId <= 0) {
    res.status(400).json({ error: 'Invalid notice ID.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM community_notices WHERE id = ?').get(noticeId) as any;
  if (!existing) {
    res.status(404).json({ error: 'Notice not found.' });
    return;
  }
  const nextPinned = typeof req.body?.isPinned === 'boolean' ? (req.body.isPinned ? 1 : 0) : existing.is_pinned;
  db.prepare('UPDATE community_notices SET is_pinned = ? WHERE id = ?').run(nextPinned, noticeId);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'UPDATE_COMMUNITY_NOTICE',
    targetType: 'notice',
    targetId: String(noticeId),
    details: `Updated notice "${existing.title}" pinned=${Boolean(nextPinned)}`,
  });
  res.json({ ok: true, isPinned: Boolean(nextPinned) });
});

app.delete('/api/admin/community/notices/:noticeId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const noticeId = Number(req.params.noticeId);
  if (!Number.isInteger(noticeId) || noticeId <= 0) {
    res.status(400).json({ error: 'Invalid notice ID.' });
    return;
  }
  db.prepare('DELETE FROM community_notices WHERE id = ?').run(noticeId);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'DELETE_COMMUNITY_NOTICE',
    targetType: 'notice',
    targetId: String(noticeId),
    details: `Deleted notice #${noticeId}`,
  });
  res.json({ ok: true });
});

app.delete('/api/admin/community/notices', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const info = db.prepare('DELETE FROM community_notices').run();
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'CLEAR_COMMUNITY_NOTICES',
    targetType: 'notice',
    targetId: 'all',
    details: `Cleared ${info.changes} community notice(s)`,
  });
  res.json({ ok: true, deletedCount: info.changes });
});

// ========================
// CUSTOM PAGES (ADMIN CREATED)
// ========================

app.get('/api/pages', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM custom_pages WHERE is_published = 1 ORDER BY sort_order ASC, id ASC')
    .all() as any[];
  res.json({ pages: rows.map(formatCustomPage) });
});

app.get('/api/pages/:slug', async (req, res) => {
  const slug = slugifyCustomPage(String(req.params.slug || ''));
  if (!slug) {
    res.status(404).json({ error: 'Page not found.' });
    return;
  }
  const row = db.prepare('SELECT * FROM custom_pages WHERE slug = ?').get(slug) as any;
  if (!row) {
    res.status(404).json({ error: 'Custom page not found.' });
    return;
  }
  if (row.is_published === 0) {
    const uid = await getOptionalAuthUserId(req);
    const viewer = uid ? (db.prepare('SELECT role FROM users WHERE id = ?').get(uid) as { role: string } | undefined) : undefined;
    if (!viewer || viewer.role !== 'admin') {
      res.status(404).json({ error: 'Custom page not found.' });
      return;
    }
  }
  res.json({ page: formatCustomPage(row) });
});

app.get('/api/admin/pages', requireAuth, requireAdmin, (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM custom_pages ORDER BY sort_order ASC, id DESC')
    .all() as any[];
  res.json({ pages: rows.map(formatCustomPage) });
});

app.post('/api/admin/pages', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const body = req.body || {};
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const navLabel =
    typeof body.navLabel === 'string' && body.navLabel.trim()
      ? body.navLabel.trim().slice(0, 32)
      : title.slice(0, 32);
  const rawSlug = typeof body.slug === 'string' && body.slug.trim() ? body.slug : title;
  const slug = slugifyCustomPage(rawSlug);
  const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 220) : '';
  const category = typeof body.category === 'string' && body.category.trim() ? body.category.trim().slice(0, 32) : 'Custom';
  const content = typeof body.content === 'string' ? body.content.trim().slice(0, 12000) : '';
  const ctaLabel = typeof body.ctaLabel === 'string' ? body.ctaLabel.trim().slice(0, 48) : '';
  const ctaUrlRaw = typeof body.ctaUrl === 'string' ? body.ctaUrl.trim().slice(0, 512) : '';

  if (title.length < 2) {
    res.status(400).json({ error: 'Page title must be at least 2 characters.' });
    return;
  }
  if (!slug || slug.length < 2) {
    res.status(400).json({ error: 'Page URL slug must contain at least 2 alphanumeric characters.' });
    return;
  }
  if (content.length < 5) {
    res.status(400).json({ error: 'Page content must be at least 5 characters.' });
    return;
  }

  let coverImageUrl = '';
  if (typeof body.coverImageUrl === 'string' && body.coverImageUrl.trim()) {
    const safeCover = isAllowedImageUrl(body.coverImageUrl);
    if (!safeCover) {
      res.status(400).json({ error: 'Cover image must be a locally uploaded image or HTTPS URL.' });
      return;
    }
    coverImageUrl = safeCover;
  }

  const galleryImages: string[] = [];
  if (Array.isArray(body.galleryImages)) {
    for (const rawImg of body.galleryImages.slice(0, 12)) {
      if (typeof rawImg === 'string' && rawImg.trim()) {
        const safeImg = isAllowedImageUrl(rawImg);
        if (!safeImg) {
          res.status(400).json({ error: 'All gallery images must be locally uploaded images or HTTPS URLs.' });
          return;
        }
        galleryImages.push(safeImg);
      }
    }
  }

  let ctaUrl = '';
  if (ctaUrlRaw) {
    try {
      const parsed = new URL(ctaUrlRaw);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        res.status(400).json({ error: 'Button URL must start with https:// or http://' });
        return;
      }
      ctaUrl = parsed.toString();
    } catch {
      res.status(400).json({ error: 'Please enter a valid CTA button URL.' });
      return;
    }
  }

  const dupSlug = db.prepare('SELECT id FROM custom_pages WHERE slug = ?').get(slug);
  if (dupSlug) {
    res.status(409).json({ error: `A custom page with slug "/${slug}" already exists.` });
    return;
  }

  const isPublished = body.isPublished !== false ? 1 : 0;
  const showInNav = body.showInNav !== false ? 1 : 0;
  const sortOrder = Number.isFinite(Number(body.sortOrder)) ? Math.trunc(Number(body.sortOrder)) : 0;
  const now = new Date().toISOString();

  const info = db
    .prepare(`
      INSERT INTO custom_pages (
        slug, title, subtitle, nav_label, category, cover_image_url, content,
        gallery_images_json, cta_label, cta_url, is_published, show_in_nav, sort_order,
        created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      slug,
      title,
      subtitle,
      navLabel,
      category,
      coverImageUrl,
      content,
      JSON.stringify(galleryImages),
      ctaLabel,
      ctaUrl,
      isPublished,
      showInNav,
      sortOrder,
      req.user!.email,
      now,
      now
    );

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'CREATE_CUSTOM_PAGE',
    targetType: 'custom_page',
    targetId: String(info.lastInsertRowid),
    details: `Created custom page "${title}" (/${slug})`,
  });

  const created = db.prepare('SELECT * FROM custom_pages WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ page: formatCustomPage(created) });
});

app.patch('/api/admin/pages/:pageId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const pageId = Number(req.params.pageId);
  if (!Number.isInteger(pageId) || pageId <= 0) {
    res.status(400).json({ error: 'Invalid page ID.' });
    return;
  }
  const existing = db.prepare('SELECT * FROM custom_pages WHERE id = ?').get(pageId) as any;
  if (!existing) {
    res.status(404).json({ error: 'Custom page not found.' });
    return;
  }

  const body = req.body || {};
  const title = typeof body.title === 'string' && body.title.trim() ? body.title.trim().slice(0, 120) : existing.title;
  const navLabel =
    typeof body.navLabel === 'string' && body.navLabel.trim()
      ? body.navLabel.trim().slice(0, 32)
      : existing.nav_label;
  const slug =
    typeof body.slug === 'string' && body.slug.trim() ? slugifyCustomPage(body.slug) : String(existing.slug);
  const subtitle =
    typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 220) : String(existing.subtitle || '');
  const category =
    typeof body.category === 'string' && body.category.trim()
      ? body.category.trim().slice(0, 32)
      : String(existing.category || 'Custom');
  const content =
    typeof body.content === 'string' && body.content.trim()
      ? body.content.trim().slice(0, 12000)
      : String(existing.content);
  const ctaLabel =
    typeof body.ctaLabel === 'string' ? body.ctaLabel.trim().slice(0, 48) : String(existing.cta_label || '');

  if (!slug || slug.length < 2) {
    res.status(400).json({ error: 'Invalid page slug.' });
    return;
  }
  const dupSlug = db.prepare('SELECT id FROM custom_pages WHERE slug = ? AND id != ?').get(slug, pageId);
  if (dupSlug) {
    res.status(409).json({ error: `Another page already uses slug "/${slug}".` });
    return;
  }

  let coverImageUrl = String(existing.cover_image_url || '');
  if (typeof body.coverImageUrl === 'string') {
    if (!body.coverImageUrl.trim()) {
      coverImageUrl = '';
    } else {
      const safeCover = isAllowedImageUrl(body.coverImageUrl);
      if (!safeCover) {
        res.status(400).json({ error: 'Cover image must be a locally uploaded image or HTTPS URL.' });
        return;
      }
      coverImageUrl = safeCover;
    }
  }

  let galleryJson = String(existing.gallery_images_json || '[]');
  if (Array.isArray(body.galleryImages)) {
    const cleanedGallery: string[] = [];
    for (const rawImg of body.galleryImages.slice(0, 12)) {
      if (typeof rawImg === 'string' && rawImg.trim()) {
        const safeImg = isAllowedImageUrl(rawImg);
        if (!safeImg) {
          res.status(400).json({ error: 'All gallery images must be locally uploaded images or HTTPS URLs.' });
          return;
        }
        cleanedGallery.push(safeImg);
      }
    }
    galleryJson = JSON.stringify(cleanedGallery);
  }

  let ctaUrl = String(existing.cta_url || '');
  if (typeof body.ctaUrl === 'string') {
    const rawCtaUrl = body.ctaUrl.trim().slice(0, 512);
    if (!rawCtaUrl) {
      ctaUrl = '';
    } else {
      try {
        const parsed = new URL(rawCtaUrl);
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
          res.status(400).json({ error: 'Button URL must start with https:// or http://' });
          return;
        }
        ctaUrl = parsed.toString();
      } catch {
        res.status(400).json({ error: 'Please enter a valid CTA button URL.' });
        return;
      }
    }
  }

  const isPublished =
    typeof body.isPublished === 'boolean' ? (body.isPublished ? 1 : 0) : Number(existing.is_published);
  const showInNav = typeof body.showInNav === 'boolean' ? (body.showInNav ? 1 : 0) : Number(existing.show_in_nav);
  const sortOrder =
    body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))
      ? Math.trunc(Number(body.sortOrder))
      : Number(existing.sort_order || 0);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE custom_pages
    SET slug = ?, title = ?, subtitle = ?, nav_label = ?, category = ?, cover_image_url = ?,
        content = ?, gallery_images_json = ?, cta_label = ?, cta_url = ?, is_published = ?,
        show_in_nav = ?, sort_order = ?, updated_at = ?
    WHERE id = ?
  `).run(
    slug,
    title,
    subtitle,
    navLabel,
    category,
    coverImageUrl,
    content,
    galleryJson,
    ctaLabel,
    ctaUrl,
    isPublished,
    showInNav,
    sortOrder,
    now,
    pageId
  );

  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'UPDATE_CUSTOM_PAGE',
    targetType: 'custom_page',
    targetId: String(pageId),
    details: `Updated custom page "${title}" (published=${Boolean(isPublished)})`,
  });

  const updated = db.prepare('SELECT * FROM custom_pages WHERE id = ?').get(pageId);
  res.json({ page: formatCustomPage(updated) });
});

app.delete('/api/admin/pages/:pageId', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const pageId = Number(req.params.pageId);
  if (!Number.isInteger(pageId) || pageId <= 0) {
    res.status(400).json({ error: 'Invalid page ID.' });
    return;
  }
  const existing = db.prepare('SELECT title FROM custom_pages WHERE id = ?').get(pageId) as { title: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Custom page not found.' });
    return;
  }
  db.prepare('DELETE FROM custom_pages WHERE id = ?').run(pageId);
  writeAuditLog({
    actorId: req.user!.id,
    actorEmail: req.user!.email,
    action: 'DELETE_CUSTOM_PAGE',
    targetType: 'custom_page',
    targetId: String(pageId),
    details: `Deleted custom page "${existing.title}"`,
  });
  res.json({ ok: true });
});

// Explicit JSON 404 for unknown API endpoints
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  const PORT = 3000;

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SodaCraftTamil Live Attendance server running on http://0.0.0.0:${PORT}`);
    void pollYouTubeLiveStatus(true);
  });

  // Periodic background YouTube live & upcoming stream polling every 60 seconds when configured
  setInterval(() => {
    if (isYouTubeConfigured()) {
      void pollYouTubeLiveStatus(false);
    }
  }, 60_000);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
