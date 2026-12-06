import { cache } from 'react';
import { getCloudflareEnv } from '@/lib/cfEnv';
import { getAllSeries, getCompactSeriesJson, getFullSeriesJson, getSeriesBySlug } from '@/lib/store';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { SeoArticle, Series } from '@/types/video';
import bundledSeoArticles from '@/data/seo_articles.json';

const LOCAL_SEO_ARTICLES = bundledSeoArticles as Record<string, SeoArticle>;

export interface HomeSsrPayload {
  initialSeries: Series[];
  seoLinks: { slug: string; title: string }[];
}

export interface WatchSeriesPayload {
  series: Series;
  prevSeries: { slug: string; title: string; thumbnail: string };
  nextSeries: { slug: string; title: string; thumbnail: string };
  validIndex: number;
  totalSeries: number;
  relatedSeries?: Series[];
  seoArticle?: SeoArticle | null;
}

export interface SitemapSlugItem {
  slug: string;
  updatedAt?: string;
}

export async function getHomeDataAsync(): Promise<HomeSsrPayload> {
  const { R2_BUCKET } = getCloudflareEnv();

  if (R2_BUCKET) {
    try {
      const obj = await R2_BUCKET.get('data/home-ssr.json');
      if (obj) {
        return await obj.json<HomeSsrPayload>();
      }
    } catch (err) {
      console.error('R2 getHomeDataAsync error:', err);
    }
    return { initialSeries: [], seoLinks: [] };
  }

  const all = getAllSeries();
  const initialSeries = all.slice(0, 48).map((s: any) => ({
    id: s.id,
    slug: s.slug,
    title: s.title,
    description: s.description ? s.description.slice(0, 120) : '',
    thumbnail: getSafeThumbnail(s.thumbnail || s.coverImage, s.id || s.title),
    channelName: s.channelName,
    categories: s.categories || [],
    genres: s.genres || [],
    totalEpisodes: s.totalEpisodes || s.episodes?.length || 1,
    totalViews: s.totalViews || 0,
    updatedAt: s.updatedAt,
    episodes: (s.episodes || []).slice(0, 1).map((ep: any) => ({
      id: ep.id,
      seriesId: ep.seriesId || s.id,
      title: ep.title,
      partNumber: ep.partNumber,
      aspectRatio: ep.aspectRatio,
      duration: ep.duration,
      viewsCount: ep.viewsCount,
      platform: ep.platform,
      originalUrl: ep.originalUrl,
      embedUrl: ep.embedUrl,
      publishedAt: ep.publishedAt || s.updatedAt,
      thumbnail: getSafeThumbnail(ep.thumbnail, ep.id || ep.title),
    })),
  }));

  const seoLinks = all.slice(0, 300).map((s: any) => ({
    slug: s.slug,
    title: (s.title || '').slice(0, 90),
  }));

  return { initialSeries, seoLinks };
}

export async function getSeriesApiPayloadAsync(isCompact: boolean): Promise<BodyInit> {
  const { R2_BUCKET } = getCloudflareEnv();

  if (R2_BUCKET) {
    const key = isCompact ? 'data/series-compact.json' : 'data/database.json';
    const obj = (await R2_BUCKET.get(key)) || (await R2_BUCKET.get('data/series-compact.json'));
    if (obj) {
      return obj.body;
    }
    return '[]';
  }

  return isCompact ? getCompactSeriesJson() : getFullSeriesJson();
}

export function getSlugShardKey(slug: string): string {
  let hash = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    hash ^= slug.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bucket = (hash >>> 0) & 63;
  return `data/shards/${bucket.toString(16).padStart(2, '0')}.json`;
}

export const getWatchPageDataAsync = cache(async (slug: string): Promise<WatchSeriesPayload | null> => {
  const { R2_BUCKET } = getCloudflareEnv();

  if (R2_BUCKET) {
    try {
      const shardKey = getSlugShardKey(slug);
      const [shardObj, homeObj, articleObj] = await Promise.all([
        R2_BUCKET.get(shardKey),
        R2_BUCKET.get('data/home-ssr.json'),
        R2_BUCKET.get(`articles/${slug}.json`).catch(() => null),
      ]);

      let detail: WatchSeriesPayload | null = null;
      if (shardObj) {
        const shardMap = await shardObj.json<Record<string, WatchSeriesPayload>>();
        detail = shardMap?.[slug] || null;
      }
      if (!detail) {
        const legacyObj = await R2_BUCKET.get(`data/series/${slug}.json`);
        if (legacyObj) {
          detail = await legacyObj.json<WatchSeriesPayload>();
        }
      }
      if (!detail) return null;

      let seoArticle: SeoArticle | null = LOCAL_SEO_ARTICLES[slug] || null;
      if (articleObj) {
        try {
          seoArticle = await articleObj.json<SeoArticle>();
        } catch {}
      }

      const home = homeObj ? await homeObj.json<HomeSsrPayload>() : { initialSeries: [] };
      const relatedSeries = (home.initialSeries || [])
        .filter((s: Series) => s.slug !== slug)
        .slice(0, 12);

      return {
        ...detail,
        relatedSeries,
        seoArticle,
      };
    } catch (err) {
      console.error('R2 getWatchPageDataAsync error:', err);
      return null;
    }
  }

  const series = getSeriesBySlug(slug);
  if (!series) return null;

  const allSeries = getAllSeries();
  const currentIndex = allSeries.findIndex((s) => s.slug === series.slug || s.id === series.id);
  const validIndex = currentIndex >= 0 ? currentIndex : 0;
  const totalSeries = allSeries.length;

  const prevSeries = allSeries[(validIndex - 1 + totalSeries) % totalSeries];
  const nextSeries = allSeries[(validIndex + 1) % totalSeries];
  const relatedSeries = allSeries.filter((s) => s.slug !== series.slug).slice(0, 12);

  return {
    series,
    prevSeries: {
      slug: prevSeries.slug,
      title: prevSeries.title,
      thumbnail: prevSeries.thumbnail,
    },
    nextSeries: {
      slug: nextSeries.slug,
      title: nextSeries.title,
      thumbnail: nextSeries.thumbnail,
    },
    validIndex,
    totalSeries,
    relatedSeries,
    seoArticle: LOCAL_SEO_ARTICLES[slug] || null,
  };
});

export async function getSitemapSlugsAsync(): Promise<SitemapSlugItem[]> {
  const { R2_BUCKET } = getCloudflareEnv();

  if (R2_BUCKET) {
    try {
      const obj = await R2_BUCKET.get('data/sitemap-slugs.json');
      if (obj) {
        return await obj.json<SitemapSlugItem[]>();
      }
    } catch (err) {
      console.error('R2 getSitemapSlugsAsync error:', err);
    }
    return [];
  }

  return getAllSeries()
    .filter((s) => s && s.slug)
    .map((s) => ({ slug: s.slug, updatedAt: s.updatedAt }));
}
