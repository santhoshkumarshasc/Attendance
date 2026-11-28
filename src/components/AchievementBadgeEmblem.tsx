import React from 'react';
import {
  Award,
  Crown,
  Flame,
  Gem,
  Heart,
  Lock,
  Palette,
  Radio,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Youtube,
  Zap,
} from 'lucide-react';
import type { AchievementBadge, BadgeTier, UserBadgeAward } from '../types/app';

const TIER_STYLES: Record<
  BadgeTier,
  {
    badgeBg: string;
    ring: string;
    label: string;
    cardTint: string;
  }
> = {
  bronze: {
    badgeBg: 'bg-gradient-to-br from-amber-700 via-orange-600 to-amber-900 text-amber-50',
    ring: 'ring-2 ring-amber-400/50',
    label: 'text-amber-800',
    cardTint: 'bg-[#FFF9F4] border-amber-300/60',
  },
  silver: {
    badgeBg: 'bg-gradient-to-br from-slate-500 via-slate-600 to-slate-800 text-white',
    ring: 'ring-2 ring-slate-300',
    label: 'text-slate-700',
    cardTint: 'bg-[#F8FAFC] border-slate-300/75',
  },
  gold: {
    badgeBg: 'bg-gradient-to-br from-amber-400 via-yellow-500 to-amber-700 text-[#2B0B10]',
    ring: 'ring-2 ring-amber-300 shadow-[0_6px_18px_-4px_rgba(245,158,11,0.45)]',
    label: 'text-amber-800',
    cardTint: 'bg-[#FFFBEB] border-amber-400/70',
  },
  crimson: {
    badgeBg: 'bg-gradient-to-br from-[#9E1F2E] via-[#7C1826] to-[#520F18] text-white',
    ring: 'ring-2 ring-[#FFB3BD]/70 shadow-[0_6px_18px_-4px_rgba(124,24,38,0.4)]',
    label: 'text-[#7C1826]',
    cardTint: 'bg-[#FDF4F4] border-[#7C1826]/35',
  },
  emerald: {
    badgeBg: 'bg-gradient-to-br from-emerald-500 via-emerald-600 to-emerald-800 text-white',
    ring: 'ring-2 ring-emerald-300 shadow-[0_6px_18px_-4px_rgba(16,185,129,0.4)]',
    label: 'text-emerald-800',
    cardTint: 'bg-emerald-50/70 border-emerald-300/80',
  },
};

export function renderBadgeIcon(icon: string, className: string) {
  switch (icon) {
    case 'first-stream':
      return <Radio className={className} />;
    case 'regular':
    case 'award':
      return <Award className={className} />;
    case 'veteran':
    case 'trophy':
      return <Trophy className={className} />;
    case 'streak-3':
    case 'flame':
      return <Flame className={className} />;
    case 'streak-7':
    case 'crown':
      return <Crown className={className} />;
    case 'centurion':
    case 'zap':
      return <Zap className={className} />;
    case 'youtube':
      return <Youtube className={className} />;
    case 'styled':
      return <Palette className={className} />;
    case 'star':
      return <Star className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'gem':
      return <Gem className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'shield':
    default:
      return <ShieldCheck className={className} />;
  }
}

export function AchievementBadgeEmblem({
  badge,
  size = 'md',
}: {
  badge: AchievementBadge;
  size?: 'sm' | 'md';
}) {
  const tierStyle = TIER_STYLES[badge.tier || 'crimson'];
  const dims = size === 'sm' ? 'w-8 h-8 rounded-xl' : 'w-11 h-11 rounded-2xl';
  const iconDims = size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  if (!badge.unlocked) {
    return (
      <div
        title={`${badge.badgeTitle || badge.label} (Locked)`}
        className={`${dims} bg-[#FDF4F4] border border-[#7C1826]/15 text-[#6E1420]/40 flex items-center justify-center shrink-0`}
      >
        <Lock className={iconDims} />
      </div>
    );
  }

  return (
    <div
      title={`${badge.badgeTitle || badge.label} · ${badge.tier.toUpperCase()} Badge`}
      className={`${dims} ${tierStyle.badgeBg} ${tierStyle.ring} flex items-center justify-center shrink-0 relative`}
    >
      {renderBadgeIcon(badge.icon, iconDims)}
    </div>
  );
}

export function CustomBadgeEmblem({
  title,
  tier,
  icon,
  imageUrl,
  showBorder = true,
  size = 'md',
}: {
  title: string;
  tier: BadgeTier;
  icon: string;
  imageUrl?: string;
  showBorder?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  const tierStyle = TIER_STYLES[tier || 'crimson'];
  const dims =
    size === 'xs'
      ? 'w-6 h-6 rounded-lg'
      : size === 'sm'
      ? 'w-8 h-8 rounded-xl'
      : size === 'lg'
      ? 'w-14 h-14 rounded-2xl'
      : 'w-11 h-11 rounded-2xl';
  const borderlessImageDims =
    size === 'xs'
      ? 'w-6 h-6'
      : size === 'sm'
      ? 'w-8 h-8'
      : size === 'lg'
      ? 'w-14 h-14'
      : 'w-11 h-11';
  const iconDims =
    size === 'xs' ? 'w-3.5 h-3.5' : size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';

  if (imageUrl) {
    return (
      <div
        title={`${title} · ${tier.toUpperCase()} Admin Badge`}
        className={
          showBorder
            ? `${dims} ${tierStyle.ring} overflow-hidden shrink-0 bg-[#2B080D]`
            : `${borderlessImageDims} shrink-0 flex items-center justify-center bg-transparent`
        }
      >
        <img
          src={imageUrl}
          alt={title}
          referrerPolicy="no-referrer"
          className={showBorder ? 'w-full h-full object-cover' : 'w-full h-full object-contain'}
        />
      </div>
    );
  }

  return (
    <div
      title={`${title} · ${tier.toUpperCase()} Admin Badge`}
      className={`${dims} ${tierStyle.badgeBg} ${showBorder ? tierStyle.ring : ''} flex items-center justify-center shrink-0 relative`}
    >
      {renderBadgeIcon(icon, iconDims)}
    </div>
  );
}

export function getBadgeTierCardStyle(tier: BadgeTier) {
  return TIER_STYLES[tier] || TIER_STYLES.crimson;
}

export function EarnedBadgesStrip({
  badges,
  customBadges = [],
}: {
  badges: AchievementBadge[];
  customBadges?: UserBadgeAward[];
}) {
  const unlocked = badges.filter((b) => b.unlocked);
  const totalCount = unlocked.length + customBadges.length;
  if (totalCount === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider opacity-80 mr-1">
        <Sparkles className="w-3 h-3" />
        <span>Badges ({totalCount})</span>
      </span>
      {customBadges.map((award) => {
        const hasBorder = award.badgeShowBorder !== false;
        return (
          <div
            key={award.id}
            title={`${award.badgeTitle} (Admin Award)${award.note ? ` — ${award.note}` : `: ${award.badgeDescription}`}`}
            className={
              hasBorder
                ? 'inline-flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-xl bg-amber-400/20 border border-amber-400/45'
                : 'inline-flex items-center gap-1.5 px-1 py-1'
            }
          >
            <CustomBadgeEmblem
              title={award.badgeTitle}
              tier={award.badgeTier}
              icon={award.badgeIcon}
              imageUrl={award.badgeImageUrl}
              showBorder={hasBorder}
              size="sm"
            />
            <span className="text-[11px] font-extrabold tracking-tight whitespace-nowrap">
              {award.badgeTitle}
            </span>
          </div>
        );
      })}
      {unlocked.map((badge) => (
        <div
          key={badge.id}
          title={`${badge.badgeTitle || badge.label}: ${badge.description}`}
          className="inline-flex items-center gap-1.5 pr-2.5 pl-1 py-1 rounded-xl bg-black/10 border border-current/15"
        >
          <AchievementBadgeEmblem badge={badge} size="sm" />
          <span className="text-[11px] font-bold tracking-tight whitespace-nowrap">
            {badge.badgeTitle || badge.label}
          </span>
        </div>
      ))}
    </div>
  );
}

export function PublicCustomBadgesRow({
  customBadges,
  maxVisible = 3,
}: {
  customBadges?: UserBadgeAward[];
  maxVisible?: number;
}) {
  if (!customBadges || customBadges.length === 0) return null;
  const visible = customBadges.slice(0, maxVisible);
  const overflow = customBadges.length - visible.length;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {visible.map((award) => {
        const hasBorder = award.badgeShowBorder !== false;
        return (
          <span
            key={award.id}
            title={`${award.badgeTitle} · Awarded by Admin${award.note ? ` — ${award.note}` : ''}`}
            className={
              hasBorder
                ? 'inline-flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-lg bg-white border border-[#7C1826]/20 text-[10px] font-extrabold uppercase tracking-tight text-[#2B0B10] shadow-2xs'
                : 'inline-flex items-center gap-1.5 px-0.5 py-0.5 text-[10px] font-extrabold uppercase tracking-tight text-[#2B0B10]'
            }
          >
            <CustomBadgeEmblem
              title={award.badgeTitle}
              tier={award.badgeTier}
              icon={award.badgeIcon}
              imageUrl={award.badgeImageUrl}
              showBorder={hasBorder}
              size="xs"
            />
            <span className="truncate max-w-[110px]">{award.badgeTitle}</span>
          </span>
        );
      })}
      {overflow > 0 && (
        <span className="text-[10px] font-mono font-bold text-[#7C1826] px-1.5">
          +{overflow}
        </span>
      )}
    </div>
  );
}
