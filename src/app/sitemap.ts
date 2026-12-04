import { MetadataRoute } from 'next';
import { getSitemapSlugsAsync } from '@/lib/r2Store';

export const dynamic = 'force-dynamic';
export const revalidate = 600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://daodaoreview.com';

  const sitemapUrls: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'hourly',
      priority: 1,
    },
  ];

  try {
    const items = await getSitemapSlugsAsync();
    items.forEach((series) => {
      if (series && series.slug) {
        sitemapUrls.push({
          url: `${baseUrl}/watch/${series.slug}`,
          lastModified: new Date(series.updatedAt || new Date()),
          changeFrequency: 'daily',
          priority: 0.9,
        });
      }
    });
  } catch (error) {
    console.error('Error generating sitemap:', error);
  }

  return sitemapUrls;
}
