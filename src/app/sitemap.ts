import { MetadataRoute } from 'next';
import {
  getHubsIndexAsync,
  getSeoArticlesIndexMapAsync,
  getSitemapSlugsAsync,
} from '@/lib/r2Store';
import { CATEGORY_HUBS } from '@/lib/hubConfig';
import priorityWatchlistData from '@/data/priority_watchlist.json';

export const dynamic = 'force-dynamic';
export const revalidate = 600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://daodaoreview.com';
  const now = new Date();
  const staticLegalDate = new Date('2026-12-01T00:00:00Z');

  const prioritySlugs = (Array.isArray(priorityWatchlistData) ? priorityWatchlistData : [])
    .filter((w) => w && w.active !== false && w.slug)
    .map((w) => w.slug)
    .reverse();
  const emittedSlugs = new Set<string>();

  const sitemapUrls: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 1,
    },
  ];

  // 1. Đẩy các URL phim ưu tiên theo dõi đặc biệt lên ngay đầu Sitemap với priority 1.0
  for (const slug of prioritySlugs) {
    if (emittedSlugs.has(slug)) continue;
    emittedSlugs.add(slug);
    sitemapUrls.push({
      url: `${baseUrl}/watch/${slug}`,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 1.0,
    });
  }

  // 2. Các trang Trụ cột điều hướng & Mục lục 2-click toàn kho phim
  sitemapUrls.push(
    {
      url: `${baseUrl}/bo-phim`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: `${baseUrl}/muc-luc`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: staticLegalDate,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/privacy-policy`,
      lastModified: staticLegalDate,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: staticLegalDate,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/dmca`,
      lastModified: staticLegalDate,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: staticLegalDate,
      changeFrequency: 'monthly',
      priority: 0.4,
    }
  );

  for (const cat of CATEGORY_HUBS) {
    sitemapUrls.push({
      url: `${baseUrl}/the-loai/${cat.slug}`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    });
  }

  try {
    const [hubs, items, articlesMap] = await Promise.all([
      getHubsIndexAsync(),
      getSitemapSlugsAsync(),
      getSeoArticlesIndexMapAsync(),
    ]);

    for (const hub of hubs.franchises || []) {
      if (hub?.hubSlug) {
        sitemapUrls.push({
          url: `${baseUrl}/bo-phim/${hub.hubSlug}`,
          lastModified: new Date(hub.updatedAt || now),
          changeFrequency: 'daily',
          priority: 0.95,
        });
      }
    }

    // 3. Ưu tiên xếp toàn bộ 860+ bộ phim đã có Bài Phân Tích Chuyên Sâu 550-750+ từ lên trước với <lastmod> thực tế mới nhất!
    const enrichedItems: Array<{ slug: string; lastMod: Date }> = [];
    const standardItems: Array<{ slug: string; lastMod: Date }> = [];

    for (const series of items) {
      if (!series || !series.slug || emittedSlugs.has(series.slug)) continue;
      emittedSlugs.add(series.slug);
      const artMeta = articlesMap.get(series.slug);
      if (artMeta) {
        const sTime = series.updatedAt ? Date.parse(series.updatedAt) : 0;
        const aTime = artMeta.updatedAt ? Date.parse(artMeta.updatedAt) : 0;
        const bestMs = Math.max(isNaN(sTime) ? 0 : sTime, isNaN(aTime) ? 0 : aTime);
        enrichedItems.push({
          slug: series.slug,
          lastMod: bestMs > 0 ? new Date(bestMs) : now,
        });
      } else {
        const sTime = series.updatedAt ? Date.parse(series.updatedAt) : 0;
        standardItems.push({
          slug: series.slug,
          lastMod: !isNaN(sTime) && sTime > 0 ? new Date(sTime) : staticLegalDate,
        });
      }
    }

    enrichedItems.sort((a, b) => b.lastMod.getTime() - a.lastMod.getTime());

    for (const item of enrichedItems) {
      sitemapUrls.push({
        url: `${baseUrl}/watch/${item.slug}`,
        lastModified: item.lastMod,
        changeFrequency: 'weekly',
        priority: 0.95,
      });
    }

    for (const item of standardItems) {
      sitemapUrls.push({
        url: `${baseUrl}/watch/${item.slug}`,
        lastModified: item.lastMod,
        changeFrequency: 'weekly',
        priority: 0.85,
      });
    }
  } catch (error) {
    console.error('Error generating sitemap:', error);
  }

  return sitemapUrls;
}
