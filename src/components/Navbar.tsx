'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Flame, Globe, Heart, Lightbulb, Sparkles } from 'lucide-react';
import MovieRequestModal, { openMovieRequestModal } from '@/components/MovieRequestModal';
import { EN_CATEGORY_HUBS, getEnCategoryByAnySlug } from '@/lib/enEditorial';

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

  // targetLang === 'vi'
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

  return (
    <>
      <header className="sticky top-0 z-50 bg-[#05010a]/75 backdrop-blur-xl border-b border-purple-900/40 text-slate-100 shadow-[0_4px_30px_rgba(168,85,247,0.15)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-4">
          {/* Logo */}
          <Link href={isEn ? '/en' : '/'} className="flex items-center gap-2.5 group flex-shrink-0">
            <div className="w-10 h-10 rounded-xl overflow-hidden shadow-[0_0_15px_rgba(168,85,247,0.6)] group-hover:scale-105 group-hover:shadow-[0_0_25px_rgba(6,182,212,0.8)] transition duration-300 border border-cyan-500/40 bg-slate-950 flex-shrink-0">
              <img src="/avatar.jpg" alt="Dao Dao Review Avatar" className="w-full h-full object-cover" />
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-purple-400 bg-clip-text text-transparent neon-text-purple">
                DaoDao<span className="text-white drop-shadow-md">Review</span>
              </span>
              <span className="block text-[10px] text-cyan-200/70 uppercase tracking-widest font-semibold">
                {isEn ? '3D Donghua & Lore Reviews' : '3D Anime & Truyện Hay'}
              </span>
            </div>
          </Link>

          {/* Quick SEO Pillar Navigation */}
          <nav className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto scrollbar-none">
            <Link
              href={isEn ? '/en/series' : '/bo-phim'}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/35 text-cyan-300 text-xs sm:text-sm font-bold whitespace-nowrap transition"
            >
              <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
              <span>{isEn ? 'Full Series' : 'Hệ Liệt Trọn Bộ'}</span>
            </Link>
            <Link
              href={isEn ? '/en/genre/3d-cultivation' : '/the-loai/tu-tien-3d'}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-900/25 hover:bg-purple-900/45 border border-purple-500/25 text-slate-200 hover:text-fuchsia-300 text-xs sm:text-sm font-semibold whitespace-nowrap transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-fuchsia-400" />
              <span>{isEn ? '3D Cultivation' : 'Tu Tiên 3D'}</span>
            </Link>
            <Link
              href={isEn ? '/en/genre/apocalypse-survival' : '/the-loai/mat-the-phao-dai-di-dong'}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-900/25 hover:bg-purple-900/45 border border-purple-500/25 text-slate-200 hover:text-amber-300 text-xs sm:text-sm font-semibold whitespace-nowrap transition"
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span>{isEn ? 'Apocalypse' : 'Mạt Thế'}</span>
            </Link>
            {!isEn && (
              <button
                type="button"
                onClick={() => openMovieRequestModal({ requestType: 'request_movie' })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs sm:text-sm font-bold whitespace-nowrap transition cursor-pointer"
                title="Yêu cầu phim mới hoặc báo tập mới"
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                <span>Yêu Cầu Phim</span>
              </button>
            )}
            <Link
              href="/favorites"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-pink-300 text-xs sm:text-sm font-semibold whitespace-nowrap transition"
              title={isEn ? 'Saved Watchlist' : 'Tủ Phim Yêu Thích'}
            >
              <Heart className="w-3.5 h-3.5 text-pink-400" />
              <span className="hidden lg:inline">{isEn ? 'Watchlist' : 'Tủ Phim'}</span>
            </Link>

            {/* Bilingual VI | EN Switcher */}
            <Link
              href={switchHref}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold whitespace-nowrap transition"
              title={isEn ? 'Chuyển sang giao diện Tiếng Việt' : 'Switch to English Edition (/en)'}
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>{isEn ? 'VI' : 'EN'}</span>
            </Link>
          </nav>
        </div>
      </header>
      <MovieRequestModal />
    </>
  );
}
