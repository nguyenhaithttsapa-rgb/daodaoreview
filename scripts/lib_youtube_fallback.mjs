import fs from 'fs';
import path from 'path';

const THUMBNAILS_DIR = path.resolve('public/thumbnails');
const CF_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || '48777b1a8744f7681cd7e137985d181e';
const CF_R2_BUCKET = process.env.CLOUDFLARE_R2_BUCKET || 'daodaoreview';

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

export function normalizeAsciiTokens(input = '') {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseDurationToSeconds(durStr = '') {
  if (!durStr) return 0;
  const clean = String(durStr).trim();
  const parts = clean.split(':').map((n) => parseInt(n, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

export function formatSecondsToDuration(sec = 0) {
  const total = Math.max(0, Math.round(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Tách tên gốc bộ phim và thông tin Mùa / Phần / Tập để đối chiếu chính xác 100% trên YouTube.
 */
export function extractMovieSearchIdentity(rawTitle = '') {
  if (!rawTitle || typeof rawTitle !== 'string') return null;

  let text = rawTitle
    .normalize('NFKC')
    .replace(/^\[\d+\+\]\s*/i, '')
    .replace(/\(Full[^)]*\)/gi, ' ')
    .replace(/\[Full[^\]]*\]/gi, ' ')
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const isFinale = /\b(tập\s*cuối|tap\s*cuoi|đại\s*kết\s*cục|end)\b/i.test(text);

  // Bắt khoảng Mùa / Phần / Tập (ví dụ: Mùa 3, Mùa 1-5, Tập 40 - 60, Phần 2, SS1)
  let markerType = null; // 'season' | 'part' | 'episode'
  let rangeStart = null;
  let rangeEnd = null;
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

  // Làm sạch phần hậu tố thể loại / thuyết minh / tên kênh để lấy tên phim cốt lõi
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

  // Nếu tiêu đề có dấu "|" ngăn cách "Mùa X | Tên Phim" thì lấy cụm có nghĩa dài nhất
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

/**
 * Kiểm tra ứng viên YouTube có khớp chính xác Tên Phim + Tập/Mùa + Tiếng Việt An Toàn không.
 */
export function evaluateYoutubeCandidateMatch(identity, candidate) {
  if (!identity || !candidate?.title || !candidate?.videoId) {
    return { ok: false, score: 0, reason: 'missing_fields' };
  }

  const rawTitle = String(candidate.title).trim();
  const rawChannel = String(candidate.channel || '').trim();
  const combinedRaw = `${rawTitle} ${rawChannel}`;

  if (candidate.durationSec < 1800) {
    return { ok: false, score: 0, reason: 'too_short_under_30m' };
  }

  if (UNSAFE_OR_TRASH_RE.test(combinedRaw)) {
    return { ok: false, score: 0, reason: 'unsafe_or_music_trash' };
  }

  // Chặn tiêu đề cắt chữ lách bản quyền (vd: đ-ộ-c á-c)
  if (/[a-zA-ZÀ-ỹ]-[a-zA-ZÀ-ỹ]-[a-zA-ZÀ-ỹ]/u.test(rawTitle)) {
    return { ok: false, score: 0, reason: 'obfuscated_piracy_title' };
  }

  if (FOREIGN_ONLY_RE.test(combinedRaw)) {
    return { ok: false, score: 0, reason: 'foreign_language' };
  }

  // Bắt buộc là tiếng Việt (có dấu tiếng Việt hoặc từ khóa tiếng Việt rõ ràng)
  const hasVietDiacritics = VIET_DIACRITIC_RE.test(combinedRaw);
  const hasVietKeywords = /\b(thuyet\s*minh|tron\s*bo|review\s*phim|hoat\s*hinh|tap\s*\d|mua\s*\d|phan\s*\d)\b/i.test(
    normalizeAsciiTokens(combinedRaw)
  );
  if (!hasVietDiacritics && !hasVietKeywords) {
    return { ok: false, score: 0, reason: 'not_vietnamese' };
  }

  const candNorm = normalizeAsciiTokens(rawTitle);
  const candTokensSet = new Set(candNorm.split(' ').filter(Boolean));

  // Đối chiếu tên phim gốc
  const exactPhraseHit = candNorm.includes(identity.normPhrase);
  let matchedCount = 0;
  for (const tok of identity.effectiveTokens) {
    if (candTokensSet.has(tok)) matchedCount++;
  }
  const tokenRatio = matchedCount / identity.effectiveTokens.length;

  if (!exactPhraseHit) {
    if (identity.effectiveTokens.length <= 4 && tokenRatio < 1.0) {
      return { ok: false, score: 0, reason: `title_mismatch(${matchedCount}/${identity.effectiveTokens.length})` };
    }
    if (identity.effectiveTokens.length >= 5 && tokenRatio < 0.78) {
      return { ok: false, score: 0, reason: `long_title_mismatch(${tokenRatio.toFixed(2)})` };
    }
  }

  // Đối chiếu Mùa / Phần / Tập để tuyệt đối không lấy nhầm Tập 1 thay cho Tập 3
  let markerBonus = 0;
  if (identity.rangeStart !== null) {
    const candMarkerText = String(rawTitle)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[đĐ]/g, 'd')
      .toLowerCase();
    const candMarkerRe =
      /\b(mua|season|ss|phan|part|tap|ep)\s*\.?\s*(\d{1,4})(?:\s*(?:[-–—+~]|den|va|to)\s*(\d{1,4}))?\b/g;
    const candMarkers = [];
    let m;
    while ((m = candMarkerRe.exec(candMarkerText)) !== null) {
      let s = parseInt(m[2], 10);
      let e = m[3] ? parseInt(m[3], 10) : s;
      if (e < s) [s, e] = [e, s];
      candMarkers.push({ kind: m[1], start: s, end: e });
    }

    if (candMarkers.length === 0) {
      // Nếu phim cần tìm Mùa 1 / Phần 1 mà YouTube là bản "Full Trọn Bộ" không đánh số mùa thì vẫn chấp nhận
      const isFirstInstallment = identity.rangeStart === 1 && identity.rangeEnd === 1 && identity.markerType !== 'episode';
      const isFullCompilation = /\b(full|tron bo)\b/.test(candNorm) && candidate.durationSec >= 3600;
      if (!isFirstInstallment || !isFullCompilation) {
        return { ok: false, score: 0, reason: 'missing_required_episode_marker' };
      }
    } else {
      const targetSpan = Math.max(1, identity.rangeEnd - identity.rangeStart + 1);
      const exactMatch = candMarkers.some(
        (cm) => cm.start === identity.rangeStart && cm.end === identity.rangeEnd
      );
      const supersetMatch = candMarkers.some(
        (cm) => cm.start <= identity.rangeStart && cm.end >= identity.rangeEnd
      );
      // Nếu là gộp nhiều tập (ví dụ Tập 40-60) và bản YouTube trùng >= 45% số tập trong khoảng (ví dụ Tập 41-50)
      const substantialRangeOverlap =
        targetSpan >= 5 &&
        candMarkers.some((cm) => {
          const ovStart = Math.max(identity.rangeStart, cm.start);
          const ovEnd = Math.min(identity.rangeEnd, cm.end);
          const ovCount = Math.max(0, ovEnd - ovStart + 1);
          return ovCount / targetSpan >= 0.45;
        });

      if (!exactMatch && !supersetMatch && !substantialRangeOverlap) {
        return { ok: false, score: 0, reason: 'conflicting_episode_number' };
      }
      markerBonus = exactMatch ? 30 : supersetMatch ? 18 : 10;
    }
  }

  if (identity.isFinale && !/\b(tap cuoi|ket cuc|end|tron bo|full)\b/.test(candNorm)) {
    return { ok: false, score: 0, reason: 'missing_finale_marker' };
  }

  let score = 50;
  if (exactPhraseHit) score += 30;
  score += Math.round(tokenRatio * 20);
  score += markerBonus;
  if (/\b(thuyet minh|long tieng)\b/.test(candNorm)) score += 10;
  if (/\b(full|tron bo)\b/.test(candNorm)) score += 8;
  // Ưu tiên bản thời lượng dài đầy đủ
  score += Math.min(15, Math.floor(candidate.durationSec / 1800) * 2);

  return { ok: true, score, reason: 'matched' };
}

/**
 * Xác thực 2 lớp xem video YouTube có thực sự cho phép nhúng ngoại trang (playableInEmbed + oEmbed 200) không.
 */
export async function verifyYoutubeEmbeddable(videoId) {
  if (!videoId || !/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    return { ok: false, reason: 'invalid_video_id' };
  }

  try {
    // Lớp 1: YouTube oEmbed chính thức (trả 401 ngay lập tức nếu chủ kênh tắt nhúng, 403/404 nếu riêng tư/xóa)
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const oeRes = await fetch(oembedUrl, {
      headers: { 'User-Agent': CHROME_UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!oeRes.ok) {
      return { ok: false, reason: `oembed_http_${oeRes.status}` };
    }
    const oeJson = await oeRes.json();

    // Lớp 2: Kiểm tra ytInitialPlayerResponse trên trang watch để chắc chắn không bị chặn tuổi / vùng / nhúng
    const watchRes = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=vi&gl=VN`, {
      headers: {
        'User-Agent': CHROME_UA,
        'Accept-Language': 'vi-VN,vi;q=0.9',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!watchRes.ok) {
      return { ok: false, reason: `watch_http_${watchRes.status}` };
    }
    const html = await watchRes.text();

    if (!/"playableInEmbed"\s*:\s*true/.test(html)) {
      return { ok: false, reason: 'playableInEmbed_false' };
    }
    const statusMatch = html.match(/"playabilityStatus"\s*:\s*\{\s*"status"\s*:\s*"([^"]+)"/);
    if (statusMatch && statusMatch[1] !== 'OK') {
      return { ok: false, reason: `playability_${statusMatch[1]}` };
    }
    if (/"age_verification_required"\s*:\s*true/i.test(html)) {
      return { ok: false, reason: 'age_restricted' };
    }

    return {
      ok: true,
      authorName: oeJson?.author_name || '',
      officialTitle: oeJson?.title || '',
    };
  } catch (err) {
    return { ok: false, reason: `verify_error_${err?.message || 'timeout'}` };
  }
}

/**
 * Tải ảnh bìa gốc HD từ YouTube (>= 15 KB), lưu vào public/thumbnails/yt_{videoId}.jpg và đẩy lên Cloudflare R2.
 */
export async function downloadAndStoreYoutubeThumbnail(videoId) {
  const thumbKey = `yt_${videoId}`;
  const candidates = [
    `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/sddefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
  ];

  let chosenBuffer = null;
  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': CHROME_UA },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length >= 15360) {
        chosenBuffer = buf;
        break;
      }
      // hqdefault đôi khi 11-14KB trên khung tối giản, chỉ dùng nếu không có bản lớn hơn và >= 10KB
      if (!chosenBuffer && buf.length >= 10240) {
        chosenBuffer = buf;
      }
    } catch {}
  }

  if (!chosenBuffer) return null;

  try {
    if (!fs.existsSync(THUMBNAILS_DIR)) {
      fs.mkdirSync(THUMBNAILS_DIR, { recursive: true });
    }
    fs.writeFileSync(path.join(THUMBNAILS_DIR, `${thumbKey}.jpg`), chosenBuffer);
  } catch {}

  const cfToken = process.env.CLOUDFLARE_API_TOKEN;
  if (cfToken) {
    try {
      const r2Url = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/r2/buckets/${CF_R2_BUCKET}/objects/thumbnails/${thumbKey}.jpg`;
      await fetch(r2Url, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${cfToken}`,
          'Content-Type': 'image/jpeg',
        },
        body: chosenBuffer,
        signal: AbortSignal.timeout(12000),
      });
    } catch {}
  }

  return `/api/thumbnail/${thumbKey}`;
}

async function searchYoutubeLongCandidates(query) {
  const safeQuery = typeof String.prototype.toWellFormed === 'function'
    ? String(query || '').toWellFormed()
    : String(query || '').replace(/[\uD800-\uDFFF]/g, '');
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    safeQuery
  )}&sp=${YT_LONG_VIDEO_SP}&hl=vi&gl=VN`;

  try {
    const res = await fetch(searchUrl, {
      headers: {
        'User-Agent': CHROME_UA,
        'Accept-Language': 'vi-VN,vi;q=0.9',
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const m = html.match(/var ytInitialData\s*=\s*(\{[\s\S]*?\});<\/script>/);
    if (!m) return [];

    const data = JSON.parse(m[1]);
    const sections =
      data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer?.contents || [];
    const results = [];

    for (const sec of sections) {
      const items = sec?.itemSectionRenderer?.contents || [];
      for (const it of items) {
        const v = it?.videoRenderer;
        if (!v || !v.videoId) continue;
        const durationText = v.lengthText?.simpleText || '';
        const durationSec = parseDurationToSeconds(durationText);
        if (durationSec < 1800) continue; // Chỉ nhận phim dài >= 30 phút

        const title = (v.title?.runs || []).map((r) => r.text).join('').trim();
        const channel = (v.ownerText?.runs || []).map((r) => r.text).join('').trim();
        results.push({
          videoId: v.videoId,
          title,
          channel,
          durationText: formatSecondsToDuration(durationSec),
          durationSec,
        });
      }
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * Tìm nguồn YouTube tiếng Việt an toàn, >= 30 phút, cho phép nhúng 100% để thay thế cho video Facebook hỏng / cấm nhúng.
 */
export async function findSafeVietnameseYoutubeFallback({
  title,
  channelHint = '',
  excludeYoutubeIds = new Set(),
} = {}) {
  const identity = extractMovieSearchIdentity(title);
  if (!identity) return null;

  const queries = [];
  if (identity.markerDisplay) {
    queries.push(`${identity.coreTitle} ${identity.markerDisplay} thuyết minh full`);
    queries.push(`"${identity.coreTitle}" ${identity.markerDisplay}`);
  } else {
    queries.push(`${identity.coreTitle} thuyết minh trọn bộ`);
    queries.push(`"${identity.coreTitle}" review phim full`);
  }
  if (channelHint && channelHint.length >= 3 && !/đại đạo|đao đạo|kênh phim/i.test(channelHint)) {
    queries.push(`${identity.coreTitle} ${identity.markerDisplay || ''} ${channelHint}`.trim());
  }

  const seenIds = new Set();
  const scoredCandidates = [];

  for (const q of queries.slice(0, 2)) {
    const rawList = await searchYoutubeLongCandidates(q);
    for (const cand of rawList.slice(0, 12)) {
      if (seenIds.has(cand.videoId) || excludeYoutubeIds.has(cand.videoId)) continue;
      seenIds.add(cand.videoId);

      const evalRes = evaluateYoutubeCandidateMatch(identity, cand);
      if (evalRes.ok) {
        scoredCandidates.push({ ...cand, matchScore: evalRes.score });
      }
    }
    if (scoredCandidates.length >= 3) break;
  }

  if (scoredCandidates.length === 0) return null;

  scoredCandidates.sort((a, b) => b.matchScore - a.matchScore);

  // Kiểm tra quyền nhúng thực tế trên tối đa 4 ứng viên điểm cao nhất
  for (const best of scoredCandidates.slice(0, 4)) {
    const embedCheck = await verifyYoutubeEmbeddable(best.videoId);
    if (!embedCheck.ok) continue;

    const thumbnailPath = await downloadAndStoreYoutubeThumbnail(best.videoId);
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
