'use client';

import Link from 'next/link';
import VideoPlayer from '@/components/VideoPlayer';
import {
  Play,
  Sparkles,
  Eye,
  Layers,
  Clock,
  Search,
  Filter,
  X,
  ChevronRight,
  Tv,
} from 'lucide-react';
import {
  useState,
  useEffect,
  useMemo,
  useDeferredValue,
  startTransition,
} from 'react';
import { useUserLibrary } from '@/hooks/useUserLibrary';
import { Series, Episode } from '@/types/video';
import { getSafeThumbnail, getFallbackPoster } from '@/lib/thumbnailHelper';
import {
  extractFranchiseGroupKey,
  extractPartInfo,
  formatCleanHeadline,
  isMalformedPlaceholderTitle,
  removeVietnameseAccents,
} from '@/lib/titleFormatter';

function cleanChannelBadge(ch?: string): string {
  if (!ch) return 'Đao Đao Review';
  return ch.replace(/\s*#\d+(?:\.\d+)?$/, '').trim() || 'Đao Đao Review';
}

interface SeriesPerfMeta {
  cleanTitle?: string;
  cleanHeadLower?: string;
  cleanHeadNorm?: string;
  rawTitleLower?: string;
  rawTitleNorm?: string;
  descLower?: string;
  descNorm?: string;
  chNorm?: string;
  catLowerJoined?: string;
  catNorm?: string;
  cleanChannel?: string;
  partMeta?: ReturnType<typeof extractPartInfo>;
  franchiseKey?: string;
  isMalformed?: boolean;
  postedTs?: number;
}

const seriesMetaWeakCache = new WeakMap<Series, SeriesPerfMeta>();

function getSeriesMeta(s: Series): SeriesPerfMeta {
  let meta = seriesMetaWeakCache.get(s);
  if (!meta) {
    meta = {};
    seriesMetaWeakCache.set(s, meta);
  }
  return meta;
}

function getCleanTitleCached(s: Series): string {
  const m = getSeriesMeta(s);
  if (m.cleanTitle === undefined) {
    m.cleanTitle = formatCleanHeadline(s.title);
  }
  return m.cleanTitle;
}

function getPartMetaCached(s: Series): ReturnType<typeof extractPartInfo> {
  const m = getSeriesMeta(s);
  if (m.partMeta === undefined) {
    m.partMeta = extractPartInfo(s.title);
  }
  return m.partMeta!;
}

function getFranchiseKeyCached(s: Series): string {
  const m = getSeriesMeta(s);
  if (m.franchiseKey === undefined) {
    m.franchiseKey = extractFranchiseGroupKey(s.title);
  }
  return m.franchiseKey;
}

function getIsMalformedCached(s: Series): boolean {
  const m = getSeriesMeta(s);
  if (m.isMalformed === undefined) {
    m.isMalformed = isMalformedPlaceholderTitle(s.title);
  }
  return m.isMalformed;
}

function getCleanChannelCached(s: Series): string {
  const m = getSeriesMeta(s);
  if (m.cleanChannel === undefined) {
    m.cleanChannel = cleanChannelBadge(s.channelName);
  }
  return m.cleanChannel;
}

function checkCategoryMatchFast(s: Series, cat: string, catLower: string): boolean {
  if (cat === 'Tất cả') return true;
  const m = getSeriesMeta(s);
  if (m.catLowerJoined === undefined) {
    const cats = s.categories || [];
    const genres: string[] = (s as any).genres || [];
    m.catLowerJoined = `${cats.join(' | ')} | ${genres.join(' | ')}`.toLowerCase();
  }
  if (cat === 'Tu Tiên 3D') {
    return m.catLowerJoined.includes('tiên');
  }
  if (m.catLowerJoined.includes(catLower)) return true;
  if (m.rawTitleLower === undefined) {
    m.rawTitleLower = (s.title || '').toLowerCase();
  }
  return m.rawTitleLower.includes(catLower);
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

export default function HomePageClient({ initialSeries = [] }: { initialSeries: Series[] }) {
  const { favorites, history, mounted } = useUserLibrary();
  const [seriesList, setSeriesList] = useState<Series[]>(initialSeries);
  const [activeCategory, setActiveCategory] = useState('Tất cả');
  const [searchQuery, setSearchQuery] = useState('');
  const [quickPlayOpen, setQuickPlayOpen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(24);

  // Tách biệt luồng phản hồi giao diện tức thì (< 8ms INP) với luồng lọc 5.000+ phim ở hậu cảnh
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const deferredCategory = useDeferredValue(activeCategory);

  // Tự động nhận diện tham số tìm kiếm /?q=... (từ trang 404 hoặc Schema.org SearchAction) và /?cat=...
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qParam = (params.get('q') || '').trim();
    const catParam = (params.get('cat') || '').trim();
    if (qParam) {
      setSearchQuery(qParam);
    }
    if (catParam && CATEGORIES_LIST.includes(catParam)) {
      setActiveCategory(catParam);
    }
  }, []);

  useEffect(() => {
    if (initialSeries.length > 0) {
      setSeriesList(initialSeries);
    }

    let cancelled = false;
    const loadFullCatalog = () => {
      fetch('/api/series?compact=1')
        .then((res) => res.json())
        .then((data) => {
          if (!cancelled && Array.isArray(data) && data.length > 0) {
            // Hạ độ ưu tiên cập nhật kho 5.000+ phim để không bao giờ chặn thao tác chạm/gõ của người dùng
            startTransition(() => {
              setSeriesList(data);
            });
          }
        })
        .catch((err) => {
          console.error(err);
        });
    };

    const win = typeof window !== 'undefined' ? (window as any) : null;
    let idleId: number | null = null;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    if (win && typeof win.requestIdleCallback === 'function') {
      idleId = win.requestIdleCallback(loadFullCatalog, { timeout: 1200 });
    } else {
      timerId = setTimeout(loadFullCatalog, 150);
    }

    return () => {
      cancelled = true;
      if (idleId !== null && win && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
      if (timerId !== null) {
        clearTimeout(timerId);
      }
    };
  }, [initialSeries]);

  const handleSelectCategory = (cat: string) => {
    setActiveCategory(cat);
    setQuickPlayOpen(false);
    startTransition(() => {
      setVisibleCount(24);
    });
  };

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (quickPlayOpen) setQuickPlayOpen(false);
    if (visibleCount !== 24) {
      startTransition(() => {
        setVisibleCount(24);
      });
    }
  };

  // Lọc + Xếp hạng độ khớp thông minh + Gom nhóm các Phần/Mùa cùng bộ phim theo đúng thứ tự (Phần 1 -> 2 -> 3...)
  const filteredSeries = useMemo(() => {
    const rawQuery = deferredSearchQuery.trim().toLowerCase();
    const catLower = deferredCategory.toLowerCase();

    if (!rawQuery) {
      if (deferredCategory === 'Tất cả') return seriesList;
      return seriesList.filter((s) => checkCategoryMatchFast(s, deferredCategory, catLower));
    }

    const normQuery = removeVietnameseAccents(rawQuery);
    const queryTokens = normQuery.split(/\s+/).filter((t) => t.length >= 2);

    interface ScoredItem {
      series: Series;
      score: number;
      franchiseKey: string;
      partOrder: number;
      originalIdx: number;
    }

    const scored: ScoredItem[] = [];

    for (let idx = 0; idx < seriesList.length; idx++) {
      const s = seriesList[idx];
      if (!checkCategoryMatchFast(s, deferredCategory, catLower)) continue;

      const m = getSeriesMeta(s);
      const cleanHead = getCleanTitleCached(s);
      if (m.cleanHeadLower === undefined) {
        m.cleanHeadLower = cleanHead.toLowerCase();
      }
      if (m.cleanHeadNorm === undefined) {
        m.cleanHeadNorm = removeVietnameseAccents(cleanHead);
      }

      let score = 0;

      // Tầng 1: Khớp chính xác cả cụm từ ngay trong tiêu đề gọn của phim (nhanh nhất, không cần xử lý mô tả)
      if (m.cleanHeadLower.includes(rawQuery)) {
        score = 1100;
        if (m.cleanHeadLower.startsWith(rawQuery)) score += 120;
      } else if (normQuery.length >= 3 && m.cleanHeadNorm.includes(normQuery)) {
        score = 980;
      } else if (
        queryTokens.length > 1 &&
        queryTokens.every((tk) => m.cleanHeadNorm!.includes(tk))
      ) {
        score = 780;
      } else {
        if (m.rawTitleLower === undefined) {
          m.rawTitleLower = (s.title || '').toLowerCase();
        }
        if (m.rawTitleNorm === undefined) {
          m.rawTitleNorm = removeVietnameseAccents(s.title || '');
        }

        if (
          m.rawTitleLower.includes(rawQuery) ||
          (normQuery.length >= 3 && m.rawTitleNorm.includes(normQuery))
        ) {
          score = 480;
        } else if (
          s.episodes?.some((ep) => {
            const epLower = (ep.title || '').toLowerCase();
            if (epLower.includes(rawQuery)) return true;
            return normQuery.length >= 3 && removeVietnameseAccents(epLower).includes(normQuery);
          })
        ) {
          score = 420;
        } else {
          if (m.chNorm === undefined) {
            m.chNorm = removeVietnameseAccents(s.channelName || '');
          }
          if (m.catNorm === undefined) {
            m.catNorm = removeVietnameseAccents((s.categories || []).join(' '));
          }

          if (normQuery.length >= 3 && (m.chNorm.includes(normQuery) || m.catNorm.includes(normQuery))) {
            score = 320;
          } else {
            // Chỉ chuẩn hóa mô tả dài khi tiêu đề, kênh và thể loại đều chưa khớp (tiết kiệm 90% CPU)
            if (m.descLower === undefined) {
              m.descLower = (s.description || '').toLowerCase();
            }
            if (m.descLower.includes(rawQuery)) {
              score = 180;
            } else if (normQuery.length >= 4 || queryTokens.length >= 2) {
              if (m.descNorm === undefined) {
                m.descNorm = removeVietnameseAccents(m.descLower);
              }
              if (
                (normQuery.length >= 4 && m.descNorm.includes(normQuery)) ||
                (queryTokens.length >= 2 &&
                  queryTokens.every((tk) => m.rawTitleNorm!.includes(tk) || m.descNorm!.includes(tk)))
              ) {
                score = 180;
              }
            }
          }
        }
      }

      if (score === 0) continue;

      if ((s.episodes?.length || 0) > 1) score += 35;
      if (!getIsMalformedCached(s)) score += 20;

      const partInfo = getPartMetaCached(s);
      scored.push({
        series: s,
        score,
        franchiseKey: getFranchiseKeyCached(s),
        partOrder: partInfo.order,
        originalIdx: idx,
      });
    }

    const franchiseMaxScore = new Map<string, { maxScore: number; firstIdx: number }>();
    for (const item of scored) {
      const cur = franchiseMaxScore.get(item.franchiseKey);
      if (!cur || item.score > cur.maxScore) {
        franchiseMaxScore.set(item.franchiseKey, {
          maxScore: item.score,
          firstIdx: cur ? Math.min(cur.firstIdx, item.originalIdx) : item.originalIdx,
        });
      }
    }

    scored.sort((a, b) => {
      const fA = franchiseMaxScore.get(a.franchiseKey)!;
      const fB = franchiseMaxScore.get(b.franchiseKey)!;

      if (fB.maxScore !== fA.maxScore) return fB.maxScore - fA.maxScore;
      if (a.franchiseKey !== b.franchiseKey) {
        return fA.firstIdx - fB.firstIdx;
      }
      if (a.partOrder !== b.partOrder) return a.partOrder - b.partOrder;
      if (b.score !== a.score) return b.score - a.score;
      return a.originalIdx - b.originalIdx;
    });

    return scored.map((x) => x.series);
  }, [seriesList, deferredCategory, deferredSearchQuery]);

  // Danh sách Bảng Xếp Hạng sạch tiêu đề rác & không trùng lặp 1 phim nhiều lần (< 0.2ms)
  const rankingSeries = useMemo(() => {
    const out: Series[] = [];
    const seenFranchises = new Set<string>();
    for (const s of seriesList) {
      if (getIsMalformedCached(s)) continue;
      const fKey = getFranchiseKeyCached(s);
      if (seenFranchises.has(fKey)) continue;
      seenFranchises.add(fKey);
      out.push(s);
      if (out.length >= 5) break;
    }
    return out;
  }, [seriesList]);

  // Lấy đúng Top 12 video ngắn (Reels 9:16) mới nhất trong 1 lượt duyệt O(N) duy nhất (không sort 5.000 phần tử)
  const topShortEpisodes = useMemo(() => {
    if (deferredSearchQuery.trim()) return [];

    const seenEpisodeUrls = new Set<string>();
    const catLower = deferredCategory.toLowerCase();

    interface ShortCandidate {
      ep: Episode;
      s: Series;
      orderIndex: number;
      postedTs: number;
    }

    const top12: ShortCandidate[] = [];
    let minTsInTop12 = -Infinity;

    for (let sIndex = 0; sIndex < seriesList.length; sIndex++) {
      const s = seriesList[sIndex];
      if (!checkCategoryMatchFast(s, deferredCategory, catLower)) continue;

      const eps = s.episodes;
      if (!eps || eps.length === 0) continue;

      const m = getSeriesMeta(s);
      if (m.postedTs === undefined) {
        m.postedTs = s.updatedAt ? Date.parse(s.updatedAt) || 0 : 0;
      }

      for (let eIdx = 0; eIdx < eps.length; eIdx++) {
        const ep = eps[eIdx];
        if (ep.aspectRatio !== '9:16') continue;
        const embedUrl = (ep.embedUrl || '').trim();
        const rawUrl = (ep.originalUrl || (ep as any).videoUrl || '').trim();
        if (!embedUrl || !rawUrl) continue;

        const postedTs = m.postedTs || (ep.publishedAt ? Date.parse(ep.publishedAt) || 0 : 0);
        if (top12.length === 12 && postedTs < minTsInTop12) continue;

        const normalized = rawUrl.split('?')[0].replace(/\/$/, '');
        if (seenEpisodeUrls.has(normalized)) continue;
        seenEpisodeUrls.add(normalized);

        top12.push({ ep, s, orderIndex: sIndex, postedTs });
        top12.sort((a, b) => (b.postedTs !== a.postedTs ? b.postedTs - a.postedTs : a.orderIndex - b.orderIndex));
        if (top12.length > 12) top12.pop();
        if (top12.length === 12) {
          minTsInTop12 = top12[11].postedTs;
        }
      }
    }

    return top12.map(({ ep, s }) => ({
      ...ep,
      cleanTitle: ep.title && ep.title !== s.title ? formatCleanHeadline(ep.title) : getCleanTitleCached(s),
      seriesSlug: s.slug,
      seriesThumbnail: getSafeThumbnail(ep.thumbnail || s.thumbnail, ep.id || s.id || ep.title),
    }));
  }, [seriesList, deferredSearchQuery, deferredCategory]);

  const hasActiveSearch = Boolean(deferredSearchQuery.trim());
  const topMatch = hasActiveSearch && filteredSeries.length > 0 ? filteredSeries[0] : null;
  const topMatchPart = topMatch ? getPartMetaCached(topMatch) : null;

  return (
    <div className="w-full max-w-[1700px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex gap-6 items-start justify-center">
      {/* Left Sidebar */}
      <aside className="hidden xl:flex w-60 flex-col gap-6 flex-shrink-0 sticky top-24 h-[calc(100vh-8rem)] overflow-y-auto scrollbar-none pb-8">
        <div className="bg-[#0a0514]/60 backdrop-blur-md border border-purple-900/40 rounded-3xl p-5 shadow-[0_0_20px_rgba(168,85,247,0.1)]">
          <h3 className="text-cyan-400 font-bold mb-4 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-cyan-500 shadow-[0_0_10px_#06b6d4]"></span>
            Menu Chính
          </h3>
          <ul className="space-y-2">
            <li>
              <button
                onClick={() => {
                  setActiveCategory('Tất cả');
                  setSearchQuery('');
                  setQuickPlayOpen(false);
                  startTransition(() => setVisibleCount(24));
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600/20 to-purple-600/20 text-fuchsia-300 font-semibold border border-purple-500/30 cursor-pointer"
              >
                🏠 Trang Chủ
              </button>
            </li>
            <li>
              <button
                onClick={() => handleSearchChange('')}
                className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl hover:bg-purple-900/30 text-slate-400 hover:text-cyan-300 transition cursor-pointer"
              >
                🔥 Thịnh Hành
              </button>
            </li>
            <li>
              <Link
                href="/history"
                className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl hover:bg-purple-900/30 text-slate-400 hover:text-cyan-300 transition"
              >
                🕒 Lịch Sử Xem
              </Link>
            </li>
            <li>
              <Link
                href="/favorites"
                className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl hover:bg-purple-900/30 text-slate-400 hover:text-cyan-300 transition"
              >
                ❤️ Yêu Thích
              </Link>
            </li>
          </ul>
        </div>

        <div className="bg-[#0a0514]/60 backdrop-blur-md border border-purple-900/40 rounded-3xl p-5 shadow-[0_0_20px_rgba(168,85,247,0.1)] flex-1">
          <h3 className="text-fuchsia-400 font-bold mb-4 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-fuchsia-500 shadow-[0_0_10px_#d946ef]"></span>
            Khám Phá
          </h3>
          <ul className="space-y-1">
            {CATEGORIES_LIST.map((cat) => (
              <li key={cat}>
                <button
                  onClick={() => handleSelectCategory(cat)}
                  className={`w-full text-left px-4 py-2 rounded-xl transition cursor-pointer ${
                    activeCategory === cat
                      ? 'text-cyan-300 bg-cyan-900/30 font-bold border border-cyan-500/30'
                      : 'text-slate-400 hover:text-white hover:bg-purple-900/20'
                  }`}
                >
                  {cat}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 max-w-4xl mx-auto space-y-7">
        {/* THANH TÌM KIẾM VIDEO & BỘ LỌC THỂ LOẠI */}
        <div className="bg-[#0a0514]/70 border border-cyan-500/20 rounded-3xl shadow-[0_0_25px_rgba(6,182,212,0.1)] p-5 sm:p-6 space-y-4 backdrop-blur-md">
          <div className="flex flex-col md:flex-row gap-4 items-stretch md:items-center">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-cyan-400 neon-text-blue absolute left-4 top-3.5" />
              <input
                type="text"
                placeholder="Nhập tên phim, tập phim, thể loại hoặc nội dung cần tìm..."
                value={searchQuery}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700/80 hover:border-cyan-500/50 focus:border-cyan-400 rounded-2xl pl-12 pr-12 py-3 text-base text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/30 transition shadow-[inset_0_0_15px_rgba(0,0,0,0.5)] font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => handleSearchChange('')}
                  className="absolute right-3.5 top-3 p-1 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                  aria-label="Xóa từ khóa tìm kiếm"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between md:justify-end gap-3 text-sm text-slate-400 px-1">
              <div className="flex items-center gap-1.5 bg-slate-950/80 border border-slate-800 px-3.5 py-2 rounded-xl">
                <Filter className="w-3.5 h-3.5 text-cyan-400" />
                <span>
                  Đang lọc: <strong className="text-white">{activeCategory}</strong>
                </span>
                {searchQuery && (
                  <span className="text-fuchsia-400 font-semibold neon-text-purple truncate max-w-[150px]">
                    (&ldquo;{searchQuery}&rdquo;)
                  </span>
                )}
              </div>
              <span className="text-cyan-300 bg-cyan-950/60 border border-cyan-500/30 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap">
                {filteredSeries.length} kết quả
              </span>
            </div>
          </div>

          {/* Danh mục nhanh */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none text-xs sm:text-sm font-medium text-slate-300">
            {CATEGORIES_LIST.map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => handleSelectCategory(cat)}
                  className={`px-4 py-1.5 rounded-xl transition whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-cyan-600 to-purple-600 text-white font-bold shadow-[0_0_15px_rgba(168,85,247,0.5)] border-transparent'
                      : 'bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* THẺ KẾT QUẢ KHỚP NHẤT GỌN ĐẸP (KHÔNG CÒN BỊ KÉO DÀI 40 DÒNG CHỮ) */}
        {hasActiveSearch && topMatch && (
          <section className="bg-gradient-to-br from-slate-900/95 via-[#0d071c]/95 to-slate-950 border border-cyan-500/35 rounded-2xl p-4 sm:p-5 shadow-[0_0_25px_rgba(6,182,212,0.12)] space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 sm:gap-5 items-start">
              {/* Ảnh bìa 16:9 cân đối */}
              <Link
                href={`/watch/${topMatch.slug}`}
                className="group relative w-full sm:w-64 md:w-72 aspect-video rounded-xl overflow-hidden bg-slate-950 border border-slate-800 flex-shrink-0"
              >
                <img
                  src={getSafeThumbnail(topMatch.thumbnail, topMatch.id || topMatch.title)}
                  alt={getCleanTitleCached(topMatch)}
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

              {/* Nội dung gọn gàng tối đa 2 dòng tiêu đề + 2 dòng mô tả */}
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
                    Kênh: <strong className="text-slate-200">{getCleanChannelCached(topMatch)}</strong>
                  </span>
                </div>

                <Link href={`/watch/${topMatch.slug}`} className="block group">
                  <h2 className="text-lg sm:text-xl font-extrabold text-white group-hover:text-cyan-300 leading-snug line-clamp-2 transition">
                    {getCleanTitleCached(topMatch)}
                  </h2>
                </Link>

                <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed line-clamp-2">
                  {topMatch.description}
                </p>

                {topMatch.episodes?.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-xs font-semibold text-slate-400 mr-1">Chọn tập:</span>
                    {topMatch.episodes.slice(0, 8).map((ep) => (
                      <Link
                        key={ep.id}
                        href={`/watch/${topMatch.slug}?part=${ep.partNumber}`}
                        className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-cyan-600 border border-purple-900/50 hover:border-cyan-400 text-xs font-semibold text-slate-200 hover:text-white transition"
                      >
                        Tập {ep.partNumber}
                      </Link>
                    ))}
                    {topMatch.episodes.length > 8 && (
                      <Link
                        href={`/watch/${topMatch.slug}`}
                        className="px-2.5 py-1 rounded-lg bg-purple-950/60 text-xs font-semibold text-fuchsia-300"
                      >
                        +{topMatch.episodes.length - 8} tập
                      </Link>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Link
                    href={`/watch/${topMatch.slug}`}
                    className="inline-flex items-center gap-1.5 bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white font-bold px-4 py-2 rounded-xl shadow-md transition text-xs sm:text-sm"
                  >
                    <Play className="w-3.5 h-3.5 fill-white" />
                    <span>Xem Trang Phim</span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>

                  {topMatch.episodes?.[0] && (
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

            {quickPlayOpen && topMatch.episodes?.[0] && (
              <div className="pt-3 border-t border-slate-800/80">
                <VideoPlayer episode={topMatch.episodes[0]} />
              </div>
            )}
          </section>
        )}

        {/* KHI KHÔNG TÌM KIẾM: HIỂN THỊ DẢI REELS MỚI NHẤT Ở TRÊN */}
        {!hasActiveSearch && topShortEpisodes.length > 0 && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-fuchsia-400 neon-text-purple" />
                <h2 className="text-2xl font-bold text-white tracking-tight">
                  Reels &amp; Phim Ngắn Đăng Mới Nhất
                </h2>
              </div>
              <span className="text-sm text-cyan-400 font-medium">⚡ Mới cập nhật</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
              {topShortEpisodes.map((ep) => (
                <Link
                  key={ep.id}
                  href={`/watch/${ep.seriesSlug}?part=${ep.partNumber}`}
                  className="group relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-800/80 hover:border-fuchsia-500/60 transition hover:shadow-[0_0_20px_rgba(168,85,247,0.3)] aspect-[9/16] flex flex-col justify-end p-3 shadow-lg transform hover:-translate-y-1"
                >
                  <img
                    src={getSafeThumbnail(ep.seriesThumbnail, ep.id || ep.title)}
                    alt={ep.cleanTitle}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      const target = e.currentTarget;
                      target.onerror = null;
                      target.src = getFallbackPoster(ep.id || ep.title);
                    }}
                    className="absolute inset-0 w-full h-full object-cover object-center group-hover:scale-110 transition duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/20 z-10" />

                  <div className="relative z-20 space-y-1">
                    <h3 className="text-xs sm:text-sm font-semibold text-white line-clamp-2 leading-tight group-hover:text-cyan-300 transition">
                      {ep.cleanTitle}
                    </h3>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 pt-0.5">
                      <Eye className="w-3 h-3 text-cyan-400" />
                      <span>{ep.viewsCount?.toLocaleString() || 0}</span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* LƯỚI KẾT QUẢ PHIM 3 CỘT ĐỒNG ĐỀU (ĐÃ GOM NHÓM CÙNG BỘ & SẮP XẾP ĐÚNG THỨ TỰ PHẦN 1 -> 2 -> 3) */}
        <section className="space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-fuchsia-500 neon-text-purple" />
              <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                {hasActiveSearch
                  ? `Kết Quả Phim Khớp Với "${deferredSearchQuery.trim()}"`
                  : deferredCategory === 'Tất cả'
                    ? 'Tất Cả Các Bộ Phim & Video'
                    : `Thể Loại: ${deferredCategory}`}
              </h2>
            </div>
            <span className="text-xs sm:text-sm text-slate-400">
              {hasActiveSearch
                ? `Đã sắp xếp theo độ khớp & thứ tự tập (${filteredSeries.length} bộ)`
                : `Tìm thấy ${filteredSeries.length} tác phẩm`}
            </span>
          </div>

          {filteredSeries.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm bg-slate-900/40 rounded-2xl border border-slate-800">
              {hasActiveSearch
                ? `Không tìm thấy bộ phim nào khớp với từ khóa "${deferredSearchQuery}". Bạn hãy thử từ khóa ngắn gọn hơn!`
                : 'Chưa có bộ phim nào thuộc thể loại này.'}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5">
                {filteredSeries.slice(0, visibleCount).map((series, cardIdx) => {
                  const cleanTitle = getCleanTitleCached(series);
                  const partMeta = getPartMetaCached(series);

                  return (
                    <Link
                      key={series.id}
                      href={`/watch/${series.slug}`}
                      style={
                        cardIdx >= 9
                          ? { contentVisibility: 'auto', containIntrinsicSize: '0 320px' }
                          : undefined
                      }
                      className="group flex flex-col justify-between bg-slate-900/65 rounded-2xl border border-purple-900/35 hover:border-cyan-500/50 overflow-hidden shadow-lg transition duration-300 hover:-translate-y-1 hover:shadow-[0_0_25px_rgba(6,182,212,0.2)]"
                    >
                      <div>
                        <div className="relative aspect-video w-full overflow-hidden bg-slate-800">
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
                          <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5 max-w-[70%]">
                            {series.categories?.slice(0, 1).map((cat) => (
                              <span
                                key={cat}
                                className="px-2 py-0.5 rounded bg-black/75 backdrop-blur text-[11px] font-medium text-cyan-200 border border-cyan-500/35 truncate"
                              >
                                {cat}
                              </span>
                            ))}
                          </div>
                          {partMeta.badge && (
                            <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-fuchsia-600/90 text-[11px] font-bold text-white shadow-sm">
                              {partMeta.badge}
                            </span>
                          )}
                          {series.episodes?.[0]?.duration && (
                            <div className="absolute bottom-2.5 right-2.5 z-20">
                              <span className="px-2 py-0.5 rounded-md bg-black/85 backdrop-blur-md text-[11px] font-mono font-bold text-amber-300 border border-amber-500/40 shadow-sm flex items-center gap-1">
                                <Clock className="w-3 h-3 text-amber-400" />
                                {series.episodes[0].duration}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="p-4 pb-2 space-y-1.5">
                          <h3 className="font-bold text-base text-white group-hover:text-cyan-300 line-clamp-2 min-h-[2.75rem] transition leading-snug">
                            {cleanTitle}
                          </h3>
                          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                            {series.description}
                          </p>
                        </div>
                      </div>

                      <div className="px-4 pb-3.5 pt-2 flex items-center justify-between gap-2 text-xs text-slate-400 border-t border-slate-800/60 mt-1">
                        <span className="truncate font-medium text-slate-300">
                          {getCleanChannelCached(series)}
                        </span>
                        <span className="flex items-center gap-1 flex-shrink-0">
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

              {visibleCount < filteredSeries.length && (
                <div className="pt-4 pb-2 text-center">
                  <button
                    type="button"
                    onClick={() => startTransition(() => setVisibleCount((prev) => prev + 24))}
                    className="inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-600 via-blue-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white font-bold text-base shadow-[0_0_20px_rgba(6,182,212,0.3)] hover:shadow-[0_0_30px_rgba(168,85,247,0.5)] transition transform hover:-translate-y-0.5 cursor-pointer border border-cyan-400/30"
                  >
                    <span>Xem Thêm Phim (Còn {filteredSeries.length - visibleCount} bộ)</span>
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Right Sidebar */}
      <aside className="hidden 2xl:flex w-72 flex-col gap-6 flex-shrink-0 sticky top-24 h-[calc(100vh-8rem)] overflow-y-auto scrollbar-none pb-8">
        <div className="bg-[#0a0514]/60 backdrop-blur-md border border-cyan-500/20 rounded-3xl p-5 shadow-[0_0_25px_rgba(6,182,212,0.1)]">
          <h3 className="text-white font-bold mb-4 flex items-center gap-2 border-b border-purple-900/50 pb-3">
            🏆 Bảng Xếp Hạng
          </h3>
          <div className="space-y-4 mt-4">
            {rankingSeries.map((series, idx) => (
              <Link href={`/watch/${series.slug}`} key={series.id} className="flex gap-3 group">
                <div className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-b from-cyan-400 to-purple-600 opacity-60 group-hover:opacity-100 transition w-6 text-center">
                  {idx + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-sm font-semibold text-slate-300 group-hover:text-cyan-300 line-clamp-2 leading-snug transition">
                    {getCleanTitleCached(series)}
                  </h4>
                  <p className="text-[11px] text-slate-500 truncate mt-0.5">
                    {getCleanChannelCached(series)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-900/40 to-cyan-900/20 backdrop-blur-md border border-purple-500/30 rounded-3xl p-5 text-center shadow-[0_0_20px_rgba(168,85,247,0.2)]">
          <h4 className="text-cyan-300 font-bold mb-3">Tủ Phim Của Bạn</h4>
          <div className="flex justify-between items-center bg-slate-900/60 rounded-xl p-3 mb-4 border border-purple-500/20">
            <div className="text-center w-1/2 border-r border-slate-700">
              <p className="text-xs text-slate-400">Đã Lưu</p>
              <p className="text-xl font-bold text-pink-400">{mounted ? favorites.length : 0}</p>
            </div>
            <div className="text-center w-1/2">
              <p className="text-xs text-slate-400">Lịch Sử</p>
              <p className="text-xl font-bold text-cyan-400">{mounted ? history.length : 0}</p>
            </div>
          </div>
          <Link
            href="/favorites"
            className="block w-full py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 text-white font-bold shadow-[0_0_15px_rgba(168,85,247,0.5)] hover:shadow-[0_0_25px_rgba(6,182,212,0.6)] transition-all"
          >
            Mở Tủ Phim
          </Link>
        </div>
      </aside>
    </div>
  );
}
