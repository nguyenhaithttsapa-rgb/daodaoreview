'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Layers,
  ListVideo,
  Play,
  Sparkles,
} from 'lucide-react';
import { Episode } from '@/types/video';
import { getFallbackPoster, getSafeThumbnail } from '@/lib/thumbnailHelper';
import { formatCleanHeadline } from '@/lib/titleFormatter';

export interface QuickRelatedCard {
  id: string;
  slug: string;
  title: string;
  thumbnail: string;
  channelName?: string;
  isSameMovie?: boolean;
}

export interface QuickFranchiseHub {
  hubSlug: string;
  title: string;
  partCount: number;
}

interface WatchQuickNavigatorProps {
  seriesSlug: string;
  seriesTitle: string;
  episodes: Episode[];
  currentPartNumber: number;
  relatedSeries: QuickRelatedCard[];
  franchiseHub?: QuickFranchiseHub | null;
}

export default function WatchQuickNavigator({
  seriesSlug,
  seriesTitle,
  episodes,
  currentPartNumber,
  relatedSeries,
  franchiseHub,
}: WatchQuickNavigatorProps) {
  const [showEpisodeDetails, setShowEpisodeDetails] = useState(false);
  const activeChipRef = useRef<HTMLAnchorElement | null>(null);
  const relatedScrollRef = useRef<HTMLDivElement | null>(null);

  // Tự động đưa nút Tập đang phát vào giữa tầm mắt trong thanh cuộn ngang (không làm trôi trang dọc)
  useEffect(() => {
    if (!activeChipRef.current) return;
    const chip = activeChipRef.current;
    const parent = chip.parentElement;
    if (!parent) return;
    const targetLeft = chip.offsetLeft - parent.clientWidth / 2 + chip.clientWidth / 2;
    parent.scrollTo({ left: Math.max(0, targetLeft), behavior: 'smooth' });
  }, [currentPartNumber]);

  const currentIdx = episodes.findIndex((ep) => ep.partNumber === currentPartNumber);
  const prevEp = currentIdx > 0 ? episodes[currentIdx - 1] : null;
  const nextEp =
    currentIdx >= 0 && currentIdx < episodes.length - 1 ? episodes[currentIdx + 1] : null;

  // Đưa các phần CÙNG BỘ PHIM lên đầu tiên, tiếp theo là các bộ liên quan cùng thể loại
  const sortedRelated = [...relatedSeries].sort(
    (a, b) => Number(Boolean(b.isSameMovie)) - Number(Boolean(a.isSameMovie))
  );
  const sameMovieCount = sortedRelated.filter((r) => r.isSameMovie).length;

  const scrollRelated = (dir: 'left' | 'right') => {
    if (!relatedScrollRef.current) return;
    relatedScrollRef.current.scrollBy({
      left: dir === 'left' ? -420 : 420,
      behavior: 'smooth',
    });
  };

  const hasMultipleEpisodes = episodes.length > 1;
  const hasRelatedOrHub = sortedRelated.length > 0 || Boolean(franchiseHub);

  if (!hasMultipleEpisodes && !hasRelatedOrHub) return null;

  return (
    <div className="space-y-3.5">
      {/* 1. KHUNG CHỌN NHANH TẬP / SERVER CÙNG BỘ NGAY DƯỚI KHUNG VIDEO (HIỂN THỊ NỔI BẬT TRÊN MOBILE & TABLET + GỌN TRÊN DESKTOP) */}
      {hasMultipleEpisodes && (
        <section
          aria-label="Chọn tập và server cùng bộ phim"
          className="rounded-2xl bg-gradient-to-br from-[#110722]/95 via-[#0a0514]/95 to-slate-950 border border-cyan-500/35 shadow-[0_0_20px_rgba(6,182,212,0.12)] p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center flex-shrink-0">
                <ListVideo className="w-4 h-4 text-cyan-400" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                  <span>Chọn Tập / Server Cùng Bộ</span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/35">
                    Tập {currentPartNumber}/{episodes.length}
                  </span>
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {prevEp && (
                <Link
                  href={`/watch/${seriesSlug}?part=${prevEp.partNumber}`}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-cyan-400 text-xs font-bold text-slate-200 transition"
                >
                  <ChevronLeft className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Tập {prevEp.partNumber}</span>
                </Link>
              )}
              {nextEp && (
                <Link
                  href={`/watch/${seriesSlug}?part=${nextEp.partNumber}`}
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-xs font-extrabold text-white shadow transition"
                >
                  <span>Tập tiếp ({nextEp.partNumber})</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              )}
              <button
                type="button"
                onClick={() => setShowEpisodeDetails((v) => !v)}
                className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-purple-950/60 hover:bg-purple-900/70 border border-purple-500/35 text-xs font-semibold text-fuchsia-200 transition cursor-pointer"
              >
                <span>{showEpisodeDetails ? 'Thu gọn' : 'Tên tập'}</span>
                {showEpisodeDetails ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Dải nút chọn Tập / Server 1 chạm chuẩn công thái học Mobile (Tap target >= 40px) */}
          {!showEpisodeDetails ? (
            <div
              className={
                episodes.length <= 10
                  ? 'flex flex-wrap gap-2'
                  : 'flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none snap-x'
              }
            >
              {episodes.map((ep) => {
                const isActive = ep.partNumber === currentPartNumber;
                const isYt =
                  ep.platform === 'youtube' || (ep.embedUrl || '').includes('youtube.com');
                return (
                  <Link
                    key={ep.id}
                    ref={isActive ? activeChipRef : null}
                    href={`/watch/${seriesSlug}?part=${ep.partNumber}`}
                    className={`snap-start flex-shrink-0 min-h-[40px] min-w-[68px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 border transition ${
                      isActive
                        ? 'bg-gradient-to-r from-cyan-600 to-purple-600 border-cyan-300 text-white shadow-[0_0_15px_rgba(6,182,212,0.45)]'
                        : 'bg-slate-900/90 hover:bg-slate-800 border-slate-700/90 hover:border-cyan-500/50 text-slate-200'
                    }`}
                  >
                    {isActive && <Play className="w-3 h-3 fill-white flex-shrink-0" />}
                    <span>Tập {ep.partNumber}</span>
                    {isYt && (
                      <span
                        className={`text-[9px] px-1 py-0.2 rounded font-bold ${
                          isActive
                            ? 'bg-black/35 text-cyan-100'
                            : 'bg-cyan-950 text-cyan-300 border border-cyan-500/30'
                        }`}
                      >
                        YT
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
              {episodes.map((ep) => {
                const isActive = ep.partNumber === currentPartNumber;
                return (
                  <Link
                    key={ep.id}
                    href={`/watch/${seriesSlug}?part=${ep.partNumber}`}
                    className={`min-h-[48px] flex items-center gap-2.5 p-2.5 rounded-xl border transition ${
                      isActive
                        ? 'bg-purple-600/25 border-cyan-400/70 text-white shadow-[inset_0_0_12px_rgba(6,182,212,0.2)]'
                        : 'bg-slate-900/80 hover:bg-slate-800/90 border-slate-800 text-slate-200'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center text-xs font-extrabold ${
                        isActive
                          ? 'bg-gradient-to-r from-cyan-500 to-purple-600 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {ep.partNumber}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate">
                        {formatCleanHeadline(ep.title || `${seriesTitle} - Tập ${ep.partNumber}`)}
                      </p>
                      <p className="text-[10px] text-slate-400 uppercase mt-0.5">
                        {ep.platform} {ep.duration ? `• ${ep.duration}` : ''}
                      </p>
                    </div>
                    {isActive && (
                      <span className="px-2 py-0.5 rounded bg-cyan-500/25 border border-cyan-400/40 text-[10px] font-bold text-cyan-200 flex-shrink-0">
                        Đang phát
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2. DẢI CHỌN NHANH CÁC PHẦN CÙNG HỆ LIỆT & BỘ PHIM LIÊN QUAN NGAY TRÊN MOBILE & DESKTOP (KHÔNG CẦN CUỘN QUA BÀI DÀI 800 TỪ) */}
      {hasRelatedOrHub && (
        <section
          aria-label="Các phần cùng bộ và phim liên quan"
          className="rounded-2xl bg-[#0a0514]/85 border border-purple-500/30 p-3.5 sm:p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="w-4 h-4 text-fuchsia-400 flex-shrink-0" />
              <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                {sameMovieCount > 0
                  ? `Các Phần Cùng Bộ (${sameMovieCount}) & Phim Liên Quan`
                  : 'Các Bộ Phim Liên Quan Cùng Thể Loại'}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              {franchiseHub && (
                <Link
                  href={`/bo-phim/${franchiseHub.hubSlug}`}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/45 text-amber-200 text-xs font-extrabold transition"
                >
                  <BookOpen className="w-3.5 h-3.5 text-amber-300" />
                  <span>Trọn Bộ {franchiseHub.partCount} Phần</span>
                </Link>
              )}

              {sortedRelated.length > 3 && (
                <div className="hidden sm:flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => scrollRelated('left')}
                    aria-label="Cuộn phim liên quan sang trái"
                    className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollRelated('right')}
                    aria-label="Cuộn phim liên quan sang phải"
                    className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 cursor-pointer"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {sortedRelated.length > 0 && (
            <div
              ref={relatedScrollRef}
              className="flex gap-3 overflow-x-auto pb-1.5 scrollbar-none snap-x snap-mandatory"
            >
              {sortedRelated.slice(0, 12).map((rel) => {
                const cleanRelTitle = formatCleanHeadline(rel.title);
                const thumbSrc = getSafeThumbnail(rel.thumbnail, rel.id || rel.slug);
                return (
                  <Link
                    key={`quick-rel-${rel.id}-${rel.slug}`}
                    href={`/watch/${rel.slug}`}
                    className={`group snap-start flex-shrink-0 w-[166px] sm:w-[192px] rounded-xl overflow-hidden bg-slate-900/90 border transition flex flex-col ${
                      rel.isSameMovie
                        ? 'border-amber-400/60 hover:border-amber-300 shadow-[0_0_14px_rgba(245,158,11,0.18)]'
                        : 'border-slate-800 hover:border-cyan-400/60'
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                      <img
                        src={thumbSrc}
                        alt={cleanRelTitle}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          const target = e.currentTarget;
                          target.onerror = null;
                          target.src = getFallbackPoster(rel.id || rel.slug);
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      {rel.isSameMovie ? (
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-gradient-to-r from-amber-500 to-orange-600 text-[10px] font-black text-slate-950 shadow">
                          🔥 Cùng Bộ Phim
                        </span>
                      ) : (
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-semibold text-cyan-200 border border-cyan-500/30 flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5 text-cyan-400" />
                          <span>Liên quan</span>
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 flex-1 flex flex-col justify-between">
                      <h3 className="text-xs font-bold text-slate-100 group-hover:text-cyan-300 line-clamp-2 leading-snug">
                        {cleanRelTitle}
                      </h3>
                      {rel.channelName && (
                        <span className="text-[10px] text-slate-400 truncate mt-1">
                          {rel.channelName}
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
