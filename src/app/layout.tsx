import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import SiteFooter from "@/components/SiteFooter";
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
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased dark`}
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

        {/* Hieu ung May mu / Neon Fog */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-[-1]">
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-purple-600/20 rounded-full blur-[120px] animate-drift"></div>
          <div className="absolute top-[30%] right-[-10%] w-[40%] h-[60%] bg-cyan-600/20 rounded-full blur-[150px] animate-drift-slow"></div>
          <div className="absolute bottom-[-20%] left-[20%] w-[60%] h-[50%] bg-fuchsia-600/20 rounded-full blur-[140px] animate-drift-slower"></div>
        </div>

        <div className="relative z-0 flex flex-col min-h-screen">
          <Navbar />
          <main className="flex-1">{children}</main>
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
