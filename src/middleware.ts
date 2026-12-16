import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PROTECTED_API_PREFIXES = [
  '/api/bot-control',
  '/api/batch-import',
  '/api/cleaner-bot',
  '/api/reel-crawler',
  '/api/auto-search-crawl',
  '/api/delete-series',
  '/api/delete-episode',
  '/api/approve-reels',
  '/api/episodes',
];

// Whitelist tuyệt đối 100% các bot tìm kiếm, quảng cáo AdSense, AI Search & mạng xã hội hợp lệ
const VERIFIED_GOOD_BOT_RE =
  /Googlebot|Mediapartners-Google|AdsBot-Google|Google-Display-Ads-Bot|Google-InspectionTool|GoogleOther|Google-Extended|Google-Read-Aloud|Storebot-Google|bingbot|msnbot|MicrosoftPreview|adidxbot|OAI-SearchBot|ChatGPT-User|GPTBot|PerplexityBot|Perplexity-User|ClaudeBot|Claude-Web|anthropic-ai|Applebot|facebookexternalhit|Facebot|meta-externalagent|Twitterbot|TelegramBot|Slackbot|Discordbot|WhatsApp|coccocbot|DuckDuckBot|YandexBot|Linespider|Zalo/i;

// Chặn ngay ở tầng Edge các trình duyệt headless & bot cào rác tốn quota Worker / gây nhiễu Analytics
const BLOCKED_SCRAPER_BOT_RE =
  /HeadlessChrome|PhantomJS|Playwright|Puppeteer|Selenium|Cypress|SlimerJS|Bytespider|PetalBot|SemrushBot|AhrefsBot|MJ12bot|DotBot|BLEXBot|DataForSeoBot|Barkrowler|SeekportBot|ZoominfoBot|Scrapy|python-requests|python-httpx|aiohttp|Go-http-client|Java\/|libwww-perl/i;

export function middleware(req: NextRequest) {
  const url = req.nextUrl;
  const host = (req.headers.get('host') || url.hostname || '').toLowerCase();

  // Chuyển hướng 301 vĩnh viễn www.daodaoreview.com -> daodaoreview.com để tránh trùng lặp SEO
  if (host === 'www.daodaoreview.com' || host.startsWith('www.daodaoreview.com:')) {
    const redirectUrl = new URL(req.url);
    redirectUrl.protocol = 'https:';
    redirectUrl.hostname = 'daodaoreview.com';
    redirectUrl.port = '';
    return NextResponse.redirect(redirectUrl, 301);
  }

  // Lọc bot cào rác & headless scraper (luôn ưu tiên whitelist Google/AdSense/Bing/ChatGPT/Cốc Cốc trước)
  const ua = req.headers.get('user-agent') || '';
  if (ua && !VERIFIED_GOOD_BOT_RE.test(ua) && BLOCKED_SCRAPER_BOT_RE.test(ua)) {
    return new NextResponse('Forbidden', {
      status: 403,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
        'X-Robots-Tag': 'noindex',
      },
    });
  }

  const isAdminWriteOnSeries =
    url.pathname.startsWith('/api/series') && req.method !== 'GET';

  if (
    url.pathname.startsWith('/admin') ||
    isAdminWriteOnSeries ||
    PROTECTED_API_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
  ) {
    const basicAuth = req.headers.get('authorization');

    if (basicAuth) {
      const authValue = basicAuth.split(' ')[1];
      const [user, pwd] = atob(authValue).split(':');

      if (user === 'admin' && pwd === 'daodao888') {
        return NextResponse.next();
      }
    }

    return new NextResponse('Auth required', {
      status: 401,
      headers: {
        'WWW-Authenticate': 'Basic realm="Secure Area"',
      },
    });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
