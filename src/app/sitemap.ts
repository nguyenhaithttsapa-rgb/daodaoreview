import { MetadataRoute } from 'next';
import { getHubsIndexAsync, getSitemapSlugsAsync } from '@/lib/r2Store';
import { CATEGORY_HUBS } from '@/lib/hubConfig';

export const dynamic = 'force-dynamic';
export const revalidate = 600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://daodaoreview.com';
  const now = new Date();

  const sitemapUrls: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: now,
      changeFrequency: 'hourly',
      priority: 1,
    },
    {
      url: `${baseUrl}/bo-phim`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${baseUrl}/privacy-policy`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/terms`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/dmca`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${baseUrl}/contact`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
  ];

  for (const cat of CATEGORY_HUBS) {
    sitemapUrls.push({
      url: `${baseUrl}/the-loai/${cat.slug}`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    });
  }

  try {
    const [hubs, items] = await Promise.all([getHubsIndexAsync(), getSitemapSlugsAsync()]);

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

    for (const series of items) {
      if (series && series.slug) {
        sitemapUrls.push({
          url: `${baseUrl}/watch/${series.slug}`,
          lastModified: new Date(series.updatedAt || now),
          changeFrequency: 'daily',
          priority: 0.9,
        });
      }
    }
  } catch (error) {
    console.error('Error generating sitemap:', error);
  }

  return sitemapUrls;
}
