import { getCloudflareEnv, R2Bucket } from '@/lib/cfEnv';
import {
  getSlugShardKey,
  HomeSsrPayload,
  invalidateWatchPayloadCache,
  SitemapSlugItem,
  WatchSeriesPayload,
} from '@/lib/r2Store';
import {
  addEpisodeToSeries,
  addSeries,
  deleteSeries,
  getAllSeries,
  getSeriesBySlug,
  updateAllSeries,
  updateSeries,
} from '@/lib/store';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { Episode, SeoArticle, Series } from '@/types/video';
import priorityWatchlistData from '@/data/priority_watchlist.json';

function prioritizeCompactList(compactList: Series[]): Series[] {
  const prioritySlugs = (Array.isArray(priorityWatchlistData) ? priorityWatchlistData : [])
    .filter((w) => w && w.active !== false && w.slug)
    .map((w) => w.slug)
    .reverse();
  if (prioritySlugs.length === 0) return compactList;

  const prioritySet = new Set(prioritySlugs);
  const bySlug = new Map<string, Series>();
  for (const s of compactList) {
    if (s && s.slug && !bySlug.has(s.slug)) bySlug.set(s.slug, s);
  }
  const pinned = prioritySlugs.map((sl) => bySlug.get(sl)).filter(Boolean) as Series[];
  if (pinned.length === 0) return compactList;
  return [...pinned, ...compactList.filter((s) => s && s.slug && !prioritySet.has(s.slug))];
}

function compactSeriesItem(s: Series): Series {
  const eps = Array.isArray(s.episodes) ? s.episodes : [];
  const compactEps: Episode[] = [];
  if (eps[0]) compactEps.push(eps[0]);
  for (let i = 1; i < eps.length; i++) {
    if (eps[i].aspectRatio === '9:16') compactEps.push(eps[i]);
  }
  const totalViews =
    s.totalViews || eps.reduce((sum, ep) => sum + (ep.viewsCount || 0), 0);

  return {
    id: s.id,
    slug: s.slug,
    title: s.title,
    description: s.description ? s.description.slice(0, 140) : '',
    thumbnail: getSafeThumbnail(s.thumbnail, s.id || s.title),
    channelName: s.channelName,
    categories: s.categories || [],
    ...(Array.isArray((s as any).genres) ? { genres: (s as any).genres } : {}),
    totalEpisodes: s.totalEpisodes || eps.length || 1,
    totalViews,
    featured: s.featured,
    updatedAt: s.updatedAt,
    episodes: compactEps,
  } as Series;
}

function buildHomeSsrFromCompact(
  compactList: Series[],
  existingHome?: Partial<HomeSsrPayload> | null
): HomeSsrPayload {
  const prioritized = prioritizeCompactList(compactList);
  const initialSeries = prioritized.slice(0, 48).map((s) => ({
    ...s,
    description: s.description ? s.description.slice(0, 120) : '',
    episodes: (s.episodes || []).slice(0, 1),
  }));
  const seoLinks = prioritized.slice(0, 300).map((s) => ({
    slug: s.slug,
    title: (s.title || '').slice(0, 90),
  }));
  return {
    ...(existingHome || {}),
    initialSeries,
    seoLinks,
    totalCatalogCount: compactList.length,
  };
}

function buildSitemapSlugsFromCompact(compactList: Series[]): SitemapSlugItem[] {
  return prioritizeCompactList(compactList)
    .filter((s) => s && s.slug)
    .map((s) => ({ slug: s.slug, updatedAt: s.updatedAt }));
}

async function readR2Json<T>(r2: R2Bucket, key: string, fallback: T): Promise<T> {
  try {
    const obj = await r2.get(key);
    if (obj) return await obj.json<T>();
  } catch (err) {
    console.error(`R2 read error (${key}):`, err);
  }
  return fallback;
}

async function writeR2Json(r2: R2Bucket, key: string, data: unknown, cacheControl?: string) {
  await r2.put(key, JSON.stringify(data), {
    httpMetadata: {
      contentType: 'application/json; charset=utf-8',
      ...(cacheControl ? { cacheControl } : {}),
    },
  });
}

async function syncCompactHomeSitemap(r2: R2Bucket, compactList: Series[]) {
  invalidateWatchPayloadCache();
  const existingHome = await readR2Json<Partial<HomeSsrPayload> | null>(r2, 'data/home-ssr.json', null);
  await Promise.all([
    writeR2Json(r2, 'data/series-compact.json', compactList, 'public, max-age=30'),
    writeR2Json(r2, 'data/home-ssr.json', buildHomeSsrFromCompact(compactList, existingHome), 'public, max-age=30'),
    writeR2Json(r2, 'data/sitemap-slugs.json', buildSitemapSlugsFromCompact(compactList), 'public, max-age=30'),
  ]);
}

export async function adminGetSeriesDetailAsync(slug: string): Promise<Series | null> {
  const { R2_BUCKET } = getCloudflareEnv();
  if (!R2_BUCKET) {
    return getSeriesBySlug(slug) || null;
  }

  const shardKey = getSlugShardKey(slug);
  const shardMap = await readR2Json<Record<string, WatchSeriesPayload>>(R2_BUCKET, shardKey, {});
  return shardMap[slug]?.series || null;
}

async function persistAdminSeoArticle(r2: R2Bucket | undefined, slug: string, article?: SeoArticle | null) {
  if (!slug || !article) return;
  const normalized: SeoArticle = {
    ...article,
    slug,
    updatedAt: article.updatedAt || new Date().toISOString().slice(0, 10),
  };

  if (r2) {
    const existingMap = await readR2Json<Record<string, SeoArticle>>(r2, 'data/admin-seo-articles.json', {});
    existingMap[slug] = normalized;
    await writeR2Json(r2, 'data/admin-seo-articles.json', existingMap);
    return;
  }

  try {
    const fs = await import('fs');
    const path = await import('path');
    const p = path.resolve(process.cwd(), 'src/data/seo_articles.json');
    const map = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {};
    map[slug] = normalized;
    fs.writeFileSync(p, JSON.stringify(map, null, 2), 'utf8');
  } catch {}
}

export async function adminCreateSeriesAsync(
  newSeries: Series,
  seoArticle?: SeoArticle | null
): Promise<Series> {
  const { R2_BUCKET } = getCloudflareEnv();
  if (!R2_BUCKET) {
    await persistAdminSeoArticle(undefined, newSeries.slug, seoArticle);
    return addSeries(newSeries);
  }

  const compactList = await readR2Json<Series[]>(R2_BUCKET, 'data/series-compact.json', []);
  const prev = compactList[compactList.length - 1] || newSeries;
  const next = compactList[0] || newSeries;

  const updatedCompact = [compactSeriesItem(newSeries), ...compactList];
  const shardKey = getSlugShardKey(newSeries.slug);
  const shardMap = await readR2Json<Record<string, WatchSeriesPayload>>(R2_BUCKET, shardKey, {});
  const normalizedArticle = seoArticle ? { ...seoArticle, slug: newSeries.slug } : null;

  shardMap[newSeries.slug] = {
    series: newSeries,
    prevSeries: { slug: prev.slug, title: prev.title, thumbnail: prev.thumbnail },
    nextSeries: { slug: next.slug, title: next.title, thumbnail: next.thumbnail },
    validIndex: 0,
    totalSeries: updatedCompact.length,
    ...(normalizedArticle ? { seoArticle: normalizedArticle } : {}),
  };

  await Promise.all([
    syncCompactHomeSitemap(R2_BUCKET, updatedCompact),
    writeR2Json(R2_BUCKET, shardKey, shardMap),
    persistAdminSeoArticle(R2_BUCKET, newSeries.slug, normalizedArticle),
  ]);

  return newSeries;
}

export async function adminUpdateSeriesAsync(
  seriesId: string,
  updates: { title: string; slug: string; categories?: string[]; description?: string }
): Promise<Series | null> {
  const { R2_BUCKET } = getCloudflareEnv();
  if (!R2_BUCKET) {
    return updateSeries(seriesId, updates);
  }

  const compactList = await readR2Json<Series[]>(R2_BUCKET, 'data/series-compact.json', []);
  const idx = compactList.findIndex((s) => s.id === seriesId);
  if (idx === -1) return null;

  const oldCompact = compactList[idx];
  const oldSlug = oldCompact.slug;
  const oldShardKey = getSlugShardKey(oldSlug);
  const newShardKey = getSlugShardKey(updates.slug);

  const oldShardMap = await readR2Json<Record<string, WatchSeriesPayload>>(R2_BUCKET, oldShardKey, {});
  const existingEntry = oldShardMap[oldSlug];
  const baseSeries: Series = existingEntry?.series || oldCompact;

  const updatedSeries: Series = {
    ...baseSeries,
    title: updates.title,
    slug: updates.slug,
    ...(updates.categories ? { categories: updates.categories } : {}),
    ...(updates.description !== undefined ? { description: updates.description } : {}),
    updatedAt: new Date().toISOString().split('T')[0],
    episodes: (baseSeries.episodes || []).map((ep) => ({
      ...ep,
      title: updates.title,
    })),
  };

  compactList[idx] = compactSeriesItem(updatedSeries);

  const writes: Promise<unknown>[] = [syncCompactHomeSitemap(R2_BUCKET, compactList)];

  if (oldShardKey === newShardKey) {
    if (oldSlug !== updates.slug) delete oldShardMap[oldSlug];
    oldShardMap[updates.slug] = {
      ...(existingEntry || {
        prevSeries: { slug: updates.slug, title: updates.title, thumbnail: updatedSeries.thumbnail },
        nextSeries: { slug: updates.slug, title: updates.title, thumbnail: updatedSeries.thumbnail },
        validIndex: idx,
        totalSeries: compactList.length,
      }),
      series: updatedSeries,
    };
    writes.push(writeR2Json(R2_BUCKET, oldShardKey, oldShardMap));
  } else {
    delete oldShardMap[oldSlug];
    const newShardMap = await readR2Json<Record<string, WatchSeriesPayload>>(R2_BUCKET, newShardKey, {});
    newShardMap[updates.slug] = {
      ...(existingEntry || {
        prevSeries: { slug: updates.slug, title: updates.title, thumbnail: updatedSeries.thumbnail },
        nextSeries: { slug: updates.slug, title: updates.title, thumbnail: updatedSeries.thumbnail },
        validIndex: idx,
        totalSeries: compactList.length,
      }),
      series: updatedSeries,
    };
    writes.push(writeR2Json(R2_BUCKET, oldShardKey, oldShardMap));
    writes.push(writeR2Json(R2_BUCKET, newShardKey, newShardMap));
  }

  await Promise.all(writes);
  return updatedSeries;
}

export async function adminDeleteSeriesAsync(seriesId: string): Promise<boolean> {
  const { R2_BUCKET } = getCloudflareEnv();
  if (!R2_BUCKET) {
    return deleteSeries(seriesId);
  }

  const compactList = await readR2Json<Series[]>(R2_BUCKET, 'data/series-compact.json', []);
  const target = compactList.find((s) => s.id === seriesId);
  if (!target) return false;

  const updatedCompact = compactList.filter((s) => s.id !== seriesId);
  const shardKey = getSlugShardKey(target.slug);
  const shardMap = await readR2Json<Record<string, WatchSeriesPayload>>(R2_BUCKET, shardKey, {});
  delete shardMap[target.slug];

  await Promise.all([
    syncCompactHomeSitemap(R2_BUCKET, updatedCompact),
    writeR2Json(R2_BUCKET, shardKey, shardMap),
  ]);
  return true;
}

export async function adminAddEpisodeAsync(
  seriesId: string,
  episode: Episode,
  updatedSeoArticle?: SeoArticle | null
): Promise<boolean> {
  const { R2_BUCKET } = getCloudflareEnv();
  if (!R2_BUCKET) {
    const s = getAllSeries().find((x) => x.id === seriesId);
    if (s && updatedSeoArticle) {
      await persistAdminSeoArticle(undefined, s.slug, updatedSeoArticle);
    }
    return addEpisodeToSeries(seriesId, episode);
  }

  const compactList = await readR2Json<Series[]>(R2_BUCKET, 'data/series-compact.json', []);
  const idx = compactList.findIndex((s) => s.id === seriesId);
  if (idx === -1) return false;

  const target = compactList[idx];
  const shardKey = getSlugShardKey(target.slug);
  const shardMap = await readR2Json<Record<string, WatchSeriesPayload>>(R2_BUCKET, shardKey, {});
  const entry = shardMap[target.slug];
  const fullSeries: Series = entry?.series || target;

  const episodes = [...(fullSeries.episodes || []), episode];
  episodes.sort((a, b) => a.partNumber - b.partNumber);

  const updatedSeries: Series = {
    ...fullSeries,
    episodes,
    totalEpisodes: episodes.length,
    updatedAt: new Date().toISOString().split('T')[0],
  };

  const finalArticle = updatedSeoArticle
    ? { ...updatedSeoArticle, slug: target.slug }
    : entry?.seoArticle || null;

  compactList[idx] = compactSeriesItem(updatedSeries);
  shardMap[target.slug] = {
    ...(entry || {
      prevSeries: { slug: target.slug, title: target.title, thumbnail: target.thumbnail },
      nextSeries: { slug: target.slug, title: target.title, thumbnail: target.thumbnail },
      validIndex: idx,
      totalSeries: compactList.length,
    }),
    series: updatedSeries,
    ...(finalArticle ? { seoArticle: finalArticle } : {}),
  };

  await Promise.all([
    syncCompactHomeSitemap(R2_BUCKET, compactList),
    writeR2Json(R2_BUCKET, shardKey, shardMap),
    persistAdminSeoArticle(R2_BUCKET, target.slug, updatedSeoArticle ? finalArticle : null),
  ]);
  return true;
}

export async function adminDeleteEpisodeAsync(
  seriesId: string,
  episodeId: string
): Promise<'ok' | 'series_not_found' | 'episode_not_found'> {
  const { R2_BUCKET } = getCloudflareEnv();
  if (!R2_BUCKET) {
    const all = getAllSeries();
    const s = all.find((x) => x.id === seriesId);
    if (!s) return 'series_not_found';
    const prevLen = (s.episodes || []).length;
    s.episodes = (s.episodes || []).filter((ep) => ep.id !== episodeId);
    if (s.episodes.length === prevLen) return 'episode_not_found';
    s.totalEpisodes = s.episodes.length;
    updateAllSeries(all);
    return 'ok';
  }

  const compactList = await readR2Json<Series[]>(R2_BUCKET, 'data/series-compact.json', []);
  const idx = compactList.findIndex((s) => s.id === seriesId);
  if (idx === -1) return 'series_not_found';

  const target = compactList[idx];
  const shardKey = getSlugShardKey(target.slug);
  const shardMap = await readR2Json<Record<string, WatchSeriesPayload>>(R2_BUCKET, shardKey, {});
  const entry = shardMap[target.slug];
  const fullSeries: Series = entry?.series || target;

  const eps = fullSeries.episodes || [];
  const filteredEps = eps.filter((e) => e.id !== episodeId);
  if (filteredEps.length === eps.length) {
    return 'episode_not_found';
  }

  const updatedSeries: Series = {
    ...fullSeries,
    episodes: filteredEps,
    totalEpisodes: filteredEps.length,
  };

  compactList[idx] = compactSeriesItem(updatedSeries);
  if (entry) {
    shardMap[target.slug] = { ...entry, series: updatedSeries };
  }

  await Promise.all([
    syncCompactHomeSitemap(R2_BUCKET, compactList),
    writeR2Json(R2_BUCKET, shardKey, shardMap),
  ]);
  return 'ok';
}

export interface AdminHealedSeriesOverride {
  id: string;
  slug: string;
  episodes: Episode[];
  totalEpisodes: number;
  thumbnail?: string;
  updatedAt: string;
  healedBy: 'youtube' | 'backup';
}

export async function adminHealSeriesEpisodesAsync(params: {
  seriesId: string;
  slug: string;
  newEpisodes: Episode[];
  newThumbnail?: string;
  healedBy: 'youtube' | 'backup';
  seoArticle?: SeoArticle | null;
}): Promise<Series | null> {
  const { R2_BUCKET } = getCloudflareEnv();
  const todayStr = new Date().toISOString().split('T')[0];

  if (!R2_BUCKET) {
    const all = getAllSeries();
    const s = all.find((x) => x.id === params.seriesId || x.slug === params.slug);
    if (!s) return null;
    s.episodes = params.newEpisodes;
    s.totalEpisodes = params.newEpisodes.length;
    if (params.newThumbnail && (!s.thumbnail || s.thumbnail === '/avatar.jpg')) {
      s.thumbnail = params.newThumbnail;
    }
    s.updatedAt = todayStr;
    updateAllSeries(all);
    if (params.seoArticle) {
      await persistAdminSeoArticle(undefined, s.slug, params.seoArticle);
    }
    return s;
  }

  const compactList = await readR2Json<Series[]>(R2_BUCKET, 'data/series-compact.json', []);
  const idx = compactList.findIndex((s) => s.id === params.seriesId || s.slug === params.slug);
  if (idx === -1) return null;

  const target = compactList[idx];
  const shardKey = getSlugShardKey(target.slug);
  const shardMap = await readR2Json<Record<string, WatchSeriesPayload>>(R2_BUCKET, shardKey, {});
  const entry = shardMap[target.slug];
  const fullSeries: Series = entry?.series || target;

  const useThumb =
    params.newThumbnail && (!fullSeries.thumbnail || fullSeries.thumbnail === '/avatar.jpg')
      ? params.newThumbnail
      : fullSeries.thumbnail;

  const updatedSeries: Series = {
    ...fullSeries,
    episodes: params.newEpisodes,
    totalEpisodes: params.newEpisodes.length,
    thumbnail: useThumb,
    updatedAt: todayStr,
  };

  const finalArticle = params.seoArticle
    ? { ...params.seoArticle, slug: target.slug }
    : entry?.seoArticle || null;

  compactList[idx] = compactSeriesItem(updatedSeries);
  shardMap[target.slug] = {
    ...(entry || {
      prevSeries: { slug: target.slug, title: target.title, thumbnail: updatedSeries.thumbnail },
      nextSeries: { slug: target.slug, title: target.title, thumbnail: updatedSeries.thumbnail },
      validIndex: idx,
      totalSeries: compactList.length,
    }),
    series: updatedSeries,
    ...(finalArticle ? { seoArticle: finalArticle } : {}),
  };

  const healedOverrides = await readR2Json<Record<string, AdminHealedSeriesOverride>>(
    R2_BUCKET,
    'data/admin-healed-series.json',
    {}
  );
  healedOverrides[target.slug] = {
    id: updatedSeries.id,
    slug: target.slug,
    episodes: params.newEpisodes,
    totalEpisodes: params.newEpisodes.length,
    thumbnail: updatedSeries.thumbnail,
    updatedAt: todayStr,
    healedBy: params.healedBy,
  };

  await Promise.all([
    syncCompactHomeSitemap(R2_BUCKET, compactList),
    writeR2Json(R2_BUCKET, shardKey, shardMap),
    writeR2Json(R2_BUCKET, 'data/admin-healed-series.json', healedOverrides),
    persistAdminSeoArticle(R2_BUCKET, target.slug, params.seoArticle ? finalArticle : null),
  ]);

  return updatedSeries;
}

export async function adminCleanCatalogAsync() {
  const { R2_BUCKET } = getCloudflareEnv();
  const sourceList = R2_BUCKET
    ? await readR2Json<Series[]>(R2_BUCKET, 'data/series-compact.json', [])
    : getAllSeries();

  const seenUrls = new Set<string>();
  let removedEmptyEmbeds = 0;
  let removedDuplicates = 0;
  let emptySeriesRemoved = 0;
  const cleanedSeries: Series[] = [];

  for (const s of sourceList) {
    const validEpisodes: Episode[] = [];
    for (const ep of s.episodes || []) {
      const anyEp = ep as any;
      const rawUrl = (anyEp.originalUrl || anyEp.videoUrl || '').trim();
      const embedUrl = (anyEp.embedUrl || '').trim();

      if (!embedUrl || !rawUrl || embedUrl.includes('about:blank')) {
        removedEmptyEmbeds++;
        continue;
      }

      const normalizedUrl = rawUrl.split('?')[0].replace(/\/$/, '');
      if (seenUrls.has(normalizedUrl)) {
        removedDuplicates++;
        continue;
      }

      seenUrls.add(normalizedUrl);
      validEpisodes.push(ep);
    }

    if (validEpisodes.length > 0) {
      cleanedSeries.push({
        ...s,
        episodes: validEpisodes,
        totalEpisodes: validEpisodes.length,
      });
    } else {
      emptySeriesRemoved++;
    }
  }

  if (cleanedSeries.length > 0 && !cleanedSeries.some((s) => s.featured)) {
    cleanedSeries[0].featured = true;
  }

  if (R2_BUCKET) {
    await syncCompactHomeSitemap(R2_BUCKET, cleanedSeries);
  } else {
    updateAllSeries(cleanedSeries);
  }

  return {
    totalRemainingSeries: cleanedSeries.length,
    totalRemainingEpisodes: seenUrls.size,
    removedDuplicates,
    removedEmptyEmbeds,
    emptySeriesRemoved,
  };
}

export interface AdminSeedChannel {
  name: string;
  directUrl: string;
  category: string;
  addedAt: string;
}

/**
 * Tự động ghi nhận kênh nguồn của các phim Admin duyệt lên R2 (`data/admin-channels.json`)
 * để bot cào nhẹ (`crawl_new_episodes_existing.mjs`) tự động quét thêm các tập/phim dài >= 30 phút cùng kênh.
 */
export async function adminRegisterChannelAsync(channel: {
  name: string;
  directUrl?: string;
  category?: string;
}): Promise<boolean> {
  const cleanUrl = (channel.directUrl || '').trim();
  const cleanName = (channel.name || '').trim();
  if (!cleanUrl || !cleanUrl.includes('facebook.com')) return false;
  if (cleanUrl.includes('61590438917651') || /khu trú ẩn 2am/i.test(cleanName)) return false;

  const { R2_BUCKET } = getCloudflareEnv();
  if (!R2_BUCKET) return false;

  const existing = await readR2Json<AdminSeedChannel[]>(R2_BUCKET, 'data/admin-channels.json', []);
  const normKey = cleanUrl.toLowerCase().replace(/\/$/, '');
  const alreadyExists = existing.some((c) => c.directUrl.toLowerCase().replace(/\/$/, '') === normKey);
  if (alreadyExists) return false;

  existing.unshift({
    name: cleanName || 'Kênh Phim Chọn Lọc',
    directUrl: cleanUrl,
    category: channel.category || 'Phim Ngắn',
    addedAt: new Date().toISOString(),
  });

  await writeR2Json(R2_BUCKET, 'data/admin-channels.json', existing);
  return true;
}
