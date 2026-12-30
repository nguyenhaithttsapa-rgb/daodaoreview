import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { buildHubsIndex, buildEdgeSearchIndex } from './lib_hub_builder.mjs';

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || '48777b1a8744f7681cd7e137985d181e';
const BUCKET_NAME = process.env.CLOUDFLARE_R2_BUCKET || 'daodaoreview';
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;

const DB_PATH = path.resolve('src/data/database.json');
const REDIRECTS_PATH = path.resolve('src/data/slug_redirects.json');
const SEO_ARTICLES_PATH = path.resolve('src/data/seo_articles.json');
const PRIORITY_WATCHLIST_PATH = path.resolve('src/data/priority_watchlist.json');
const THUMB_DIR = path.resolve('public/thumbnails');
const MANIFEST_PATH = path.resolve('src/data/r2_sync_manifest.json');

const FORCE_FULL = process.argv.includes('--full');
const SKIP_THUMBS = process.argv.includes('--data-only');
// Rate limit safe: Cloudflare api.cloudflare.com allows ~1200 req/5min (~4 req/s)
const CONCURRENCY = Number(process.env.R2_CONCURRENCY || 3);
const DELAY_MS = Number(process.env.R2_DELAY_MS || 280);

function hashString(str) {
  return crypto.createHash('md5').update(str).digest('hex');
}

function getSlugShardKey(slug) {
  let hash = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    hash ^= slug.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bucket = (hash >>> 0) & 63;
  return `data/shards/${bucket.toString(16).padStart(2, '0')}.json`;
}

function getSafeThumbnail(url, seed) {
  if (url && typeof url === 'string') {
    const trimmed = url.trim();
    if (trimmed.startsWith('/api/thumbnail/')) return trimmed;
    const thumbMatch = trimmed.match(/\/thumbnails\/([^/.?]+)\.(jpg|jpeg|png|webp)/i);
    if (thumbMatch) return `/api/thumbnail/${thumbMatch[1]}`;
    const vMatch = trimmed.match(/(?:\/reel\/|\/videos\/|[?&]v=)(\d{8,25})/);
    if (vMatch) return `/api/thumbnail/${vMatch[1]}`;
  }
  const idMatch = String(seed || '').match(/(\d{5,}(?:_\d{5,})?)/);
  if (idMatch) return `/api/thumbnail/${idMatch[1].replace(/_/g, '')}`;
  return '/avatar.jpg';
}

function normalizeSeriesList(list) {
  return list.map((s) => {
    const seed = s.id || s.title || '';
    const safeThumb = getSafeThumbnail(s.thumbnail || s.coverImage, seed);
    let totalViews = 0;
    const normalizedEpisodes = Array.isArray(s.episodes)
      ? s.episodes.map((ep) => {
          totalViews += ep.viewsCount || 0;
          return {
            ...ep,
            thumbnail: getSafeThumbnail(ep.thumbnail || safeThumb, ep.id || ep.originalUrl || seed),
          };
        })
      : [];

    return {
      ...s,
      thumbnail: safeThumb,
      totalViews,
      ...(s.coverImage !== undefined ? { coverImage: safeThumb } : {}),
      episodes: normalizedEpisodes,
    };
  });
}

let rateLimitPauseUntil = 0;

async function putObjectR2(key, body, contentType, cacheControl) {
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${BUCKET_NAME}/objects/${encodedKey}`;

  for (let attempt = 1; attempt <= 6; attempt++) {
    const waitMs = rateLimitPauseUntil - Date.now();
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }

    try {
      const headers = {
        Authorization: `Bearer ${API_TOKEN}`,
        'Content-Type': contentType,
      };
      if (cacheControl) headers['Cache-Control'] = cacheControl;

      const res = await fetch(url, {
        method: 'PUT',
        headers,
        body,
        signal: AbortSignal.timeout(30000),
      });

      if (res.ok) return true;

      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('retry-after') || 30);
        const pauseMs = (isNaN(retryAfter) ? 30 : retryAfter) * 1000 + 2000;
        rateLimitPauseUntil = Math.max(rateLimitPauseUntil, Date.now() + pauseMs);
        console.warn(`⏳ [R2 429] Pausing ${(pauseMs / 1000).toFixed(0)}s before retrying ${key}...`);
        await new Promise((r) => setTimeout(r, pauseMs));
        continue;
      }

      const errTxt = await res.text().catch(() => '');
      if (attempt === 6) {
        throw new Error(`HTTP ${res.status} for ${key}: ${errTxt.slice(0, 200)}`);
      }
    } catch (err) {
      if (attempt === 6) throw err;
    }
    await new Promise((r) => setTimeout(r, 800 * attempt));
  }
  return false;
}

async function runPool(items, workerFn, concurrency, delayMs) {
  let index = 0;
  let completed = 0;
  let failed = 0;

  async function next() {
    while (index < items.length) {
      const i = index++;
      try {
        await workerFn(items[i], i);
        completed++;
      } catch (err) {
        failed++;
        console.error(`❌ [R2 SYNC ERROR]: ${err.message}`);
      }
      if (delayMs > 0) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () => next());
  await Promise.all(workers);
  return { completed, failed };
}

async function main() {
  if (!API_TOKEN) {
    console.error('❌ Missing CLOUDFLARE_API_TOKEN environment variable.');
    process.exit(1);
  }

  const manifest = fs.existsSync(MANIFEST_PATH) && !FORCE_FULL
    ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
    : { thumbnails: {}, shards: {}, meta: {} };

  if (!manifest.thumbnails) manifest.thumbnails = {};
  if (!manifest.shards) manifest.shards = {};
  if (!manifest.meta) manifest.meta = {};

  console.log('📦 Reading database.json...');
  const rawDb = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  const slugRedirectMap = fs.existsSync(REDIRECTS_PATH)
    ? JSON.parse(fs.readFileSync(REDIRECTS_PATH, 'utf8'))
    : {};

  // Bảo toàn 2 chiều: Tự động hợp nhất các bộ phim được thêm trực tiếp từ trang quản trị web (daodaoreview.com/admin) trên R2 về database.json cục bộ
  try {
    const r2CompactUrl = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${BUCKET_NAME}/objects/data/series-compact.json`;
    const r2Res = await fetch(r2CompactUrl, {
      headers: { Authorization: `Bearer ${API_TOKEN}` },
      signal: AbortSignal.timeout(15000),
    });
    if (r2Res.ok) {
      const remoteList = await r2Res.json();
      if (Array.isArray(remoteList)) {
        const localIds = new Set(rawDb.map((s) => s.id));
        const localSlugs = new Set(rawDb.map((s) => s.slug));
        const missingWebAdminItems = remoteList.filter(
          (rs) =>
            rs &&
            rs.id &&
            !localIds.has(rs.id) &&
            !localSlugs.has(rs.slug) &&
            !slugRedirectMap[rs.slug] &&
            (String(rs.id).startsWith('series-2am-') || /^series-\d+/.test(String(rs.id)))
        );

        if (missingWebAdminItems.length > 0) {
          for (const item of missingWebAdminItems.reverse()) {
            let fullItem = item;
            try {
              const shardKey = getSlugShardKey(item.slug).split('/').map(encodeURIComponent).join('/');
              const shardRes = await fetch(
                `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${BUCKET_NAME}/objects/${shardKey}`,
                { headers: { Authorization: `Bearer ${API_TOKEN}` }, signal: AbortSignal.timeout(10000) }
              );
              if (shardRes.ok) {
                const shardMap = await shardRes.json();
                if (shardMap?.[item.slug]?.series) {
                  fullItem = shardMap[item.slug].series;
                }
              }
            } catch {}
            rawDb.unshift(fullItem);
          }
          fs.writeFileSync(DB_PATH, JSON.stringify(rawDb, null, 2), 'utf8');
          console.log(`🔄 Merged ${missingWebAdminItems.length} web-admin series from R2 into local database.json!`);
        }
      }
    }
  } catch (mergeErr) {
    console.warn(`⚠️ R2 web-admin merge check skipped: ${mergeErr.message}`);
  }

  // Bảo toàn 2 chiều các bộ phim bị chết link đã được Bot Bác Sĩ trên Web Admin (/admin) thay nguồn YouTube / tập dự phòng
  try {
    const r2HealedUrl = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${BUCKET_NAME}/objects/data/admin-healed-series.json`;
    const r2HealedRes = await fetch(r2HealedUrl, {
      headers: { Authorization: `Bearer ${API_TOKEN}` },
      signal: AbortSignal.timeout(12000),
    });
    if (r2HealedRes.ok) {
      const healedMap = await r2HealedRes.json();
      if (healedMap && typeof healedMap === 'object') {
        let appliedHeals = 0;
        for (const s of rawDb) {
          const override = healedMap[s.slug];
          if (!override || !Array.isArray(override.episodes) || override.episodes.length === 0) continue;
          const curFirstEmbed = s.episodes?.[0]?.embedUrl || '';
          const newFirstEmbed = override.episodes[0]?.embedUrl || '';
          if (newFirstEmbed && curFirstEmbed !== newFirstEmbed) {
            s.episodes = override.episodes;
            s.totalEpisodes = override.totalEpisodes || override.episodes.length;
            if (override.thumbnail && (!s.thumbnail || s.thumbnail === '/avatar.jpg')) {
              s.thumbnail = override.thumbnail;
            }
            s.updatedAt = override.updatedAt || s.updatedAt;
            appliedHeals++;
          }
        }
        if (appliedHeals > 0) {
          fs.writeFileSync(DB_PATH, JSON.stringify(rawDb, null, 2), 'utf8');
          console.log(`🩺 Merged ${appliedHeals} Web Admin YouTube dead-link replacements from R2 into local database.json!`);
        }
      }
    }
  } catch (healMergeErr) {
    console.warn(`⚠️ R2 admin-healed-series merge skipped: ${healMergeErr.message}`);
  }

  const allSeries = normalizeSeriesList(rawDb);
  const totalSeries = allSeries.length;
  const seoArticlesMap = fs.existsSync(SEO_ARTICLES_PATH)
    ? JSON.parse(fs.readFileSync(SEO_ARTICLES_PATH, 'utf8'))
    : {};

  // Bảo toàn 2 chiều bài phân tích chuẩn AdSense được tạo từ trang quản trị Web Admin (data/admin-seo-articles.json trên R2)
  try {
    const r2AdminArtUrl = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${BUCKET_NAME}/objects/data/admin-seo-articles.json`;
    const r2ArtRes = await fetch(r2AdminArtUrl, {
      headers: { Authorization: `Bearer ${API_TOKEN}` },
      signal: AbortSignal.timeout(12000),
    });
    if (r2ArtRes.ok) {
      const remoteArticles = await r2ArtRes.json();
      if (remoteArticles && typeof remoteArticles === 'object') {
        let mergedArtCount = 0;
        for (const [aSlug, aObj] of Object.entries(remoteArticles)) {
          if (aSlug && aObj && (!seoArticlesMap[aSlug] || aObj.updatedAt >= (seoArticlesMap[aSlug].updatedAt || ''))) {
            seoArticlesMap[aSlug] = aObj;
            mergedArtCount++;
          }
        }
        if (mergedArtCount > 0) {
          fs.writeFileSync(SEO_ARTICLES_PATH, JSON.stringify(seoArticlesMap, null, 2), 'utf8');
          console.log(`📝 Merged ${mergedArtCount} AdSense articles from Web Admin R2 into local seo_articles.json!`);
        }
      }
    }
  } catch (artMergeErr) {
    console.warn(`⚠️ R2 admin-seo-articles merge skipped: ${artMergeErr.message}`);
  }

  console.log(`🎬 Loaded ${totalSeries} series & ${Object.keys(seoArticlesMap).length} SEO articles.`);

  // 0a. Đọc danh sách phim VIP ưu tiên (giữ nguyên URL/slug, chỉ ghim lên top #1–#4 trên SSR, Sitemap & Video Sitemap)
  const prioritySlugs = fs.existsSync(PRIORITY_WATCHLIST_PATH)
    ? JSON.parse(fs.readFileSync(PRIORITY_WATCHLIST_PATH, 'utf8'))
        .filter((w) => w && w.active !== false && w.slug)
        .map((w) => w.slug)
        .reverse()
    : [];
  const prioritySlugSet = new Set(prioritySlugs);
  const seriesBySlugMap = new Map();
  for (const s of allSeries) {
    if (s && s.slug && !seriesBySlugMap.has(s.slug)) seriesBySlugMap.set(s.slug, s);
  }
  const prioritySeriesList = prioritySlugs.map((sl) => seriesBySlugMap.get(sl)).filter(Boolean);
  const prioritizedSeries = [
    ...prioritySeriesList,
    ...allSeries.filter((s) => s && s.slug && !prioritySlugSet.has(s.slug)),
  ];
  if (prioritySeriesList.length > 0) {
    console.log(`⭐ Pinned ${prioritySeriesList.length} priority watchlist movies to top #1–#${prioritySeriesList.length} for SSR & Sitemaps.`);
  }

  // 0. Build Hubs Index (Franchise Hubs) & Lightweight Edge Search Index
  const hubsIndex = buildHubsIndex(allSeries);
  const hubsIndexStr = JSON.stringify(hubsIndex);
  const edgeSearchIndex = buildEdgeSearchIndex(allSeries);
  const edgeSearchIndexStr = JSON.stringify(edgeSearchIndex);

  // 1. Build home-ssr.json (kèm sẵn Top 12 Reels, Top 12 Hệ Liệt và Tổng số phim để Trang Chủ tải 0 KB JSON ngầm!)
  const initialSeries = prioritizedSeries.slice(0, 48).map((s) => ({
    id: s.id,
    slug: s.slug,
    title: s.title,
    description: s.description ? s.description.slice(0, 130) : '',
    thumbnail: s.thumbnail,
    channelName: s.channelName,
    categories: s.categories || [],
    genres: s.genres || [],
    totalEpisodes: s.totalEpisodes || s.episodes?.length || 1,
    totalViews: s.totalViews || 0,
    updatedAt: s.updatedAt,
    episodes: (s.episodes || []).slice(0, 1),
  }));
  const seoLinks = prioritizedSeries.slice(0, 300).map((s) => ({
    slug: s.slug,
    title: (s.title || '').slice(0, 90),
  }));
  const featuredHubs = hubsIndex.franchises.slice(0, 12).map((h) => ({
    hubSlug: h.hubSlug,
    title: h.title,
    partCount: h.partCount,
    totalEpisodes: h.totalEpisodes,
    totalDurationLabel: h.totalDurationLabel,
    thumbnail: h.thumbnail,
    primaryCategorySlug: h.primaryCategorySlug,
  }));
  const initialShortEpisodes = edgeSearchIndex.topShorts.slice(0, 12);
  const homeSsrStr = JSON.stringify({
    initialSeries,
    seoLinks,
    totalCatalogCount: totalSeries,
    initialShortEpisodes,
    featuredHubs,
  });

  // 2. Build series-compact.json
  const compactList = allSeries.map((s) => {
    const eps = Array.isArray(s.episodes) ? s.episodes : [];
    const compactEps = [];
    if (eps[0]) compactEps.push(eps[0]);
    for (let i = 1; i < eps.length; i++) {
      if (eps[i].aspectRatio === '9:16') compactEps.push(eps[i]);
    }
    return {
      id: s.id,
      slug: s.slug,
      title: s.title,
      description: s.description ? s.description.slice(0, 140) : '',
      thumbnail: s.thumbnail,
      channelName: s.channelName,
      categories: s.categories || [],
      genres: s.genres || [],
      totalEpisodes: s.totalEpisodes || eps.length || 1,
      totalViews: s.totalViews || 0,
      updatedAt: s.updatedAt,
      episodes: compactEps,
    };
  });
  const compactStr = JSON.stringify(compactList);

function escapeXml(str) {
  return String(str || '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function parseDurationToGoogleSeconds(durStr) {
  if (!durStr) return 1800;
  const parts = String(durStr).trim().split(':').map(Number);
  if (parts.some(isNaN)) return 1800;
  let sec = 1800;
  if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
  else if (parts.length === 2) sec = parts[0] * 60 + parts[1];
  return Math.min(28800, Math.max(1, sec));
}

function buildVideoSitemapXml(seriesList) {
  const baseUrl = 'https://daodaoreview.com';
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">',
  ];

  for (const s of seriesList) {
    if (!s || !s.slug || !s.episodes?.length) continue;
    const ep = s.episodes[0];
    if (!ep?.embedUrl) continue;

    const watchUrl = `${baseUrl}/watch/${s.slug}`;
    const thumbUrl = s.thumbnail?.startsWith('http') ? s.thumbnail : `${baseUrl}${s.thumbnail}`;
    const rawTitle = (s.title || 'Phim Review 3D').trim().slice(0, 100);
    const rawDesc = (s.description || s.title || 'Xem trọn bộ phim thuyết minh chất lượng cao tại Dao Dao Review.').trim().slice(0, 2000);
    const durSec = parseDurationToGoogleSeconds(ep.duration);
    const pubDate = (ep.publishedAt || s.updatedAt || '2026-10-01').slice(0, 10);

    lines.push('<url>');
    lines.push(`<loc>${escapeXml(watchUrl)}</loc>`);
    lines.push('<video:video>');
    lines.push(`<video:thumbnail_loc>${escapeXml(thumbUrl)}</video:thumbnail_loc>`);
    lines.push(`<video:title>${escapeXml(rawTitle)}</video:title>`);
    lines.push(`<video:description>${escapeXml(rawDesc)}</video:description>`);
    lines.push(`<video:player_loc>${escapeXml(ep.embedUrl)}</video:player_loc>`);
    lines.push(`<video:duration>${durSec}</video:duration>`);
    lines.push(`<video:publication_date>${escapeXml(pubDate)}</video:publication_date>`);
    lines.push('<video:family_friendly>yes</video:family_friendly>');
    lines.push('</video:video>');
    lines.push('</url>');
  }

  lines.push('</urlset>');
  return lines.join('\n');
}

  // 3. Build sitemap-slugs.json, prebuilt data/sitemap.xml, pre-sliced data/catalog-pages/page-N.json & video-sitemap.xml
  // Loại bỏ hoàn toàn mọi slug đang nằm trong slug_redirects.json để đảm bảo 100% URL trong sitemap trả HTTP 200 (tránh lỗi GSC "Trang có lệnh chuyển hướng")
  const indexablePrioritizedSeries = prioritizedSeries.filter((s) => s && s.slug && !slugRedirectMap[s.slug]);
  const skippedRedirectCount = prioritizedSeries.length - indexablePrioritizedSeries.length;
  if (skippedRedirectCount > 0) {
    console.log(`🧹 Excluded ${skippedRedirectCount} redirected slugs from sitemap.xml & video-sitemap.xml (0 redirects in sitemap).`);
  }
  const sitemapList = indexablePrioritizedSeries
    .map((s) => ({ slug: s.slug, updatedAt: s.updatedAt }));
  const sitemapStr = JSON.stringify(sitemapList);
  const videoSitemapStr = buildVideoSitemapXml(indexablePrioritizedSeries);
  const redirectsStr = JSON.stringify(slugRedirectMap);

  function buildMainSitemapXml() {
    const baseUrl = 'https://daodaoreview.com';
    const nowDateStr = new Date().toISOString().slice(0, 10);
    const staticLegalDateStr = '2026-12-01';
    const catSlugs = [
      'tu-tien-3d',
      'tien-hiep-tien-su-xuong-nui',
      'mat-the-phao-dai-di-dong',
      'xuyen-khong-co-dai',
      'bao-thu-trung-sinh',
      'ngon-tinh-tong-tai',
      'cung-dau-gia-dau',
    ];
    const emitted = new Set();
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      `<url><loc>${baseUrl}/</loc><lastmod>${nowDateStr}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>`,
    ];

    for (const sl of prioritySlugs) {
      if (!sl || emitted.has(sl) || !seriesBySlugMap.has(sl) || slugRedirectMap[sl]) continue;
      emitted.add(sl);
      xml.push(
        `<url><loc>${escapeXml(`${baseUrl}/watch/${sl}`)}</loc><lastmod>${nowDateStr}</lastmod><changefreq>hourly</changefreq><priority>1.0</priority></url>`
      );
    }

    xml.push(
      `<url><loc>${baseUrl}/bang-xep-hang</loc><lastmod>${nowDateStr}</lastmod><changefreq>daily</changefreq><priority>0.98</priority></url>`,
      `<url><loc>${baseUrl}/bo-phim</loc><lastmod>${nowDateStr}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`,
      `<url><loc>${baseUrl}/muc-luc</loc><lastmod>${nowDateStr}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`
    );

    for (const cs of catSlugs) {
      xml.push(
        `<url><loc>${baseUrl}/the-loai/${cs}</loc><lastmod>${nowDateStr}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`
      );
    }

    for (const hub of hubsIndex.franchises || []) {
      if (hub?.hubSlug) {
        const hDate = String(hub.updatedAt || nowDateStr).slice(0, 10);
        xml.push(
          `<url><loc>${escapeXml(`${baseUrl}/bo-phim/${hub.hubSlug}`)}</loc><lastmod>${escapeXml(hDate)}</lastmod><changefreq>daily</changefreq><priority>0.95</priority></url>`
        );
      }
    }
    const pillarHeaderEndIdx = xml.length;

    const enriched = [];
    const standard = [];
    for (const s of indexablePrioritizedSeries) {
      if (!s?.slug || emitted.has(s.slug)) continue;
      emitted.add(s.slug);
      const art = seoArticlesMap[s.slug];
      const sDate = String(s.updatedAt || staticLegalDateStr).slice(0, 10);
      if (art) {
        const aDate = String(art.updatedAt || nowDateStr).slice(0, 10);
        const bestDate = aDate >= sDate ? aDate : sDate;
        enriched.push({ slug: s.slug, lastMod: bestDate });
      } else {
        standard.push({ slug: s.slug, lastMod: sDate });
      }
    }

    enriched.sort((a, b) => b.lastMod.localeCompare(a.lastMod));

    for (const item of enriched) {
      xml.push(
        `<url><loc>${escapeXml(`${baseUrl}/watch/${item.slug}`)}</loc><lastmod>${escapeXml(item.lastMod)}</lastmod><changefreq>weekly</changefreq><priority>0.95</priority></url>`
      );
    }
    for (const item of standard) {
      xml.push(
        `<url><loc>${escapeXml(`${baseUrl}/watch/${item.slug}`)}</loc><lastmod>${escapeXml(item.lastMod)}</lastmod><changefreq>weekly</changefreq><priority>0.85</priority></url>`
      );
    }

    for (const sp of [
      ['/about', '0.4'],
      ['/privacy-policy', '0.3'],
      ['/terms', '0.3'],
      ['/dmca', '0.3'],
      ['/contact', '0.4'],
    ]) {
      xml.push(
        `<url><loc>${baseUrl}${sp[0]}</loc><lastmod>${staticLegalDateStr}</lastmod><changefreq>monthly</changefreq><priority>${sp[1]}</priority></url>`
      );
    }

    // English Edition (/en) AdSense & International SEO Pillar Routes (curated high-value pages only — zero crawl-budget bloat)
    const enPillarRoutes = [
      ['/en', nowDateStr, 'daily', '0.90'],
      ['/en/series', nowDateStr, 'daily', '0.85'],
      ['/en/genre/3d-cultivation', nowDateStr, 'daily', '0.85'],
      ['/en/genre/xianxia-swordplay', nowDateStr, 'daily', '0.85'],
      ['/en/genre/apocalypse-survival', nowDateStr, 'daily', '0.85'],
      ['/en/genre/time-travel-historical', nowDateStr, 'daily', '0.85'],
      ['/en/genre/rebirth-revenge', nowDateStr, 'daily', '0.85'],
      ['/en/genre/modern-ceo-romance', nowDateStr, 'daily', '0.85'],
      ['/en/genre/palace-intrigue', nowDateStr, 'daily', '0.85'],
      ['/en/about', nowDateStr, 'monthly', '0.50'],
      ['/en/privacy-policy', nowDateStr, 'monthly', '0.40'],
      ['/en/terms', nowDateStr, 'monthly', '0.40'],
      ['/en/dmca', nowDateStr, 'monthly', '0.40'],
      ['/en/contact', nowDateStr, 'monthly', '0.50'],
    ];
    for (const [p, d, freq, prio] of enPillarRoutes) {
      xml.push(
        `<url><loc>${baseUrl}${p}</loc><lastmod>${d}</lastmod><changefreq>${freq}</changefreq><priority>${prio}</priority></url>`
      );
    }

    const curatedEnWatchSlugs = [
      'than-an-40-tap-thuyet-minh-trieu-lo-tu-vuong-an-vu-full-tron-bo',
      'hoa-thanh-ca-thuyet-minh-tong-y-nhan-ton-to-quan-youku',
      '537k-luot-xem-7k-cam-xuc-tien-nghich-tap-1-20-thuyet-minh-full-4k-phim-1792',
      'trung-sinh-vit-con-xau-xi-loi-nguoc-dong-thanh-van-nguoi-me-full-tron-bo',
      'tu-tien-hai-van-nam-ve-hien-dai-lao-to-lang-tieu-cuoi-rong-trang-full-tron-bo',
      'vet-sach-app-vay-doi-mat-the-ai-ngo-bung-phat-som-2-ngay-full-tron-bo',
      'bi-co-trung-can-bien-dang-khien-4-anh-em-tron-cuoi-lay-chu-ut-full-tron-bo',
      'bac-si-thien-tai-xuyen-khong-ve-nam-1978-ly-huong-nam-mua-1-tron-bo',
    ];
    for (const cSlug of curatedEnWatchSlugs) {
      if (seriesBySlugMap.has(cSlug) && !slugRedirectMap[cSlug]) {
        xml.push(
          `<url><loc>${escapeXml(`${baseUrl}/en/watch/${cSlug}`)}</loc><lastmod>${nowDateStr}</lastmod><changefreq>weekly</changefreq><priority>0.85</priority></url>`
        );
      }
    }

    xml.push('</urlset>');
    return {
      combinedXml: xml.join('\n'),
      editorialXml: [
        ...xml.slice(0, pillarHeaderEndIdx),
        ...enriched.map(
          (item) =>
            `<url><loc>${escapeXml(`${baseUrl}/watch/${item.slug}`)}</loc><lastmod>${escapeXml(item.lastMod)}</lastmod><changefreq>weekly</changefreq><priority>0.95</priority></url>`
        ),
        ...enPillarRoutes.map(
          ([p, d, freq, prio]) =>
            `<url><loc>${baseUrl}${p}</loc><lastmod>${d}</lastmod><changefreq>${freq}</changefreq><priority>${prio}</priority></url>`
        ),
        ...curatedEnWatchSlugs
          .filter((cSlug) => seriesBySlugMap.has(cSlug) && !slugRedirectMap[cSlug])
          .map(
            (cSlug) =>
              `<url><loc>${escapeXml(`${baseUrl}/en/watch/${cSlug}`)}</loc><lastmod>${nowDateStr}</lastmod><changefreq>weekly</changefreq><priority>0.85</priority></url>`
          ),
        '</urlset>',
      ].join('\n'),
      archiveXml: [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...standard.map(
          (item) =>
            `<url><loc>${escapeXml(`${baseUrl}/watch/${item.slug}`)}</loc><lastmod>${escapeXml(item.lastMod)}</lastmod><changefreq>weekly</changefreq><priority>0.80</priority></url>`
        ),
        ...[
          ['/about', '0.5'],
          ['/privacy-policy', '0.3'],
          ['/terms', '0.3'],
          ['/dmca', '0.3'],
          ['/contact', '0.4'],
        ].map(
          (sp) =>
            `<url><loc>${baseUrl}${sp[0]}</loc><lastmod>${staticLegalDateStr}</lastmod><changefreq>monthly</changefreq><priority>${sp[1]}</priority></url>`
        ),
        '</urlset>',
      ].join('\n'),
      sitemapIndexXml: [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        `<sitemap><loc>${baseUrl}/priority-sitemap.xml</loc><lastmod>${nowDateStr}</lastmod></sitemap>`,
        `<sitemap><loc>${baseUrl}/sitemap-editorial.xml</loc><lastmod>${nowDateStr}</lastmod></sitemap>`,
        `<sitemap><loc>${baseUrl}/sitemap-archive.xml</loc><lastmod>${nowDateStr}</lastmod></sitemap>`,
        `<sitemap><loc>${baseUrl}/video-sitemap.xml</loc><lastmod>${nowDateStr}</lastmod></sitemap>`,
        '</sitemapindex>',
      ].join('\n'),
    };
  }

  const builtSitemaps = buildMainSitemapXml();
  const mainSitemapXmlStr = builtSitemaps.combinedXml;
  const editorialSitemapXmlStr = builtSitemaps.editorialXml;
  const archiveSitemapXmlStr = builtSitemaps.archiveXml;
  const sitemapIndexXmlStr = builtSitemaps.sitemapIndexXml;

  // Pre-slice /muc-luc catalog pages (~25 KB each -> < 0.35ms Worker cold-start CPU!)
  const CATALOG_PAGE_SIZE = 200;
  const catalogWithArt = [];
  const catalogWithoutArt = [];
  for (const rec of edgeSearchIndex.records || []) {
    if (!rec?.slug || slugRedirectMap[rec.slug]) continue;
    const art = seoArticlesMap[rec.slug];
    const liteItem = {
      id: rec.id,
      slug: rec.slug,
      title: rec.title,
      headline: art?.headline || '',
      hasArticle: Boolean(art),
      category: rec.categories?.[0] || '',
      duration: rec.duration || '',
      totalEpisodes: rec.totalEpisodes || 1,
      channelName: rec.channelName || 'Đao Đao Review',
      sortDate: art?.updatedAt || rec.updatedAt || '',
    };
    if (art) catalogWithArt.push(liteItem);
    else catalogWithoutArt.push(liteItem);
  }
  catalogWithArt.sort((a, b) => String(b.sortDate).localeCompare(String(a.sortDate)));
  const orderedCatalog = [...catalogWithArt, ...catalogWithoutArt];
  const totalCatalogPages = Math.max(1, Math.ceil(orderedCatalog.length / CATALOG_PAGE_SIZE));

  const catalogPayloads = [];
  for (let p = 1; p <= totalCatalogPages; p++) {
    const startIdx = (p - 1) * CATALOG_PAGE_SIZE;
    const slice = orderedCatalog.slice(startIdx, startIdx + CATALOG_PAGE_SIZE).map(({ sortDate, ...rest }) => rest);
    const pageBody = JSON.stringify({
      totalItems: orderedCatalog.length,
      totalWithArticle: catalogWithArt.length,
      totalPages: totalCatalogPages,
      pageNum: p,
      startIdx,
      items: slice,
    });
    catalogPayloads.push({
      key: `data/catalog-pages/page-${p}.json`,
      body: pageBody,
      hash: hashString(pageBody),
      contentType: 'application/json; charset=utf-8',
    });
  }

  const metaPayloads = [
    { key: 'data/home-ssr.json', body: homeSsrStr, hash: hashString(homeSsrStr), contentType: 'application/json; charset=utf-8' },
    { key: 'data/hubs-index.json', body: hubsIndexStr, hash: hashString(hubsIndexStr), contentType: 'application/json; charset=utf-8' },
    { key: 'data/search-index.json', body: edgeSearchIndexStr, hash: hashString(edgeSearchIndexStr), contentType: 'application/json; charset=utf-8' },
    { key: 'data/series-compact.json', body: compactStr, hash: hashString(compactStr), contentType: 'application/json; charset=utf-8' },
    { key: 'data/sitemap-slugs.json', body: sitemapStr, hash: hashString(sitemapStr), contentType: 'application/json; charset=utf-8' },
    { key: 'data/slug-redirects.json', body: redirectsStr, hash: hashString(redirectsStr), contentType: 'application/json; charset=utf-8' },
    { key: 'data/sitemap-index.xml', body: sitemapIndexXmlStr, hash: hashString(sitemapIndexXmlStr), contentType: 'application/xml; charset=utf-8' },
    { key: 'data/sitemap-editorial.xml', body: editorialSitemapXmlStr, hash: hashString(editorialSitemapXmlStr), contentType: 'application/xml; charset=utf-8' },
    { key: 'data/sitemap-archive.xml', body: archiveSitemapXmlStr, hash: hashString(archiveSitemapXmlStr), contentType: 'application/xml; charset=utf-8' },
    { key: 'data/sitemap.xml', body: mainSitemapXmlStr, hash: hashString(mainSitemapXmlStr), contentType: 'application/xml; charset=utf-8' },
    { key: 'data/video-sitemap.xml', body: videoSitemapStr, hash: hashString(videoSitemapStr), contentType: 'application/xml; charset=utf-8' },
    ...catalogPayloads,
  ];

  for (const item of metaPayloads) {
    if (manifest.meta[item.key] !== item.hash) {
      await putObjectR2(item.key, item.body, item.contentType, 'public, max-age=30');
      manifest.meta[item.key] = item.hash;
      console.log(`✅ Uploaded ${item.key} (${(Buffer.byteLength(item.body) / 1024).toFixed(1)} KB)`);
    } else {
      console.log(`⏭️ Unchanged ${item.key}`);
    }
  }

  // 4. Precompute same-movie episodes/seasons & same-channel index across ALL series, then build 64 hash shards
  const REL_STOPWORDS = new Set([
    'phim', 'full', 'tron', 'bo', 'review', 'tom', 'tat', 'thuyet', 'minh',
    'moi', 'nhat', 'hay', 'tap', 'phan', 'mua', 'hoat', 'hinh', 'trung',
    'quoc', 'ngan', 'long', 'tieng', 'dai', 'theo', 'doi', 'xem', 'ngay',
  ]);

  function getSeriesTokens(rawTitle) {
    const cleaned = String(rawTitle || '')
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
      .filter((w) => w.length >= 2 && !/^\d+$/.test(w) && !REL_STOPWORDS.has(w))
      .slice(0, 12);

    const p3 = tokens.length >= 3 ? tokens.slice(0, 3).join(' ') : '';
    const bigrams = [];
    for (let k = 0; k < Math.min(tokens.length - 1, 6); k++) {
      bigrams.push(`${tokens[k]}_${tokens[k + 1]}`);
    }
    return { tokens, tokenSet: new Set(tokens), p3, bigrams };
  }

  const parsedMeta = new Array(totalSeries);
  const p3Buckets = new Map();
  const bigramBuckets = new Map();
  const channelBuckets = new Map();

  for (let i = 0; i < totalSeries; i++) {
    const s = allSeries[i];
    if (!s || !s.slug) continue;
    const info = getSeriesTokens(s.title);
    const chKey = String(s.channelName || '').replace(/\s*#\d+(\.\d+)?$/, '').trim().toLowerCase();
    parsedMeta[i] = { ...info, chKey };

    if (info.p3 && info.p3.length >= 9) {
      if (!p3Buckets.has(info.p3)) p3Buckets.set(info.p3, []);
      p3Buckets.get(info.p3).push(i);
    }
    for (const bg of info.bigrams) {
      if (!bigramBuckets.has(bg)) bigramBuckets.set(bg, []);
      const arr = bigramBuckets.get(bg);
      if (arr.length < 120) arr.push(i);
    }
    if (chKey) {
      if (!channelBuckets.has(chKey)) channelBuckets.set(chKey, []);
      const chArr = channelBuckets.get(chKey);
      if (chArr.length < 30) chArr.push(i);
    }
  }

  function toLiteCard(item, isSameMovie) {
    return {
      id: item.id,
      slug: item.slug,
      title: String(item.title || '').slice(0, 130),
      thumbnail: item.thumbnail,
      channelName: item.channelName,
      isSameMovie,
    };
  }

  const shardMaps = new Map();
  for (let i = 0; i < totalSeries; i++) {
    const s = allSeries[i];
    if (!s || !s.slug) continue;
    const prev = allSeries[(i - 1 + totalSeries) % totalSeries];
    const next = allSeries[(i + 1) % totalSeries];
    const shardKey = getSlugShardKey(s.slug);
    if (!shardMaps.has(shardKey)) shardMaps.set(shardKey, {});

    const cur = parsedMeta[i];
    const candidateIdxSet = new Set();
    if (cur.p3 && p3Buckets.has(cur.p3)) {
      for (const idx of p3Buckets.get(cur.p3)) if (idx !== i) candidateIdxSet.add(idx);
    }
    for (const bg of cur.bigrams) {
      const bArr = bigramBuckets.get(bg);
      if (bArr) for (const idx of bArr) if (idx !== i) candidateIdxSet.add(idx);
    }

    const sameMovieMatches = [];
    for (const candIdx of candidateIdxSet) {
      const candMeta = parsedMeta[candIdx];
      if (!candMeta) continue;
      let isSame = Boolean(cur.p3 && cur.p3.length >= 9 && cur.p3 === candMeta.p3);
      if (!isSame && cur.tokenSet.size >= 3 && candMeta.tokenSet.size >= 3) {
        let shared = 0;
        for (const w of cur.tokenSet) if (candMeta.tokenSet.has(w)) shared++;
        if (shared >= 3) {
          const jac = shared / (cur.tokenSet.size + candMeta.tokenSet.size - shared);
          if (jac >= 0.5) isSame = true;
        }
      }
      if (isSame) {
        sameMovieMatches.push(toLiteCard(allSeries[candIdx], true));
        if (sameMovieMatches.length >= 8) break;
      }
    }

    const usedSlugs = new Set([s.slug, ...sameMovieMatches.map((m) => m.slug)]);
    const sameChannelMatches = [];
    if (cur.chKey && channelBuckets.has(cur.chKey)) {
      for (const chIdx of channelBuckets.get(cur.chKey)) {
        const chItem = allSeries[chIdx];
        if (chItem && !usedSlugs.has(chItem.slug)) {
          usedSlugs.add(chItem.slug);
          sameChannelMatches.push(toLiteCard(chItem, false));
          if (sameChannelMatches.length >= 6) break;
        }
      }
    }

    let precomputedRelated = [...sameMovieMatches, ...sameChannelMatches].slice(0, 10);
    if (prioritySlugSet.has(s.slug)) {
      const peerPriorityCards = prioritySeriesList
        .filter((ps) => ps.slug !== s.slug)
        .map((ps) => toLiteCard(ps, false));
      const seenRel = new Set([s.slug]);
      precomputedRelated = [...peerPriorityCards, ...precomputedRelated]
        .filter((item) => {
          if (!item || !item.slug || seenRel.has(item.slug)) return false;
          seenRel.add(item.slug);
          return true;
        })
        .slice(0, 10);
    }

    shardMaps.get(shardKey)[s.slug] = {
      series: s,
      prevSeries: { slug: prev.slug, title: prev.title, thumbnail: prev.thumbnail },
      nextSeries: { slug: next.slug, title: next.title, thumbnail: next.thumbnail },
      validIndex: i,
      totalSeries,
      relatedSeries: precomputedRelated,
      seoArticle: seoArticlesMap[s.slug] || null,
      franchiseHub: hubsIndex.slugToHub[s.slug] || null,
    };
  }

  const shardTasks = [];
  for (const [shardKey, shardObj] of shardMaps.entries()) {
    const body = JSON.stringify(shardObj);
    const h = hashString(body);
    if (manifest.shards[shardKey] !== h) {
      shardTasks.push({ shardKey, body, hash: h });
    }
  }

  console.log(`📦 Shards to upload: ${shardTasks.length}/${shardMaps.size}`);
  if (shardTasks.length > 0) {
    let count = 0;
    const resShards = await runPool(
      shardTasks,
      async (task) => {
        await putObjectR2(task.shardKey, task.body, 'application/json; charset=utf-8');
        manifest.shards[task.shardKey] = task.hash;
        count++;
        if (count % 16 === 0 || count === shardTasks.length) {
          fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest), 'utf8');
          console.log(`   ↳ Shards progress: ${count}/${shardTasks.length}`);
        }
      },
      CONCURRENCY,
      DELAY_MS
    );
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest), 'utf8');
    console.log(`✅ Shards upload finished: ok=${resShards.completed}, failed=${resShards.failed}`);
  }

  // 5. Queue new/changed thumbnails
  if (!SKIP_THUMBS && fs.existsSync(THUMB_DIR)) {
    const files = fs.readdirSync(THUMB_DIR);
    const thumbTasks = [];
    for (const file of files) {
      const fullPath = path.join(THUMB_DIR, file);
      const st = fs.statSync(fullPath);
      if (!st.isFile() || st.size <= 5000) continue;
      if (manifest.thumbnails[file] !== st.size) {
        thumbTasks.push({ file, fullPath, size: st.size });
      }
    }

    console.log(`🖼️ Thumbnails to upload: ${thumbTasks.length}/${files.length}`);
    if (thumbTasks.length > 0) {
      let tCount = 0;
      const resThumbs = await runPool(
        thumbTasks,
        async (task) => {
          const buf = fs.readFileSync(task.fullPath);
          const ext = path.extname(task.file).toLowerCase();
          const contentType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
          await putObjectR2(`thumbnails/${task.file}`, buf, contentType, 'public, max-age=31536000, immutable');
          manifest.thumbnails[task.file] = task.size;
          tCount++;
          if (tCount % 100 === 0 || tCount === thumbTasks.length) {
            fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest), 'utf8');
            console.log(`   ↳ Thumbnails progress: ${tCount}/${thumbTasks.length}`);
          }
        },
        CONCURRENCY,
        DELAY_MS
      );
      fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest), 'utf8');
      console.log(`✅ Thumbnails upload finished: ok=${resThumbs.completed}, failed=${resThumbs.failed}`);
    }
  }

  // 6. Auto-submit newly published / updated clean URLs from sitemap.xml to Bing & Global IndexNow (eliminates Bing Webmaster Tools "not submitted via IndexNow" warning without spamming unchanged URLs)
  try {
    const INDEXNOW_HOST = 'daodaoreview.com';
    const INDEXNOW_KEY = '5d1a03a3348433d435e89b34514de8f0';
    const INDEXNOW_KEY_LOCATION = `https://${INDEXNOW_HOST}/${INDEXNOW_KEY}.txt`;
    if (!manifest.indexNowUrls || typeof manifest.indexNowUrls !== 'object') {
      manifest.indexNowUrls = {};
    }

    const urlEntries = [...mainSitemapXmlStr.matchAll(/<url><loc>(.*?)<\/loc><lastmod>(.*?)<\/lastmod>/g)];
    const deltaUrls = [];
    for (const m of urlEntries) {
      const loc = m[1].replace(/&amp;/g, '&');
      const lastMod = m[2];
      if (manifest.indexNowUrls[loc] !== lastMod) {
        deltaUrls.push({ loc, lastMod });
      }
    }

    if (deltaUrls.length > 0) {
      const batch = deltaUrls.slice(0, 9500);
      const urlList = [...new Set([...batch.map((x) => x.loc), `https://${INDEXNOW_HOST}/sitemap.xml`])];
      const payload = JSON.stringify({
        host: INDEXNOW_HOST,
        key: INDEXNOW_KEY,
        keyLocation: INDEXNOW_KEY_LOCATION,
        urlList,
      });

      const endpoints = ['https://www.bing.com/indexnow', 'https://api.indexnow.org/indexnow'];
      let anyAccepted = false;
      for (const ep of endpoints) {
        try {
          const idxRes = await fetch(ep, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=utf-8' },
            body: payload,
            signal: AbortSignal.timeout(30000),
          });
          console.log(`📡 IndexNow (${ep}): HTTP ${idxRes.status} (${urlList.length} URLs)`);
          if (idxRes.status === 200 || idxRes.status === 202) {
            anyAccepted = true;
          }
        } catch (epErr) {
          console.warn(`⚠️ IndexNow (${ep}) network warning: ${epErr.message}`);
        }
      }

      if (anyAccepted) {
        for (const item of batch) {
          manifest.indexNowUrls[item.loc] = item.lastMod;
        }
        fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest), 'utf8');
        console.log(`✅ IndexNow delta recorded in manifest (${batch.length} new/updated URLs).`);
      }
    } else {
      console.log('⏭️ IndexNow: 0 new/updated URLs since last submission.');
    }
  } catch (idxErr) {
    console.warn(`⚠️ IndexNow auto-submit skipped: ${idxErr.message}`);
  }

  console.log('🎉 R2 sync complete!');
}

main().catch((err) => {
  console.error('❌ Fatal R2 sync error:', err);
  process.exit(1);
});
