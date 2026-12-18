import { getCloudflareEnv } from '@/lib/cfEnv';

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// YouTube native search filter: Videos (> 20 minutes) -> sp=EgIYAg%3D%3D
const YT_LONG_VIDEO_SP = 'EgIYAg%3D%3D';

const VIET_DIACRITIC_RE =
  /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i;

const FOREIGN_ONLY_RE =
  /\b(sub\s*indo|bahasa\s*indonesia|indo\s*sub|hindi\s*dub(?:bed)?|urdu\s*dub|tagalog|español|espanol|portugu[eê]s|legendado|doblado|fran[cç]ais|русский|озвучка)\b|[ก-๙]{3,}|[ぁ-んァ-ン]{3,}|[가-힣]{3,}|[\u0600-\u06FF]{3,}/i;

const UNSAFE_OR_TRASH_RE =
  /\b(88bet|kubet|jun88|hi88|new88|f8bet|789bet|mb66|shbet|ok9|go88|sunwin|rikvip|b52club|nhà\s*cái|cá\s*cược|tài\s*xỉu|nổ\s*hũ|tặng\s*code|karaoke|official\s*mv|mv\s*vietsub|ost\s*phim|nhạc\s*phim|ca\s*khúc|bài\s*hát|nhạc\s*hoa|livestream\s*bán\s*hàng|trực\s*tiếp\s*bóng\s*đá|highlights\s*bóng\s*đá|thuyết\s*pháp|giảng\s*pháp|tụng\s*kinh|bản\s*tin\s*tối|bản\s*tin\s*trưa)\b/i;

const STOP_TOKENS = new Set([
  'phim', 'review', 'tom', 'tat', 'hoat', 'hinh', '3d', '2d', 'ai',
  'full', 'tron', 'bo', 'tap', 'mua', 'phan', 'season', 'part', 'ep', 'ss',
  'thuyet', 'minh', 'vietsub', 'long', 'tieng', 'hay', 'nhat', 'moi',
  'nam', '2024', '2025', '2026', '2027', 'hd', '4k', '1080p',
  'tien', 'hiep', 'huyen', 'co', 'trang', 'do', 'thi', 'ngon', 'tinh',
  'kich', 'tinh', 'hanh', 'dong', 'trong', 'sinh', 'xuyen', 'khong',
  'he', 'thong', 'donghua', 'anime', 'trung', 'quoc', 'chinese', 'drama',
]);

const GENERIC_CORE_BLACKLIST = new Set([
  'phim hay',
  'phim moi',
  'phim ngan',
  'phim ngon tinh',
  'phim co trang',
  'phim tong tai',
  'phim tu tien',
  'hoat hinh 3d',
  'review phim',
  'tom tat phim',
  'dai dao review',
  'dao dao review',
]);

export interface SafeYoutubeFallbackResult {
  videoId: string;
  originalUrl: string;
  embedUrl: string;
  platform: 'youtube';
  aspectRatio: '16:9';
  title: string;
  channelName: string;
  duration: string;
  durationSec: number;
  thumbnail: string;
  matchScore: number;
}

interface SearchIdentity {
  coreTitle: string;
  normPhrase: string;
  allTokens: string[];
  effectiveTokens: string[];
  markerType: 'season' | 'part' | 'episode' | null;
  rangeStart: number | null;
  rangeEnd: number | null;
  markerDisplay: string;
  isFinale: boolean;
}

interface RawYoutubeCandidate {
  videoId: string;
  title: string;
  channel: string;
  durationText: string;
  durationSec: number;
}

function normalizeAsciiTokens(input = ''): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDurationToSeconds(durStr = ''): number {
  if (!durStr) return 0;
  const clean = String(durStr).trim();
  const parts = clean.split(':').map((n) => parseInt(n, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function formatSecondsToDuration(sec = 0): string {
  const total = Math.max(0, Math.round(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function extractMovieSearchIdentity(rawTitle = ''): SearchIdentity | null {
  if (!rawTitle || typeof rawTitle !== 'string') return null;

  const text = rawTitle
    .normalize('NFKC')
    .replace(/^\[\d+\+\]\s*/i, '')
    .replace(/\(Full[^)]*\)/gi, ' ')
    .replace(/\[Full[^\]]*\]/gi, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const isFinale = /\b(tập\s*cuối|tap\s*cuoi|đại\s*kết\s*cục|end)\b/i.test(text);

  let markerType: 'season' | 'part' | 'episode' | null = null;
  let rangeStart: number | null = null;
  let rangeEnd: number | null = null;
  let markerDisplay = '';

  const markerRegex =
    /\b(mùa|mua|season|ss|phần|phan|part|tập|tap|ep)\s*\.?\s*(\d{1,4})(?:\s*[-–+~đếnvàto]+\s*(\d{1,4}))?\b/i;
  const mm = text.match(markerRegex);
  if (mm) {
    const rawKind = mm[1].toLowerCase();
    if (/^(mùa|mua|season|ss)$/.test(rawKind)) markerType = 'season';
    else if (/^(phần|phan|part)$/.test(rawKind)) markerType = 'part';
    else markerType = 'episode';

    rangeStart = parseInt(mm[2], 10);
    rangeEnd = mm[3] ? parseInt(mm[3], 10) : rangeStart;
    if (rangeEnd < rangeStart) {
      const tmp = rangeStart;
      rangeStart = rangeEnd;
      rangeEnd = tmp;
    }

    const labelVi = markerType === 'season' ? 'Mùa' : markerType === 'part' ? 'Phần' : 'Tập';
    markerDisplay = rangeStart === rangeEnd ? `${labelVi} ${rangeStart}` : `${labelVi} ${rangeStart}-${rangeEnd}`;
  }

  let core = text
    .replace(/\s*-\s*Review\s*Tóm\s*Tắt[\s\S]*$/i, ' ')
    .replace(/\s*\|\s*(?:Review|Tóm\s*Tắt|Phim|Hoạt\s*Hình|Full|Trọn\s*Bộ|Thuyết\s*Minh|Mễ\s*Lạc|Đại\s*Đạo|Đao\s*Đao)[\s\S]*$/i, ' ')
    .replace(/^(?:Mùa|Phần|Tập|Season|Part|SS)\s*\d+(?:\s*[-–+~]\s*\d+)?\s*(?:[-:|–—]\s*|\s+)/i, ' ')
    .replace(/\b(?:Mùa|Phần|Tập|Season|Part|SS)\s*\d+(?:\s*[-–+~]\s*\d+)?(?:\s*[-:|–—])?/gi, ' ')
    .replace(/\b(?:Tập\s*Cuối|Đại\s*Kết\s*Cục|Full\s*Trọn\s*Bộ|Full\s*Bộ|Full\s*Tập|Trọn\s*Bộ|Full\s*Thuyết\s*Minh|Thuyết\s*Minh|Vietsub|Lồng\s*Tiếng|Review\s*Phim|Tóm\s*Tắt\s*Phim|Hoạt\s*Hình\s*3D)\b/gi, ' ')
    .replace(/[【】《》「」『』[\]()|•·]+/g, ' ')
    .replace(/\s*[-–—:]+\s*$/g, ' ')
    .replace(/^\s*[-–—:]+\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (core.includes('|')) {
    const segments = core
      .split('|')
      .map((s) => s.trim())
      .filter((s) => s.length >= 4);
    if (segments.length > 0) {
      core = segments.sort((a, b) => b.length - a.length)[0];
    }
  }

  const normPhrase = normalizeAsciiTokens(core);
  if (!normPhrase || normPhrase.length < 4 || GENERIC_CORE_BLACKLIST.has(normPhrase)) {
    return null;
  }

  const allTokens = normPhrase.split(' ').filter((t) => t.length >= 2);
  if (allTokens.length < 2) return null;

  const distinctiveTokens = allTokens.filter((t) => !STOP_TOKENS.has(t));
  const effectiveTokens = distinctiveTokens.length >= 2 ? distinctiveTokens : allTokens;

  return {
    coreTitle: core,
    normPhrase,
    allTokens,
    effectiveTokens,
    markerType,
    rangeStart,
    rangeEnd,
    markerDisplay,
    isFinale,
  };
}

function evaluateYoutubeCandidateMatch(identity: SearchIdentity, candidate: RawYoutubeCandidate): { ok: boolean; score: number } {
  if (!identity || !candidate?.title || !candidate?.videoId) {
    return { ok: false, score: 0 };
  }

  const rawTitle = String(candidate.title).trim();
  const rawChannel = String(candidate.channel || '').trim();
  const combinedRaw = `${rawTitle} ${rawChannel}`;

  if (candidate.durationSec < 1800) return { ok: false, score: 0 };
  if (UNSAFE_OR_TRASH_RE.test(combinedRaw)) return { ok: false, score: 0 };
  if (/[a-zA-ZÀ-ỹ]-[a-zA-ZÀ-ỹ]-[a-zA-ZÀ-ỹ]/u.test(rawTitle)) return { ok: false, score: 0 };
  if (FOREIGN_ONLY_RE.test(combinedRaw)) return { ok: false, score: 0 };

  const hasVietDiacritics = VIET_DIACRITIC_RE.test(combinedRaw);
  const hasVietKeywords = /\b(thuyet\s*minh|tron\s*bo|review\s*phim|hoat\s*hinh|tap\s*\d|mua\s*\d|phan\s*\d)\b/i.test(
    normalizeAsciiTokens(combinedRaw)
  );
  if (!hasVietDiacritics && !hasVietKeywords) return { ok: false, score: 0 };

  const candNorm = normalizeAsciiTokens(rawTitle);
  const candTokensSet = new Set(candNorm.split(' ').filter(Boolean));

  const exactPhraseHit = candNorm.includes(identity.normPhrase);
  let matchedCount = 0;
  for (const tok of identity.effectiveTokens) {
    if (candTokensSet.has(tok)) matchedCount++;
  }
  const tokenRatio = matchedCount / identity.effectiveTokens.length;

  if (!exactPhraseHit) {
    if (identity.effectiveTokens.length <= 4 && tokenRatio < 1.0) return { ok: false, score: 0 };
    if (identity.effectiveTokens.length >= 5 && tokenRatio < 0.78) return { ok: false, score: 0 };
  }

  let markerBonus = 0;
  if (identity.rangeStart !== null && identity.rangeEnd !== null) {
    const reqStart = identity.rangeStart;
    const reqEnd = identity.rangeEnd;
    const candMarkerText = String(rawTitle)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase();
    const candMarkerRe =
      /\b(mua|season|ss|phan|part|tap|ep)\s*\.?\s*(\d{1,4})(?:\s*(?:[-–—+~]|den|va|to)\s*(\d{1,4}))?\b/g;
    const candMarkers: Array<{ start: number; end: number }> = [];
    let m: RegExpExecArray | null;
    while ((m = candMarkerRe.exec(candMarkerText)) !== null) {
      let s = parseInt(m[2], 10);
      let e = m[3] ? parseInt(m[3], 10) : s;
      if (e < s) [s, e] = [e, s];
      candMarkers.push({ start: s, end: e });
    }

    if (candMarkers.length === 0) {
      const isFirstInstallment = reqStart === 1 && reqEnd === 1 && identity.markerType !== 'episode';
      const isFullCompilation = /\b(full|tron bo)\b/.test(candNorm) && candidate.durationSec >= 3600;
      if (!isFirstInstallment || !isFullCompilation) return { ok: false, score: 0 };
    } else {
      const targetSpan = Math.max(1, reqEnd - reqStart + 1);
      const exactMatch = candMarkers.some((cm) => cm.start === reqStart && cm.end === reqEnd);
      const supersetMatch = candMarkers.some((cm) => cm.start <= reqStart && cm.end >= reqEnd);
      const substantialRangeOverlap =
        targetSpan >= 5 &&
        candMarkers.some((cm) => {
          const ovStart = Math.max(reqStart, cm.start);
          const ovEnd = Math.min(reqEnd, cm.end);
          return Math.max(0, ovEnd - ovStart + 1) / targetSpan >= 0.45;
        });

      if (!exactMatch && !supersetMatch && !substantialRangeOverlap) return { ok: false, score: 0 };
      markerBonus = exactMatch ? 30 : supersetMatch ? 18 : 10;
    }
  }

  if (identity.isFinale && !/\b(tap cuoi|ket cuc|end|tron bo|full)\b/.test(candNorm)) {
    return { ok: false, score: 0 };
  }

  let score = 50;
  if (exactPhraseHit) score += 30;
  score += Math.round(tokenRatio * 20);
  score += markerBonus;
  if (/\b(thuyet minh|long tieng)\b/.test(candNorm)) score += 10;
  if (/\b(full|tron bo)\b/.test(candNorm)) score += 8;
  score += Math.min(15, Math.floor(candidate.durationSec / 1800) * 2);

  return { ok: true, score };
}

async function verifyYoutubeEmbeddableAsync(videoId: string): Promise<{
  ok: boolean;
  authorName?: string;
  officialTitle?: string;
}> {
  if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) return { ok: false };

  try {
    // YouTube oEmbed chính thức là chuẩn Server-to-Server duy nhất không chặn IP Datacenter Cloudflare (ASN 13335):
    // - HTTP 200: Cho phép nhúng công khai 100%
    // - HTTP 401: Chủ kênh tắt quyền nhúng ngoại trang (playableInEmbed = false)
    // - HTTP 403 / 404: Video riêng tư hoặc đã bị xóa
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const oeRes = await fetch(oembedUrl, {
      headers: { 'User-Agent': CHROME_UA },
      signal: AbortSignal.timeout(7000),
    });
    if (!oeRes.ok) return { ok: false };
    const oeJson = (await oeRes.json()) as { author_name?: string; title?: string };

    return {
      ok: true,
      authorName: oeJson?.author_name || '',
      officialTitle: oeJson?.title || '',
    };
  } catch {
    return { ok: false };
  }
}

async function storeYoutubeThumbnailInR2OrEdgeAsync(videoId: string): Promise<string | null> {
  const thumbKey = `yt_${videoId}`;
  const candidates = [
    `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  ];

  let chosenBytes: Uint8Array | null = null;
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': CHROME_UA },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.length >= 15360) {
        chosenBytes = bytes;
        break;
      }
      if (!chosenBytes && bytes.length >= 10240) {
        chosenBytes = bytes;
      }
    } catch {}
  }

  if (!chosenBytes) return null;

  try {
    const { R2_BUCKET } = getCloudflareEnv();
    if (R2_BUCKET) {
      await R2_BUCKET.put(`thumbnails/${thumbKey}.jpg`, chosenBytes, {
        httpMetadata: {
          contentType: 'image/jpeg',
          cacheControl: 'public, max-age=31536000, immutable',
        },
      });
    }
  } catch {}

  return `/api/thumbnail/${thumbKey}`;
}

async function fetchYoutubeInnertubeSearchItemsAsync(
  query: string,
  longOnly: boolean
): Promise<any[]> {
  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/search?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': CHROME_UA,
        'Accept-Language': 'vi-VN,vi;q=0.9',
      },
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
        ...(longOnly ? { params: 'EgIYAg==' } : {}),
      }),
      signal: AbortSignal.timeout(9000),
    });

    if (res.ok) {
      const data = await res.json();
      const sections =
        data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
          ?.contents || [];
      const items: any[] = [];
      for (const sec of sections) {
        for (const it of sec?.itemSectionRenderer?.contents || []) {
          if (it?.videoRenderer) items.push(it.videoRenderer);
        }
      }
      if (items.length > 0) return items;
    }
  } catch {}

  // Dự phòng HTML search kèm SOCS consent cookie nếu Innertube lỗi tạm thời
  const spParam = longOnly ? `&sp=${YT_LONG_VIDEO_SP}` : '';
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    query
  )}${spParam}&hl=vi&gl=VN`;
  try {
    const res = await fetch(searchUrl, {
      headers: {
        'User-Agent': CHROME_UA,
        'Accept-Language': 'vi-VN,vi;q=0.9',
        Cookie: 'CONSENT=YES+cb; SOCS=CAISHAgBEhJnd3NfMjAyNDA1MTUtMF9SQzIaAmVuIAEaBgiAo_CmBg',
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const m = html.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});<\/script>/);
    if (!m) return [];
    const data = JSON.parse(m[1]);
    const sections =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
        ?.contents || [];
    const items: any[] = [];
    for (const sec of sections) {
      for (const it of sec?.itemSectionRenderer?.contents || []) {
        if (it?.videoRenderer) items.push(it.videoRenderer);
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function searchYoutubeLongCandidatesAsync(query: string): Promise<RawYoutubeCandidate[]> {
  const renderers = await fetchYoutubeInnertubeSearchItemsAsync(query, true);
  const results: RawYoutubeCandidate[] = [];
  for (const v of renderers) {
    if (!v || !v.videoId) continue;
    const durationText = v.lengthText?.simpleText || '';
    const durationSec = parseDurationToSeconds(durationText);
    if (durationSec < 1800) continue;

    const title = (v.title?.runs || []).map((r: { text?: string }) => r.text || '').join('').trim();
    const channel = (v.ownerText?.runs || []).map((r: { text?: string }) => r.text || '').join('').trim();
    results.push({
      videoId: v.videoId,
      title,
      channel,
      durationText: formatSecondsToDuration(durationSec),
      durationSec,
    });
  }
  return results;
}

export async function findSafeVietnameseYoutubeFallbackAsync(params: {
  title: string;
  channelHint?: string;
  excludeYoutubeIds?: Set<string>;
}): Promise<SafeYoutubeFallbackResult | null> {
  const identity = extractMovieSearchIdentity(params.title);
  if (!identity) return null;

  const excludeSet = params.excludeYoutubeIds || new Set<string>();
  const queries: string[] = [];
  if (identity.markerDisplay) {
    queries.push(`${identity.coreTitle} ${identity.markerDisplay} thuyết minh full`);
    queries.push(`"${identity.coreTitle}" ${identity.markerDisplay}`);
  } else {
    queries.push(`${identity.coreTitle} thuyết minh trọn bộ`);
    queries.push(`"${identity.coreTitle}" review phim full`);
  }
  if (params.channelHint && params.channelHint.length >= 3 && !/đại đạo|đao đạo|kênh phim/i.test(params.channelHint)) {
    queries.push(`${identity.coreTitle} ${identity.markerDisplay || ''} ${params.channelHint}`.trim());
  }

  const seenIds = new Set<string>();
  const scored: Array<RawYoutubeCandidate & { matchScore: number }> = [];

  for (const q of queries.slice(0, 2)) {
    const rawList = await searchYoutubeLongCandidatesAsync(q);
    for (const cand of rawList.slice(0, 12)) {
      if (seenIds.has(cand.videoId) || excludeSet.has(cand.videoId)) continue;
      seenIds.add(cand.videoId);
      const evalRes = evaluateYoutubeCandidateMatch(identity, cand);
      if (evalRes.ok) {
        scored.push({ ...cand, matchScore: evalRes.score });
      }
    }
    if (scored.length >= 3) break;
  }

  if (scored.length === 0) return null;
  scored.sort((a, b) => b.matchScore - a.matchScore);

  for (const best of scored.slice(0, 3)) {
    const embedCheck = await verifyYoutubeEmbeddableAsync(best.videoId);
    if (!embedCheck.ok) continue;

    const thumbnailPath = await storeYoutubeThumbnailInR2OrEdgeAsync(best.videoId);
    if (!thumbnailPath) continue;

    return {
      videoId: best.videoId,
      originalUrl: `https://www.youtube.com/watch?v=${best.videoId}`,
      embedUrl: `https://www.youtube.com/embed/${best.videoId}?rel=0&iv_load_policy=3&modestbranding=1`,
      platform: 'youtube',
      aspectRatio: '16:9',
      title: embedCheck.officialTitle || best.title,
      channelName: embedCheck.authorName || best.channel || 'YouTube Phim Việt',
      duration: best.durationText,
      durationSec: best.durationSec,
      thumbnail: thumbnailPath,
      matchScore: best.matchScore,
    };
  }

  return null;
}

function normalizeVietPhrase(input = ''): string {
  return String(input || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Tìm danh sách 4-6 ứng viên YouTube tiếng Việt sạch, an toàn, 100% cho phép nhúng để Admin xem xét và tự chọn tay.
 */
export async function searchCleanVietnameseYoutubeCandidatesAsync(params: {
  query: string;
  minDurationSec?: number;
  maxResults?: number;
}): Promise<SafeYoutubeFallbackResult[]> {
  const rawQuery = (params.query || '').trim();
  if (rawQuery.length < 2) return [];

  const minDur = typeof params.minDurationSec === 'number' ? params.minDurationSec : 1800;
  const maxResults = Math.min(8, Math.max(1, params.maxResults || 6));

  const identity = extractMovieSearchIdentity(rawQuery);
  const coreRaw = identity ? identity.coreTitle : rawQuery;
  const queryNorm = normalizeAsciiTokens(coreRaw);
  const queryVietNorm = normalizeVietPhrase(coreRaw);
  const allCoreTokens = queryNorm.split(' ').filter((t) => t.length >= 2);
  const filteredTokens = allCoreTokens.filter((t) => !STOP_TOKENS.has(t));
  const effectiveQueryTokens = filteredTokens.length >= 2 ? filteredTokens : allCoreTokens;

  // Truy vấn #1 luôn là tên phim gốc sạch để YouTube Innertube ưu tiên khớp chính xác tên phim 100%
  const searchQueries: string[] = [rawQuery];
  if (identity) {
    const marker = identity.markerDisplay ? ` ${identity.markerDisplay}` : '';
    const qTronBo = `${identity.coreTitle}${marker} trọn bộ`;
    if (!searchQueries.includes(qTronBo)) searchQueries.push(qTronBo);
    const qThuyetMinh = `${identity.coreTitle}${marker} thuyết minh`;
    if (!searchQueries.includes(qThuyetMinh)) searchQueries.push(qThuyetMinh);
  } else if (!/thuyết minh|vietsub|trọn bộ|review/i.test(rawQuery)) {
    searchQueries.push(`${rawQuery} trọn bộ`);
    searchQueries.push(`${rawQuery} thuyết minh`);
  }

  const seenIds = new Set<string>();
  const prelim: Array<RawYoutubeCandidate & { score: number; strongHit: boolean }> = [];

  for (const q of searchQueries.slice(0, 3)) {
    try {
      const renderers = await fetchYoutubeInnertubeSearchItemsAsync(q, minDur >= 1200);
      for (const v of renderers) {
        if (!v || !v.videoId || seenIds.has(v.videoId)) continue;
        seenIds.add(v.videoId);

        const durationText = v.lengthText?.simpleText || '';
        const durationSec = parseDurationToSeconds(durationText);
        if (durationSec < minDur) continue;

        const title = (v.title?.runs || []).map((r: { text?: string }) => r.text || '').join('').trim();
        const channel = (v.ownerText?.runs || []).map((r: { text?: string }) => r.text || '').join('').trim();
        const combinedRaw = `${title} ${channel}`;

        // Lọc sạch rác, cờ bạc, nhạc/OST, cắt chữ lách bản quyền và video tiếng nước ngoài
        if (UNSAFE_OR_TRASH_RE.test(combinedRaw)) continue;
        if (/[a-zA-ZÀ-ỹ]-[a-zA-ZÀ-ỹ]-[a-zA-ZÀ-ỹ]/u.test(title)) continue;
        if (FOREIGN_ONLY_RE.test(combinedRaw)) continue;

        const candNorm = normalizeAsciiTokens(combinedRaw);
        const hasViet =
          VIET_DIACRITIC_RE.test(combinedRaw) ||
          /\b(thuyet\s*minh|tron\s*bo|review\s*phim|hoat\s*hinh|vietsub|tap\s*\d|mua\s*\d|phan\s*\d)\b/i.test(
            candNorm
          );
        if (!hasViet) continue;

        const titleNorm = normalizeAsciiTokens(title);
        const titleVietNorm = normalizeVietPhrase(title);
        const exactVietHit = queryVietNorm.length >= 4 && titleVietNorm.includes(queryVietNorm);
        const exactAsciiHit = queryNorm.length >= 4 && titleNorm.includes(queryNorm);

        const titleTokenSet = new Set(titleNorm.split(' ').filter(Boolean));
        let hitTokens = 0;
        for (const qt of effectiveQueryTokens) {
          if (titleTokenSet.has(qt)) hitTokens++;
        }
        const ratio = effectiveQueryTokens.length > 0 ? hitTokens / effectiveQueryTokens.length : 1;

        // Chặn tuyệt đối các phim rác chỉ trùng 1-2 đại từ phổ biến ("anh ấy", "cô gái"...)
        if (!exactVietHit && !exactAsciiHit) {
          if (effectiveQueryTokens.length >= 4 && ratio < 0.55) continue;
          if (effectiveQueryTokens.length === 3 && hitTokens < 2) continue;
          if (effectiveQueryTokens.length === 2 && hitTokens < 2) continue;
          if (effectiveQueryTokens.length === 1 && hitTokens < 1) continue;
        }

        let markerBonus = 0;
        if (identity && identity.rangeStart !== null && identity.rangeEnd !== null) {
          const reqStart = identity.rangeStart;
          const reqEnd = identity.rangeEnd;
          const candMarkerRe =
            /\b(mua|season|ss|phan|part|tap|ep)\s*\.?\s*(\d{1,4})(?:\s*(?:[-–—+~]|den|va|to)\s*(\d{1,4}))?\b/g;
          const candMarkers: Array<{ start: number; end: number }> = [];
          let m: RegExpExecArray | null;
          while ((m = candMarkerRe.exec(titleNorm)) !== null) {
            let s = parseInt(m[2], 10);
            let e = m[3] ? parseInt(m[3], 10) : s;
            if (e < s) [s, e] = [e, s];
            candMarkers.push({ start: s, end: e });
          }
          if (candMarkers.length > 0) {
            const exactMarker = candMarkers.some((cm) => cm.start === reqStart && cm.end === reqEnd);
            const supersetMarker = candMarkers.some((cm) => cm.start <= reqStart && cm.end >= reqEnd);
            if (exactMarker) markerBonus = 30;
            else if (supersetMarker) markerBonus = 24;
            else markerBonus = -14;
          } else if (/\b(full|tron bo)\b/.test(titleNorm) && durationSec >= 7200) {
            markerBonus = 12;
          }
        }

        let score = Math.round(ratio * 55);
        if (exactVietHit) score += 55;
        else if (exactAsciiHit) score += 35;
        score += markerBonus;
        if (/\b(thuyet minh|long tieng)\b/.test(candNorm)) score += 10;
        if (/\b(full|tron bo)\b/.test(candNorm)) score += 10;
        score += Math.min(18, Math.floor(durationSec / 1800) * 2);

        prelim.push({
          videoId: v.videoId,
          title,
          channel,
          durationText: formatSecondsToDuration(durationSec),
          durationSec,
          score,
          strongHit: exactVietHit || exactAsciiHit || ratio >= 0.75,
        });
      }
    } catch {}

    const strongCount = prelim.filter((p) => p.strongHit).length;
    if (strongCount >= 5) break;
  }

  if (prelim.length === 0) return [];
  prelim.sort((a, b) => b.score - a.score);

  // Kiểm tra song song quyền nhúng thực tế (oEmbed 200 + playableInEmbed: true) trên top 10 ứng viên
  const topSlice = prelim.slice(0, 10);
  const verifiedChecks = await Promise.all(
    topSlice.map(async (cand) => {
      const check = await verifyYoutubeEmbeddableAsync(cand.videoId);
      return { cand, check };
    })
  );

  const validResults: SafeYoutubeFallbackResult[] = [];
  for (const { cand, check } of verifiedChecks) {
    if (!check.ok) continue;
    validResults.push({
      videoId: cand.videoId,
      originalUrl: `https://www.youtube.com/watch?v=${cand.videoId}`,
      embedUrl: `https://www.youtube.com/embed/${cand.videoId}?rel=0&iv_load_policy=3&modestbranding=1`,
      platform: 'youtube',
      aspectRatio: '16:9',
      title: check.officialTitle || cand.title,
      channelName: check.authorName || cand.channel || 'YouTube Phim Việt',
      duration: cand.durationText,
      durationSec: cand.durationSec,
      thumbnail: `/api/thumbnail/yt_${cand.videoId}`,
      matchScore: cand.score,
    });
    if (validResults.length >= maxResults) break;
  }

  return validResults;
}
