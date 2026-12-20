import { getHomeDataAsync } from '@/lib/r2Store';
import { Series } from '@/types/video';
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
  const baseUrl = 'https://daodaoreview.com';
  const now = new Date();
  const homeData = await getHomeDataAsync();
  const initialSeries = Array.isArray(homeData.initialSeries) ? homeData.initialSeries : [];

  const bySlug = new Map<string, Series>();
  for (const s of initialSeries) {
    if (s && s.slug && !bySlug.has(s.slug)) bySlug.set(s.slug, s);
  }

  const priorityWatchlist = (Array.isArray(priorityWatchlistData) ? priorityWatchlistData : [])
    .filter((w) => w && w.active !== false && w.slug)
    .reverse();

  const orderedItems: { slug: string; title: string; description: string; pubDate: Date; category?: string }[] = [];
  const emitted = new Set<string>();

  for (const w of priorityWatchlist) {
    if (emitted.has(w.slug)) continue;
    emitted.add(w.slug);
    const s = bySlug.get(w.slug);
    orderedItems.push({
      slug: w.slug,
      title: s?.title || w.displayName || w.slug,
      description:
        s?.description ||
        `Xem trọn bộ và phân tích chuyên sâu phim ${w.displayName || s?.title || ''} cập nhật mới nhất tại Dao Dao Review.`,
      pubDate: now,
      category: s?.categories?.[0] || 'Phim Review 3D',
    });
  }

  for (const s of initialSeries) {
    if (!s || !s.slug || emitted.has(s.slug)) continue;
    emitted.add(s.slug);
    const parsedDate = s.updatedAt ? new Date(s.updatedAt) : now;
    orderedItems.push({
      slug: s.slug,
      title: s.title || s.slug,
      description: s.description || `Xem trọn bộ phim ${s.title || ''} tại Dao Dao Review.`,
      pubDate: isNaN(parsedDate.getTime()) ? now : parsedDate,
      category: s.categories?.[0] || 'Phim Review 3D',
    });
    if (orderedItems.length >= 25) break;
  }

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    '<title>Dao Dao Review - Phim Hoạt Hình 3D &amp; Phim AI Hot Mới Nhất</title>',
    `<link>${baseUrl}/</link>`,
    '<description>Cập nhật nhanh nhất các bộ phim AI, hoạt hình 3D tiên hiệp, xuyên không và bài phân tích chuyên sâu tại Dao Dao Review.</description>',
    '<language>vi</language>',
    `<lastBuildDate>${now.toUTCString()}</lastBuildDate>`,
    `<atom:link href="${baseUrl}/feed.xml" rel="self" type="application/rss+xml" />`,
  ];

  for (const item of orderedItems) {
    const link = `${baseUrl}/watch/${item.slug}`;
    lines.push('<item>');
    lines.push(`<title>${escapeXml(item.title)}</title>`);
    lines.push(`<link>${escapeXml(link)}</link>`);
    lines.push(`<guid isPermaLink="true">${escapeXml(link)}</guid>`);
    lines.push(`<pubDate>${item.pubDate.toUTCString()}</pubDate>`);
    if (item.category) {
      lines.push(`<category>${escapeXml(item.category)}</category>`);
    }
    lines.push(`<description>${escapeXml(item.description)}</description>`);
    lines.push('</item>');
  }

  lines.push('</channel>');
  lines.push('</rss>');

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=180, s-maxage=300',
    },
  });
}
