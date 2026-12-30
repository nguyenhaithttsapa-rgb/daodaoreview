'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Flame, Globe, Heart, LayoutGrid, Lightbulb, Search, Sparkles, Trophy } from 'lucide-react';
import MovieRequestModal, { openMovieRequestModal } from '@/components/MovieRequestModal';
import GlobalSearchModal, { openGlobalSearchModal } from '@/components/GlobalSearchModal';
import { EN_CATEGORY_HUBS, getEnCategoryByAnySlug } from '@/lib/enEditorial';
import { useUserLibrary } from '@/hooks/useUserLibrary';

function resolveLanguageSwitchHref(pathname: string, targetLang: 'vi' | 'en'): string {
  const clean = pathname || '/';
  const isCurrentlyEn = clean === '/en' || clean.startsWith('/en/');

  if (targetLang === 'en') {
    if (isCurrentlyEn) return clean;
    if (clean === '/') return '/en';
    if (clean === '/bo-phim' || clean === '/muc-luc') return '/en/series';
    if (clean.startsWith('/bo-phim/')) return '/en/series';
    if (clean.startsWith('/watch/')) return `/en${clean}`;
    if (clean.startsWith('/the-loai/')) {
      const catSlug = clean.replace('/the-loai/', '').split('/')[0];
      const mapped = getEnCategoryByAnySlug(catSlug);
      return `/en/genre/${mapped ? mapped.enSlug : EN_CATEGORY_HUBS[0].enSlug}`;
    }
    if (['/about', '/privacy-policy', '/terms', '/dmca', '/contact'].includes(clean)) {
      return `/en${clean}`;
    }
    return '/en';
  }

  if (!isCurrentlyEn) return clean;
  if (clean === '/en') return '/';
  if (clean === '/en/series') return '/bo-phim';
  if (clean.startsWith('/en/watch/')) return clean.replace(/^\/en/, '');
  if (clean.startsWith('/en/genre/')) {
    const enSlug = clean.replace('/en/genre/', '').split('/')[0];
    const mapped = getEnCategoryByAnySlug(enSlug);
    return `/the-loai/${mapped ? mapped.viSlug : 'tu-tien-3d'}`;
  }
  const stripped = clean.replace(/^\/en/, '');
  if (['/about', '/privacy-policy', '/terms', '/dmca', '/contact'].includes(stripped)) {
    return stripped;
  }
  return '/';
}

export default function Navbar() {
  const pathname = usePathname() || '/';
  const isEn = pathname === '/en' || pathname.startsWith('/en/');
  const switchHref = resolveLanguageSwitchHref(pathname, isEn ? 'vi' : 'en');
  const { favorites, mounted } = useUserLibrary();

  const isSeriesRoute = pathname.startsWith('/bo-phim') || pathname === '/en/series';
  const isRankingRoute = pathname === '/bang-xep-hang';
  const isCatalogRoute = pathname === '/muc-luc';

  return (
    <>
      <header className="sticky top-0 z-50 bg-[#06030f]/82 backdrop-blur-xl border-b border-purple-900/45 text-slate-100 shadow-[0_4px_26px_rgba(0,0,0,0.45)]">
        <div className="max-w-[1600px] mx-auto px-3.5 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2.5 sm:gap-4">
          {/* Logo thương hiệu */}
          <Link href={isEn ? '/en' : '/'} className="flex items-center gap-2.5 group flex-shrink-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl overflow-hidden shadow-[0_0_15px_rgba(168,85,247,0.45)] group-hover:scale-105 group-hover:shadow-[0_0_22px_rgba(6,182,212,0.75)] transition duration-300 border border-cyan-500/40 bg-slate-950 flex-shrink-0">
              <img src="/avatar.jpg" alt="Dao Dao Review Avatar" className="w-full h-full object-cover" />
            </div>
            <div>
              <span className="font-extrabold text-base sm:text-lg tracking-tight bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-purple-400 bg-clip-text text-transparent">
                DaoDao<span className="text-white">Review</span>
              </span>
              <span className="hidden xs:block sm:block text-[10px] text-cyan-200/75 uppercase tracking-wider font-semibold">
                {isEn ? '3D Donghua & Lore Portal' : '3D Anime & Phim Trọn Bộ'}
              </span>
            </div>
          </Link>

          {/* Thanh Tìm Kiếm Nhanh Toàn Cục (Mở từ MỌI trang phim / hệ liệt chỉ với 1 chạm hoặc Ctrl+K) */}
          <button
            type="button"
            onClick={() => openGlobalSearchModal()}
            aria-label={isEn ? 'Search movies (Ctrl+K)' : 'Tìm kiếm phim nhanh (Ctrl+K)'}
            className="flex-1 max-w-xs lg:max-w-md hidden sm:flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-slate-950/90 hover:bg-slate-900 border border-slate-700/80 hover:border-cyan-400/60 text-xs sm:text-sm text-slate-400 hover:text-slate-200 transition cursor-pointer shadow-inner"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-4 h-4 text-cyan-400 flex-shrink-0" />
              <span className="truncate">
                {isEn ? 'Quick search series, genres...' : 'Tìm nhanh tên phim, nhân vật...'}
              </span>
            </span>
            <kbd className="hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-700 text-[10px] font-mono font-semibold text-slate-300 flex-shrink-0">
              Ctrl K
            </kbd>
          </button>

          {/* Cụm điều hướng trụ cột & tiện ích người dùng */}
          <nav className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none">
            <button
              type="button"
              onClick={() => openGlobalSearchModal()}
              aria-label={isEn ? 'Search' : 'Tìm phim'}
              className="sm:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/35 text-cyan-300 transition cursor-pointer flex-shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>

            <Link
              href={isEn ? '/en/series' : '/bo-phim'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-bold whitespace-nowrap transition ${
                isSeriesRoute
                  ? 'bg-cyan-500/25 border-cyan-400 text-white shadow-[0_0_14px_rgba(6,182,212,0.28)]'
                  : 'bg-cyan-500/12 hover:bg-cyan-500/22 border-cyan-500/35 text-cyan-300'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
              <span>{isEn ? 'Full Series' : 'Hệ Liệt'}</span>
            </Link>

            {!isEn && (
              <Link
                href="/bang-xep-hang"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-bold whitespace-nowrap transition ${
                  isRankingRoute
                    ? 'bg-amber-500/25 border-amber-400 text-white shadow-[0_0_14px_rgba(245,158,11,0.3)]'
                    : 'bg-amber-500/12 hover:bg-amber-500/22 border-amber-500/35 text-amber-300'
                }`}
              >
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">BXH Hot</span>
                <span className="sm:hidden">BXH</span>
              </Link>
            )}

            {!isEn && (
              <Link
                href="/muc-luc"
                className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                  isCatalogRoute
                    ? 'bg-purple-600/30 border-fuchsia-400 text-white'
                    : 'bg-purple-900/25 hover:bg-purple-900/45 border-purple-500/25 text-slate-200 hover:text-fuchsia-200'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 text-fuchsia-400" />
                <span>Mục Lục</span>
              </Link>
            )}

            <Link
              href={isEn ? '/en/genre/3d-cultivation' : '/the-loai/tu-tien-3d'}
              className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-900/25 hover:bg-purple-900/45 border border-purple-500/25 text-slate-200 hover:text-fuchsia-300 text-xs sm:text-sm font-semibold whitespace-nowrap transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
              <span>{isEn ? '3D Cultivation' : 'Tu Tiên 3D'}</span>
            </Link>

            <Link
              href={isEn ? '/en/genre/apocalypse-survival' : '/the-loai/mat-the-phao-dai-di-dong'}
              className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-900/25 hover:bg-purple-900/45 border border-purple-500/25 text-slate-200 hover:text-amber-300 text-xs sm:text-sm font-semibold whitespace-nowrap transition"
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>{isEn ? 'Apocalypse' : 'Mạt Thế'}</span>
            </Link>

            {!isEn && (
              <button
                type="button"
                onClick={() => openMovieRequestModal({ requestType: 'request_movie' })}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer"
                title="Yêu cầu phim mới hoặc báo tập mới"
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden xs:inline sm:inline">Yêu Cầu Phim</span>
              </button>
            )}

            <Link
              href="/favorites"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-800 text-slate-200 hover:text-pink-300 text-xs sm:text-sm font-semibold whitespace-nowrap transition"
              title={isEn ? 'Saved Watchlist' : 'Tủ Phim Yêu Thích'}
            >
              <Heart className="w-3.5 h-3.5 text-pink-400" />
              <span className="hidden lg:inline">{isEn ? 'Watchlist' : 'Tủ Phim'}</span>
              {mounted && favorites.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-pink-500/20 border border-pink-400/40 text-[10px] font-extrabold text-pink-200">
                  {favorites.length}
                </span>
              )}
            </Link>

            <Link
              href={switchHref}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold whitespace-nowrap transition flex-shrink-0"
              title={isEn ? 'Chuyển sang giao diện Tiếng Việt' : 'Switch to English Edition (/en)'}
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>{isEn ? 'VI' : 'EN'}</span>
            </Link>
          </nav>
        </div>
      </header>
      <GlobalSearchModal />
      <MovieRequestModal />
    </>
  );
}
