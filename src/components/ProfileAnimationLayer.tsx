import React, { useEffect, useRef, useState } from 'react';
import {
  ACCENT_STYLES,
  BANNER_PRESET_STYLES,
  getAvatarFrameClass,
  getAvatarShapeClass,
  isSafeExternalMediaUrl,
  sanitizeAccentColor,
  sanitizeAnimationOpacity,
  sanitizeAvatarFrame,
  sanitizeAvatarShape,
  sanitizeBannerPreset,
  sanitizeCardAnimation,
} from '../lib/profileStyles';
import type {
  ProfileAccentColor,
  ProfileAnimationType,
  ProfileAvatarFrame,
  ProfileAvatarShape,
  ProfileBannerPreset,
} from '../types/app';

const PARTICLE_SEEDS = [
  { left: '8%', delay: '0s', duration: '4.2s', size: 6 },
  { left: '19%', delay: '1.1s', duration: '5.1s', size: 4 },
  { left: '31%', delay: '0.6s', duration: '4.6s', size: 7 },
  { left: '44%', delay: '2.0s', duration: '4.9s', size: 5 },
  { left: '57%', delay: '0.4s', duration: '3.9s', size: 6 },
  { left: '69%', delay: '1.7s', duration: '5.3s', size: 4 },
  { left: '81%', delay: '0.9s', duration: '4.4s', size: 7 },
  { left: '92%', delay: '2.3s', duration: '4.8s', size: 5 },
];

const STAR_SEEDS = [
  { left: '10%', top: '18%', delay: '0s', size: 3 },
  { left: '24%', top: '65%', delay: '0.8s', size: 4 },
  { left: '38%', top: '28%', delay: '1.5s', size: 2.5 },
  { left: '52%', top: '72%', delay: '0.4s', size: 3.5 },
  { left: '65%', top: '20%', delay: '1.9s', size: 4 },
  { left: '76%', top: '54%', delay: '1.1s', size: 3 },
  { left: '88%', top: '26%', delay: '0.6s', size: 3.5 },
  { left: '93%', top: '76%', delay: '2.1s', size: 2.5 },
  { left: '15%', top: '82%', delay: '1.3s', size: 3 },
  { left: '48%', top: '14%', delay: '2.4s', size: 3 },
];

const RAIN_SEEDS = [
  { left: '6%', delay: '0s', duration: '2.7s' },
  { left: '16%', delay: '0.9s', duration: '3.1s' },
  { left: '28%', delay: '0.3s', duration: '2.5s' },
  { left: '41%', delay: '1.4s', duration: '3.4s' },
  { left: '54%', delay: '0.6s', duration: '2.8s' },
  { left: '66%', delay: '1.8s', duration: '3.2s' },
  { left: '79%', delay: '0.2s', duration: '2.9s' },
  { left: '90%', delay: '1.1s', duration: '2.6s' },
];

const CONFETTI_COLORS = ['#F59E0B', '#EC4899', '#38BDF8', '#34D399', '#A78BFA', '#FB7185'];

function detectExternalAnimationKind(url: string): 'lottie' | 'video' | 'image' | 'none' {
  const clean = url.trim();
  if (!isSafeExternalMediaUrl(clean)) return 'none';
  const lower = clean.toLowerCase().split('?')[0];
  if (lower.endsWith('.json') || lower.includes('lottiefiles.com') && lower.endsWith('.json')) {
    return 'lottie';
  }
  if (lower.endsWith('.mp4') || lower.endsWith('.webm')) {
    return 'video';
  }
  return 'image';
}

function LottieUrlOverlay({ url, opacity }: { url: string; opacity: number }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let instance: { destroy?: () => void } | null = null;
    setFailed(false);

    (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error('Failed to load Lottie JSON');
        const animationData = await res.json();
        if (!active || !containerRef.current) return;
        const lottieMod = await import('lottie-web');
        const lottie = lottieMod.default || lottieMod;
        if (!active || !containerRef.current) return;
        instance = lottie.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: true,
          autoplay: true,
          animationData,
          rendererSettings: {
            preserveAspectRatio: 'xMidYMid slice',
          },
        });
      } catch {
        if (active) setFailed(true);
      }
    })();

    return () => {
      active = false;
      try {
        instance?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [url]);

  if (failed) return null;

  return (
    <div
      ref={containerRef}
      style={{ opacity }}
      className="pointer-events-none absolute inset-0 w-full h-full overflow-hidden"
      aria-hidden="true"
    />
  );
}

export function ProfileAnimationLayer({
  animation,
  customAnimationUrl,
  animationOpacity,
  accentColor,
}: {
  animation?: ProfileAnimationType;
  customAnimationUrl?: string;
  animationOpacity?: number;
  accentColor?: ProfileAccentColor;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeAnim = sanitizeCardAnimation(animation);
  const safeAccent = sanitizeAccentColor(accentColor);
  const accentHex = ACCENT_STYLES[safeAccent].hex;
  const opacityVal = sanitizeAnimationOpacity(animationOpacity) / 100;
  const externalUrl = (customAnimationUrl || '').trim();
  const externalKind = externalUrl ? detectExternalAnimationKind(externalUrl) : 'none';

  useEffect(() => {
    setImgFailed(false);
  }, [externalUrl]);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden="true">
      {/* Built-in CSS Compositor Animations */}
      {safeAnim === 'aurora' && (
        <div
          style={{
            opacity: Math.min(0.9, opacityVal + 0.15),
            background: `radial-gradient(circle at 20% 25%, ${accentHex}66 0%, transparent 55%), radial-gradient(circle at 82% 75%, #a855f755 0%, transparent 52%), radial-gradient(circle at 55% 40%, #38bdf844 0%, transparent 48%)`,
          }}
          className="profile-anim-aurora absolute -inset-10 blur-2xl"
        />
      )}

      {safeAnim === 'shimmer' && (
        <div
          style={{ opacity: Math.min(0.85, opacityVal + 0.1) }}
          className="profile-anim-shimmer absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent"
        />
      )}

      {safeAnim === 'particles' && (
        <div style={{ opacity: Math.min(1, opacityVal + 0.25) }} className="absolute inset-0">
          {PARTICLE_SEEDS.map((p, idx) => (
            <span
              key={idx}
              style={{
                left: p.left,
                bottom: '-10px',
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: accentHex,
                boxShadow: `0 0 10px ${accentHex}`,
                animationDelay: p.delay,
                animationDuration: p.duration,
              }}
              className="profile-anim-particle absolute rounded-full"
            />
          ))}
        </div>
      )}

      {safeAnim === 'starfield' && (
        <div style={{ opacity: Math.min(1, opacityVal + 0.25) }} className="absolute inset-0">
          {STAR_SEEDS.map((s, idx) => (
            <span
              key={idx}
              style={{
                left: s.left,
                top: s.top,
                width: `${s.size}px`,
                height: `${s.size}px`,
                backgroundColor: '#FFFFFF',
                boxShadow: `0 0 8px ${accentHex}`,
                animationDelay: s.delay,
              }}
              className="profile-anim-star absolute rounded-full"
            />
          ))}
        </div>
      )}

      {safeAnim === 'matrix' && (
        <div style={{ opacity: Math.min(0.95, opacityVal + 0.15) }} className="absolute inset-0">
          {RAIN_SEEDS.map((r, idx) => (
            <span
              key={idx}
              style={{
                left: r.left,
                top: '-30%',
                background: `linear-gradient(to bottom, transparent, ${accentHex}, #ffffff)`,
                animationDelay: r.delay,
                animationDuration: r.duration,
              }}
              className="profile-anim-rain absolute w-[2px] h-16 rounded-full"
            />
          ))}
        </div>
      )}

      {safeAnim === 'cyber-scan' && (
        <div style={{ opacity: Math.min(0.9, opacityVal + 0.1) }} className="absolute inset-0">
          <div
            style={{
              background: `linear-gradient(to bottom, transparent, ${accentHex}66, transparent)`,
            }}
            className="profile-anim-scan absolute inset-x-0 top-0 h-16"
          />
        </div>
      )}

      {safeAnim === 'pulse-border' && (
        <div
          style={{
            boxShadow: `inset 0 0 0 2.5px ${accentHex}, inset 0 0 28px ${accentHex}55`,
          }}
          className="profile-anim-border-pulse absolute inset-0 rounded-[inherit]"
        />
      )}

      {safeAnim === 'confetti' && (
        <div style={{ opacity: Math.min(1, opacityVal + 0.25) }} className="absolute inset-0">
          {PARTICLE_SEEDS.map((p, idx) => (
            <span
              key={idx}
              style={{
                left: p.left,
                bottom: '-10px',
                width: `${p.size + 1}px`,
                height: `${Math.max(3, p.size - 1)}px`,
                backgroundColor: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
                animationDelay: p.delay,
                animationDuration: p.duration,
              }}
              className="profile-anim-particle absolute rounded-xs"
            />
          ))}
        </div>
      )}

      {/* External Source Animation (Lottie JSON, MP4/WebM Video, or Animated GIF/WebP) */}
      {externalKind === 'lottie' && <LottieUrlOverlay url={externalUrl} opacity={opacityVal} />}

      {externalKind === 'video' && (
        <video
          src={externalUrl}
          autoPlay
          loop
          muted
          playsInline
          style={{ opacity: opacityVal }}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}

      {externalKind === 'image' && !imgFailed && (
        <img
          src={externalUrl}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          style={{ opacity: opacityVal }}
          className="absolute inset-0 w-full h-full object-cover"
        />
      )}
    </div>
  );
}

export function ProfileBannerStrip({
  bannerUrl,
  bannerPreset,
  heightClass = 'h-28 sm:h-36',
  overlayText,
}: {
  bannerUrl?: string;
  bannerPreset?: ProfileBannerPreset;
  heightClass?: string;
  overlayText?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeUrl = bannerUrl && isSafeExternalMediaUrl(bannerUrl) ? bannerUrl : '';
  const safePreset = sanitizeBannerPreset(bannerPreset);

  useEffect(() => {
    setImgFailed(false);
  }, [safeUrl]);

  const showImage = Boolean(safeUrl && !imgFailed);
  const showPreset = !showImage && safePreset !== 'none';

  if (!showImage && !showPreset) return null;

  const presetMeta = BANNER_PRESET_STYLES[safePreset];

  return (
    <div className={`relative w-full ${heightClass} overflow-hidden shrink-0`}>
      {showImage ? (
        <img
          src={safeUrl}
          alt="Member profile banner"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className={`w-full h-full relative ${presetMeta.cssClass}`}>
          {presetMeta.pattern === 'grid' && <div className="absolute inset-0 bg-pixel-grid opacity-30" />}
          {presetMeta.pattern === 'dots' && (
            <div
              className="absolute inset-0 opacity-25"
              style={{
                backgroundImage: 'radial-gradient(rgba(255,255,255,0.6) 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
            />
          )}
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />
      {overlayText && (
        <span className="pointer-events-none absolute bottom-2.5 right-3.5 text-[11px] font-semibold text-white/90 drop-shadow-xs">
          {overlayText}
        </span>
      )}
    </div>
  );
}

export function StyledProfileAvatar({
  photoUrl,
  name,
  accentColor,
  avatarFrame,
  avatarShape,
  sizeClass = 'w-20 h-20',
  textSizeClass = 'text-2xl',
}: {
  photoUrl?: string;
  name: string;
  accentColor?: ProfileAccentColor;
  avatarFrame?: ProfileAvatarFrame;
  avatarShape?: ProfileAvatarShape;
  sizeClass?: string;
  textSizeClass?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeAccent = sanitizeAccentColor(accentColor);
  const safeFrame = sanitizeAvatarFrame(avatarFrame);
  const safeShape = sanitizeAvatarShape(avatarShape);
  const shapeClass = getAvatarShapeClass(safeShape);
  const frameClass = getAvatarFrameClass(safeFrame, safeAccent);
  const accentStyle = ACCENT_STYLES[safeAccent];

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const showImg = Boolean(photoUrl && !imgFailed);

  // Rainbow frame wraps inner avatar in gradient border container
  if (safeFrame === 'rainbow') {
    return (
      <div className={`${sizeClass} ${shapeClass} profile-rainbow-ring shrink-0 inline-flex items-center justify-center`}>
        {showImg ? (
          <img
            src={photoUrl}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`w-full h-full object-cover ${shapeClass}`}
          />
        ) : (
          <div
            className={`w-full h-full font-display ${textSizeClass} font-bold flex items-center justify-center ${accentStyle.avatarBg} ${shapeClass}`}
          >
            {(name || 'M').charAt(0).toUpperCase()}
          </div>
        )}
      </div>
    );
  }

  if (showImg) {
    return (
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} ${shapeClass} object-cover shrink-0 ${frameClass}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${shapeClass} font-display ${textSizeClass} font-bold flex items-center justify-center shrink-0 ${accentStyle.avatarBg} ${frameClass}`}
    >
      {(name || 'M').charAt(0).toUpperCase()}
    </div>
  );
}
