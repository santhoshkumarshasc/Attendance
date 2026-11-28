import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Crop,
  FlipHorizontal2,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

export interface ImageCropModalProps {
  open: boolean;
  imageSrc: string;
  aspectRatio: number; // e.g., 1 for avatar, 16 / 5 for banner
  title: string;
  cropGuide?: 'circle' | 'rounded' | 'banner';
  maxOutputWidth: number;
  maxOutputHeight: number;
  maxDataUrlBytes: number;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => void;
}

export function ImageCropModal({
  open,
  imageSrc,
  aspectRatio,
  title,
  cropGuide = 'rounded',
  maxOutputWidth,
  maxOutputHeight,
  maxDataUrlBytes,
  onCancel,
  onApply,
}: ImageCropModalProps) {
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [flipX, setFlipX] = useState(false);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [applying, setApplying] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; origX: number; origY: number } | null>(null);

  const stageWidth = aspectRatio > 1.5 ? 520 : 320;
  const stageHeight = Math.round(stageWidth / aspectRatio);

  useEffect(() => {
    if (!open || !imageSrc) return;
    setLoadError(null);
    setZoom(1);
    setRotation(0);
    setFlipX(false);
    setOffset({ x: 0, y: 0 });
    const img = new Image();
    if (!imageSrc.startsWith('data:') && !imageSrc.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      setImgEl(img);
    };
    img.onerror = () => {
      setImgEl(null);
      setLoadError(
        'This external image blocks canvas cropping (CORS). Upload a local image to crop, or use the external URL directly.'
      );
    };
    img.src = imageSrc;
  }, [open, imageSrc]);

  const computeBaseScale = useCallback(() => {
    if (!imgEl) return 1;
    const isRotated90 = Math.abs(rotation % 180) === 90;
    const naturalW = isRotated90 ? imgEl.naturalHeight : imgEl.naturalWidth;
    const naturalH = isRotated90 ? imgEl.naturalWidth : imgEl.naturalHeight;
    if (!naturalW || !naturalH) return 1;
    // Cover-fit scale so image completely covers the crop viewport at zoom = 1
    return Math.max(stageWidth / naturalW, stageHeight / naturalH);
  }, [imgEl, rotation, stageWidth, stageHeight]);

  const clampOffset = useCallback(
    (nextX: number, nextY: number, nextZoom = zoom) => {
      if (!imgEl) return { x: 0, y: 0 };
      const isRotated90 = Math.abs(rotation % 180) === 90;
      const naturalW = isRotated90 ? imgEl.naturalHeight : imgEl.naturalWidth;
      const naturalH = isRotated90 ? imgEl.naturalWidth : imgEl.naturalHeight;
      const scale = computeBaseScale() * nextZoom;
      const renderedW = naturalW * scale;
      const renderedH = naturalH * scale;
      const maxPanX = Math.max(0, (renderedW - stageWidth) / 2);
      const maxPanY = Math.max(0, (renderedH - stageHeight) / 2);
      return {
        x: Math.max(-maxPanX, Math.min(maxPanX, nextX)),
        y: Math.max(-maxPanY, Math.min(maxPanY, nextY)),
      };
    },
    [imgEl, rotation, zoom, computeBaseScale, stageWidth, stageHeight]
  );

  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom));
  }, [zoom, rotation, clampOffset]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!imgEl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const scaleFactor = stageWidth / Math.max(1, rect.width);
    const dx = (e.clientX - dragStartRef.current.x) * scaleFactor;
    const dy = (e.clientY - dragStartRef.current.y) * scaleFactor;
    setOffset(clampOffset(dragStartRef.current.origX + dx, dragStartRef.current.origY + dy));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleReset = () => {
    setZoom(1);
    setRotation(0);
    setFlipX(false);
    setOffset({ x: 0, y: 0 });
  };

  const handleApplyCrop = () => {
    if (!imgEl) return;
    setApplying(true);
    try {
      const outW = maxOutputWidth;
      const outH = maxOutputHeight;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported');

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#18070A';
      ctx.fillRect(0, 0, outW, outH);

      const scaleToOutput = outW / stageWidth;
      const drawScale = computeBaseScale() * zoom * scaleToOutput;

      ctx.save();
      ctx.translate(outW / 2 + offset.x * scaleToOutput, outH / 2 + offset.y * scaleToOutput);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(flipX ? -drawScale : drawScale, drawScale);
      ctx.drawImage(imgEl, -imgEl.naturalWidth / 2, -imgEl.naturalHeight / 2);
      ctx.restore();

      // Try WebP first for superior compression, fallback to JPEG
      let result = '';
      for (const mime of ['image/webp', 'image/jpeg']) {
        for (const q of [0.9, 0.82, 0.72, 0.62, 0.52]) {
          const candidate = canvas.toDataURL(mime, q);
          if (candidate.startsWith(`data:${mime}`) && candidate.length <= maxDataUrlBytes) {
            result = candidate;
            break;
          }
        }
        if (result) break;
      }

      if (!result) {
        // Fallback downscale pass if still over limit
        const smaller = document.createElement('canvas');
        smaller.width = Math.round(outW * 0.72);
        smaller.height = Math.round(outH * 0.72);
        const sctx = smaller.getContext('2d');
        if (sctx) {
          sctx.drawImage(canvas, 0, 0, smaller.width, smaller.height);
          result = smaller.toDataURL('image/jpeg', 0.68);
        } else {
          result = canvas.toDataURL('image/jpeg', 0.5);
        }
      }

      onApply(result);
    } catch {
      setLoadError('Unable to export cropped image. Try uploading a local PNG, JPG, or WebP file.');
    } finally {
      setApplying(false);
    }
  };

  if (!open) return null;

  const baseScale = computeBaseScale();
  const renderedScale = baseScale * zoom;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[70] bg-[#18070A]/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-[#FFFDFD] text-[#2B0B10] rounded-3xl border border-[#7C1826]/25 max-w-xl w-full shadow-2xl overflow-hidden my-auto">
        <div className="px-5 py-4 crimson-bar text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Crop className="w-4 h-4 text-[#FFB3BD]" />
            <h3 className="font-display text-base font-bold uppercase tracking-wide">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close cropper"
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {loadError ? (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-xs text-red-900 space-y-3">
              <p className="font-semibold">{loadError}</p>
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 rounded-xl bg-[#7C1826] text-white font-bold uppercase tracking-wider cursor-pointer"
              >
                Close
              </button>
            </div>
          ) : (
            <>
              <p className="text-xs text-[#6E1420]/80">
                Drag image to reposition, zoom in/out, or rotate to frame your exact crop.
              </p>

              {/* Interactive Crop Stage */}
              <div className="flex justify-center">
                <div
                  ref={stageRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{
                    width: '100%',
                    maxWidth: `${stageWidth}px`,
                    aspectRatio: `${stageWidth} / ${stageHeight}`,
                  }}
                  className={`relative overflow-hidden bg-[#18070A] select-none touch-none border-2 border-[#7C1826]/40 ${
                    cropGuide === 'circle' ? 'rounded-full' : 'rounded-2xl'
                  } ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
                >
                  {imgEl && (
                    <img
                      src={imageSrc}
                      alt="Crop preview"
                      draggable={false}
                      style={{
                        position: 'absolute',
                        left: '50%',
                        top: '50%',
                        width: `${imgEl.naturalWidth}px`,
                        height: `${imgEl.naturalHeight}px`,
                        maxWidth: 'none',
                        transform: `translate(-50%, -50%) translate(${(offset.x / stageWidth) * 100}%, ${(offset.y / stageHeight) * 100}%) rotate(${rotation}deg) scale(${flipX ? -renderedScale : renderedScale}, ${renderedScale})`,
                        transformOrigin: 'center center',
                      }}
                    />
                  )}

                  {/* Rule-of-thirds crop grid overlay */}
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <div key={idx} className="border border-white/15" />
                    ))}
                  </div>
                </div>
              </div>

              {/* Zoom & Transform Controls */}
              <div className="space-y-3 rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/15 p-3.5">
                <div className="flex items-center gap-3">
                  <ZoomOut className="w-4 h-4 text-[#7C1826] shrink-0" />
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.02}
                    value={zoom}
                    onChange={(e) => setZoom(parseFloat(e.target.value))}
                    aria-label="Crop zoom"
                    className="flex-1 accent-[#7C1826] cursor-pointer"
                  />
                  <ZoomIn className="w-4 h-4 text-[#7C1826] shrink-0" />
                  <span className="font-mono text-xs font-bold text-[#6E1420] tabular-nums w-11 text-right">
                    {zoom.toFixed(1)}x
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRotation((r) => (r - 90 + 360) % 360)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#7C1826]/20 text-xs font-semibold text-[#6E1420] hover:bg-[#FDE4E6] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Rotate Left</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotation((r) => (r + 90) % 360)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#7C1826]/20 text-xs font-semibold text-[#6E1420] hover:bg-[#FDE4E6] cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>Rotate Right</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlipX((f) => !f)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                        flipX
                          ? 'bg-[#7C1826] text-white border-[#7C1826]'
                          : 'bg-white text-[#6E1420] border-[#7C1826]/20 hover:bg-[#FDE4E6]'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      <span>Flip</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-[#6E1420]/75 hover:text-[#2B0B10] cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onCancel}
                  className="px-4 py-2 rounded-xl border border-[#7C1826]/25 text-xs font-bold uppercase tracking-wider text-[#6E1420] hover:bg-[#FDF4F4] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!imgEl || applying}
                  onClick={handleApplyCrop}
                  className="btn-smooth inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#6E1420] disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{applying ? 'Cropping...' : 'Apply Crop'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
