import { getHomeDataAsync } from '@/lib/r2Store';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { formatCleanHeadline } from '@/lib/titleFormatter';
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

  const orderedItems: {
    slug: string;
    title: string;
    description: string;
    pubDate: Date;
    category?: string;
    thumbUrl: string;
  }[] = [];
  const emitted = new Set<string>();

  for (const w of priorityWatchlist) {
    if (emitted.has(w.slug)) continue;
    emitted.add(w.slug);
    const s = bySlug.get(w.slug);
    const safeThumb = getSafeThumbnail(s?.thumbnail, s?.id || w.slug);
    orderedItems.push({
      slug: w.slug,
      title: formatCleanHeadline(s?.title || w.displayName || w.slug),
      description:
        s?.description ||
        `Xem trọn bộ và phân tích chuyên sâu phim ${w.displayName || s?.title || ''} cập nhật mới nhất tại Đao Đao Review.`,
      pubDate: now,
      category: s?.categories?.[0] || 'Phim Review 3D',
      thumbUrl: safeThumb.startsWith('http') ? safeThumb : `${baseUrl}${safeThumb}`,
    });
  }

  for (const s of initialSeries) {
    if (!s || !s.slug || emitted.has(s.slug)) continue;
    emitted.add(s.slug);
    const parsedDate = s.updatedAt ? new Date(s.updatedAt) : now;
    const safeThumb = getSafeThumbnail(s.thumbnail, s.id || s.slug);
    orderedItems.push({
      slug: s.slug,
      title: formatCleanHeadline(s.title || s.slug),
      description: s.description || `Xem trọn bộ phim ${formatCleanHeadline(s.title)} tại Đao Đao Review.`,
      pubDate: isNaN(parsedDate.getTime()) ? now : parsedDate,
      category: s.categories?.[0] || 'Phim Review 3D',
      thumbUrl: safeThumb.startsWith('http') ? safeThumb : `${baseUrl}${safeThumb}`,
    });
    if (orderedItems.length >= 45) break;
  }

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">',
    '<channel>',
    '<title>Đao Đao Review - Phim Hoạt Hình 3D &amp; Phim AI Trọn Bộ Mới Nhất</title>',
    `<link>${baseUrl}/</link>`,
    '<description>Cập nhật nhanh nhất các bộ phim AI siêu thực, hoạt hình 3D tiên hiệp, xuyên không và bài phân tích chuyên sâu tại DaoDaoReview.com.</description>',
    '<language>vi-VN</language>',
    `<lastBuildDate>${now.toUTCString()}</lastBuildDate>`,
    `<atom:link href="${baseUrl}/feed.xml" rel="self" type="application/rss+xml" />`,
    '<image>',
    `<url>${baseUrl}/avatar.jpg</url>`,
    '<title>Đao Đao Review</title>',
    `<link>${baseUrl}/</link>`,
    '</image>',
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
    lines.push(`<media:thumbnail url="${escapeXml(item.thumbUrl)}" />`);
    lines.push(`<media:content url="${escapeXml(item.thumbUrl)}" medium="image" />`);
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
