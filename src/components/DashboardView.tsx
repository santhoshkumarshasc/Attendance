import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  CalendarCheck,
  CheckCircle2,
  Crop,
  Download,
  ExternalLink,
  Eye,
  Film,
  Flame,
  Gamepad2,
  History,
  Image as ImageIcon,
  KeyRound,
  Lock,
  MessageSquare,
  Palette,
  Percent,
  Radio,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Sparkles,
  Tag,
  Trophy,
  Type,
  Upload,
  UserCheck,
  Wand2,
  X,
  Youtube,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../lib/api';
import {
  subscribeToPublicLivestreams,
  subscribeToUserAttendanceRecords,
} from '../lib/firebaseBackend';
import {
  ACCENT_STYLES,
  ANIMATION_OPTIONS,
  AVATAR_FRAME_OPTIONS,
  AVATAR_SHAPE_OPTIONS,
  BANNER_PRESET_STYLES,
  FONT_OPTIONS,
  NAME_EFFECT_OPTIONS,
  POPULAR_GOOGLE_FONTS,
  THEME_CARD_STYLES,
  getNameEffectClass,
  resolveProfileFontFamily,
  sanitizeAccentColor,
  sanitizeAnimationOpacity,
  sanitizeAvatarFrame,
  sanitizeAvatarShape,
  sanitizeBannerPreset,
  sanitizeCardAnimation,
  sanitizeCardTheme,
  sanitizeCustomFontName,
  sanitizeFontStyle,
  sanitizeNameEffect,
  useDynamicGoogleFont,
} from '../lib/profileStyles';
import {
  AchievementBadgeEmblem,
  CustomBadgeEmblem,
  EarnedBadgesStrip,
  getBadgeTierCardStyle,
} from './AchievementBadgeEmblem';
import { ImageCropModal } from './ImageCropModal';
import {
  ProfileAnimationLayer,
  ProfileBannerStrip,
  StyledProfileAvatar,
} from './ProfileAnimationLayer';
import type {
  AchievementBadge,
  AppPage,
  DashboardResponse,
  LiveStatusResponse,
  ProfileAccentColor,
  ProfileAnimationType,
  ProfileAvatarFrame,
  ProfileAvatarShape,
  ProfileBannerPreset,
  ProfileCardTheme,
  ProfileFontStyle,
  ProfileNameEffect,
} from '../types/app';

interface DashboardViewProps {
  liveStatus: LiveStatusResponse | null;
  onRefreshLive: () => Promise<void>;
  onNavigate: (page: AppPage) => void;
  openCustomizeSignal?: number;
}

type CustomizeTab = 'identity' | 'banner' | 'animations' | 'gaming';

const GAME_PRESETS = ['Minecraft', 'BGMI', 'Valorant', 'GTA V', 'Free Fire', 'Fortnite'] as const;
const SQUAD_PRESETS = ['Builder', 'PvP Pro', 'OG Viewer', 'Redstone Pro', 'Night Owl', 'Strategist'] as const;
const MOOD_PRESETS = ['Ready for Stream', 'Grinding XP', 'Building Bases', 'PvP Mode', 'Chill Vibes'] as const;

export function DashboardView({
  liveStatus,
  onRefreshLive,
  onNavigate,
  openCustomizeSignal = 0,
}: DashboardViewProps) {
  const {
    user,
    firebaseUser,
    loading: authLoading,
    refreshProfile,
    updateProfile,
    linkYouTubeChannel,
    syncYouTubeProfile,
    signInWithGoogle,
    authBusy,
  } = useAuth();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const ytInputRef = React.useRef<HTMLInputElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState('');
  const [submittingCode, setSubmittingCode] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeSuccess, setCodeSuccess] = useState<string | null>(null);
  const [newlyUnlockedBadges, setNewlyUnlockedBadges] = useState<AchievementBadge[]>([]);
  const [ytSyncStatus, setYtSyncStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [ytChannelInput, setYtChannelInput] = useState('');

  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [customizeTab, setCustomizeTab] = useState<CustomizeTab>('identity');
  const [editName, setEditName] = useState('');
  const [editHandle, setEditHandle] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editStatusMood, setEditStatusMood] = useState('');
  const [editFavoriteGame, setEditFavoriteGame] = useState('');
  const [editSquadTag, setEditSquadTag] = useState('');
  const [editDiscordTag, setEditDiscordTag] = useState('');
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [editBannerUrl, setEditBannerUrl] = useState('');
  const [editBannerPreset, setEditBannerPreset] = useState<ProfileBannerPreset>('none');
  const [editTheme, setEditTheme] = useState<ProfileCardTheme>('white');
  const [editAccent, setEditAccent] = useState<ProfileAccentColor>('red');
  const [editAvatarFrame, setEditAvatarFrame] = useState<ProfileAvatarFrame>('none');
  const [editAvatarShape, setEditAvatarShape] = useState<ProfileAvatarShape>('rounded');
  const [editFontStyle, setEditFontStyle] = useState<ProfileFontStyle>('outfit');
  const [editCustomFontName, setEditCustomFontName] = useState('');
  const [editCardAnimation, setEditCardAnimation] = useState<ProfileAnimationType>('none');
  const [editCustomAnimationUrl, setEditCustomAnimationUrl] = useState('');
  const [editAnimationOpacity, setEditAnimationOpacity] = useState(45);
  const [editNameEffect, setEditNameEffect] = useState<ProfileNameEffect>('none');
  const [editShowHandlePublic, setEditShowHandlePublic] = useState(true);
  const [editShowGamePublic, setEditShowGamePublic] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [cropTarget, setCropTarget] = useState<{
    mode: 'avatar' | 'banner';
    src: string;
    revokeOnClose?: boolean;
  } | null>(null);

  // Dynamically load user's active Google Font and live preview Google Font
  useDynamicGoogleFont(user?.customFontName || data?.user?.customFontName);
  useDynamicGoogleFont(customizerOpen ? editCustomFontName : '');

  const closeCropper = () => {
    setCropTarget((prev) => {
      if (prev?.revokeOnClose && prev.src.startsWith('blob:')) {
        URL.revokeObjectURL(prev.src);
      }
      return null;
    });
  };

  useEffect(() => {
    return () => {
      setCropTarget((prev) => {
        if (prev?.revokeOnClose && prev.src.startsWith('blob:')) {
          URL.revokeObjectURL(prev.src);
        }
        return null;
      });
    };
  }, []);

  const loadDashboard = React.useCallback((silent = false) => {
    if (!user || !firebaseUser) {
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    apiRequest<DashboardResponse>('/api/dashboard', { requireAuth: true })
      .then((res) => setData(res))
      .catch(() => {})
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, [user, firebaseUser]);

  useEffect(() => {
    loadDashboard(Boolean(data && data.user.id === firebaseUser?.uid));
  }, [user?.id, user?.points, firebaseUser?.uid, loadDashboard]);

  useEffect(() => {
    if (!firebaseUser?.uid) return;
    const unsubAtt = subscribeToUserAttendanceRecords(firebaseUser.uid, () => {
      loadDashboard(true);
    });
    const unsubStreams = subscribeToPublicLivestreams(() => {
      loadDashboard(true);
    });
    return () => {
      unsubAtt();
      unsubStreams();
    };
  }, [firebaseUser?.uid, loadDashboard]);

  useEffect(() => {
    if (!user) return;
    setData((prev) => (prev && prev.user.id === user.id ? { ...prev, user } : prev));
  }, [user]);

  const openCustomizer = () => {
    const current = user || data?.user;
    if (!current) return;
    setEditName(current.fullName);
    setEditHandle(current.gamingHandle || '');
    setEditBio(current.bio || '');
    setEditStatusMood(current.statusMood || '');
    setEditFavoriteGame(current.favoriteGame || '');
    setEditSquadTag(current.squadTag || '');
    setEditDiscordTag(current.discordTag || '');
    setEditPhotoUrl(current.photoUrl || '');
    setEditBannerUrl(current.bannerUrl || '');
    setEditBannerPreset(sanitizeBannerPreset(current.bannerPreset));
    setEditTheme(sanitizeCardTheme(current.cardTheme || 'white'));
    setEditAccent(sanitizeAccentColor(current.accentColor));
    setEditAvatarFrame(sanitizeAvatarFrame(current.avatarFrame));
    setEditAvatarShape(sanitizeAvatarShape(current.avatarShape));
    setEditFontStyle(sanitizeFontStyle(current.fontStyle));
    setEditCustomFontName(sanitizeCustomFontName(current.customFontName));
    setEditCardAnimation(sanitizeCardAnimation(current.cardAnimation));
    setEditCustomAnimationUrl(current.customAnimationUrl || '');
    setEditAnimationOpacity(sanitizeAnimationOpacity(current.animationOpacity));
    setEditNameEffect(sanitizeNameEffect(current.nameEffect));
    setEditShowHandlePublic(current.showHandlePublic ?? true);
    setEditShowGamePublic(current.showGamePublic ?? true);
    setCustomizeTab('identity');
    setProfileError(null);
    setUploadNotice(null);
    setCustomizerOpen(true);
  };

  useEffect(() => {
    if (openCustomizeSignal > 0 && user) {
      openCustomizer();
    }
  }, [openCustomizeSignal]);

  if (authLoading) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="crimson-card rounded-[28px] p-8 text-center text-[#2B0B10] space-y-3">
          <div className="w-10 h-10 rounded-full border-2 border-[#7C1826]/25 border-t-[#7C1826] animate-spin mx-auto" />
          <p className="text-sm font-semibold text-[#6E1420]">Restoring your session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="crimson-card rounded-[28px] p-8 text-center text-[#2B0B10] space-y-4">
          <h1 className="font-display text-2xl font-bold uppercase text-[#6E1420]">Sign In Required</h1>
          <p className="text-sm text-[#6E1420]/80">
            Sign in with Google to view your personal SodaCraftTamil dashboard, Roll No, and earned badges.
          </p>
          <button
            type="button"
            disabled={authBusy}
            onClick={() => void signInWithGoogle()}
            className="btn-smooth inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-60 cursor-pointer"
          >
            <span>{authBusy ? 'Signing in...' : 'Sign in with YouTube'}</span>
          </button>
        </div>
      </div>
    );
  }

  const profile = user || data?.user;
  const stats = data?.stats || {
    totalAttended: 0,
    totalPoints: profile.points,
    streak: 0,
    attendancePercentage: 0,
  };

  const activeTheme = sanitizeCardTheme(profile.cardTheme || 'white');
  const activeAccent = sanitizeAccentColor(profile.accentColor);
  const activeFrame = sanitizeAvatarFrame(profile.avatarFrame);
  const activeAvatarShape = sanitizeAvatarShape(profile.avatarShape);
  const activeBannerPreset = sanitizeBannerPreset(profile.bannerPreset);
  const activeAnimation = sanitizeCardAnimation(profile.cardAnimation);
  const activeNameEffect = sanitizeNameEffect(profile.nameEffect);
  const activeFont = resolveProfileFontFamily(profile.fontStyle, profile.customFontName);
  const themeStyle = THEME_CARD_STYLES[activeTheme];
  const accentStyle = ACCENT_STYLES[activeAccent];
  const activeNameEffectClass = getNameEffectClass(activeNameEffect, activeAccent, themeStyle.isLight);
  const activeHasBanner = Boolean(profile.bannerUrl || activeBannerPreset !== 'none');

  const previewThemeStyle = THEME_CARD_STYLES[editTheme];
  const previewAccentStyle = ACCENT_STYLES[editAccent];
  const previewFont = resolveProfileFontFamily(editFontStyle, editCustomFontName);
  const previewNameEffectClass = getNameEffectClass(editNameEffect, editAccent, previewThemeStyle.isLight);
  const previewHasBanner = Boolean(editBannerUrl.trim() || editBannerPreset !== 'none');

  const googlePhotoPreset = firebaseUser?.photoURL || '';
  const liveStream = liveStatus?.liveStream;
  const isLive = Boolean(liveStream && liveStream.status === 'live');
  const alreadyMarked = Boolean(data?.alreadyMarkedCurrent || codeSuccess);

  const handleQuickMark = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError(null);
    setCodeSuccess(null);
    setNewlyUnlockedBadges([]);
    setSubmittingCode(true);
    try {
      const res = await apiRequest<{
        message: string;
        newlyUnlockedBadges?: AchievementBadge[];
      }>('/api/attendance/mark', {
        method: 'POST',
        requireAuth: true,
        body: { code: code.trim() },
      });
      setCodeSuccess(res.message);
      setNewlyUnlockedBadges(res.newlyUnlockedBadges || []);
      setCode('');
      void refreshProfile().catch(() => {});
      void onRefreshLive().catch(() => {});
      loadDashboard(true);
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Unable to verify attendance code.');
    } finally {
      setSubmittingCode(false);
    }
  };

  const handleSelectLocalMedia = (
    mode: 'avatar' | 'banner',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileError(null);
    setUploadNotice(null);

    if (!file.type.startsWith('image/')) {
      setProfileError('Please pick an image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setProfileError('Image file is too large (max 12MB).');
      return;
    }

    // Preserve animated GIFs directly if within Firestore data URL size limit
    if (file.type === 'image/gif') {
      const maxChars = mode === 'avatar' ? 145_000 : 205_000;
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (result && result.length <= maxChars) {
          if (mode === 'avatar') setEditPhotoUrl(result);
          else setEditBannerUrl(result);
          setUploadNotice('Animated GIF loaded with motion preserved. Click Crop Current if you prefer a static crop.');
        } else {
          const blobUrl = URL.createObjectURL(file);
          setUploadNotice('Large GIF detected — crop below to optimize, or paste a Giphy/Tenor HTTPS GIF URL to keep full animation.');
          setCropTarget({ mode, src: blobUrl, revokeOnClose: true });
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    const blobUrl = URL.createObjectURL(file);
    setCropTarget({ mode, src: blobUrl, revokeOnClose: true });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileSuccess(null);
    setSavingProfile(true);
    try {
      const savedUser = await updateProfile({
        fullName: editName.trim(),
        photoUrl: editPhotoUrl.trim(),
        gamingHandle: editHandle.trim(),
        bio: editBio.trim(),
        statusMood: editStatusMood.trim(),
        favoriteGame: editFavoriteGame.trim(),
        squadTag: editSquadTag.trim(),
        discordTag: editDiscordTag.trim(),
        cardTheme: editTheme,
        accentColor: editAccent,
        avatarFrame: editAvatarFrame,
        avatarShape: editAvatarShape,
        fontStyle: editFontStyle,
        customFontName: sanitizeCustomFontName(editCustomFontName),
        bannerUrl: editBannerUrl.trim(),
        bannerPreset: editBannerPreset,
        cardAnimation: editCardAnimation,
        customAnimationUrl: editCustomAnimationUrl.trim(),
        animationOpacity: sanitizeAnimationOpacity(editAnimationOpacity),
        nameEffect: editNameEffect,
        showHandlePublic: editShowHandlePublic,
        showGamePublic: editShowGamePublic,
      });
      setData((prev) => (prev ? { ...prev, user: savedUser } : prev));
      setCustomizerOpen(false);
      setProfileSuccess('Profile customization saved.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Could not save profile changes.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleResetCustomizer = () => {
    setEditName(firebaseUser?.displayName || profile.fullName);
    setEditPhotoUrl(googlePhotoPreset || '');
    setEditBannerUrl('');
    setEditBannerPreset('none');
    setEditHandle('');
    setEditBio('');
    setEditStatusMood('');
    setEditFavoriteGame('');
    setEditSquadTag('');
    setEditDiscordTag('');
    setEditTheme('white');
    setEditAccent('red');
    setEditAvatarFrame('none');
    setEditAvatarShape('rounded');
    setEditFontStyle('outfit');
    setEditCustomFontName('');
    setEditCardAnimation('none');
    setEditCustomAnimationUrl('');
    setEditAnimationOpacity(45);
    setEditNameEffect('none');
    setEditShowHandlePublic(true);
    setEditShowGamePublic(true);
    setProfileError(null);
    setUploadNotice(null);
  };

  const rankTier = data?.rankTier || {
    name: 'Bronze Viewer',
    currentPoints: profile.points,
    nextTierName: 'Silver Regular',
    nextTierPoints: 30,
    progressPercent: Math.min(100, Math.round((profile.points / 30) * 100)),
  };
  const achievements = data?.achievements || [];

  const handleDownloadMemberCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bgColor =
      themeStyle.isLight
        ? '#FFFDFD'
        : activeTheme === 'red'
        ? '#6E1420'
        : activeTheme === 'midnight'
        ? '#0B132B'
        : activeTheme === 'emerald'
        ? '#06291E'
        : activeTheme === 'royal'
        ? '#1B0B36'
        : activeTheme === 'sunset'
        ? '#581520'
        : '#18070A';
    const textColor = themeStyle.isLight ? '#2B0B10' : '#FFFFFF';
    const subColor = themeStyle.isLight ? '#6E1420' : '#FFB3BD';
    const accentHex = accentStyle.hex;

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    ctx.fillStyle = '#7C1826';
    ctx.fillRect(48, 48, 864, 58);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('SODACRAFTTAMIL OFFICIAL MEMBER PASS', 72, 86);

    ctx.fillStyle = accentHex;
    ctx.fillRect(60, 148, 140, 140);
    ctx.fillStyle = activeAccent === 'gold' ? '#2B0B10' : '#FFFFFF';
    ctx.font = 'bold 72px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(profile.fullName.charAt(0).toUpperCase(), 130, 244);
    ctx.textAlign = 'left';

    ctx.fillStyle = textColor;
    ctx.font = 'bold 42px sans-serif';
    ctx.fillText(profile.fullName.toUpperCase().slice(0, 26), 232, 192);

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 22px monospace';
    ctx.fillText(
      [profile.gamingHandle || '@Member', profile.squadTag, profile.favoriteGame]
        .filter(Boolean)
        .join('  ·  ')
        .slice(0, 52),
      232,
      232
    );

    ctx.fillStyle = subColor;
    ctx.font = '18px sans-serif';
    ctx.fillText((profile.bio || 'Verified SodaCraftTamil Livestream Member').slice(0, 72), 232, 270);

    ctx.strokeStyle = activeTheme === 'white' ? '#E5C5C8' : '#520F18';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, 330);
    ctx.lineTo(900, 330);
    ctx.stroke();

    const cols = [
      {
        label: 'YOUTUBE CHANNEL',
        val: (profile.youtubeChannelHandle || profile.youtubeChannelTitle || 'NOT LINKED').toUpperCase().slice(0, 18),
      },
      { label: 'STREAMS ATTENDED', val: `${stats.totalAttended}` },
      { label: 'RANK TIER', val: rankTier.name.toUpperCase() },
      { label: 'TOTAL POINTS', val: `${stats.totalPoints} PTS` },
    ];
    cols.forEach((col, idx) => {
      const x = 60 + idx * 218;
      ctx.fillStyle = subColor;
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(col.label, x, 378);
      ctx.fillStyle = textColor;
      ctx.font = 'bold 24px monospace';
      ctx.fillText(col.val, x, 415);
    });

    ctx.fillStyle = subColor;
    ctx.font = '14px monospace';
    ctx.fillText(`ISSUED BY SODACRAFTTAMIL PORTAL · STREAMS ATTENDED: ${stats.totalAttended}`, 60, 488);

    const link = document.createElement('a');
    link.download = `sodacrafttamil-pass-${(profile.youtubeChannelHandle || profile.fullName || 'member')
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .toLowerCase()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleRefreshOrFocusYouTube = async () => {
    setYtSyncStatus(null);
    if (profile.youtubeChannelId) {
      const res = await syncYouTubeProfile();
      if (res.connected) {
        setYtSyncStatus({ type: 'success', text: res.message || 'Profile synced from YouTube!' });
        loadDashboard();
      } else if (res.message) {
        setYtSyncStatus({ type: 'error', text: res.message });
      }
      return;
    }
    ytInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    ytInputRef.current?.focus();
  };

  const handleLinkYouTubeByHandle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ytChannelInput.trim() || profile.youtubeChannelId) return;
    setYtSyncStatus(null);
    const res = await linkYouTubeChannel(ytChannelInput.trim());
    if (res.connected) {
      setYtChannelInput('');
      setYtSyncStatus({ type: 'success', text: res.message || 'Profile synced from YouTube!' });
      loadDashboard();
    } else if (res.message) {
      setYtSyncStatus({ type: 'error', text: res.message });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8 text-[#2B0B10]">
      {/* Direct Post-Login Current Livestream Code Entry Card */}
      {isLive && liveStream && (
        <div className="rounded-[28px] crimson-panel border border-white/25 text-white p-6 sm:p-8 shadow-lg">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-2">
              <div className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-widest text-[#FFB3BD]">
                <Radio className="w-4 h-4" />
                <span>Current Livestream Active</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-white">
                {liveStream.title}
              </h2>
              <p className="text-xs text-[#FFF5F5]/85">
                {liveStream.attendanceOpen
                  ? 'Enter today’s announced attendance code below to mark your presence.'
                  : 'Livestream is active — waiting for the admin to open today’s attendance code.'}
              </p>
            </div>

            <div className="lg:col-span-5">
              {alreadyMarked ? (
                <div className="space-y-2.5">
                  <div className="bg-white/10 border border-emerald-300/40 text-white rounded-xl p-4 flex items-center gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                    <span className="text-xs font-bold text-white">
                      {codeSuccess || 'Congratulations! Your Attendance Has Been Successfully Marked.'}
                    </span>
                  </div>
                  {newlyUnlockedBadges.length > 0 && (
                    <div className="bg-amber-400/15 border border-amber-300/40 rounded-xl p-3 space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                        New Badge{newlyUnlockedBadges.length > 1 ? 's' : ''} Unlocked!
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {newlyUnlockedBadges.map((badge) => (
                          <div
                            key={badge.id}
                            className="inline-flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-xl bg-white/15 border border-white/25"
                          >
                            <AchievementBadgeEmblem badge={badge} size="sm" />
                            <span className="text-[11px] font-bold text-white">
                              {badge.badgeTitle || badge.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleQuickMark} className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <KeyRound className="w-4 h-4 text-[#6E1420]/55 absolute left-3.5 top-3.5" />
                      <input
                        type="text"
                        required
                        disabled={!liveStream.attendanceOpen || submittingCode}
                        placeholder={liveStream.attendanceOpen ? 'ENTER STREAM CODE' : 'CODE CLOSED'}
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                        className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-white/40 text-[#2B0B10] placeholder:text-[#6E1420]/45 font-mono text-sm font-bold uppercase tracking-wider focus:outline-none focus:border-[#FFB3BD] disabled:opacity-60"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!liveStream.attendanceOpen || submittingCode || !code.trim()}
                      className="btn-smooth px-6 py-3 rounded-xl bg-white text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FFF5F5] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {submittingCode ? 'Checking...' : 'Mark Attendance'}
                    </button>
                  </div>
                  {codeError && (
                    <p className="text-xs text-[#FFB3BD] flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{codeError}</span>
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {profileSuccess && (
        <div className="rounded-2xl crimson-card border-emerald-300 px-4 py-3 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{profileSuccess}</span>
          </span>
          <button
            type="button"
            onClick={() => setProfileSuccess(null)}
            className="text-emerald-800 underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Profile Header Card */}
      <div
        className={`relative overflow-hidden rounded-[28px] border transition-colors ${themeStyle.container}`}
      >
        <ProfileAnimationLayer
          animation={activeAnimation}
          customAnimationUrl={profile.customAnimationUrl}
          animationOpacity={profile.animationOpacity}
          accentColor={activeAccent}
        />

        {activeHasBanner && (
          <ProfileBannerStrip
            bannerUrl={profile.bannerUrl}
            bannerPreset={activeBannerPreset}
            heightClass="h-32 sm:h-40"
            overlayText={profile.statusMood || undefined}
          />
        )}

        <div className="relative z-10 p-6 sm:p-8 flex flex-col xl:flex-row xl:items-start justify-between gap-6">
          <div className="flex flex-col sm:flex-row sm:items-start gap-5 min-w-0 flex-1">
            <div className={activeHasBanner ? '-mt-14 sm:-mt-16 drop-shadow-xl' : ''}>
              <StyledProfileAvatar
                photoUrl={profile.photoUrl}
                name={profile.fullName}
                accentColor={activeAccent}
                avatarFrame={activeFrame}
                avatarShape={activeAvatarShape}
                sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                textSizeClass="text-2xl sm:text-3xl"
              />
            </div>

            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1
                  style={{ fontFamily: activeFont.fontFamily }}
                  className={`text-2xl sm:text-3xl font-extrabold uppercase break-words ${activeFont.scaleClass} ${
                    activeNameEffect === 'gradient' || activeNameEffect === 'rainbow'
                      ? activeNameEffectClass
                      : `${themeStyle.heading} ${activeNameEffectClass}`
                  }`}
                >
                  {profile.fullName}
                </h1>
                <span
                  className={`text-xs font-bold uppercase px-2.5 py-0.5 rounded-lg ${
                    !themeStyle.isLight
                      ? 'bg-white/15 text-white'
                      : profile.youtubeChannelId
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {profile.youtubeChannelId ? 'YouTube Connected' : 'Google Account'}
                </span>
                {profile.squadTag && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-lg border ${
                      !themeStyle.isLight
                        ? 'bg-black/25 text-white border-white/25'
                        : accentStyle.badgeBg
                    }`}
                  >
                    <Tag className="w-3 h-3" />
                    <span>{profile.squadTag}</span>
                  </span>
                )}
                {profile.statusMood && !activeHasBanner && (
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-lg ${
                      !themeStyle.isLight
                        ? 'bg-white/12 text-white/90'
                        : 'bg-[#FDF4F4] text-[#6E1420] border border-[#7C1826]/15'
                    }`}
                  >
                    <Smile className="w-3 h-3" />
                    <span>{profile.statusMood}</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                {profile.gamingHandle && (
                  <span
                    className={`inline-flex items-center gap-1.5 font-mono font-bold ${
                      themeStyle.isLight ? accentStyle.textOnLight : accentStyle.textOnDark
                    }`}
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span>{profile.gamingHandle}</span>
                  </span>
                )}
                {profile.favoriteGame && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md ${
                      themeStyle.isLight
                        ? 'bg-[#FDF4F4] text-[#6E1420] border border-[#7C1826]/15'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    <span>Main: {profile.favoriteGame}</span>
                  </span>
                )}
                {profile.discordTag && (
                  <span className={`inline-flex items-center gap-1 text-xs font-mono ${themeStyle.subtext}`}>
                    <MessageSquare className="w-3 h-3" />
                    <span>{profile.discordTag}</span>
                  </span>
                )}
                <span className={themeStyle.subtext}>{profile.email}</span>
                {(profile.rollNumber || profile.registerNumber) && (
                  <span className={`font-mono text-xs tabular-nums ${themeStyle.metaText}`}>
                    {profile.rollNumber ? `Roll No: ${profile.rollNumber}` : ''}
                    {profile.rollNumber && profile.registerNumber ? ' · ' : ''}
                    {profile.registerNumber ? `Register No: ${profile.registerNumber}` : ''}
                  </span>
                )}
              </div>

              {profile.bio && (
                <p className={`text-xs max-w-xl leading-relaxed ${themeStyle.subtext}`}>{profile.bio}</p>
              )}

              <div className={`flex flex-wrap items-center gap-3 text-xs pt-0.5 ${themeStyle.metaText}`}>
                {profile.youtubeChannelId ? (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <Youtube className="w-3.5 h-3.5 text-red-500" />
                      <strong className={themeStyle.metaStrong}>
                        {profile.youtubeChannelTitle || profile.fullName}
                      </strong>
                      {profile.youtubeChannelHandle && (
                        <span className="font-mono opacity-85">{profile.youtubeChannelHandle}</span>
                      )}
                    </span>
                    {typeof profile.youtubeSubscriberCount === 'number' && profile.youtubeSubscriberCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {profile.youtubeSubscriberCount.toLocaleString()} subscribers
                        </span>
                      </>
                    )}
                    {profile.youtubeChannelUrl && (
                      <>
                        <span aria-hidden="true">·</span>
                        <a
                          href={profile.youtubeChannelUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`inline-flex items-center gap-1 font-bold hover:underline ${
                            themeStyle.isLight ? 'text-[#7C1826]' : 'text-[#FFB3BD]'
                          }`}
                        >
                          <span>View Channel</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </>
                    )}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Youtube className="w-3.5 h-3.5 text-red-500" />
                    <span>No YouTube channel linked yet</span>
                  </span>
                )}
              </div>

              {(achievements.some((a) => a.unlocked) || (data?.customBadges?.length || 0) > 0) && (
                <EarnedBadgesStrip badges={achievements} customBadges={data?.customBadges || []} />
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center xl:justify-end gap-2.5 xl:max-w-[480px] shrink-0">
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleRefreshOrFocusYouTube()}
              className={`btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors disabled:opacity-60 ${themeStyle.secondaryBtn}`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${authBusy ? 'animate-spin' : ''}`} />
              <span>{profile.youtubeChannelId ? 'Sync from YouTube' : 'Link YouTube'}</span>
            </button>
            <button
              type="button"
              onClick={openCustomizer}
              className={`btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${themeStyle.secondaryBtn}`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Customize Profile</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('live')}
              className={`btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer ${
                !themeStyle.isLight
                  ? 'bg-white text-[#6E1420] hover:bg-[#FFF5F5]'
                  : 'bg-[#7C1826] text-white hover:bg-[#6E1420]'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Live Attendance</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className={`btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-bold uppercase tracking-wider cursor-pointer ${themeStyle.secondaryBtn}`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Full History</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadMemberCard}
              className={`btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-bold uppercase tracking-wider cursor-pointer ${themeStyle.secondaryBtn}`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Member Pass</span>
            </button>
            {profile.role === 'admin' && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#520F18] text-white border border-white/20 text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Panel</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {ytSyncStatus && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 border ${
            ytSyncStatus.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {ytSyncStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{ytSyncStatus.text}</span>
          </span>
          <button
            type="button"
            onClick={() => setYtSyncStatus(null)}
            className="underline font-bold cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Connected YouTube Channel Card */}
      <div className="crimson-card rounded-[28px] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            {profile.youtubeChannelAvatar ? (
              <img
                src={profile.youtubeChannelAvatar}
                alt={profile.youtubeChannelTitle || 'YouTube Channel'}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-2xl object-cover border border-[#7C1826]/20 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-[#7C1826]/10 border border-[#7C1826]/20 flex items-center justify-center shrink-0">
                <Youtube className="w-7 h-7 text-[#7C1826]" />
              </div>
            )}
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#7C1826]">
                Connected YouTube Channel
              </p>
              {profile.youtubeChannelId ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-xl font-extrabold uppercase text-[#2B0B10] truncate">
                      {profile.youtubeChannelTitle || profile.fullName}
                    </h2>
                    {profile.youtubeChannelHandle && (
                      <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-[#FDF4F4] border border-[#7C1826]/15 text-[#6E1420]">
                        {profile.youtubeChannelHandle}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#6E1420]/75 tabular-nums flex flex-wrap items-center gap-1.5">
                    <Lock className="w-3 h-3 text-[#7C1826] shrink-0" />
                    <span>Channel linked &amp; locked</span>
                    {typeof profile.youtubeSubscriberCount === 'number' &&
                      profile.youtubeSubscriberCount > 0 &&
                      ` · ${profile.youtubeSubscriberCount.toLocaleString()} subscribers`}
                  </p>
                </>
              ) : (
                <>
                  <h2 className="font-display text-lg font-bold uppercase text-[#2B0B10]">
                    No YouTube Channel Linked Yet
                  </h2>
                  <p className="text-xs text-[#6E1420]/75">
                    Enter your YouTube @handle or channel link below to sync your profile photo and name from YouTube. Once linked, this input option is removed.
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {profile.youtubeChannelUrl && (
              <a
                href={profile.youtubeChannelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#7C1826]/25 bg-white text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FDF4F4] whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Channel</span>
              </a>
            )}
            {profile.youtubeChannelId && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleRefreshOrFocusYouTube()}
                className="btn-smooth inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${authBusy ? 'animate-spin' : ''}`} />
                <span>{authBusy ? 'Syncing...' : 'Sync Profile from YouTube'}</span>
              </button>
            )}
          </div>
        </div>

        {!profile.youtubeChannelId && (
          <form onSubmit={handleLinkYouTubeByHandle} className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[#7C1826]/10">
            <input
              ref={ytInputRef}
              type="text"
              placeholder="Enter YouTube @handle (e.g. @SodaCraftTamil) or Channel URL..."
              value={ytChannelInput}
              onChange={(e) => setYtChannelInput(e.target.value)}
              className="flex-1 px-4 py-2.5 rounded-xl border border-[#7C1826]/20 bg-[#FDF4F4] text-xs text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
            />
            <button
              type="submit"
              disabled={authBusy || !ytChannelInput.trim()}
              className="btn-smooth inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Youtube className="w-3.5 h-3.5" />
              <span>{authBusy ? 'Syncing...' : 'Sync Profile from YouTube'}</span>
            </button>
          </form>
        )}
      </div>

      {/* Profile Customization Modal */}
      {customizerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customize-profile-title"
          className="fixed inset-0 z-50 bg-[#2B0B10]/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-[#FFFDFD] text-[#2B0B10] rounded-3xl border border-[#7C1826]/25 max-w-3xl w-full shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 crimson-bar text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-[#FFB3BD]" />
                <h2 id="customize-profile-title" className="font-display text-lg font-bold uppercase tracking-wide">
                  Customize Your Member Profile
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCustomizerOpen(false)}
                aria-label="Close profile customization"
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="p-6 space-y-5 max-h-[85vh] overflow-y-auto">
              {/* Live Member Card Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#6E1420]/75">
                    Live Profile Card Preview
                  </p>
                  <span className="text-[11px] font-mono text-[#6E1420]/70">
                    {editCustomFontName.trim()
                      ? `Font: ${sanitizeCustomFontName(editCustomFontName)}`
                      : `Font: ${FONT_OPTIONS[editFontStyle].label}`}
                  </span>
                </div>
                <div className={`relative overflow-hidden rounded-2xl border ${previewThemeStyle.container}`}>
                  <ProfileAnimationLayer
                    animation={editCardAnimation}
                    customAnimationUrl={editCustomAnimationUrl}
                    animationOpacity={editAnimationOpacity}
                    accentColor={editAccent}
                  />
                  {previewHasBanner && (
                    <ProfileBannerStrip
                      bannerUrl={editBannerUrl.trim()}
                      bannerPreset={editBannerPreset}
                      heightClass="h-24 sm:h-28"
                      overlayText={editStatusMood.trim() || undefined}
                    />
                  )}
                  <div className="relative z-10 p-4 flex items-center gap-4">
                    <div className={previewHasBanner ? '-mt-10 drop-shadow-lg' : ''}>
                      <StyledProfileAvatar
                        photoUrl={editPhotoUrl.trim()}
                        name={editName.trim() || profile.fullName}
                        accentColor={editAccent}
                        avatarFrame={editAvatarFrame}
                        avatarShape={editAvatarShape}
                        sizeClass="w-16 h-16"
                        textSizeClass="text-xl"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          style={{ fontFamily: previewFont.fontFamily }}
                          className={`text-xl font-bold uppercase truncate ${previewFont.scaleClass} ${
                            editNameEffect === 'gradient' || editNameEffect === 'rainbow'
                              ? previewNameEffectClass
                              : `${previewThemeStyle.heading} ${previewNameEffectClass}`
                          }`}
                        >
                          {editName.trim() || profile.fullName}
                        </p>
                        {editSquadTag.trim() && (
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md border ${
                              !previewThemeStyle.isLight
                                ? 'bg-black/25 text-white border-white/25'
                                : previewAccentStyle.badgeBg
                            }`}
                          >
                            {editSquadTag.trim()}
                          </span>
                        )}
                        {editStatusMood.trim() && !previewHasBanner && (
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                              !previewThemeStyle.isLight
                                ? 'bg-white/15 text-white/90'
                                : 'bg-[#FDF4F4] text-[#6E1420]'
                            }`}
                          >
                            {editStatusMood.trim()}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-mono truncate ${
                            previewThemeStyle.isLight
                              ? previewAccentStyle.textOnLight
                              : previewAccentStyle.textOnDark
                          }`}
                        >
                          {editHandle.trim() || '@yourgaminghandle'}
                        </span>
                        {editFavoriteGame.trim() && (
                          <span
                            className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                              previewThemeStyle.isLight
                                ? 'bg-[#FDF4F4] text-[#6E1420]'
                                : 'bg-white/15 text-white'
                            }`}
                          >
                            {editFavoriteGame.trim()}
                          </span>
                        )}
                      </div>
                      <p className={`text-xs truncate ${previewThemeStyle.subtext}`}>
                        {editBio.trim() || 'Add a short community bio for your SodaCraftTamil card.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {uploadNotice && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900 flex items-center justify-between gap-2">
                  <span>{uploadNotice}</span>
                  <button
                    type="button"
                    onClick={() => setUploadNotice(null)}
                    className="font-bold underline cursor-pointer shrink-0"
                  >
                    OK
                  </button>
                </div>
              )}

              {/* 4 Modal Section Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15">
                {(
                  [
                    { id: 'identity', label: 'Identity & Avatar' },
                    { id: 'banner', label: 'Banner & Fonts' },
                    { id: 'animations', label: 'FX & Theme' },
                    { id: 'gaming', label: 'Gaming & Privacy' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCustomizeTab(item.id)}
                    className={`py-2 px-2.5 rounded-lg text-xs font-bold uppercase tracking-wide cursor-pointer transition-colors ${
                      customizeTab === item.id
                        ? 'bg-[#7C1826] text-white'
                        : 'text-[#6E1420] hover:bg-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* TAB 1: IDENTITY & AVATAR */}
              {customizeTab === 'identity' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="custom-display-name" className="block text-xs font-bold uppercase text-[#6E1420] mb-1.5">
                        Display Name
                      </label>
                      <input
                        id="custom-display-name"
                        type="text"
                        required
                        minLength={2}
                        maxLength={100}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Your display name"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 text-sm text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
                      />
                    </div>

                    <div>
                      <label htmlFor="custom-gaming-handle" className="block text-xs font-bold uppercase text-[#6E1420] mb-1.5">
                        Gaming Handle <span className="text-[#6E1420]/60 font-normal">(Optional)</span>
                      </label>
                      <input
                        id="custom-gaming-handle"
                        type="text"
                        maxLength={40}
                        value={editHandle}
                        onChange={(e) => setEditHandle(e.target.value)}
                        placeholder="@SodaGamer"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 font-mono text-sm text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
                      />
                    </div>
                  </div>

                  {/* Status Mood / Tagline */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="custom-status-mood" className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#6E1420]">
                        <Smile className="w-3.5 h-3.5 text-[#7C1826]" />
                        <span>Status Mood / Tagline</span>
                      </label>
                      <span className="text-[11px] font-mono text-[#6E1420]/70">{editStatusMood.length}/48</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {MOOD_PRESETS.map((mood) => (
                        <button
                          key={mood}
                          type="button"
                          onClick={() => setEditStatusMood(editStatusMood === mood ? '' : mood)}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            editStatusMood === mood
                              ? 'bg-[#7C1826] text-white border-[#7C1826]'
                              : 'bg-[#FDF4F4] text-[#6E1420] border-[#7C1826]/20 hover:border-[#7C1826]/50'
                          }`}
                        >
                          {mood}
                        </button>
                      ))}
                    </div>
                    <input
                      id="custom-status-mood"
                      type="text"
                      maxLength={48}
                      value={editStatusMood}
                      onChange={(e) => setEditStatusMood(e.target.value)}
                      placeholder="Short status shown on your banner or profile (e.g. Ready for tonight's live!)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 text-sm text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="custom-bio" className="block text-xs font-bold uppercase text-[#6E1420]">
                        Community Bio <span className="text-[#6E1420]/60 font-normal">(Optional)</span>
                      </label>
                      <span className="text-[11px] font-mono text-[#6E1420]/70">{editBio.length}/160</span>
                    </div>
                    <textarea
                      id="custom-bio"
                      rows={2}
                      maxLength={160}
                      value={editBio}
                      onChange={(e) => setEditBio(e.target.value)}
                      placeholder="Favorite game, role in squad, or greeting for the stream..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 text-sm text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826] resize-none"
                    />
                  </div>

                  {/* Avatar Upload + Crop + Shape + Frame */}
                  <div className="space-y-3 rounded-2xl bg-[#FDF4F4]/60 border border-[#7C1826]/15 p-4">
                    <label htmlFor="custom-avatar-url" className="block text-xs font-bold uppercase text-[#6E1420]">
                      Profile Avatar (Upload with Interactive Crop or GIF URL)
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#7C1826] bg-[#7C1826] text-white text-xs font-bold cursor-pointer hover:bg-[#6E1420] transition-colors">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload &amp; Crop Photo</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={(e) => handleSelectLocalMedia('avatar', e)}
                          className="hidden"
                        />
                      </label>
                      {editPhotoUrl.trim() && (
                        <button
                          type="button"
                          onClick={() => setCropTarget({ mode: 'avatar', src: editPhotoUrl.trim() })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#7C1826]/30 bg-white text-[#6E1420] text-xs font-bold hover:bg-[#FDE4E6] cursor-pointer"
                        >
                          <Crop className="w-3.5 h-3.5" />
                          <span>Crop Current</span>
                        </button>
                      )}
                      {profile.youtubeChannelAvatar && (
                        <button
                          type="button"
                          onClick={() => setEditPhotoUrl(profile.youtubeChannelAvatar || '')}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                            editPhotoUrl === profile.youtubeChannelAvatar
                              ? 'bg-[#7C1826] text-white border-[#7C1826]'
                              : 'bg-white text-[#6E1420] border-[#7C1826]/20 hover:border-[#7C1826]'
                          }`}
                        >
                          YouTube Photo
                        </button>
                      )}
                      {googlePhotoPreset && (
                        <button
                          type="button"
                          onClick={() => setEditPhotoUrl(googlePhotoPreset)}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                            editPhotoUrl === googlePhotoPreset
                              ? 'bg-[#7C1826] text-white border-[#7C1826]'
                              : 'bg-white text-[#6E1420] border-[#7C1826]/20 hover:border-[#7C1826]'
                          }`}
                        >
                          Google Photo
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditPhotoUrl('')}
                        className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                          editPhotoUrl === ''
                            ? 'bg-[#7C1826] text-white border-[#7C1826]'
                            : 'bg-white text-[#6E1420] border-[#7C1826]/20 hover:border-[#7C1826]'
                        }`}
                      >
                        Initials Badge
                      </button>
                    </div>
                    <input
                      id="custom-avatar-url"
                      type="text"
                      maxLength={1024}
                      value={editPhotoUrl.startsWith('data:image/') ? '' : editPhotoUrl}
                      onChange={(e) => setEditPhotoUrl(e.target.value)}
                      placeholder={
                        editPhotoUrl.startsWith('data:image/')
                          ? 'Cropped local image ready (paste an HTTPS URL here to replace)'
                          : 'Paste an HTTPS image/GIF URL or upload & crop above'
                      }
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#7C1826]/20 font-mono text-xs text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      <div className="space-y-1.5">
                        <span className="block text-[11px] font-bold uppercase text-[#6E1420]">
                          Avatar Shape
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {AVATAR_SHAPE_OPTIONS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setEditAvatarShape(opt.id)}
                              className={`py-1.5 px-2.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                                editAvatarShape === opt.id
                                  ? 'bg-[#7C1826] text-white border-[#7C1826]'
                                  : 'bg-white text-[#6E1420] border-[#7C1826]/20 hover:border-[#7C1826]/50'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <span className="block text-[11px] font-bold uppercase text-[#6E1420]">
                          Avatar Frame Style
                        </span>
                        <div className="grid grid-cols-2 gap-1.5">
                          {AVATAR_FRAME_OPTIONS.map((frameOpt) => (
                            <button
                              key={frameOpt.id}
                              type="button"
                              onClick={() => setEditAvatarFrame(frameOpt.id)}
                              className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                                editAvatarFrame === frameOpt.id
                                  ? 'bg-[#7C1826] text-white border-[#7C1826]'
                                  : 'bg-white text-[#6E1420] border-[#7C1826]/20 hover:border-[#7C1826]/50'
                              }`}
                            >
                              {frameOpt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-[#2B0B10] tabular-nums">
                      Roll No: {profile.rollNumber || 'Auto'} · Register No: {profile.registerNumber || 'Auto'}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6E1420]/75">
                      <Lock className="w-3 h-3" />
                      <span>Admin-managed only</span>
                    </span>
                  </div>
                </div>
              )}

              {/* TAB 2: BANNER & FONTS */}
              {customizeTab === 'banner' && (
                <div className="space-y-5">
                  {/* Profile Banner Section */}
                  <div className="space-y-3 rounded-2xl bg-[#FDF4F4]/60 border border-[#7C1826]/15 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#6E1420]">
                        <ImageIcon className="w-3.5 h-3.5 text-[#7C1826]" />
                        <span>Profile Banner (16:5 Widescreen)</span>
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold cursor-pointer hover:bg-[#6E1420]">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Upload &amp; Crop Banner</span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                            onChange={(e) => handleSelectLocalMedia('banner', e)}
                            className="hidden"
                          />
                        </label>
                        {editBannerUrl.trim() && (
                          <button
                            type="button"
                            onClick={() => setCropTarget({ mode: 'banner', src: editBannerUrl.trim() })}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#7C1826]/30 bg-white text-[#6E1420] text-xs font-bold hover:bg-[#FDE4E6] cursor-pointer"
                          >
                            <Crop className="w-3.5 h-3.5" />
                            <span>Crop Current</span>
                          </button>
                        )}
                        {(editBannerUrl.trim() || editBannerPreset !== 'none') && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditBannerUrl('');
                              setEditBannerPreset('none');
                            }}
                            className="px-2.5 py-1.5 rounded-xl border border-[#7C1826]/20 bg-white text-[#6E1420] text-xs font-semibold hover:bg-red-50 cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      type="text"
                      maxLength={1024}
                      value={editBannerUrl.startsWith('data:image/') ? '' : editBannerUrl}
                      onChange={(e) => setEditBannerUrl(e.target.value)}
                      placeholder={
                        editBannerUrl.startsWith('data:image/')
                          ? 'Cropped banner ready (paste an HTTPS image/GIF URL here to replace)'
                          : 'Or paste any HTTPS Banner Image / Animated GIF URL (Giphy, Tenor, Imgur...)'
                      }
                      className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#7C1826]/20 font-mono text-xs text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
                    />

                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-bold uppercase text-[#6E1420]/80">
                        Curated Gaming Banner Presets
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {(Object.keys(BANNER_PRESET_STYLES) as ProfileBannerPreset[]).map((presetKey) => {
                          const preset = BANNER_PRESET_STYLES[presetKey];
                          const isSelected = !editBannerUrl.trim() && editBannerPreset === presetKey;
                          return (
                            <button
                              key={presetKey}
                              type="button"
                              onClick={() => {
                                setEditBannerUrl('');
                                setEditBannerPreset(presetKey);
                              }}
                              className={`relative h-12 rounded-xl overflow-hidden border text-[11px] font-bold uppercase tracking-wide flex items-center justify-center cursor-pointer transition-all ${
                                presetKey === 'none'
                                  ? 'bg-white text-[#6E1420] border-[#7C1826]/25'
                                  : `${preset.cssClass} text-white border-white/25`
                              } ${
                                isSelected
                                  ? 'ring-2 ring-[#9E1F2E] ring-offset-2 ring-offset-[#FFFDFD]'
                                  : 'opacity-85 hover:opacity-100'
                              }`}
                            >
                              <span className="relative z-10 drop-shadow-xs px-1.5 text-center leading-tight">
                                {preset.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Custom Fonts Section */}
                  <div className="space-y-3">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#6E1420]">
                      <Type className="w-3.5 h-3.5 text-[#7C1826]" />
                      <span>Display Font Style</span>
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(Object.keys(FONT_OPTIONS) as ProfileFontStyle[]).map((fontKey) => {
                        const meta = FONT_OPTIONS[fontKey];
                        const isSelected = !editCustomFontName.trim() && editFontStyle === fontKey;
                        return (
                          <button
                            key={fontKey}
                            type="button"
                            onClick={() => {
                              setEditCustomFontName('');
                              setEditFontStyle(fontKey);
                            }}
                            className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-[#7C1826] text-white border-[#7C1826]'
                                : 'bg-[#FDF4F4] text-[#2B0B10] border-[#7C1826]/20 hover:border-[#7C1826]/50'
                            }`}
                          >
                            <p
                              style={{ fontFamily: meta.cssFamily }}
                              className="text-sm font-bold truncate leading-tight"
                            >
                              {meta.sample}
                            </p>
                            <p className={`text-[10px] mt-1 ${isSelected ? 'text-[#FFB3BD]' : 'text-[#6E1420]/70'}`}>
                              {meta.label}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    {/* Dynamic Google Font Loader */}
                    <div className="rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="custom-google-font" className="text-xs font-bold uppercase text-[#6E1420]">
                          Custom Google Font (Load Any Font from Google Fonts)
                        </label>
                        {editCustomFontName && (
                          <button
                            type="button"
                            onClick={() => setEditCustomFontName('')}
                            className="text-[11px] font-bold text-[#7C1826] hover:underline cursor-pointer"
                          >
                            Reset to preset
                          </button>
                        )}
                      </div>
                      <input
                        id="custom-google-font"
                        type="text"
                        maxLength={64}
                        value={editCustomFontName}
                        onChange={(e) => setEditCustomFontName(e.target.value)}
                        placeholder="Type any Google Font name (e.g. Bebas Neue, Silkscreen, Rubik Glitch, Syne)..."
                        className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#7C1826]/20 text-sm text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {POPULAR_GOOGLE_FONTS.map((gf) => (
                          <button
                            key={gf}
                            type="button"
                            onClick={() => setEditCustomFontName(gf)}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                              editCustomFontName.toLowerCase() === gf.toLowerCase()
                                ? 'bg-[#7C1826] text-white border-[#7C1826]'
                                : 'bg-white text-[#6E1420] border-[#7C1826]/20 hover:border-[#7C1826]'
                            }`}
                          >
                            {gf}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Name Text Effect */}
                    <div className="space-y-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#6E1420]">
                        <Wand2 className="w-3.5 h-3.5 text-[#7C1826]" />
                        <span>Name Text Effect</span>
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {NAME_EFFECT_OPTIONS.map((eff) => (
                          <button
                            key={eff.id}
                            type="button"
                            onClick={() => setEditNameEffect(eff.id)}
                            className={`py-2 px-2.5 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                              editNameEffect === eff.id
                                ? 'bg-[#7C1826] text-white border-[#7C1826]'
                                : 'bg-[#FDF4F4] text-[#6E1420] border-[#7C1826]/20 hover:border-[#7C1826]/50'
                            }`}
                          >
                            {eff.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: ANIMATIONS & THEME */}
              {customizeTab === 'animations' && (
                <div className="space-y-5">
                  {/* Built-in Card Animations */}
                  <div className="space-y-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#6E1420]">
                      <Sparkles className="w-3.5 h-3.5 text-[#7C1826]" />
                      <span>Built-In Profile Card Animations</span>
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {(Object.keys(ANIMATION_OPTIONS) as ProfileAnimationType[]).map((animKey) => {
                        const meta = ANIMATION_OPTIONS[animKey];
                        const isSelected = editCardAnimation === animKey;
                        return (
                          <button
                            key={animKey}
                            type="button"
                            onClick={() => setEditCardAnimation(animKey)}
                            className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                              isSelected
                                ? 'bg-[#7C1826] text-white border-[#7C1826]'
                                : 'bg-[#FDF4F4] text-[#2B0B10] border-[#7C1826]/20 hover:border-[#7C1826]/50'
                            }`}
                          >
                            <p className="text-xs font-bold uppercase tracking-wide">{meta.label}</p>
                            <p className={`text-[10px] mt-0.5 ${isSelected ? 'text-[#FFB3BD]' : 'text-[#6E1420]/75'}`}>
                              {meta.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* External Source Animation URL */}
                  <div className="rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="custom-anim-url" className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#6E1420]">
                        <Film className="w-3.5 h-3.5 text-[#7C1826]" />
                        <span>Custom Animation from External Source</span>
                      </label>
                      {editCustomAnimationUrl && (
                        <button
                          type="button"
                          onClick={() => setEditCustomAnimationUrl('')}
                          className="text-[11px] font-bold text-[#7C1826] hover:underline cursor-pointer"
                        >
                          Remove URL
                        </button>
                      )}
                    </div>
                    <input
                      id="custom-anim-url"
                      type="url"
                      maxLength={1024}
                      value={editCustomAnimationUrl}
                      onChange={(e) => setEditCustomAnimationUrl(e.target.value)}
                      placeholder="https://... (.json LottieFiles, .gif/.webp Giphy/Tenor, or .mp4/.webm loop)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 font-mono text-xs text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
                    />
                    <p className="text-[11px] text-[#6E1420]/75 leading-relaxed">
                      Supports direct HTTPS links to <strong>LottieFiles JSON</strong> (<code>.json</code>), animated <strong>GIF / WebP</strong> (Giphy, Tenor, Imgur), or silent looping <strong>MP4 / WebM</strong> background overlays. Plays automatically on your profile card and community modal.
                    </p>

                    <div className="flex items-center gap-3 pt-1">
                      <label htmlFor="custom-anim-opacity" className="text-xs font-bold uppercase text-[#6E1420] shrink-0">
                        Effect Intensity
                      </label>
                      <input
                        id="custom-anim-opacity"
                        type="range"
                        min={10}
                        max={100}
                        step={5}
                        value={editAnimationOpacity}
                        onChange={(e) => setEditAnimationOpacity(parseInt(e.target.value, 10))}
                        className="flex-1 accent-[#7C1826] cursor-pointer"
                      />
                      <span className="font-mono text-xs font-bold text-[#6E1420] tabular-nums w-10 text-right">
                        {editAnimationOpacity}%
                      </span>
                    </div>
                  </div>

                  {/* Card Theme (8 themes) */}
                  <div className="space-y-2">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#6E1420]">
                      <Palette className="w-3.5 h-3.5 text-[#7C1826]" />
                      <span>Profile Card Theme</span>
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {(Object.keys(THEME_CARD_STYLES) as ProfileCardTheme[]).map((themeKey) => {
                        const option = THEME_CARD_STYLES[themeKey];
                        return (
                          <button
                            key={themeKey}
                            type="button"
                            onClick={() => setEditTheme(themeKey)}
                            className={`py-2.5 px-3 rounded-xl border text-xs font-bold uppercase tracking-wider cursor-pointer flex items-center justify-center gap-2 transition-all ${
                              option.swatch
                            } ${
                              editTheme === themeKey
                                ? 'ring-2 ring-[#9E1F2E] ring-offset-2 ring-offset-[#FFFDFD]'
                                : 'opacity-85 hover:opacity-100'
                            }`}
                          >
                            <span>{option.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Accent Color (8 accents) */}
                  <div className="space-y-2">
                    <span className="block text-xs font-bold uppercase text-[#6E1420]">
                      Badge &amp; Accent Color
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(Object.keys(ACCENT_STYLES) as ProfileAccentColor[]).map((colorKey) => {
                        const item = ACCENT_STYLES[colorKey];
                        return (
                          <button
                            key={colorKey}
                            type="button"
                            onClick={() => setEditAccent(colorKey)}
                            className={`py-2 px-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                              editAccent === colorKey
                                ? 'bg-[#7C1826] border-[#7C1826] text-white'
                                : 'bg-[#FDF4F4] border-[#7C1826]/20 text-[#6E1420] hover:border-[#7C1826]/50'
                            }`}
                          >
                            <span className={`w-3 h-3 rounded-full shrink-0 ${item.swatch}`} />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: GAMING & PRIVACY */}
              {customizeTab === 'gaming' && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <label htmlFor="custom-favorite-game" className="block text-xs font-bold uppercase text-[#6E1420]">
                      Favorite / Main Game <span className="text-[#6E1420]/60 font-normal">(Optional)</span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {GAME_PRESETS.map((game) => (
                        <button
                          key={game}
                          type="button"
                          onClick={() => setEditFavoriteGame(editFavoriteGame === game ? '' : game)}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            editFavoriteGame === game
                              ? 'bg-[#7C1826] text-white border-[#7C1826]'
                              : 'bg-[#FDF4F4] text-[#6E1420] border-[#7C1826]/20 hover:border-[#7C1826]/50'
                          }`}
                        >
                          {game}
                        </button>
                      ))}
                    </div>
                    <input
                      id="custom-favorite-game"
                      type="text"
                      maxLength={40}
                      value={editFavoriteGame}
                      onChange={(e) => setEditFavoriteGame(e.target.value)}
                      placeholder="Or type any game (e.g. Minecraft, Apex Legends)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 text-sm text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="custom-squad-tag" className="block text-xs font-bold uppercase text-[#6E1420]">
                      Squad Role / Badge Title <span className="text-[#6E1420]/60 font-normal">(Optional)</span>
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {SQUAD_PRESETS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setEditSquadTag(editSquadTag === tag ? '' : tag)}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            editSquadTag === tag
                              ? 'bg-[#7C1826] text-white border-[#7C1826]'
                              : 'bg-[#FDF4F4] text-[#6E1420] border-[#7C1826]/20 hover:border-[#7C1826]/50'
                          }`}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                    <input
                      id="custom-squad-tag"
                      type="text"
                      maxLength={24}
                      value={editSquadTag}
                      onChange={(e) => setEditSquadTag(e.target.value)}
                      placeholder="Custom squad badge (max 24 chars)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 text-sm text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
                    />
                  </div>

                  <div>
                    <label htmlFor="custom-discord-tag" className="block text-xs font-bold uppercase text-[#6E1420] mb-1.5">
                      Discord Username <span className="text-[#6E1420]/60 font-normal">(Optional · Shown only on your dashboard)</span>
                    </label>
                    <input
                      id="custom-discord-tag"
                      type="text"
                      maxLength={40}
                      value={editDiscordTag}
                      onChange={(e) => setEditDiscordTag(e.target.value)}
                      placeholder="@yourusername"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#7C1826]/20 font-mono text-sm text-[#2B0B10] placeholder:text-[#6E1420]/45 focus:outline-none focus:border-[#7C1826]"
                    />
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <span className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#6E1420]">
                      <Eye className="w-3.5 h-3.5 text-[#7C1826]" />
                      <span>Public Leaderboard Visibility</span>
                    </span>
                    <label className="flex items-center justify-between gap-3 rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15 px-4 py-2.5 text-xs cursor-pointer">
                      <span className="flex items-center gap-2 text-[#2B0B10] font-medium">
                        <UserCheck className="w-3.5 h-3.5 text-[#7C1826]" />
                        <span>Show Gaming Handle on Leaderboard</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={editShowHandlePublic}
                        onChange={(e) => setEditShowHandlePublic(e.target.checked)}
                        className="accent-[#7C1826] w-4 h-4 cursor-pointer"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-3 rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15 px-4 py-2.5 text-xs cursor-pointer">
                      <span className="flex items-center gap-2 text-[#2B0B10] font-medium">
                        <Gamepad2 className="w-3.5 h-3.5 text-[#7C1826]" />
                        <span>Show Favorite Game on Leaderboard</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={editShowGamePublic}
                        onChange={(e) => setEditShowGamePublic(e.target.checked)}
                        className="accent-[#7C1826] w-4 h-4 cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Connected YouTube Channel Summary */}
              <div className="rounded-xl bg-[#FDF4F4] border border-[#7C1826]/15 px-4 py-3 text-xs text-[#6E1420] flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#2B0B10]">
                  <Youtube className="w-3.5 h-3.5 text-red-600" />
                  <span>Connected YouTube Channel</span>
                </span>
                <span className="font-mono">
                  {profile.youtubeChannelTitle
                    ? `${profile.youtubeChannelTitle}${profile.youtubeChannelHandle ? ` (${profile.youtubeChannelHandle})` : ''}`
                    : 'Not synced yet'}
                </span>
              </div>

              {profileError && (
                <p className="text-xs text-red-700 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{profileError}</span>
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#7C1826]/15">
                <button
                  type="button"
                  onClick={handleResetCustomizer}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-[#6E1420]/75 hover:text-[#2B0B10] hover:bg-[#FDF4F4] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Defaults</span>
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setCustomizerOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-[#7C1826]/25 text-xs font-bold uppercase tracking-wider text-[#6E1420] hover:bg-[#FDF4F4] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="btn-smooth px-6 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-60 cursor-pointer"
                  >
                    {savingProfile ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Interactive Image Cropper Modal for Avatar (1:1) & Banner (16:5) */}
      <ImageCropModal
        open={Boolean(cropTarget)}
        imageSrc={cropTarget?.src || ''}
        aspectRatio={cropTarget?.mode === 'banner' ? 16 / 5 : 1}
        title={cropTarget?.mode === 'banner' ? 'Crop Profile Banner (16:5)' : 'Crop Profile Avatar (1:1)'}
        cropGuide={
          cropTarget?.mode === 'banner'
            ? 'banner'
            : editAvatarShape === 'circle'
            ? 'circle'
            : 'rounded'
        }
        maxOutputWidth={cropTarget?.mode === 'banner' ? 1120 : 480}
        maxOutputHeight={cropTarget?.mode === 'banner' ? 350 : 480}
        maxDataUrlBytes={cropTarget?.mode === 'banner' ? 200_000 : 140_000}
        onCancel={closeCropper}
        onApply={(croppedDataUrl) => {
          if (cropTarget?.mode === 'banner') {
            setEditBannerUrl(croppedDataUrl);
            setEditBannerPreset('none');
          } else {
            setEditPhotoUrl(croppedDataUrl);
          }
          setUploadNotice(null);
          closeCropper();
        }}
      />

      {/* 4 Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="crimson-card rounded-[24px] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#6E1420]/70">Livestreams Attended</span>
            <CalendarCheck className="w-4 h-4 text-[#7C1826]" />
          </div>
          <p className="font-display text-3xl font-extrabold text-[#2B0B10] tabular-nums">
            {loading ? '—' : stats.totalAttended}
          </p>
        </div>

        <div className="crimson-card rounded-[24px] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#6E1420]/70">Total Points</span>
            <Award className="w-4 h-4 text-[#7C1826]" />
          </div>
          <p className="font-display text-3xl font-extrabold text-[#7C1826] tabular-nums">
            {loading ? '—' : stats.totalPoints}
          </p>
        </div>

        <div className="crimson-card rounded-[24px] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#6E1420]/70">Attendance Streak</span>
            <Flame className="w-4 h-4 text-[#7C1826]" />
          </div>
          <p className="font-display text-3xl font-extrabold text-[#2B0B10] tabular-nums">
            {loading ? '—' : `${stats.streak} Streams`}
          </p>
        </div>

        <div className="crimson-card rounded-[24px] p-6 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase text-[#6E1420]/70">Attendance Rate</span>
            <Percent className="w-4 h-4 text-[#7C1826]" />
          </div>
          <p className="font-display text-3xl font-extrabold text-[#2B0B10] tabular-nums">
            {loading ? '—' : `${stats.attendancePercentage}%`}
          </p>
        </div>
      </div>

      {/* Rank Tier Progress & Achievement Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 crimson-card rounded-[24px] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#7C1826]" />
              <h2 className="font-display text-lg font-bold uppercase text-[#6E1420]">Rank Tier</h2>
            </div>
            <span className="font-mono text-xs text-[#6E1420]/75 tabular-nums">
              {rankTier.currentPoints} pts
            </span>
          </div>

          <div>
            <p className="font-display text-3xl font-extrabold uppercase text-[#7C1826]">
              {rankTier.name}
            </p>
            <p className="text-xs text-[#6E1420]/80 mt-1">
              {rankTier.nextTierName && rankTier.nextTierPoints !== null
                ? `${Math.max(0, rankTier.nextTierPoints - rankTier.currentPoints)} points to ${rankTier.nextTierName}`
                : 'Maximum community tier reached!'}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="h-2.5 rounded-full bg-[#FDF4F4] border border-[#7C1826]/15 overflow-hidden">
              <div
                className="h-full bg-[#7C1826] transition-all"
                style={{ width: `${rankTier.progressPercent}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] font-mono text-[#6E1420]/75 tabular-nums">
              <span>{rankTier.progressPercent}% progress</span>
              <span>{rankTier.nextTierPoints ? `Goal: ${rankTier.nextTierPoints} pts` : 'Max Rank'}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 crimson-card rounded-[24px] p-6 space-y-5">
          {/* Admin-Awarded Custom Badges */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#7C1826]" />
                <h2 className="font-display text-lg font-bold uppercase text-[#6E1420]">
                  Admin Awarded Custom Badges
                </h2>
              </div>
              <span className="font-mono text-xs text-[#6E1420]/75 tabular-nums">
                {data?.customBadges?.length || 0} awarded
              </span>
            </div>

            {data?.customBadges && data.customBadges.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {data.customBadges.map((award) => {
                  const tierCard = getBadgeTierCardStyle(award.badgeTier || 'gold');
                  const hasBorder = award.badgeShowBorder !== false;
                  return (
                    <div
                      key={award.id}
                      className={`rounded-2xl p-3.5 flex items-start gap-3 ${
                        hasBorder ? `border ${tierCard.cardTint}` : 'bg-[#FDF4F4]/55'
                      } text-[#2B0B10]`}
                    >
                      <CustomBadgeEmblem
                        title={award.badgeTitle}
                        tier={award.badgeTier}
                        icon={award.badgeIcon}
                        imageUrl={award.badgeImageUrl}
                        showBorder={hasBorder}
                        size="md"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-extrabold uppercase truncate">
                            {award.badgeTitle}
                          </p>
                          <span className={`text-[10px] font-bold uppercase tracking-wider shrink-0 ${tierCard.label}`}>
                            {award.badgeTier} · Admin
                          </span>
                        </div>
                        <p className="text-[11px] opacity-85 leading-snug">{award.badgeDescription}</p>
                        {award.note && (
                          <p className="text-[11px] font-semibold text-[#7C1826] leading-snug pt-0.5">
                            &ldquo;{award.note}&rdquo;
                          </p>
                        )}
                        <p className="text-[10px] font-mono opacity-65 pt-0.5">
                          Awarded {new Date(award.awardedAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FDF4F4] border border-dashed border-[#7C1826]/20 px-4 py-3 text-xs text-[#6E1420]/75">
                Special custom badges granted directly by SodaCraftTamil Admins for events, giveaways, and top community support will appear here and on your public profile.
              </div>
            )}
          </div>

          <div className="border-t border-[#7C1826]/12 pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#7C1826]" />
                <h2 className="font-display text-lg font-bold uppercase text-[#6E1420]">
                  Achievement Badges
                </h2>
              </div>
              <span className="font-mono text-xs text-[#6E1420]/75 tabular-nums">
                {achievements.filter((a) => a.unlocked).length}/{achievements.length || 8} badges unlocked
              </span>
            </div>

            {achievements.length === 0 ? (
              <p className="text-xs text-[#6E1420]/75">Loading achievement badges...</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {achievements.map((badge) => {
                  const tierCard = getBadgeTierCardStyle(badge.tier || 'crimson');
                  return (
                    <div
                      key={badge.id}
                      className={`rounded-2xl border p-3.5 flex items-start gap-3 transition-colors ${
                        badge.unlocked
                          ? `${tierCard.cardTint} text-[#2B0B10]`
                          : 'bg-white/60 border-[#7C1826]/12 text-[#6E1420]/55'
                      }`}
                    >
                      <AchievementBadgeEmblem badge={badge} size="md" />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-extrabold uppercase truncate">
                            {badge.badgeTitle || badge.label}
                          </p>
                          <span
                            className={`text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                              badge.unlocked ? tierCard.label : 'text-[#6E1420]/45'
                            }`}
                          >
                            {badge.unlocked ? `${badge.tier} Badge` : 'Locked'}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold opacity-90 truncate">{badge.label}</p>
                        <p className="text-[11px] opacity-75 leading-snug">{badge.description}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="crimson-card rounded-[24px] overflow-hidden text-[#2B0B10]">
        <div className="px-6 py-5 border-b border-[#7C1826]/12 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold uppercase text-[#6E1420]">
            Recent Livestream Activity
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="text-xs font-bold uppercase text-[#7C1826] hover:underline cursor-pointer"
          >
            View All Records
          </button>
        </div>

        {loading ? (
          <div className="p-8 text-sm text-[#6E1420]/75">Loading recent attendance...</div>
        ) : !data || data.recentActivity.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-[#6E1420]/80">
              You haven&apos;t marked attendance on any livestream yet.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('live')}
              className="btn-smooth px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] cursor-pointer"
            >
              Check Live Stream
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#7C1826]/12 text-xs font-bold uppercase text-[#6E1420]/70 bg-[#FDF4F4]/60">
                  <th className="py-3.5 px-6">Livestream Title</th>
                  <th className="py-3.5 px-4">Stream Date</th>
                  <th className="py-3.5 px-4">Marked Timestamp</th>
                  <th className="py-3.5 px-6 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#7C1826]/10 text-sm">
                {data.recentActivity.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FDF4F4]/70">
                    <td className="py-3.5 px-6 font-semibold text-[#2B0B10]">{item.title}</td>
                    <td className="py-3.5 px-4 text-xs text-[#6E1420]/80 tabular-nums whitespace-nowrap">
                      {new Date(item.streamDate).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-mono text-[#6E1420]/80 tabular-nums whitespace-nowrap">
                      {new Date(item.markedAt).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono font-bold text-[#7C1826] tabular-nums">
                      +{item.pointsAwarded}
                    </td>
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
