import { getCloudflareEnv } from '@/lib/cfEnv';
import { getAllSeries } from '@/lib/store';
import { buildVideoSitemapXml } from '@/lib/videoSitemap';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { R2_BUCKET } = getCloudflareEnv();

  if (R2_BUCKET) {
    try {
      const obj = await R2_BUCKET.get('data/video-sitemap.xml');
      if (obj) {
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': 'application/xml; charset=utf-8',
            'Cache-Control': 'public, max-age=300, s-maxage=600',
          },
        });
      }
    } catch (err) {
      console.error('R2 video-sitemap error:', err);
    }
  }

  const xml = buildVideoSitemapXml(getAllSeries());
  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=600',
    },
  });
}
