'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Clock,
  Flame,
  History,
  Loader2,
  Play,
  Search,
  Sparkles,
  X,
  ArrowRight,
} from 'lucide-react';
import { Series } from '@/types/video';
import { getFallbackPoster, getSafeThumbnail } from '@/lib/thumbnailHelper';
import { extractPartInfo, formatCleanHeadline } from '@/lib/titleFormatter';
import { useUserLibrary } from '@/hooks/useUserLibrary';

const GLOBAL_SEARCH_EVENT = 'ddr:open-global-search';

export function openGlobalSearchModal() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(GLOBAL_SEARCH_EVENT));
  }
}

const TRENDING_KEYWORDS = [
  'Tiên Nghịch',
  'Thần Ẩn',
  'Hoa Thanh Ca',
  'Ác Ý Xinh Đẹp',
  'Mạt Thế',
  'Trùng Sinh',
  'Thập Niên 70',
  'Vịt Con Xấu Xí',
  'Thái Huyền Thai Châu',
  'Vô Linh Chứng Đạo',
];

export default function GlobalSearchModal() {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const isEn = pathname === '/en' || pathname.startsWith('/en/');
  const { history, mounted } = useUserLibrary();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Series[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Đóng hộp tìm kiếm khi chuyển sang trang mới
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Hỗ trợ phím tắt Ctrl+K / Cmd+K toàn trang & sự kiện mở từ Navbar / MobileBottomNav
  useEffect(() => {
    const handleOpen = () => {
      setOpen(true);
      setTimeout(() => inputRef.current?.focus(), 40);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => {
          const next = !prev;
          if (next) setTimeout(() => inputRef.current?.focus(), 40);
          return next;
        });
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener(GLOBAL_SEARCH_EVENT, handleOpen);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener(GLOBAL_SEARCH_EVENT, handleOpen);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Khóa cuộn nền khi mở modal
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      if (abortRef.current) abortRef.current.abort();
      setResults([]);
      setTotal(0);
      setLoading(false);
      setActiveIdx(0);
      return;
    }

    setLoading(true);
    const timer = setTimeout(() => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      fetch(
        `/api/search?q=${encodeURIComponent(trimmed)}&cat=${encodeURIComponent('Tất cả')}&offset=0&limit=10`,
        { signal: controller.signal }
      )
        .then((r) => r.json())
        .then((data) => {
          if (controller.signal.aborted) return;
          const items = Array.isArray(data.items) ? data.items : [];
          setResults(items);
          setTotal(typeof data.total === 'number' ? data.total : items.length);
          setActiveIdx(0);
          setLoading(false);
        })
        .catch((err) => {
          if (err?.name !== 'AbortError') setLoading(false);
        });
    }, 120);

    return () => clearTimeout(timer);
  }, [query, open]);

  if (!open) return null;

  const watchPrefix = isEn ? '/en/watch/' : '/watch/';

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) {
      if (e.key === 'Enter' && query.trim()) {
        setOpen(false);
        router.push(`/?q=${encodeURIComponent(query.trim())}`);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = results[activeIdx] || results[0];
      if (chosen) {
        setOpen(false);
        router.push(`${watchPrefix}${chosen.slug}`);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Quick Movie Search' : 'Tìm kiếm phim nhanh'}
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6 md:pt-16"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-full max-w-2xl rounded-2xl sm:rounded-3xl bg-[#0d071c] border border-cyan-500/35 shadow-[0_20px_70px_rgba(0,0,0,0.85),0_0_30px_rgba(6,182,212,0.18)] overflow-hidden flex flex-col max-h-[86vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Thanh nhập từ khóa tìm kiếm */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-purple-900/50 bg-[#090414]">
          {loading ? (
            <Loader2 className="w-5 h-5 text-cyan-400 animate-spin flex-shrink-0" />
          ) : (
            <Search className="w-5 h-5 text-cyan-400 flex-shrink-0" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder={
              isEn
                ? 'Search series title, character, cultivation, rebirth...'
                : 'Nhập tên phim, nhân vật, hệ liệt (vd: Tiên Nghịch, Thần Ẩn, Mạt Thế)...'
            }
            className="flex-1 bg-transparent text-base text-white placeholder-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              aria-label="Xóa chữ"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300 transition cursor-pointer"
          >
            Đóng
          </button>
        </div>

        {/* Thân kết quả hoặc gợi ý thông minh */}
        <div className="overflow-y-auto custom-scrollbar p-4 space-y-4">
          {!query.trim() ? (
            <>
              {/* Tiếp tục xem gần đây (nếu có) */}
              {mounted && history.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-cyan-300 uppercase tracking-wider">
                    <span className="flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{isEn ? 'Continue Watching' : 'Đang Xem Gần Đây'}</span>
                    </span>
                    <Link
                      href="/history"
                      onClick={() => setOpen(false)}
                      className="text-[11px] text-slate-400 hover:text-cyan-300"
                    >
                      {isEn ? 'View all' : 'Xem tất cả'} &rarr;
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {history.slice(0, 4).map((item) => {
                      const cleanT = formatCleanHeadline(item.title);
                      const href = `${watchPrefix}${item.slug}${
                        item.lastPart && item.lastPart > 1 ? `?part=${item.lastPart}` : ''
                      }`;
                      return (
                        <Link
                          key={`gs-hist-${item.seriesId}`}
                          href={href}
                          onClick={() => setOpen(false)}
                          className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 transition group"
                        >
                          <img
                            src={getSafeThumbnail(item.thumbnail, item.seriesId)}
                            alt={cleanT}
                            className="w-14 aspect-video rounded-lg object-cover bg-slate-950 flex-shrink-0"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = getFallbackPoster(item.seriesId);
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-100 group-hover:text-cyan-300 truncate">
                              {cleanT}
                            </p>
                            <span className="text-[10px] text-cyan-400 font-semibold">
                              ▶ {isEn ? `Episode ${item.lastPart || 1}` : `Tiếp tục Tập ${item.lastPart || 1}`}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Từ khóa xu hướng tìm nhiều */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-bold text-fuchsia-300 uppercase tracking-wider">
                  <Flame className="w-3.5 h-3.5 text-amber-400" />
                  <span>{isEn ? 'Trending Searches' : 'Từ Khóa Phim Đang Hot'}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {TRENDING_KEYWORDS.map((kw) => (
                    <button
                      key={kw}
                      type="button"
                      onClick={() => setQuery(kw)}
                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-purple-900/40 border border-purple-500/25 hover:border-cyan-400/60 text-xs font-semibold text-slate-200 hover:text-cyan-200 transition cursor-pointer"
                    >
                      {kw}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : results.length === 0 && !loading ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-300">
                {isEn
                  ? `No series matched "${query}".`
                  : `Không tìm thấy phim khớp với "${query}".`}
              </p>
              <p className="text-xs text-slate-400">
                {isEn
                  ? 'Try a shorter character name or genre keyword.'
                  : 'Bạn hãy thử gõ ngắn gọn tên nhân vật hoặc thể loại (vd: Tu Tiên, Mạt Thế, Trọng Sinh).'}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  <span>
                    {isEn
                      ? `Found ${total.toLocaleString()} matching series`
                      : `Tìm thấy ${total.toLocaleString()} bộ phim phù hợp`}
                  </span>
                </span>
                {total > results.length && (
                  <Link
                    href={`/?q=${encodeURIComponent(query.trim())}`}
                    onClick={() => setOpen(false)}
                    className="text-cyan-400 hover:underline font-bold inline-flex items-center gap-1"
                  >
                    <span>{isEn ? 'See all results' : 'Xem toàn bộ'}</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                )}
              </div>

              <div className="space-y-1.5">
                {results.map((item, idx) => {
                  const cleanT = formatCleanHeadline(item.title);
                  const partMeta = extractPartInfo(item.title);
                  const dur = item.episodes?.[0]?.duration;
                  const isSelected = idx === activeIdx;

                  return (
                    <Link
                      key={`gs-res-${item.id}`}
                      href={`${watchPrefix}${item.slug}`}
                      onClick={() => setOpen(false)}
                      onMouseEnter={() => setActiveIdx(idx)}
                      className={`flex items-center gap-3 p-2.5 rounded-2xl border transition ${
                        isSelected
                          ? 'bg-cyan-950/45 border-cyan-400/60 shadow-[0_0_16px_rgba(6,182,212,0.15)]'
                          : 'bg-slate-900/65 hover:bg-slate-900 border-slate-800/80'
                      }`}
                    >
                      <div className="relative w-24 sm:w-28 aspect-video rounded-xl overflow-hidden bg-slate-950 flex-shrink-0 border border-slate-800">
                        <img
                          src={getSafeThumbnail(item.thumbnail, item.id || item.slug)}
                          alt={cleanT}
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = getFallbackPoster(item.id || item.slug);
                          }}
                          className="w-full h-full object-cover"
                        />
                        {dur && (
                          <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/85 text-[10px] font-mono font-bold text-amber-300 flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" />
                            {dur}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {partMeta.badge && (
                            <span className="px-2 py-0.5 rounded-md bg-fuchsia-600/25 border border-fuchsia-500/40 text-[10px] font-bold text-fuchsia-200">
                              {partMeta.badge}
                            </span>
                          )}
                          {item.categories?.[0] && (
                            <span className="px-2 py-0.5 rounded-md bg-cyan-950/80 border border-cyan-500/30 text-[10px] font-semibold text-cyan-200">
                              {item.categories[0]}
                            </span>
                          )}
                          {(item.totalEpisodes || item.episodes?.length || 1) > 1 && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-[10px] font-bold text-amber-200">
                              {item.totalEpisodes || item.episodes?.length} Tập
                            </span>
                          )}
                        </div>
                        <h4 className="text-xs sm:text-sm font-bold text-white line-clamp-2 leading-snug">
                          {cleanT}
                        </h4>
                      </div>

                      <div className="w-8 h-8 rounded-full bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center flex-shrink-0 text-cyan-300">
                        <Play className="w-3.5 h-3.5 fill-cyan-300 ml-0.5" />
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
