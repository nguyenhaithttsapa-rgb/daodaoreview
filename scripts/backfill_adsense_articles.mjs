import fs from 'fs';
import path from 'path';
import { extractFranchiseHubCandidate } from './lib_hub_builder.mjs';
import { countArticleWords, upsertLocalSeoArticles } from './lib_adsense_article_writer.mjs';

// Tự động nạp biến môi trường từ .env.local / .env nếu chạy độc lập
for (const envName of ['.env.local', '.env']) {
  const envFile = path.resolve(envName);
  if (fs.existsSync(envFile)) {
    const lines = fs.readFileSync(envFile, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
      }
    }
  }
}

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || '48777b1a8744f7681cd7e137985d181e';
const BUCKET_NAME = process.env.CLOUDFLARE_R2_BUCKET || 'daodaoreview';
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN || '';
const WORKER_ARTICLE_ENDPOINT =
  process.env.WORKER_ARTICLE_ENDPOINT || 'https://daodaoreview.com/api/generate-seo-article';

const DB_PATH = path.resolve('src/data/database.json');
const SEO_ARTICLES_PATH = path.resolve('src/data/seo_articles.json');
const STATUS_PATH = path.resolve('src/data/adsense_backfill_status.json');

const batchArg = process.argv.find((a) => a.startsWith('--batch='));
const BATCH_SIZE = batchArg ? Math.min(30, Math.max(1, parseInt(batchArg.split('=')[1], 10) || 6)) : 6;
const targetPctArg = process.argv.find((a) => a.startsWith('--target-pct='));
const TARGET_COVERAGE_PCT = targetPctArg
  ? Math.min(95, Math.max(35, parseFloat(targetPctArg.split('=')[1]) || 45))
  : 45;
const MAX_DAILY_NEW_ARTICLES = 135; // Nhỏ giọt tự nhiên ~130 bài/ngày để đạt 45% trong ~13-15 ngày, an toàn tuyệt đối với Google Helpful Content

const DEAD_VISIBLE_TEXT_RE =
  /(Video này có thể không tồn tại nữa|This video may no longer exist|don't have permission to view it|không có quyền xem|Video này không nhúng được do có thể chứa|This video cannot be embedded because it may contain content|Nội dung này hiện không khả dụng|This content isn't available right now)/i;

function getShardBucketHex(slug = '') {
  let hash = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    hash ^= slug.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) & 63).toString(16).padStart(2, '0');
}

function parseDurationSec(durStr = '') {
  const parts = String(durStr || '').trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

async function checkPrimaryEmbedAlive(ep) {
  if (!ep) return false;
  const rawUrl = String(ep.originalUrl || ep.videoUrl || '').trim();
  const embedUrl = String(ep.embedUrl || '').trim();
  if ((!rawUrl && !embedUrl) || embedUrl.includes('about:blank')) return false;

  if (ep.platform === 'youtube' || embedUrl.includes('youtube.com/embed/')) {
    const ym = (embedUrl || rawUrl).match(/(?:embed\/|v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    if (!ym) return true;
    try {
      const r = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ym[1]}`)}&format=json`,
        { signal: AbortSignal.timeout(7000) }
      );
      return ![401, 403, 404].includes(r.status);
    } catch {
      return true;
    }
  }

  const pluginUrl = rawUrl
    ? `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(rawUrl)}&show_text=0&autoplay=0`
    : embedUrl;
  try {
    const res = await fetch(pluginUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept-Language': 'vi,en;q=0.9',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return true;
    const html = await res.text();
    const visibleText = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (DEAD_VISIBLE_TEXT_RE.test(visibleText) && html.length < 80000) {
      return false;
    }
    return true;
  } catch {
    return true;
  }
}

async function putObjectR2(key, jsonObj, cacheControl = 'public, max-age=300') {
  if (!API_TOKEN) return false;
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${BUCKET_NAME}/objects/${encodedKey}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${API_TOKEN}`,
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': cacheControl,
        },
        body: JSON.stringify(jsonObj),
        signal: AbortSignal.timeout(15000),
      });
      if (res.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 400 * attempt));
  }
  return false;
}

function buildFourTierPriorityQueue(db, articlesMap) {
  // Đếm số phần của các hệ liệt (franchise) để ưu tiên Tầng 1 cho các bộ thuộc Hệ Liệt Trọn Bộ
  const franchiseCounts = new Map();
  for (const s of db) {
    const fc = extractFranchiseHubCandidate(s?.title || '');
    if (fc?.hubSlug) {
      franchiseCounts.set(fc.hubSlug, (franchiseCounts.get(fc.hubSlug) || 0) + 1);
    }
  }

  // Đánh dấu top 28 phim đầu tiên của mỗi nhóm thể loại để phủ kín các trang /the-loai/...
  const categorySeenCount = new Map();
  const topCategorySlugs = new Set();
  for (const s of db) {
    if (!s?.slug) continue;
    for (const cat of s.categories || []) {
      const c = (categorySeenCount.get(cat) || 0) + 1;
      categorySeenCount.set(cat, c);
      if (c <= 28) topCategorySlugs.add(s.slug);
    }
  }

  const candidates = [];
  const shardCounter = new Map();

  for (let idx = 0; idx < db.length; idx++) {
    const s = db[idx];
    if (!s || !s.slug || !Array.isArray(s.episodes) || s.episodes.length === 0) continue;
    if (articlesMap[s.slug]) continue; // Đã có bài phân tích chuyên sâu

    const ep0 = s.episodes[0];
    const durSec = parseDurationSec(ep0?.duration || '');
    const views = Number(s.totalViews || ep0?.viewsCount || 0);
    const isYoutube =
      ep0?.platform === 'youtube' || String(ep0?.embedUrl || '').includes('youtube.com/embed/');
    const fc = extractFranchiseHubCandidate(s.title || '');
    const franchiseParts = fc?.hubSlug ? franchiseCounts.get(fc.hubSlug) || 0 : 0;
    const isMajorFranchise = franchiseParts >= 6;
    const isFranchiseMember = franchiseParts >= 2;
    const shardHex = getShardBucketHex(s.slug);
    const shardRank = shardCounter.get(shardHex) || 0;
    shardCounter.set(shardHex, shardRank + 1);

    let tier = 4;
    let score = 0;

    // Tầng 1 (VIP Surface ~280-320 bộ): Trang chủ Top 48, Top 220 link SSR đầu, Top 28 mỗi Thể loại, Đại hệ liệt >= 6 phần
    if (idx < 220 || topCategorySlugs.has(s.slug) || isMajorFranchise) {
      tier = 1;
      score = 40000 - Math.min(idx, 2000) + (idx < 48 ? 5000 : 0) + (isMajorFranchise ? 2500 : 0);
    }
    // Tầng 2 (Traffic & Nguồn YouTube bền vững & Hệ liệt 2-5 phần & Phim nhiều tập)
    else if (isYoutube || isFranchiseMember || s.episodes.length >= 2 || views >= 35000) {
      tier = 2;
      score = 25000 + (isYoutube ? 4000 : 0) + (isFranchiseMember ? 1800 : 0) + Math.min(4000, Math.floor(views / 20)) + s.episodes.length * 300;
    }
    // Tầng 3 (Marathon Siêu Dài >= 2 giờ mới nhất)
    else if (durSec >= 7200) {
      tier = 3;
      score = 15000 + Math.min(3600, Math.floor(durSec / 10)) - Math.min(3000, idx);
    }
    // Tầng 4 (Phủ phân tầng đều trên 64 Shard R2 cho Sitemap)
    else {
      tier = 4;
      score = 8000 - shardRank * 25 + Math.min(1000, Math.floor(durSec / 20));
    }

    candidates.push({
      series: s,
      tier,
      score,
      durSec,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

async function requestStrictAiArticle(series) {
  const ep0 = series.episodes?.[0] || {};
  const res = await fetch(WORKER_ARTICLE_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    },
    body: JSON.stringify({
      slug: series.slug,
      title: series.title,
      description: series.description || '',
      channelName: series.channelName || 'Đao Đao Review',
      duration: ep0.duration || '45:00',
      totalEpisodes: series.totalEpisodes || series.episodes?.length || 1,
      categories: series.categories || ['Hoạt Hình 3D', 'Tu Tiên'],
      preferFastModel: true,
      strictAiOnly: true,
    }),
    signal: AbortSignal.timeout(25000),
  });

  if (res.status === 429) {
    return { quotaPaused: true, article: null };
  }
  if (!res.ok) {
    return { quotaPaused: false, article: null };
  }
  const data = await res.json();
  if (data?.quotaPaused || data?.source !== 'workers-ai' || !data?.article) {
    return { quotaPaused: Boolean(data?.quotaPaused), article: null };
  }
  return {
    quotaPaused: false,
    article: data.article,
    wordCount: data.wordCount || countArticleWords(data.article),
    archetypeId: data.archetypeId || 'auto',
    modelUsed: data.modelUsed || 'workers-ai',
  };
}

async function main() {
  if (!fs.existsSync(DB_PATH)) return;
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  const articlesMap = fs.existsSync(SEO_ARTICLES_PATH)
    ? JSON.parse(fs.readFileSync(SEO_ARTICLES_PATH, 'utf8'))
    : {};

  const totalCatalog = db.length;
  const targetArticlesCount = Math.ceil((totalCatalog * TARGET_COVERAGE_PCT) / 100);
  const existingSlugsWithArticles = db.filter((s) => s?.slug && articlesMap[s.slug]).length;
  const currentPct = totalCatalog > 0 ? Number(((existingSlugsWithArticles / totalCatalog) * 100).toFixed(2)) : 0;

  const todayUtc = new Date().toISOString().slice(0, 10);
  let status = fs.existsSync(STATUS_PATH)
    ? JSON.parse(fs.readFileSync(STATUS_PATH, 'utf8'))
    : {};

  if (status.dailyDate !== todayUtc) {
    status.dailyDate = todayUtc;
    status.dailyWrittenCount = 0;
    status.quotaPausedToday = false;
  }

  const queue = buildFourTierPriorityQueue(db, articlesMap);
  const tierBreakdown = {
    tier1Remaining: queue.filter((x) => x.tier === 1).length,
    tier2Remaining: queue.filter((x) => x.tier === 2).length,
    tier3Remaining: queue.filter((x) => x.tier === 3).length,
    tier4Remaining: queue.filter((x) => x.tier === 4).length,
  };

  const syncStatusReport = async (extra = {}) => {
    const latestCovered = db.filter((s) => s?.slug && articlesMap[s.slug]).length;
    const latestPct = totalCatalog > 0 ? Number(((latestCovered / totalCatalog) * 100).toFixed(2)) : 0;
    const payload = {
      totalCatalog,
      coveredCount: latestCovered,
      coveragePct: latestPct,
      targetPct: TARGET_COVERAGE_PCT,
      targetCount: targetArticlesCount,
      remainingToTarget: Math.max(0, targetArticlesCount - latestCovered),
      dailyDate: status.dailyDate,
      dailyWrittenCount: status.dailyWrittenCount || 0,
      dailyCap: MAX_DAILY_NEW_ARTICLES,
      quotaPausedToday: Boolean(status.quotaPausedToday),
      tierBreakdown,
      recentGenerated: Array.isArray(status.recentGenerated) ? status.recentGenerated.slice(0, 20) : [],
      updatedAt: new Date().toISOString(),
      ...extra,
    };
    fs.writeFileSync(STATUS_PATH, JSON.stringify(payload, null, 2), 'utf8');
    await putObjectR2('data/adsense-backfill-status.json', payload, 'public, max-age=30');
    return payload;
  };

  if (existingSlugsWithArticles >= targetArticlesCount) {
    console.log(
      `🎯 [ADSENSE BACKFILL] Đã đạt mục tiêu độ phủ ${currentPct}% (${existingSlugsWithArticles}/${totalCatalog} bộ >= ${TARGET_COVERAGE_PCT}%).`
    );
    await syncStatusReport({ state: 'target_reached' });
    return;
  }

  if ((status.dailyWrittenCount || 0) >= MAX_DAILY_NEW_ARTICLES) {
    console.log(
      `⏳ [ADSENSE BACKFILL] Đã đạt ngưỡng xuất bản tự nhiên trong ngày (${status.dailyWrittenCount}/${MAX_DAILY_NEW_ARTICLES} bài hôm nay). Tạm nghỉ chờ ngày mới.`
    );
    await syncStatusReport({ state: 'daily_cap_reached' });
    return;
  }

  // Tập hợp 60 ký tự mở đầu của mọi bài hiện có để chống trùng lặp câu mở đầu 100%
  const seenOpenings = new Set();
  for (const art of Object.values(articlesMap)) {
    const firstPara = art?.blocks?.[0]?.paragraphs?.[0] || '';
    if (firstPara.length >= 45) {
      seenOpenings.add(firstPara.slice(0, 60).toLowerCase());
    }
  }

  let writtenInBatch = 0;
  let skippedDead = 0;
  const recentGenerated = Array.isArray(status.recentGenerated) ? [...status.recentGenerated] : [];

  console.log(
    `✍️ [ADSENSE BACKFILL] Độ phủ hiện tại: ${existingSlugsWithArticles}/${totalCatalog} (${currentPct}%) -> Mục tiêu: ${targetArticlesCount} (${TARGET_COVERAGE_PCT}%). Bắt đầu xử lý lô ${BATCH_SIZE} phim...`
  );

  for (const item of queue) {
    if (writtenInBatch >= BATCH_SIZE) break;
    if ((status.dailyWrittenCount || 0) >= MAX_DAILY_NEW_ARTICLES) break;

    const s = item.series;
    // Khám sống video trước khi viết bài — tuyệt đối không phí Neurons AI vào video chết link!
    const isAlive = await checkPrimaryEmbedAlive(s.episodes?.[0]);
    if (!isAlive) {
      skippedDead++;
      continue;
    }

    const aiOut = await requestStrictAiArticle(s);
    if (aiOut.quotaPaused) {
      status.quotaPausedToday = true;
      console.log(
        `⏸ [ADSENSE BACKFILL] Hạn mức Neurons miễn phí trong ngày trên Cloudflare Workers AI tạm đầy. Tự động chờ chu kỳ 00:00 UTC (07:00 sáng VN) để bảo đảm 100% bài viết LLM độc bản!`
      );
      await syncStatusReport({ state: 'ai_quota_paused' });
      return;
    }

    if (!aiOut.article || aiOut.wordCount < 480) {
      continue;
    }

    const firstPara = aiOut.article?.blocks?.[0]?.paragraphs?.[0] || '';
    const openKey = firstPara.slice(0, 60).toLowerCase();
    if (openKey.length >= 45 && seenOpenings.has(openKey)) {
      continue;
    }
    if (openKey.length >= 45) seenOpenings.add(openKey);

    // Lưu vào seo_articles.json cục bộ + đẩy thẳng articles/{slug}.json lên R2 để live tức thì trên /watch/{slug} (KHÔNG CHẠM VÀO BẤT KỲ URL NÀO!)
    articlesMap[s.slug] = aiOut.article;
    upsertLocalSeoArticles({ [s.slug]: aiOut.article });
    await putObjectR2(`articles/${s.slug}.json`, aiOut.article, 'public, max-age=300');

    writtenInBatch++;
    status.dailyWrittenCount = (status.dailyWrittenCount || 0) + 1;
    status.quotaPausedToday = false;

    recentGenerated.unshift({
      slug: s.slug,
      title: s.title,
      tier: item.tier,
      wordCount: aiOut.wordCount,
      archetypeId: aiOut.archetypeId,
      modelUsed: aiOut.modelUsed,
      headline: aiOut.article.headline,
      generatedAt: new Date().toISOString(),
    });

    console.log(
      `✅ [TẦNG ${item.tier}] Đã viết & xuất bản R2: /watch/${s.slug} (${aiOut.wordCount} từ • khung: ${aiOut.archetypeId} • model: ${aiOut.modelUsed})`
    );
  }

  status.recentGenerated = recentGenerated.slice(0, 25);
  const finalReport = await syncStatusReport({ state: 'active', lastBatchWritten: writtenInBatch, skippedDead });
  console.log(
    `📊 [ADSENSE BACKFILL] Hoàn tất lô: +${writtenInBatch} bài độc bản mới (bỏ qua ${skippedDead} link chết). Độ phủ mới: ${finalReport.coveredCount}/${finalReport.totalCatalog} (${finalReport.coveragePct}%).`
  );
}

main().catch((err) => {
  console.error('⚠️ [ADSENSE BACKFILL ERROR]:', err?.message || err);
});
