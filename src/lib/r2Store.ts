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

const STOPWORDS = new Set([
  'phim', 'full', 'tron', 'bo', 'review', 'tom', 'tat', 'thuyet', 'minh',
  'moi', 'nhat', 'hay', 'tap', 'phan', 'mua', 'hoat', 'hinh', 'trung',
  'quoc', 'ngan', 'long', 'tieng', 'dai', 'theo', 'doi', 'xem', 'ngay',
]);

function extractFranchiseTokens(rawTitle: string): { prefixKey: string; tokens: string[] } {
  const cleaned = (rawTitle || '')
    .replace(/[\uE000-\uF8FF]/g, ' ')
    .replace(/\*\*|__/g, ' ')
    .replace(/\(Full Trọn Bộ[^)]*\)/gi, ' ')
    .replace(/\(Nội dung giải trí[^)]*\)/gi, ' ')
    .replace(/\|[^|]+$/g, ' ')
    .replace(/\b(?:mùa|mua|phần|phan|tập|tap|part|ep|ss)\s*\d+(?:\.\d+)?(?:\s*[-–]\s*\d+)?/gi, ' ')
    .replace(/\bP\.?\d+\b/gi, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ');

  const tokens = cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !/^\d+$/.test(w) && !STOPWORDS.has(w));

  return {
    prefixKey: tokens.slice(0, 4).join(' '),
    tokens: tokens.slice(0, 12),
  };
}

function isSameFranchiseMatch(
  base: { prefixKey: string; tokens: string[] },
  cand: { prefixKey: string; tokens: string[] }
): boolean {
  if (!base.tokens.length || !cand.tokens.length) return false;
  if (base.tokens.length >= 3 && cand.tokens.length >= 3) {
    const p3A = base.tokens.slice(0, 3).join(' ');
    const p3B = cand.tokens.slice(0, 3).join(' ');
    if (p3A.length >= 9 && p3A === p3B) return true;
  }
  if (base.prefixKey.length >= 11 && base.prefixKey === cand.prefixKey) return true;

  const setA = new Set(base.tokens);
  const setB = new Set(cand.tokens);
  let shared = 0;
  for (const w of setA) if (setB.has(w)) shared++;
  if (shared < 3) return false;
  const jaccard = shared / (setA.size + setB.size - shared);
  return jaccard >= 0.5;
}

function buildSmartRelatedSeries(
  current: Series,
  shardPrecomputed: Series[] | undefined,
  candidatesPool: Series[]
): Series[] {
  const baseInfo = extractFranchiseTokens(current.title);
  const baseChannel = (current.channelName || '').replace(/\s*#\d+(\.\d+)?$/, '').trim().toLowerCase();

  const seenSlugs = new Set<string>([current.slug]);
  const sameMovieList: Series[] = [];
  const sameChannelList: Series[] = [];
  const fallbackHotList: Series[] = [];

  const combinedInput: Series[] = [...(shardPrecomputed || []), ...candidatesPool];
  for (const item of combinedInput) {
    if (!item || !item.slug || seenSlugs.has(item.slug)) continue;
    seenSlugs.add(item.slug);

    const matchedSame =
      item.isSameMovie === true || isSameFranchiseMatch(baseInfo, extractFranchiseTokens(item.title));

    if (matchedSame) {
      sameMovieList.push({ ...item, isSameMovie: true });
      continue;
    }

    const itemChannel = (item.channelName || '').replace(/\s*#\d+(\.\d+)?$/, '').trim().toLowerCase();
    if (baseChannel && itemChannel === baseChannel) {
      sameChannelList.push({ ...item, isSameMovie: false });
    } else {
      fallbackHotList.push({ ...item, isSameMovie: false });
    }
  }

  return [...sameMovieList.slice(0, 8), ...sameChannelList.slice(0, 6), ...fallbackHotList].slice(0, 12);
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
      const relatedSeries = buildSmartRelatedSeries(
        detail.series,
        detail.relatedSeries,
        home.initialSeries || []
      );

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
  const relatedSeries = buildSmartRelatedSeries(series, undefined, allSeries);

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
