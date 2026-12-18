import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { extractFranchiseHubCandidate } from './lib_hub_builder.mjs';
import { findSafeVietnameseYoutubeFallback } from './lib_youtube_fallback.mjs';

const DB_PATH = path.resolve('src/data/database.json');
const REDIRECTS_PATH = path.resolve('src/data/slug_redirects.json');
const QUARANTINE_PATH = path.resolve('src/data/quarantined_dead_series.json');
const CURSOR_PATH = path.resolve('src/data/video_doctor_cursor.json');

const batchArg = process.argv.find((a) => a.startsWith('--batch='));
const BATCH_SIZE = batchArg ? Math.max(10, parseInt(batchArg.split('=')[1], 10) || 80) : 80;
const CONCURRENCY = 6;

const DEAD_VISIBLE_TEXT_RE =
  /(Video này có thể không tồn tại nữa|This video may no longer exist|don't have permission to view it|không có quyền xem|Video này không nhúng được do có thể chứa|This video cannot be embedded because it may contain content)/i;

async function checkSingleEpisodeHealth(ep) {
  const rawUrl = (ep?.originalUrl || ep?.videoUrl || '').trim();
  const embedUrl = (ep?.embedUrl || '').trim();

  if (!rawUrl && !embedUrl) {
    return { alive: false, reason: 'Thiếu URL nguồn phát' };
  }

  // Kiểm tra nguồn YouTube qua oEmbed chính thức
  if (ep.platform === 'youtube' || embedUrl.includes('youtube.com/embed/')) {
    const ytMatch = (embedUrl || rawUrl).match(/(?:embed\/|v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    if (!ytMatch) return { alive: true };
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ytMatch[1]}`)}&format=json`;
    try {
      const r = await fetch(oembedUrl, { signal: AbortSignal.timeout(10000) });
      if (r.status === 404 || r.status === 401 || r.status === 403) {
        return { alive: false, reason: `YouTube oEmbed HTTP ${r.status}` };
      }
      return { alive: true };
    } catch {
      return { alive: true }; // Không xóa nhầm nếu lỗi mạng tạm thời
    }
  }

  // Kiểm tra nguồn Facebook Plugin Iframe (tách bỏ <script>/<style> để không bao giờ bắt nhầm từ điển i18n)
  const targetPluginUrl = rawUrl
    ? `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(rawUrl)}&show_text=0&autoplay=0`
    : embedUrl;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(targetPluginUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Accept-Language': 'vi,en;q=0.9',
        },
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) {
        return { alive: true }; // Bỏ qua nếu Facebook 5xx/429 tạm thời
      }

      const html = await res.text();
      const visibleText = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const deadMatch = visibleText.match(DEAD_VISIBLE_TEXT_RE);
      if (deadMatch && html.length < 75000) {
        if (attempt === 1) {
          await new Promise((r) => setTimeout(r, 700));
          continue; // Xác nhận lần 2 để chắc chắn 100%
        }
        return { alive: false, reason: deadMatch[0] };
      }

      return { alive: true };
    } catch {
      return { alive: true };
    }
  }

  return { alive: true };
}

async function runPool(items, workerFn, concurrency) {
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const cur = idx++;
      await workerFn(items[cur], cur);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => next()));
}

async function main() {
  if (!fs.existsSync(DB_PATH)) return;
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  if (!Array.isArray(db) || db.length === 0) return;

  const redirects = fs.existsSync(REDIRECTS_PATH)
    ? JSON.parse(fs.readFileSync(REDIRECTS_PATH, 'utf8'))
    : {};
  const quarantined = fs.existsSync(QUARANTINE_PATH)
    ? JSON.parse(fs.readFileSync(QUARANTINE_PATH, 'utf8'))
    : [];
  const cursor = fs.existsSync(CURSOR_PATH)
    ? JSON.parse(fs.readFileSync(CURSOR_PATH, 'utf8'))
    : { reverseOffset: 0, totalScanned: 0, totalPromotedBackups: 0, totalQuarantined: 0 };

  // Quét từ cuối mảng (phim cũ nhất dễ bị chết link Fanpage) ngược lên đầu mảng
  let startFromEnd = cursor.reverseOffset || 0;
  if (startFromEnd >= db.length) startFromEnd = 0;

  const targetIndices = [];
  for (let k = 0; k < Math.min(BATCH_SIZE, db.length); k++) {
    const revIdx = (startFromEnd + k) % db.length;
    const arrayIdx = db.length - 1 - revIdx;
    targetIndices.push(arrayIdx);
  }

  let healedByBackup = 0;
  let healedByYoutube = 0;
  let deadSeriesIndices = new Set();
  const deadReports = [];
  const existingYoutubeIds = new Set();
  for (const item of db) {
    for (const ep of item?.episodes || []) {
      const ym = String(ep?.embedUrl || ep?.originalUrl || '').match(/(?:embed\/|v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
      if (ym) existingYoutubeIds.add(ym[1]);
    }
  }

  await runPool(
    targetIndices,
    async (dbIdx) => {
      const s = db[dbIdx];
      if (!s || !Array.isArray(s.episodes) || s.episodes.length === 0) return;

      // Kiểm tra tập số 1 (trình phát chính trên trang)
      const primaryCheck = await checkSingleEpisodeHealth(s.episodes[0]);
      if (primaryCheck.alive) return;

      // Tập 1 bị chết -> Kiểm tra xem trong các tập dự phòng (episodes[1..n]) có nguồn nào còn sống không!
      const healthyEps = [];
      for (let i = 1; i < s.episodes.length; i++) {
        const chk = await checkSingleEpisodeHealth(s.episodes[i]);
        if (chk.alive) healthyEps.push(s.episodes[i]);
      }

      if (healthyEps.length > 0) {
        s.episodes = healthyEps.map((ep, idx) => ({
          ...ep,
          seriesId: s.id,
          partNumber: idx + 1,
        }));
        s.totalEpisodes = s.episodes.length;
        if (s.episodes[0].thumbnail) s.thumbnail = s.episodes[0].thumbnail;
        healedByBackup++;
        deadReports.push({ slug: s.slug, action: 'PROMOTED_BACKUP', remainingEps: healthyEps.length });
      } else {
        // Nguồn Facebook hỏng hoàn toàn -> Tự động tìm bản tiếng Việt an toàn (>= 30 phút, cho phép nhúng) trên YouTube để cứu phim & giữ nguyên 100% URL!
        const ytFallback = await findSafeVietnameseYoutubeFallback({
          title: s.title,
          channelHint: s.channelName || '',
        });

        if (ytFallback) {
          const todayStr = new Date().toISOString().split('T')[0];
          const prevEp = s.episodes[0] || {};
          s.episodes = [
            {
              id: `ep-yt-${ytFallback.videoId}`,
              seriesId: s.id,
              partNumber: 1,
              title: s.title,
              originalUrl: ytFallback.originalUrl,
              embedUrl: ytFallback.embedUrl,
              platform: 'youtube',
              aspectRatio: '16:9',
              duration: ytFallback.duration || prevEp.duration || '45:00',
              thumbnail: s.thumbnail || ytFallback.thumbnail,
              viewsCount: prevEp.viewsCount || 25000,
              publishedAt: prevEp.publishedAt || s.updatedAt || todayStr,
            },
          ];
          s.totalEpisodes = 1;
          if (!s.thumbnail || s.thumbnail === '/avatar.jpg') {
            s.thumbnail = ytFallback.thumbnail;
            s.coverImage = ytFallback.thumbnail;
          }
          s.updatedAt = todayStr;
          existingYoutubeIds.add(ytFallback.videoId);
          healedByYoutube++;
          deadReports.push({
            slug: s.slug,
            action: 'HEALED_BY_YOUTUBE_VI',
            youtubeId: ytFallback.videoId,
            youtubeChannel: ytFallback.channelName,
            duration: ytFallback.duration,
          });
        } else {
          deadSeriesIndices.add(dbIdx);
          deadReports.push({ slug: s.slug, action: 'QUARANTINED_DEAD', reason: primaryCheck.reason });
        }
      }
    },
    CONCURRENCY
  );

  // Nếu có phim chết hoàn toàn hoặc vừa được cứu bằng Server dự phòng / YouTube: lưu DB & đồng bộ R2
  if (deadSeriesIndices.size > 0 || healedByBackup > 0 || healedByYoutube > 0) {
    const survivingDb = db.filter((_, idx) => !deadSeriesIndices.has(idx));
    const hubToHealthySlug = new Map();
    for (const s of survivingDb) {
      const cand = extractFranchiseHubCandidate(s.title);
      if (cand && !hubToHealthySlug.has(cand.hubSlug)) {
        hubToHealthySlug.set(cand.hubSlug, s.slug);
      }
    }

    for (const deadIdx of deadSeriesIndices) {
      const deadSeries = db[deadIdx];
      const cand = extractFranchiseHubCandidate(deadSeries.title);
      const fallbackSlug = cand ? hubToHealthySlug.get(cand.hubSlug) : null;
      if (fallbackSlug && fallbackSlug !== deadSeries.slug) {
        redirects[deadSeries.slug] = fallbackSlug;
      } else {
        redirects[deadSeries.slug] = cand ? `/bo-phim/${cand.hubSlug}` : '/bo-phim';
      }
      quarantined.unshift({
        quarantinedAt: new Date().toISOString(),
        redirectedTo: fallbackSlug || null,
        slug: deadSeries.slug,
        id: deadSeries.id,
        title: deadSeries.title,
        originalUrl: deadSeries.episodes?.[0]?.originalUrl || '',
      });
    }

    // Cập nhật lại bất kỳ redirect cũ nào đang trỏ tới slug vừa bị cách ly
    const survivingSlugs = new Set(survivingDb.map((s) => s.slug));
    for (const [fromSl, toSl] of Object.entries(redirects)) {
      if (redirects[toSl] && redirects[toSl] !== fromSl) {
        redirects[fromSl] = redirects[toSl];
      }
      if (!redirects[fromSl].startsWith('/') && !survivingSlugs.has(redirects[fromSl])) {
        redirects[fromSl] = '/bo-phim';
      }
    }

    fs.writeFileSync(DB_PATH, JSON.stringify(survivingDb, null, 2), 'utf8');
    fs.writeFileSync(REDIRECTS_PATH, JSON.stringify(redirects, null, 2), 'utf8');
    fs.writeFileSync(QUARANTINE_PATH, JSON.stringify(quarantined.slice(0, 2000), null, 2), 'utf8');

    if (process.env.CLOUDFLARE_API_TOKEN) {
      try {
        execSync('node scripts/sync_to_r2.mjs', { encoding: 'utf-8', timeout: 120000 });
      } catch (r2Err) {
        console.warn('Dead-Video Doctor R2 sync notice:', r2Err?.message || r2Err);
      }
    }
  }

  cursor.reverseOffset = (startFromEnd + targetIndices.length) % Math.max(1, db.length - deadSeriesIndices.size);
  cursor.totalScanned = (cursor.totalScanned || 0) + targetIndices.length;
  cursor.totalPromotedBackups = (cursor.totalPromotedBackups || 0) + healedByBackup;
  cursor.totalHealedByYoutube = (cursor.totalHealedByYoutube || 0) + healedByYoutube;
  cursor.totalQuarantined = (cursor.totalQuarantined || 0) + deadSeriesIndices.size;
  cursor.lastRunAt = new Date().toISOString();
  fs.writeFileSync(CURSOR_PATH, JSON.stringify(cursor, null, 2), 'utf8');

  console.log(
    JSON.stringify(
      {
        scanned: targetIndices.length,
        healedByBackup,
        healedByYoutube,
        quarantinedDead: deadSeriesIndices.size,
        nextReverseOffset: cursor.reverseOffset,
        sampleActions: deadReports.slice(0, 8),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error('Dead-Video Doctor error:', err);
  process.exit(1);
});
