'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function SiteFooter() {
  const pathname = usePathname() || '/';
  const isEn = pathname === '/en' || pathname.startsWith('/en/');

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = isEn ? 'en' : 'vi';
    }
  }, [isEn]);

  if (isEn) {
    return (
      <footer className="border-t border-purple-900/50 bg-[#0a0514]/80 backdrop-blur py-8 text-center text-xs text-purple-300/70">
        <div className="max-w-7xl mx-auto px-4 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <p>
              © 2026 Dao Dao Review. Independent 3D Donghua, Xianxia &amp; Short Drama Editorial Review Portal.
            </p>
            <nav aria-label="Legal and Editorial Information" className="flex flex-wrap justify-center gap-4">
              <Link href="/en" className="hover:text-cyan-400 transition-colors">English Home</Link>
              <Link href="/en/series" className="hover:text-cyan-400 transition-colors">Series Directory</Link>
              <Link href="/en/about" className="hover:text-cyan-400 transition-colors">About &amp; Editorial Policy</Link>
              <Link href="/en/privacy-policy" className="hover:text-cyan-400 transition-colors">Privacy Policy</Link>
              <Link href="/en/terms" className="hover:text-cyan-400 transition-colors">Terms of Service</Link>
              <Link href="/en/dmca" className="hover:text-cyan-400 transition-colors">DMCA Copyright</Link>
              <Link href="/en/contact" className="hover:text-cyan-400 transition-colors">Contact</Link>
              <Link href="/" className="text-cyan-400 hover:text-cyan-300 font-semibold transition-colors">Tiếng Việt (VI)</Link>
            </nav>
          </div>
          <p className="text-[11px] text-slate-400/80 max-w-4xl mx-auto leading-relaxed">
            Disclaimer: Dao Dao Review publishes original English plot recaps, lore guides, and critical commentary alongside official embedded players from YouTube and Facebook. We do not host or store video files on our servers.
          </p>
        </div>
      </footer>
    );
  }

  return (
    <>
      <div
        data-ttv-deeplink="v2"
        className="mx-auto my-6 max-w-4xl px-5 py-3.5 rounded-2xl bg-[#0c0618]/90 border border-purple-800/45 text-xs sm:text-sm leading-relaxed text-slate-300 shadow-[0_0_20px_rgba(168,85,247,0.08)]"
      >
        🎮 <strong className="text-cyan-300">Chuyên mục Đối tác Công nghệ &amp; Cấu hình Giải trí 3D:</strong> Tham khảo thêm{' '}
        <a href="https://thuthuatviet.com/gaming-giai-tri/cach-tinh-cong-suat-nguon-psu-va-chong-nghen-co-chai-cpu-gpu/" target="_blank" rel="noopener" className="text-cyan-400 hover:text-cyan-300 font-semibold underline decoration-cyan-500/40">cách tính công suất nguồn PSU và kiểm tra nghẽn cổ chai PC</a> •{' '}
        <a href="https://thuthuatviet.com/gaming-giai-tri/huong-dan-toi-uu-card-onboard-intel-uhd-choi-game-khong-lag/" target="_blank" rel="noopener" className="text-cyan-400 hover:text-cyan-300 font-semibold underline decoration-cyan-500/40">cách tối ưu card onboard Intel UHD tăng 20–30 FPS không lag</a> •{' '}
        <a href="https://thuthuatviet.com/gaming-giai-tri/mot-so-meo-tang-fps-trong-khi-choi-game-tren-laptop/" target="_blank" rel="noopener" className="text-cyan-400 hover:text-cyan-300 font-semibold underline decoration-cyan-500/40">mẹo tăng FPS và giảm giật lag khi chơi game trên laptop</a> •{' '}
        <a href="https://thuthuatviet.com/gaming-giai-tri/uu-va-nhuoc-diem-cua-viec-choi-game-tren-trinh-gia-lap/" target="_blank" rel="noopener" className="text-cyan-400 hover:text-cyan-300 font-semibold underline decoration-cyan-500/40">kinh nghiệm chọn và tối ưu trình giả lập game trên PC</a> trên <strong className="text-slate-200">Thủ Thuật Việt</strong>.
      </div>
      <footer className="border-t border-purple-900/50 bg-[#0a0514]/80 backdrop-blur py-8 text-center text-xs text-purple-300/60">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 Dao Dao Review. Trang tổng hợp video nhúng trực tiếp từ các nền tảng mạng xã hội.</p>
          <nav aria-label="Thông tin pháp lý và liên hệ" className="flex flex-wrap justify-center gap-4">
            <Link href="/bang-xep-hang" className="text-amber-300/90 hover:text-amber-200 font-semibold transition-colors">Bảng xếp hạng 2026</Link>
            <Link href="/bo-phim" className="hover:text-cyan-400 transition-colors">Hệ liệt trọn bộ</Link>
            <Link href="/muc-luc" className="hover:text-cyan-400 transition-colors">Mục lục toàn kho phim</Link>
            <Link href="/about" className="hover:text-cyan-400 transition-colors">Giới thiệu &amp; Tiêu chuẩn biên tập</Link>
            <Link href="/privacy-policy" className="hover:text-cyan-400 transition-colors">Chính sách bảo mật</Link>
            <Link href="/terms" className="hover:text-cyan-400 transition-colors">Điều khoản</Link>
            <Link href="/dmca" className="hover:text-cyan-400 transition-colors">Bản quyền DMCA</Link>
            <Link href="/contact" className="hover:text-cyan-400 transition-colors">Liên hệ</Link>
            <Link href="/en" className="text-cyan-400 hover:text-cyan-300 font-semibold transition-colors">English (EN)</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
