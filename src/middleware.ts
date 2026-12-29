import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const PROTECTED_API_PREFIXES = [
  '/api/bot-control',
  '/api/batch-import',
  '/api/cleaner-bot',
  '/api/adsense-coverage',
  '/api/reel-crawler',
  '/api/auto-search-crawl',
  '/api/delete-series',
  '/api/delete-episode',
  '/api/approve-reels',
  '/api/episodes',
];

// Whitelist tuyệt đối 100% các bot tìm kiếm, quảng cáo AdSense, AI Search & mạng xã hội hợp lệ
const VERIFIED_GOOD_BOT_RE =
  /Googlebot|Mediapartners-Google|AdsBot-Google|Google-Display-Ads-Bot|Google-InspectionTool|GoogleOther|Google-Extended|Google-Read-Aloud|Storebot-Google|Google-Safety|bingbot|msnbot|BingPreview|MicrosoftPreview|adidxbot|IndexNow|OAI-SearchBot|ChatGPT-User|GPTBot|PerplexityBot|Perplexity-User|ClaudeBot|Claude-Web|anthropic-ai|Applebot|facebookexternalhit|Facebot|meta-externalagent|Twitterbot|TelegramBot|Slackbot|Discordbot|WhatsApp|coccocbot|DuckDuckBot|YandexBot|Linespider|Zalo/i;

// ASN máy chủ VPS / Cloud Datacenter thuần túy hay bị thuê chạy botnet giả lập trình duyệt (đã loại trừ hoàn toàn iCloud Private Relay & ISP dân cư để không bao giờ chặn nhầm Việt kiều)
const BARE_METAL_VPS_BOT_ASNS = new Set([
  24940, // Hetzner Online GmbH (Frankfurt / Falkenstein / Nuremberg)
  51167, // Contabo GmbH (Frankfurt / Nuremberg)
  14061, // DigitalOcean, LLC (FRA1 / NYC / AMS / LON)
  16276, // OVH SAS
  20473, // The Constant Company / Vultr / Choopa
  12876, // Scaleway S.A.S.
  16509, // Amazon.com, Inc. (AWS eu-central-1 Frankfurt / us-east-1)
  14618, // Amazon.com, Inc.
  396982, // Google Cloud Platform (GCP customer VMs - Googlebot thật dùng ASN 15169 + UA Googlebot)
  8075, // Microsoft Azure customer VMs (Bingbot thật luôn có cf.client.bot / UA bingbot)
  31898, // Oracle Cloud Infrastructure
  45102, // Alibaba Cloud
  132203, // Tencent Cloud
  197540, // netcup GmbH (Germany VPS)
  8560, // IONOS SE (Germany VPS)
  63949, // Akamai Connected Cloud / Linode VPS
  202425, // IP Volume
  49505, // Selectel
  53667, // FranTech / BuyVM
]);

// 26 quốc gia có đông cộng đồng người Việt sinh sống (cho phép điện thoại cài en-US/de-DE/ja-JP mở thẳng link từ iMessage/Zalo/Messenger mượt 100% không qua màn hình trung gian)
const VIET_DIASPORA_COUNTRIES = new Set([
  'US', 'CA', 'AU', 'NZ', 'JP', 'KR', 'TW', 'SG', 'MY', 'TH',
  'DE', 'FR', 'GB', 'IE', 'IN', 'PH', 'ID', 'CZ', 'PL', 'NL', 'SE', 'NO', 'DK', 'FI',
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
  const hostOnly = host.split(':')[0];
  const isProdDomain = hostOnly === 'daodaoreview.com' || hostOnly === 'www.daodaoreview.com';
  const xfp = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  const cfVisitor = req.headers.get('cf-visitor') || '';
  const isPlainHttp =
    xfp === 'http' ||
    /"scheme"\s*:\s*"http"/i.test(cfVisitor) ||
    (!xfp && !cfVisitor && url.protocol === 'http:');

  // Chuyển hướng 301 vĩnh viễn http:// -> https:// và www.daodaoreview.com -> daodaoreview.com (1 bước duy nhất, tránh trùng lặp SEO trên Bing & Google)
  if (isProdDomain && (hostOnly === 'www.daodaoreview.com' || isPlainHttp)) {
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
  // Chỉ xác thực Good Bot khi Cloudflare xác nhận chữ ký bot thật (verifiedBot) hoặc User-Agent khai báo đúng chuẩn bot chính thống (Googlebot, AdsBot-Google, Mediapartners-Google, Bingbot, Facebook...).
  // Tuyệt đối KHÔNG miễn trừ theo tên tập đoàn Cloud (Google Cloud / Microsoft Azure) khi mang User-Agent Chrome người thường để chặn triệt để bot thuê VPS GCP/Azure Frankfurt!
  const isVerifiedGoodBot =
    Boolean(cf.botManagement?.verifiedBot) ||
    VERIFIED_GOOD_BOT_RE.test(ua);

  // 0. Trả ngay 410 Gone cho các link clip ngắn cổ /watch/film-<số> đã xóa vĩnh viễn (trừ 5 bộ còn sống trong CSDL) và 15 link rác phi-phim (Toán học / Podcast / Xin follow rỗng) để Googlebot ngừng quét ngay lập tức
  const PURGED_NON_MOVIE_SLUGS = new Set([
    'industry-insight-founder-zodiac-ii-media-va-trai-ngot-den-tu-su-dung-c-1971',
    'toan-thuc-te-phong-toa-de-hoc-ki-i-cac-so-ngoc-huyen-lb-math-full-tron-1908',
    'phim-hay-cho-em-xin-1-1-follow-nhe-full-tron-bo-7-57-12-2867',
    'phim-hay-cho-em-xin-1-1-follow-nhe-em-cam-on-a-pham-nhan-tu-tien-tu-ta-0760',
    '7-3-trieu-luot-xem-3-6k-cam-xuc-toan-11-2k9-cong-thuc-luong-giac-tai-l-6841',
    'full-tap-8-re-loi-podcast-tu-giang-vien-dai-hoc-den-freelancer-va-mc-s-0539',
    'phim-hay-cho-em-xin-1-1-follow-nhe-em-cam-on-a-pham-nhan-tu-tien-tu-ta-4659',
    '2-2-trieu-luot-xem-79k-cam-xuc-learn-english-quickly-and-easily-slow-e-0634',
    'phim-hay-cho-em-xin-1-1-follow-nhe-em-cam-on-a-pham-nhan-tu-tien-tu-ta-0341',
    'phim-hay-cho-em-xin-1-1-follow-nhe-em-cam-on-a-pham-nhan-tu-tien-tu-ta-8858',
    'phim-hay-cho-em-xin-1-1-follow-nhe-em-cam-on-a-pham-nhan-tu-tien-tu-ta-9160',
    '1-9-trieu-luot-xem-2-3k-cam-xuc-nen-tang-toan-10-menh-de-tai-lieu-bit--9205',
    'full-tap-re-loi-podcast-hoc-xong-mot-nganh-di-thuc-tap-roi-nhan-ra-day-8271',
    '6-3-trieu-luot-xem-15k-cam-xuc-2k9-su-dong-bien-nghich-bien-cua-ham-so-4195',
    'tron-bo-phim-full-hd-thuyet-minh-phim-hay-moi-ngay-cho-moi-nha-xem-tai-5348',
    'quan-ly-wifi-tu-xa-gia-re-tang-toc-wifi-tenda-ac1200-ac5-bang-tang-kep-3779',
    'bo-tong-do-cat-toc-cao-cap-jichen-jc-0817-tang-kem-7-mon-hoac-9-mon-1--5611',
    'may-phun-son-pt-795-nhieu-anh-em-nganh-son-co-inbox-cho-anh-hung-phat--1329',
    'xem-tron-bo-tap-mp4-hope-quinn-full-tron-bo-1-12-43-4017',
    'xem-tron-bo-tap-mp4-hope-quinn-full-tron-bo-1-12-43-9757',
    'xem-tron-bo-tap-mp4-jackie-west-full-tron-bo-1-12-43-8442',
    'xem-tron-bo-tap-mp4-jeremiah-bates-full-tron-bo-1-12-43-1805',
    'xem-tron-bo-tap-mp4-garrett-malone-full-tron-bo-1-12-43-3006',
    'xem-tron-bo-tap-mp4-eileen-rios-full-tron-bo-1-12-43-8432',
    'xem-tron-bo-tap-mp4-action-reviews-guild-full-tron-bo-1-12-43-4378',
    'xem-tron-bo-tap-mp4-eva-jacobs-full-tron-bo-1-12-43-8619',
    'xem-tron-bo-tap-mp4-juanita-mcbride-full-tron-bo-1-12-43-2458',
  ]);
  const watchSlugMatch = url.pathname.match(/^\/(?:en\/)?watch\/([^/]+)\/?$/i);
  if (watchSlugMatch && PURGED_NON_MOVIE_SLUGS.has(watchSlugMatch[1].toLowerCase())) {
    return new NextResponse('Gone', {
      status: 410,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
        'X-Robots-Tag': 'noindex',
      },
    });
  }

  const legacyFilmMatch = url.pathname.match(/^\/watch\/(film-\d+)\/?$/i);
  if (legacyFilmMatch) {
    const ACTIVE_LEGACY_FILM_SLUGS = new Set([
      'film-1568069311608466',
      'film-1051368957321085',
      'film-1784887255860765',
      'film-1340191608218929',
      'film-1702947444364988',
    ]);
    if (!ACTIVE_LEGACY_FILM_SLUGS.has(legacyFilmMatch[1].toLowerCase())) {
      return new NextResponse('Gone', {
        status: 410,
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'public, max-age=86400',
          'X-Robots-Tag': 'noindex',
        },
      });
    }
  }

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

  // 2. Chặn dàn bot thuê VPS / Cloud Datacenter nước ngoài (Frankfurt DE, Ashburn US, SG...) giả lập trình duyệt (cả Desktop lẫn Mobile) bắn thẳng không Referer, không tiếng Việt
  if (!isVerifiedGoodBot && req.method === 'GET' && !url.pathname.startsWith('/api/')) {
    const country = (req.headers.get('cf-ipcountry') || cf.country || '').toUpperCase();
    const referer = req.headers.get('referer') || '';
    const acceptLang = req.headers.get('accept-language') || '';
    const hasHumanCookie = req.cookies.get('ddr_human')?.value === '1';
    const isMobileUa = /Mobile|Android|iPhone|iPad|CriOS/i.test(ua);
    const hasVietnameseLang = /\bvi\b/i.test(acceptLang);

    const isForeignDirectNonVi =
      Boolean(country) &&
      country !== 'VN' &&
      country !== 'XX' &&
      country !== 'T1' &&
      !referer &&
      !hasVietnameseLang &&
      !hasHumanCookie;

    if (isForeignDirectNonVi) {
      // Cả Desktop lẫn Mobile: nếu xuất phát từ trạm máy chủ VPS/Cloud thuần túy (Hetzner, Contabo, AWS, GCP, Azure, Netcup, IONOS, DigitalOcean, OVH...) -> Chặn 403 ngay!
      const isBareMetalVpsOrg =
        BARE_METAL_VPS_BOT_ASNS.has(asn) ||
        /\b(?:Hetzner|Contabo|DigitalOcean|OVH|Vultr|Choopa|Scaleway|Amazon|Google\s*Cloud|Microsoft\s*Corporation|Azure|Oracle|Alibaba|Tencent|netcup|IONOS|Linode|Leaseweb|Clouvider|HostRoyale|Datacamp|M247)\b/i.test(
          asOrg
        );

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

      // Việt kiều dùng mạng di động / Wi-Fi gia đình thật (Deutsche Telekom, Vodafone, Comcast, AT&T, SoftBank, KT...) tại 26 quốc gia hải ngoại -> Cho vào xem thẳng 100%!
      if (isMobileUa && !VIET_DIASPORA_COUNTRIES.has(country) && url.pathname.startsWith('/watch/')) {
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
  const isAdminManageMovieRequests =
    url.pathname.startsWith('/api/movie-requests') && req.method !== 'POST';

  if (
    url.pathname.startsWith('/admin') ||
    isAdminWriteOnSeries ||
    isAdminManageMovieRequests ||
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
