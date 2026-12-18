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

async function extractTextFromScreenshotWithVisionAsync(
  ai: WorkersAiBinding,
  imageDataUrl?: string
): Promise<string> {
  if (!ai || !imageDataUrl) return '';

  // Thử Llama-3.2 Vision (hỗ trợ image_url data URI) rồi fallback sang LLaVA 1.5 (mảng byte)
  try {
    const visionRes = await ai.run('@cf/meta/llama-3.2-11b-vision-instruct', {
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Đọc toàn bộ chữ tiếng Việt xuất hiện trong ảnh chụp màn hình video Facebook/phim này: tên bộ phim, tiêu đề bài đăng, tên kênh, phụ đề trên khung hình và mô tả nội dung. Trả về nguyên văn tiếng Việt rõ ràng.',
            },
            {
              type: 'image_url',
              image_url: { url: imageDataUrl },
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

  const imgBytes = decodeDataUrlToBytes(imageDataUrl);
  if (imgBytes) {
    try {
      const llavaRes = await ai.run('@cf/llava-hf/llava-1.5-7b-hf', {
        image: imgBytes,
        prompt:
          'Read all visible Vietnamese text, movie title, channel name, caption, and subtitles in this screenshot and describe what movie scene is shown.',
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
  minDurationSec?: number;
}): Promise<AiMovieAnalysisResult> {
  const { AI } = getCloudflareEnv();
  const minDur = typeof params.minDurationSec === 'number' ? params.minDurationSec : 1800;

  const cleanInputText = isFacebookGenericBoilerplate(params.rawText)
    ? ''
    : String(params.rawText || '').trim();
  const cleanFilmHint = isFacebookGenericBoilerplate(params.filmNameHint)
    ? ''
    : String(params.filmNameHint || '').trim();

  let visionExtractedText = '';
  if (params.imageDataUrl && (!cleanInputText || cleanInputText.length < 15)) {
    visionExtractedText = await extractTextFromScreenshotWithVisionAsync(AI, params.imageDataUrl);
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
