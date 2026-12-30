import type { Metadata } from "next";
import Link from "next/link";
import { Be_Vietnam_Pro, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
import MobileBottomNav from "@/components/MobileBottomNav";
import Script from "next/script";


const beVietnamPro = Be_Vietnam_Pro({
  variable: "--font-geist-sans",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL('https://daodaoreview.com'),
  title: "Dao Dao Review - Tóm Tắt & Phân Tích Phim Hoạt Hình 3D",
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
    // Next.js tự động xuất <link rel="canonical" href="https://daodaoreview.com/"> ở trang chủ và cho phép trang con /watch/[slug] hoặc /en ghi đè canonical riêng
    canonical: 'https://daodaoreview.com/',
    languages: {
      'vi-VN': 'https://daodaoreview.com/',
      'en': 'https://daodaoreview.com/en',
      'x-default': 'https://daodaoreview.com/',
    },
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
      className={`${beVietnamPro.variable} ${geistMono.variable} h-full antialiased dark scroll-smooth`}
    >
      <head>
        <meta name="robots" content="index, follow, max-image-preview:large" />
      </head>
      <body className="min-h-full flex flex-col bg-[#05010a] text-slate-100 font-sans selection:bg-cyan-500 selection:text-white relative overflow-x-hidden">
        {/* Google Analytics GA4 (bảo toàn 100% khách thật trên Android WebView Facebook/Zalo/Messenger & khách quốc tế /en, chỉ chặn đúng trình duyệt tự động webdriver/headless bot) */}
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            (function(){
              var ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
              var isZeroViewport = (window.outerWidth === 0 && window.outerHeight === 0) && (window.innerWidth === 0 && window.innerHeight === 0);
              var isBot = (typeof navigator !== 'undefined' && navigator.webdriver === true) ||
                /\\b(?:HeadlessChrome|PhantomJS|Playwright|Puppeteer|Selenium|Cypress|SlimerJS|Bytespider|PetalBot|SemrushBot|AhrefsBot|MJ12bot|DotBot|BLEXBot|Googlebot|bingbot|YandexBot|Applebot|DuckDuckBot|AdsBot-Google|Mediapartners-Google|Google-InspectionTool)\\b/i.test(ua) ||
                isZeroViewport;
              if (isBot) {
                window['ga-disable-G-HYVH98WXZN'] = true;
                return;
              }
              if (window.__ddrGaBooted) return;
              window.__ddrGaBooted = true;
              window.dataLayer = window.dataLayer || [];
              window.gtag = window.gtag || function(){window.dataLayer.push(arguments);};
              var s = document.createElement('script');
              s.async = true;
              s.src = 'https://www.googletagmanager.com/gtag/js?id=G-HYVH98WXZN';
              document.head.appendChild(s);
              window.gtag('js', new Date());
              window.gtag('config', 'G-HYVH98WXZN', {
                page_path: window.location.pathname + window.location.search
              });
            })();
          `}
        </Script>

        {/* Ánh sáng nền Cinema Ambient siêu nhẹ GPU (0 repaint khi phát video dài trên Mobile) */}
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none z-[-1] bg-[radial-gradient(ellipse_75%_50%_at_15%_0%,rgba(147,51,234,0.16),transparent_65%),radial-gradient(ellipse_60%_50%_at_88%_25%,rgba(6,182,212,0.13),transparent_65%),radial-gradient(ellipse_70%_45%_at_50%_100%,rgba(217,70,239,0.10),transparent_70%)]"
        />

        <div className="relative z-0 flex flex-col min-h-screen pb-16 md:pb-0">
          <Navbar />
          <main id="main-content" className="flex-1">{children}</main>
          <SiteFooter />
          <MobileBottomNav />
        </div>
      </body>
    </html>
  );
}
