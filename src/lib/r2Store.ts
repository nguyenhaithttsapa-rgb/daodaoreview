import { cache } from 'react';
import { getCloudflareEnv } from '@/lib/cfEnv';
import { getAllSeries, getCompactSeriesJson, getFullSeriesJson, getSeriesBySlug } from '@/lib/store';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { SeoArticle, Series } from '@/types/video';
import bundledSeoArticles from '@/data/seo_articles.json';
import bundledSlugRedirects from '@/data/slug_redirects.json';

const LOCAL_SEO_ARTICLES = bundledSeoArticles as Record<string, SeoArticle>;
const LOCAL_SLUG_REDIRECTS = bundledSlugRedirects as Record<string, string>;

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
  if (LOCAL_SLUG_REDIRECTS[slug] && LOCAL_SLUG_REDIRECTS[slug] !== slug) {
    return null;
  }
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

export const getSitemapSlugsAsync = cache(async (): Promise<SitemapSlugItem[]> => {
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
});

function extractSlugStoryTokens(rawSlug: string): { cleanSlug: string; baseNoId: string; tokens: string[] } {
  let decoded = rawSlug || '';
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Keep raw if malformed percent-encoding
  }

  const cleanSlug = decoded
    .toLowerCase()
    .split(/[?&]/)[0]
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, '')
    .replace(/-{3,}/g, '--');

  const baseNoId = cleanSlug
    .replace(/--\d+$/, '')
    .replace(/-(?:series|ep|fb|yt)-\d+$/, '')
    .replace(/-+$/g, '');

  const tokens = baseNoId
    .split(/-+/)
    .filter((w) => w.length >= 2 && !/^\d+$/.test(w) && !STOPWORDS.has(w));

  return { cleanSlug, baseNoId, tokens };
}

/**
 * Tự động cứu các đường dẫn /watch/[slug] bị cụt ký tự, dính ký tự thừa từ Zalo/Messenger,
 * hoặc thuộc bản cũ đã gộp sang bản Full Trọn Bộ mới hơn.
 * Chỉ redirect (308) khi độ khớp cốt truyện đạt ngưỡng tin cậy cao để chuẩn SEO 100%.
 */
export const findFuzzySlugRecoveryAsync = cache(
  async (missingSlug: string): Promise<{ redirectSlug: string | null }> => {
    try {
      // 0. Kiểm tra bảng ánh xạ hợp nhất URL trùng lặp chuẩn SEO (O(1) deterministic 308)
      const directMapped = LOCAL_SLUG_REDIRECTS[missingSlug];
      if (directMapped && directMapped !== missingSlug) {
        return { redirectSlug: directMapped };
      }

      const target = extractSlugStoryTokens(missingSlug);
      if (target.cleanSlug && LOCAL_SLUG_REDIRECTS[target.cleanSlug] && LOCAL_SLUG_REDIRECTS[target.cleanSlug] !== missingSlug) {
        return { redirectSlug: LOCAL_SLUG_REDIRECTS[target.cleanSlug] };
      }
      if (!target.cleanSlug || target.cleanSlug.length < 6) {
        return { redirectSlug: null };
      }

      const allSlugs = await getSitemapSlugsAsync();
      if (!allSlugs || allSlugs.length === 0) {
        return { redirectSlug: null };
      }

      // 1. Khớp chính xác sau khi cắt bỏ ký tự rác ở đuôi (ví dụ dấu chấm, ngoặc, khoảng trắng %20)
      for (const item of allSlugs) {
        if (item.slug === target.cleanSlug && item.slug !== missingSlug) {
          return { redirectSlug: item.slug };
        }
      }

      // 2. Khớp tiền tố slug dài >= 20 ký tự (link bị cắt cụt trên MXH hoặc đổi hậu tố ID --xxxx)
      if (target.baseNoId.length >= 20) {
        let bestPrefixSlug: string | null = null;
        let bestPrefixLenDiff = Infinity;

        for (const item of allSlugs) {
          const candBase = item.slug.replace(/--\d+$/, '').replace(/-+$/g, '');
          if (candBase.length < 18) continue;

          if (
            candBase === target.baseNoId ||
            candBase.startsWith(target.baseNoId) ||
            (candBase.length >= 22 && target.baseNoId.startsWith(candBase))
          ) {
            const diff = Math.abs(candBase.length - target.baseNoId.length);
            if (diff < bestPrefixLenDiff) {
              bestPrefixLenDiff = diff;
              bestPrefixSlug = item.slug;
            }
          }
        }

        if (bestPrefixSlug && bestPrefixSlug !== missingSlug) {
          return { redirectSlug: bestPrefixSlug };
        }
      }

      // 3. Khớp từ khóa cốt truyện đặc trưng (bỏ stopwords chung chung như phim, full, tron, bo, phan...)
      if (target.tokens.length < 3) {
        return { redirectSlug: null };
      }

      const targetSet = new Set(target.tokens);
      const targetPrefix3 = target.tokens.slice(0, 3).join('-');
      let bestSlug: string | null = null;
      let bestScore = 0;

      for (const item of allSlugs) {
        const cand = extractSlugStoryTokens(item.slug);
        if (cand.tokens.length < 3) continue;

        let shared = 0;
        const candSet = new Set(cand.tokens);
        for (const tk of targetSet) {
          if (candSet.has(tk)) shared++;
        }
        if (shared < 3) continue;

        const candPrefix3 = cand.tokens.slice(0, 3).join('-');
        const p3Match = targetPrefix3.length >= 9 && targetPrefix3 === candPrefix3;
        const union = targetSet.size + candSet.size - shared;
        const jaccard = union > 0 ? shared / union : 0;
        const coverage = shared / targetSet.size;

        const isStrongMatch =
          (p3Match && shared >= 3 && (jaccard >= 0.42 || coverage >= 0.6)) ||
          (shared >= 4 && coverage >= 0.66 && jaccard >= 0.45) ||
          (shared >= 3 && jaccard >= 0.58);

        if (!isStrongMatch) continue;

        const score = (p3Match ? 0.35 : 0) + jaccard * 0.65 + coverage * 0.35 + Math.min(shared, 8) * 0.04;
        if (score > bestScore) {
          bestScore = score;
          bestSlug = item.slug;
        }
      }

      if (bestSlug && bestSlug !== missingSlug) {
        return { redirectSlug: bestSlug };
      }

      return { redirectSlug: null };
    } catch (err) {
      console.error('findFuzzySlugRecoveryAsync error:', err);
      return { redirectSlug: null };
    }
  }
);
