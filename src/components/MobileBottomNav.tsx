'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUp, BookOpen, Clock, Heart, Home, Search } from 'lucide-react';
import { openGlobalSearchModal } from '@/components/GlobalSearchModal';
import { useUserLibrary } from '@/hooks/useUserLibrary';

export default function MobileBottomNav() {
  const pathname = usePathname() || '/';
  const isEn = pathname === '/en' || pathname.startsWith('/en/');
  const { favorites, history, mounted } = useUserLibrary();
  const [showTopBtn, setShowTopBtn] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowTopBtn(window.scrollY > 750);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (pathname.startsWith('/admin')) return null;

  const homeHref = isEn ? '/en' : '/';
  const seriesHref = isEn ? '/en/series' : '/bo-phim';
  const isHomeActive = pathname === '/' || pathname === '/en';
  const isSeriesActive =
    pathname === '/bo-phim' ||
    pathname.startsWith('/bo-phim/') ||
    pathname === '/en/series' ||
    pathname === '/muc-luc';
  const isHistoryActive = pathname === '/history';
  const isFavActive = pathname === '/favorites';

  return (
    <>
      {/* Nút cuộn nhanh lên đầu trang (Floating Back-to-Top gọn gàng cho cả Mobile & Desktop) */}
      {showTopBtn && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label={isEn ? 'Back to top' : 'Cuộn lên đầu trang'}
          className="fixed right-3.5 bottom-20 md:bottom-6 md:right-6 z-40 w-10 h-10 rounded-2xl bg-[#0f0822]/90 hover:bg-cyan-950 border border-cyan-400/45 text-cyan-300 shadow-[0_6px_24px_rgba(0,0,0,0.65),0_0_15px_rgba(6,182,212,0.25)] flex items-center justify-center transition active:scale-95 cursor-pointer backdrop-blur-md"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      {/* Thanh điều hướng đáy 1 ngón cái chuẩn App Streaming hiện đại trên Mobile (< 768px) */}
      <nav
        aria-label={isEn ? 'Mobile Bottom Navigation' : 'Thanh điều hướng nhanh trên điện thoại'}
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#070312]/92 backdrop-blur-xl border-t border-purple-800/45 shadow-[0_-6px_25px_rgba(0,0,0,0.7)] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-14 max-w-md mx-auto px-1">
          <Link
            href={homeHref}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition ${
              isHomeActive ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Home className={`w-4 h-4 ${isHomeActive ? 'text-cyan-400' : ''}`} />
            <span>{isEn ? 'Home' : 'Trang chủ'}</span>
          </Link>

          <button
            type="button"
            onClick={() => openGlobalSearchModal()}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-slate-300 hover:text-cyan-300 transition cursor-pointer"
          >
            <div className="w-7 h-7 rounded-xl bg-gradient-to-tr from-cyan-600/30 to-purple-600/30 border border-cyan-400/40 flex items-center justify-center">
              <Search className="w-3.5 h-3.5 text-cyan-300" />
            </div>
            <span className="text-cyan-200">{isEn ? 'Search' : 'Tìm phim'}</span>
          </button>

          <Link
            href={seriesHref}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition ${
              isSeriesActive ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BookOpen className={`w-4 h-4 ${isSeriesActive ? 'text-cyan-400' : ''}`} />
            <span>{isEn ? 'Series' : 'Hệ liệt'}</span>
          </Link>

          <Link
            href="/history"
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition ${
              isHistoryActive ? 'text-fuchsia-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className="relative">
              <Clock className={`w-4 h-4 ${isHistoryActive ? 'text-fuchsia-400' : ''}`} />
              {mounted && history.length > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[14px] h-3.5 px-1 rounded-full bg-cyan-500 text-[9px] font-black text-slate-950 flex items-center justify-center">
                  {history.length > 99 ? '99+' : history.length}
                </span>
              )}
            </div>
            <span>{isEn ? 'History' : 'Đang xem'}</span>
          </Link>

          <Link
            href="/favorites"
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition ${
              isFavActive ? 'text-pink-300' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <div className="relative">
              <Heart className={`w-4 h-4 ${isFavActive ? 'text-pink-400 fill-pink-400' : ''}`} />
              {mounted && favorites.length > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[14px] h-3.5 px-1 rounded-full bg-pink-500 text-[9px] font-black text-white flex items-center justify-center">
                  {favorites.length > 99 ? '99+' : favorites.length}
                </span>
              )}
            </div>
            <span>{isEn ? 'Saved' : 'Tủ phim'}</span>
          </Link>
        </div>
      </nav>
    </>
  );
}
