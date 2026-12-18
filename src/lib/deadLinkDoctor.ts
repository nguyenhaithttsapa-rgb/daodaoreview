import { getCloudflareEnv, R2Bucket } from '@/lib/cfEnv';
import { adminGetSeriesDetailAsync, adminHealSeriesEpisodesAsync } from '@/lib/r2Admin';
import { getSlugShardKey, WatchSeriesPayload } from '@/lib/r2Store';
import { getAllSeries } from '@/lib/store';
import {
  findSafeVietnameseYoutubeFallbackAsync,
  SafeYoutubeFallbackResult,
  searchCleanVietnameseYoutubeCandidatesAsync,
} from '@/lib/youtubeFallback';
import { generateAdSenseEditorialArticleAsync } from '@/lib/adsenseArticleGenerator';
import { Episode, Series } from '@/types/video';

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// Chỉ bắt chuỗi lỗi hiển thị thật trên DOM của Facebook Plugin (sau khi tách <script>/<style>) để không bao giờ xóa nhầm từ điển i18n
const DEAD_VISIBLE_TEXT_RE =
  /(Video này có thể không tồn tại nữa|This video may no longer exist|don't have permission to view it|không có quyền xem|Video này không nhúng được do có thể chứa|This video cannot be embedded because it may contain content|Nội dung này hiện không khả dụng|This content isn't available right now)/i;

const CURSOR_R2_KEY = 'data/dead-link-doctor-cursor.json';

export type DeadItemResolutionStatus = 'healed_youtube' | 'healed_backup' | 'needs_manual_pick';

export interface DeadLinkReportItem {
  seriesId: string;
  slug: string;
  title: string;
  channelName: string;
  thumbnail: string;
  deadUrl: string;
  deadReason: string;
  status: DeadItemResolutionStatus;
  replacedYoutube?: SafeYoutubeFallbackResult | null;
  candidates: SafeYoutubeFallbackResult[];
  detectedAt: string;
}

export interface DeadLinkDoctorCursorState {
  oldestOffset: number;
  newestOffset: number;
  totalScanned: number;
  totalDeadDetected: number;
  totalHealedYoutube: number;
  totalHealedBackup: number;
  lastScanAt: string | null;
  recentDeadItems: DeadLinkReportItem[];
}

const DEFAULT_CURSOR_STATE: DeadLinkDoctorCursorState = {
  oldestOffset: 0,
  newestOffset: 0,
  totalScanned: 0,
  totalDeadDetected: 0,
  totalHealedYoutube: 0,
  totalHealedBackup: 0,
  lastScanAt: null,
  recentDeadItems: [],
};

async function readR2Json<T>(r2: R2Bucket | undefined, key: string, fallback: T): Promise<T> {
  if (!r2) return fallback;
  try {
    const obj = await r2.get(key);
    if (obj) return await obj.json<T>();
  } catch {}
  return fallback;
}

async function writeR2Json(r2: R2Bucket | undefined, key: string, data: unknown): Promise<void> {
  if (!r2) return;
  try {
    await r2.put(key, JSON.stringify(data), {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
  } catch {}
}

function extractRawFacebookHref(rawUrl: string, embedUrl: string): string {
  if (rawUrl && !rawUrl.includes('plugins/video.php')) return rawUrl;
  const m = embedUrl.match(/[?&]href=([^&]+)/i);
  if (m) {
    try {
      return decodeURIComponent(m[1]);
    } catch {
      return m[1];
    }
  }
  return rawUrl || embedUrl;
}

export async function checkEpisodeEmbedHealthAsync(
  ep?: Partial<Episode> | null
): Promise<{ alive: boolean; reason?: string; checkedUrl?: string }> {
  if (!ep) return { alive: false, reason: 'Tập phim rỗng không có dữ liệu' };

  const anyEp = ep as Record<string, unknown>;
  const rawUrl = String(ep.originalUrl || anyEp.videoUrl || '').trim();
  const embedUrl = String(ep.embedUrl || '').trim();

  if ((!rawUrl && !embedUrl) || embedUrl.includes('about:blank')) {
    return { alive: false, reason: 'Thiếu URL nguồn phát iframe', checkedUrl: rawUrl || embedUrl };
  }

  // 1. Kiểm tra nguồn YouTube qua oEmbed chính thức (không bị chặn IP Datacenter Cloudflare)
  if (ep.platform === 'youtube' || embedUrl.includes('youtube.com/embed/') || rawUrl.includes('youtube.com/watch')) {
    const ytMatch = (embedUrl || rawUrl).match(/(?:embed\/|v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
    if (!ytMatch) return { alive: true, checkedUrl: rawUrl || embedUrl };
    const videoId = ytMatch[1];
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    try {
      const r = await fetch(oembedUrl, {
        headers: { 'User-Agent': CHROME_UA },
        signal: AbortSignal.timeout(7000),
      });
      if (r.status === 401 || r.status === 403 || r.status === 404) {
        return {
          alive: false,
          reason:
            r.status === 401
              ? 'Chủ kênh YouTube đã tắt quyền nhúng ngoại trang (HTTP 401)'
              : `Video YouTube đã bị gỡ hoặc chuyển riêng tư (HTTP ${r.status})`,
          checkedUrl: `https://www.youtube.com/watch?v=${videoId}`,
        };
      }
      return { alive: true, checkedUrl: `https://www.youtube.com/watch?v=${videoId}` };
    } catch {
      return { alive: true, checkedUrl: rawUrl || embedUrl };
    }
  }

  // 2. Kiểm tra nguồn Facebook Video Plugin Iframe
  const fbHref = extractRawFacebookHref(rawUrl, embedUrl);
  const pluginUrl = fbHref.includes('plugins/video.php')
    ? fbHref
    : `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(fbHref)}&show_text=0&autoplay=0`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch(pluginUrl, {
        headers: {
          'User-Agent': CHROME_UA,
          'Accept-Language': 'vi,en;q=0.9',
        },
        signal: AbortSignal.timeout(9000),
      });

      if (!res.ok) {
        // Nếu Facebook lỗi 5xx hoặc 429 tạm thời, không kết luận chết oan
        return { alive: true, checkedUrl: fbHref };
      }

      const html = await res.text();
      const visibleText = html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

      const deadMatch = visibleText.match(DEAD_VISIBLE_TEXT_RE);
      if (deadMatch && html.length < 85000) {
        if (attempt === 1) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          continue;
        }
        return {
          alive: false,
          reason: deadMatch[0],
          checkedUrl: fbHref,
        };
      }

      return { alive: true, checkedUrl: fbHref };
    } catch {
      return { alive: true, checkedUrl: fbHref };
    }
  }

  return { alive: true, checkedUrl: fbHref };
}

async function cacheYoutubeThumbIfPossibleAsync(videoId: string): Promise<void> {
  const { R2_BUCKET } = getCloudflareEnv();
  if (!R2_BUCKET || !videoId) return;
  const r2Key = `thumbnails/yt_${videoId}.jpg`;
  try {
    const existing = await R2_BUCKET.get(r2Key);
    if (existing) return;
    for (const url of [
      `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
      `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    ]) {
      const res = await fetch(url, {
        headers: { 'User-Agent': CHROME_UA },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength < 8000) continue;
      await R2_BUCKET.put(r2Key, bytes, {
        httpMetadata: {
          contentType: 'image/jpeg',
          cacheControl: 'public, max-age=31536000, immutable',
        },
      });
      return;
    }
  } catch {}
}

export async function getDeadLinkDoctorStatusAsync() {
  const { R2_BUCKET } = getCloudflareEnv();
  const [cursor, compactList] = await Promise.all([
    readR2Json<DeadLinkDoctorCursorState>(R2_BUCKET, CURSOR_R2_KEY, DEFAULT_CURSOR_STATE),
    R2_BUCKET
      ? readR2Json<Series[]>(R2_BUCKET, 'data/series-compact.json', [])
      : Promise.resolve(getAllSeries()),
  ]);

  return {
    totalCatalog: compactList.length,
    cursor: {
      ...DEFAULT_CURSOR_STATE,
      ...cursor,
      recentDeadItems: Array.isArray(cursor?.recentDeadItems) ? cursor.recentDeadItems : [],
    },
  };
}

export async function scanAndHealDeadLinksBatchAsync(params: {
  batchSize?: number;
  direction?: 'oldest' | 'newest';
  keyword?: string;
  autoReplace?: boolean;
  resetCursor?: boolean;
}) {
  const { R2_BUCKET, AI } = getCloudflareEnv();
  const batchSize = Math.min(20, Math.max(3, Number(params.batchSize) || 15));
  const direction = params.direction === 'newest' ? 'newest' : 'oldest';
  const autoReplace = params.autoReplace !== false;
  const rawKeyword = (params.keyword || '').trim();

  const sourceList = R2_BUCKET
    ? await readR2Json<Series[]>(R2_BUCKET, 'data/series-compact.json', [])
    : getAllSeries();

  let cursor = await readR2Json<DeadLinkDoctorCursorState>(
    R2_BUCKET,
    CURSOR_R2_KEY,
    DEFAULT_CURSOR_STATE
  );
  cursor = {
    ...DEFAULT_CURSOR_STATE,
    ...cursor,
    recentDeadItems: Array.isArray(cursor.recentDeadItems) ? [...cursor.recentDeadItems] : [],
  };

  if (params.resetCursor) {
    cursor.oldestOffset = 0;
    cursor.newestOffset = 0;
  }

  if (sourceList.length === 0) {
    return {
      scannedCount: 0,
      healthyCount: 0,
      deadCount: 0,
      healedYoutubeCount: 0,
      healedBackupCount: 0,
      needsManualCount: 0,
      totalCatalog: 0,
      currentOffset: 0,
      batchDeadItems: [] as DeadLinkReportItem[],
      cursor,
    };
  }

  // Lọc danh sách mục tiêu cần kiểm tra trong lô này
  let targetBatch: Series[] = [];
  let isKeywordScan = false;

  if (rawKeyword) {
    isKeywordScan = true;
    const watchSlugMatch = rawKeyword.match(/\/watch\/([^/?#\s]+)/i);
    const cleanKw = (watchSlugMatch ? watchSlugMatch[1] : rawKeyword).toLowerCase().trim();
    targetBatch = sourceList
      .filter(
        (s) =>
          s.slug?.toLowerCase().includes(cleanKw) ||
          s.title?.toLowerCase().includes(cleanKw) ||
          s.channelName?.toLowerCase().includes(cleanKw) ||
          s.id?.toLowerCase() === cleanKw
      )
      .slice(0, batchSize);
  } else {
    const startOffset =
      direction === 'oldest'
        ? cursor.oldestOffset % sourceList.length
        : cursor.newestOffset % sourceList.length;

    const count = Math.min(batchSize, sourceList.length);
    for (let k = 0; k < count; k++) {
      const idx =
        direction === 'oldest'
          ? sourceList.length - 1 - ((startOffset + k) % sourceList.length)
          : (startOffset + k) % sourceList.length;
      if (sourceList[idx]) targetBatch.push(sourceList[idx]);
    }
  }

  // Bước 1: Kiểm tra song song sức khỏe tập phát chính (episodes[0]) của các phim trong lô
  const probeResults: Array<{
    series: Series;
    alive: boolean;
    reason?: string;
    checkedUrl?: string;
  }> = new Array(targetBatch.length);

  let nextProbeIdx = 0;
  const concurrency = Math.min(6, Math.max(1, targetBatch.length));
  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (nextProbeIdx < targetBatch.length) {
        const cur = nextProbeIdx++;
        const s = targetBatch[cur];
        const firstEp = s.episodes?.[0] || null;
        const chk = await checkEpisodeEmbedHealthAsync(firstEp);
        probeResults[cur] = {
          series: s,
          alive: chk.alive,
          reason: chk.reason,
          checkedUrl: chk.checkedUrl,
        };
      }
    })
  );

  // Tập hợp các YouTube ID đã có trên web để ưu tiên không lấy trùng video khác bộ
  const existingYoutubeIds = new Set<string>();
  for (const item of sourceList) {
    for (const ep of item?.episodes || []) {
      const ym = String(ep?.embedUrl || ep?.originalUrl || '').match(
        /(?:embed\/|v=|youtu\.be\/)([A-Za-z0-9_-]{11})/
      );
      if (ym) existingYoutubeIds.add(ym[1]);
    }
  }

  let healthyCount = 0;
  let deadCount = 0;
  let healedYoutubeCount = 0;
  let healedBackupCount = 0;
  let needsManualCount = 0;
  const batchDeadItems: DeadLinkReportItem[] = [];

  // Bước 2: Xử lý tự cứu hoặc tìm ứng viên YouTube cho các bộ bị chết link (giới hạn tối đa 4 bộ chết xử lý sâu/lô để bảo vệ subrequest limit Cloudflare)
  let deepHealedInThisCall = 0;

  for (const res of probeResults) {
    if (!res) continue;
    if (res.alive) {
      healthyCount++;
      continue;
    }

    deadCount++;
    const compactSeries = res.series;
    const fullSeries = (await adminGetSeriesDetailAsync(compactSeries.slug)) || compactSeries;
    const allEps = Array.isArray(fullSeries.episodes) ? fullSeries.episodes : [];
    const deadUrl =
      res.checkedUrl || allEps[0]?.originalUrl || allEps[0]?.embedUrl || '';
    const deadReason = res.reason || 'Link nhúng không còn hoạt động';

    // 2A. Kiểm tra các tập dự phòng (episodes[1..n]) trong cùng bộ phim xem còn sống không
    const healthyBackups: Episode[] = [];
    for (let i = 1; i < Math.min(allEps.length, 5); i++) {
      const bChk = await checkEpisodeEmbedHealthAsync(allEps[i]);
      if (bChk.alive) healthyBackups.push(allEps[i]);
    }

    if (healthyBackups.length > 0) {
      const reindexed = healthyBackups.map((ep, idx) => ({
        ...ep,
        seriesId: fullSeries.id,
        partNumber: idx + 1,
      }));
      await adminHealSeriesEpisodesAsync({
        seriesId: fullSeries.id,
        slug: fullSeries.slug,
        newEpisodes: reindexed,
        newThumbnail: reindexed[0]?.thumbnail,
        healedBy: 'backup',
      });
      healedBackupCount++;
      batchDeadItems.push({
        seriesId: fullSeries.id,
        slug: fullSeries.slug,
        title: fullSeries.title,
        channelName: fullSeries.channelName,
        thumbnail: fullSeries.thumbnail,
        deadUrl,
        deadReason,
        status: 'healed_backup',
        replacedYoutube: null,
        candidates: [],
        detectedAt: new Date().toISOString(),
      });
      continue;
    }

    // 2B. Tất cả nguồn Facebook của phim đều đã chết -> Tìm nguồn YouTube tiếng Việt sạch để thay thế
    let strictMatch: SafeYoutubeFallbackResult | null = null;
    let candidates: SafeYoutubeFallbackResult[] = [];

    if (deepHealedInThisCall < 4) {
      deepHealedInThisCall++;
      const [strictRes, candidateList] = await Promise.all([
        findSafeVietnameseYoutubeFallbackAsync({
          title: fullSeries.title,
          channelHint: fullSeries.channelName || '',
          excludeYoutubeIds: existingYoutubeIds,
        }),
        searchCleanVietnameseYoutubeCandidatesAsync({
          query: fullSeries.title,
          minDurationSec: 1800,
          maxResults: 4,
        }),
      ]);

      strictMatch = strictRes;
      const merged = new Map<string, SafeYoutubeFallbackResult>();
      if (strictRes) merged.set(strictRes.videoId, strictRes);
      for (const c of candidateList) {
        if (!merged.has(c.videoId)) merged.set(c.videoId, c);
      }
      candidates = Array.from(merged.values()).slice(0, 4);
    }

    if (autoReplace && strictMatch) {
      const todayStr = new Date().toISOString().split('T')[0];
      const prevEp = allEps[0];
      const newEp: Episode = {
        id: `ep-yt-${strictMatch.videoId}`,
        seriesId: fullSeries.id,
        partNumber: 1,
        title: fullSeries.title,
        originalUrl: strictMatch.originalUrl,
        embedUrl: strictMatch.embedUrl,
        platform: 'youtube',
        aspectRatio: '16:9',
        duration: strictMatch.duration || prevEp?.duration || '45:00',
        thumbnail:
          fullSeries.thumbnail && fullSeries.thumbnail !== '/avatar.jpg'
            ? fullSeries.thumbnail
            : strictMatch.thumbnail,
        viewsCount: prevEp?.viewsCount || fullSeries.totalViews || 25000,
        publishedAt: prevEp?.publishedAt || fullSeries.updatedAt || todayStr,
      };

      // Nếu phim cũ chưa có bài phân tích chuẩn AdSense trên shard thì tự bổ sung luôn
      let maybeArticle = null;
      if (R2_BUCKET) {
        const shardMap = await readR2Json<Record<string, WatchSeriesPayload>>(
          R2_BUCKET,
          getSlugShardKey(fullSeries.slug),
          {}
        );
        if (!shardMap[fullSeries.slug]?.seoArticle) {
          const gen = await generateAdSenseEditorialArticleAsync(AI, {
            slug: fullSeries.slug,
            title: fullSeries.title,
            rawDescription: fullSeries.description || strictMatch.title,
            channelName: strictMatch.channelName || fullSeries.channelName,
            categories: fullSeries.categories || ['Tu Tiên', 'Hoạt Hình 3D'],
            duration: strictMatch.duration,
            totalEpisodes: 1,
          });
          maybeArticle = gen.article;
        }
      }

      await adminHealSeriesEpisodesAsync({
        seriesId: fullSeries.id,
        slug: fullSeries.slug,
        newEpisodes: [newEp],
        newThumbnail: strictMatch.thumbnail,
        healedBy: 'youtube',
        seoArticle: maybeArticle,
      });

      existingYoutubeIds.add(strictMatch.videoId);
      healedYoutubeCount++;
      batchDeadItems.push({
        seriesId: fullSeries.id,
        slug: fullSeries.slug,
        title: fullSeries.title,
        channelName: fullSeries.channelName,
        thumbnail:
          fullSeries.thumbnail && fullSeries.thumbnail !== '/avatar.jpg'
            ? fullSeries.thumbnail
            : strictMatch.thumbnail,
        deadUrl,
        deadReason,
        status: 'healed_youtube',
        replacedYoutube: strictMatch,
        candidates,
        detectedAt: new Date().toISOString(),
      });
    } else {
      needsManualCount++;
      batchDeadItems.push({
        seriesId: fullSeries.id,
        slug: fullSeries.slug,
        title: fullSeries.title,
        channelName: fullSeries.channelName,
        thumbnail: fullSeries.thumbnail,
        deadUrl,
        deadReason,
        status: 'needs_manual_pick',
        replacedYoutube: null,
        candidates,
        detectedAt: new Date().toISOString(),
      });
    }
  }

  // Cập nhật con trỏ tiến độ vào R2
  if (!isKeywordScan) {
    if (direction === 'oldest') {
      cursor.oldestOffset = (cursor.oldestOffset + targetBatch.length) % sourceList.length;
    } else {
      cursor.newestOffset = (cursor.newestOffset + targetBatch.length) % sourceList.length;
    }
  }
  cursor.totalScanned += targetBatch.length;
  cursor.totalDeadDetected += deadCount;
  cursor.totalHealedYoutube += healedYoutubeCount;
  cursor.totalHealedBackup += healedBackupCount;
  cursor.lastScanAt = new Date().toISOString();

  if (batchDeadItems.length > 0) {
    const updatedMap = new Map<string, DeadLinkReportItem>();
    for (const item of batchDeadItems) {
      updatedMap.set(item.slug, item);
    }
    for (const oldItem of cursor.recentDeadItems) {
      if (!updatedMap.has(oldItem.slug)) {
        updatedMap.set(oldItem.slug, oldItem);
      }
    }
    cursor.recentDeadItems = Array.from(updatedMap.values()).slice(0, 40);
  }

  await writeR2Json(R2_BUCKET, CURSOR_R2_KEY, cursor);

  return {
    scannedCount: targetBatch.length,
    healthyCount,
    deadCount,
    healedYoutubeCount,
    healedBackupCount,
    needsManualCount,
    totalCatalog: sourceList.length,
    currentOffset: direction === 'oldest' ? cursor.oldestOffset : cursor.newestOffset,
    batchDeadItems,
    cursor,
  };
}

export async function manualReplaceDeadSeriesWithYoutubeAsync(params: {
  seriesId: string;
  slug: string;
  candidate: SafeYoutubeFallbackResult;
}) {
  const { R2_BUCKET, AI } = getCloudflareEnv();
  const fullSeries = await adminGetSeriesDetailAsync(params.slug);
  if (!fullSeries) {
    throw new Error(`Không tìm thấy bộ phim "${params.slug}" trên Cloudflare R2`);
  }

  const cand = params.candidate;
  await cacheYoutubeThumbIfPossibleAsync(cand.videoId);

  const todayStr = new Date().toISOString().split('T')[0];
  const prevEp = fullSeries.episodes?.[0];
  const thumbPath = `/api/thumbnail/yt_${cand.videoId}`;
  const newEp: Episode = {
    id: `ep-yt-${cand.videoId}`,
    seriesId: fullSeries.id,
    partNumber: 1,
    title: fullSeries.title,
    originalUrl: cand.originalUrl || `https://www.youtube.com/watch?v=${cand.videoId}`,
    embedUrl:
      cand.embedUrl ||
      `https://www.youtube.com/embed/${cand.videoId}?rel=0&iv_load_policy=3&modestbranding=1`,
    platform: 'youtube',
    aspectRatio: '16:9',
    duration: cand.duration || prevEp?.duration || '45:00',
    thumbnail:
      fullSeries.thumbnail && fullSeries.thumbnail !== '/avatar.jpg'
        ? fullSeries.thumbnail
        : thumbPath,
    viewsCount: prevEp?.viewsCount || fullSeries.totalViews || 25000,
    publishedAt: prevEp?.publishedAt || fullSeries.updatedAt || todayStr,
  };

  let maybeArticle = null;
  if (R2_BUCKET) {
    const shardMap = await readR2Json<Record<string, WatchSeriesPayload>>(
      R2_BUCKET,
      getSlugShardKey(fullSeries.slug),
      {}
    );
    if (!shardMap[fullSeries.slug]?.seoArticle) {
      const gen = await generateAdSenseEditorialArticleAsync(AI, {
        slug: fullSeries.slug,
        title: fullSeries.title,
        rawDescription: fullSeries.description || cand.title,
        channelName: cand.channelName || fullSeries.channelName,
        categories: fullSeries.categories || ['Tu Tiên', 'Hoạt Hình 3D'],
        duration: cand.duration,
        totalEpisodes: 1,
      });
      maybeArticle = gen.article;
    }
  }

  const updated = await adminHealSeriesEpisodesAsync({
    seriesId: fullSeries.id,
    slug: fullSeries.slug,
    newEpisodes: [newEp],
    newThumbnail: thumbPath,
    healedBy: 'youtube',
    seoArticle: maybeArticle,
  });

  // Đồng bộ trạng thái trong danh sách recentDeadItems của R2 cursor
  const cursor = await readR2Json<DeadLinkDoctorCursorState>(
    R2_BUCKET,
    CURSOR_R2_KEY,
    DEFAULT_CURSOR_STATE
  );
  if (Array.isArray(cursor.recentDeadItems)) {
    let wasManual = false;
    cursor.recentDeadItems = cursor.recentDeadItems.map((it) => {
      if (it.slug === params.slug) {
        if (it.status === 'needs_manual_pick') wasManual = true;
        return {
          ...it,
          status: 'healed_youtube',
          replacedYoutube: { ...cand, thumbnail: thumbPath },
        };
      }
      return it;
    });
    if (wasManual) cursor.totalHealedYoutube = (cursor.totalHealedYoutube || 0) + 1;
    await writeR2Json(R2_BUCKET, CURSOR_R2_KEY, cursor);
  }

  return { updated, cursor };
}
