import { getCloudflareEnv } from '@/lib/cfEnv';
import { isFacebookGenericBoilerplate } from '@/lib/facebookResolver';
import {
  SafeYoutubeFallbackResult,
  searchCleanVietnameseYoutubeCandidatesAsync,
} from '@/lib/youtubeFallback';

type WorkersAiBinding = ReturnType<typeof getCloudflareEnv>['AI'];

export interface AiMovieAnalysisResult {
  movieTitle: string;
  episodeOrSeasonBadge: string;
  category: string;
  plotSummary: string;
  youtubeQueries: string[];
  extractedFromImageText?: string;
  candidates: SafeYoutubeFallbackResult[];
}

const VALID_CATEGORIES = [
  'Tu Tiên',
  'Huyền Huyễn',
  'Cổ Trang',
  'Đô Thị',
  'Kịch Tính',
  'Hành Động',
  'Trọng Sinh',
  'Nghịch Thiên',
  'Hài Hước',
  'Khoa Huyễn 3D',
  'Phim Ngắn',
];

function decodeDataUrlToBytes(dataUrl: string): number[] | null {
  try {
    const base64Part = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    if (!base64Part) return null;
    const binary = atob(base64Part.trim());
    // Giới hạn ảnh gửi vào Vision <= 1.8MB để tránh quá bộ nhớ Worker
    if (binary.length > 1_850_000) return null;
    const arr = new Array<number>(binary.length);
    for (let i = 0; i < binary.length; i++) {
      arr[i] = binary.charCodeAt(i);
    }
    return arr;
  } catch {
    return null;
  }
}

async function fetchRemoteImageAsBytesAndDataUrlAsync(remoteUrl?: string): Promise<{
  bytes: number[] | null;
  dataUrl: string | null;
}> {
  if (!remoteUrl || !remoteUrl.startsWith('http')) {
    return { bytes: null, dataUrl: null };
  }
  try {
    const res = await fetch(remoteUrl, {
      headers: {
        'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return { bytes: null, dataUrl: null };
    const ab = await res.arrayBuffer();
    if (ab.byteLength < 3000 || ab.byteLength > 1_850_000) {
      return { bytes: null, dataUrl: null };
    }
    const u8 = new Uint8Array(ab);
    const bytes = Array.from(u8);
    let binary = '';
    const chunkSize = 8192;
    for (let i = 0; i < u8.length; i += chunkSize) {
      binary += String.fromCharCode(...u8.subarray(i, i + chunkSize));
    }
    const ct = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    const dataUrl = `data:${ct};base64,${btoa(binary)}`;
    return { bytes, dataUrl };
  } catch {
    return { bytes: null, dataUrl: null };
  }
}

async function extractTextFromScreenshotWithVisionAsync(
  ai: WorkersAiBinding,
  imageDataUrl?: string,
  remoteImageUrl?: string
): Promise<string> {
  if (!ai || (!imageDataUrl && !remoteImageUrl)) return '';

  let effectiveDataUrl = imageDataUrl || null;
  let preloadedBytes: number[] | null = null;
  if (!effectiveDataUrl && remoteImageUrl) {
    const fetched = await fetchRemoteImageAsBytesAndDataUrlAsync(remoteImageUrl);
    effectiveDataUrl = fetched.dataUrl;
    preloadedBytes = fetched.bytes;
  }

  // Thử Llama-3.2 Vision (hỗ trợ image_url data URI) rồi fallback sang LLaVA 1.5 (mảng byte)
  if (effectiveDataUrl) {
    try {
      const visionRes = await ai.run('@cf/meta/llama-3.2-11b-vision-instruct', {
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: 'Đọc toàn bộ chữ tiếng Việt xuất hiện trên ảnh bìa / khung hình video phim này: tên bộ phim, số tập/mùa, tiêu đề in trên poster và phụ đề. Trả về nguyên văn tiếng Việt rõ ràng.',
              },
              {
                type: 'image_url',
                image_url: { url: effectiveDataUrl },
              },
            ],
          },
        ],
        max_tokens: 450,
      });
      const txt = String(
        (visionRes as any)?.response ||
          (visionRes as any)?.choices?.[0]?.message?.content ||
          ''
      ).trim();
      if (txt && txt.length >= 6) return txt;
    } catch {}
  }

  const imgBytes = preloadedBytes || (effectiveDataUrl ? decodeDataUrlToBytes(effectiveDataUrl) : null);
  if (imgBytes) {
    try {
      const llavaRes = await ai.run('@cf/llava-hf/llava-1.5-7b-hf', {
        image: imgBytes,
        prompt:
          'Read all visible Vietnamese text, movie title, episode number, and subtitles printed on this video poster image.',
        max_tokens: 350,
      });
      const txt = String((llavaRes as any)?.description || (llavaRes as any)?.response || '').trim();
      if (txt && txt.length >= 6) return txt;
    } catch {}
  }

  return '';
}

function parseAiTags(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw) return out;
  const re = /\[([A-Z0-9_]+)\]\s*([\s\S]*?)(?=\n\s*\[[A-Z0-9_]+\]|$)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    const k = m[1].trim().toUpperCase();
    const v = m[2].replace(/\s+/g, ' ').trim();
    if (v) out[k] = v;
  }
  return out;
}

/**
 * Dùng Cloudflare Workers AI phân tích Tên Phim, Nội Dung Cốt Truyện, Thể Loại từ caption/mô tả/ảnh chụp màn hình,
 * sau đó tự động truy vấn đa luồng trên YouTube để lấy danh sách video tiếng Việt sạch cho phép nhúng.
 */
export async function analyzeMovieAndFindYoutubeAsync(params: {
  rawText?: string;
  filmNameHint?: string;
  channelHint?: string;
  imageDataUrl?: string;
  remoteImageUrl?: string;
  minDurationSec?: number;
}): Promise<AiMovieAnalysisResult> {
  const { AI } = getCloudflareEnv();
  const minDur = typeof params.minDurationSec === 'number' ? params.minDurationSec : 1800;

  // Loại bỏ URL thuần túy (như https://www.facebook.com/reel/29317949237825617) khỏi dữ liệu chữ để AI tuyệt đối KHÔNG ĐƯỢC tự bịa tên phim ảo khi người dùng chỉ dán mỗi link số!
  const strippedRawText = String(params.rawText || '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const strippedFilmHint = String(params.filmNameHint || '')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const cleanInputText = isFacebookGenericBoilerplate(strippedRawText) ? '' : strippedRawText;
  const cleanFilmHint = isFacebookGenericBoilerplate(strippedFilmHint) ? '' : strippedFilmHint;

  let visionExtractedText = '';
  // Tự động dùng Vision AI đọc chữ in trên ảnh bìa og:image của link Reels (khi Reels chỉ gắn hashtag hoặc để trống caption!)
  if (
    (params.imageDataUrl || params.remoteImageUrl) &&
    !cleanFilmHint &&
    (!cleanInputText || cleanInputText.length < 25)
  ) {
    visionExtractedText = await extractTextFromScreenshotWithVisionAsync(
      AI,
      params.imageDataUrl,
      params.remoteImageUrl
    );
  }

  const combinedSource = [cleanFilmHint, cleanInputText, visionExtractedText]
    .filter(Boolean)
    .join('\n')
    .trim();

  if (!combinedSource || combinedSource.length < 2) {
    return {
      movieTitle: '',
      episodeOrSeasonBadge: '',
      category: 'Tu Tiên',
      plotSummary: '',
      youtubeQueries: [],
      extractedFromImageText: visionExtractedText || undefined,
      candidates: [],
    };
  }

  let movieTitle = cleanFilmHint || cleanInputText.split('\n')[0].slice(0, 85).trim();
  let episodeOrSeasonBadge = '';
  let category = 'Tu Tiên';
  let plotSummary = '';
  let youtubeQueries: string[] = [];

  if (AI) {
    const sysPrompt = [
      'Bạn là Chuyên gia nhận diện Phim Hoạt Hình 3D (Donghua), Tiên Hiệp & Phim Ngắn Thuyết Minh tiếng Việt.',
      'Từ văn bản caption / phụ đề / mô tả thô được cung cấp, hãy loại bỏ hoàn toàn quảng cáo Shopee/affiliate/câu view rác để bóc tách CHÍNH XÁC tên bộ phim, phần/tập, phân tích tóm tắt nội dung phim và tạo 3 truy vấn tìm kiếm YouTube tiếng Việt chuẩn xác nhất.',
      'Trả lời ĐÚNG theo các thẻ [TAG] sau (mỗi thẻ 1 dòng, không giải thích thêm):',
      '[TITLE] Tên chính xác của bộ phim tiếng Việt (ngắn gọn, chuẩn xác, kèm Mùa/Phần/Tập nếu có)',
      '[BADGE] Mùa / Phần / Tập (ví dụ: Mùa 3, Tập 1-20, hoặc Full Trọn Bộ)',
      `[CATEGORY] Chọn đúng 1 thể loại trong: ${VALID_CATEGORIES.join(', ')}`,
      '[PLOT] Phân tích tóm tắt nội dung cốt truyện, bối cảnh và nhân vật chính của bộ phim trong 3-4 câu tiếng Việt mạch lạc (70-120 từ)',
      '[YT_Q1] Truy vấn tìm kiếm YouTube số 1 (tên phim chuẩn + mùa/tập + thuyết minh full)',
      '[YT_Q2] Truy vấn tìm kiếm YouTube số 2 (tên cốt lõi bộ phim + trọn bộ)',
      '[YT_Q3] Truy vấn tìm kiếm YouTube số 3 (tên phim hoặc cụm tình tiết đặc trưng + review phim)',
    ].join('\n');

    const usrPrompt = `Dữ liệu đầu vào:\n${combinedSource.slice(0, 1800)}${
      params.channelHint ? `\nKênh gợi ý: ${params.channelHint}` : ''
    }`;

    for (const model of ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct-fast']) {
      try {
        const res = await AI.run(model, {
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: usrPrompt },
          ],
          max_tokens: 700,
          temperature: 0.25,
        });
        const rawOut = String(
          (res as any)?.response || (res as any)?.choices?.[0]?.message?.content || ''
        ).trim();
        const tags = parseAiTags(rawOut);
        if (tags.TITLE && tags.TITLE.length >= 2) {
          movieTitle = tags.TITLE;
          episodeOrSeasonBadge = tags.BADGE || '';
          if (tags.CATEGORY && VALID_CATEGORIES.includes(tags.CATEGORY)) {
            category = tags.CATEGORY;
          }
          plotSummary = tags.PLOT || '';
          youtubeQueries = [tags.YT_Q1, tags.YT_Q2, tags.YT_Q3]
            .filter((q): q is string => Boolean(q && q.length >= 3));
          break;
        }
      } catch {}
    }
  }

  if (youtubeQueries.length === 0 && movieTitle) {
    youtubeQueries = [
      `${movieTitle} thuyết minh trọn bộ`,
      `${movieTitle} review phim full`,
    ];
  }

  // Tự động chạy tìm kiếm YouTube song song / nối tiếp qua các truy vấn AI để gộp danh sách ứng viên sạch nhất
  const mergedMap = new Map<string, SafeYoutubeFallbackResult>();
  for (const q of youtubeQueries.slice(0, 3)) {
    const found = await searchCleanVietnameseYoutubeCandidatesAsync({
      query: q,
      minDurationSec: minDur,
      maxResults: 6,
    });
    for (const item of found) {
      if (!mergedMap.has(item.videoId)) {
        mergedMap.set(item.videoId, item);
      }
    }
    if (mergedMap.size >= 6) break;
  }

  // Nếu lọc >= 30 phút chưa ra kết quả nào mà người dùng tìm phim ngắn / tập lẻ, tự động thử nới xuống >= 12 phút
  if (mergedMap.size === 0 && minDur >= 1800 && youtubeQueries[0]) {
    const relaxed = await searchCleanVietnameseYoutubeCandidatesAsync({
      query: youtubeQueries[0],
      minDurationSec: 720,
      maxResults: 6,
    });
    for (const item of relaxed) {
      if (!mergedMap.has(item.videoId)) {
        mergedMap.set(item.videoId, item);
      }
    }
  }

  return {
    movieTitle,
    episodeOrSeasonBadge,
    category,
    plotSummary,
    youtubeQueries,
    extractedFromImageText: visionExtractedText || undefined,
    candidates: Array.from(mergedMap.values()).slice(0, 6),
  };
}
