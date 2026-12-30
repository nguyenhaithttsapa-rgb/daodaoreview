import { getCloudflareEnv } from '@/lib/cfEnv';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { R2_BUCKET } = getCloudflareEnv();

  // Phục vụ chuẩn Google Sitemap Index phân tầng (tách riêng Sitemap Pillar, Sitemap Bài Phân Tích Chuyên Sâu AdSense & Sitemap Kho Lưu Trữ)
  if (R2_BUCKET) {
    try {
      const idxObj = await R2_BUCKET.get('data/sitemap-index.xml');
      if (idxObj) {
        return new Response(idxObj.body, {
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
  const fallbackIndex = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    `<sitemap><loc>${baseUrl}/priority-sitemap.xml</loc><lastmod>${nowDate}</lastmod></sitemap>`,
    `<sitemap><loc>${baseUrl}/sitemap-editorial.xml</loc><lastmod>${nowDate}</lastmod></sitemap>`,
    `<sitemap><loc>${baseUrl}/sitemap-archive.xml</loc><lastmod>${nowDate}</lastmod></sitemap>`,
    `<sitemap><loc>${baseUrl}/video-sitemap.xml</loc><lastmod>${nowDate}</lastmod></sitemap>`,
    '</sitemapindex>',
  ].join('\n');

  return new Response(fallbackIndex, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=600',
    },
  });
}
