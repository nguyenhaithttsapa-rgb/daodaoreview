import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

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

  if (
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/api/bot-control') ||
    url.pathname.startsWith('/api/batch-import') ||
    url.pathname.startsWith('/api/cleaner-bot') ||
    url.pathname.startsWith('/api/reel-crawler')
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
