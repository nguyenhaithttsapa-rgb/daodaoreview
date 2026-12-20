import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

for (const envName of ['.env.local', '.env']) {
  const envFile = path.resolve(envName);
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || '48777b1a8744f7681cd7e137985d181e';
const BUCKET_NAME = process.env.CLOUDFLARE_R2_BUCKET || 'daodaoreview';
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN || '';

const DB_PATH = path.resolve('src/data/database.json');
const WATCHLIST_PATH = path.resolve('src/data/priority_watchlist.json');
const THUMB_DIR = path.resolve('public/thumbnails');

const VIET_RE =
  /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]|\b(thuyet\s*minh|vietsub|tap\s*\d|tron\s*bo)\b/i;

const REJECT_TRASH_RE =
  /\b(fanmade|nhạc\s*phim|ost|karaoke|trailer|preview|teaser|shorts|hậu\s*trường|behind\s*the\s*scenes|88bet|kubet|nhà\s*cái)\b/i;

function parseDurationSec(durStr = '') {
  const parts = String(durStr || '').trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

async function uploadR2Bytes(key, buf, contentType, cacheControl) {
  if (!API_TOKEN) return false;
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${BUCKET_NAME}/objects/${encodedKey}`;
  try {
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${API_TOKEN}`,
        'Content-Type': contentType,
        ...(cacheControl ? { 'Cache-Control': cacheControl } : {}),
      },
      body: buf,
      signal: AbortSignal.timeout(20000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function cacheYoutubeThumb(videoId) {
  if (!fs.existsSync(THUMB_DIR)) fs.mkdirSync(THUMB_DIR, { recursive: true });
  for (const url of [
    `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  ]) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 10000) continue;
      const fileKey = `yt_${videoId}.jpg`;
      fs.writeFileSync(path.join(THUMB_DIR, fileKey), buf);
      await uploadR2Bytes(
        `thumbnails/${fileKey}`,
        buf,
        'image/jpeg',
        'public, max-age=31536000, immutable'
      );
      return `/api/thumbnail/yt_${videoId}`;
    } catch {}
  }
  return `/api/thumbnail/yt_${videoId}`;
}

async function verifyYoutubeEmbeddable(videoId) {
  try {
    const r = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { signal: AbortSignal.timeout(7000) }
    );
    if (r.status !== 200) return null;
    return await r.json();
  } catch {
    return null;
  }
}

async function searchYoutubeInnertube(query) {
  try {
    const r = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20241120.01.00',
            hl: 'vi',
            gl: 'VN',
          },
        },
        query,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return [];
    const j = await r.json();
    const out = [];
    function walk(o) {
      if (!o || typeof o !== 'object') return;
      if (o.videoRenderer && o.videoRenderer.videoId) {
        const v = o.videoRenderer;
        out.push({
          videoId: v.videoId,
          title: (v.title?.runs || []).map((x) => x.text || '').join('').trim(),
          channel: (v.ownerText?.runs || []).map((x) => x.text || '').join('').trim(),
          duration: v.lengthText?.simpleText || '',
        });
      }
      for (const val of Object.values(o)) walk(val);
    }
    walk(j);
    return out;
  } catch {
    return [];
  }
}

function extractEpisodeCoverage(title = '', markerKind = 'any') {
  // Bỏ qua tập lẻ cắt nhỏ kiểu 10.1, 15.2 để chỉ lấy tập/phần hoàn chỉnh
  if (/\b(?:tập|tap|ep|phần|phan|mùa|mua)\s*\d+\.\d+\b/i.test(title)) return null;

  const rangeRe =
    markerKind === 'part'
      ? /\b(?:phần|phan|mùa|mua|p)\s*(\d{1,3})(?:\s*[-–+~đếnvàto]+\s*(\d{1,3}))?\b/i
      : /\b(?:tập|tap|ep|phần|phan|mùa|mua)\s*(\d{1,3})(?:\s*[-–+~đếnvàto]+\s*(\d{1,3}))?\b/i;
  const m = title.match(rangeRe);
  if (!m) return null;
  let start = parseInt(m[1], 10);
  let end = m[2] ? parseInt(m[2], 10) : start;
  if (end < start) [start, end] = [end, start];
  return { start, end };
}

async function pingIndexNow(urls) {
  const payload = JSON.stringify({
    host: 'daodaoreview.com',
    key: '5d1a03a3348433d435e89b34514de8f0',
    keyLocation: 'https://daodaoreview.com/5d1a03a3348433d435e89b34514de8f0.txt',
    urlList: [...new Set(urls)],
  });
  const headers = { 'Content-Type': 'application/json; charset=utf-8' };
  const endpoints = ['https://www.bing.com/indexnow', 'https://api.indexnow.org/indexnow'];
  await Promise.allSettled(
    endpoints.map(async (endpoint) => {
      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: payload,
          signal: AbortSignal.timeout(8000),
        });
        console.log(`📡 [IndexNow] ${endpoint} -> HTTP ${res.status}`);
      } catch (err) {
        console.warn(`⚠️ [IndexNow] ${endpoint} error:`, err?.message || err);
      }
    })
  );
}

async function main() {
  if (!fs.existsSync(WATCHLIST_PATH) || !fs.existsSync(DB_PATH)) return;

  const watchlist = JSON.parse(fs.readFileSync(WATCHLIST_PATH, 'utf8'));
  const activeWatches = (Array.isArray(watchlist) ? watchlist : []).filter((w) => w && w.active);
  if (activeWatches.length === 0) return;

  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  let totalAddedEpisodes = 0;
  const touchedWatchUrls = [];

  console.log(
    `🎯 [PRIORITY WATCHLIST] Đang kiểm tra ưu tiên tập mới cho ${activeWatches.length} bộ phim HOT...`
  );

  for (const item of activeWatches) {
    item.lastCheckedAt = new Date().toISOString();
    const seriesIdx = db.findIndex((s) => s.slug === item.slug || s.id === item.seriesId);
    if (seriesIdx === -1) continue;

    const series = db[seriesIdx];
    const existingVideoIds = new Set(
      (series.episodes || [])
        .map((ep) => {
          const m = String(ep.embedUrl || ep.originalUrl || '').match(
            /(?:embed\/|v=|youtu\.be\/)([A-Za-z0-9_-]{11})/
          );
          return m ? m[1] : '';
        })
        .filter(Boolean)
    );

    const mustMatchRe = new RegExp(item.mustMatchPattern, 'i');
    const preferredLower = (item.preferredChannels || []).map((c) => c.toLowerCase());
    const minDur = Number(item.minDurationSec) || 360;

    // Kiểm tra liên tiếp Tập (max + 1) và Tập (max + 2)
    for (let targetEp = item.currentMaxEpisode + 1; targetEp <= item.currentMaxEpisode + 2; targetEp++) {
      const candidatePool = new Map();

      for (const tpl of item.queryTemplates || []) {
        const q = tpl.replace(/\{ep\}/g, String(targetEp));
        const rawResults = await searchYoutubeInnertube(q);
        for (const cand of rawResults) {
          if (!cand.videoId || existingVideoIds.has(cand.videoId) || candidatePool.has(cand.videoId)) {
            continue;
          }
          const durSec = parseDurationSec(cand.duration);
          if (durSec < minDur) continue;

          const combined = `${cand.title} ${cand.channel}`;
          if (REJECT_TRASH_RE.test(combined)) continue;
          if (!VIET_RE.test(combined)) continue;
          if (!mustMatchRe.test(cand.title)) continue;

          if (item.excludePattern && new RegExp(item.excludePattern, 'i').test(combined)) continue;

          const cov = extractEpisodeCoverage(cand.title, item.markerKind || 'any');
          if (!cov) continue;
          // Chỉ nhận tập lẻ hoặc gộp tối đa 3 tập kế tiếp (chặn các bản gộp kiểu Tập 1-348 làm nhảy vọt số tập!)
          if (cov.end - cov.start > 3 || cov.end > item.currentMaxEpisode + 3) continue;
          // Phải bao phủ đúng targetEp và tiến xa hơn currentMaxEpisode
          if (cov.start > targetEp || cov.end < targetEp || cov.end <= item.currentMaxEpisode) {
            continue;
          }

          let score = 100 + Math.min(30, Math.floor(durSec / 120));
          const chLow = cand.channel.toLowerCase();
          if (preferredLower.some((p) => chLow.includes(p))) score += 45;
          if (/thuyết\s*minh|lồng\s*tiếng/i.test(cand.title)) score += 25;
          if (cov.start === targetEp && cov.end === targetEp) score += 15;

          candidatePool.set(cand.videoId, { ...cand, durSec, cov, score });
        }
      }

      if (candidatePool.size === 0) {
        console.log(
          `   ↳ [${item.displayName}] Tập ${targetEp} chưa phát hành (hiện mới nhất: Tập ${item.currentMaxEpisode}).`
        );
        break;
      }

      const sorted = [...candidatePool.values()].sort((a, b) => b.score - a.score);
      let picked = null;
      for (const cand of sorted.slice(0, 4)) {
        const oe = await verifyYoutubeEmbeddable(cand.videoId);
        if (oe) {
          picked = { ...cand, officialTitle: oe.title || cand.title };
          break;
        }
      }

      if (!picked) break;

      const thumbPath = await cacheYoutubeThumb(picked.videoId);
      const nextPartNum = (series.episodes || []).length + 1;
      const epLabel =
        picked.cov.start === picked.cov.end
          ? `Tập ${picked.cov.end} Mới Nhất`
          : `Tập ${picked.cov.start}–${picked.cov.end} Mới Nhất`;
      const isThuyetMinh = /thuyết\s*minh|kể\s*chuyện/i.test(`${picked.title} ${picked.channel}`);
      const audioTag = isThuyetMinh ? 'Thuyết Minh' : 'Vietsub';
      const today = new Date().toISOString().slice(0, 10);

      series.episodes = [
        ...(series.episodes || []),
        {
          id: `ep-yt-${picked.videoId}`,
          seriesId: series.id,
          partNumber: nextPartNum,
          title: `Phần ${nextPartNum} (${epLabel} - ${audioTag}): ${item.displayName.split('(')[0].trim()}`,
          originalUrl: `https://www.youtube.com/watch?v=${picked.videoId}`,
          embedUrl: `https://www.youtube.com/embed/${picked.videoId}?rel=0&iv_load_policy=3&modestbranding=1`,
          platform: 'youtube',
          aspectRatio: '16:9',
          duration: picked.duration,
          viewsCount: 6800,
          thumbnail: thumbPath,
          publishedAt: today,
        },
      ];
      series.totalEpisodes = series.episodes.length;
      series.updatedAt = today;

      // Cập nhật hiển thị số tập mới nhất trên tiêu đề hiển thị nhưng TUYỆT ĐỐI GIỮ NGUYÊN 100% SLUG/URL!
      series.title = series.title.replace(
        /(?:Tập|Phần)\s*1[–-]\d+/i,
        (match) => `${match.startsWith('P') || match.startsWith('p') ? 'Phần' : 'Tập'} 1–${picked.cov.end}`
      );

      // Đưa bộ vừa có tập mới lên vị trí đầu trang chủ
      const [movedSeries] = db.splice(seriesIdx, 1);
      db.unshift(movedSeries);

      existingVideoIds.add(picked.videoId);
      item.currentMaxEpisode = picked.cov.end;
      item.lastEpisodeAddedAt = new Date().toISOString();
      totalAddedEpisodes++;
      touchedWatchUrls.push(`https://daodaoreview.com/watch/${series.slug}`);

      console.log(
        `🌟 [PRIORITY WATCHLIST] ĐÃ TỰ ĐỘNG CẬP NHẬT ${epLabel} (${picked.duration} • ${picked.channel}) VÀO /watch/${series.slug}!`
      );
    }
  }

  fs.writeFileSync(WATCHLIST_PATH, JSON.stringify(watchlist, null, 2), 'utf8');
  await uploadR2Bytes(
    'data/priority-watchlist.json',
    Buffer.from(JSON.stringify(watchlist, null, 2), 'utf8'),
    'application/json; charset=utf-8',
    'public, max-age=60'
  );

  if (totalAddedEpisodes > 0) {
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    console.log(`🚀 Đang đồng bộ ${totalAddedEpisodes} tập ưu tiên mới lên Cloudflare R2...`);
    execSync('node scripts/sync_to_r2.mjs --data-only', { stdio: 'inherit' });
    await pingIndexNow([
      ...new Set([
        'https://daodaoreview.com/',
        'https://daodaoreview.com/priority-sitemap.xml',
        'https://daodaoreview.com/feed.xml',
        ...touchedWatchUrls,
      ]),
    ]);
  }
}

main().catch((err) => {
  console.error('⚠️ [PRIORITY WATCHLIST ERROR]:', err?.message || err);
});
