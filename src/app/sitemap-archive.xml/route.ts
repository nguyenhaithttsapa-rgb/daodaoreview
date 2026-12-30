import { getCloudflareEnv } from '@/lib/cfEnv';
import { getSitemapSlugsAsync } from '@/lib/r2Store';

export const dynamic = 'force-dynamic';

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function GET() {
  const { R2_BUCKET } = getCloudflareEnv();

  if (R2_BUCKET) {
    try {
      const obj = await R2_BUCKET.get('data/sitemap-archive.xml');
      if (obj) {
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=300, s-maxage=600',
          },
        });
      }
    } catch {}
  }

  const baseUrl = 'https://daodaoreview.com';
  const staticDate = '2026-12-01';
  const items = await getSitemapSlugsAsync();
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...items.slice(0, 4000).map((it) => {
      const d = String(it.updatedAt || staticDate).slice(0, 10);
      return `<url><loc>${escapeXml(`${baseUrl}/watch/${it.slug}`)}</loc><lastmod>${escapeXml(d)}</lastmod><changefreq>weekly</changefreq><priority>0.80</priority></url>`;
    }),
    '</urlset>',
  ];

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=600',
    },
  });
}
