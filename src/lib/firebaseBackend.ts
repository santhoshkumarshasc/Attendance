import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  sanitizeAccentColor,
  sanitizeAnimationOpacity,
  sanitizeAvatarFrame,
  sanitizeAvatarShape,
  sanitizeBannerPreset,
  sanitizeCardAnimation,
  sanitizeCardTheme,
  sanitizeCustomFontName,
  sanitizeExternalUrl,
  sanitizeFontStyle,
  sanitizeNameEffect,
} from './profileStyles';
import type {
  AchievementBadge,
  AdminAttendanceRow,
  AdminOverviewResponse,
  AppUser,
  AttendanceRecord,
  AuditLogEntry,
  BadgeTier,
  ChannelInfo,
  CommunityHubResponse,
  CommunityNotice,
  CommunityPoll,
  CustomBadge,
  CustomBadgeIcon,
  DashboardResponse,
  LeaderboardEntry,
  LiveStatusResponse,
  LiveStream,
  ProfileAccentColor,
  ProfileAnimationType,
  ProfileAvatarFrame,
  ProfileAvatarShape,
  ProfileBannerPreset,
  ProfileCardTheme,
  ProfileFontStyle,
  ProfileNameEffect,
  PublicRosterMember,
  RankTierInfo,
  UserBadgeAward,
  UserRole,
  UserStatus,
  YouTubeDetectionResult,
} from '../types/app';

import { BRAND_LOGO_URL } from './brandAssets';

const DEFAULT_CHANNEL_LOGO = BRAND_LOGO_URL;
export const PRIMARY_ADMIN_EMAIL = 'teamsodacrafttamil@gmail.com';
const BOOTSTRAPPED_ADMIN_EMAILS = new Set([PRIMARY_ADMIN_EMAIL]);

export interface ProfileCustomizationPayload {
  fullName: string;
  photoUrl: string;
  gamingHandle: string;
  bio: string;
  favoriteGame: string;
  squadTag: string;
  discordTag: string;
  cardTheme: ProfileCardTheme;
  accentColor: ProfileAccentColor;
  avatarFrame: ProfileAvatarFrame;
  avatarShape?: ProfileAvatarShape;
  fontStyle?: ProfileFontStyle;
  customFontName?: string;
  bannerUrl?: string;
  bannerPreset?: ProfileBannerPreset;
  cardAnimation?: ProfileAnimationType;
  customAnimationUrl?: string;
  animationOpacity?: number;
  nameEffect?: ProfileNameEffect;
  statusMood?: string;
  showHandlePublic: boolean;
  showGamePublic: boolean;
}

function toIsoString(val: unknown, fallback?: string): string {
  if (!val) return fallback ?? new Date().toISOString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as any).toDate === 'function') {
    return (val as any).toDate().toISOString();
  }
  return fallback ?? new Date().toISOString();
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

type BatchOp = (batch: ReturnType<typeof writeBatch>) => void;

async function commitChunkedOps(ops: BatchOp[], chunkSize = 400): Promise<void> {
  if (ops.length === 0) return;
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + chunkSize);
    for (const op of slice) {
      op(batch);
    }
    await batch.commit();
  }
}

function buildSafeFullName(rawName: string | null | undefined, email: string): string {
  const emailFallback = (email.split('@')[0] || 'Member').trim();
  const candidate = (rawName || '').trim() || emailFallback || 'Member';
  return candidate.slice(0, 120);
}

function formatRollNumber(seq: number): string {
  return `SCT-${String(seq).padStart(3, '0')}`;
}

function formatRegisterNumber(seq: number): string {
  const year = new Date().getFullYear();
  return `REG-${year}-${String(seq).padStart(3, '0')}`;
}

export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const vParam = parsed.searchParams.get('v');
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parsed.hostname.includes('youtu.be') && parts[0] && /^[a-zA-Z0-9_-]{11}$/.test(parts[0])) {
      return parts[0];
    }
    const markerIdx = parts.findIndex((p) => p === 'live' || p === 'embed' || p === 'shorts' || p === 'v');
    if (markerIdx >= 0 && parts[markerIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[markerIdx + 1])) {
      return parts[markerIdx + 1];
    }
  } catch {
    // Fallback regex
  }
  const match = trimmed.match(/(?:v=|youtu\.be\/|\/live\/|\/embed\/)([a-zA-Z0-9_-]{11})/);
  return match ? match[1] : null;
}

export async function sha256Hex(message: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateRandomAttendanceCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `SCT-${suffix}`;
}

function buildCodeHint(code: string): string {
  const clean = code.trim().toUpperCase();
  if (clean.length <= 2) return '***';
  return `${clean.slice(0, 2)}${'*'.repeat(Math.max(2, clean.length - 3))}${clean.slice(-1)}`;
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 72) || `page-${Date.now()}`
  );
}

export function computeRankTier(points: number): RankTierInfo {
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

export function computeAchievements(
  u: Pick<AppUser, 'points' | 'youtubeChannelId' | 'gamingHandle' | 'favoriteGame' | 'bio'>,
  totalAttended: number,
  streak: number
): AchievementBadge[] {
  return [
    {
      id: 'first-stream',
      label: 'First Check-In',
      badgeTitle: 'Rookie Flame',
      tier: 'bronze',
      icon: 'first-stream',
      description: 'Marked attendance on your first livestream',
      unlocked: totalAttended >= 1,
    },
    {
      id: 'regular',
      label: 'Stream Regular',
      badgeTitle: 'Silver Regular',
      tier: 'silver',
      icon: 'regular',
      description: 'Attended 5 or more community livestreams',
      unlocked: totalAttended >= 5,
    },
    {
      id: 'veteran',
      label: 'Stream Veteran',
      badgeTitle: 'Golden Veteran',
      tier: 'gold',
      icon: 'veteran',
      description: 'Attended 10 or more community livestreams',
      unlocked: totalAttended >= 10,
    },
    {
      id: 'streak-3',
      label: 'Hot Streak',
      badgeTitle: 'Streak Igniter',
      tier: 'crimson',
      icon: 'streak-3',
      description: 'Reached a 3-livestream attendance streak',
      unlocked: streak >= 3,
    },
    {
      id: 'streak-7',
      label: 'Unstoppable',
      badgeTitle: 'Unbroken Legend',
      tier: 'gold',
      icon: 'streak-7',
      description: 'Reached a 7-livestream attendance streak',
      unlocked: streak >= 7,
    },
    {
      id: 'centurion',
      label: '100 Points Club',
      badgeTitle: 'Centurion Crest',
      tier: 'emerald',
      icon: 'centurion',
      description: 'Earned 100+ verified attendance points',
      unlocked: u.points >= 100,
    },
    {
      id: 'youtube-connected',
      label: 'YouTube Connected',
      badgeTitle: 'Channel Verified',
      tier: 'crimson',
      icon: 'youtube',
      description: 'Connected your YouTube channel profile',
      unlocked: Boolean(u.youtubeChannelId),
    },
    {
      id: 'styled-profile',
      label: 'Profile Styled',
      badgeTitle: 'Identity Crafter',
      tier: 'silver',
      icon: 'styled',
      description: 'Customized your gaming handle, game, or bio',
      unlocked: Boolean(u.gamingHandle || u.favoriteGame || u.bio),
    },
  ];
}

function mapUserDocToAppUser(uid: string, data: Record<string, any>): AppUser {
  const email = typeof data.email === 'string' ? data.email.toLowerCase().trim() : '';
  const role: UserRole = BOOTSTRAPPED_ADMIN_EMAILS.has(email) ? 'admin' : 'member';
  const status: UserStatus =
    data.status === 'pending' ||
    data.status === 'approved' ||
    data.status === 'rejected' ||
    data.status === 'suspended'
      ? data.status
      : 'approved';

  return {
    id: uid,
    fullName: typeof data.fullName === 'string' && data.fullName ? data.fullName : 'Member',
    email,
    photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : '',
    registerNumber: typeof data.registerNumber === 'string' && data.registerNumber ? data.registerNumber : null,
    rollNumber: typeof data.rollNumber === 'string' && data.rollNumber ? data.rollNumber : null,
    status,
    role,
    points: typeof data.points === 'number' ? data.points : 0,
    bio: typeof data.bio === 'string' ? data.bio : '',
    gamingHandle: typeof data.gamingHandle === 'string' ? data.gamingHandle : '',
    favoriteGame: typeof data.favoriteGame === 'string' ? data.favoriteGame : '',
    squadTag: typeof data.squadTag === 'string' ? data.squadTag : '',
    discordTag: typeof data.discordTag === 'string' ? data.discordTag : '',
    cardTheme: sanitizeCardTheme(data.cardTheme),
    accentColor: sanitizeAccentColor(data.accentColor),
    avatarFrame: sanitizeAvatarFrame(data.avatarFrame),
    avatarShape: sanitizeAvatarShape(data.avatarShape),
    fontStyle: sanitizeFontStyle(data.fontStyle),
    customFontName: sanitizeCustomFontName(data.customFontName),
    bannerUrl: typeof data.bannerUrl === 'string' ? data.bannerUrl : '',
    bannerPreset: sanitizeBannerPreset(data.bannerPreset),
    cardAnimation: sanitizeCardAnimation(data.cardAnimation),
    customAnimationUrl: typeof data.customAnimationUrl === 'string' ? data.customAnimationUrl : '',
    animationOpacity: sanitizeAnimationOpacity(data.animationOpacity),
    nameEffect: sanitizeNameEffect(data.nameEffect),
    statusMood: typeof data.statusMood === 'string' ? data.statusMood : '',
    showHandlePublic: data.showHandlePublic !== false,
    showGamePublic: data.showGamePublic !== false,
    youtubeChannelId: typeof data.youtubeChannelId === 'string' ? data.youtubeChannelId : '',
    youtubeChannelTitle: typeof data.youtubeChannelTitle === 'string' ? data.youtubeChannelTitle : '',
    youtubeChannelHandle: typeof data.youtubeChannelHandle === 'string' ? data.youtubeChannelHandle : '',
    youtubeChannelAvatar: typeof data.youtubeChannelAvatar === 'string' ? data.youtubeChannelAvatar : '',
    youtubeChannelUrl: typeof data.youtubeChannelUrl === 'string' ? data.youtubeChannelUrl : '',
    youtubeSubscriberCount:
      typeof data.youtubeSubscriberCount === 'number' ? data.youtubeSubscriberCount : 0,
    registeredAt:
      typeof data.registeredAt === 'string' && data.registeredAt
        ? data.registeredAt
        : toIsoString(data.createdAt),
    createdAt: toIsoString(data.createdAt),
  };
}

function mapLivestreamDoc(id: string, data: Record<string, any>): LiveStream {
  return {
    videoId: typeof data.videoId === 'string' ? data.videoId : id,
    title: typeof data.title === 'string' ? data.title : 'SodaCraftTamil Livestream',
    thumbnailUrl:
      typeof data.thumbnailUrl === 'string' && data.thumbnailUrl
        ? data.thumbnailUrl
        : `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    channelId: typeof data.channelId === 'string' ? data.channelId : '',
    channelName: typeof data.channelName === 'string' ? data.channelName : 'SodaCraftTamil',
    channelLogo:
      typeof data.channelLogo === 'string' && data.channelLogo ? data.channelLogo : DEFAULT_CHANNEL_LOGO,
    youtubeUrl:
      typeof data.youtubeUrl === 'string' && data.youtubeUrl
        ? data.youtubeUrl
        : `https://www.youtube.com/watch?v=${id}`,
    startedAt: toIsoString(data.startedAt),
    endedAt: typeof data.endedAt === 'string' && data.endedAt ? data.endedAt : null,
    status: data.status === 'live' ? 'live' : 'ended',
    attendanceOpen: Boolean(data.attendanceOpen),
    attendanceCount: typeof data.attendanceCount === 'number' ? data.attendanceCount : 0,
  };
}

function requireSignedInUser() {
  const current = auth.currentUser;
  if (!current || !current.email) {
    throw new Error('Please sign in with Google to continue.');
  }
  return current;
}

async function isCurrentUserAdmin(): Promise<boolean> {
  const current = auth.currentUser;
  if (!current || !current.email || !current.emailVerified) return false;
  return BOOTSTRAPPED_ADMIN_EMAILS.has(current.email.toLowerCase().trim());
}

async function requireAdminActor() {
  const current = requireSignedInUser();
  const ok = await isCurrentUserAdmin();
  if (!ok) {
    throw new Error('Administrator access required.');
  }
  return current;
}

async function writeAuditLog(action: string, targetType: string, targetId: string, details: string) {
  const current = auth.currentUser;
  if (!current?.email) return;
  const numericId = Date.now() * 1000 + Math.floor(Math.random() * 1000);
  const logId = `log_${numericId}`;
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      logId,
      numericId,
      actorEmail: current.email.toLowerCase().slice(0, 254),
      action: action.slice(0, 80),
      targetType: targetType.slice(0, 64),
      targetId: targetId.slice(0, 128),
      details: details.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Audit logging is best-effort and never blocks primary admin action
  }
}

interface GeneralSettingsCache {
  youtubeChannelHandle: string;
  youtubeChannelId: string;
  youtubeChannelName: string;
  youtubeChannelLogo: string;
  pointsPerAttendance: number;
  autoApproveRegistrations: boolean;
}

let cachedGeneralSettings: { data: GeneralSettingsCache; fetchedAt: number } | null = null;
const SETTINGS_CACHE_TTL_MS = 30_000;

interface CachedLiveStreamDoc {
  stream: LiveStream;
  codeHash: string;
  pointsPerAttendance: number;
}

interface CachedRawDoc {
  id: string;
  data: Record<string, any>;
}

let cachedCurrentUser: { uid: string; user: AppUser; fetchedAt: number } | null = null;
let cachedPublicStreams: { items: CachedLiveStreamDoc[]; fetchedAt: number } | null = null;
let cachedPublicMemberCount: { count: number; fetchedAt: number } | null = null;
let cachedYouTubeDetection: { data: YouTubeDetectionResult | null; fetchedAt: number } | null = null;
let cachedPublicProfiles: { docs: CachedRawDoc[]; fetchedAt: number } | null = null;
let cachedPublicNotices: { docs: CachedRawDoc[]; fetchedAt: number } | null = null;
let cachedPublicPolls: { docs: CachedRawDoc[]; fetchedAt: number } | null = null;
let cachedPublicAwards: { map: Map<string, UserBadgeAward[]>; fetchedAt: number } | null = null;
let cachedUserPollVotes: { uid: string; votes: Map<string, number>; fetchedAt: number } | null = null;
let inFlightYouTubeDetection: Promise<YouTubeDetectionResult | null> | null = null;
const autoSyncedYouTubeUids = new Set<string>();
let publicProfilesListenerCount = 0;
let communityListenerCount = 0;

const PUBLIC_COLLECTION_CACHE_TTL_MS = 10_000;
const PUBLIC_AWARDS_CACHE_TTL_MS = 12_000;
const USER_POLL_VOTES_TTL_MS = 15_000;

export function clearClientSessionCaches(): void {
  cachedCurrentUser = null;
  cachedUserPollVotes = null;
}

function setCachedCurrentUser(user: AppUser | null): void {
  if (!user) {
    cachedCurrentUser = null;
    return;
  }
  cachedCurrentUser = { uid: user.id, user, fetchedAt: Date.now() };
}

function patchCachedPublicProfile(uid: string, patch: Record<string, any>): void {
  if (!cachedPublicProfiles) return;
  let found = false;
  const nextDocs = cachedPublicProfiles.docs.map((item) => {
    if (item.id !== uid) return item;
    found = true;
    return { id: item.id, data: { ...item.data, ...patch } };
  });
  if (found) {
    cachedPublicProfiles = { docs: nextDocs, fetchedAt: Date.now() };
  }
}

function invalidatePublicAwardsCache(): void {
  cachedPublicAwards = null;
}

async function getCachedOrFetchPublicProfiles(): Promise<CachedRawDoc[]> {
  if (
    cachedPublicProfiles &&
    (publicProfilesListenerCount > 0 ||
      Date.now() - cachedPublicProfiles.fetchedAt < PUBLIC_COLLECTION_CACHE_TTL_MS)
  ) {
    return cachedPublicProfiles.docs;
  }
  try {
    const snap = await getDocs(query(collection(db, 'public_profiles'), where('isPublic', '==', true)));
    const docs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    const now = Date.now();
    cachedPublicProfiles = { docs, fetchedAt: now };
    cachedPublicMemberCount = { count: docs.length, fetchedAt: now };
    return docs;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'public_profiles');
  }
}

async function getCachedOrFetchPublicNotices(): Promise<CachedRawDoc[]> {
  if (
    cachedPublicNotices &&
    (communityListenerCount > 0 ||
      Date.now() - cachedPublicNotices.fetchedAt < PUBLIC_COLLECTION_CACHE_TTL_MS)
  ) {
    return cachedPublicNotices.docs;
  }
  try {
    const snap = await getDocs(
      query(collection(db, 'community_notices'), where('isPublished', '==', true))
    );
    const docs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    cachedPublicNotices = { docs, fetchedAt: Date.now() };
    return docs;
  } catch {
    return cachedPublicNotices?.docs || [];
  }
}

async function getCachedOrFetchPublicPolls(): Promise<CachedRawDoc[]> {
  if (
    cachedPublicPolls &&
    (communityListenerCount > 0 ||
      Date.now() - cachedPublicPolls.fetchedAt < PUBLIC_COLLECTION_CACHE_TTL_MS)
  ) {
    return cachedPublicPolls.docs;
  }
  try {
    const snap = await getDocs(
      query(collection(db, 'community_polls'), where('isPublished', '==', true))
    );
    const docs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
    cachedPublicPolls = { docs, fetchedAt: Date.now() };
    return docs;
  } catch {
    return cachedPublicPolls?.docs || [];
  }
}

function invalidateSettingsCache() {
  cachedGeneralSettings = null;
}

async function loadGeneralSettings(force = false): Promise<GeneralSettingsCache> {
  if (!force && cachedGeneralSettings && Date.now() - cachedGeneralSettings.fetchedAt < SETTINGS_CACHE_TTL_MS) {
    return cachedGeneralSettings.data;
  }
  const defaults: GeneralSettingsCache = {
    youtubeChannelHandle: '@SodaCraftTamil',
    youtubeChannelId: '',
    youtubeChannelName: 'SodaCraftTamil',
    youtubeChannelLogo: DEFAULT_CHANNEL_LOGO,
    pointsPerAttendance: 10,
    autoApproveRegistrations: true,
  };
  try {
    const snap = await getDoc(doc(db, 'app_settings', 'general'));
    if (!snap.exists()) {
      cachedGeneralSettings = { data: defaults, fetchedAt: Date.now() };
      return defaults;
    }
    const d = snap.data();
    const resolved: GeneralSettingsCache = {
      youtubeChannelHandle:
        typeof d.youtubeChannelHandle === 'string' && d.youtubeChannelHandle
          ? d.youtubeChannelHandle
          : defaults.youtubeChannelHandle,
      youtubeChannelId: typeof d.youtubeChannelId === 'string' ? d.youtubeChannelId : '',
      youtubeChannelName:
        typeof d.youtubeChannelName === 'string' && d.youtubeChannelName
          ? d.youtubeChannelName
          : defaults.youtubeChannelName,
      youtubeChannelLogo:
        typeof d.youtubeChannelLogo === 'string' && d.youtubeChannelLogo
          ? d.youtubeChannelLogo
          : defaults.youtubeChannelLogo,
      pointsPerAttendance:
        typeof d.pointsPerAttendance === 'number' && d.pointsPerAttendance >= 1
          ? Math.min(100, Math.round(d.pointsPerAttendance))
          : 10,
      autoApproveRegistrations: d.autoApproveRegistrations !== false,
    };
    cachedGeneralSettings = { data: resolved, fetchedAt: Date.now() };
    return resolved;
  } catch {
    return cachedGeneralSettings?.data || defaults;
  }
}

async function allocateMemberSequence(): Promise<number> {
  const counterRef = doc(db, 'counters', 'member_sequence');
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      if (!snap.exists()) {
        tx.set(counterRef, {
          nextSequence: 1,
          updatedAt: serverTimestamp(),
        });
        return 1;
      }
      const prev = typeof snap.data().nextSequence === 'number' ? snap.data().nextSequence : 0;
      const next = prev + 1;
      tx.update(counterRef, {
        nextSequence: next,
        updatedAt: serverTimestamp(),
      });
      return next;
    });
  } catch {
    return Math.floor((Date.now() % 900000) + 100);
  }
}

const inFlightUserInit = new Map<string, Promise<AppUser>>();

export function getOrCreateCurrentUser(): Promise<AppUser> {
  const current = requireSignedInUser();
  const uid = current.uid;
  const existingTask = inFlightUserInit.get(uid);
  if (existingTask) {
    return existingTask;
  }

  const task = getOrCreateCurrentUserInternal(current).finally(() => {
    if (inFlightUserInit.get(uid) === task) {
      inFlightUserInit.delete(uid);
    }
  });
  inFlightUserInit.set(uid, task);
  return task;
}

async function getOrCreateCurrentUserInternal(
  current: ReturnType<typeof requireSignedInUser>
): Promise<AppUser> {
  const uid = current.uid;
  const email = current.email!.toLowerCase().slice(0, 254);
  const profileRef = doc(db, 'user_profiles', uid);
  const publicRef = doc(db, 'public_profiles', uid);

  let snap;
  try {
    snap = await getDoc(profileRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `user_profiles/${uid}`);
  }

  const adminStatus = await isCurrentUserAdmin();
  const nowIso = new Date().toISOString();
  const hasValidStatus =
    snap.exists() &&
    typeof snap.data()?.status === 'string' &&
    ['approved', 'pending', 'rejected', 'suspended'].includes(snap.data().status);

  if (!snap.exists() || !hasValidStatus) {
    const existingData = snap.exists() ? snap.data() : null;
    const seq = await allocateMemberSequence();
    const rollNumber =
      typeof existingData?.rollNumber === 'string' && existingData.rollNumber
        ? existingData.rollNumber.slice(0, 32)
        : formatRollNumber(seq);
    const registerNumber =
      typeof existingData?.registerNumber === 'string' && existingData.registerNumber
        ? existingData.registerNumber.slice(0, 32)
        : formatRegisterNumber(seq);
    const fullName =
      typeof existingData?.fullName === 'string' && existingData.fullName.trim()
        ? existingData.fullName.trim().slice(0, 120)
        : buildSafeFullName(current.displayName, email);
    const photoUrl =
      typeof existingData?.photoUrl === 'string' && existingData.photoUrl.trim()
        ? existingData.photoUrl.trim().slice(0, 250000)
        : (current.photoURL || '').trim().slice(0, 1024);

    const role: UserRole = adminStatus ? 'admin' : 'member';
    const status: UserStatus = 'approved';
    const preservedPoints =
      typeof existingData?.points === 'number' && existingData.points >= 0
        ? Math.min(10_000_000, Math.trunc(existingData.points))
        : 0;
    const preservedStreams =
      typeof existingData?.streamsAttended === 'number' && existingData.streamsAttended >= 0
        ? Math.min(100_000, Math.trunc(existingData.streamsAttended))
        : 0;

    const profilePayload = {
      uid,
      fullName,
      email,
      photoUrl,
      rollNumber,
      registerNumber,
      status,
      role,
      points: preservedPoints,
      streamsAttended: preservedStreams,
      lastAttendedVideoId: '',
      bio: '',
      gamingHandle: '',
      favoriteGame: '',
      squadTag: '',
      discordTag: '',
      cardTheme: 'black' as ProfileCardTheme,
      accentColor: 'red' as ProfileAccentColor,
      avatarFrame: 'none' as ProfileAvatarFrame,
      showHandlePublic: true,
      showGamePublic: true,
      youtubeChannelId: '',
      youtubeChannelTitle: '',
      youtubeChannelHandle: '',
      youtubeChannelAvatar: '',
      youtubeChannelUrl: '',
      youtubeSubscriberCount: 0,
      registeredAt: nowIso,
      createdAt:
        existingData?.createdAt instanceof Timestamp ? existingData.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const publicPayload = {
      memberId: uid,
      isPublic: true,
      fullName,
      photoUrl,
      gamingHandle: '',
      favoriteGame: '',
      squadTag: '',
      bio: '',
      cardTheme: 'black' as ProfileCardTheme,
      accentColor: 'red' as ProfileAccentColor,
      avatarFrame: 'none' as ProfileAvatarFrame,
      youtubeChannelId: '',
      youtubeChannelTitle: '',
      youtubeChannelHandle: '',
      youtubeChannelAvatar: '',
      youtubeChannelUrl: '',
      youtubeSubscriberCount: 0,
      points: preservedPoints,
      streamsAttended: preservedStreams,
      lastAttendedVideoId: '',
      recentAttendanceDates: [] as string[],
      status,
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(profileRef, profilePayload);
    } catch {
      // If another tab/listener created the user_profiles document concurrently, read & return it cleanly
      const concurrentSnap = await getDoc(profileRef).catch(() => null);
      if (concurrentSnap?.exists()) {
        const mappedConcurrent = mapUserDocToAppUser(uid, concurrentSnap.data());
        setCachedCurrentUser(mappedConcurrent);
        return mappedConcurrent;
      }
      // Never block member login if profile write is transiently delayed
      const fallbackUser = mapUserDocToAppUser(uid, profilePayload);
      setCachedCurrentUser(fallbackUser);
      return fallbackUser;
    }

    try {
      const existingPublic = await getDoc(publicRef).catch(() => null);
      if (!existingPublic?.exists()) {
        await setDoc(publicRef, publicPayload);
      }
    } catch {
      // Non-fatal: primary user_profiles document is ready; public roster sync self-heals on next read
    }

    const createdUser = mapUserDocToAppUser(uid, profilePayload);
    setCachedCurrentUser(createdUser);
    return createdUser;
  }

  // Ensure public_profiles doc exists for existing users, auto-upgrade legacy 'pending' status, and sync exclusive admin role
  const data = snap.data();
  const nextStatus: UserStatus = data.status === 'pending' ? 'approved' : (data.status || 'approved');
  const expectedRole: UserRole = BOOTSTRAPPED_ADMIN_EMAILS.has(email) ? 'admin' : 'member';
  if (data.status === 'pending' || data.role !== expectedRole) {
    const healPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (data.status === 'pending') healPatch.status = 'approved';
    if (data.role !== expectedRole) healPatch.role = expectedRole;
    void updateDoc(profileRef, healPatch).catch(() => null);
  }

  const publicSnap = await getDoc(publicRef).catch(() => null);
  if (!publicSnap || !publicSnap.exists()) {
    try {
      await setDoc(publicRef, {
        memberId: uid,
        isPublic: true,
        fullName: clampString(data.fullName, 120) || buildSafeFullName(current.displayName, email),
        photoUrl: clampString(data.photoUrl, 250000),
        gamingHandle: data.showHandlePublic === false ? '' : clampString(data.gamingHandle, 64),
        favoriteGame: data.showGamePublic === false ? '' : clampString(data.favoriteGame, 80),
        squadTag: clampString(data.squadTag, 32),
        bio: clampString(data.bio, 300),
        cardTheme: sanitizeCardTheme(data.cardTheme),
        accentColor: sanitizeAccentColor(data.accentColor),
        avatarFrame: sanitizeAvatarFrame(data.avatarFrame),
        avatarShape: sanitizeAvatarShape(data.avatarShape),
        fontStyle: sanitizeFontStyle(data.fontStyle),
        customFontName: sanitizeCustomFontName(data.customFontName),
        bannerUrl: sanitizeExternalUrl(data.bannerUrl, 350000),
        bannerPreset: sanitizeBannerPreset(data.bannerPreset),
        cardAnimation: sanitizeCardAnimation(data.cardAnimation),
        customAnimationUrl: sanitizeExternalUrl(data.customAnimationUrl, 2048),
        animationOpacity: sanitizeAnimationOpacity(data.animationOpacity),
        nameEffect: sanitizeNameEffect(data.nameEffect),
        statusMood: clampString(data.statusMood, 48),
        youtubeChannelId: clampString(data.youtubeChannelId, 128),
        youtubeChannelTitle: clampString(data.youtubeChannelTitle, 120),
        youtubeChannelHandle: clampString(data.youtubeChannelHandle, 80),
        youtubeChannelAvatar: clampString(data.youtubeChannelAvatar, 2048),
        youtubeChannelUrl: clampString(data.youtubeChannelUrl, 512),
        youtubeSubscriberCount:
          typeof data.youtubeSubscriberCount === 'number' && data.youtubeSubscriberCount >= 0
            ? Math.trunc(data.youtubeSubscriberCount)
            : 0,
        points: typeof data.points === 'number' && data.points >= 0 ? Math.trunc(data.points) : 0,
        streamsAttended:
          typeof data.streamsAttended === 'number' && data.streamsAttended >= 0
            ? Math.trunc(data.streamsAttended)
            : 0,
        lastAttendedVideoId: clampString(data.lastAttendedVideoId, 128),
        recentAttendanceDates: [],
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal sync
    }
  } else {
    const pData = publicSnap.data() || {};
    const expectedFullName =
      clampString(data.fullName, 120) || buildSafeFullName(current.displayName, email);
    const expectedPhotoUrl = clampString(data.photoUrl, 250000);
    const expectedYtId = clampString(data.youtubeChannelId, 128);
    const expectedYtTitle = clampString(data.youtubeChannelTitle, 120);
    const expectedYtHandle = clampString(data.youtubeChannelHandle, 80);
    const expectedYtAvatar = clampString(data.youtubeChannelAvatar, 2048);
    const expectedYtUrl = clampString(data.youtubeChannelUrl, 512);
    const expectedYtSubs =
      typeof data.youtubeSubscriberCount === 'number' && data.youtubeSubscriberCount >= 0
        ? Math.trunc(data.youtubeSubscriberCount)
        : 0;
    const privPoints = typeof data.points === 'number' && data.points >= 0 ? Math.trunc(data.points) : 0;
    const pubPoints = typeof pData.points === 'number' && pData.points >= 0 ? Math.trunc(pData.points) : 0;
    const reconciledPoints = Math.max(privPoints, pubPoints);
    const privStreams =
      typeof data.streamsAttended === 'number' && data.streamsAttended >= 0
        ? Math.trunc(data.streamsAttended)
        : 0;
    const pubStreams =
      typeof pData.streamsAttended === 'number' && pData.streamsAttended >= 0
        ? Math.trunc(pData.streamsAttended)
        : 0;
    const reconciledStreams = Math.max(privStreams, pubStreams);

    const needsPublicSync =
      pData.status === 'pending' ||
      pData.fullName !== expectedFullName ||
      (expectedPhotoUrl && pData.photoUrl !== expectedPhotoUrl) ||
      (expectedYtId && pData.youtubeChannelId !== expectedYtId) ||
      (expectedYtTitle && pData.youtubeChannelTitle !== expectedYtTitle) ||
      (expectedYtHandle && pData.youtubeChannelHandle !== expectedYtHandle) ||
      (expectedYtAvatar && pData.youtubeChannelAvatar !== expectedYtAvatar) ||
      (expectedYtUrl && pData.youtubeChannelUrl !== expectedYtUrl) ||
      (expectedYtSubs > 0 && pData.youtubeSubscriberCount !== expectedYtSubs) ||
      pubPoints < reconciledPoints ||
      pubStreams < reconciledStreams;

    if (needsPublicSync) {
      const syncPublicPatch: Record<string, any> = {
        fullName: expectedFullName,
        photoUrl: expectedPhotoUrl || clampString(pData.photoUrl, 250000),
        youtubeChannelId: expectedYtId || clampString(pData.youtubeChannelId, 128),
        youtubeChannelTitle: expectedYtTitle || clampString(pData.youtubeChannelTitle, 120),
        youtubeChannelHandle: expectedYtHandle || clampString(pData.youtubeChannelHandle, 80),
        youtubeChannelAvatar: expectedYtAvatar || clampString(pData.youtubeChannelAvatar, 2048),
        youtubeChannelUrl: expectedYtUrl || clampString(pData.youtubeChannelUrl, 512),
        youtubeSubscriberCount: Math.max(
          expectedYtSubs,
          typeof pData.youtubeSubscriberCount === 'number' ? Math.trunc(pData.youtubeSubscriberCount) : 0
        ),
        points: reconciledPoints,
        streamsAttended: reconciledStreams,
        status: nextStatus,
        updatedAt: serverTimestamp(),
      };
      void updateDoc(publicRef, syncPublicPatch).catch(() => null);
      patchCachedPublicProfile(uid, syncPublicPatch);
    }

    if (privPoints < reconciledPoints || privStreams < reconciledStreams) {
      void updateDoc(profileRef, {
        points: reconciledPoints,
        streamsAttended: reconciledStreams,
        updatedAt: serverTimestamp(),
      }).catch(() => null);
    }
  }

  const mapped = mapUserDocToAppUser(uid, { ...data, status: nextStatus });
  setCachedCurrentUser(mapped);
  return mapped;
}

export async function updateCurrentUserProfile(input: ProfileCustomizationPayload): Promise<{ user: AppUser; message: string }> {
  const current = requireSignedInUser();
  const uid = current.uid;
  const fullName = clampString(input.fullName, 120);
  if (!fullName) {
    throw new Error('Display name cannot be empty.');
  }

  const photoUrl = clampString(input.photoUrl, 250000);
  const gamingHandle = clampString(input.gamingHandle, 64);
  const bio = clampString(input.bio, 300);
  const favoriteGame = clampString(input.favoriteGame, 80);
  const squadTag = clampString(input.squadTag, 32);
  const discordTag = clampString(input.discordTag, 64);
  const cardTheme = sanitizeCardTheme(input.cardTheme);
  const accentColor = sanitizeAccentColor(input.accentColor);
  const avatarFrame = sanitizeAvatarFrame(input.avatarFrame);
  const avatarShape = sanitizeAvatarShape(input.avatarShape);
  const fontStyle = sanitizeFontStyle(input.fontStyle);
  const customFontName = sanitizeCustomFontName(input.customFontName);
  const bannerUrl = sanitizeExternalUrl(input.bannerUrl, 350000);
  const bannerPreset = sanitizeBannerPreset(input.bannerPreset);
  const cardAnimation = sanitizeCardAnimation(input.cardAnimation);
  const customAnimationUrl = sanitizeExternalUrl(input.customAnimationUrl, 2048);
  const animationOpacity = Math.trunc(sanitizeAnimationOpacity(input.animationOpacity));
  const nameEffect = sanitizeNameEffect(input.nameEffect);
  const statusMood = clampString(input.statusMood, 48);
  const showHandlePublic = Boolean(input.showHandlePublic);
  const showGamePublic = Boolean(input.showGamePublic);

  const profileRef = doc(db, 'user_profiles', uid);
  const publicRef = doc(db, 'public_profiles', uid);

  const privatePatch = {
    fullName,
    photoUrl,
    gamingHandle,
    bio,
    favoriteGame,
    squadTag,
    discordTag,
    cardTheme,
    accentColor,
    avatarFrame,
    avatarShape,
    fontStyle,
    customFontName,
    bannerUrl,
    bannerPreset,
    cardAnimation,
    customAnimationUrl,
    animationOpacity,
    nameEffect,
    statusMood,
    showHandlePublic,
    showGamePublic,
    updatedAt: serverTimestamp(),
  };

  const publicFields = {
    fullName,
    photoUrl,
    gamingHandle: showHandlePublic ? gamingHandle : '',
    favoriteGame: showGamePublic ? favoriteGame : '',
    squadTag,
    bio,
    cardTheme,
    accentColor,
    avatarFrame,
    avatarShape,
    fontStyle,
    customFontName,
    bannerUrl,
    bannerPreset,
    cardAnimation,
    customAnimationUrl,
    animationOpacity,
    nameEffect,
    statusMood,
  };

  const publicPatch = {
    ...publicFields,
    updatedAt: serverTimestamp(),
  };

  // Fast path: execute private and public profile updates in parallel (1 single RTT, zero pre-reads)
  let [privRes, pubRes] = await Promise.allSettled([
    updateDoc(profileRef, privatePatch),
    updateDoc(publicRef, publicPatch),
  ]);

  if (privRes.status === 'rejected') {
    // Note: in Firestore, updateDoc on a non-existent doc throws permission-denied rather than not-found.
    // Self-heal by ensuring the user profile exists via getOrCreateCurrentUser(), then retry updateDoc.
    const ensuredUser = await getOrCreateCurrentUser();
    try {
      await updateDoc(profileRef, privatePatch);
    } catch (retryErr) {
      // Fallback: full validated setDoc preserving points, streamsAttended, and role
      try {
        const snap = await getDoc(profileRef).catch(() => null);
        const existingData = snap?.exists() ? snap.data() : null;
        await setDoc(profileRef, {
          uid,
          email: (current.email || ensuredUser.email || '').toLowerCase().slice(0, 254),
          rollNumber: clampString(existingData?.rollNumber ?? ensuredUser.rollNumber ?? '', 32),
          registerNumber: clampString(existingData?.registerNumber ?? ensuredUser.registerNumber ?? '', 32),
          status: 'approved' as UserStatus,
          role: (existingData?.role === 'admin' ? 'admin' : 'member') as UserRole,
          points:
            typeof existingData?.points === 'number' && existingData.points >= 0
              ? Math.trunc(existingData.points)
              : Math.max(0, Math.trunc(ensuredUser.points || 0)),
          streamsAttended:
            typeof existingData?.streamsAttended === 'number' && existingData.streamsAttended >= 0
              ? Math.trunc(existingData.streamsAttended)
              : 0,
          lastAttendedVideoId: clampString(existingData?.lastAttendedVideoId ?? '', 128),
          ...privatePatch,
          youtubeChannelId: clampString(existingData?.youtubeChannelId ?? ensuredUser.youtubeChannelId ?? '', 128),
          youtubeChannelTitle: clampString(existingData?.youtubeChannelTitle ?? ensuredUser.youtubeChannelTitle ?? '', 120),
          youtubeChannelHandle: clampString(existingData?.youtubeChannelHandle ?? ensuredUser.youtubeChannelHandle ?? '', 80),
          youtubeChannelAvatar: clampString(existingData?.youtubeChannelAvatar ?? ensuredUser.youtubeChannelAvatar ?? '', 2048),
          youtubeChannelUrl: clampString(existingData?.youtubeChannelUrl ?? ensuredUser.youtubeChannelUrl ?? '', 512),
          youtubeSubscriberCount:
            typeof existingData?.youtubeSubscriberCount === 'number' && existingData.youtubeSubscriberCount >= 0
              ? Math.trunc(existingData.youtubeSubscriberCount)
              : Math.max(0, Math.trunc(ensuredUser.youtubeSubscriberCount || 0)),
          registeredAt: clampString(existingData?.registeredAt ?? ensuredUser.registeredAt ?? new Date().toISOString(), 64),
          createdAt:
            existingData?.createdAt instanceof Timestamp ? existingData.createdAt : serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        handleFirestoreError(retryErr, OperationType.UPDATE, `user_profiles/${uid}`);
      }
    }
    pubRes = await Promise.allSettled([updateDoc(publicRef, publicPatch)]).then((r) => r[0]);
  }

  // Build updated AppUser immediately from cached state (0 extra Firestore reads!)
  let baseUser: AppUser | null =
    cachedCurrentUser && cachedCurrentUser.uid === uid ? cachedCurrentUser.user : null;
  if (!baseUser) {
    baseUser = await getOrCreateCurrentUser();
  }

  const updatedUser: AppUser = {
    ...baseUser,
    fullName,
    photoUrl,
    gamingHandle,
    bio,
    favoriteGame,
    squadTag,
    discordTag,
    cardTheme,
    accentColor,
    avatarFrame,
    avatarShape,
    fontStyle,
    customFontName,
    bannerUrl,
    bannerPreset,
    cardAnimation,
    customAnimationUrl,
    animationOpacity,
    nameEffect,
    statusMood,
    showHandlePublic,
    showGamePublic,
  };

  setCachedCurrentUser(updatedUser);
  patchCachedPublicProfile(uid, publicFields);

  // If public_profiles update rejected (e.g. doc didn't exist yet), self-heal in the background
  if (pubRes.status === 'rejected') {
    void (async () => {
      const privSnap = await getDoc(profileRef).catch(() => null);
      const privData = privSnap?.exists() ? privSnap.data() : null;
      const safePoints =
        typeof privData?.points === 'number' && privData.points >= 0
          ? Math.trunc(privData.points)
          : Math.max(0, Math.trunc(updatedUser.points || 0));
      const safeStreams =
        typeof privData?.streamsAttended === 'number' && privData.streamsAttended >= 0
          ? Math.trunc(privData.streamsAttended)
          : 0;
      await setDoc(publicRef, {
        memberId: uid,
        isPublic: true,
        ...publicFields,
        youtubeChannelId: clampString(updatedUser.youtubeChannelId, 128),
        youtubeChannelTitle: clampString(updatedUser.youtubeChannelTitle, 120),
        youtubeChannelHandle: clampString(updatedUser.youtubeChannelHandle, 80),
        youtubeChannelAvatar: clampString(updatedUser.youtubeChannelAvatar, 2048),
        youtubeChannelUrl: clampString(updatedUser.youtubeChannelUrl, 512),
        youtubeSubscriberCount: Math.max(0, Math.trunc(updatedUser.youtubeSubscriberCount || 0)),
        points: safePoints,
        streamsAttended: safeStreams,
        lastAttendedVideoId: clampString(privData?.lastAttendedVideoId ?? '', 128),
        recentAttendanceDates: [],
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
    })().catch(() => {
      // Non-fatal background sync
    });
  }

  return { user: updatedUser, message: 'Profile saved to Firebase.' };
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 6000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isRealYouTubeAvatarUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed.startsWith('https://')) return false;
  return (
    trimmed.includes('yt3.googleusercontent.com/') ||
    trimmed.includes('yt3.ggpht.com/') ||
    trimmed.includes('lh3.googleusercontent.com/')
  );
}

interface ResolvedYouTubeProfile {
  channelId: string;
  channelTitle: string;
  handle: string;
  channelUrl: string;
  avatar: string;
  avatarSynced: boolean;
  subscriberCount?: number;
}

async function resolvePublicYouTubeProfile(
  channelInput: string,
  fallbackName: string,
  fallbackAvatar: string
): Promise<ResolvedYouTubeProfile> {
  let raw = channelInput.trim();
  if (!raw) {
    throw new Error('Please enter your YouTube @handle or channel URL.');
  }

  let resolvedTitle = '';

  // Support pasting a YouTube video / live / shorts URL by resolving author via CORS-enabled noembed
  const isVideoUrl =
    /^https?:\/\/(www\.|m\.)?(youtube\.com\/(watch\?|live\/|shorts\/)|youtu\.be\/)/i.test(raw);
  if (isVideoUrl) {
    const embed = await fetchJsonWithTimeout<{ author_name?: string; author_url?: string }>(
      `https://noembed.com/embed?url=${encodeURIComponent(raw)}`
    );
    if (embed?.author_url) {
      raw = embed.author_url.trim();
      if (embed.author_name?.trim()) {
        resolvedTitle = embed.author_name.trim();
      }
    } else {
      throw new Error(
        'Could not read the channel from that video link. Please enter your YouTube @handle or channel URL instead.'
      );
    }
  }

  let handle = '';
  let channelId = '';
  let channelUrl = '';
  let channelTitle = resolvedTitle;
  let avatarLookupKey = '';
  let subscriberCount: number | undefined;

  const cleaned = raw
    .replace(/^https?:\/\/(www\.|m\.)?youtube\.com\//i, '')
    .replace(/\/+$/, '');

  if (/^UC[a-zA-Z0-9_-]{20,}$/.test(cleaned)) {
    channelId = cleaned;
    channelUrl = `https://www.youtube.com/channel/${channelId}`;
    avatarLookupKey = channelId;
  } else if (/^channel\/(UC[a-zA-Z0-9_-]{20,})/i.test(cleaned)) {
    channelId = cleaned.match(/^channel\/(UC[a-zA-Z0-9_-]{20,})/i)![1];
    channelUrl = `https://www.youtube.com/channel/${channelId}`;
    avatarLookupKey = channelId;
  } else {
    const rawHandle = cleaned
      .replace(/^@/, '')
      .replace(/^yt_/i, '')
      .replace(/^(c|user)\//i, '')
      .split(/[/?#]/)[0]
      .trim();
    const safeHandle = rawHandle.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 60);
    if (!safeHandle || safeHandle.length < 2) {
      throw new Error('Please enter a valid YouTube @handle (e.g. @YourChannel) or channel URL.');
    }
    handle = `@${safeHandle}`;
    channelId = `yt_${safeHandle.toLowerCase()}`;
    channelUrl = `https://www.youtube.com/${handle}`;
    if (!channelTitle) {
      channelTitle = safeHandle;
    }
    avatarLookupKey = safeHandle;
  }

  // 1. Primary live lookup via our server/Vercel /api/youtube/detect-live endpoint
  const detectQuery = channelId.startsWith('UC')
    ? `/api/youtube/detect-live?channelId=${encodeURIComponent(channelId)}&force=1`
    : `/api/youtube/detect-live?channel=${encodeURIComponent(handle)}&force=1`;

  const liveDetect = await fetchJsonWithTimeout<YouTubeDetectionResult>(detectQuery, 7000);
  let detectedAvatar = '';

  if (liveDetect?.ok && liveDetect.channel) {
    if (liveDetect.channel.channelId && /^UC[a-zA-Z0-9_-]{20,}$/.test(liveDetect.channel.channelId)) {
      channelId = liveDetect.channel.channelId;
    }
    if (liveDetect.channel.channelName?.trim()) {
      channelTitle = liveDetect.channel.channelName.trim();
    }
    if (liveDetect.channel.channelHandle?.trim()) {
      handle = liveDetect.channel.channelHandle.trim();
    }
    if (liveDetect.channel.channelUrl?.trim()) {
      channelUrl = liveDetect.channel.channelUrl.trim();
    }
    if (isRealYouTubeAvatarUrl(liveDetect.channel.channelLogo)) {
      detectedAvatar = liveDetect.channel.channelLogo.trim();
    }
    if (
      typeof liveDetect.channel.subscriberCount === 'number' &&
      liveDetect.channel.subscriberCount >= 0
    ) {
      subscriberCount = Math.trunc(liveDetect.channel.subscriberCount);
    }
  }

  // 2. Fallback lookup via unavatar.io / rss2json if direct live scrape did not yield avatar or title
  if (!detectedAvatar || !channelTitle) {
    const [unavatarData, rssData] = await Promise.all([
      !detectedAvatar && avatarLookupKey
        ? fetchJsonWithTimeout<{ url?: string }>(
            `https://unavatar.io/youtube/${encodeURIComponent(avatarLookupKey)}?json`
          )
        : Promise.resolve(null),
      channelId.startsWith('UC')
        ? fetchJsonWithTimeout<{ status?: string; feed?: { title?: string; author?: string } }>(
            `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(
              `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`
            )}`
          )
        : Promise.resolve(null),
    ]);

    if (rssData?.status === 'ok' && rssData.feed?.title?.trim()) {
      channelTitle = rssData.feed.title.trim();
    }
    if (!detectedAvatar && isRealYouTubeAvatarUrl(unavatarData?.url)) {
      detectedAvatar = unavatarData!.url!.trim();
    }
  }

  if (!channelTitle) {
    channelTitle = fallbackName || handle.replace(/^@/, '') || channelId;
  }

  const avatarSynced = isRealYouTubeAvatarUrl(detectedAvatar);
  const avatar = avatarSynced ? detectedAvatar : fallbackAvatar;

  return {
    channelId: channelId.slice(0, 128),
    channelTitle: clampString(channelTitle, 120) || 'Member',
    handle: handle.slice(0, 80),
    channelUrl: channelUrl.slice(0, 512),
    avatar: clampString(avatar, 2048),
    avatarSynced,
    subscriberCount,
  };
}

async function selfHealYouTubeProfileDocs(
  uid: string,
  baseUser: AppUser,
  syncedPlain: {
    fullName: string;
    photoUrl: string;
    youtubeChannelId: string;
    youtubeChannelTitle: string;
    youtubeChannelHandle: string;
    youtubeChannelAvatar: string;
    youtubeChannelUrl: string;
    youtubeSubscriberCount: number;
  }
): Promise<void> {
  const current = requireSignedInUser();
  const profileRef = doc(db, 'user_profiles', uid);
  const publicRef = doc(db, 'public_profiles', uid);

  const snap = await getDoc(profileRef).catch(() => null);
  const existingData = snap?.exists() ? snap.data() : null;
  const emailLower = (current.email || baseUser.email || '').toLowerCase().slice(0, 254);
  const safeRole: UserRole = emailLower === PRIMARY_ADMIN_EMAIL ? 'admin' : 'member';
  const safePoints =
    typeof existingData?.points === 'number' && existingData.points >= 0
      ? Math.trunc(existingData.points)
      : Math.max(0, Math.trunc(baseUser.points || 0));
  const safeStreams =
    typeof existingData?.streamsAttended === 'number' && existingData.streamsAttended >= 0
      ? Math.trunc(existingData.streamsAttended)
      : 0;

  await setDoc(profileRef, {
    uid,
    email: emailLower,
    fullName: syncedPlain.fullName,
    photoUrl: syncedPlain.photoUrl,
    rollNumber: clampString(existingData?.rollNumber ?? baseUser.rollNumber ?? '', 32),
    registerNumber: clampString(existingData?.registerNumber ?? baseUser.registerNumber ?? '', 32),
    status: 'approved' as UserStatus,
    role: safeRole,
    points: safePoints,
    streamsAttended: safeStreams,
    lastAttendedVideoId: clampString(existingData?.lastAttendedVideoId ?? '', 128),
    bio: clampString(existingData?.bio ?? baseUser.bio ?? '', 280),
    gamingHandle: clampString(existingData?.gamingHandle ?? baseUser.gamingHandle ?? '', 64),
    favoriteGame: clampString(existingData?.favoriteGame ?? baseUser.favoriteGame ?? '', 64),
    squadTag: clampString(existingData?.squadTag ?? baseUser.squadTag ?? '', 32),
    discordTag: clampString(existingData?.discordTag ?? baseUser.discordTag ?? '', 64),
    cardTheme: sanitizeCardTheme(existingData?.cardTheme ?? baseUser.cardTheme),
    accentColor: sanitizeAccentColor(existingData?.accentColor ?? baseUser.accentColor),
    avatarFrame: sanitizeAvatarFrame(existingData?.avatarFrame ?? baseUser.avatarFrame),
    avatarShape: sanitizeAvatarShape(existingData?.avatarShape ?? baseUser.avatarShape),
    fontStyle: sanitizeFontStyle(existingData?.fontStyle ?? baseUser.fontStyle),
    customFontName: sanitizeCustomFontName(existingData?.customFontName ?? baseUser.customFontName),
    bannerUrl: sanitizeExternalUrl(existingData?.bannerUrl ?? baseUser.bannerUrl, 350000),
    bannerPreset: sanitizeBannerPreset(existingData?.bannerPreset ?? baseUser.bannerPreset),
    cardAnimation: sanitizeCardAnimation(existingData?.cardAnimation ?? baseUser.cardAnimation),
    customAnimationUrl: sanitizeExternalUrl(
      existingData?.customAnimationUrl ?? baseUser.customAnimationUrl,
      2048
    ),
    animationOpacity: Math.trunc(
      sanitizeAnimationOpacity(existingData?.animationOpacity ?? baseUser.animationOpacity)
    ),
    nameEffect: sanitizeNameEffect(existingData?.nameEffect ?? baseUser.nameEffect),
    statusMood: clampString(existingData?.statusMood ?? baseUser.statusMood ?? '', 48),
    showHandlePublic: Boolean(existingData?.showHandlePublic ?? baseUser.showHandlePublic ?? true),
    showGamePublic: Boolean(existingData?.showGamePublic ?? baseUser.showGamePublic ?? true),
    youtubeChannelId: syncedPlain.youtubeChannelId,
    youtubeChannelTitle: syncedPlain.youtubeChannelTitle,
    youtubeChannelHandle: syncedPlain.youtubeChannelHandle,
    youtubeChannelAvatar: syncedPlain.youtubeChannelAvatar,
    youtubeChannelUrl: syncedPlain.youtubeChannelUrl,
    youtubeSubscriberCount: syncedPlain.youtubeSubscriberCount,
    registeredAt: clampString(
      existingData?.registeredAt ?? baseUser.registeredAt ?? new Date().toISOString(),
      64
    ),
    createdAt:
      existingData?.createdAt instanceof Timestamp ? existingData.createdAt : serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await setDoc(publicRef, {
    memberId: uid,
    isPublic: true,
    fullName: syncedPlain.fullName,
    photoUrl: syncedPlain.photoUrl,
    gamingHandle:
      (existingData?.showHandlePublic ?? baseUser.showHandlePublic ?? true)
        ? clampString(existingData?.gamingHandle ?? baseUser.gamingHandle ?? '', 64)
        : '',
    favoriteGame:
      (existingData?.showGamePublic ?? baseUser.showGamePublic ?? true)
        ? clampString(existingData?.favoriteGame ?? baseUser.favoriteGame ?? '', 64)
        : '',
    squadTag: clampString(existingData?.squadTag ?? baseUser.squadTag ?? '', 32),
    bio: clampString(existingData?.bio ?? baseUser.bio ?? '', 280),
    cardTheme: sanitizeCardTheme(existingData?.cardTheme ?? baseUser.cardTheme),
    accentColor: sanitizeAccentColor(existingData?.accentColor ?? baseUser.accentColor),
    avatarFrame: sanitizeAvatarFrame(existingData?.avatarFrame ?? baseUser.avatarFrame),
    avatarShape: sanitizeAvatarShape(existingData?.avatarShape ?? baseUser.avatarShape),
    fontStyle: sanitizeFontStyle(existingData?.fontStyle ?? baseUser.fontStyle),
    customFontName: sanitizeCustomFontName(existingData?.customFontName ?? baseUser.customFontName),
    bannerUrl: sanitizeExternalUrl(existingData?.bannerUrl ?? baseUser.bannerUrl, 350000),
    bannerPreset: sanitizeBannerPreset(existingData?.bannerPreset ?? baseUser.bannerPreset),
    cardAnimation: sanitizeCardAnimation(existingData?.cardAnimation ?? baseUser.cardAnimation),
    customAnimationUrl: sanitizeExternalUrl(
      existingData?.customAnimationUrl ?? baseUser.customAnimationUrl,
      2048
    ),
    animationOpacity: Math.trunc(
      sanitizeAnimationOpacity(existingData?.animationOpacity ?? baseUser.animationOpacity)
    ),
    nameEffect: sanitizeNameEffect(existingData?.nameEffect ?? baseUser.nameEffect),
    statusMood: clampString(existingData?.statusMood ?? baseUser.statusMood ?? '', 48),
    youtubeChannelId: syncedPlain.youtubeChannelId,
    youtubeChannelTitle: syncedPlain.youtubeChannelTitle,
    youtubeChannelHandle: syncedPlain.youtubeChannelHandle,
    youtubeChannelAvatar: syncedPlain.youtubeChannelAvatar,
    youtubeChannelUrl: syncedPlain.youtubeChannelUrl,
    youtubeSubscriberCount: syncedPlain.youtubeSubscriberCount,
    points: safePoints,
    streamsAttended: safeStreams,
    lastAttendedVideoId: clampString(existingData?.lastAttendedVideoId ?? '', 128),
    recentAttendanceDates: [],
    status: 'approved',
    updatedAt: serverTimestamp(),
  }).catch(() => null);
}

export async function linkYouTubeChannelInFirestore(channelInput: string): Promise<{
  connected: boolean;
  message: string;
  user: AppUser;
}> {
  const current = requireSignedInUser();
  const uid = current.uid;
  const existingUser =
    cachedCurrentUser?.uid === uid ? cachedCurrentUser.user : await getOrCreateCurrentUser();

  const fallbackYouTubeAvatar = isRealYouTubeAvatarUrl(existingUser.youtubeChannelAvatar)
    ? existingUser.youtubeChannelAvatar
    : isRealYouTubeAvatarUrl(existingUser.photoUrl)
      ? existingUser.photoUrl
      : (current.photoURL || '').slice(0, 2048);
  const resolved = await resolvePublicYouTubeProfile(
    channelInput,
    existingUser.fullName || current.displayName || 'Member',
    fallbackYouTubeAvatar
  );

  const nextPhotoUrl = resolved.avatarSynced
    ? resolved.avatar
    : clampString(existingUser.photoUrl || resolved.avatar, 250000);

  const nextSubCount =
    typeof resolved.subscriberCount === 'number' && resolved.subscriberCount >= 0
      ? Math.trunc(resolved.subscriberCount)
      : Math.max(0, Math.trunc(existingUser.youtubeSubscriberCount || 0));

  const syncedPlain = {
    fullName: resolved.channelTitle,
    photoUrl: nextPhotoUrl,
    youtubeChannelId: resolved.channelId,
    youtubeChannelTitle: resolved.channelTitle,
    youtubeChannelHandle: resolved.handle,
    youtubeChannelAvatar: resolved.avatar,
    youtubeChannelUrl: resolved.channelUrl,
    youtubeSubscriberCount: nextSubCount,
  };

  const syncedFields = {
    ...syncedPlain,
    updatedAt: serverTimestamp(),
  };

  const [privRes, pubRes] = await Promise.allSettled([
    updateDoc(doc(db, 'user_profiles', uid), syncedFields),
    updateDoc(doc(db, 'public_profiles', uid), syncedFields),
  ]);

  if (privRes.status === 'rejected') {
    try {
      await selfHealYouTubeProfileDocs(uid, existingUser, syncedPlain);
    } catch (healErr) {
      handleFirestoreError(healErr, OperationType.UPDATE, `user_profiles/${uid}`);
    }
  } else if (pubRes.status === 'rejected') {
    void selfHealYouTubeProfileDocs(uid, existingUser, syncedPlain).catch(() => null);
  }

  const updatedUser: AppUser = { ...existingUser, ...syncedPlain };
  setCachedCurrentUser(updatedUser);
  patchCachedPublicProfile(uid, syncedPlain);

  return {
    connected: true,
    message: resolved.avatarSynced
      ? `Synced your profile name & photo from YouTube (${resolved.handle || resolved.channelTitle})!`
      : `Linked YouTube channel ${resolved.handle || resolved.channelTitle} and synced your profile name!`,
    user: updatedUser,
  };
}

export async function syncLinkedYouTubeProfileInFirestore(): Promise<{
  connected: boolean;
  message: string;
  user: AppUser;
}> {
  const current = requireSignedInUser();
  const uid = current.uid;
  const existingUser =
    cachedCurrentUser?.uid === uid ? cachedCurrentUser.user : await getOrCreateCurrentUser();

  if (!existingUser.youtubeChannelId && !existingUser.youtubeChannelHandle) {
    throw new Error('Enter your YouTube @handle or channel URL first to link your profile.');
  }

  const lockedTarget =
    existingUser.youtubeChannelHandle ||
    existingUser.youtubeChannelUrl ||
    existingUser.youtubeChannelId ||
    '';
  const fallbackAvatar = isRealYouTubeAvatarUrl(existingUser.youtubeChannelAvatar)
    ? existingUser.youtubeChannelAvatar
    : isRealYouTubeAvatarUrl(existingUser.photoUrl)
      ? existingUser.photoUrl
      : (current.photoURL || '').slice(0, 2048);

  const resolved = await resolvePublicYouTubeProfile(
    lockedTarget,
    existingUser.youtubeChannelTitle || existingUser.fullName || current.displayName || 'Member',
    fallbackAvatar
  );

  const nextPhotoUrl = resolved.avatarSynced
    ? resolved.avatar
    : clampString(existingUser.photoUrl || resolved.avatar, 250000);

  const nextSubCount =
    typeof resolved.subscriberCount === 'number' && resolved.subscriberCount >= 0
      ? Math.trunc(resolved.subscriberCount)
      : Math.max(0, Math.trunc(existingUser.youtubeSubscriberCount || 0));

  const syncedPlain = {
    fullName: resolved.channelTitle,
    photoUrl: nextPhotoUrl,
    youtubeChannelId: resolved.channelId || existingUser.youtubeChannelId || '',
    youtubeChannelTitle: resolved.channelTitle,
    youtubeChannelHandle: resolved.handle || existingUser.youtubeChannelHandle || '',
    youtubeChannelAvatar: resolved.avatar,
    youtubeChannelUrl: resolved.channelUrl || existingUser.youtubeChannelUrl || '',
    youtubeSubscriberCount: nextSubCount,
  };

  const syncPatch = {
    ...syncedPlain,
    updatedAt: serverTimestamp(),
  };

  const [privRes, pubRes] = await Promise.allSettled([
    updateDoc(doc(db, 'user_profiles', uid), syncPatch),
    updateDoc(doc(db, 'public_profiles', uid), syncPatch),
  ]);

  if (privRes.status === 'rejected') {
    try {
      await selfHealYouTubeProfileDocs(uid, existingUser, syncedPlain);
    } catch (healErr) {
      handleFirestoreError(healErr, OperationType.UPDATE, `user_profiles/${uid}`);
    }
  } else if (pubRes.status === 'rejected') {
    void selfHealYouTubeProfileDocs(uid, existingUser, syncedPlain).catch(() => null);
  }

  const updatedUser: AppUser = { ...existingUser, ...syncedPlain };
  setCachedCurrentUser(updatedUser);
  patchCachedPublicProfile(uid, syncedPlain);

  return {
    connected: true,
    message: resolved.avatarSynced
      ? `Profile photo & name synced from YouTube (${syncedPlain.youtubeChannelHandle || resolved.channelTitle})!`
      : `Profile synced from YouTube (${syncedPlain.youtubeChannelHandle || resolved.channelTitle}).`,
    user: updatedUser,
  };
}

export async function listLivestreams(): Promise<LiveStream[]> {
  try {
    const snap = await getDocs(query(collection(db, 'livestreams'), where('isPublic', '==', true)));
    const mapped: CachedLiveStreamDoc[] = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          stream: mapLivestreamDoc(d.id, data),
          codeHash: typeof data.codeHash === 'string' ? data.codeHash : '',
          pointsPerAttendance:
            typeof data.pointsPerAttendance === 'number' && data.pointsPerAttendance >= 1
              ? Math.min(100, Math.trunc(data.pointsPerAttendance))
              : 10,
        };
      })
      .sort((a, b) => new Date(b.stream.startedAt).getTime() - new Date(a.stream.startedAt).getTime());
    cachedPublicStreams = { items: mapped, fetchedAt: Date.now() };
    return mapped.map((m) => m.stream);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'livestreams');
  }
}

export function subscribeToPublicLivestreams(onChange: (streams: LiveStream[]) => void): () => void {
  const q = query(collection(db, 'livestreams'), where('isPublic', '==', true));
  const unsubscribe = onSnapshot(
    q,
    (snap) => {
      const mapped: CachedLiveStreamDoc[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            stream: mapLivestreamDoc(d.id, data),
            codeHash: typeof data.codeHash === 'string' ? data.codeHash : '',
            pointsPerAttendance:
              typeof data.pointsPerAttendance === 'number' && data.pointsPerAttendance >= 1
                ? Math.min(100, Math.trunc(data.pointsPerAttendance))
                : 10,
          };
        })
        .sort((a, b) => new Date(b.stream.startedAt).getTime() - new Date(a.stream.startedAt).getTime());
      cachedPublicStreams = { items: mapped, fetchedAt: Date.now() };
      onChange(mapped.map((m) => m.stream));
    },
    (err) => {
      console.error('Livestreams live listener error:', err);
    }
  );
  return unsubscribe;
}

export function subscribeToCurrentUserProfile(
  uid: string,
  onUser: (user: AppUser) => void
): () => void {
  const profileRef = doc(db, 'user_profiles', uid);
  return onSnapshot(
    profileRef,
    (snap) => {
      if (snap.exists() && 'status' in snap.data()) {
        const mapped = mapUserDocToAppUser(uid, snap.data());
        setCachedCurrentUser(mapped);
        onUser(mapped);
      }
    },
    () => {
      // Non-fatal: AuthContext falls back to getOrCreateCurrentUser
    }
  );
}

export function subscribeToUserAttendanceForStream(
  uid: string,
  videoId: string,
  onChange: (marked: boolean) => void
): () => void {
  const attRef = doc(db, 'attendance', `${videoId}_${uid}`);
  return onSnapshot(
    attRef,
    (snap) => {
      onChange(snap.exists());
    },
    () => {
      // Non-fatal
    }
  );
}

export function subscribeToPublicProfilesChanges(onChange: () => void): () => void {
  publicProfilesListenerCount += 1;
  const q = query(collection(db, 'public_profiles'), where('isPublic', '==', true));
  const unsubscribe = onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      cachedPublicProfiles = {
        docs: snap.docs.map((d) => ({ id: d.id, data: d.data() })),
        fetchedAt: now,
      };
      cachedPublicMemberCount = { count: snap.size, fetchedAt: now };
      onChange();
    },
    () => {
      // Non-fatal
    }
  );
  return () => {
    publicProfilesListenerCount = Math.max(0, publicProfilesListenerCount - 1);
    unsubscribe();
  };
}

export function subscribeToCommunityChanges(onChange: () => void): () => void {
  communityListenerCount += 1;
  const unsubNotices = onSnapshot(
    query(collection(db, 'community_notices'), where('isPublished', '==', true)),
    (snap) => {
      cachedPublicNotices = {
        docs: snap.docs.map((d) => ({ id: d.id, data: d.data() })),
        fetchedAt: Date.now(),
      };
      onChange();
    },
    () => {}
  );
  const unsubPolls = onSnapshot(
    query(collection(db, 'community_polls'), where('isPublished', '==', true)),
    (snap) => {
      cachedPublicPolls = {
        docs: snap.docs.map((d) => ({ id: d.id, data: d.data() })),
        fetchedAt: Date.now(),
      };
      onChange();
    },
    () => {}
  );
  return () => {
    communityListenerCount = Math.max(0, communityListenerCount - 1);
    unsubNotices();
    unsubPolls();
  };
}

export async function detectYouTubeLivestream(
  force = false
): Promise<YouTubeDetectionResult | null> {
  if (
    !force &&
    cachedYouTubeDetection &&
    Date.now() - cachedYouTubeDetection.fetchedAt < 20_000
  ) {
    return cachedYouTubeDetection.data;
  }
  if (!force && inFlightYouTubeDetection) {
    return inFlightYouTubeDetection;
  }

  const task = (async (): Promise<YouTubeDetectionResult | null> => {
    try {
      const settings = await loadGeneralSettings();
      const params = new URLSearchParams();
      if (settings.youtubeChannelHandle) {
        params.set('channel', settings.youtubeChannelHandle);
      }
      if (settings.youtubeChannelId && /^UC[a-zA-Z0-9_-]{20,28}$/.test(settings.youtubeChannelId)) {
        params.set('channelId', settings.youtubeChannelId);
      }
      if (force) {
        params.set('force', '1');
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(`/api/youtube/detect-live?${params.toString()}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return cachedYouTubeDetection?.data ?? null;
        const data = (await res.json()) as YouTubeDetectionResult;
        const valid = data && data.ok ? data : null;
        cachedYouTubeDetection = { data: valid, fetchedAt: Date.now() };
        return valid;
      } finally {
        clearTimeout(timer);
      }
    } catch {
      return cachedYouTubeDetection?.data ?? null;
    }
  })().finally(() => {
    if (inFlightYouTubeDetection === task) {
      inFlightYouTubeDetection = null;
    }
  });

  inFlightYouTubeDetection = task;
  return task;
}

export async function getLiveStatus(options?: {
  streamsOverride?: LiveStream[];
  skipYouTubeFetch?: boolean;
}): Promise<LiveStatusResponse> {
  const skipYouTube = Boolean(options?.skipYouTubeFetch && cachedYouTubeDetection !== null);
  const cachedProfilesFresh =
    cachedPublicProfiles &&
    (publicProfilesListenerCount > 0 || Date.now() - cachedPublicProfiles.fetchedAt < 30_000)
      ? cachedPublicProfiles.docs
      : null;

  const [settings, streams, publicDocs, detected] = await Promise.all([
    loadGeneralSettings(),
    options?.streamsOverride
      ? Promise.resolve(options.streamsOverride)
      : cachedPublicStreams && Date.now() - cachedPublicStreams.fetchedAt < 10_000
        ? Promise.resolve(cachedPublicStreams.items.map((m) => m.stream))
        : listLivestreams().catch(() => [] as LiveStream[]),
    cachedProfilesFresh !== null
      ? Promise.resolve(cachedProfilesFresh)
      : getCachedOrFetchPublicProfiles().catch(() => cachedPublicProfiles?.docs || []),
    skipYouTube
      ? Promise.resolve(cachedYouTubeDetection?.data ?? null)
      : detectYouTubeLivestream(false),
  ]);

  const firestoreLiveStream = streams.find((s) => s.status === 'live') || null;
  const streamsAttendanceSum = streams.reduce((acc, s) => acc + (s.attendanceCount || 0), 0);
  const activePublicDocs = publicDocs.filter(
    (d) => d.data.status !== 'suspended' && d.data.status !== 'rejected'
  );
  const publicProfilesAttendanceSum = activePublicDocs.reduce(
    (acc, d) =>
      acc +
      (typeof d.data.streamsAttended === 'number' && d.data.streamsAttended > 0
        ? Math.trunc(d.data.streamsAttended)
        : 0),
    0
  );
  const totalAttendanceMarked = Math.max(streamsAttendanceSum, publicProfilesAttendanceSum);
  const registeredMembers = activePublicDocs.length || cachedPublicMemberCount?.count || 0;

  const channelHandle = settings.youtubeChannelHandle.startsWith('@')
    ? settings.youtubeChannelHandle
    : `@${settings.youtubeChannelHandle}`;

  const channelInfo: ChannelInfo = {
    channelId: settings.youtubeChannelId || detected?.channel.channelId || '',
    channelHandle,
    channelName: settings.youtubeChannelName || detected?.channel.channelName || 'SodaCraftTamil',
    channelLogo:
      settings.youtubeChannelLogo && settings.youtubeChannelLogo !== DEFAULT_CHANNEL_LOGO
        ? settings.youtubeChannelLogo
        : detected?.channel.channelLogo || settings.youtubeChannelLogo || DEFAULT_CHANNEL_LOGO,
    channelUrl: `https://www.youtube.com/${channelHandle}`,
  };

  let resolvedLiveStream: LiveStream | null = firestoreLiveStream;
  let youtubeAutoDetected = false;

  if (firestoreLiveStream && detected?.liveStream) {
    if (detected.liveStream.videoId === firestoreLiveStream.videoId) {
      resolvedLiveStream = {
        ...firestoreLiveStream,
        concurrentViewers: detected.liveStream.concurrentViewers,
        watchingText: detected.liveStream.watchingText,
        autoDetected: true,
      };
      youtubeAutoDetected = true;
    }
  } else if (!firestoreLiveStream && detected?.liveStream) {
    resolvedLiveStream = {
      videoId: detected.liveStream.videoId,
      title: detected.liveStream.title,
      thumbnailUrl: detected.liveStream.thumbnailUrl,
      channelId: channelInfo.channelId,
      channelName: channelInfo.channelName,
      channelLogo: channelInfo.channelLogo,
      youtubeUrl: detected.liveStream.youtubeUrl,
      startedAt: detected.checkedAt,
      endedAt: null,
      status: 'live',
      attendanceOpen: false,
      concurrentViewers: detected.liveStream.concurrentViewers,
      watchingText: detected.liveStream.watchingText,
      autoDetected: true,
      attendanceCount: 0,
    };
    youtubeAutoDetected = true;
  }

  const trackedVideoIds = new Set<string>();
  for (const s of streams) {
    if (s.videoId) trackedVideoIds.add(s.videoId);
  }
  if (resolvedLiveStream?.videoId) {
    trackedVideoIds.add(resolvedLiveStream.videoId);
  }
  for (const r of detected?.recentStreams || []) {
    if (r.videoId) trackedVideoIds.add(r.videoId);
  }

  return {
    configured: true,
    error: null,
    lastCheckedAt: detected?.checkedAt || new Date().toISOString(),
    channelInfo,
    liveStream: resolvedLiveStream,
    upcomingStreams: detected?.upcomingStreams || [],
    recentYouTubeStreams: detected?.recentStreams || [],
    youtubeAutoDetected,
    currentAttendanceCount: resolvedLiveStream?.attendanceCount ?? 0,
    activeCodeExpiresAt: null,
    communityStats: {
      registeredMembers,
      livestreamsTracked: Math.max(streams.length, trackedVideoIds.size),
      totalAttendanceMarked,
    },
  };
}

export async function getUserAttendanceRecords(uid: string): Promise<AttendanceRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'attendance'), where('userId', '==', uid)));
    const rows: AttendanceRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        videoId: String(data.videoId || ''),
        title: String(data.streamTitle || 'Livestream'),
        streamDate: toIsoString(data.streamDate),
        markedAt: toIsoString(data.markedAt),
        pointsAwarded: typeof data.pointsAwarded === 'number' ? data.pointsAwarded : 10,
        source: data.source === 'manual' ? 'manual' : 'code',
        status: 'Verified Present',
        youtubeUrl: String(data.youtubeUrl || ''),
        thumbnailUrl: typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl : undefined,
      };
    });
    rows.sort((a, b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime());
    return rows.map((r, i) => ({ ...r, serialNumber: i + 1 }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'attendance');
  }
}

export function subscribeToUserAttendanceRecords(
  uid: string,
  onChange: (records: AttendanceRecord[]) => void
): () => void {
  const q = query(collection(db, 'attendance'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const rows: AttendanceRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          videoId: String(data.videoId || ''),
          title: String(data.streamTitle || 'Livestream'),
          streamDate: toIsoString(data.streamDate),
          markedAt: toIsoString(data.markedAt),
          pointsAwarded: typeof data.pointsAwarded === 'number' ? data.pointsAwarded : 10,
          source: data.source === 'manual' ? 'manual' : 'code',
          status: 'Verified Present',
          youtubeUrl: String(data.youtubeUrl || ''),
          thumbnailUrl: typeof data.thumbnailUrl === 'string' ? data.thumbnailUrl : undefined,
        };
      });
      rows.sort((a, b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime());
      onChange(rows.map((r, i) => ({ ...r, serialNumber: i + 1 })));
    },
    () => {
      // Non-fatal
    }
  );
}

export function subscribeToAdminLiveCollections(onChange: () => void): () => void {
  const unsubStreams = onSnapshot(
    collection(db, 'livestreams'),
    () => onChange(),
    () => {}
  );
  const unsubAttendance = onSnapshot(
    collection(db, 'attendance'),
    () => onChange(),
    () => {}
  );
  const unsubUsers = onSnapshot(
    collection(db, 'user_profiles'),
    () => onChange(),
    () => {}
  );
  return () => {
    unsubStreams();
    unsubAttendance();
    unsubUsers();
  };
}

function computeAttendanceStreak(userRecords: AttendanceRecord[], allStreams: LiveStream[]): number {
  if (userRecords.length === 0) return 0;
  if (allStreams.length === 0) return userRecords.length;
  const attendedSet = new Set(userRecords.map((r) => r.videoId));
  let streak = 0;
  for (const stream of allStreams) {
    if (attendedSet.has(stream.videoId)) {
      streak++;
    } else if (streak > 0) {
      break;
    }
  }
  return streak;
}

export async function getDashboardData(): Promise<DashboardResponse> {
  const currentUid = auth.currentUser?.uid;
  let user =
    currentUid && cachedCurrentUser?.uid === currentUid
      ? cachedCurrentUser.user
      : await getOrCreateCurrentUser();
  const [records, streams, customBadges] = await Promise.all([
    getUserAttendanceRecords(user.id),
    cachedPublicStreams && Date.now() - cachedPublicStreams.fetchedAt < 15_000
      ? Promise.resolve(cachedPublicStreams.items.map((m) => m.stream))
      : listLivestreams().catch(() => [] as LiveStream[]),
    getUserCustomBadges(user.id),
  ]);

  const activeStream = streams.find((s) => s.status === 'live') || null;
  const alreadyMarkedCurrent = Boolean(
    activeStream && records.some((r) => r.videoId === activeStream.videoId)
  );

  const verifiedPoints = records.reduce(
    (acc, r) =>
      acc + (typeof r.pointsAwarded === 'number' && r.pointsAwarded > 0 ? Math.trunc(r.pointsAwarded) : 10),
    0
  );
  const totalAttended = records.length;
  const totalPoints = Math.max(user.points || 0, verifiedPoints);

  // Reconcile user_profiles and public_profiles if verified attendance records exceed stored profile totals
  if (user.points < totalPoints || totalAttended > 0) {
    const recentDates = records
      .map((r) => r.markedAt.slice(0, 64))
      .sort()
      .slice(-50);
    const latestVideoId = records[0]?.videoId || '';

    if (user.points < totalPoints) {
      user = { ...user, points: totalPoints };
      setCachedCurrentUser(user);
      void updateDoc(doc(db, 'user_profiles', user.id), {
        points: totalPoints,
        streamsAttended: totalAttended,
        ...(latestVideoId ? { lastAttendedVideoId: latestVideoId } : {}),
        updatedAt: serverTimestamp(),
      }).catch(() => null);
    }

    const cachedPub = cachedPublicProfiles?.docs.find((d) => d.id === user.id)?.data;
    const pubPoints = typeof cachedPub?.points === 'number' ? cachedPub.points : -1;
    const pubStreams = typeof cachedPub?.streamsAttended === 'number' ? cachedPub.streamsAttended : -1;
    if (pubPoints < totalPoints || pubStreams < totalAttended) {
      const pubPatch: Record<string, any> = {
        points: totalPoints,
        streamsAttended: totalAttended,
        ...(latestVideoId ? { lastAttendedVideoId: latestVideoId } : {}),
        recentAttendanceDates: recentDates,
        updatedAt: serverTimestamp(),
      };
      void updateDoc(doc(db, 'public_profiles', user.id), pubPatch).catch(() => null);
      patchCachedPublicProfile(user.id, {
        points: totalPoints,
        streamsAttended: totalAttended,
        ...(latestVideoId ? { lastAttendedVideoId: latestVideoId } : {}),
        recentAttendanceDates: recentDates,
      });
    }
  }

  // Auto-refresh linked YouTube channel metadata once per session if subscriber count or real channel ID is missing
  if (
    (user.youtubeChannelHandle || user.youtubeChannelId) &&
    !autoSyncedYouTubeUids.has(user.id) &&
    ((user.youtubeSubscriberCount || 0) === 0 ||
      Boolean(user.youtubeChannelId && user.youtubeChannelId.startsWith('yt_')) ||
      !isRealYouTubeAvatarUrl(user.youtubeChannelAvatar))
  ) {
    autoSyncedYouTubeUids.add(user.id);
    void syncLinkedYouTubeProfileInFirestore().catch(() => null);
  }

  const streak = computeAttendanceStreak(records, streams);
  const denominator = Math.max(streams.length, totalAttended);
  const attendancePercentage =
    denominator > 0 ? Math.min(100, Math.round((totalAttended / denominator) * 100)) : 0;

  return {
    user,
    stats: {
      totalAttended,
      totalPoints,
      streak,
      attendancePercentage,
    },
    rankTier: computeRankTier(totalPoints),
    achievements: computeAchievements(user, totalAttended, streak),
    customBadges,
    alreadyMarkedCurrent,
    recentActivity: records.slice(0, 12),
  };
}

export async function markAttendanceWithCode(rawCode: string): Promise<{
  message: string;
  markedAt: string;
  pointsAwarded: number;
  newlyUnlockedBadges: AchievementBadge[];
}> {
  const current = requireSignedInUser();
  const uid = current.uid;
  const normalizedCode = rawCode.trim().toUpperCase();
  if (!normalizedCode) {
    throw new Error('Please enter the livestream attendance code.');
  }

  // Fast path: check live-synced stream cache first (0ms), refreshing from Firestore if missing or code changed
  let activeStream: CachedLiveStreamDoc | null = null;
  let submittedHash = '';

  if (cachedPublicStreams?.items.length) {
    const liveCandidates = cachedPublicStreams.items.filter((m) => m.stream.status === 'live');
    for (const candidate of liveCandidates) {
      if (candidate.stream.attendanceOpen && candidate.codeHash) {
        const candidateHash = await sha256Hex(`${candidate.stream.videoId}:${normalizedCode}`);
        if (candidateHash === candidate.codeHash) {
          activeStream = candidate;
          submittedHash = candidateHash;
          break;
        }
      }
    }
  }

  if (
    !activeStream ||
    !activeStream.stream.attendanceOpen ||
    !activeStream.codeHash ||
    submittedHash !== activeStream.codeHash
  ) {
    const streamsSnap = await getDocs(
      query(collection(db, 'livestreams'), where('isPublic', '==', true))
    );
    const mapped: CachedLiveStreamDoc[] = streamsSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          stream: mapLivestreamDoc(d.id, data),
          codeHash: typeof data.codeHash === 'string' ? data.codeHash : '',
          pointsPerAttendance:
            typeof data.pointsPerAttendance === 'number' && data.pointsPerAttendance >= 1
              ? Math.min(100, Math.trunc(data.pointsPerAttendance))
              : 10,
        };
      })
      .sort((a, b) => new Date(b.stream.startedAt).getTime() - new Date(a.stream.startedAt).getTime());
    cachedPublicStreams = { items: mapped, fetchedAt: Date.now() };

    const liveCandidates = mapped.filter((m) => m.stream.status === 'live');
    for (const candidate of liveCandidates) {
      if (candidate.stream.attendanceOpen && candidate.codeHash) {
        const candidateHash = await sha256Hex(`${candidate.stream.videoId}:${normalizedCode}`);
        if (candidateHash === candidate.codeHash) {
          activeStream = candidate;
          submittedHash = candidateHash;
          break;
        }
      }
    }
    if (!activeStream) {
      activeStream = liveCandidates[0] || null;
    }
  }

  if (!activeStream) {
    throw new Error('There is no active livestream right now.');
  }
  if (!activeStream.stream.attendanceOpen || !activeStream.codeHash) {
    throw new Error('Attendance is currently closed for this livestream.');
  }

  const videoId = activeStream.stream.videoId;
  if (!submittedHash) {
    submittedHash = await sha256Hex(`${videoId}:${normalizedCode}`);
  }
  if (submittedHash !== activeStream.codeHash) {
    throw new Error('Invalid attendance code. Check the live stream and try again.');
  }

  const recordId = `${videoId}_${uid}`;
  const attRef = doc(db, 'attendance', recordId);
  const userRef = doc(db, 'user_profiles', uid);
  const publicRef = doc(db, 'public_profiles', uid);
  const streamRef = doc(db, 'livestreams', videoId);

  // Single parallel round-trip to verify duplicate status and load current profile docs
  let [attSnap, userSnap, publicSnap] = await Promise.all([
    getDoc(attRef).catch(() => null),
    getDoc(userRef).catch(() => null),
    getDoc(publicRef).catch(() => null),
  ]);

  if (attSnap?.exists()) {
    throw new Error('Your attendance for this livestream has already been marked.');
  }

  let userObj: AppUser;
  let uData: Record<string, any>;
  if (!userSnap || !userSnap.exists() || !('status' in userSnap.data())) {
    try {
      userObj = await getOrCreateCurrentUser();
      const [freshUser, freshPublic] = await Promise.all([
        getDoc(userRef).catch(() => null),
        getDoc(publicRef).catch(() => null),
      ]);
      uData = freshUser?.exists() ? freshUser.data() : {};
      publicSnap = freshPublic;
    } catch {
      uData = userSnap?.exists() ? userSnap.data() : {};
      userObj = cachedCurrentUser && cachedCurrentUser.uid === uid
        ? cachedCurrentUser.user
        : mapUserDocToAppUser(uid, {
            fullName: buildSafeFullName(current.displayName, (current.email || '').trim().toLowerCase()),
            email: (current.email || '').trim().toLowerCase(),
            photoUrl: current.photoURL || '',
            status: 'approved',
            role: 'member',
            points: 0,
            streamsAttended: 0,
            ...uData,
          });
    }
  } else {
    uData = userSnap.data();
    userObj = mapUserDocToAppUser(uid, uData);
  }

  const awardedPoints = activeStream.pointsPerAttendance;
  const nowIso = new Date().toISOString();
  const prevUserPoints = typeof uData.points === 'number' && uData.points >= 0 ? Math.trunc(uData.points) : 0;
  const prevUserStreams =
    typeof uData.streamsAttended === 'number' && uData.streamsAttended >= 0
      ? Math.trunc(uData.streamsAttended)
      : 0;

  // Step 1: Write the core attendance record first in an isolated, 1-lookup operation so secondary profile/stream state never causes a batch permission error
  const attendancePayload = {
    recordId,
    userId: uid,
    videoId,
    streamTitle: clampString(activeStream.stream.title || 'Livestream', 200) || 'Livestream',
    streamDate: toIsoString(activeStream.stream.startedAt, nowIso).slice(0, 64),
    youtubeUrl: String(
      activeStream.stream.youtubeUrl || `https://www.youtube.com/watch?v=${videoId}`
    ).slice(0, 512),
    thumbnailUrl: String(activeStream.stream.thumbnailUrl || '').slice(0, 1024),
    pointsAwarded: awardedPoints,
    source: 'code',
    codeHash: submittedHash,
    markedAt: nowIso,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(attRef, attendancePayload);
  } catch (err) {
    const duplicateCheck = await getDoc(attRef).catch(() => null);
    if (duplicateCheck?.exists()) {
      throw new Error('Your attendance for this livestream has already been marked.');
    }
    handleFirestoreError(err, OperationType.WRITE, `attendance/${recordId}`);
  }

  // Step 2: Increment points & attendance counts in parallel (non-blocking if any secondary doc needs self-healing)
  const hasPublicDoc = Boolean(publicSnap && publicSnap.exists());
  const pData = publicSnap?.exists() ? publicSnap.data() : {};
  const existingRecentDates: string[] = Array.isArray(pData.recentAttendanceDates)
    ? pData.recentAttendanceDates
        .filter((x: unknown): x is string => typeof x === 'string' && x.length > 0)
        .map((x: string) => x.slice(0, 64))
    : [];
  const nextRecentDates = [...existingRecentDates, nowIso.slice(0, 64)].slice(-50);

  await Promise.allSettled([
    updateDoc(userRef, {
      points: increment(awardedPoints),
      streamsAttended: increment(1),
      lastAttendedVideoId: videoId,
      updatedAt: serverTimestamp(),
    }).catch(async () => {
      // Self-heal if user_profiles doc was not yet initialized
      await getOrCreateCurrentUser().catch(() => null);
      await updateDoc(userRef, {
        points: increment(awardedPoints),
        streamsAttended: increment(1),
        lastAttendedVideoId: videoId,
        updatedAt: serverTimestamp(),
      }).catch(() => null);
    }),
    hasPublicDoc
      ? updateDoc(publicRef, {
          points: increment(awardedPoints),
          streamsAttended: increment(1),
          lastAttendedVideoId: videoId,
          recentAttendanceDates: nextRecentDates,
          updatedAt: serverTimestamp(),
        })
      : setDoc(publicRef, {
          memberId: uid,
          isPublic: true,
          fullName: clampString(userObj.fullName || current.displayName || 'Viewer', 120) || 'Viewer',
          photoUrl: clampString(userObj.photoUrl || current.photoURL || '', 250000),
          gamingHandle: userObj.showHandlePublic === false ? '' : clampString(userObj.gamingHandle || '', 64),
          favoriteGame: userObj.showGamePublic === false ? '' : clampString(userObj.favoriteGame || '', 80),
          squadTag: clampString(userObj.squadTag || '', 32),
          bio: clampString(userObj.bio || '', 300),
          cardTheme: userObj.cardTheme || 'black',
          accentColor: userObj.accentColor || 'red',
          avatarFrame: userObj.avatarFrame || 'none',
          youtubeChannelId: clampString(userObj.youtubeChannelId || '', 128),
          youtubeChannelTitle: clampString(userObj.youtubeChannelTitle || '', 120),
          youtubeChannelHandle: clampString(userObj.youtubeChannelHandle || '', 80),
          youtubeChannelAvatar: clampString(userObj.youtubeChannelAvatar || '', 2048),
          youtubeChannelUrl: clampString(userObj.youtubeChannelUrl || '', 512),
          youtubeSubscriberCount:
            typeof userObj.youtubeSubscriberCount === 'number' && userObj.youtubeSubscriberCount >= 0
              ? Math.trunc(userObj.youtubeSubscriberCount)
              : 0,
          points: prevUserPoints + awardedPoints,
          streamsAttended: prevUserStreams + 1,
          lastAttendedVideoId: videoId,
          recentAttendanceDates: nextRecentDates,
          status: userObj.status || 'approved',
          updatedAt: serverTimestamp(),
        }),
    updateDoc(streamRef, {
      attendanceCount: increment(1),
      updatedAt: serverTimestamp(),
    }),
  ]);

  // Instant in-memory badge unlock computation & cache sync (0 extra Firestore reads!)
  const nextTotalAttended = prevUserStreams + 1;
  const finalPoints = prevUserPoints + awardedPoints;
  setCachedCurrentUser({ ...userObj, points: finalPoints });
  patchCachedPublicProfile(uid, {
    points: finalPoints,
    streamsAttended: nextTotalAttended,
    lastAttendedVideoId: videoId,
  });

  const prevBadges = computeAchievements(userObj, prevUserStreams, Math.min(prevUserStreams, 1));
  const nextBadges = computeAchievements(
    { ...userObj, points: finalPoints },
    nextTotalAttended,
    Math.min(nextTotalAttended, 3)
  );
  const prevUnlockedSet = new Set(prevBadges.filter((b) => b.unlocked).map((b) => b.id));
  const newlyUnlockedBadges = nextBadges.filter((b) => b.unlocked && !prevUnlockedSet.has(b.id));

  return {
    message: `Attendance verified! +${awardedPoints} points added to your SodaCraftTamil profile.`,
    markedAt: nowIso,
    pointsAwarded: awardedPoints,
    newlyUnlockedBadges,
  };
}

export async function getFilteredAttendanceHistory(params: {
  search?: string;
  from?: string;
  to?: string;
  sort?: string;
}): Promise<{ records: AttendanceRecord[] }> {
  const current = requireSignedInUser();
  let rows = await getUserAttendanceRecords(current.uid);

  if (params.search) {
    const q = params.search.trim().toLowerCase();
    rows = rows.filter((r) => r.title.toLowerCase().includes(q));
  }
  if (params.from) {
    const fromMs = new Date(params.from).getTime();
    if (!Number.isNaN(fromMs)) {
      rows = rows.filter((r) => new Date(r.streamDate).getTime() >= fromMs);
    }
  }
  if (params.to) {
    const toMs = new Date(params.to).getTime() + 86_400_000 - 1;
    if (!Number.isNaN(toMs)) {
      rows = rows.filter((r) => new Date(r.streamDate).getTime() <= toMs);
    }
  }

  if (params.sort === 'oldest') {
    rows.sort((a, b) => new Date(a.markedAt).getTime() - new Date(b.markedAt).getTime());
  } else if (params.sort === 'title') {
    rows.sort((a, b) => a.title.localeCompare(b.title));
  } else {
    rows.sort((a, b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime());
  }

  return {
    records: rows.map((r, i) => ({ ...r, serialNumber: i + 1 })),
  };
}

export async function getLeaderboard(
  period: 'all' | 'monthly' | 'weekly'
): Promise<{ entries: LeaderboardEntry[]; totalTracked: number }> {
  const [settings, badgesByUser, publicDocs] = await Promise.all([
    loadGeneralSettings(),
    getPublicAwardsGroupedByUser(),
    getCachedOrFetchPublicProfiles(),
  ]);

  const nowMs = Date.now();
  const windowMs = period === 'weekly' ? 7 * 86_400_000 : period === 'monthly' ? 30 * 86_400_000 : 0;

  const rawEntries = publicDocs
    .map((d): LeaderboardEntry | null => {
      const data = d.data;
      if (data.status === 'suspended' || data.status === 'rejected') return null;

      let points = typeof data.points === 'number' ? data.points : 0;
      let streamsAttended = typeof data.streamsAttended === 'number' ? data.streamsAttended : 0;

      if (windowMs > 0) {
        const dates: string[] = Array.isArray(data.recentAttendanceDates)
          ? data.recentAttendanceDates
          : [];
        const inWindow = dates.filter((iso) => {
          const ms = new Date(iso).getTime();
          return !Number.isNaN(ms) && nowMs - ms <= windowMs;
        }).length;
        streamsAttended = inWindow;
        points = inWindow * settings.pointsPerAttendance;
      }

      return {
        rank: 0,
        memberId: d.id,
        fullName: String(data.fullName || 'Member'),
        gamingHandle: String(data.gamingHandle || ''),
        favoriteGame: String(data.favoriteGame || ''),
        squadTag: String(data.squadTag || ''),
        bio: String(data.bio || ''),
        cardTheme: sanitizeCardTheme(data.cardTheme),
        accentColor: sanitizeAccentColor(data.accentColor),
        avatarFrame: sanitizeAvatarFrame(data.avatarFrame),
        avatarShape: sanitizeAvatarShape(data.avatarShape),
        fontStyle: sanitizeFontStyle(data.fontStyle),
        customFontName: sanitizeCustomFontName(data.customFontName),
        bannerUrl: typeof data.bannerUrl === 'string' ? data.bannerUrl : '',
        bannerPreset: sanitizeBannerPreset(data.bannerPreset),
        cardAnimation: sanitizeCardAnimation(data.cardAnimation),
        customAnimationUrl: typeof data.customAnimationUrl === 'string' ? data.customAnimationUrl : '',
        animationOpacity: sanitizeAnimationOpacity(data.animationOpacity),
        nameEffect: sanitizeNameEffect(data.nameEffect),
        statusMood: typeof data.statusMood === 'string' ? data.statusMood : '',
        rankTier: computeRankTier(typeof data.points === 'number' ? data.points : points).name,
        photoUrl: String(data.photoUrl || ''),
        youtubeChannelId: String(data.youtubeChannelId || ''),
        youtubeChannelTitle: String(data.youtubeChannelTitle || ''),
        youtubeChannelHandle: String(data.youtubeChannelHandle || ''),
        youtubeChannelAvatar: String(data.youtubeChannelAvatar || ''),
        youtubeChannelUrl: String(data.youtubeChannelUrl || ''),
        youtubeSubscriberCount:
          typeof data.youtubeSubscriberCount === 'number' ? data.youtubeSubscriberCount : 0,
        streamsAttended,
        points,
        customBadges: badgesByUser.get(d.id) || [],
      };
    })
    .filter((item): item is LeaderboardEntry => item !== null)
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.streamsAttended !== a.streamsAttended) return b.streamsAttended - a.streamsAttended;
      return a.fullName.localeCompare(b.fullName);
    });

  const ranked = rawEntries.map((entry, idx) => ({ ...entry, rank: idx + 1 }));
  return { entries: ranked, totalTracked: ranked.length };
}

export async function getCommunityHub(): Promise<CommunityHubResponse> {
  const currentUid = auth.currentUser?.uid || null;
  const [noticeDocs, pollDocs, publicDocs, badgesByUser] = await Promise.all([
    getCachedOrFetchPublicNotices(),
    getCachedOrFetchPublicPolls(),
    getCachedOrFetchPublicProfiles().catch(() => [] as CachedRawDoc[]),
    getPublicAwardsGroupedByUser(),
  ]);

  const notices: CommunityNotice[] = noticeDocs
    .map((d) => {
      const data = d.data;
      return {
        id: typeof data.numericId === 'number' ? data.numericId : 1,
        title: String(data.title || ''),
        category: (data.category || 'Schedule') as CommunityNotice['category'],
        body: String(data.body || ''),
        eventDate: typeof data.eventDate === 'string' && data.eventDate ? data.eventDate : null,
        isPinned: Boolean(data.isPinned),
        createdAt: toIsoString(data.createdAt),
      };
    })
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const votesCacheValid = Boolean(
    currentUid &&
      cachedUserPollVotes &&
      cachedUserPollVotes.uid === currentUid &&
      Date.now() - cachedUserPollVotes.fetchedAt < USER_POLL_VOTES_TTL_MS
  );
  const freshVotesMap = new Map<string, number>();

  const polls: CommunityPoll[] = await Promise.all(
    pollDocs.map(async (d) => {
      const data = d.data;
      const options: string[] = Array.isArray(data.options) ? data.options : [];
      const counts: number[] = Array.isArray(data.optionCounts) ? data.optionCounts : [];
      let myVote: number | null = null;
      if (currentUid) {
        if (votesCacheValid && cachedUserPollVotes) {
          const cachedChoice = cachedUserPollVotes.votes.get(d.id);
          myVote = typeof cachedChoice === 'number' ? cachedChoice : null;
        } else {
          try {
            const voteSnap = await getDoc(doc(db, 'community_polls', d.id, 'votes', currentUid));
            if (voteSnap.exists() && typeof voteSnap.data().optionIndex === 'number') {
              const voteIdx: number = voteSnap.data().optionIndex;
              myVote = voteIdx;
              freshVotesMap.set(d.id, voteIdx);
            }
          } catch {
            // Non-fatal
          }
        }
      }
      return {
        id: typeof data.numericId === 'number' ? data.numericId : 1,
        question: String(data.question || ''),
        options: options.map((label, index) => ({
          index,
          label: String(label),
          votes: typeof counts[index] === 'number' ? counts[index] : 0,
        })),
        totalVotes: typeof data.totalVotes === 'number' ? data.totalVotes : 0,
        isOpen: Boolean(data.isOpen),
        myVote,
        createdAt: toIsoString(data.createdAt),
      };
    })
  );

  if (currentUid && !votesCacheValid) {
    cachedUserPollVotes = { uid: currentUid, votes: freshVotesMap, fetchedAt: Date.now() };
  }

  polls.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const roster: PublicRosterMember[] = publicDocs
    .map((d): PublicRosterMember | null => {
      const data = d.data;
      if (data.status === 'suspended' || data.status === 'rejected') return null;
      const points = typeof data.points === 'number' ? data.points : 0;
      return {
        memberId: d.id,
        fullName: String(data.fullName || 'Member'),
        photoUrl: String(data.photoUrl || ''),
        gamingHandle: String(data.gamingHandle || ''),
        favoriteGame: String(data.favoriteGame || ''),
        squadTag: String(data.squadTag || ''),
        bio: String(data.bio || ''),
        cardTheme: sanitizeCardTheme(data.cardTheme),
        accentColor: sanitizeAccentColor(data.accentColor),
        avatarFrame: sanitizeAvatarFrame(data.avatarFrame),
        avatarShape: sanitizeAvatarShape(data.avatarShape),
        fontStyle: sanitizeFontStyle(data.fontStyle),
        customFontName: sanitizeCustomFontName(data.customFontName),
        bannerUrl: typeof data.bannerUrl === 'string' ? data.bannerUrl : '',
        bannerPreset: sanitizeBannerPreset(data.bannerPreset),
        cardAnimation: sanitizeCardAnimation(data.cardAnimation),
        customAnimationUrl: typeof data.customAnimationUrl === 'string' ? data.customAnimationUrl : '',
        animationOpacity: sanitizeAnimationOpacity(data.animationOpacity),
        nameEffect: sanitizeNameEffect(data.nameEffect),
        statusMood: typeof data.statusMood === 'string' ? data.statusMood : '',
        youtubeChannelId: String(data.youtubeChannelId || ''),
        youtubeChannelTitle: String(data.youtubeChannelTitle || ''),
        youtubeChannelHandle: String(data.youtubeChannelHandle || ''),
        youtubeChannelAvatar: String(data.youtubeChannelAvatar || ''),
        youtubeChannelUrl: String(data.youtubeChannelUrl || ''),
        youtubeSubscriberCount:
          typeof data.youtubeSubscriberCount === 'number' ? data.youtubeSubscriberCount : 0,
        points,
        streamsAttended: typeof data.streamsAttended === 'number' ? data.streamsAttended : 0,
        rankTier: computeRankTier(points).name,
        customBadges: badgesByUser.get(d.id) || [],
      };
    })
    .filter((m): m is PublicRosterMember => m !== null)
    .sort((a, b) => b.points - a.points || a.fullName.localeCompare(b.fullName));

  return { notices, polls, roster };
}

export async function voteOnCommunityPoll(pollNumericId: number, optionIndex: number): Promise<{ message: string }> {
  const current = requireSignedInUser();
  const uid = current.uid;
  const pollId = `poll_${pollNumericId}`;
  const pollRef = doc(db, 'community_polls', pollId);
  const voteRef = doc(db, 'community_polls', pollId, 'votes', uid);
  const cleanIdx = Math.trunc(Number(optionIndex));

  let resultMessage = 'Vote submitted!';
  try {
    await runTransaction(db, async (tx) => {
      const [pollSnap, prevVoteSnap] = await Promise.all([tx.get(pollRef), tx.get(voteRef)]);
      if (!pollSnap.exists()) {
        throw new Error('Poll not found.');
      }
      const pollData = pollSnap.data();
      if (!pollData.isOpen) {
        throw new Error('This poll is closed.');
      }
      const options: string[] = Array.isArray(pollData.options) ? pollData.options : [];
      if (cleanIdx < 0 || cleanIdx >= options.length) {
        throw new Error('Invalid poll option.');
      }

      const prevCounts: number[] = Array.isArray(pollData.optionCounts)
        ? pollData.optionCounts.map((c: unknown) => (typeof c === 'number' ? Math.max(0, Math.trunc(c)) : 0))
        : options.map(() => 0);
      while (prevCounts.length < options.length) prevCounts.push(0);

      const prevChoice =
        prevVoteSnap.exists() && typeof prevVoteSnap.data().optionIndex === 'number'
          ? Math.trunc(prevVoteSnap.data().optionIndex)
          : null;

      if (prevChoice === cleanIdx) {
        resultMessage = 'Your vote is already recorded for this option.';
        return;
      }

      let nextTotal = typeof pollData.totalVotes === 'number' ? Math.max(0, Math.trunc(pollData.totalVotes)) : 0;
      if (prevChoice !== null && prevChoice >= 0 && prevChoice < prevCounts.length) {
        prevCounts[prevChoice] = Math.max(0, (prevCounts[prevChoice] || 0) - 1);
        resultMessage = 'Your vote has been updated!';
      } else {
        nextTotal += 1;
        resultMessage = 'Vote submitted!';
      }
      prevCounts[cleanIdx] = (prevCounts[cleanIdx] || 0) + 1;

      if (prevVoteSnap.exists()) {
        tx.update(voteRef, {
          optionIndex: cleanIdx,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(voteRef, {
          userId: uid,
          optionIndex: cleanIdx,
          updatedAt: serverTimestamp(),
        });
      }
      tx.update(pollRef, {
        optionCounts: prevCounts,
        totalVotes: nextTotal,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message === 'Poll not found.' ||
        err.message === 'This poll is closed.' ||
        err.message === 'Invalid poll option.')
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `community_polls/${pollId}/votes/${uid}`);
  }

  if (cachedUserPollVotes && cachedUserPollVotes.uid === uid) {
    cachedUserPollVotes.votes.set(pollId, cleanIdx);
    cachedUserPollVotes.fetchedAt = Date.now();
  } else {
    cachedUserPollVotes = {
      uid,
      votes: new Map([[pollId, cleanIdx]]),
      fetchedAt: Date.now(),
    };
  }

  return { message: resultMessage };
}

const VALID_BADGE_TIERS: BadgeTier[] = ['bronze', 'silver', 'gold', 'crimson', 'emerald'];
const VALID_BADGE_ICONS: CustomBadgeIcon[] = [
  'crown',
  'trophy',
  'flame',
  'award',
  'zap',
  'shield',
  'star',
  'heart',
  'gem',
  'sparkles',
];

function sanitizeBadgeTier(raw: unknown): BadgeTier {
  return typeof raw === 'string' && VALID_BADGE_TIERS.includes(raw as BadgeTier)
    ? (raw as BadgeTier)
    : 'gold';
}

function sanitizeBadgeIcon(raw: unknown): CustomBadgeIcon {
  return typeof raw === 'string' && VALID_BADGE_ICONS.includes(raw as CustomBadgeIcon)
    ? (raw as CustomBadgeIcon)
    : 'crown';
}

function mapCustomBadgeDoc(id: string, data: Record<string, any>, awardCount = 0): CustomBadge {
  return {
    id,
    title: String(data.title || 'Custom Badge'),
    description: String(data.description || ''),
    tier: sanitizeBadgeTier(data.tier),
    icon: sanitizeBadgeIcon(data.icon),
    imageUrl: String(data.imageUrl || ''),
    showBorder: data.showBorder !== false,
    isActive: data.isActive !== false,
    awardCount,
    createdBy: String(data.createdBy || 'SodaCraftTamil Admin'),
    createdAt: toIsoString(data.createdAt),
    updatedAt: toIsoString(data.updatedAt),
  };
}

function mapUserBadgeAwardDoc(id: string, data: Record<string, any>): UserBadgeAward {
  return {
    id,
    badgeId: String(data.badgeId || ''),
    userId: String(data.userId || ''),
    badgeTitle: String(data.badgeTitle || 'Custom Badge'),
    badgeDescription: String(data.badgeDescription || ''),
    badgeTier: sanitizeBadgeTier(data.badgeTier),
    badgeIcon: sanitizeBadgeIcon(data.badgeIcon),
    badgeImageUrl: String(data.badgeImageUrl || ''),
    badgeShowBorder: data.badgeShowBorder !== false,
    note: String(data.note || ''),
    awardedBy: String(data.awardedBy || 'SodaCraftTamil Admin'),
    awardedAt: toIsoString(data.awardedAt),
  };
}

async function getUserCustomBadges(uid: string): Promise<UserBadgeAward[]> {
  try {
    const snap = await getDocs(query(collection(db, 'user_badges'), where('userId', '==', uid)));
    return snap.docs
      .map((d) => mapUserBadgeAwardDoc(d.id, d.data()))
      .sort((a, b) => new Date(b.awardedAt).getTime() - new Date(a.awardedAt).getTime());
  } catch {
    return [];
  }
}

async function getPublicAwardsGroupedByUser(force = false): Promise<Map<string, UserBadgeAward[]>> {
  if (
    !force &&
    cachedPublicAwards &&
    Date.now() - cachedPublicAwards.fetchedAt < PUBLIC_AWARDS_CACHE_TTL_MS
  ) {
    return cachedPublicAwards.map;
  }
  const map = new Map<string, UserBadgeAward[]>();
  try {
    const snap = await getDocs(query(collection(db, 'user_badges'), where('isPublic', '==', true)));
    for (const d of snap.docs) {
      const award = mapUserBadgeAwardDoc(d.id, d.data());
      const list = map.get(award.userId) || [];
      list.push(award);
      map.set(award.userId, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => new Date(b.awardedAt).getTime() - new Date(a.awardedAt).getTime());
    }
    cachedPublicAwards = { map, fetchedAt: Date.now() };
  } catch {
    return cachedPublicAwards?.map || map;
  }
  return map;
}

/* ============================================================================
 * ADMIN OPERATIONS (100% Firestore — Strictly Admin Only)
 * ========================================================================== */

export async function getAdminUsers(params?: { search?: string; status?: string }): Promise<{ users: AppUser[] }> {
  await requireAdminActor();
  let snap;
  try {
    snap = await getDocs(collection(db, 'user_profiles'));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'user_profiles');
  }

  let users = snap.docs.map((d) => {
    const raw = d.data();
    const rawEmail = typeof raw.email === 'string' ? raw.email.toLowerCase().trim() : '';
    const expectedRole: UserRole = BOOTSTRAPPED_ADMIN_EMAILS.has(rawEmail) ? 'admin' : 'member';
    if (raw.role !== expectedRole) {
      void updateDoc(doc(db, 'user_profiles', d.id), {
        role: expectedRole,
        updatedAt: serverTimestamp(),
      }).catch(() => null);
    }
    return mapUserDocToAppUser(d.id, raw);
  });
  if (params?.status && params.status !== 'all') {
    users = users.filter((u) => u.status === params.status);
  }
  if (params?.search) {
    const q = params.search.trim().toLowerCase();
    users = users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.rollNumber || '').toLowerCase().includes(q) ||
        (u.registerNumber || '').toLowerCase().includes(q) ||
        (u.youtubeChannelTitle || '').toLowerCase().includes(q) ||
        (u.youtubeChannelHandle || '').toLowerCase().includes(q)
    );
  }
  users.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return { users };
}

export async function getAdminAttendance(params?: {
  search?: string;
  videoId?: string;
}): Promise<{ records: AdminAttendanceRow[] }> {
  await requireAdminActor();
  const [attSnap, usersRes] = await Promise.all([
    getDocs(collection(db, 'attendance')),
    getAdminUsers(),
  ]);
  const userMap = new Map(usersRes.users.map((u) => [u.id, u]));

  let rows: AdminAttendanceRow[] = attSnap.docs.map((d) => {
    const data = d.data();
    const u = userMap.get(String(data.userId || ''));
    return {
      id: d.id,
      userId: String(data.userId || ''),
      videoId: String(data.videoId || ''),
      fullName: u?.fullName || 'Member',
      email: u?.email || '',
      registerNumber: u?.registerNumber || null,
      rollNumber: u?.rollNumber || null,
      youtubeChannelTitle: u?.youtubeChannelTitle || null,
      youtubeChannelHandle: u?.youtubeChannelHandle || null,
      streamTitle: String(data.streamTitle || 'Livestream'),
      streamDate: toIsoString(data.streamDate),
      pointsAwarded: typeof data.pointsAwarded === 'number' ? data.pointsAwarded : 10,
      source: data.source === 'manual' ? 'manual' : 'code',
      markedAt: toIsoString(data.markedAt),
    };
  });

  if (params?.videoId && params.videoId !== 'all') {
    rows = rows.filter((r) => r.videoId === params.videoId);
  }
  if (params?.search) {
    const q = params.search.trim().toLowerCase();
    rows = rows.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (r.rollNumber || '').toLowerCase().includes(q) ||
        (r.registerNumber || '').toLowerCase().includes(q) ||
        r.streamTitle.toLowerCase().includes(q) ||
        (r.youtubeChannelHandle || '').toLowerCase().includes(q)
    );
  }
  rows.sort((a, b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime());
  return { records: rows };
}

export async function getAdminOverview(): Promise<AdminOverviewResponse> {
  await requireAdminActor();
  const [usersRes, streams, attRes] = await Promise.all([
    getAdminUsers(),
    listLivestreams(),
    getAdminAttendance(),
  ]);

  const activeStream = streams.find((s) => s.status === 'live') || null;
  let activeCodeMeta: AdminOverviewResponse['activeCodeMeta'] = null;
  if (activeStream) {
    try {
      const codeSnap = await getDoc(doc(db, 'admin_codes', activeStream.videoId));
      if (codeSnap.exists()) {
        activeCodeMeta = {
          codeHint: String(codeSnap.data().codeHint || '***'),
          plaintextCode: String(codeSnap.data().code || ''),
          expiresAt: null,
          isActive: activeStream.attendanceOpen,
        };
      }
    } catch {
      // Ignore
    }
  }

  return {
    stats: {
      totalUsers: usersRes.users.length,
      pendingUsers: usersRes.users.filter((u) => u.status === 'pending').length,
      totalLivestreams: streams.length,
      totalAttendance: attRes.records.length,
      currentAttendanceCount: activeStream?.attendanceCount ?? 0,
    },
    activeStream,
    activeCodeMeta,
    recentRegistrations: usersRes.users.slice(0, 10),
    recentLivestreams: streams.slice(0, 10),
    recentAttendance: attRes.records.slice(0, 15),
    integrations: {
      youtubeConfigured: true,
      discordConfigured: false,
    },
  };
}

export async function adminUpdateUser(
  userId: string,
  patch: {
    fullName?: string;
    rollNumber?: string;
    registerNumber?: string;
    status?: UserStatus;
    role?: UserRole;
    unlinkYouTube?: boolean;
  }
): Promise<{ user: AppUser }> {
  await requireAdminActor();
  const userRef = doc(db, 'user_profiles', userId);
  const publicRef = doc(db, 'public_profiles', userId);
  const snap = await getDoc(userRef);
  if (!snap.exists()) {
    throw new Error('Member not found.');
  }
  const existing = snap.data();

  // Enforce unique Roll No and Register No across members
  const nextRoll = patch.rollNumber !== undefined ? patch.rollNumber.trim().toUpperCase().slice(0, 32) : undefined;
  const nextReg =
    patch.registerNumber !== undefined ? patch.registerNumber.trim().toUpperCase().slice(0, 32) : undefined;

  if (nextRoll || nextReg) {
    const allUsersSnap = await getDocs(collection(db, 'user_profiles'));
    for (const d of allUsersSnap.docs) {
      if (d.id === userId) continue;
      const other = d.data();
      if (nextRoll && other.rollNumber && String(other.rollNumber).toUpperCase() === nextRoll) {
        throw new Error(`Roll No "${nextRoll}" is already assigned to another member.`);
      }
      if (nextReg && other.registerNumber && String(other.registerNumber).toUpperCase() === nextReg) {
        throw new Error(`Register Number "${nextReg}" is already assigned to another member.`);
      }
    }
  }

  const profileUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  const publicUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };

  if (patch.fullName !== undefined && patch.fullName.trim()) {
    profileUpdates.fullName = patch.fullName.trim().slice(0, 120);
    publicUpdates.fullName = patch.fullName.trim().slice(0, 120);
  }
  if (nextRoll !== undefined) profileUpdates.rollNumber = nextRoll;
  if (nextReg !== undefined) profileUpdates.registerNumber = nextReg;
  if (patch.status !== undefined) {
    profileUpdates.status = patch.status;
    publicUpdates.status = patch.status;
  }
  const targetEmail = typeof existing.email === 'string' ? existing.email.toLowerCase().trim() : '';
  const enforcedRole: UserRole = BOOTSTRAPPED_ADMIN_EMAILS.has(targetEmail) ? 'admin' : 'member';
  profileUpdates.role = enforcedRole;

  if (patch.unlinkYouTube) {
    const clearedYt = {
      youtubeChannelId: '',
      youtubeChannelTitle: '',
      youtubeChannelHandle: '',
      youtubeChannelAvatar: '',
      youtubeChannelUrl: '',
      youtubeSubscriberCount: 0,
    };
    Object.assign(profileUpdates, clearedYt);
    Object.assign(publicUpdates, clearedYt);
  }

  try {
    await updateDoc(userRef, profileUpdates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `user_profiles/${userId}`);
  }

  if (Object.keys(publicUpdates).length > 1) {
    await updateDoc(publicRef, publicUpdates).catch(() => null);
  }
  if (enforcedRole === 'member') {
    await deleteDoc(doc(db, 'admins', userId)).catch(() => null);
  }

  await writeAuditLog('UPDATE_USER', 'user', userId, `Updated member ${existing.fullName || userId}`);
  const fresh = await getDoc(userRef);
  return { user: mapUserDocToAppUser(userId, fresh.data() || { ...existing, ...profileUpdates }) };
}

export async function adminApproveAllPending(): Promise<{ approvedCount: number }> {
  await requireAdminActor();
  const [snap, pubSnap] = await Promise.all([
    getDocs(collection(db, 'user_profiles')),
    getDocs(collection(db, 'public_profiles')),
  ]);
  const pendingDocs = snap.docs.filter((d) => d.data().status === 'pending');
  if (pendingDocs.length === 0) return { approvedCount: 0 };

  const existingPublicIds = new Set(pubSnap.docs.map((d) => d.id));
  const ops: BatchOp[] = [];
  for (const d of pendingDocs) {
    ops.push((b) =>
      b.update(doc(db, 'user_profiles', d.id), { status: 'approved', updatedAt: serverTimestamp() })
    );
    if (existingPublicIds.has(d.id)) {
      ops.push((b) =>
        b.update(doc(db, 'public_profiles', d.id), { status: 'approved', updatedAt: serverTimestamp() })
      );
    }
  }
  await commitChunkedOps(ops);
  await writeAuditLog('APPROVE_ALL_PENDING', 'user', 'bulk', `Approved ${pendingDocs.length} pending member(s)`);
  return { approvedCount: pendingDocs.length };
}

export async function adminDeleteUser(userId: string): Promise<{ ok: boolean }> {
  const actor = await requireAdminActor();
  if (actor.uid === userId) {
    throw new Error('You cannot delete your own administrator account.');
  }

  const [attSnap, badgeSnap] = await Promise.all([
    getDocs(query(collection(db, 'attendance'), where('userId', '==', userId))),
    getDocs(query(collection(db, 'user_badges'), where('userId', '==', userId))),
  ]);

  const ops: BatchOp[] = [
    (b) => b.delete(doc(db, 'user_profiles', userId)),
    (b) => b.delete(doc(db, 'public_profiles', userId)),
    (b) => b.delete(doc(db, 'admins', userId)),
  ];
  for (const d of attSnap.docs) {
    ops.push((b) => b.delete(d.ref));
  }
  for (const d of badgeSnap.docs) {
    ops.push((b) => b.delete(d.ref));
  }
  await commitChunkedOps(ops);
  await writeAuditLog(
    'DELETE_USER',
    'user',
    userId,
    `Deleted member ${userId}, ${attSnap.size} attendance record(s), and ${badgeSnap.size} badge award(s)`
  );
  return { ok: true };
}

export async function adminStartYouTubeLivestream(input: {
  youtubeUrl: string;
  title: string;
  customCode?: string;
}): Promise<{ liveStream: LiveStream; code: string }> {
  const actor = await requireAdminActor();
  const videoId = extractYouTubeVideoId(input.youtubeUrl);
  if (!videoId) {
    throw new Error('Please paste a valid YouTube Livestream URL or 11-character Video ID.');
  }
  const title = clampString(input.title, 200) || 'SodaCraftTamil Live Stream';
  const settings = await loadGeneralSettings();
  const code = (input.customCode?.trim().toUpperCase() || generateRandomAttendanceCode()).slice(0, 64);
  if (code.length < 3) {
    throw new Error('Attendance code must be at least 3 characters.');
  }
  const codeHash = await sha256Hex(`${videoId}:${code}`);
  const codeHint = buildCodeHint(code);
  const nowIso = new Date().toISOString();

  // End any currently active live streams first
  const existingStreams = await listLivestreams();
  const batch = writeBatch(db);
  for (const s of existingStreams) {
    if (s.status === 'live' && s.videoId !== videoId) {
      batch.update(doc(db, 'livestreams', s.videoId), {
        status: 'ended',
        attendanceOpen: false,
        endedAt: nowIso,
        updatedAt: serverTimestamp(),
      });
    }
  }

  const streamRef = doc(db, 'livestreams', videoId);
  const existingTarget = await getDoc(streamRef);
  const safePoints = Math.max(1, Math.min(100, Math.trunc(Number(settings.pointsPerAttendance) || 10)));
  const safeAttendanceCount = existingTarget.exists()
    ? Math.max(0, Math.trunc(Number(existingTarget.data().attendanceCount || 0)))
    : 0;

  const basePayload = {
    videoId,
    isPublic: true,
    title,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    channelId: clampString(settings.youtubeChannelId || '', 128),
    channelName: clampString(settings.youtubeChannelName || 'SodaCraftTamil', 120) || 'SodaCraftTamil',
    channelLogo: clampString(settings.youtubeChannelLogo || DEFAULT_CHANNEL_LOGO, 1024),
    youtubeUrl: `https://www.youtube.com/watch?v=${videoId}`,
    startedAt: existingTarget.exists() ? toIsoString(existingTarget.data().startedAt, nowIso).slice(0, 64) : nowIso,
    endedAt: '',
    status: 'live' as const,
    attendanceOpen: true,
    attendanceCount: safeAttendanceCount,
    codeHash,
    codeHint,
    pointsPerAttendance: safePoints,
    updatedAt: serverTimestamp(),
  };

  if (existingTarget.exists()) {
    batch.update(streamRef, basePayload);
  } else {
    batch.set(streamRef, {
      ...basePayload,
      createdAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'admin_codes', videoId), {
    videoId,
    code,
    codeHint,
    createdBy: actor.email!.toLowerCase().slice(0, 254),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `livestreams/${videoId}`);
  }
  await writeAuditLog('START_LIVESTREAM', 'livestream', videoId, `Activated YouTube livestream "${title}"`);
  return { liveStream: mapLivestreamDoc(videoId, basePayload), code };
}

export async function adminGenerateStreamCode(
  videoId: string,
  customCode?: string
): Promise<{ code: string }> {
  const actor = await requireAdminActor();
  const streamRef = doc(db, 'livestreams', videoId);
  const snap = await getDoc(streamRef);
  if (!snap.exists()) {
    throw new Error('Livestream not found.');
  }
  const code = (customCode?.trim().toUpperCase() || generateRandomAttendanceCode()).slice(0, 64);
  if (code.length < 3) {
    throw new Error('Attendance code must be at least 3 characters.');
  }
  const codeHash = await sha256Hex(`${videoId}:${code}`);
  const codeHint = buildCodeHint(code);

  const batch = writeBatch(db);
  batch.update(streamRef, {
    codeHash,
    codeHint,
    attendanceOpen: true,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'admin_codes', videoId), {
    videoId,
    code,
    codeHint,
    createdBy: actor.email!.toLowerCase().slice(0, 254),
    updatedAt: serverTimestamp(),
  });
  await batch.commit();
  await writeAuditLog('GENERATE_CODE', 'livestream', videoId, `Activated attendance code (${codeHint})`);
  return { code };
}

export async function adminToggleStreamAttendance(videoId: string, open: boolean): Promise<{ ok: boolean }> {
  await requireAdminActor();
  await updateDoc(doc(db, 'livestreams', videoId), {
    attendanceOpen: Boolean(open),
    updatedAt: serverTimestamp(),
  });
  await writeAuditLog('TOGGLE_ATTENDANCE', 'livestream', videoId, open ? 'Opened attendance gate' : 'Closed attendance gate');
  return { ok: true };
}

export async function adminEndLivestream(videoId: string): Promise<{ ok: boolean }> {
  await requireAdminActor();
  await updateDoc(doc(db, 'livestreams', videoId), {
    status: 'ended',
    attendanceOpen: false,
    endedAt: new Date().toISOString(),
    updatedAt: serverTimestamp(),
  });
  await writeAuditLog('END_LIVESTREAM', 'livestream', videoId, `Ended livestream ${videoId}`);
  return { ok: true };
}

export async function adminSyncYouTubeLivestream(force = false): Promise<{
  liveStream: LiveStream | null;
  code?: string;
  autoActivated: boolean;
  autoEnded: boolean;
  endedTitle?: string;
  detected: YouTubeDetectionResult | null;
  error: string | null;
}> {
  await requireAdminActor();

  const [settings, streams, detected] = await Promise.all([
    loadGeneralSettings(),
    listLivestreams().catch(() => [] as LiveStream[]),
    detectYouTubeLivestream(force),
  ]);

  // Auto-backfill real YouTube Channel ID / logo into settings if not yet saved
  if (
    detected?.channel.channelId &&
    (!settings.youtubeChannelId ||
      (detected.channel.channelLogo && settings.youtubeChannelLogo === DEFAULT_CHANNEL_LOGO))
  ) {
    try {
      await setDoc(doc(db, 'app_settings', 'general'), {
        youtubeChannelHandle: settings.youtubeChannelHandle.startsWith('@')
          ? settings.youtubeChannelHandle
          : `@${settings.youtubeChannelHandle}`,
        youtubeChannelId: clampString(settings.youtubeChannelId || detected.channel.channelId, 128),
        youtubeChannelName: clampString(settings.youtubeChannelName || detected.channel.channelName || 'SodaCraftTamil', 120),
        youtubeChannelLogo: clampString(
          settings.youtubeChannelLogo && settings.youtubeChannelLogo !== DEFAULT_CHANNEL_LOGO
            ? settings.youtubeChannelLogo
            : detected.channel.channelLogo || DEFAULT_CHANNEL_LOGO,
          1024
        ),
        pointsPerAttendance: settings.pointsPerAttendance,
        autoApproveRegistrations: settings.autoApproveRegistrations,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal
    }
  }

  const activeFirestore = streams.find((s) => s.status === 'live') || null;

  if (!detected) {
    return {
      liveStream: activeFirestore,
      autoActivated: false,
      autoEnded: false,
      detected: null,
      error: 'Could not reach YouTube right now. Showing current Firebase state.',
    };
  }

  // Case 1: YouTube reports a LIVE stream right now
  if (detected.liveStream) {
    const ytLive = detected.liveStream;
    if (!activeFirestore || activeFirestore.videoId !== ytLive.videoId) {
      const started = await adminStartYouTubeLivestream({
        youtubeUrl: ytLive.youtubeUrl,
        title: ytLive.title,
      });
      return {
        liveStream: {
          ...started.liveStream,
          concurrentViewers: ytLive.concurrentViewers,
          watchingText: ytLive.watchingText,
          autoDetected: true,
        },
        code: started.code,
        autoActivated: true,
        autoEnded: false,
        detected,
        error: null,
      };
    }

    return {
      liveStream: {
        ...activeFirestore,
        concurrentViewers: ytLive.concurrentViewers,
        watchingText: ytLive.watchingText,
        autoDetected: true,
      },
      autoActivated: false,
      autoEnded: false,
      detected,
      error: null,
    };
  }

  // Case 2: No live stream on YouTube, but Firestore has one active that now appears in recent ended streams
  if (
    activeFirestore &&
    detected.recentStreams.some((r) => r.videoId === activeFirestore.videoId)
  ) {
    await adminEndLivestream(activeFirestore.videoId);
    return {
      liveStream: null,
      autoActivated: false,
      autoEnded: true,
      endedTitle: activeFirestore.title,
      detected,
      error: null,
    };
  }

  return {
    liveStream: activeFirestore,
    autoActivated: false,
    autoEnded: false,
    detected,
    error: null,
  };
}

async function recalculateAffectedUserStats(userIds: Set<string>) {
  if (userIds.size === 0) return;
  const allAttSnap = await getDocs(collection(db, 'attendance'));
  const byUser = new Map<string, { points: number; count: number; dates: string[] }>();

  for (const d of allAttSnap.docs) {
    const data = d.data();
    const uid = String(data.userId || '');
    if (!userIds.has(uid)) continue;
    const prev = byUser.get(uid) || { points: 0, count: 0, dates: [] };
    prev.points += typeof data.pointsAwarded === 'number' ? data.pointsAwarded : 10;
    prev.count += 1;
    prev.dates.push(toIsoString(data.markedAt));
    byUser.set(uid, prev);
  }

  const ops: BatchOp[] = [];
  for (const uid of userIds) {
    const agg = byUser.get(uid) || { points: 0, count: 0, dates: [] };
    const sortedDates = agg.dates.sort().slice(-50);
    const uSnap = await getDoc(doc(db, 'user_profiles', uid));
    if (uSnap.exists()) {
      ops.push((b) =>
        b.update(doc(db, 'user_profiles', uid), {
          points: agg.points,
          streamsAttended: agg.count,
          updatedAt: serverTimestamp(),
        })
      );
    }
    const pSnap = await getDoc(doc(db, 'public_profiles', uid));
    if (pSnap.exists()) {
      ops.push((b) =>
        b.update(doc(db, 'public_profiles', uid), {
          points: agg.points,
          streamsAttended: agg.count,
          recentAttendanceDates: sortedDates,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }
  await commitChunkedOps(ops);
}

export async function adminDeleteLivestream(videoId: string): Promise<{ ok: boolean }> {
  await requireAdminActor();
  const attSnap = await getDocs(query(collection(db, 'attendance'), where('videoId', '==', videoId)));
  const affectedUsers = new Set<string>();

  const ops: BatchOp[] = [
    (b) => b.delete(doc(db, 'livestreams', videoId)),
    (b) => b.delete(doc(db, 'admin_codes', videoId)),
  ];
  for (const d of attSnap.docs) {
    affectedUsers.add(String(d.data().userId || ''));
    ops.push((b) => b.delete(d.ref));
  }
  await commitChunkedOps(ops);
  await recalculateAffectedUserStats(affectedUsers);
  await writeAuditLog('DELETE_LIVESTREAM', 'livestream', videoId, `Deleted livestream ${videoId} and ${attSnap.size} attendance row(s)`);
  return { ok: true };
}

export async function adminClearEndedLivestreams(): Promise<{ deletedCount: number }> {
  await requireAdminActor();
  const streams = await listLivestreams();
  const ended = streams.filter((s) => s.status === 'ended');
  for (const s of ended) {
    await adminDeleteLivestream(s.videoId);
  }
  return { deletedCount: ended.length };
}

export async function adminManualAttendance(input: {
  userId: string;
  videoId: string;
  reason?: string;
}): Promise<{ ok: boolean }> {
  await requireAdminActor();
  const { userId, videoId, reason } = input;
  if (!userId || !videoId) {
    throw new Error('Select both a member and a livestream.');
  }

  const [userSnap, streamSnap, publicSnap] = await Promise.all([
    getDoc(doc(db, 'user_profiles', userId)),
    getDoc(doc(db, 'livestreams', videoId)),
    getDoc(doc(db, 'public_profiles', userId)),
  ]);
  if (!userSnap.exists()) throw new Error('Selected member not found.');
  if (!streamSnap.exists()) throw new Error('Selected livestream not found.');

  const recordId = `${videoId}_${userId}`;
  const attRef = doc(db, 'attendance', recordId);
  if ((await getDoc(attRef)).exists()) {
    throw new Error('This member is already marked present for that livestream.');
  }

  const streamData = streamSnap.data();
  const userData = userSnap.data();
  const pointsAwarded =
    typeof streamData.pointsPerAttendance === 'number' && streamData.pointsPerAttendance >= 1
      ? streamData.pointsPerAttendance
      : 10;
  const nowIso = new Date().toISOString();
  const existingRecent: string[] = Array.isArray(publicSnap.data()?.recentAttendanceDates)
    ? publicSnap.data()!.recentAttendanceDates
    : [];

  const batch = writeBatch(db);
  batch.set(attRef, {
    recordId,
    userId,
    videoId,
    streamTitle: String(streamData.title || 'Livestream').slice(0, 200),
    streamDate: toIsoString(streamData.startedAt, nowIso).slice(0, 64),
    youtubeUrl: String(streamData.youtubeUrl || '').slice(0, 512),
    thumbnailUrl: String(streamData.thumbnailUrl || '').slice(0, 1024),
    pointsAwarded,
    source: 'manual',
    codeHash: '',
    markedAt: nowIso,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'user_profiles', userId), {
    points: Number(userData.points || 0) + pointsAwarded,
    streamsAttended: Number(userData.streamsAttended || 0) + 1,
    lastAttendedVideoId: videoId,
    updatedAt: serverTimestamp(),
  });
  if (publicSnap.exists()) {
    batch.update(doc(db, 'public_profiles', userId), {
      points: Number(userData.points || 0) + pointsAwarded,
      streamsAttended: Number(userData.streamsAttended || 0) + 1,
      lastAttendedVideoId: videoId,
      recentAttendanceDates: [...existingRecent, nowIso].slice(-50),
      updatedAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'livestreams', videoId), {
    attendanceCount: Number(streamData.attendanceCount || 0) + 1,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  await writeAuditLog(
    'MANUAL_ATTENDANCE',
    'attendance',
    recordId,
    `Marked ${userData.fullName || userId} present for "${streamData.title}"${reason ? ` (${reason})` : ''}`
  );
  return { ok: true };
}

export async function adminDeleteAttendanceRecord(recordId: string): Promise<{ ok: boolean }> {
  await requireAdminActor();
  const ref = doc(db, 'attendance', recordId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return { ok: true };
  const data = snap.data();
  const userId = String(data.userId || '');
  const videoId = String(data.videoId || '');

  await deleteDoc(ref);
  await recalculateAffectedUserStats(new Set([userId]));

  const streamRef = doc(db, 'livestreams', videoId);
  const streamSnap = await getDoc(streamRef);
  if (streamSnap.exists()) {
    await updateDoc(streamRef, {
      attendanceCount: Math.max(0, Number(streamSnap.data().attendanceCount || 0) - 1),
      updatedAt: serverTimestamp(),
    });
  }
  await writeAuditLog('DELETE_ATTENDANCE', 'attendance', recordId, `Removed attendance record ${recordId}`);
  return { ok: true };
}

export async function adminClearAttendance(videoId?: string): Promise<{ deletedCount: number }> {
  await requireAdminActor();
  const snap =
    videoId && videoId !== 'all'
      ? await getDocs(query(collection(db, 'attendance'), where('videoId', '==', videoId)))
      : await getDocs(collection(db, 'attendance'));

  if (snap.empty) return { deletedCount: 0 };
  const affectedUsers = new Set<string>();
  const affectedStreams = new Set<string>();

  const ops: BatchOp[] = [];
  for (const d of snap.docs) {
    affectedUsers.add(String(d.data().userId || ''));
    affectedStreams.add(String(d.data().videoId || ''));
    ops.push((b) => b.delete(d.ref));
  }
  await commitChunkedOps(ops);
  await recalculateAffectedUserStats(affectedUsers);

  for (const vid of affectedStreams) {
    const remaining = await getDocs(query(collection(db, 'attendance'), where('videoId', '==', vid)));
    const sRef = doc(db, 'livestreams', vid);
    if ((await getDoc(sRef)).exists()) {
      await updateDoc(sRef, { attendanceCount: remaining.size, updatedAt: serverTimestamp() });
    }
  }
  await writeAuditLog('CLEAR_ATTENDANCE', 'attendance', videoId || 'all', `Cleared ${snap.size} attendance record(s)`);
  return { deletedCount: snap.size };
}

export async function adminCreateNotice(input: {
  title: string;
  category: CommunityNotice['category'];
  eventDate?: string;
  body: string;
  isPinned: boolean;
}): Promise<{ ok: boolean }> {
  await requireAdminActor();
  const title = clampString(input.title, 120);
  const body = clampString(input.body, 500);
  if (!title || !body) {
    throw new Error('Notice title and message are required.');
  }
  const validCategories: CommunityNotice['category'][] = ['Event', 'Schedule', 'Giveaway', 'Update'];
  const category = validCategories.includes(input.category) ? input.category : 'Update';
  const numericId = Date.now();
  const noticeId = `notice_${numericId}`;
  await setDoc(doc(db, 'community_notices', noticeId), {
    noticeId,
    numericId,
    isPublished: true,
    title,
    category,
    body,
    eventDate: clampString(input.eventDate || '', 64),
    isPinned: Boolean(input.isPinned),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await writeAuditLog('CREATE_NOTICE', 'notice', noticeId, `Published notice "${title}"`);
  return { ok: true };
}

export async function adminUpdateNotice(numericId: number, patch: { isPinned: boolean }): Promise<{ ok: boolean }> {
  await requireAdminActor();
  await updateDoc(doc(db, 'community_notices', `notice_${numericId}`), {
    isPinned: Boolean(patch.isPinned),
    updatedAt: serverTimestamp(),
  });
  return { ok: true };
}

export async function adminDeleteNotice(numericId: number): Promise<{ ok: boolean }> {
  await requireAdminActor();
  await deleteDoc(doc(db, 'community_notices', `notice_${numericId}`));
  await writeAuditLog('DELETE_NOTICE', 'notice', `notice_${numericId}`, 'Deleted community notice');
  return { ok: true };
}

export async function adminClearNotices(): Promise<{ deletedCount: number }> {
  await requireAdminActor();
  const snap = await getDocs(collection(db, 'community_notices'));
  await commitChunkedOps(snap.docs.map((d) => (b) => b.delete(d.ref)));
  return { deletedCount: snap.size };
}

export async function adminCreatePoll(input: { question: string; options: string[] }): Promise<{ ok: boolean }> {
  await requireAdminActor();
  const question = clampString(input.question, 160);
  if (!question) {
    throw new Error('Poll question is required.');
  }
  const cleanOptions = input.options.map((o) => clampString(o, 100)).filter(Boolean).slice(0, 6);
  if (cleanOptions.length < 2) {
    throw new Error('Provide at least 2 poll options.');
  }
  const numericId = Date.now();
  const pollId = `poll_${numericId}`;
  await setDoc(doc(db, 'community_polls', pollId), {
    pollId,
    numericId,
    isPublished: true,
    question,
    options: cleanOptions,
    optionCounts: cleanOptions.map(() => 0),
    totalVotes: 0,
    isOpen: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  await writeAuditLog('CREATE_POLL', 'poll', pollId, `Published poll "${question}"`);
  return { ok: true };
}

export async function adminUpdatePoll(numericId: number, patch: { isOpen: boolean }): Promise<{ ok: boolean }> {
  await requireAdminActor();
  await updateDoc(doc(db, 'community_polls', `poll_${numericId}`), {
    isOpen: Boolean(patch.isOpen),
    updatedAt: serverTimestamp(),
  });
  return { ok: true };
}

export async function adminDeletePoll(numericId: number): Promise<{ ok: boolean }> {
  await requireAdminActor();
  const pollId = `poll_${numericId}`;
  const votesSnap = await getDocs(collection(db, 'community_polls', pollId, 'votes'));
  const ops: BatchOp[] = votesSnap.docs.map((v) => (b) => b.delete(v.ref));
  ops.push((b) => b.delete(doc(db, 'community_polls', pollId)));
  await commitChunkedOps(ops);
  await writeAuditLog('DELETE_POLL', 'poll', pollId, 'Deleted community poll');
  return { ok: true };
}

export async function adminClearClosedPolls(): Promise<{ deletedCount: number }> {
  await requireAdminActor();
  const snap = await getDocs(collection(db, 'community_polls'));
  const closed = snap.docs.filter((d) => !d.data().isOpen);
  for (const d of closed) {
    const numId = Number(d.data().numericId || 0);
    if (numId) await adminDeletePoll(numId);
  }
  return { deletedCount: closed.length };
}

export async function adminListCustomBadgesAndAwards(): Promise<{
  badges: CustomBadge[];
  awards: UserBadgeAward[];
}> {
  await requireAdminActor();
  const [badgesSnap, awardsSnap, usersSnap] = await Promise.all([
    getDocs(collection(db, 'custom_badges')),
    getDocs(collection(db, 'user_badges')),
    getDocs(collection(db, 'user_profiles')),
  ]);

  const userMap = new Map<string, AppUser>();
  for (const d of usersSnap.docs) {
    userMap.set(d.id, mapUserDocToAppUser(d.id, d.data()));
  }

  const countByBadge = new Map<string, number>();
  const awards: UserBadgeAward[] = awardsSnap.docs
    .map((d) => {
      const base = mapUserBadgeAwardDoc(d.id, d.data());
      countByBadge.set(base.badgeId, (countByBadge.get(base.badgeId) || 0) + 1);
      const u = userMap.get(base.userId);
      return {
        ...base,
        userName: u?.youtubeChannelTitle || u?.fullName || 'Member',
        userEmail: u?.email || '',
        userRollNumber: u?.rollNumber || null,
        userPhotoUrl: u?.youtubeChannelAvatar || u?.photoUrl || '',
      };
    })
    .sort((a, b) => new Date(b.awardedAt).getTime() - new Date(a.awardedAt).getTime());

  const badges: CustomBadge[] = badgesSnap.docs
    .map((d) => mapCustomBadgeDoc(d.id, d.data(), countByBadge.get(d.id) || 0))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

  return { badges, awards };
}

export async function adminCreateCustomBadge(input: {
  title?: string;
  description?: string;
  tier?: BadgeTier;
  icon?: CustomBadgeIcon;
  imageUrl?: string;
  showBorder?: boolean;
}): Promise<{ badge: CustomBadge }> {
  const actor = await requireAdminActor();
  const title = clampString(input.title, 60);
  const description = clampString(input.description, 200);
  if (!title || !description) {
    throw new Error('Badge title and description are required.');
  }

  const badgeId = `badge_${Date.now()}`;
  const tier = sanitizeBadgeTier(input.tier);
  const icon = sanitizeBadgeIcon(input.icon);
  const imageUrl = clampString(input.imageUrl || '', 160000);
  const showBorder = input.showBorder !== false;
  const createdBy = clampString(actor.displayName || 'SodaCraftTamil Admin', 120) || 'SodaCraftTamil Admin';

  const payload = {
    badgeId,
    isActive: true,
    title,
    description,
    tier,
    icon,
    imageUrl,
    showBorder,
    createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'custom_badges', badgeId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `custom_badges/${badgeId}`);
  }
  await writeAuditLog('CREATE_CUSTOM_BADGE', 'custom_badge', badgeId, `Created custom badge "${title}" (${tier})`);
  return { badge: mapCustomBadgeDoc(badgeId, payload, 0) };
}

export async function adminUpdateCustomBadge(
  badgeId: string,
  patch: Partial<Pick<CustomBadge, 'title' | 'description' | 'tier' | 'icon' | 'imageUrl' | 'showBorder' | 'isActive'>>
): Promise<{ ok: boolean }> {
  await requireAdminActor();
  const badgeRef = doc(db, 'custom_badges', badgeId);
  const snap = await getDoc(badgeRef);
  if (!snap.exists()) {
    throw new Error('Custom badge not found.');
  }
  const existing = snap.data();

  const nextTitle = patch.title !== undefined ? clampString(patch.title, 60) : String(existing.title || '');
  const nextDesc =
    patch.description !== undefined ? clampString(patch.description, 200) : String(existing.description || '');
  if (!nextTitle || !nextDesc) {
    throw new Error('Badge title and description cannot be empty.');
  }
  const nextTier = patch.tier !== undefined ? sanitizeBadgeTier(patch.tier) : sanitizeBadgeTier(existing.tier);
  const nextIcon = patch.icon !== undefined ? sanitizeBadgeIcon(patch.icon) : sanitizeBadgeIcon(existing.icon);
  const nextImageUrl =
    patch.imageUrl !== undefined ? clampString(patch.imageUrl, 160000) : String(existing.imageUrl || '');
  const nextShowBorder =
    patch.showBorder !== undefined ? Boolean(patch.showBorder) : existing.showBorder !== false;
  const nextActive = patch.isActive !== undefined ? Boolean(patch.isActive) : existing.isActive !== false;

  const awardsSnap = await getDocs(query(collection(db, 'user_badges'), where('badgeId', '==', badgeId)));

  const ops: BatchOp[] = [
    (b) =>
      b.update(badgeRef, {
        title: nextTitle,
        description: nextDesc,
        tier: nextTier,
        icon: nextIcon,
        imageUrl: nextImageUrl,
        showBorder: nextShowBorder,
        isActive: nextActive,
        updatedAt: serverTimestamp(),
      }),
  ];

  // Keep denormalized badge display metadata synchronized across all awarded users
  for (const awardDoc of awardsSnap.docs) {
    ops.push((b) =>
      b.update(awardDoc.ref, {
        badgeTitle: nextTitle,
        badgeDescription: nextDesc,
        badgeTier: nextTier,
        badgeIcon: nextIcon,
        badgeImageUrl: nextImageUrl,
        badgeShowBorder: nextShowBorder,
        updatedAt: serverTimestamp(),
      })
    );
  }

  try {
    await commitChunkedOps(ops);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `custom_badges/${badgeId}`);
  }
  invalidatePublicAwardsCache();
  await writeAuditLog('UPDATE_CUSTOM_BADGE', 'custom_badge', badgeId, `Updated custom badge "${nextTitle}"`);
  return { ok: true };
}

export async function adminDeleteCustomBadge(badgeId: string): Promise<{ ok: boolean }> {
  await requireAdminActor();
  const awardsSnap = await getDocs(query(collection(db, 'user_badges'), where('badgeId', '==', badgeId)));
  const ops: BatchOp[] = [(b) => b.delete(doc(db, 'custom_badges', badgeId))];
  for (const awardDoc of awardsSnap.docs) {
    ops.push((b) => b.delete(awardDoc.ref));
  }
  try {
    await commitChunkedOps(ops);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `custom_badges/${badgeId}`);
  }
  invalidatePublicAwardsCache();
  await writeAuditLog(
    'DELETE_CUSTOM_BADGE',
    'custom_badge',
    badgeId,
    `Deleted custom badge ${badgeId} and revoked ${awardsSnap.size} user award(s)`
  );
  return { ok: true };
}

export async function adminAwardCustomBadge(input: {
  badgeId: string;
  userId: string;
  note?: string;
}): Promise<{ award: UserBadgeAward }> {
  const actor = await requireAdminActor();
  const badgeId = clampString(input.badgeId, 128);
  const userId = clampString(input.userId, 128);
  if (!badgeId || !userId) {
    throw new Error('Select both a custom badge and a member.');
  }

  const [badgeSnap, userSnap] = await Promise.all([
    getDoc(doc(db, 'custom_badges', badgeId)),
    getDoc(doc(db, 'user_profiles', userId)),
  ]);
  if (!badgeSnap.exists()) {
    throw new Error('Selected custom badge does not exist.');
  }
  if (!userSnap.exists()) {
    throw new Error('Selected member does not exist.');
  }

  const badgeData = badgeSnap.data();
  const userData = userSnap.data();
  const awardId = `${badgeId}_${userId}`;
  const awardRef = doc(db, 'user_badges', awardId);
  const existingAward = await getDoc(awardRef);
  const note = clampString(input.note || '', 160);
  const awardedBy = clampString(actor.displayName || 'SodaCraftTamil Admin', 120) || 'SodaCraftTamil Admin';

  const badgeShowBorder = badgeData.showBorder !== false;

  if (existingAward.exists()) {
    try {
      await updateDoc(awardRef, {
        badgeTitle: clampString(badgeData.title, 60) || 'Custom Badge',
        badgeDescription: clampString(badgeData.description, 200) || 'Awarded by Admin',
        badgeTier: sanitizeBadgeTier(badgeData.tier),
        badgeIcon: sanitizeBadgeIcon(badgeData.icon),
        badgeImageUrl: clampString(badgeData.imageUrl || '', 160000),
        badgeShowBorder,
        note,
        awardedBy,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `user_badges/${awardId}`);
    }
    invalidatePublicAwardsCache();
    await writeAuditLog(
      'UPDATE_BADGE_AWARD',
      'user_badge',
      awardId,
      `Updated custom badge "${badgeData.title}" for ${userData.fullName || userId}`
    );
    const fresh = await getDoc(awardRef);
    return { award: mapUserBadgeAwardDoc(awardId, fresh.data() || {}) };
  }

  const payload = {
    awardId,
    badgeId,
    userId,
    isPublic: true,
    badgeTitle: clampString(badgeData.title, 60) || 'Custom Badge',
    badgeDescription: clampString(badgeData.description, 200) || 'Awarded by Admin',
    badgeTier: sanitizeBadgeTier(badgeData.tier),
    badgeIcon: sanitizeBadgeIcon(badgeData.icon),
    badgeImageUrl: clampString(badgeData.imageUrl || '', 160000),
    badgeShowBorder,
    note,
    awardedBy,
    awardedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(awardRef, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `user_badges/${awardId}`);
  }
  invalidatePublicAwardsCache();
  await writeAuditLog(
    'AWARD_CUSTOM_BADGE',
    'user_badge',
    awardId,
    `Awarded "${badgeData.title}" to ${userData.fullName || userId}${note ? ` (${note})` : ''}`
  );
  return { award: mapUserBadgeAwardDoc(awardId, payload) };
}

export async function adminRevokeCustomBadge(awardId: string): Promise<{ ok: boolean }> {
  await requireAdminActor();
  try {
    await deleteDoc(doc(db, 'user_badges', awardId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `user_badges/${awardId}`);
  }
  invalidatePublicAwardsCache();
  await writeAuditLog('REVOKE_CUSTOM_BADGE', 'user_badge', awardId, `Revoked badge award ${awardId}`);
  return { ok: true };
}

export async function adminGetAuditLogs(): Promise<{ logs: AuditLogEntry[] }> {
  await requireAdminActor();
  const snap = await getDocs(collection(db, 'audit_logs'));
  const logs: AuditLogEntry[] = snap.docs
    .map((d) => {
      const data = d.data();
      return {
        id: typeof data.numericId === 'number' ? data.numericId : 1,
        actorEmail: String(data.actorEmail || ''),
        action: String(data.action || ''),
        targetType: String(data.targetType || ''),
        targetId: String(data.targetId || ''),
        details: String(data.details || ''),
        createdAt: toIsoString(data.createdAt),
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return { logs };
}

export async function adminDeleteAuditLog(numericId: number): Promise<{ ok: boolean }> {
  await requireAdminActor();
  await deleteDoc(doc(db, 'audit_logs', `log_${numericId}`));
  return { ok: true };
}

export async function adminClearAuditLogs(): Promise<{ ok: boolean }> {
  await requireAdminActor();
  const snap = await getDocs(collection(db, 'audit_logs'));
  await commitChunkedOps(snap.docs.map((d) => (b) => b.delete(d.ref)));
  return { ok: true };
}

export async function adminGetSettings(): Promise<{ settings: Record<string, string> }> {
  await requireAdminActor();
  const s = await loadGeneralSettings();
  return {
    settings: {
      youtube_channel_handle: s.youtubeChannelHandle,
      youtube_channel_id: s.youtubeChannelId,
      youtube_channel_name: s.youtubeChannelName,
      youtube_channel_logo: s.youtubeChannelLogo,
      points_per_attendance: String(s.pointsPerAttendance),
      auto_approve_registrations: s.autoApproveRegistrations ? 'true' : 'false',
    },
  };
}

export async function adminSaveSettings(settings: Record<string, string>): Promise<{ ok: boolean }> {
  await requireAdminActor();
  const handle = clampString(settings.youtube_channel_handle || '@SodaCraftTamil', 80) || '@SodaCraftTamil';
  const channelName = clampString(settings.youtube_channel_name || 'SodaCraftTamil', 120) || 'SodaCraftTamil';
  const points = Math.max(1, Math.min(100, Math.round(Number(settings.points_per_attendance) || 10)));
  const payload = {
    youtubeChannelHandle: handle.startsWith('@') ? handle : `@${handle}`,
    youtubeChannelId: clampString(settings.youtube_channel_id || '', 128),
    youtubeChannelName: channelName,
    youtubeChannelLogo: clampString(settings.youtube_channel_logo || DEFAULT_CHANNEL_LOGO, 1024),
    pointsPerAttendance: points,
    autoApproveRegistrations: settings.auto_approve_registrations !== 'false',
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, 'app_settings', 'general'), payload);
  invalidateSettingsCache();
  await writeAuditLog('UPDATE_SETTINGS', 'settings', 'general', `Updated Firebase portal settings (${payload.youtubeChannelHandle})`);
  return { ok: true };
}

/* ============================================================================
 * CLIENT-SIDE CSV EXPORT & IMAGE COMPRESSION (100% Serverless Firebase)
 * ========================================================================== */

function escapeCsvCell(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function triggerCsvDownload(headers: string[], rows: unknown[][], filename: string): void {
  const lines = [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.map(escapeCsvCell).join(','))];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

export async function compressLocalImageToDataUrl(
  file: File,
  maxDimension = 960,
  maxBytes = 140_000
): Promise<string> {
  const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
  if (!allowedTypes.has(file.type.toLowerCase())) {
    throw new Error('Please choose a PNG, JPG, WEBP, or GIF image file.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Image file must be 8 MB or smaller.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Unable to read image file.'));
    };
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });

  if (rawDataUrl.length <= maxBytes && file.type === 'image/gif') {
    return rawDataUrl;
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file.'));
    el.src = rawDataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
  let width = Math.max(1, Math.round(img.width * scale));
  let height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return rawDataUrl.slice(0, maxBytes);

  for (let attempt = 0; attempt < 4; attempt++) {
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of [0.82, 0.68, 0.55]) {
      const candidate = canvas.toDataURL('image/webp', quality);
      if (candidate.length <= maxBytes) return candidate;
      const jpegCandidate = canvas.toDataURL('image/jpeg', quality);
      if (jpegCandidate.length <= maxBytes) return jpegCandidate;
    }

    width = Math.max(200, Math.round(width * 0.72));
    height = Math.max(200, Math.round(height * 0.72));
  }

  const finalOut = canvas.toDataURL('image/jpeg', 0.5);
  if (finalOut.length > maxBytes) {
    throw new Error('Image is still too large after compression. Please pick a smaller image.');
  }
  return finalOut;
}
