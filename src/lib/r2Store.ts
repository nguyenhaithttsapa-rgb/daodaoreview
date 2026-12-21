import { cache } from 'react';
import { getCloudflareEnv } from '@/lib/cfEnv';
import { getAllSeries, getCompactSeriesJson, getFullSeriesJson, getSeriesBySlug } from '@/lib/store';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { SeoArticle, Series } from '@/types/video';
import {
  CATEGORY_HUBS,
  FranchiseHubEntry,
  HubsIndexPayload,
  getCategoryHubByLabel,
  getCategoryHubBySlug,
} from '@/lib/hubConfig';
import {
  extractFranchiseGroupKey,
  extractPartInfo,
  formatCleanHeadline,
  isMalformedPlaceholderTitle,
  removeVietnameseAccents,
} from '@/lib/titleFormatter';
import bundledSlugRedirects from '@/data/slug_redirects.json';

const LOCAL_SLUG_REDIRECTS = bundledSlugRedirects as Record<string, string>;
let isolateRedirectsCache: { ts: number; data: Record<string, string> } | null = null;

export interface SeoArticleIndexEntry {
  slug: string;
  headline?: string;
  updatedAt?: string;
}

let isolateSeoArticlesIndexCache: {
  ts: number;
  map: Map<string, SeoArticleIndexEntry>;
} | null = null;

export async function getSeoArticlesIndexMapAsync(): Promise<Map<string, SeoArticleIndexEntry>> {
  const now = Date.now();
  if (isolateSeoArticlesIndexCache && now - isolateSeoArticlesIndexCache.ts < 60000) {
    return isolateSeoArticlesIndexCache.map;
  }

  const map = new Map<string, SeoArticleIndexEntry>();
  const { R2_BUCKET } = getCloudflareEnv();

  if (R2_BUCKET) {
    try {
      const [idxObj, adminObj] = await Promise.all([
        R2_BUCKET.get('data/seo-articles-index.json'),
        R2_BUCKET.get('data/admin-seo-articles.json'),
      ]);
      if (idxObj) {
        const list = await idxObj.json<SeoArticleIndexEntry[]>();
        if (Array.isArray(list)) {
          for (const item of list) {
            if (item?.slug) {
              map.set(item.slug, {
                slug: item.slug,
                headline: item.headline,
                updatedAt: item.updatedAt,
              });
            }
          }
        }
      }
      if (adminObj) {
        const adminMap = await adminObj.json<Record<string, SeoArticle>>();
        if (adminMap && typeof adminMap === 'object') {
          for (const [slug, art] of Object.entries(adminMap)) {
            if (slug && art) {
              map.set(slug, {
                slug,
                headline: art.headline,
                updatedAt: art.updatedAt,
              });
            }
          }
        }
      }
    } catch {}
    isolateSeoArticlesIndexCache = { ts: now, map };
    return map;
  }

  // Local dev fallback
  try {
    const fs = await import('fs');
    const path = await import('path');
    const p = path.resolve(process.cwd(), 'src/data/seo_articles.json');
    if (fs.existsSync(p)) {
      const raw = JSON.parse(fs.readFileSync(p, 'utf8')) as Record<string, SeoArticle>;
      for (const [slug, art] of Object.entries(raw || {})) {
        if (slug && art) {
          map.set(slug, { slug, headline: art.headline, updatedAt: art.updatedAt });
        }
      }
    }
  } catch {}

  isolateSeoArticlesIndexCache = { ts: now, map };
  return map;
}

async function getSlugRedirectsMapAsync(): Promise<Record<string, string>> {
  const now = Date.now();
  if (isolateRedirectsCache && now - isolateRedirectsCache.ts < 60000) {
    return isolateRedirectsCache.data;
  }
  const { R2_BUCKET } = getCloudflareEnv();
  if (R2_BUCKET) {
    try {
      const obj = await R2_BUCKET.get('data/slug-redirects.json');
      if (obj) {
        const r2Map = await obj.json<Record<string, string>>();
        const merged = { ...LOCAL_SLUG_REDIRECTS, ...(r2Map || {}) };
        isolateRedirectsCache = { ts: now, data: merged };
        return merged;
      }
    } catch {
      // Fallback to bundled map
    }
  }
  isolateRedirectsCache = { ts: now, data: LOCAL_SLUG_REDIRECTS };
  return LOCAL_SLUG_REDIRECTS;
}

export interface ShortEpisodeCard {
  id: string;
  partNumber: number;
  cleanTitle: string;
  viewsCount: number;
  seriesSlug: string;
  seriesThumbnail: string;
  categories?: string[];
  rawTitleLower?: string;
}

export interface FeaturedHubCard {
  hubSlug: string;
  title: string;
  partCount: number;
  totalEpisodes: number;
  totalDurationLabel: string;
  thumbnail: string;
  primaryCategorySlug: string;
}

export interface HomeSsrPayload {
  initialSeries: Series[];
  seoLinks: { slug: string; title: string }[];
  totalCatalogCount?: number;
  initialShortEpisodes?: ShortEpisodeCard[];
  featuredHubs?: FeaturedHubCard[];
}

export interface WatchSeriesPayload {
  series: Series;
  prevSeries: { slug: string; title: string; thumbnail: string };
  nextSeries: { slug: string; title: string; thumbnail: string };
  validIndex: number;
  totalSeries: number;
  relatedSeries?: Series[];
  seoArticle?: SeoArticle | null;
  franchiseHub?: { hubSlug: string; title: string; partCount: number } | null;
}

export interface SitemapSlugItem {
  slug: string;
  updatedAt?: string;
}

export interface EdgeSearchRecord {
  id: string;
  slug: string;
  title: string;
  description: string;
  thumbnail: string;
  channelName: string;
  categories: string[];
  totalEpisodes: number;
  totalViews: number;
  updatedAt?: string;
  duration: string;
  aspectRatio: string;
  embedUrl: string;
  partBadge?: string | null;
  partOrder: number;
  franchiseKey: string;
  normHead: string;
  normExtra: string;
}

export interface EdgeSearchIndexPayload {
  totalCount: number;
  topShorts: ShortEpisodeCard[];
  records: EdgeSearchRecord[];
}

// Bộ đệm RAM trên từng Cloudflare Worker Isolate -> giảm 95% CPU JSON.parse (tránh tuyệt đối Error 1102 10ms CPU Free Tier)!
let isolateHomeCache: { ts: number; data: HomeSsrPayload } | null = null;
let isolateHubsCache: { ts: number; data: HubsIndexPayload } | null = null;
let isolateSearchCache: { ts: number; data: EdgeSearchIndexPayload } | null = null;
let localDevSeoArticlesCache: Record<string, SeoArticle> | null = null;
const isolateWatchPayloadCache = new Map<string, { ts: number; data: WatchSeriesPayload | null }>();
const inFlightWatchRequests = new Map<string, Promise<WatchSeriesPayload | null>>();

export function invalidateWatchPayloadCache(slug?: string) {
  if (slug) {
    isolateWatchPayloadCache.delete(slug);
    inFlightWatchRequests.delete(slug);
  } else {
    isolateWatchPayloadCache.clear();
    inFlightWatchRequests.clear();
  }
  isolateHomeCache = null;
}

/**
 * Trích xuất trực tiếp object JSON (~6KB) của đúng 1 bộ phim từ chuỗi Shard (~500KB) mà KHÔNG cần JSON.parse cả 78 bộ phim khác.
 * Giúp tiết kiệm ~98% CPU V8 trên Cloudflare Workers Free Tier (từ ~7ms xuống ~0.08ms).
 */
function extractWatchPayloadFromShardText(shardText: string, slug: string): WatchSeriesPayload | null {
  const needle = `"${slug}":{`;
  let keyPos = shardText.indexOf(needle);
  while (keyPos !== -1) {
    // Đảm bảo đây là key cấp 1 của shard map (đứng ngay sau '{' mở đầu hoặc dấu ',')
    let prevIdx = keyPos - 1;
    while (prevIdx >= 0 && shardText.charCodeAt(prevIdx) <= 32) prevIdx--;
    const prevChar = prevIdx >= 0 ? shardText.charCodeAt(prevIdx) : 0;
    if (prevChar === 123 /* { */ || prevChar === 44 /* , */) {
      const startBrace = keyPos + needle.length - 1;
      let depth = 0;
      let inStr = false;
      let esc = false;
      for (let i = startBrace; i < shardText.length; i++) {
        const c = shardText.charCodeAt(i);
        if (inStr) {
          if (esc) {
            esc = false;
          } else if (c === 92 /* \ */) {
            esc = true;
          } else if (c === 34 /* " */) {
            inStr = false;
          }
        } else if (c === 34 /* " */) {
          inStr = true;
        } else if (c === 123 /* { */) {
          depth++;
        } else if (c === 125 /* } */) {
          depth--;
          if (depth === 0) {
            return JSON.parse(shardText.slice(startBrace, i + 1)) as WatchSeriesPayload;
          }
        }
      }
      break;
    }
    keyPos = shardText.indexOf(needle, keyPos + needle.length);
  }
  return null;
}

async function getLocalDevSeoArticle(slug: string): Promise<SeoArticle | null> {
  if (!localDevSeoArticlesCache) {
    try {
      const fs = await import('fs');
      const path = await import('path');
      const p = path.resolve(process.cwd(), 'src/data/seo_articles.json');
      if (fs.existsSync(p)) {
        localDevSeoArticlesCache = JSON.parse(fs.readFileSync(p, 'utf8'));
      } else {
        localDevSeoArticlesCache = {};
      }
    } catch {
      localDevSeoArticlesCache = {};
    }
  }
  return localDevSeoArticlesCache?.[slug] || null;
}

export async function getHomeDataAsync(): Promise<HomeSsrPayload> {
  const now = Date.now();
  if (isolateHomeCache && now - isolateHomeCache.ts < 30000) {
    return isolateHomeCache.data;
  }

  const { R2_BUCKET } = getCloudflareEnv();

  if (R2_BUCKET) {
    try {
      const obj = await R2_BUCKET.get('data/home-ssr.json');
      if (obj) {
        const data = await obj.json<HomeSsrPayload>();
        isolateHomeCache = { ts: now, data };
        return data;
      }
    } catch (err) {
      console.error('R2 getHomeDataAsync error:', err);
    }
    return { initialSeries: [], seoLinks: [], totalCatalogCount: 0 };
  }

  const all = getAllSeries();
  const initialSeries = all.slice(0, 48).map((s: any) => ({
    id: s.id,
    slug: s.slug,
    title: s.title,
    description: s.description ? s.description.slice(0, 130) : '',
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

  const hubs = await getHubsIndexAsync();
  const featuredHubs = hubs.franchises.slice(0, 12).map((h) => ({
    hubSlug: h.hubSlug,
    title: h.title,
    partCount: h.partCount,
    totalEpisodes: h.totalEpisodes,
    totalDurationLabel: h.totalDurationLabel,
    thumbnail: h.thumbnail,
    primaryCategorySlug: h.primaryCategorySlug,
  }));

  return {
    initialSeries,
    seoLinks,
    totalCatalogCount: all.length,
    featuredHubs,
  };
}

export async function getHubsIndexAsync(): Promise<HubsIndexPayload> {
  const now = Date.now();
  if (isolateHubsCache && now - isolateHubsCache.ts < 60000) {
    return isolateHubsCache.data;
  }

  const { R2_BUCKET } = getCloudflareEnv();
  if (R2_BUCKET) {
    try {
      const obj = await R2_BUCKET.get('data/hubs-index.json');
      if (obj) {
        const data = await obj.json<HubsIndexPayload>();
        isolateHubsCache = { ts: now, data };
        return data;
      }
    } catch (err) {
      console.error('R2 getHubsIndexAsync error:', err);
    }
    return { franchises: [], slugToHub: {} };
  }

  // Local dev fallback
  try {
    const mod = await import('../../scripts/lib_hub_builder.mjs');
    const data = mod.buildHubsIndex(getAllSeries()) as HubsIndexPayload;
    isolateHubsCache = { ts: now, data };
    return data;
  } catch {
    return { franchises: [], slugToHub: {} };
  }
}

export async function getFranchiseHubBySlugAsync(hubSlug: string): Promise<FranchiseHubEntry | null> {
  const hubs = await getHubsIndexAsync();
  return hubs.franchises.find((f) => f.hubSlug === hubSlug) || null;
}

export async function getEdgeSearchIndexAsync(): Promise<EdgeSearchIndexPayload> {
  const now = Date.now();
  if (isolateSearchCache && now - isolateSearchCache.ts < 60000) {
    return isolateSearchCache.data;
  }

  const { R2_BUCKET } = getCloudflareEnv();
  if (R2_BUCKET) {
    try {
      const obj = await R2_BUCKET.get('data/search-index.json');
      if (obj) {
        const data = await obj.json<EdgeSearchIndexPayload>();
        isolateSearchCache = { ts: now, data };
        return data;
      }
    } catch (err) {
      console.error('R2 getEdgeSearchIndexAsync error:', err);
    }
    return { totalCount: 0, topShorts: [], records: [] };
  }

  // Local dev fallback
  const all = getAllSeries();
  const records: EdgeSearchRecord[] = all.map((s: any) => {
    const cleanTitle = formatCleanHeadline(s.title);
    const partMeta = extractPartInfo(s.title);
    const ep0 = s.episodes?.[0];
    const cleanChannel = (s.channelName || 'Đao Đao Review').replace(/\s*#\d+(?:\.\d+)?$/, '').trim();
    return {
      id: s.id,
      slug: s.slug,
      title: cleanTitle,
      description: (s.description || '').slice(0, 130),
      thumbnail: getSafeThumbnail(s.thumbnail || s.coverImage, s.id || s.title),
      channelName: cleanChannel,
      categories: (s.categories || []).slice(0, 3),
      totalEpisodes: s.totalEpisodes || s.episodes?.length || 1,
      totalViews: s.totalViews || ep0?.viewsCount || 15000,
      updatedAt: s.updatedAt,
      duration: ep0?.duration || '',
      aspectRatio: ep0?.aspectRatio || '16:9',
      embedUrl: ep0?.embedUrl || '',
      partBadge: partMeta.badge,
      partOrder: partMeta.order,
      franchiseKey: extractFranchiseGroupKey(s.title),
      normHead: removeVietnameseAccents(cleanTitle),
      normExtra: removeVietnameseAccents(
        `${cleanChannel} ${(s.categories || []).join(' ')} ${(s.description || '').slice(0, 120)}`
      ),
    };
  });

  const data: EdgeSearchIndexPayload = { totalCount: records.length, topShorts: [], records };
  isolateSearchCache = { ts: now, data };
  return data;
}

function recordMatchesCategory(rec: EdgeSearchRecord, catInput: string): boolean {
  if (!catInput || catInput === 'Tất cả') return true;
  const hubDef = getCategoryHubBySlug(catInput) || getCategoryHubByLabel(catInput);
  const hay = `${rec.categories.join(' ')} ${rec.title}`.toLowerCase();
  if (hubDef) {
    return hubDef.keywords.some((kw) => hay.includes(kw));
  }
  return hay.includes(catInput.toLowerCase());
}

export function searchRecordToClientSeries(rec: EdgeSearchRecord): Series {
  return {
    id: rec.id,
    slug: rec.slug,
    title: rec.title,
    description: rec.description,
    thumbnail: rec.thumbnail,
    channelName: rec.channelName,
    categories: rec.categories,
    totalEpisodes: rec.totalEpisodes,
    totalViews: rec.totalViews,
    updatedAt: rec.updatedAt || '',
    episodes: rec.embedUrl
      ? [
          {
            id: `ep-${rec.id}`,
            seriesId: rec.id,
            title: rec.title,
            partNumber: 1,
            platform: rec.embedUrl.includes('youtube') ? 'youtube' : 'facebook',
            aspectRatio: (rec.aspectRatio === '9:16' ? '9:16' : '16:9') as '9:16' | '16:9',
            duration: rec.duration,
            viewsCount: rec.totalViews,
            originalUrl: '',
            embedUrl: rec.embedUrl,
            publishedAt: rec.updatedAt || '',
            thumbnail: rec.thumbnail,
          },
        ]
      : [],
  };
}

export async function queryEdgeSearchAsync(opts: {
  q?: string;
  cat?: string;
  offset?: number;
  limit?: number;
}): Promise<{
  total: number;
  items: Series[];
  topShorts: ShortEpisodeCard[];
}> {
  const index = await getEdgeSearchIndexAsync();
  const rawQuery = (opts.q || '').trim().toLowerCase();
  const cat = (opts.cat || 'Tất cả').trim();
  const offset = Math.max(0, opts.offset || 0);
  const limit = Math.min(96, Math.max(1, opts.limit || 36));

  if (!rawQuery) {
    const matched =
      cat === 'Tất cả'
        ? index.records
        : index.records.filter((r) => recordMatchesCategory(r, cat));

    const shortMatched =
      offset === 0
        ? (index.topShorts || [])
            .filter((sh) => {
              if (cat === 'Tất cả') return true;
              const hubDef = getCategoryHubBySlug(cat) || getCategoryHubByLabel(cat);
              const hay = `${(sh.categories || []).join(' ')} ${sh.rawTitleLower || sh.cleanTitle.toLowerCase()}`;
              return hubDef ? hubDef.keywords.some((kw) => hay.includes(kw)) : hay.includes(cat.toLowerCase());
            })
            .slice(0, 12)
        : [];

    return {
      total: matched.length,
      items: matched.slice(offset, offset + limit).map(searchRecordToClientSeries),
      topShorts: shortMatched,
    };
  }

  const normQuery = removeVietnameseAccents(rawQuery);
  const queryTokens = normQuery.split(/\s+/).filter((t) => t.length >= 2);

  interface ScoredRec {
    rec: EdgeSearchRecord;
    score: number;
    idx: number;
  }

  const scored: ScoredRec[] = [];
  for (let idx = 0; idx < index.records.length; idx++) {
    const rec = index.records[idx];
    if (!recordMatchesCategory(rec, cat)) continue;

    const headLower = rec.title.toLowerCase();
    let score = 0;

    if (headLower.includes(rawQuery)) {
      score = 1100;
      if (headLower.startsWith(rawQuery)) score += 120;
    } else if (normQuery.length >= 3 && rec.normHead.includes(normQuery)) {
      score = 980;
    } else if (queryTokens.length > 1 && queryTokens.every((tk) => rec.normHead.includes(tk))) {
      score = 780;
    } else if (rec.description.toLowerCase().includes(rawQuery)) {
      score = 340;
    } else if (normQuery.length >= 3 && rec.normExtra.includes(normQuery)) {
      score = 260;
    } else if (
      queryTokens.length >= 2 &&
      queryTokens.every((tk) => rec.normHead.includes(tk) || rec.normExtra.includes(tk))
    ) {
      score = 190;
    }

    if (score === 0) continue;
    if (rec.totalEpisodes > 1) score += 35;
    if (!isMalformedPlaceholderTitle(rec.title)) score += 20;

    scored.push({ rec, score, idx });
  }

  const franchiseMax = new Map<string, { maxScore: number; firstIdx: number }>();
  for (const item of scored) {
    const cur = franchiseMax.get(item.rec.franchiseKey);
    if (!cur || item.score > cur.maxScore) {
      franchiseMax.set(item.rec.franchiseKey, {
        maxScore: item.score,
        firstIdx: cur ? Math.min(cur.firstIdx, item.idx) : item.idx,
      });
    }
  }

  scored.sort((a, b) => {
    const fA = franchiseMax.get(a.rec.franchiseKey)!;
    const fB = franchiseMax.get(b.rec.franchiseKey)!;
    if (fB.maxScore !== fA.maxScore) return fB.maxScore - fA.maxScore;
    if (a.rec.franchiseKey !== b.rec.franchiseKey) return fA.firstIdx - fB.firstIdx;
    if (a.rec.partOrder !== b.rec.partOrder) return a.rec.partOrder - b.rec.partOrder;
    if (b.score !== a.score) return b.score - a.score;
    return a.idx - b.idx;
  });

  return {
    total: scored.length,
    items: scored.slice(offset, offset + limit).map((x) => searchRecordToClientSeries(x.rec)),
    topShorts: [],
  };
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

async function loadWatchPageDataInternalAsync(slug: string): Promise<WatchSeriesPayload | null> {
  const redirectsMap = await getSlugRedirectsMapAsync();
  if (redirectsMap[slug] && redirectsMap[slug] !== slug) {
    return null;
  }
  const { R2_BUCKET } = getCloudflareEnv();

  if (R2_BUCKET) {
    try {
      const shardKey = getSlugShardKey(slug);
      const shardObj = await R2_BUCKET.get(shardKey);

      let detail: WatchSeriesPayload | null = null;
      if (shardObj) {
        const shardText = await shardObj.text();
        try {
          detail = extractWatchPayloadFromShardText(shardText, slug);
        } catch {
          // Fallback full parse nếu định dạng JSON có khoảng trắng đặc biệt
          const shardMap = JSON.parse(shardText) as Record<string, WatchSeriesPayload>;
          detail = shardMap?.[slug] || null;
        }
      }
      if (!detail) {
        const legacyObj = await R2_BUCKET.get(`data/series/${slug}.json`);
        if (legacyObj) {
          detail = await legacyObj.json<WatchSeriesPayload>();
        }
      }
      if (!detail) return null;

      let seoArticle: SeoArticle | null = detail.seoArticle || null;
      if (!seoArticle) {
        const articleObj = await R2_BUCKET.get(`articles/${slug}.json`).catch(() => null);
        if (articleObj) {
          try {
            seoArticle = await articleObj.json<SeoArticle>();
          } catch {}
        }
      }

      // Fast-path: Nếu shard đã tính sẵn >= 6 phim liên quan từ sync_to_r2.mjs -> dùng thẳng 0ms CPU (không tải/parse 132KB home-ssr.json, không chạy 58x regex NFD!)
      const precomputed = Array.isArray(detail.relatedSeries) ? detail.relatedSeries : [];
      let relatedSeries: Series[];
      if (precomputed.length >= 6) {
        relatedSeries = precomputed.slice(0, 12);
      } else {
        const home = await getHomeDataAsync();
        relatedSeries = buildSmartRelatedSeries(
          detail.series,
          precomputed,
          (home.initialSeries || []).slice(0, 14)
        );
      }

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
  const hubs = await getHubsIndexAsync();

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
    seoArticle: await getLocalDevSeoArticle(slug),
    franchiseHub: hubs.slugToHub[slug] || null,
  };
}

export const getWatchPageDataAsync = cache(async (slug: string): Promise<WatchSeriesPayload | null> => {
  const now = Date.now();
  const cached = isolateWatchPayloadCache.get(slug);
  if (cached && now - cached.ts < 45000) {
    return cached.data;
  }

  const inflight = inFlightWatchRequests.get(slug);
  if (inflight) {
    return inflight;
  }

  const promise = loadWatchPageDataInternalAsync(slug)
    .then((result) => {
      if (isolateWatchPayloadCache.size >= 40) {
        const oldestKey = isolateWatchPayloadCache.keys().next().value;
        if (oldestKey) isolateWatchPayloadCache.delete(oldestKey);
      }
      isolateWatchPayloadCache.set(slug, { ts: Date.now(), data: result });
      inFlightWatchRequests.delete(slug);
      return result;
    })
    .catch((err) => {
      inFlightWatchRequests.delete(slug);
      throw err;
    });

  inFlightWatchRequests.set(slug, promise);
  return promise;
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

export const findFuzzySlugRecoveryAsync = cache(
  async (missingSlug: string): Promise<{ redirectSlug: string | null }> => {
    try {
      const redirectsMap = await getSlugRedirectsMapAsync();
      const directMapped = redirectsMap[missingSlug];
      if (directMapped && directMapped !== missingSlug) {
        return { redirectSlug: directMapped };
      }

      const target = extractSlugStoryTokens(missingSlug);
      if (
        target.cleanSlug &&
        redirectsMap[target.cleanSlug] &&
        redirectsMap[target.cleanSlug] !== missingSlug
      ) {
        return { redirectSlug: redirectsMap[target.cleanSlug] };
      }
      if (!target.cleanSlug || target.cleanSlug.length < 6) {
        return { redirectSlug: null };
      }

      const allSlugs = await getSitemapSlugsAsync();
      if (!allSlugs || allSlugs.length === 0) {
        return { redirectSlug: null };
      }

      for (const item of allSlugs) {
        if (item.slug === target.cleanSlug && item.slug !== missingSlug) {
          return { redirectSlug: item.slug };
        }
      }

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

export { CATEGORY_HUBS };
