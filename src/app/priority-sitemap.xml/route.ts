import { getHomeDataAsync } from '@/lib/r2Store';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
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

function parseDurationToGoogleSeconds(durStr?: string): number {
  if (!durStr) return 1800;
  const parts = durStr.trim().split(':').map(Number);
  if (parts.some(isNaN)) return 1800;
  let sec = 1800;
  if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
  else if (parts.length === 2) sec = parts[0] * 60 + parts[1];
  return Math.min(28800, Math.max(1, sec));
}

function buildVideoTag(baseUrl: string, s: Series, nowDate: string): string {
  const ep = s.episodes?.[0];
  if (!ep?.embedUrl) return '';
  const safeThumb = getSafeThumbnail(s.thumbnail, s.id || s.title);
  const thumbUrl = safeThumb.startsWith('http') ? safeThumb : `${baseUrl}${safeThumb}`;
  const rawTitle = (s.title || 'Phim Review 3D').trim().slice(0, 100);
  const rawDesc = (s.description || s.title || 'Xem trọn bộ phim thuyết minh tại Dao Dao Review.')
    .trim()
    .slice(0, 2000);
  const durSec = parseDurationToGoogleSeconds(ep.duration);
  const pubDate = (ep.publishedAt || s.updatedAt || nowDate).slice(0, 10);

  return [
    '<video:video>',
    `<video:thumbnail_loc>${escapeXml(thumbUrl)}</video:thumbnail_loc>`,
    `<video:title>${escapeXml(rawTitle)}</video:title>`,
    `<video:description>${escapeXml(rawDesc)}</video:description>`,
    `<video:player_loc>${escapeXml(ep.embedUrl)}</video:player_loc>`,
    `<video:duration>${durSec}</video:duration>`,
    `<video:publication_date>${escapeXml(pubDate)}</video:publication_date>`,
    '<video:family_friendly>yes</video:family_friendly>',
    '</video:video>',
  ].join('');
}

export async function GET() {
  const baseUrl = 'https://daodaoreview.com';
  const now = new Date();
  const nowIso = now.toISOString();
  const nowDate = nowIso.slice(0, 10);

  const homeData = await getHomeDataAsync();
  const initialSeries = Array.isArray(homeData.initialSeries) ? homeData.initialSeries : [];
  const bySlug = new Map<string, Series>();
  for (const s of initialSeries) {
    if (s && s.slug && !bySlug.has(s.slug)) bySlug.set(s.slug, s);
  }

  const prioritySlugs = (Array.isArray(priorityWatchlistData) ? priorityWatchlistData : [])
    .filter((w) => w && w.active !== false && w.slug)
    .map((w) => w.slug)
    .reverse();

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">',
    '<url>',
    `<loc>${baseUrl}/</loc>`,
    `<lastmod>${nowIso}</lastmod>`,
    '<changefreq>hourly</changefreq>',
    '<priority>1.0</priority>',
    '</url>',
    '<url>',
    `<loc>${baseUrl}/muc-luc</loc>`,
    `<lastmod>${nowIso}</lastmod>`,
    '<changefreq>hourly</changefreq>',
    '<priority>0.98</priority>',
    '</url>',
    '<url>',
    `<loc>${baseUrl}/bo-phim</loc>`,
    `<lastmod>${nowIso}</lastmod>`,
    '<changefreq>daily</changefreq>',
    '<priority>0.98</priority>',
    '</url>',
  ];

  const emitted = new Set<string>();

  for (const slug of prioritySlugs) {
    if (emitted.has(slug)) continue;
    emitted.add(slug);
    const series = bySlug.get(slug);
    lines.push('<url>');
    lines.push(`<loc>${escapeXml(`${baseUrl}/watch/${slug}`)}</loc>`);
    lines.push(`<lastmod>${nowIso}</lastmod>`);
    lines.push('<changefreq>hourly</changefreq>');
    lines.push('<priority>1.0</priority>');
    if (series) {
      const videoXml = buildVideoTag(baseUrl, series, nowDate);
      if (videoXml) lines.push(videoXml);
    }
    lines.push('</url>');
  }

  let extraCount = 0;
  const freshSortedSeries = [...initialSeries].sort((a, b) =>
    String(b?.updatedAt || '').localeCompare(String(a?.updatedAt || ''))
  );
  for (const s of freshSortedSeries) {
    if (!s || !s.slug || emitted.has(s.slug)) continue;
    emitted.add(s.slug);
    const lastMod = s.updatedAt ? new Date(s.updatedAt).toISOString() : nowIso;
    lines.push('<url>');
    lines.push(`<loc>${escapeXml(`${baseUrl}/watch/${s.slug}`)}</loc>`);
    lines.push(`<lastmod>${escapeXml(isNaN(Date.parse(lastMod)) ? nowIso : lastMod)}</lastmod>`);
    lines.push('<changefreq>daily</changefreq>');
    lines.push('<priority>0.95</priority>');
    const videoXml = buildVideoTag(baseUrl, s, nowDate);
    if (videoXml) lines.push(videoXml);
    lines.push('</url>');
    extraCount++;
    if (extraCount >= 180) break;
  }

  lines.push('</urlset>');

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=180, s-maxage=300',
    },
  });
}
