import { getCloudflareEnv } from '@/lib/cfEnv';
import { getHubsIndexAsync, getSitemapSlugsAsync } from '@/lib/r2Store';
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

  // 1. Stream trực tiếp file data/sitemap.xml đã biên dịch sẵn từ Cloudflare R2 (0.05ms CPU, triệt tiêu 100% lỗi 5xx khi Googlebot tải Sitemap!)
  if (R2_BUCKET) {
    try {
      const obj = await R2_BUCKET.get('data/sitemap.xml');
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

  // 2. Fallback siêu nhẹ không tạo hàng nghìn đối tượng Date()
  const baseUrl = 'https://daodaoreview.com';
  const nowDate = new Date().toISOString().slice(0, 10);
  const staticDate = '2026-12-01';
  const emitted = new Set<string>();

  const prioritySlugs = (Array.isArray(priorityWatchlistData) ? priorityWatchlistData : [])
    .filter((w) => w && w.active !== false && w.slug)
    .map((w) => w.slug)
    .reverse();

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `<url><loc>${baseUrl}/</loc><lastmod>${nowDate}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>`,
  ];

  for (const sl of prioritySlugs) {
    if (emitted.has(sl)) continue;
    emitted.add(sl);
    lines.push(
      `<url><loc>${escapeXml(`${baseUrl}/watch/${sl}`)}</loc><lastmod>${nowDate}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>`
    );
  }

  lines.push(
    `<url><loc>${baseUrl}/bo-phim</loc><lastmod>${nowDate}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`,
    `<url><loc>${baseUrl}/muc-luc</loc><lastmod>${nowDate}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`
  );

  for (const cat of CATEGORY_HUBS) {
    lines.push(
      `<url><loc>${baseUrl}/the-loai/${cat.slug}</loc><lastmod>${nowDate}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`
    );
  }

  const [hubs, items] = await Promise.all([getHubsIndexAsync(), getSitemapSlugsAsync()]);
  for (const hub of hubs.franchises || []) {
    if (hub?.hubSlug) {
      const hDate = String(hub.updatedAt || nowDate).slice(0, 10);
      lines.push(
        `<url><loc>${escapeXml(`${baseUrl}/bo-phim/${hub.hubSlug}`)}</loc><lastmod>${escapeXml(hDate)}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`
      );
    }
  }

  for (const item of items) {
    if (!item?.slug || emitted.has(item.slug)) continue;
    emitted.add(item.slug);
    const sDate = String(item.updatedAt || staticDate).slice(0, 10);
    lines.push(
      `<url><loc>${escapeXml(`${baseUrl}/watch/${item.slug}`)}</loc><lastmod>${escapeXml(sDate)}</lastmod><changefreq>weekly</changefreq><priority>0.85</priority></url>`
    );
  }

  for (const [p, prio] of [
    ['/about', '0.4'],
    ['/privacy-policy', '0.3'],
    ['/terms', '0.3'],
    ['/dmca', '0.3'],
    ['/contact', '0.4'],
  ]) {
    lines.push(
      `<url><loc>${baseUrl}${p}</loc><lastmod>${staticDate}</lastmod><changefreq>monthly</changefreq><priority>${prio}</priority></url>`
    );
  }

  lines.push('</urlset>');

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=600',
    },
  });
}
