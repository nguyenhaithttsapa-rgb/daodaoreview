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
  /Googlebot|Mediapartners-Google|AdsBot-Google|Google-Display-Ads-Bot|Google-InspectionTool|GoogleOther|Google-Extended|Google-Read-Aloud|Storebot-Google|Google-Safety|bingbot|msnbot|MicrosoftPreview|adidxbot|OAI-SearchBot|ChatGPT-User|GPTBot|PerplexityBot|Perplexity-User|ClaudeBot|Claude-Web|anthropic-ai|Applebot|facebookexternalhit|Facebot|meta-externalagent|Twitterbot|TelegramBot|Slackbot|Discordbot|WhatsApp|coccocbot|DuckDuckBot|YandexBot|Linespider|Zalo/i;

// ASN chính chủ của Google, Microsoft/Bing, Apple, Meta, OpenAI (luôn cho phép 100%)
const TRUSTED_CRAWLER_ASNS = new Set([15169, 396982, 16550, 36040, 36384, 36385, 8075, 8068, 714, 32934]);

// ASN máy chủ VPS thuần túy hay bị thuê chạy botnet giả lập Mobile (đã loại trừ hoàn toàn Akamai/iCloud Private Relay & VPN cá nhân M247/Datacamp để không chặn nhầm Việt kiều)
const BARE_METAL_VPS_BOT_ASNS = new Set([
  24940, // Hetzner Online GmbH (Frankfurt / Falkenstein)
  51167, // Contabo GmbH (Frankfurt / Nuremberg)
  14061, // DigitalOcean, LLC (FRA1 / NYC / AMS / LON)
  16276, // OVH SAS
  20473, // The Constant Company / Vultr / Choopa
  12876, // Scaleway S.A.S.
  16509, // Amazon.com, Inc. (AWS eu-central-1 Frankfurt / us-east-1)
  14618, // Amazon.com, Inc.
  202425, // IP Volume
  49505, // Selectel
  53667, // FranTech / BuyVM
]);

// 26 quốc gia có đông cộng đồng người Việt sinh sống (cho phép điện thoại cài en-US/de-DE/ja-JP mở thẳng link từ iMessage/Zalo/Messenger mượt 100% không qua màn hình trung gian)
const VIET_DIASPORA_COUNTRIES = new Set([
  'US', 'CA', 'AU', 'NZ', 'JP', 'KR', 'TW', 'SG', 'MY', 'TH',
  'DE', 'FR', 'GB', 'CZ', 'PL', 'NL', 'SE', 'NO', 'DK', 'FI',
  'CH', 'AT', 'BE', 'IT', 'ES', 'RU',
]);

// Chặn ngay ở tầng Edge các trình duyệt headless & bot cào rác tốn quota Worker / gây nhiễu Analytics
const BLOCKED_SCRAPER_BOT_RE =
  /HeadlessChrome|PhantomJS|Playwright|Puppeteer|Selenium|Cypress|SlimerJS|Bytespider|PetalBot|SemrushBot|AhrefsBot|MJ12bot|DotBot|BLEXBot|DataForSeoBot|Barkrowler|SeekportBot|ZoominfoBot|Scrapy|python-requests|python-httpx|aiohttp|Go-http-client|Java\/|libwww-perl/i;

interface CfRequestProps {
  country?: string;
  city?: string;
  asn?: number;
  asOrganization?: string;
  botManagement?: { verifiedBot?: boolean };
}

function buildHumanTapGateHtml(): string {
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Xác nhận truy cập - Dao Dao Review</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#05010a;color:#e2e8f0;font-family:system-ui,-apple-system,sans-serif;padding:20px;text-align:center}.box{max-width:380px;padding:28px 24px;border-radius:16px;background:#0e0720;border:1px solid rgba(34,211,238,.3);box-shadow:0 0 30px rgba(34,211,238,.1)}h1{font-size:18px;margin:0 0 10px;color:#22d3ee}p{font-size:14px;color:#94a3b8;margin:0 0 20px;line-height:1.5}button{width:100%;padding:12px 18px;border:0;border-radius:10px;background:linear-gradient(90deg,#06b6d4,#9333ea);color:#fff;font-weight:700;font-size:15px;cursor:pointer}</style></head><body><div class="box"><h1>Dao Dao Review</h1><p>Chạm một lần bên dưới để tiếp tục xem phim trọn bộ.</p><button id="go" type="button">Tiếp tục xem phim</button></div><script>document.getElementById('go').addEventListener('click',function(e){if(!e.isTrusted)return;document.cookie='ddr_human=1; Path=/; Max-Age=2592000; SameSite=Lax; Secure';location.reload();});</script></body></html>`;
}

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

  const ua = req.headers.get('user-agent') || '';
  const cf = ((req as unknown as { cf?: CfRequestProps }).cf) || {};
  const asn = Number(cf.asn || 0);
  const asOrg = String(cf.asOrganization || '');
  const isVerifiedGoodBot =
    Boolean(cf.botManagement?.verifiedBot) ||
    VERIFIED_GOOD_BOT_RE.test(ua) ||
    TRUSTED_CRAWLER_ASNS.has(asn) ||
    /\b(?:Google|Microsoft|OpenAI|Anthropic|Apple|Facebook|Meta)\b/i.test(asOrg);

  // 1. Chặn ngay các scraper/headless bot rõ danh tính
  if (ua && !isVerifiedGoodBot && BLOCKED_SCRAPER_BOT_RE.test(ua)) {
    return new NextResponse('Forbidden', {
      status: 403,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
        'X-Robots-Tag': 'noindex',
      },
    });
  }

  // 2. Chặn dàn bot giả lập Mobile (ChromeMobile 147-155 / iOS & Android) bắn thẳng (Direct, không Referer, không ngôn ngữ tiếng Việt) từ nước ngoài (Frankfurt, US, EU, JP, IN...)
  if (!isVerifiedGoodBot && req.method === 'GET' && !url.pathname.startsWith('/api/')) {
    const country = (req.headers.get('cf-ipcountry') || cf.country || '').toUpperCase();
    const referer = req.headers.get('referer') || '';
    const acceptLang = req.headers.get('accept-language') || '';
    const hasHumanCookie = req.cookies.get('ddr_human')?.value === '1';
    const isMobileUa = /Mobile|Android|iPhone|iPad|CriOS/i.test(ua);
    const hasVietnameseLang = /\bvi\b/i.test(acceptLang);

    const isForeignDirectNonViMobile =
      Boolean(country) &&
      country !== 'VN' &&
      country !== 'XX' &&
      country !== 'T1' &&
      !referer &&
      !hasVietnameseLang &&
      isMobileUa &&
      !hasHumanCookie;

    if (isForeignDirectNonViMobile) {
      // Nếu IP xuất phát từ trạm máy chủ VPS thuần túy (Hetzner/Contabo/AWS Frankfurt, DigitalOcean, OVH...) mà giả danh điện thoại di động -> Chặn 403 ngay!
      const isBareMetalVpsOrg =
        BARE_METAL_VPS_BOT_ASNS.has(asn) ||
        /\b(?:Hetzner|Contabo|DigitalOcean|OVH|Vultr|Choopa|Scaleway|Amazon|Leaseweb|Clouvider|HostRoyale)\b/i.test(asOrg);

      if (isBareMetalVpsOrg) {
        return new NextResponse('Forbidden', {
          status: 403,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'private, no-store',
            'X-Robots-Tag': 'noindex',
          },
        });
      }

      // Việt kiều dùng mạng di động / Wi-Fi gia đình / iCloud Private Relay / VPN cá nhân tại 26 quốc gia hải ngoại -> Cho vào xem thẳng 100% không qua nút bấm phụ (đã có khóa e.isTrusted bảo vệ GA4)
      if (!VIET_DIASPORA_COUNTRIES.has(country) && url.pathname.startsWith('/watch/')) {
        return new NextResponse(buildHumanTapGateHtml(), {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'private, no-store',
            'X-Robots-Tag': 'noindex, nofollow',
          },
        });
      }
    }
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
