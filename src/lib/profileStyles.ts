import { useEffect } from 'react';
import type {
  ProfileAccentColor,
  ProfileAnimationType,
  ProfileAvatarFrame,
  ProfileAvatarShape,
  ProfileBannerPreset,
  ProfileCardTheme,
  ProfileFontStyle,
  ProfileNameEffect,
} from '../types/app';

export const VALID_CARD_THEMES: readonly ProfileCardTheme[] = [
  'white',
  'black',
  'red',
  'midnight',
  'emerald',
  'royal',
  'sunset',
  'glass',
] as const;

export const VALID_ACCENT_COLORS: readonly ProfileAccentColor[] = [
  'red',
  'gold',
  'emerald',
  'cyan',
  'violet',
  'rose',
  'amber',
  'lime',
] as const;

export const VALID_AVATAR_FRAMES: readonly ProfileAvatarFrame[] = [
  'none',
  'accent',
  'gold',
  'glow',
  'rainbow',
  'fire',
  'cyber',
  'pixel',
] as const;

export const VALID_AVATAR_SHAPES: readonly ProfileAvatarShape[] = [
  'rounded',
  'circle',
  'hexagon',
  'square',
] as const;

export const VALID_FONT_STYLES: readonly ProfileFontStyle[] = [
  'outfit',
  'press-start',
  'orbitron',
  'cinzel',
  'bangers',
  'oswald',
  'jetbrains',
  'playfair',
] as const;

export const VALID_BANNER_PRESETS: readonly ProfileBannerPreset[] = [
  'none',
  'crimson-forge',
  'nether-portal',
  'emerald-craft',
  'golden-arena',
  'cyber-grid',
  'midnight-aurora',
  'sunset-drift',
] as const;

export const VALID_CARD_ANIMATIONS: readonly ProfileAnimationType[] = [
  'none',
  'aurora',
  'particles',
  'shimmer',
  'matrix',
  'starfield',
  'pulse-border',
  'cyber-scan',
  'confetti',
] as const;

export const VALID_NAME_EFFECTS: readonly ProfileNameEffect[] = [
  'none',
  'gradient',
  'glow',
  'outline',
  'rainbow',
] as const;

export function sanitizeCardTheme(val: unknown): ProfileCardTheme {
  return typeof val === 'string' && (VALID_CARD_THEMES as readonly string[]).includes(val)
    ? (val as ProfileCardTheme)
    : 'black';
}

export function sanitizeAccentColor(val: unknown): ProfileAccentColor {
  return typeof val === 'string' && (VALID_ACCENT_COLORS as readonly string[]).includes(val)
    ? (val as ProfileAccentColor)
    : 'red';
}

export function sanitizeAvatarFrame(val: unknown): ProfileAvatarFrame {
  return typeof val === 'string' && (VALID_AVATAR_FRAMES as readonly string[]).includes(val)
    ? (val as ProfileAvatarFrame)
    : 'none';
}

export function sanitizeAvatarShape(val: unknown): ProfileAvatarShape {
  return typeof val === 'string' && (VALID_AVATAR_SHAPES as readonly string[]).includes(val)
    ? (val as ProfileAvatarShape)
    : 'rounded';
}

export function sanitizeFontStyle(val: unknown): ProfileFontStyle {
  return typeof val === 'string' && (VALID_FONT_STYLES as readonly string[]).includes(val)
    ? (val as ProfileFontStyle)
    : 'outfit';
}

export function sanitizeCustomFontName(val: unknown): string {
  if (typeof val !== 'string') return '';
  const cleaned = val
    .replace(/[^a-zA-Z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
  return cleaned;
}

export function sanitizeBannerPreset(val: unknown): ProfileBannerPreset {
  return typeof val === 'string' && (VALID_BANNER_PRESETS as readonly string[]).includes(val)
    ? (val as ProfileBannerPreset)
    : 'none';
}

export function sanitizeCardAnimation(val: unknown): ProfileAnimationType {
  return typeof val === 'string' && (VALID_CARD_ANIMATIONS as readonly string[]).includes(val)
    ? (val as ProfileAnimationType)
    : 'none';
}

export function sanitizeNameEffect(val: unknown): ProfileNameEffect {
  return typeof val === 'string' && (VALID_NAME_EFFECTS as readonly string[]).includes(val)
    ? (val as ProfileNameEffect)
    : 'none';
}

export function sanitizeAnimationOpacity(val: unknown): number {
  const num = typeof val === 'number' ? Math.round(val) : Number.parseInt(String(val ?? ''), 10);
  if (Number.isNaN(num)) return 45;
  return Math.max(10, Math.min(100, num));
}

export function isSafeExternalMediaUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('data:image/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizeExternalUrl(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim().slice(0, maxLen);
  if (!trimmed) return '';
  return isSafeExternalMediaUrl(trimmed) ? trimmed : '';
}

export const ACCENT_STYLES: Record<
  ProfileAccentColor,
  {
    label: string;
    swatch: string;
    hex: string;
    badgeBg: string;
    textOnDark: string;
    textOnLight: string;
    avatarBg: string;
    ringBorder: string;
    glowShadow: string;
    gradientText: string;
    textGlow: string;
  }
> = {
  red: {
    label: 'Crimson',
    swatch: 'bg-[#7C1826]',
    hex: '#9E1F2E',
    badgeBg: 'bg-[#7C1826]/12 text-[#7C1826] border-[#7C1826]/30',
    textOnDark: 'text-[#FFB3BD]',
    textOnLight: 'text-[#7C1826]',
    avatarBg: 'bg-[#7C1826] text-white',
    ringBorder: 'ring-2 ring-[#9E1F2E] ring-offset-2 ring-offset-[#FFFDFD]',
    glowShadow: 'ring-2 ring-[#9E1F2E] shadow-[0_0_20px_rgba(158,31,46,0.55)]',
    gradientText: 'bg-gradient-to-r from-[#FF758C] via-[#FF7EB3] to-[#FFB3BD] bg-clip-text text-transparent',
    textGlow: 'drop-shadow-[0_0_12px_rgba(255,107,129,0.75)]',
  },
  gold: {
    label: 'Gold',
    swatch: 'bg-amber-400',
    hex: '#F59E0B',
    badgeBg: 'bg-amber-100 text-amber-900 border-amber-300',
    textOnDark: 'text-amber-300',
    textOnLight: 'text-amber-700',
    avatarBg: 'bg-amber-500 text-[#2B0B10]',
    ringBorder: 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#FFFDFD]',
    glowShadow: 'ring-2 ring-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.55)]',
    gradientText: 'bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-500 bg-clip-text text-transparent',
    textGlow: 'drop-shadow-[0_0_12px_rgba(251,191,36,0.75)]',
  },
  emerald: {
    label: 'Emerald',
    swatch: 'bg-emerald-500',
    hex: '#10B981',
    badgeBg: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    textOnDark: 'text-emerald-300',
    textOnLight: 'text-emerald-700',
    avatarBg: 'bg-emerald-600 text-white',
    ringBorder: 'ring-2 ring-emerald-500 ring-offset-2 ring-offset-[#FFFDFD]',
    glowShadow: 'ring-2 ring-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.55)]',
    gradientText: 'bg-gradient-to-r from-emerald-300 via-teal-200 to-emerald-500 bg-clip-text text-transparent',
    textGlow: 'drop-shadow-[0_0_12px_rgba(52,211,153,0.75)]',
  },
  cyan: {
    label: 'Cyan',
    swatch: 'bg-cyan-500',
    hex: '#06B6D4',
    badgeBg: 'bg-cyan-100 text-cyan-900 border-cyan-300',
    textOnDark: 'text-cyan-300',
    textOnLight: 'text-cyan-700',
    avatarBg: 'bg-cyan-600 text-white',
    ringBorder: 'ring-2 ring-cyan-500 ring-offset-2 ring-offset-[#FFFDFD]',
    glowShadow: 'ring-2 ring-cyan-400 shadow-[0_0_20px_rgba(34,211,238,0.55)]',
    gradientText: 'bg-gradient-to-r from-cyan-300 via-sky-200 to-blue-400 bg-clip-text text-transparent',
    textGlow: 'drop-shadow-[0_0_12px_rgba(34,211,238,0.75)]',
  },
  violet: {
    label: 'Violet',
    swatch: 'bg-violet-500',
    hex: '#8B5CF6',
    badgeBg: 'bg-violet-100 text-violet-900 border-violet-300',
    textOnDark: 'text-violet-300',
    textOnLight: 'text-violet-700',
    avatarBg: 'bg-violet-600 text-white',
    ringBorder: 'ring-2 ring-violet-500 ring-offset-2 ring-offset-[#FFFDFD]',
    glowShadow: 'ring-2 ring-violet-400 shadow-[0_0_20px_rgba(139,92,246,0.55)]',
    gradientText: 'bg-gradient-to-r from-violet-300 via-fuchsia-200 to-purple-400 bg-clip-text text-transparent',
    textGlow: 'drop-shadow-[0_0_12px_rgba(167,139,250,0.75)]',
  },
  rose: {
    label: 'Rose',
    swatch: 'bg-rose-500',
    hex: '#F43F5E',
    badgeBg: 'bg-rose-100 text-rose-900 border-rose-300',
    textOnDark: 'text-rose-300',
    textOnLight: 'text-rose-700',
    avatarBg: 'bg-rose-600 text-white',
    ringBorder: 'ring-2 ring-rose-500 ring-offset-2 ring-offset-[#FFFDFD]',
    glowShadow: 'ring-2 ring-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.55)]',
    gradientText: 'bg-gradient-to-r from-rose-300 via-pink-200 to-rose-500 bg-clip-text text-transparent',
    textGlow: 'drop-shadow-[0_0_12px_rgba(251,113,133,0.75)]',
  },
  amber: {
    label: 'Ember',
    swatch: 'bg-orange-500',
    hex: '#F97316',
    badgeBg: 'bg-orange-100 text-orange-900 border-orange-300',
    textOnDark: 'text-orange-300',
    textOnLight: 'text-orange-700',
    avatarBg: 'bg-orange-600 text-white',
    ringBorder: 'ring-2 ring-orange-500 ring-offset-2 ring-offset-[#FFFDFD]',
    glowShadow: 'ring-2 ring-orange-400 shadow-[0_0_20px_rgba(249,115,22,0.55)]',
    gradientText: 'bg-gradient-to-r from-orange-300 via-amber-200 to-red-400 bg-clip-text text-transparent',
    textGlow: 'drop-shadow-[0_0_12px_rgba(251,146,60,0.75)]',
  },
  lime: {
    label: 'Lime',
    swatch: 'bg-lime-500',
    hex: '#84CC16',
    badgeBg: 'bg-lime-100 text-lime-900 border-lime-300',
    textOnDark: 'text-lime-300',
    textOnLight: 'text-lime-700',
    avatarBg: 'bg-lime-600 text-white',
    ringBorder: 'ring-2 ring-lime-500 ring-offset-2 ring-offset-[#FFFDFD]',
    glowShadow: 'ring-2 ring-lime-400 shadow-[0_0_20px_rgba(132,204,22,0.55)]',
    gradientText: 'bg-gradient-to-r from-lime-300 via-emerald-200 to-green-400 bg-clip-text text-transparent',
    textGlow: 'drop-shadow-[0_0_12px_rgba(163,230,53,0.75)]',
  },
};

export const THEME_CARD_STYLES: Record<
  ProfileCardTheme,
  {
    label: string;
    swatch: string;
    container: string;
    heading: string;
    subtext: string;
    metaText: string;
    metaStrong: string;
    secondaryBtn: string;
    isLight: boolean;
  }
> = {
  white: {
    label: 'Ivory',
    swatch: 'bg-white border-[#7C1826]/30 text-[#2B0B10]',
    container: 'crimson-card text-[#2B0B10]',
    heading: 'text-[#2B0B10]',
    subtext: 'text-[#6E1420]/80',
    metaText: 'text-[#6E1420]/75',
    metaStrong: 'text-[#2B0B10]',
    secondaryBtn: 'border-[#7C1826]/25 text-[#6E1420] hover:bg-[#FDF4F4] bg-white',
    isLight: true,
  },
  red: {
    label: 'Crimson',
    swatch: 'bg-[#7C1826] border-[#7C1826] text-white',
    container: 'crimson-panel border-white/25 text-white',
    heading: 'text-white',
    subtext: 'text-[#FFF5F5]/85',
    metaText: 'text-[#FFB3BD]',
    metaStrong: 'text-white',
    secondaryBtn: 'border-white/30 text-white hover:bg-white/15 bg-[#520F18]/50',
    isLight: false,
  },
  black: {
    label: 'Obsidian',
    swatch: 'bg-[#18070A] border-[#7C1826]/50 text-white',
    container: 'bg-[#18070A] border-[#7C1826]/40 text-white',
    heading: 'text-white',
    subtext: 'text-neutral-300',
    metaText: 'text-neutral-400',
    metaStrong: 'text-white',
    secondaryBtn: 'border-white/20 text-white hover:border-[#9E1F2E] bg-[#2B080D]',
    isLight: false,
  },
  midnight: {
    label: 'Midnight',
    swatch: 'bg-gradient-to-br from-[#0B132B] to-[#1C2541] border-sky-400/40 text-white',
    container: 'bg-gradient-to-br from-[#0B132B] via-[#131D3A] to-[#1C2541] border-sky-400/25 text-white shadow-xl',
    heading: 'text-white',
    subtext: 'text-sky-100/80',
    metaText: 'text-sky-200/75',
    metaStrong: 'text-white',
    secondaryBtn: 'border-sky-300/25 text-white hover:bg-white/10 bg-[#0B132B]/70',
    isLight: false,
  },
  emerald: {
    label: 'Emerald',
    swatch: 'bg-gradient-to-br from-[#06291E] to-[#0B4A36] border-emerald-400/40 text-white',
    container: 'bg-gradient-to-br from-[#06291E] via-[#093A2A] to-[#0E513B] border-emerald-400/25 text-white shadow-xl',
    heading: 'text-white',
    subtext: 'text-emerald-100/85',
    metaText: 'text-emerald-200/75',
    metaStrong: 'text-white',
    secondaryBtn: 'border-emerald-300/25 text-white hover:bg-white/10 bg-[#06291E]/70',
    isLight: false,
  },
  royal: {
    label: 'Royal',
    swatch: 'bg-gradient-to-br from-[#1E0E3B] to-[#3B1868] border-violet-400/40 text-white',
    container: 'bg-gradient-to-br from-[#1B0B36] via-[#2B1254] to-[#3E186F] border-violet-400/25 text-white shadow-xl',
    heading: 'text-white',
    subtext: 'text-violet-100/85',
    metaText: 'text-violet-200/75',
    metaStrong: 'text-white',
    secondaryBtn: 'border-violet-300/25 text-white hover:bg-white/10 bg-[#1B0B36]/70',
    isLight: false,
  },
  sunset: {
    label: 'Sunset',
    swatch: 'bg-gradient-to-br from-[#4A121C] via-[#8F2420] to-[#B45309] border-amber-400/40 text-white',
    container: 'bg-gradient-to-br from-[#3B0D16] via-[#7A1E24] to-[#9A3412] border-amber-300/30 text-white shadow-xl',
    heading: 'text-white',
    subtext: 'text-amber-50/85',
    metaText: 'text-amber-200/80',
    metaStrong: 'text-white',
    secondaryBtn: 'border-amber-200/30 text-white hover:bg-white/10 bg-[#3B0D16]/60',
    isLight: false,
  },
  glass: {
    label: 'Rose Glass',
    swatch: 'bg-gradient-to-br from-[#FFF8F8] to-[#FBE3E6] border-[#7C1826]/30 text-[#2B0B10]',
    container: 'bg-gradient-to-br from-white/95 via-[#FFF6F7]/95 to-[#FDE7EA]/95 backdrop-blur-md border-[#7C1826]/25 text-[#2B0B10] shadow-lg',
    heading: 'text-[#2B0B10]',
    subtext: 'text-[#6E1420]/85',
    metaText: 'text-[#6E1420]/75',
    metaStrong: 'text-[#2B0B10]',
    secondaryBtn: 'border-[#7C1826]/25 text-[#6E1420] hover:bg-white bg-white/80',
    isLight: true,
  },
};

export const FONT_OPTIONS: Record<
  ProfileFontStyle,
  {
    label: string;
    sample: string;
    cssFamily: string;
    scaleClass: string;
  }
> = {
  outfit: {
    label: 'Outfit',
    sample: 'Modern Bold',
    cssFamily: '"Outfit", ui-sans-serif, system-ui, sans-serif',
    scaleClass: '',
  },
  'press-start': {
    label: 'Pixel Craft',
    sample: '8-BIT HERO',
    cssFamily: '"Press Start 2P", monospace',
    scaleClass: 'text-[0.74em] leading-snug tracking-tight',
  },
  orbitron: {
    label: 'Orbitron',
    sample: 'CYBER PRO',
    cssFamily: '"Orbitron", ui-sans-serif, sans-serif',
    scaleClass: 'tracking-wider',
  },
  cinzel: {
    label: 'Cinzel',
    sample: 'ROYAL CREST',
    cssFamily: '"Cinzel", Georgia, serif',
    scaleClass: 'tracking-wide',
  },
  bangers: {
    label: 'Bangers',
    sample: 'ARCADE POP!',
    cssFamily: '"Bangers", cursive',
    scaleClass: 'tracking-widest text-[1.12em]',
  },
  oswald: {
    label: 'Oswald',
    sample: 'ARENA PRO',
    cssFamily: '"Oswald", ui-sans-serif, sans-serif',
    scaleClass: 'tracking-wide',
  },
  jetbrains: {
    label: 'JetBrains',
    sample: 'DEV_GAMER',
    cssFamily: '"JetBrains Mono", ui-monospace, monospace',
    scaleClass: 'tracking-tight',
  },
  playfair: {
    label: 'Playfair',
    sample: 'Editorial',
    cssFamily: '"Playfair Display", Georgia, serif',
    scaleClass: '',
  },
};

export const BANNER_PRESET_STYLES: Record<
  ProfileBannerPreset,
  {
    label: string;
    cssClass: string;
    pattern?: 'grid' | 'dots' | 'none';
  }
> = {
  none: {
    label: 'None',
    cssClass: 'bg-transparent',
    pattern: 'none',
  },
  'crimson-forge': {
    label: 'Crimson Forge',
    cssClass: 'bg-gradient-to-r from-[#2D070C] via-[#8E1B2A] to-[#4A0D16]',
    pattern: 'grid',
  },
  'nether-portal': {
    label: 'Nether Portal',
    cssClass: 'bg-gradient-to-r from-[#1A0526] via-[#6D28D9] to-[#2E1065]',
    pattern: 'dots',
  },
  'emerald-craft': {
    label: 'Emerald Biome',
    cssClass: 'bg-gradient-to-r from-[#042F2E] via-[#059669] to-[#064E3B]',
    pattern: 'grid',
  },
  'golden-arena': {
    label: 'Golden Arena',
    cssClass: 'bg-gradient-to-r from-[#3A1F04] via-[#D97706] to-[#451A03]',
    pattern: 'dots',
  },
  'cyber-grid': {
    label: 'Cyber Horizon',
    cssClass: 'bg-gradient-to-r from-[#082F49] via-[#0284C7] to-[#1E1B4B]',
    pattern: 'grid',
  },
  'midnight-aurora': {
    label: 'Aurora Sky',
    cssClass: 'bg-gradient-to-r from-[#0F172A] via-[#0D9488] to-[#312E81]',
    pattern: 'dots',
  },
  'sunset-drift': {
    label: 'Sunset Drift',
    cssClass: 'bg-gradient-to-r from-[#581C87] via-[#E11D48] to-[#EA580C]',
    pattern: 'none',
  },
};

export const ANIMATION_OPTIONS: Record<
  ProfileAnimationType,
  {
    label: string;
    description: string;
  }
> = {
  none: { label: 'None', description: 'Clean static card' },
  aurora: { label: 'Aurora Glow', description: 'Soft drifting nebula light' },
  particles: { label: 'Ember Sparks', description: 'Rising glowing particles' },
  shimmer: { label: 'Holo Shimmer', description: 'Foil light sweep across card' },
  matrix: { label: 'Digital Rain', description: 'Falling vertical code streams' },
  starfield: { label: 'Starfield', description: 'Twinkling night stars' },
  'pulse-border': { label: 'Pulse Aura', description: 'Breathing accent glow ring' },
  'cyber-scan': { label: 'Cyber Scan', description: 'Sci-fi visor scan beam' },
  confetti: { label: 'Victory Sparks', description: 'Celebration floating bursts' },
};

export const AVATAR_FRAME_OPTIONS: readonly { id: ProfileAvatarFrame; label: string }[] = [
  { id: 'none', label: 'Clean' },
  { id: 'accent', label: 'Accent Ring' },
  { id: 'gold', label: 'Gold Ring' },
  { id: 'glow', label: 'Neon Glow' },
  { id: 'rainbow', label: 'Prismatic' },
  { id: 'fire', label: 'Ember Flame' },
  { id: 'cyber', label: 'Cyber Halo' },
  { id: 'pixel', label: 'Pixel Block' },
];

export const AVATAR_SHAPE_OPTIONS: readonly { id: ProfileAvatarShape; label: string }[] = [
  { id: 'rounded', label: 'Squircle' },
  { id: 'circle', label: 'Circle' },
  { id: 'hexagon', label: 'Hexagon' },
  { id: 'square', label: 'Sharp' },
];

export const NAME_EFFECT_OPTIONS: readonly { id: ProfileNameEffect; label: string }[] = [
  { id: 'none', label: 'Clean' },
  { id: 'gradient', label: 'Gradient' },
  { id: 'glow', label: 'Glow' },
  { id: 'outline', label: 'Arcade Pop' },
  { id: 'rainbow', label: 'Prismatic' },
];

export const POPULAR_GOOGLE_FONTS = [
  'Bebas Neue',
  'Silkscreen',
  'Permanent Marker',
  'Rubik Glitch',
  'Monoton',
  'Press Start 2P',
  'Syne',
  'Black Ops One',
] as const;

export function getAvatarShapeClass(shape: ProfileAvatarShape | undefined): string {
  switch (shape) {
    case 'circle':
      return 'rounded-full';
    case 'hexagon':
      return 'avatar-shape-hexagon';
    case 'square':
      return 'rounded-none';
    case 'rounded':
    default:
      return 'rounded-xl';
  }
}

export function getAvatarFrameClass(
  frame: ProfileAvatarFrame | undefined,
  accent: ProfileAccentColor | undefined
): string {
  const safeAccent = sanitizeAccentColor(accent);
  const accentStyle = ACCENT_STYLES[safeAccent];
  switch (frame) {
    case 'accent':
      return accentStyle.ringBorder;
    case 'gold':
      return 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#FFFDFD]';
    case 'glow':
      return accentStyle.glowShadow;
    case 'rainbow':
      return 'profile-rainbow-ring';
    case 'fire':
      return 'profile-fire-ring';
    case 'cyber':
      return 'profile-cyber-ring';
    case 'pixel':
      return 'profile-pixel-ring';
    case 'none':
    default:
      return 'border border-[#7C1826]/20';
  }
}

export function getNameEffectClass(
  effect: ProfileNameEffect | undefined,
  accent: ProfileAccentColor | undefined,
  isLightTheme: boolean
): string {
  const safeAccent = sanitizeAccentColor(accent);
  const accentStyle = ACCENT_STYLES[safeAccent];
  switch (effect) {
    case 'gradient':
      return isLightTheme
        ? 'bg-gradient-to-r from-[#7C1826] via-[#C81E3A] to-[#D97706] bg-clip-text text-transparent'
        : accentStyle.gradientText;
    case 'glow':
      return accentStyle.textGlow;
    case 'outline':
      return isLightTheme
        ? 'drop-shadow-[2px_2px_0px_rgba(124,24,38,0.28)]'
        : 'drop-shadow-[2px_2px_0px_rgba(0,0,0,0.75)]';
    case 'rainbow':
      return 'profile-rainbow-text';
    case 'none':
    default:
      return '';
  }
}

export function resolveProfileFontFamily(
  fontStyle: ProfileFontStyle | undefined,
  customFontName: string | undefined
): { fontFamily: string; scaleClass: string } {
  const custom = sanitizeCustomFontName(customFontName);
  if (custom) {
    return {
      fontFamily: `"${custom}", "Outfit", ui-sans-serif, system-ui, sans-serif`,
      scaleClass: '',
    };
  }
  const safe = sanitizeFontStyle(fontStyle);
  const meta = FONT_OPTIONS[safe];
  return {
    fontFamily: meta.cssFamily,
    scaleClass: meta.scaleClass,
  };
}

const loadedDynamicFonts = new Set<string>();

/**
 * Dynamically injects a Google Fonts stylesheet link when a user types a custom Google Font family name.
 * Input is strictly sanitized to [a-zA-Z0-9 ]+ so zero CSS/URL injection is possible.
 */
export function useDynamicGoogleFont(customFontName?: string): void {
  const clean = sanitizeCustomFontName(customFontName);
  useEffect(() => {
    if (!clean || typeof document === 'undefined') return;
    if (loadedDynamicFonts.has(clean.toLowerCase())) return;
    loadedDynamicFonts.add(clean.toLowerCase());
    const linkId = `sct-gfont-${clean.toLowerCase().replace(/\s+/g, '-')}`;
    if (document.getElementById(linkId)) return;
    const link = document.createElement('link');
    link.id = linkId;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(clean).replace(/%20/g, '+')}:wght@400;600;700;800&display=swap`;
    document.head.appendChild(link);
  }, [clean]);
}
