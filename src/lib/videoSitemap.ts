import { Series } from '@/types/video';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';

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

export function buildVideoSitemapXml(seriesList: Series[]): string {
  const baseUrl = 'https://daodaoreview.com';
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">',
  ];

  for (const s of seriesList) {
    if (!s || !s.slug || !s.episodes?.length) continue;
    const ep = s.episodes[0];
    if (!ep?.embedUrl) continue;

    const watchUrl = `${baseUrl}/watch/${s.slug}`;
    const safeThumb = getSafeThumbnail(s.thumbnail, s.id || s.title);
    const thumbUrl = safeThumb.startsWith('http') ? safeThumb : `${baseUrl}${safeThumb}`;
    const rawTitle = (s.title || 'Phim Review 3D').trim().slice(0, 100);
    const rawDesc = (s.description || s.title || 'Xem trọn bộ phim thuyết minh chất lượng cao tại Dao Dao Review.').trim().slice(0, 2000);
    const durSec = parseDurationToGoogleSeconds(ep.duration);
    const pubDate = (ep.publishedAt || s.updatedAt || '2026-10-01').slice(0, 10);

    lines.push('<url>');
    lines.push(`<loc>${escapeXml(watchUrl)}</loc>`);
    lines.push('<video:video>');
    lines.push(`<video:thumbnail_loc>${escapeXml(thumbUrl)}</video:thumbnail_loc>`);
    lines.push(`<video:title>${escapeXml(rawTitle)}</video:title>`);
    lines.push(`<video:description>${escapeXml(rawDesc)}</video:description>`);
    lines.push(`<video:player_loc>${escapeXml(ep.embedUrl)}</video:player_loc>`);
    lines.push(`<video:duration>${durSec}</video:duration>`);
    lines.push(`<video:publication_date>${escapeXml(pubDate)}</video:publication_date>`);
    lines.push('<video:family_friendly>yes</video:family_friendly>');
    lines.push('</video:video>');
    lines.push('</url>');
  }

  lines.push('</urlset>');
  return lines.join('\n');
}
