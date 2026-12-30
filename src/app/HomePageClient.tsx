'use client';

import Link from 'next/link';
import VideoPlayer from '@/components/VideoPlayer';
import {
  Play,
  Sparkles,
  Flame,
  Eye,
  Layers,
  Clock,
  Search,
  Filter,
  X,
  ChevronRight,
  ChevronLeft,
  Tv,
  BookOpen,
  Loader2,
  History,
  LayoutGrid,
} from 'lucide-react';
import {
  useState,
  useEffect,
  useMemo,
  useRef,
  startTransition,
} from 'react';
import { useUserLibrary } from '@/hooks/useUserLibrary';
import { Series } from '@/types/video';
import { FeaturedHubCard, ShortEpisodeCard } from '@/lib/r2Store';
import { CATEGORY_HUBS, getCategoryHubByLabel } from '@/lib/hubConfig';
import { TOP_AI_2026_MOVIES } from '@/lib/topAi2026Config';
import { getSafeThumbnail, getFallbackPoster } from '@/lib/thumbnailHelper';
import {
  extractFranchiseGroupKey,
  extractPartInfo,
  formatCleanHeadline,
  isMalformedPlaceholderTitle,
} from '@/lib/titleFormatter';

function cleanChannelBadge(ch?: string): string {
  if (!ch) return 'Đao Đao Review';
  return ch.replace(/\s*#\d+(?:\.\d+)?$/, '').trim() || 'Đao Đao Review';
}

function parseDurationHours(dur?: string): number {
  if (!dur) return 0;
  const parts = dur.trim().split(':').map(Number);
  if (parts.some(isNaN)) return 0;
  if (parts.length === 3) return parts[0] + parts[1] / 60;
  if (parts.length === 2) return parts[0] / 60;
  return 0;
}

const CATEGORIES_LIST = [
  'Tất cả',
  'Ngôn Tình - Tổng Tài',
  'Báo Thù - Trùng Sinh',
  'Xuyên Không - Cổ Đại',
  'Tiên Hiệp - Tiên Sư Xuống Núi',
  'Mạt Thế - Pháo Đài Di Động',
  'Cung Đấu - Gia Đấu',
  'Tu Tiên 3D',
];

const QUICK_SEARCH_CHIPS = [
  'Tiên Nghịch',
  'Thần Ẩn',
  'Hoa Thanh Ca',
  'Mạt Thế',
  'Thập Niên 70',
  'Trùng Sinh',
];

type DurationFilterMode = 'all' | 'marathon' | 'multi_ep';

const PAGE_LIMIT = 36;

interface HomePageClientProps {
  initialSeries?: Series[];
  totalCatalogCount?: number;
  initialShortEpisodes?: ShortEpisodeCard[];
  featuredHubs?: FeaturedHubCard[];
}

export default function HomePageClient({
  initialSeries = [],
  totalCatalogCount = 0,
  initialShortEpisodes = [],
  featuredHubs = [],
}: HomePageClientProps) {
  const { favorites, history, removeFromHistory, mounted } = useUserLibrary();
  const [displayedSeries, setDisplayedSeries] = useState<Series[]>(initialSeries);
  const [totalMatches, setTotalMatches] = useState<number>(
    totalCatalogCount || initialSeries.length
  );
  const [shortEpisodes, setShortEpisodes] = useState<ShortEpisodeCard[]>(initialShortEpisodes);
  const [activeCategory, setActiveCategory] = useState('Tất cả');
  const [filterMode, setFilterMode] = useState<DurationFilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [quickPlayOpen, setQuickPlayOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const didMountUrlSync = useRef(false);
  const topAiScrollRef = useRef<HTMLDivElement | null>(null);
  const reelsSectionRef = useRef<HTMLElement | null>(null);

  const scrollTopAiShelf = (dir: 'left' | 'right') => {
    if (!topAiScrollRef.current) return;
    const delta = dir === 'left' ? -560 : 560;
    topAiScrollRef.current.scrollBy({ left: delta, behavior: 'smooth' });
  };

  // Đồng bộ tham số /?q=... và /?cat=... khi mở từ thanh tìm kiếm hoặc Google Sitelinks SearchAction
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qParam = (params.get('q') || '').trim();
    const catParam = (params.get('cat') || '').trim();
    if (qParam) setSearchQuery(qParam);
    if (catParam && CATEGORIES_LIST.includes(catParam)) setActiveCategory(catParam);
    didMountUrlSync.current = true;
  }, []);

  // Truy vấn Edge Search API (/api/search -> ~14 KB, < 25ms)
  useEffect(() => {
    const trimmedQ = searchQuery.trim();
    const isDefaultHome = !trimmedQ && activeCategory === 'Tất cả';

    if (isDefaultHome) {
      if (abortRef.current) abortRef.current.abort();
      setIsSearching(false);
      startTransition(() => {
        setDisplayedSeries(initialSeries);
        setTotalMatches(totalCatalogCount || initialSeries.length);
        if (initialShortEpisodes.length > 0) {
          setShortEpisodes(initialShortEpisodes);
        }
      });
      return;
    }

    setIsSearching(true);
    const timer = setTimeout(
      () => {
        if (abortRef.current) abortRef.current.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        const url = `/api/search?q=${encodeURIComponent(trimmedQ)}&cat=${encodeURIComponent(activeCategory)}&offset=0&limit=${PAGE_LIMIT}`;
        fetch(url, { signal: controller.signal })
          .then((res) => res.json())
          .then((data) => {
            if (controller.signal.aborted) return;
            setIsSearching(false);
            startTransition(() => {
              setDisplayedSeries(Array.isArray(data.items) ? data.items : []);
              setTotalMatches(typeof data.total === 'number' ? data.total : 0);
              if (!trimmedQ && Array.isArray(data.topShorts)) {
                setShortEpisodes(data.topShorts);
              }
            });
          })
          .catch((err) => {
            if (err?.name !== 'AbortError') {
              console.error(err);
              setIsSearching(false);
            }
          });
      },
      trimmedQ ? 140 : 0
    );

    return () => clearTimeout(timer);
  }, [searchQuery, activeCategory, initialSeries, totalCatalogCount, initialShortEpisodes]);

  const handleLoadMore = () => {
    if (isLoadingMore || displayedSeries.length >= totalMatches) return;
    setIsLoadingMore(true);
    const url = `/api/search?q=${encodeURIComponent(searchQuery.trim())}&cat=${encodeURIComponent(activeCategory)}&offset=${displayedSeries.length}&limit=${PAGE_LIMIT}`;
    fetch(url)
      .then((res) => res.json())
      .then((data) => {
        setIsLoadingMore(false);
        if (Array.isArray(data.items) && data.items.length > 0) {
          startTransition(() => {
            setDisplayedSeries((prev) => {
              const seen = new Set(prev.map((x) => x.slug));
              const next = data.items.filter((x: Series) => !seen.has(x.slug));
              return [...prev, ...next];
            });
            if (typeof data.total === 'number') setTotalMatches(data.total);
          });
        }
      })
      .catch(() => {
        setIsLoadingMore(false);
      });
  };

  const handleSelectCategory = (cat: string) => {
    setActiveCategory(cat);
    setQuickPlayOpen(false);
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (quickPlayOpen) setQuickPlayOpen(false);
  };

  // Bảng xếp hạng Top 5 từ danh sách SSR ban đầu (0ms)
  const rankingSeries = useMemo(() => {
    const out: Series[] = [];
    const seenFranchises = new Set<string>();
    for (const s of initialSeries) {
      if (isMalformedPlaceholderTitle(s.title)) continue;
      const fKey = extractFranchiseGroupKey(s.title);
      if (seenFranchises.has(fKey)) continue;
      seenFranchises.add(fKey);
      out.push(s);
      if (out.length >= 5) break;
    }
    return out;
  }, [initialSeries]);

  const effectiveShorts = useMemo(() => {
    if (shortEpisodes.length > 0) return shortEpisodes;
    const out: ShortEpisodeCard[] = [];
    for (const s of initialSeries) {
      for (const ep of s.episodes || []) {
        if (ep.aspectRatio === '9:16' && ep.embedUrl) {
          out.push({
            id: ep.id,
            partNumber: ep.partNumber || 1,
            cleanTitle: formatCleanHeadline(ep.title || s.title),
            viewsCount: ep.viewsCount || 15000,
            seriesSlug: s.slug,
            seriesThumbnail: getSafeThumbnail(ep.thumbnail || s.thumbnail, ep.id || s.id),
          });
          if (out.length >= 12) return out;
        }
      }
    }
    return out;
  }, [shortEpisodes, initialSeries]);

  const filteredGridSeries = useMemo(() => {
    if (filterMode === 'all') return displayedSeries;
    if (filterMode === 'marathon') {
      return displayedSeries.filter(
        (s) => parseDurationHours(s.episodes?.[0]?.duration) >= 2
      );
    }
    return displayedSeries.filter(
      (s) => (s.totalEpisodes || s.episodes?.length || 1) > 1
    );
  }, [displayedSeries, filterMode]);

  const hasActiveSearch = Boolean(searchQuery.trim());
  const topMatch = hasActiveSearch && displayedSeries.length > 0 ? displayedSeries[0] : null;
  const topMatchPart = topMatch ? extractPartInfo(topMatch.title) : null;
  const activeCatHub = getCategoryHubByLabel(activeCategory);

  return (
    <div className="w-full max-w-[1680px] mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 flex gap-6 items-start justify-center">
      {/* Left Sidebar (Desktop XL+) */}
      <aside className="hidden xl:flex w-60 flex-col gap-5 flex-shrink-0 sticky top-20 h-[calc(100vh-6rem)] overflow-y-auto scrollbar-none pb-8">
        <div className="glass-panel border border-purple-900/45 rounded-3xl p-4 shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
          <h3 className="text-cyan-400 text-xs font-extrabold uppercase tracking-wider mb-3 flex items-center gap-2 px-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
            <span>Khám Phá Nhanh</span>
          </h3>
          <ul className="space-y-1.5 text-sm">
            <li>
              <button
                onClick={() => {
                  setActiveCategory('Tất cả');
                  setFilterMode('all');
                  setSearchQuery('');
                  setQuickPlayOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600/20 to-purple-600/20 text-white font-bold border border-cyan-500/30 cursor-pointer"
              >
                <span>🏠</span>
                <span>Trang Chủ</span>
              </button>
            </li>
            <li>
              <Link
                href="/bo-phim"
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl hover:bg-purple-900/30 text-cyan-300 hover:text-cyan-200 font-semibold transition"
              >
                <span>📚</span>
                <span>Hệ Liệt Trọn Bộ</span>
              </Link>
            </li>
            <li>
              <Link
                href="/muc-luc"
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl hover:bg-purple-900/30 text-slate-300 hover:text-white font-medium transition"
              >
                <LayoutGrid className="w-4 h-4 text-fuchsia-400" />
                <span>Mục Lục Toàn Kho</span>
              </Link>
            </li>
            <li>
              <Link
                href="/history"
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl hover:bg-purple-900/30 text-slate-300 hover:text-cyan-300 transition"
              >
                <span className="flex items-center gap-2.5">
                  <span>🕒</span>
                  <span>Lịch Sử Xem</span>
                </span>
                {mounted && history.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-bold">
                    {history.length}
                  </span>
                )}
              </Link>
            </li>
            <li>
              <Link
                href="/favorites"
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl hover:bg-purple-900/30 text-slate-300 hover:text-pink-300 transition"
              >
                <span className="flex items-center gap-2.5">
                  <span>❤️</span>
                  <span>Tủ Phim Đã Lưu</span>
                </span>
                {mounted && favorites.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-pink-500/20 text-pink-300 text-[10px] font-bold">
                    {favorites.length}
                  </span>
                )}
              </Link>
            </li>
          </ul>
        </div>

        <div className="glass-panel border border-purple-900/45 rounded-3xl p-4 shadow-[0_10px_30px_rgba(0,0,0,0.45)] flex-1">
          <h3 className="text-fuchsia-400 text-xs font-extrabold uppercase tracking-wider mb-3 flex items-center gap-2 px-2">
            <span className="w-2 h-2 rounded-full bg-fuchsia-500 shadow-[0_0_8px_#d946ef]" />
            <span>Chuyên Mục Thể Loại</span>
          </h3>
          <ul className="space-y-1">
            <li>
              <button
                onClick={() => handleSelectCategory('Tất cả')}
                className={`w-full text-left px-3.5 py-2 rounded-xl transition cursor-pointer text-sm ${
                  activeCategory === 'Tất cả'
                    ? 'text-cyan-300 bg-cyan-950/60 font-bold border border-cyan-500/35'
                    : 'text-slate-300 hover:text-white hover:bg-purple-900/20'
                }`}
              >
                Tất cả ({(totalCatalogCount || initialSeries.length).toLocaleString()})
              </button>
            </li>
            {CATEGORY_HUBS.map((cat) => (
              <li key={cat.slug} className="flex items-center gap-1">
                <button
                  onClick={() => handleSelectCategory(cat.label)}
                  className={`flex-1 text-left px-3.5 py-2 rounded-xl transition cursor-pointer text-sm ${
                    activeCategory === cat.label
                      ? 'text-cyan-300 bg-cyan-950/60 font-bold border border-cyan-500/35'
                      : 'text-slate-300 hover:text-white hover:bg-purple-900/20'
                  }`}
                >
                  {cat.label}
                </button>
                <Link
                  href={`/the-loai/${cat.slug}`}
                  title={`Mở trang chuyên mục ${cat.label}`}
                  className="p-1.5 text-slate-500 hover:text-cyan-400 transition"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Main Content Area — Mở rộng thoáng đãng max-w-5xl / 1080px */}
      <div className="flex-1 min-w-0 max-w-5xl 2xl:max-w-[1080px] mx-auto space-y-6 sm:space-y-7">
        {/* 1. TRUNG TÂM TÌM KIẾM EDGE SIÊU TỐC & BỘ LỌC 1 CHẠM */}
        <div className="glass-panel border border-cyan-500/25 rounded-3xl shadow-[0_12px_36px_rgba(0,0,0,0.5)] p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
            <div className="relative flex-1">
              {isSearching ? (
                <Loader2 className="w-5 h-5 text-cyan-400 absolute left-4 top-3.5 animate-spin" />
              ) : (
                <Search className="w-5 h-5 text-cyan-400 absolute left-4 top-3.5" />
              )}
              <input
                type="text"
                placeholder="Tìm tên phim, nhân vật, hệ liệt (vd: Tiên Nghịch, Thần Ẩn, Mạt Thế)..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full bg-slate-950/95 border border-slate-700/80 hover:border-cyan-500/50 focus:border-cyan-400 rounded-2xl pl-12 pr-11 py-3 text-sm sm:text-base text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/25 transition font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchChange('')}
                  className="absolute right-3 top-2.5 p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between md:justify-end gap-2.5 text-xs sm:text-sm text-slate-300">
              <div className="flex items-center gap-1.5 bg-slate-950/90 border border-slate-800 px-3 py-2 rounded-xl">
                <Filter className="w-3.5 h-3.5 text-cyan-400" />
                <span className="text-slate-400">Thể loại:</span>
                <strong className="text-white truncate max-w-[140px]">{activeCategory}</strong>
              </div>
              <span className="text-cyan-200 bg-cyan-950/70 border border-cyan-500/35 px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap">
                {totalMatches.toLocaleString()} phim
              </span>
            </div>
          </div>

          {/* Gợi ý tìm nhanh 1 chạm */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none text-xs">
            <span className="text-slate-400 font-semibold flex-shrink-0 mr-0.5">🔥 Xu hướng:</span>
            {QUICK_SEARCH_CHIPS.map((kw) => {
              const isKwActive = searchQuery.trim().toLowerCase() === kw.toLowerCase();
              return (
                <button
                  key={kw}
                  type="button"
                  onClick={() => handleSearchChange(isKwActive ? '' : kw)}
                  className={`px-2.5 py-1 rounded-lg border whitespace-nowrap transition cursor-pointer ${
                    isKwActive
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                      : 'bg-slate-900/80 hover:bg-slate-800 border-slate-800 text-slate-300 hover:text-cyan-300'
                  }`}
                >
                  {kw}
                </button>
              );
            })}
          </div>

          {/* Dải chọn chuyên mục thể loại (Tap target >= 38px) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 scrollbar-none text-xs sm:text-sm font-semibold">
            {CATEGORIES_LIST.map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => handleSelectCategory(cat)}
                  className={`min-h-[38px] px-3.5 sm:px-4 py-1.5 rounded-xl transition whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-cyan-600 to-purple-600 text-white font-bold shadow-[0_0_16px_rgba(6,182,212,0.35)]'
                      : 'bg-slate-950/90 hover:bg-slate-800 border border-slate-800 text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. KỆ "TIẾP TỤC XEM GẦN ĐÂY" (CÁ NHÂN HÓA CHO ĐỘC GIẢ QUAY LẠI — TĂNG MẠNH RETENTION & ADSENSE PAGES/SESSION) */}
        {mounted && history.length > 0 && !hasActiveSearch && activeCategory === 'Tất cả' && (
          <section
            aria-label="Tiếp tục xem gần đây"
            className="glass-panel border border-cyan-500/30 rounded-3xl p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center">
                  <History className="w-4 h-4 text-cyan-400" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold text-white">
                    Tiếp Tục Xem Gần Đây
                  </h2>
                  <p className="text-[11px] text-slate-400 hidden sm:block">
                    Mở lại ngay tập phim bạn đang theo dõi dở chỉ với 1 chạm
                  </p>
                </div>
              </div>
              <Link
                href="/history"
                className="text-xs font-bold text-cyan-400 hover:text-cyan-300 flex items-center gap-1 transition"
              >
                <span>Lịch sử ({history.length})</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="flex gap-3 overflow-x-auto pb-1 scrollbar-none snap-x">
              {history.slice(0, 8).map((item) => {
                const cleanT = formatCleanHeadline(item.title);
                const watchHref = `/watch/${item.slug}${
                  item.lastPart && item.lastPart > 1 ? `?part=${item.lastPart}` : ''
                }`;
                return (
                  <div
                    key={`home-hist-${item.seriesId}`}
                    className="group relative snap-start flex-shrink-0 w-[200px] sm:w-[220px] rounded-2xl overflow-hidden bg-slate-900/90 border border-slate-800 hover:border-cyan-400/60 transition flex flex-col"
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        removeFromHistory(item.seriesId);
                      }}
                      title="Ẩn khỏi danh sách đang xem"
                      aria-label="Ẩn khỏi danh sách đang xem"
                      className="absolute top-1.5 right-1.5 z-20 w-6 h-6 rounded-full bg-black/75 hover:bg-rose-600 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>

                    <Link href={watchHref} className="flex-1 flex flex-col">
                      <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                        <img
                          src={getSafeThumbnail(item.thumbnail, item.seriesId)}
                          alt={cleanT}
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = getFallbackPoster(item.seriesId);
                          }}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent flex items-center justify-center">
                          <div className="w-9 h-9 rounded-full bg-cyan-500/90 text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition">
                            <Play className="w-4 h-4 fill-white ml-0.5" />
                          </div>
                        </div>
                        <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-cyan-600/95 text-[10px] font-extrabold text-white shadow">
                          ▶ Tiếp Tập {item.lastPart || 1}
                        </span>
                        <div className="absolute bottom-0 inset-x-0 h-1 bg-slate-800">
                          <div className="h-full w-2/3 bg-gradient-to-r from-cyan-400 to-fuchsia-500" />
                        </div>
                      </div>
                      <div className="p-2.5">
                        <h3 className="text-xs font-bold text-slate-100 group-hover:text-cyan-300 line-clamp-2 leading-snug">
                          {cleanT}
                        </h3>
                      </div>
                    </Link>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* 3. KỆ ĐẶC BIỆT: TOP 10 SIÊU PHẨM PHIM AI SIÊU THỰC HOT NHẤT 2026 (GIỮ NGUYÊN 100% URL GỐC) */}
        {!hasActiveSearch && activeCategory === 'Tất cả' && (
          <section
            aria-label="Top 10 Siêu Phẩm Phim AI Hot Nhất 2026"
            className="bg-gradient-to-br from-[#130829]/95 via-[#0b0518]/95 to-slate-950 border border-fuchsia-500/35 rounded-3xl p-4 sm:p-5 shadow-[0_12px_36px_rgba(0,0,0,0.5)] space-y-3.5"
          >
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 via-rose-500 to-fuchsia-600 flex items-center justify-center shadow-[0_0_15px_rgba(244,63,94,0.45)] flex-shrink-0">
                  <Flame className="w-5 h-5 text-white fill-white" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base sm:text-xl font-extrabold text-white tracking-tight">
                      Top 10 Siêu Phẩm Phim AI Siêu Thực Hot Nhất 2026
                    </h2>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/40">
                      Đủ 10/10 Bộ • Đa Server
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Bảng xếp hạng phim ngắn AI gây sốt Douyin &amp; Bilibili — thuyết minh/Vietsub trọn bộ kèm bài phân tích chuyên sâu.
                  </p>
                </div>
              </div>

              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => scrollTopAiShelf('left')}
                  aria-label="Cuộn sang trái"
                  className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-purple-500/30 hover:border-cyan-400 text-slate-200 transition cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4 text-cyan-400" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollTopAiShelf('right')}
                  aria-label="Cuộn sang phải"
                  className="p-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-purple-500/30 hover:border-cyan-400 text-slate-200 transition cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4 text-cyan-400" />
                </button>
              </div>
            </div>

            <div
              ref={topAiScrollRef}
              className="flex gap-3.5 overflow-x-auto pb-1.5 pt-1 scrollbar-none snap-x snap-mandatory"
            >
              {TOP_AI_2026_MOVIES.map((item) => {
                const isTop3 = item.rank <= 3;
                const rankGradient =
                  item.rank === 1
                    ? 'from-amber-400 via-yellow-500 to-orange-600 text-slate-950 shadow-[0_0_14px_rgba(245,158,11,0.6)]'
                    : item.rank === 2
                      ? 'from-cyan-300 via-cyan-400 to-blue-600 text-slate-950 shadow-[0_0_12px_rgba(34,211,238,0.5)]'
                      : item.rank === 3
                        ? 'from-fuchsia-400 via-pink-500 to-purple-600 text-white shadow-[0_0_12px_rgba(217,70,239,0.5)]'
                        : 'from-slate-800 to-purple-950 text-cyan-200 border border-cyan-500/35';

                return (
                  <Link
                    key={item.slug}
                    href={`/watch/${item.slug}`}
                    className={`group snap-start flex-shrink-0 w-[230px] sm:w-[250px] rounded-2xl overflow-hidden bg-slate-900/85 border transition duration-300 hover:-translate-y-1 flex flex-col justify-between ${
                      isTop3
                        ? 'border-amber-400/45 hover:border-amber-300 hover:shadow-[0_8px_24px_rgba(245,158,11,0.22)]'
                        : 'border-purple-500/30 hover:border-cyan-400/70 hover:shadow-[0_8px_22px_rgba(6,182,212,0.18)]'
                    }`}
                  >
                    <div>
                      <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                        <img
                          src={getSafeThumbnail(item.thumbnail, item.slug)}
                          alt={`${item.title} - Top ${item.rank} Phim AI 2026`}
                          loading={item.rank <= 4 ? 'eager' : 'lazy'}
                          decoding="async"
                          onError={(e) => {
                            const target = e.currentTarget;
                            target.onerror = null;
                            target.src = getFallbackPoster(item.slug);
                          }}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />

                        <span
                          className={`absolute top-2 left-2 px-2.5 py-0.5 rounded-lg bg-gradient-to-r ${rankGradient} text-xs font-black tracking-tight`}
                        >
                          TOP #{item.rank}
                        </span>

                        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-black/80 backdrop-blur-md border border-rose-500/45 text-[11px] font-bold text-amber-300 flex items-center gap-1">
                          <span>🔥</span>
                          <span>{item.heatScore}đ</span>
                        </span>

                        <span className="absolute bottom-2 left-2 right-2 flex items-center justify-between gap-1.5 text-[10px]">
                          <span className="px-2 py-0.5 rounded bg-cyan-950/90 border border-cyan-500/40 text-cyan-200 font-bold truncate">
                            {item.episodeBadge}
                          </span>
                          <span className="w-6 h-6 rounded-full bg-cyan-500/90 text-white flex items-center justify-center shadow group-hover:scale-110 transition flex-shrink-0">
                            <Play className="w-3 h-3 fill-white ml-0.5" />
                          </span>
                        </span>
                      </div>

                      <div className="p-3 space-y-1">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-fuchsia-300 truncate">
                          {item.tag}
                        </div>
                        <h3 className="text-sm font-extrabold text-white group-hover:text-cyan-300 line-clamp-1 transition">
                          {item.title}
                        </h3>
                        <p className="text-[11px] text-slate-400 line-clamp-1">
                          {item.originalTitle}
                        </p>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {/* 4. KỆ HỆ LIỆT PHIM DÀI KỲ TRỌN BỘ */}
        {!hasActiveSearch && activeCategory === 'Tất cả' && featuredHubs.length > 0 && (
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-cyan-400" />
                <h2 className="text-lg sm:text-xl font-extrabold text-white tracking-tight">
                  Hệ Liệt Dài Kỳ Trọn Bộ Các Mùa
                </h2>
              </div>
              <Link
                href="/bo-phim"
                className="text-xs sm:text-sm text-cyan-400 hover:text-cyan-300 font-bold flex items-center gap-1 transition"
              >
                <span>Xem đủ 200+ hệ liệt</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
              {featuredHubs.slice(0, 8).map((hub) => (
                <Link
                  key={hub.hubSlug}
                  href={`/bo-phim/${hub.hubSlug}`}
                  className="group rounded-2xl overflow-hidden bg-slate-900/75 border border-cyan-500/25 hover:border-cyan-400 transition flex flex-col shadow-md hover:-translate-y-0.5"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                    <img
                      src={getSafeThumbnail(hub.thumbnail, hub.hubSlug)}
                      alt={`Trọn bộ ${hub.title}`}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-gradient-to-r from-cyan-600/95 to-purple-600/95 text-[10px] font-bold text-white shadow">
                      Đủ {hub.partCount} Phần
                    </span>
                  </div>
                  <div className="p-2.5 flex-1 flex flex-col justify-between">
                    <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-cyan-300 line-clamp-1">
                      Trọn Bộ {hub.title}
                    </h3>
                    <span className="text-[11px] text-amber-300/90 font-mono mt-0.5">
                      {hub.totalDurationLabel}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 5. THẺ KẾT QUẢ KHỚP NHẤT KHI ĐANG TÌM KIẾM */}
        {hasActiveSearch && topMatch && (
          <section className="glass-panel border border-cyan-500/40 rounded-2xl p-4 sm:p-5 shadow-[0_0_25px_rgba(6,182,212,0.14)] space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-start">
              <Link
                href={`/watch/${topMatch.slug}`}
                className="group relative w-full sm:w-64 md:w-72 aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex-shrink-0"
              >
                <img
                  src={getSafeThumbnail(topMatch.thumbnail, topMatch.id || topMatch.title)}
                  alt={formatCleanHeadline(topMatch.title)}
                  onError={(e) => {
                    const target = e.currentTarget;
                    target.onerror = null;
                    target.src = getFallbackPoster(topMatch.id || topMatch.title);
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                />
                <div className="absolute inset-0 bg-black/25 group-hover:bg-black/10 transition flex items-center justify-center">
                  <div className="w-11 h-11 rounded-full bg-cyan-500/90 text-white flex items-center justify-center shadow-[0_0_18px_rgba(6,182,212,0.8)] group-hover:scale-110 transition">
                    <Play className="w-5 h-5 fill-white ml-0.5" />
                  </div>
                </div>
                {topMatch.episodes?.[0]?.duration && (
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/85 text-[11px] font-mono font-bold text-amber-300 border border-amber-500/40 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-400" />
                    {topMatch.episodes[0].duration}
                  </span>
                )}
              </Link>

              <div className="flex-1 min-w-0 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/40 uppercase tracking-wider">
                    Kết quả khớp nhất
                  </span>
                  {topMatchPart?.badge && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-500/40">
                      {topMatchPart.badge}
                    </span>
                  )}
                  <span className="text-xs text-slate-400 truncate">
                    Kênh: <strong className="text-slate-200">{cleanChannelBadge(topMatch.channelName)}</strong>
                  </span>
                </div>

                <Link href={`/watch/${topMatch.slug}`} className="block group">
                  <h2 className="text-lg sm:text-xl font-extrabold text-white group-hover:text-cyan-300 leading-snug line-clamp-2 transition">
                    {formatCleanHeadline(topMatch.title)}
                  </h2>
                </Link>

                <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed line-clamp-2">
                  {topMatch.description}
                </p>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Link
                    href={`/watch/${topMatch.slug}`}
                    className="inline-flex items-center gap-1.5 bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white font-bold px-4 py-2 rounded-xl shadow-md transition text-xs sm:text-sm"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Xem Trang Phim</span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>

                  {topMatch.episodes?.[0]?.embedUrl && (
                    <button
                      type="button"
                      onClick={() => startTransition(() => setQuickPlayOpen((v) => !v))}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs sm:text-sm font-semibold transition cursor-pointer"
                    >
                      <Tv className="w-3.5 h-3.5 text-cyan-400" />
                      <span>{quickPlayOpen ? 'Thu Gọn Trình Phát' : 'Phát Nhanh Tại Trang'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {quickPlayOpen && topMatch.episodes?.[0]?.embedUrl && (
              <div className="pt-3 border-t border-slate-800/80">
                <VideoPlayer episode={topMatch.episodes[0]} />
              </div>
            )}
          </section>
        )}

        {/* 6. DẢI REELS DỌC 9:16 MỚI NHẤT */}
        {!hasActiveSearch && effectiveShorts.length > 0 && (
          <section ref={reelsSectionRef} className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-fuchsia-400" />
                <h2 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
                  Reels &amp; Phim Ngắn Đăng Mới Nhất
                </h2>
              </div>
              <span className="text-xs sm:text-sm text-cyan-400 font-bold">⚡ Mới cập nhật</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-3.5">
              {effectiveShorts.slice(0, 12).map((ep) => (
                <Link
                  key={ep.id}
                  href={`/watch/${ep.seriesSlug}?part=${ep.partNumber}`}
                  className="group relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800/80 hover:border-fuchsia-500/60 transition hover:shadow-[0_8px_22px_rgba(168,85,247,0.28)] aspect-[9/16] flex flex-col justify-end p-3 shadow-lg hover:-translate-y-1"
                >
                  <img
                    src={getSafeThumbnail(ep.seriesThumbnail, ep.id || ep.cleanTitle)}
                    alt={ep.cleanTitle}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      const target = e.currentTarget;
                      target.onerror = null;
                      target.src = getFallbackPoster(ep.id || ep.cleanTitle);
                    }}
                    className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-105 transition duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 to-transparent z-10" />

                  <div className="relative z-20 space-y-1">
                    <h3 className="text-xs sm:text-[13px] font-bold text-white line-clamp-2 leading-snug group-hover:text-cyan-300 transition">
                      {ep.cleanTitle}
                    </h3>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-300 pt-0.5">
                      <Eye className="w-3 h-3 text-cyan-400" />
                      <span>{ep.viewsCount?.toLocaleString() || 0}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* 7. LƯỚI KHO PHIM HIỆN ĐẠI + BỘ LỌC NHANH THỜI LƯỢNG / ĐA TẬP */}
        <section className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-fuchsia-400" />
              <h2 className="text-lg sm:text-2xl font-extrabold text-white tracking-tight">
                {hasActiveSearch
                  ? `Kết Quả Phim Khớp Với "${searchQuery.trim()}"`
                  : activeCategory === 'Tất cả'
                    ? 'Kho Phim Đề Xuất & Mới Cập Nhật'
                    : `Chuyên Mục: ${activeCategory}`}
              </h2>
            </div>

            {/* Chế độ lọc nhanh thời lượng / số tập ngay trên trang */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { id: 'all' as const, label: 'Tất cả' },
                { id: 'marathon' as const, label: '🎬 Siêu dài (>2h)' },
                { id: 'multi_ep' as const, label: '📚 Nhiều tập' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    filterMode === tab.id
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-slate-900/80 hover:bg-slate-800 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              {!hasActiveSearch && activeCatHub && activeCategory !== 'Tất cả' && (
                <Link
                  href={`/the-loai/${activeCatHub.slug}`}
                  className="px-3 py-1.5 rounded-xl bg-purple-950/60 border border-purple-500/35 text-xs font-bold text-cyan-300 hover:text-cyan-200"
                >
                  Mở trang {activeCatHub.shortLabel} &rarr;
                </Link>
              )}
            </div>
          </div>

          {isSearching && displayedSeries.length === 0 ? (
            /* Skeleton Shimmer chống nhảy khung hình (CLS = 0.00) */
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={`skel-${idx}`}
                  className="rounded-2xl bg-slate-900/60 border border-slate-800/80 overflow-hidden animate-pulse"
                >
                  <div className="aspect-video w-full bg-slate-800/80" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-4 bg-slate-800 rounded w-11/12" />
                    <div className="h-4 bg-slate-800 rounded w-3/4" />
                    <div className="h-3 bg-slate-800/60 rounded w-full mt-2" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredGridSeries.length === 0 ? (
            <div className="py-12 px-4 text-center text-slate-300 text-sm glass-panel rounded-2xl border border-slate-800 space-y-3">
              <p>
                {filterMode !== 'all'
                  ? 'Chưa có phim khớp bộ lọc phụ trong trang hiện tại.'
                  : hasActiveSearch
                    ? `Không tìm thấy bộ phim nào khớp với từ khóa "${searchQuery}". Bạn hãy thử từ khóa ngắn gọn hơn!`
                    : 'Chưa có bộ phim nào thuộc thể loại này.'}
              </p>
              {filterMode !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className="px-4 py-2 rounded-xl bg-cyan-600 text-white text-xs font-bold cursor-pointer"
                >
                  Hiển thị lại tất cả
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 sm:gap-5">
                {filteredGridSeries.map((series, cardIdx) => {
                  const cleanTitle = formatCleanHeadline(series.title);
                  const partMeta = extractPartInfo(series.title);
                  const epCount = series.totalEpisodes || series.episodes?.length || 1;

                  return (
                    <Link
                      key={series.id}
                      href={`/watch/${series.slug}`}
                      style={
                        cardIdx >= 9
                          ? { contentVisibility: 'auto', containIntrinsicSize: '0 315px' }
                          : undefined
                      }
                      className="group flex flex-col justify-between bg-[#0c071a]/85 rounded-2xl border border-purple-900/40 hover:border-cyan-400/60 overflow-hidden shadow-lg transition duration-300 hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(6,182,212,0.18)]"
                    >
                      <div>
                        <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                          <img
                            src={getSafeThumbnail(series.thumbnail, series.id || series.title)}
                            alt={cleanTitle}
                            loading={cardIdx < 6 ? 'eager' : 'lazy'}
                            decoding="async"
                            onError={(e) => {
                              const target = e.currentTarget;
                              target.onerror = null;
                              target.src = getFallbackPoster(series.id || series.title);
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-80 group-hover:opacity-95 transition" />

                          {/* Nút Play hiện đại nổi lên khi di chuột */}
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition duration-200">
                            <div className="w-11 h-11 rounded-full bg-cyan-500/90 text-white flex items-center justify-center shadow-[0_0_20px_rgba(6,182,212,0.8)] scale-90 group-hover:scale-100 transition">
                              <Play className="w-5 h-5 fill-white ml-0.5" />
                            </div>
                          </div>

                          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5 max-w-[72%]">
                            {series.categories?.slice(0, 1).map((cat) => (
                              <span
                                key={cat}
                                className="px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-sm text-[11px] font-semibold text-cyan-200 border border-cyan-500/35 truncate"
                              >
                                {cat}
                              </span>
                            ))}
                          </div>

                          {epCount > 1 ? (
                            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-gradient-to-r from-amber-500 to-orange-600 text-[11px] font-black text-slate-950 shadow-sm">
                              {epCount} Tập
                            </span>
                          ) : partMeta.badge ? (
                            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-fuchsia-600/90 text-[11px] font-bold text-white shadow-sm">
                              {partMeta.badge}
                            </span>
                          ) : null}

                          {series.episodes?.[0]?.duration && (
                            <div className="absolute bottom-2 right-2 z-20">
                              <span className="px-2 py-0.5 rounded-md bg-black/85 backdrop-blur-md text-[11px] font-mono font-bold text-amber-300 border border-amber-500/40 shadow-sm flex items-center gap-1">
                                <Clock className="w-3 h-3 text-amber-400" />
                                {series.episodes[0].duration}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="p-3.5 sm:p-4 pb-2 space-y-1.5">
                          <h3 className="font-bold text-[15px] sm:text-base text-slate-50 group-hover:text-cyan-300 line-clamp-2 min-h-[2.7rem] transition leading-snug">
                            {cleanTitle}
                          </h3>
                          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                            {series.description}
                          </p>
                        </div>
                      </div>

                      <div className="px-3.5 sm:px-4 pb-3 pt-2 flex items-center justify-between gap-2 text-xs text-slate-400 border-t border-slate-800/60 mt-1">
                        <span className="truncate font-medium text-slate-300">
                          {cleanChannelBadge(series.channelName)}
                        </span>
                        <span className="flex items-center gap-1 flex-shrink-0 text-slate-300">
                          <Eye className="w-3 h-3 text-cyan-400" />
                          {(
                            series.totalViews ||
                            series.episodes?.[0]?.viewsCount ||
                            15000
                          ).toLocaleString()}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>

              {displayedSeries.length < totalMatches && (
                <div className="pt-3 pb-2 text-center">
                  <button
                    type="button"
                    onClick={handleLoadMore}
                    disabled={isLoadingMore}
                    className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-600 via-blue-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 disabled:opacity-60 text-white font-extrabold text-sm sm:text-base shadow-[0_6px_24px_rgba(6,182,212,0.28)] hover:shadow-[0_8px_30px_rgba(168,85,247,0.45)] transition hover:-translate-y-0.5 cursor-pointer border border-cyan-400/35"
                  >
                    {isLoadingMore ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Đang tải thêm phim...</span>
                      </>
                    ) : (
                      <>
                        <span>
                          Xem Thêm Phim (Còn {(totalMatches - displayedSeries.length).toLocaleString()} bộ)
                        </span>
                        <ChevronRight className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Right Sidebar (Desktop 2XL+) */}
      <aside className="hidden 2xl:flex w-72 flex-col gap-5 flex-shrink-0 sticky top-20 h-[calc(100vh-6rem)] overflow-y-auto scrollbar-none pb-8">
        <div className="glass-panel border border-cyan-500/25 rounded-3xl p-5 shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
          <h3 className="text-white font-extrabold mb-3 flex items-center gap-2 border-b border-purple-900/50 pb-3 text-sm uppercase tracking-wider">
            <span>🏆</span>
            <span>Đề Cử Tiêu Điểm</span>
          </h3>
          <div className="space-y-3.5 mt-3">
            {rankingSeries.map((series, idx) => (
              <Link
                href={`/watch/${series.slug}`}
                key={series.id}
                className="flex items-start gap-3 group p-1.5 -mx-1.5 rounded-xl hover:bg-slate-900/70 transition"
              >
                <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-cyan-500/25 to-purple-600/25 border border-cyan-500/30 flex items-center justify-center text-xs font-black text-cyan-300 flex-shrink-0 mt-0.5">
                  {idx + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-slate-200 group-hover:text-cyan-300 line-clamp-2 leading-snug transition">
                    {formatCleanHeadline(series.title)}
                  </h4>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    {cleanChannelBadge(series.channelName)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-900/35 to-cyan-900/20 backdrop-blur-md border border-purple-500/30 rounded-3xl p-5 text-center shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
          <h4 className="text-cyan-300 font-extrabold mb-3 text-sm">Tủ Phim Cá Nhân</h4>
          <div className="flex justify-between items-center bg-slate-950/75 rounded-2xl p-3 mb-4 border border-purple-500/20">
            <div className="text-center w-1/2 border-r border-slate-800">
              <p className="text-[11px] text-slate-400">Đã Lưu</p>
              <p className="text-xl font-extrabold text-pink-400">{mounted ? favorites.length : 0}</p>
            </div>
            <div className="text-center w-1/2">
              <p className="text-[11px] text-slate-400">Đang Xem</p>
              <p className="text-xl font-extrabold text-cyan-400">{mounted ? history.length : 0}</p>
            </div>
          </div>
          <Link
            href="/favorites"
            className="block w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white text-sm font-bold shadow-[0_4px_15px_rgba(168,85,247,0.4)] transition"
          >
            Mở Tủ Phim Của Tôi
          </Link>
        </div>
      </aside>
    </div>
  );
}
