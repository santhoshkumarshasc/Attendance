import React, { useState } from 'react';
import { ArrowLeft, Calendar, ExternalLink, FileText, Image as ImageIcon, X } from 'lucide-react';
import type { AppPage, CustomPage } from '../types/app';

interface CustomPageViewProps {
  page: CustomPage | null;
  allPages: CustomPage[];
  onNavigate: (page: AppPage) => void;
  onSelectCustomPage: (slug: string) => void;
}

export function CustomPageView({
  page,
  allPages,
  onNavigate,
  onSelectCustomPage,
}: CustomPageViewProps) {
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  if (!page) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="crimson-card rounded-[28px] p-8 text-center space-y-4">
          <FileText className="w-9 h-9 text-[#7C1826] mx-auto" />
          <h1 className="font-display text-2xl font-extrabold uppercase text-[#6E1420]">
            Custom Page Not Found
          </h1>
          <p className="text-sm text-[#6E1420]/80">
            This page may have been unpublished or removed by an administrator.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="btn-smooth inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#7C1826] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>
    );
  }

  const blocks = page.content
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  const otherPages = allPages.filter((p) => p.slug !== page.slug);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8 text-[#2B0B10]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7C1826] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </button>

        <div className="flex items-center gap-2 text-xs text-[#6E1420]/75 tabular-nums">
          <span>{page.category}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>Updated {new Date(page.updatedAt).toLocaleDateString()}</span>
          </span>
        </div>
      </div>

      {/* Hero Header Card */}
      <article className="crimson-card rounded-[28px] overflow-hidden">
        {page.coverImageUrl && (
          <div className="w-full max-h-[380px] overflow-hidden bg-[#2B080D] border-b border-[#7C1826]/15">
            <img
              src={page.coverImageUrl}
              alt={page.title}
              referrerPolicy="no-referrer"
              className="w-full h-full max-h-[380px] object-cover"
            />
          </div>
        )}

        <div className="crimson-panel text-white px-6 sm:px-10 py-8 space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-[#FFB3BD]">
            {page.category}
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-extrabold uppercase tracking-tight leading-tight text-white">
            {page.title}
          </h1>
          {page.subtitle && (
            <p className="text-sm sm:text-base text-[#FFF5F5]/85 max-w-3xl leading-relaxed">
              {page.subtitle}
            </p>
          )}
          {page.ctaLabel && page.ctaUrl && (
            <div className="pt-2">
              <a
                href={page.ctaUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-smooth inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#6E1420] text-xs font-bold uppercase tracking-wider hover:bg-[#FFF5F5]"
              >
                <span>{page.ctaLabel}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>

        {/* Structured Page Body */}
        <div className="px-6 sm:px-10 py-8 space-y-5 text-[15px] leading-relaxed text-[#2B0B10]">
          {blocks.map((block, index) => {
            if (block.startsWith('## ')) {
              return (
                <h2
                  key={index}
                  className="font-display text-2xl font-extrabold uppercase text-[#6E1420] pt-2"
                >
                  {block.slice(3).trim()}
                </h2>
              );
            }
            if (block.startsWith('# ')) {
              return (
                <h2
                  key={index}
                  className="font-display text-2xl font-extrabold uppercase text-[#6E1420] pt-2"
                >
                  {block.slice(2).trim()}
                </h2>
              );
            }
            const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
            if (lines.length > 0 && lines.every((l) => l.startsWith('- ') || l.startsWith('* '))) {
              return (
                <ul key={index} className="space-y-2 pl-5 list-disc text-[#2B0B10]/90">
                  {lines.map((line, lineIdx) => (
                    <li key={lineIdx}>{line.slice(2).trim()}</li>
                  ))}
                </ul>
              );
            }
            return (
              <p key={index} className="whitespace-pre-line text-[#2B0B10]/90">
                {block}
              </p>
            );
          })}
        </div>

        {/* Attached Image Gallery */}
        {page.galleryImages.length > 0 && (
          <div className="px-6 sm:px-10 pb-8 pt-2 border-t border-[#7C1826]/12 space-y-4">
            <div className="flex items-center gap-2 pt-4 text-[#6E1420]">
              <ImageIcon className="w-4 h-4 text-[#7C1826]" />
              <h2 className="font-display text-lg font-bold uppercase">
                Gallery ({page.galleryImages.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {page.galleryImages.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => setLightboxImage(imgUrl)}
                  className="group rounded-2xl overflow-hidden border border-[#7C1826]/20 bg-[#FDF4F4] aspect-4/3 cursor-pointer"
                >
                  <img
                    src={imgUrl}
                    alt={`${page.title} image ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </article>

      {otherPages.length > 0 && (
        <div className="crimson-card rounded-[24px] p-6 space-y-4">
          <h2 className="font-display text-lg font-bold uppercase text-[#6E1420]">
            More Admin Pages
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {otherPages.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectCustomPage(item.slug)}
                className="text-left p-4 rounded-2xl bg-[#FDF4F4] border border-[#7C1826]/20 hover:border-[#7C1826] transition-colors cursor-pointer space-y-1"
              >
                <p className="text-[11px] font-bold uppercase text-[#7C1826]">{item.category}</p>
                <p className="font-display text-base font-bold uppercase text-[#2B0B10] truncate">
                  {item.title}
                </p>
                {item.subtitle && (
                  <p className="text-xs text-[#6E1420]/75 line-clamp-2">{item.subtitle}</p>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-50 bg-[#2B0B10]/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl w-full bg-[#18070A] rounded-3xl overflow-hidden border border-white/20 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Close image preview"
              className="absolute top-3 right-3 p-2 rounded-xl bg-black/60 text-white hover:bg-black cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxImage}
              alt="Custom page gallery preview"
              referrerPolicy="no-referrer"
              className="w-full max-h-[82vh] object-contain mx-auto"
            />
          </div>
        </div>
      )}
    </div>
  );
}
