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
