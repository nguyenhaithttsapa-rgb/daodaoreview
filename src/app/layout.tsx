import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Script from "next/script";


const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://daodaoreview.com'),
  title: "Dao Dao Review - Chuyên Trang Review, Tóm Tắt & Phân Tích Phim Hoạt Hình 3D",
  description: "Chuyên trang review, tóm tắt cốt truyện và phân tích chuyên sâu hoạt hình 3D tiên hiệp, huyền huyễn, anime và phim ngắn đặc sắc với hệ thống mục lục đầy đủ theo mùa.",
  keywords: ["Dao Dao Review", "daodaoreview", "hoạt hình 3D", "tu tiên", "anime", "truyện tranh", "review phim", "tóm tắt phim", "đấu phá thương khung", "phàm nhân tu tiên"],
  authors: [{ name: "Dao Dao Review" }],
  creator: "Dao Dao Review",
  openGraph: {
    title: "Dao Dao Review - Chuyên Trang Review, Tóm Tắt & Phân Tích Phim Hoạt Hình 3D",
    description: "Khám phá kho bài review, tóm tắt cốt truyện và phân tích hệ liệt hoạt hình 3D tiên hiệp, phim ngắn đặc sắc được biên mục khoa học.",
    url: "https://daodaoreview.com",
    siteName: "Dao Dao Review",
    images: [
      {
        url: "https://daodaoreview.com/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Dao Dao Review - Thế Giới Review Phim Hoạt Hình 3D & Truyện Tranh Đỉnh Cao",
      },
    ],
    locale: "vi_VN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Dao Dao Review - Chuyên Trang Review, Tóm Tắt & Phân Tích Phim Hoạt Hình 3D",
    description: "Chuyên trang review, tóm tắt cốt truyện và phân tích hoạt hình 3D tiên hiệp & phim ngắn đặc sắc.",
    images: ["https://daodaoreview.com/og-image.jpg"],
  },
  alternates: {
    // Next.js tự động xuất <link rel="canonical" href="https://daodaoreview.com/"> ở trang chủ và cho phép trang con /watch/[slug] ghi đè canonical riêng
    canonical: 'https://daodaoreview.com/',
    types: {
      'application/rss+xml': 'https://daodaoreview.com/feed.xml',
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/avatar.jpg", sizes: "512x512", type: "image/jpeg" }
    ],
    apple: "/apple-touch-icon.png",
  },
  other: {
    'msvalidate.01': '5D1A03A3348433D435E89B34514DE8F0',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Bảo tồn chuẩn SEO cốt lõi: <link rel="canonical" href="https://daodaoreview.com/"> (qua metadata.alternates.canonical) và <meta name="robots" content="index, follow, max-image-preview:large">
  return (
    <html
      lang="vi"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased dark`}
    >
      <head>
        <meta name="robots" content="index, follow, max-image-preview:large" />
      </head>
      <body className="min-h-full flex flex-col bg-[#05010a] text-slate-100 font-sans selection:bg-cyan-500 selection:text-white relative overflow-x-hidden">
        {/* Google Analytics (lọc headless bot & chỉ nạp gtag.js khi là người dùng Việt Nam / có Referer / có tương tác thật e.isTrusted) */}
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            (function(){
              var ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
              var isBot = (typeof navigator !== 'undefined' && navigator.webdriver === true) ||
                /HeadlessChrome|PhantomJS|Playwright|Puppeteer|Selenium|Cypress|Bytespider|PetalBot|SemrushBot|AhrefsBot|MJ12bot|DotBot|BLEXBot|bot|crawler|spider|Preview/i.test(ua) ||
                (window.outerWidth === 0 && window.outerHeight === 0);
              if (isBot) {
                window['ga-disable-G-HYVH98WXZN'] = true;
                return;
              }
              window.dataLayer = window.dataLayer || [];
              window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};

              var langs = (navigator.languages ? navigator.languages.join(',') : (navigator.language || '')).toLowerCase();
              var tz = '';
              try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch(e) {}
              var hasRef = Boolean(document.referrer);
              var hasVi = langs.indexOf('vi') !== -1 || tz === 'Asia/Saigon' || tz === 'Asia/Ho_Chi_Minh' || tz === 'Asia/Bangkok';
              var hasHumanCookie = document.cookie.indexOf('ddr_human=1') !== -1;

              function bootGa() {
                if (window.__ddrGaBooted) return;
                window.__ddrGaBooted = true;
                window.__ddrGaHold = false;
                var s = document.createElement('script');
                s.async = true;
                s.src = 'https://www.googletagmanager.com/gtag/js?id=G-HYVH98WXZN';
                document.head.appendChild(s);
                window.gtag('js', new Date());
                window.gtag('config', 'G-HYVH98WXZN');
              }

              if (hasVi || hasRef || hasHumanCookie) {
                bootGa();
              } else {
                // Phiên Direct từ múi giờ/ngôn ngữ ngoại quốc (vd: Frankfurt datacenter anti-detect bot): chỉ tải gtag.js khi có thao tác chạm/cuộn/click thật (e.isTrusted)
                window.__ddrGaHold = true;
                var events = ['pointerdown', 'touchstart', 'keydown', 'wheel'];
                var onHuman = function(e) {
                  if (!e || e.isTrusted !== true) return;
                  for (var i = 0; i < events.length; i++) window.removeEventListener(events[i], onHuman);
                  bootGa();
                };
                for (var j = 0; j < events.length; j++) window.addEventListener(events[j], onHuman, { passive: true });
              }
            })();
          `}
        </Script>

        {/* Hieu ung May mu / Neon Fog */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-[-1]">
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-purple-600/20 rounded-full blur-[120px] animate-drift"></div>
          <div className="absolute top-[30%] right-[-10%] w-[40%] h-[60%] bg-cyan-600/20 rounded-full blur-[150px] animate-drift-slow"></div>
          <div className="absolute bottom-[-20%] left-[20%] w-[60%] h-[50%] bg-fuchsia-600/20 rounded-full blur-[140px] animate-drift-slower"></div>
        </div>

        <div className="relative z-0 flex flex-col min-h-screen">
          <Navbar />
          <main className="flex-1">{children}</main>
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
                <Link href="/bo-phim" className="hover:text-cyan-400 transition-colors">Hệ liệt trọn bộ</Link>
                <Link href="/muc-luc" className="hover:text-cyan-400 transition-colors">Mục lục toàn kho phim</Link>
                <Link href="/about" className="hover:text-cyan-400 transition-colors">Giới thiệu</Link>
                <Link href="/privacy-policy" className="hover:text-cyan-400 transition-colors">Chính sách bảo mật</Link>
                <Link href="/terms" className="hover:text-cyan-400 transition-colors">Điều khoản</Link>
                <Link href="/dmca" className="hover:text-cyan-400 transition-colors">Bản quyền DMCA</Link>
                <Link href="/contact" className="hover:text-cyan-400 transition-colors">Liên hệ</Link>
              </nav>
            </div>
          </footer>
        </div>
      </body>
    </html>
  );
}
