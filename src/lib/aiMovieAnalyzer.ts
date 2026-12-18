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
  detectedChannel?: string;
  category: string;
  plotSummary: string;
  youtubeQueries: string[];
  extractedFromImageText?: string;
  visionModelUsed?: string;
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
    if (binary.length > 3_500_000) return null;
    const arr = new Array<number>(binary.length);
    for (let i = 0; i < binary.length; i++) {
      arr[i] = binary.charCodeAt(i);
    }
    return arr;
  } catch {
    return null;
  }
}

async function runAiWithAutoLicenseAgree(
  ai: WorkersAiBinding,
  model: string,
  payload: Record<string, unknown>
): Promise<any> {
  if (!ai) return null;
  try {
    return await ai.run(model, payload);
  } catch (err: any) {
    const msg = String(err?.message || err || '');
    if (/agree|license|terms/i.test(msg)) {
      try {
        await ai.run(model, { prompt: 'agree' });
      } catch {}
      return await ai.run(model, payload);
    }
    throw err;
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
): Promise<{ text: string; modelUsed: string }> {
  if (!ai || (!imageDataUrl && !remoteImageUrl)) {
    return { text: '', modelUsed: '' };
  }

  let effectiveDataUrl = imageDataUrl || null;
  let preloadedBytes: number[] | null = null;
  if (!effectiveDataUrl && remoteImageUrl) {
    const fetched = await fetchRemoteImageAsBytesAndDataUrlAsync(remoteImageUrl);
    effectiveDataUrl = fetched.dataUrl;
    preloadedBytes = fetched.bytes;
  }

  const visionPrompt = [
    'Bạn đang đọc ảnh chụp màn hình một video phim (Facebook Reels / Watch / TikTok / YouTube) tại Việt Nam.',
    'QUAN TRỌNG: Hãy BỎ QUA thanh địa chỉ và các tab trình duyệt Chrome ở sát mép trên cùng màn hình, và BỎ QUA nhãn quảng cáo Shopee.',
    'Hãy tập trung vào KHUNG VIDEO PHIM Ở GIỮA MÀN HÌNH và đọc CHÍNH XÁC từng chữ tiếng Việt xuất hiện trong khung video đó:',
    '1. Dòng tiêu đề phim / tên phần / số tập nằm ngay bên dưới tên kênh hoặc in nổi trên video (ví dụ: "Phần 3: Anh Ấy Có Chút Quá Ngông Cuồng!...").',
    '2. Tên kênh đăng tải video (ví dụ: "Thỏ Phim 0H 4").',
    '3. Dòng phụ đề hội thoại hoặc mô tả bối cảnh nhân vật đang xuất hiện trong video (cổ trang tu tiên 3D hay ngôn tình tổng tài hiện đại người thật).',
    'Trả về đầy đủ, chính xác nguyên văn tiếng Việt có dấu.',
  ].join('\n');

  // Tầng 1 & 2: Llama-4 Scout 17B Multimodal & Mistral Small 3.1 24B Vision (chuẩn OpenAI content image_url)
  if (effectiveDataUrl) {
    for (const mmModel of [
      '@cf/meta/llama-4-scout-17b-16e-instruct',
      '@cf/mistralai/mistral-small-3.1-24b-instruct',
    ]) {
      try {
        const res = await runAiWithAutoLicenseAgree(ai, mmModel, {
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: visionPrompt },
                { type: 'image_url', image_url: { url: effectiveDataUrl } },
              ],
            },
          ],
          max_tokens: 550,
          temperature: 0.15,
        });
        const rawContent =
          (res as any)?.response ??
          (res as any)?.choices?.[0]?.message?.content ??
          '';
        const txt = (typeof rawContent === 'string' ? rawContent : JSON.stringify(rawContent)).trim();
        if (txt && txt.length >= 8) {
          return { text: txt, modelUsed: mmModel };
        }
      } catch {}
    }
  }

  // Tầng 3: Llama 3.2 11B Vision Instruct (chuẩn Cloudflare native: messages text + top-level image: number[] + auto agree)
  const imgBytes = preloadedBytes || (effectiveDataUrl ? decodeDataUrlToBytes(effectiveDataUrl) : null);
  if (imgBytes) {
    try {
      const llama32Res = await runAiWithAutoLicenseAgree(
        ai,
        '@cf/meta/llama-3.2-11b-vision-instruct',
        {
          messages: [{ role: 'user', content: visionPrompt }],
          image: imgBytes,
          max_tokens: 500,
        }
      );
      const txt = String(
        (llama32Res as any)?.response ||
          (llama32Res as any)?.choices?.[0]?.message?.content ||
          ''
      ).trim();
      if (txt && txt.length >= 8) {
        return { text: txt, modelUsed: '@cf/meta/llama-3.2-11b-vision-instruct' };
      }
    } catch {}

    // Tầng 4: LLaVA 1.5 7B dự phòng
    try {
      const llavaRes = await ai.run('@cf/llava-hf/llava-1.5-7b-hf', {
        image: imgBytes,
        prompt:
          'Read the exact Vietnamese movie title, part/episode number, and channel name printed inside the center video player of this screenshot.',
        max_tokens: 350,
      });
      const txt = String((llavaRes as any)?.description || (llavaRes as any)?.response || '').trim();
      if (txt && txt.length >= 8) {
        return { text: txt, modelUsed: '@cf/llava-hf/llava-1.5-7b-hf' };
      }
    } catch {}
  }

  return { text: '', modelUsed: '' };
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
  let visionModelUsed = '';
  // Luôn chạy Vision AI khi người dùng tải lên / dán ảnh chụp màn hình (imageDataUrl), hoặc khi link Reels không có chữ caption mà có og:image!
  if (
    params.imageDataUrl ||
    (params.remoteImageUrl && !cleanFilmHint && (!cleanInputText || cleanInputText.length < 25))
  ) {
    const vOut = await extractTextFromScreenshotWithVisionAsync(
      AI,
      params.imageDataUrl,
      params.remoteImageUrl
    );
    visionExtractedText = vOut.text;
    visionModelUsed = vOut.modelUsed;
  }

  const combinedSource = [
    cleanFilmHint ? `Tên phim gợi ý: ${cleanFilmHint}` : '',
    cleanInputText ? `Văn bản đính kèm: ${cleanInputText}` : '',
    visionExtractedText ? `Chữ đọc từ ảnh chụp màn hình video:\n${visionExtractedText}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .trim();

  if (!combinedSource || combinedSource.length < 2) {
    return {
      movieTitle: '',
      episodeOrSeasonBadge: '',
      detectedChannel: '',
      category: 'Tu Tiên',
      plotSummary: '',
      youtubeQueries: [],
      extractedFromImageText: visionExtractedText || undefined,
      visionModelUsed: visionModelUsed || undefined,
      candidates: [],
    };
  }

  let movieTitle = cleanFilmHint || '';
  let episodeOrSeasonBadge = '';
  let detectedChannel = params.channelHint || '';
  let category = 'Tu Tiên';
  let plotSummary = '';
  let youtubeQueries: string[] = [];

  if (AI) {
    const sysPrompt = [
      'Bạn là Chuyên gia nhận diện Phim Hoạt Hình 3D (Donghua), Tiên Hiệp & Phim Ngắn Ngôn Tình Thuyết Minh tiếng Việt.',
      'Từ dữ liệu chữ đọc trên ảnh chụp màn hình video hoặc caption thô, hãy loại bỏ hoàn toàn tên các tab trình duyệt Chrome (như Analytics, Lập chỉ mục video, Dao Dao Review), bỏ quảng cáo Shopee/affiliate, và chỉ lấy CHÍNH XÁC tên bộ phim đang phát ở khung video chính.',
      'Trả lời ĐÚNG theo các thẻ [TAG] sau (mỗi thẻ 1 dòng, không giải thích thêm):',
      '[TITLE] Tên chính xác của bộ phim tiếng Việt (kèm Phần/Mùa/Tập nếu có, ví dụ: Phần 3: Anh Ấy Có Chút Quá Ngông Cuồng)',
      '[CORE_NAME] Tên gốc bộ phim không kèm số phần/tập (ví dụ: Anh Ấy Có Chút Quá Ngông Cuồng)',
      '[BADGE] Mùa / Phần / Tập (ví dụ: Phần 3, Mùa 2, Tập 1-20, hoặc Full Trọn Bộ)',
      '[CHANNEL] Tên kênh đăng video nếu thấy trong ảnh (ví dụ: Thỏ Phim 0H 4), nếu không thấy để trống',
      `[CATEGORY] Chọn đúng 1 thể loại phù hợp nhất trong: ${VALID_CATEGORIES.join(', ')}`,
      '[PLOT] Phân tích tóm tắt nội dung cốt truyện, bối cảnh và nhân vật chính của bộ phim trong 3-4 câu tiếng Việt mạch lạc (80-130 từ)',
      '[YT_Q1] Truy vấn tìm kiếm YouTube số 1 (tên phim kèm phần/tập, ví dụ: Phần 3 Anh Ấy Có Chút Quá Ngông Cuồng)',
      '[YT_Q2] Truy vấn tìm kiếm YouTube số 2 (tên gốc bộ phim + trọn bộ, ví dụ: Anh Ấy Có Chút Quá Ngông Cuồng trọn bộ)',
      '[YT_Q3] Truy vấn tìm kiếm YouTube số 3 (tên gốc bộ phim + review phim full)',
    ].join('\n');

    const usrPrompt = `${combinedSource.slice(0, 2200)}${
      params.channelHint ? `\nKênh gợi ý: ${params.channelHint}` : ''
    }`;

    for (const model of ['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct-fast']) {
      try {
        const res = await AI.run(model, {
          messages: [
            { role: 'system', content: sysPrompt },
            { role: 'user', content: usrPrompt },
          ],
          max_tokens: 750,
          temperature: 0.2,
        });
        const rawOut = String(
          (res as any)?.response || (res as any)?.choices?.[0]?.message?.content || ''
        ).trim();
        const tags = parseAiTags(rawOut);
        if (tags.TITLE && tags.TITLE.length >= 2) {
          movieTitle = tags.TITLE.replace(/\.\.\.+$/, '').trim();
          episodeOrSeasonBadge = tags.BADGE || '';
          if (tags.CHANNEL && !params.channelHint) {
            detectedChannel = tags.CHANNEL;
          }
          if (tags.CATEGORY && VALID_CATEGORIES.includes(tags.CATEGORY)) {
            category = tags.CATEGORY;
          }
          plotSummary = tags.PLOT || '';
          const coreName = (tags.CORE_NAME || movieTitle).replace(/\.\.\.+$/, '').trim();
          youtubeQueries = [
            tags.YT_Q1,
            tags.YT_Q2,
            coreName,
            tags.YT_Q3,
          ].filter((q): q is string => Boolean(q && q.length >= 3));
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

  // Tự động chạy tìm kiếm YouTube qua các truy vấn AI để gộp danh sách ứng viên khớp điểm cao nhất
  const mergedMap = new Map<string, SafeYoutubeFallbackResult>();
  for (const q of youtubeQueries.slice(0, 3)) {
    const found = await searchCleanVietnameseYoutubeCandidatesAsync({
      query: q,
      minDurationSec: minDur,
      maxResults: 6,
    });
    for (const item of found) {
      const prev = mergedMap.get(item.videoId);
      if (!prev || item.matchScore > prev.matchScore) {
        mergedMap.set(item.videoId, item);
      }
    }
    const highConfidenceCount = Array.from(mergedMap.values()).filter((x) => x.matchScore >= 115).length;
    if (highConfidenceCount >= 4) break;
  }

  // Nếu lọc >= 30 phút chưa ra kết quả nào mà người dùng tìm phim ngắn / tập lẻ, tự động thử nới xuống >= 12 phút
  if (mergedMap.size === 0 && minDur >= 1800 && youtubeQueries[0]) {
    const relaxed = await searchCleanVietnameseYoutubeCandidatesAsync({
      query: youtubeQueries[0],
      minDurationSec: 720,
      maxResults: 6,
    });
    for (const item of relaxed) {
      const prev = mergedMap.get(item.videoId);
      if (!prev || item.matchScore > prev.matchScore) {
        mergedMap.set(item.videoId, item);
      }
    }
  }

  const sortedCandidates = Array.from(mergedMap.values())
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, 6);

  return {
    movieTitle,
    episodeOrSeasonBadge,
    detectedChannel: detectedChannel || undefined,
    category,
    plotSummary,
    youtubeQueries,
    extractedFromImageText: visionExtractedText || undefined,
    visionModelUsed: visionModelUsed || undefined,
    candidates: sortedCandidates,
  };
}
