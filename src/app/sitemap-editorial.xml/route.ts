import { getCloudflareEnv } from '@/lib/cfEnv';
import { getHubsIndexAsync } from '@/lib/r2Store';
import { CATEGORY_HUBS } from '@/lib/hubConfig';
import priorityWatchlistData from '@/data/priority_watchlist.json';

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
      const obj = await R2_BUCKET.get('data/sitemap-editorial.xml');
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
  const nowDate = new Date().toISOString().slice(0, 10);
  const hubs = await getHubsIndexAsync();
  const prioritySlugs = (Array.isArray(priorityWatchlistData) ? priorityWatchlistData : [])
    .filter((w) => w && w.active !== false && w.slug)
    .map((w) => w.slug);

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `<url><loc>${baseUrl}/</loc><lastmod>${nowDate}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>`,
    `<url><loc>${baseUrl}/bang-xep-hang</loc><lastmod>${nowDate}</lastmod><changefreq>daily</changefreq><priority>0.98</priority></url>`,
    `<url><loc>${baseUrl}/bo-phim</loc><lastmod>${nowDate}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`,
    `<url><loc>${baseUrl}/muc-luc</loc><lastmod>${nowDate}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`,
    ...CATEGORY_HUBS.map(
      (c) =>
        `<url><loc>${baseUrl}/the-loai/${c.slug}</loc><lastmod>${nowDate}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`
    ),
    ...(hubs.franchises || []).map(
      (h) =>
        `<url><loc>${escapeXml(`${baseUrl}/bo-phim/${h.hubSlug}`)}</loc><lastmod>${nowDate}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`
    ),
    ...prioritySlugs.map(
      (sl) =>
        `<url><loc>${escapeXml(`${baseUrl}/watch/${sl}`)}</loc><lastmod>${nowDate}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>`
    ),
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
