export type UserStatus = 'unregistered' | 'pending' | 'approved' | 'rejected' | 'suspended';
export type UserRole = 'member' | 'admin';

export type ProfileCardTheme =
  | 'white'
  | 'black'
  | 'red'
  | 'midnight'
  | 'emerald'
  | 'royal'
  | 'sunset'
  | 'glass';
export type ProfileAccentColor =
  | 'red'
  | 'gold'
  | 'emerald'
  | 'cyan'
  | 'violet'
  | 'rose'
  | 'amber'
  | 'lime';
export type ProfileAvatarFrame =
  | 'none'
  | 'accent'
  | 'gold'
  | 'glow'
  | 'rainbow'
  | 'fire'
  | 'cyber'
  | 'pixel';
export type ProfileAvatarShape = 'rounded' | 'circle' | 'hexagon' | 'square';
export type ProfileFontStyle =
  | 'outfit'
  | 'press-start'
  | 'orbitron'
  | 'cinzel'
  | 'bangers'
  | 'oswald'
  | 'jetbrains'
  | 'playfair';
export type ProfileBannerPreset =
  | 'none'
  | 'crimson-forge'
  | 'nether-portal'
  | 'emerald-craft'
  | 'golden-arena'
  | 'cyber-grid'
  | 'midnight-aurora'
  | 'sunset-drift';
export type ProfileAnimationType =
  | 'none'
  | 'aurora'
  | 'particles'
  | 'shimmer'
  | 'matrix'
  | 'starfield'
  | 'pulse-border'
  | 'cyber-scan'
  | 'confetti';
export type ProfileNameEffect = 'none' | 'gradient' | 'glow' | 'outline' | 'rainbow';

export interface AppUser {
  id: string;
  fullName: string;
  email: string;
  photoUrl: string;
  registerNumber: string | null;
  rollNumber: string | null;
  status: UserStatus;
  role: UserRole;
  points: number;
  bio: string;
  gamingHandle: string;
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
  youtubeChannelId?: string;
  youtubeChannelTitle?: string;
  youtubeChannelHandle?: string;
  youtubeChannelAvatar?: string;
  youtubeChannelUrl?: string;
  youtubeSubscriberCount?: number;
  registeredAt: string | null;
  createdAt: string;
}

export interface LiveStream {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  channelId?: string;
  channelName: string;
  channelLogo?: string;
  youtubeUrl: string;
  startedAt: string;
  endedAt: string | null;
  status: 'live' | 'ended';
  attendanceOpen: boolean;
  concurrentViewers?: number;
  watchingText?: string;
  autoDetected?: boolean;
  attendanceCount?: number;
}

export interface UpcomingStream {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  youtubeUrl: string;
  scheduledStartTime: string | null;
}

export interface RecentYouTubeStream {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  youtubeUrl: string;
  metaText: string;
}

export interface YouTubeDetectionResult {
  ok: boolean;
  checkedAt: string;
  channel: ChannelInfo;
  liveStream: {
    videoId: string;
    title: string;
    thumbnailUrl: string;
    youtubeUrl: string;
    concurrentViewers?: number;
    watchingText?: string;
  } | null;
  upcomingStreams: UpcomingStream[];
  recentStreams: RecentYouTubeStream[];
}

export interface ChannelInfo {
  channelId: string;
  channelHandle: string;
  channelName: string;
  channelLogo: string;
  channelUrl: string;
  subscriberCount?: number;
}

export interface LiveStatusResponse {
  configured: boolean;
  error: string | null;
  lastCheckedAt: string;
  channelInfo: ChannelInfo;
  liveStream: LiveStream | null;
  upcomingStreams: UpcomingStream[];
  recentYouTubeStreams?: RecentYouTubeStream[];
  youtubeAutoDetected?: boolean;
  currentAttendanceCount: number;
  activeCodeExpiresAt: string | null;
  communityStats: {
    registeredMembers: number;
    livestreamsTracked: number;
    totalAttendanceMarked: number;
  };
}

export interface RankTierInfo {
  name: string;
  currentPoints: number;
  nextTierName: string | null;
  nextTierPoints: number | null;
  progressPercent: number;
}

export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'crimson' | 'emerald';
export type CustomBadgeIcon =
  | 'crown'
  | 'trophy'
  | 'flame'
  | 'award'
  | 'zap'
  | 'shield'
  | 'star'
  | 'heart'
  | 'gem'
  | 'sparkles';

export interface AchievementBadge {
  id: string;
  label: string;
  badgeTitle: string;
  tier: BadgeTier;
  icon: string;
  description: string;
  unlocked: boolean;
}

export interface CustomBadge {
  id: string;
  title: string;
  description: string;
  tier: BadgeTier;
  icon: CustomBadgeIcon;
  imageUrl: string;
  showBorder: boolean;
  isActive: boolean;
  awardCount: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserBadgeAward {
  id: string;
  badgeId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  userRollNumber?: string | null;
  userPhotoUrl?: string;
  badgeTitle: string;
  badgeDescription: string;
  badgeTier: BadgeTier;
  badgeIcon: CustomBadgeIcon;
  badgeImageUrl: string;
  badgeShowBorder: boolean;
  note: string;
  awardedBy: string;
  awardedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  memberId: string;
  fullName: string;
  gamingHandle?: string;
  favoriteGame?: string;
  squadTag?: string;
  bio?: string;
  cardTheme?: ProfileCardTheme;
  accentColor?: ProfileAccentColor;
  avatarFrame?: ProfileAvatarFrame;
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
  rankTier?: string;
  photoUrl: string;
  youtubeChannelId?: string;
  youtubeChannelTitle?: string;
  youtubeChannelHandle?: string;
  youtubeChannelAvatar?: string;
  youtubeChannelUrl?: string;
  youtubeSubscriberCount?: number;
  streamsAttended: number;
  points: number;
  customBadges?: UserBadgeAward[];
}

export interface AttendanceRecord {
  serialNumber?: number;
  id: string;
  videoId: string;
  title: string;
  streamDate: string;
  markedAt: string;
  pointsAwarded: number;
  source: 'code' | 'manual';
  status?: string;
  youtubeUrl: string;
  thumbnailUrl?: string;
}

export interface DashboardResponse {
  user: AppUser;
  stats: {
    totalAttended: number;
    totalPoints: number;
    streak: number;
    attendancePercentage: number;
  };
  rankTier: RankTierInfo;
  achievements: AchievementBadge[];
  customBadges: UserBadgeAward[];
  alreadyMarkedCurrent: boolean;
  recentActivity: AttendanceRecord[];
}

export interface CommunityNotice {
  id: number;
  title: string;
  category: 'Event' | 'Schedule' | 'Giveaway' | 'Update';
  body: string;
  eventDate: string | null;
  isPinned: boolean;
  createdAt: string;
}

export interface CommunityPollOption {
  index: number;
  label: string;
  votes: number;
}

export interface CommunityPoll {
  id: number;
  question: string;
  options: CommunityPollOption[];
  totalVotes: number;
  isOpen: boolean;
  myVote: number | null;
  createdAt: string;
}

export interface PublicRosterMember {
  memberId: string;
  fullName: string;
  photoUrl: string;
  gamingHandle: string;
  favoriteGame: string;
  squadTag: string;
  bio: string;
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
  youtubeChannelId?: string;
  youtubeChannelTitle?: string;
  youtubeChannelHandle?: string;
  youtubeChannelAvatar?: string;
  youtubeChannelUrl?: string;
  youtubeSubscriberCount?: number;
  points: number;
  streamsAttended: number;
  rankTier: string;
  customBadges?: UserBadgeAward[];
}

export interface CommunityHubResponse {
  notices: CommunityNotice[];
  polls: CommunityPoll[];
  roster: PublicRosterMember[];
}

export interface AdminOverviewResponse {
  stats: {
    totalUsers: number;
    pendingUsers: number;
    totalLivestreams: number;
    totalAttendance: number;
    currentAttendanceCount: number;
  };
  activeStream: LiveStream | null;
  activeCodeMeta: {
    codeHint: string;
    plaintextCode?: string;
    expiresAt: string | null;
    isActive: boolean;
  } | null;
  recentRegistrations: AppUser[];
  recentLivestreams: LiveStream[];
  recentAttendance: AdminAttendanceRow[];
  integrations: {
    youtubeConfigured: boolean;
    discordConfigured: boolean;
  };
}

export interface AdminAttendanceRow {
  id: string;
  userId: string;
  videoId: string;
  fullName: string;
  email: string;
  registerNumber: string | null;
  rollNumber: string | null;
  youtubeChannelTitle?: string | null;
  youtubeChannelHandle?: string | null;
  streamTitle: string;
  streamDate: string;
  pointsAwarded: number;
  source: 'code' | 'manual';
  markedAt: string;
}

export interface AuditLogEntry {
  id: number;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export type AppPage =
  | 'home'
  | 'live'
  | 'leaderboard'
  | 'community'
  | 'about'
  | 'dashboard'
  | 'history'
  | 'admin';
