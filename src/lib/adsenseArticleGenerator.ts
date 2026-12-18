import { getCloudflareEnv } from '@/lib/cfEnv';
import {
  buildDynamicSeoArticle,
  computeEditorialScores,
  formatReadableDuration,
  parseDurationToSeconds,
} from '@/lib/editorialArticleBuilder';
import { extractPartInfo, formatCleanHeadline } from '@/lib/titleFormatter';
import { Episode, SeoArticle, Series } from '@/types/video';

export interface AdSenseArticleInput {
  slug: string;
  title: string;
  rawDescription?: string;
  channelName?: string;
  categories?: string[];
  duration?: string;
  totalEpisodes?: number;
  latestEpisodeLabel?: string;
  preferFastModel?: boolean;
  strictAiOnly?: boolean;
}

const ADSENSE_BANNED_PHRASES_RE =
  /\b(phim\s*lậu|xem\s*chùa|web\s*lậu|tải\s*lậu|reup\s*lậu|crack|link\s*không\s*che|18\+|sex|khiêu\s*dâm|cờ\s*bạc|cá\s*cược|nhà\s*cái|tài\s*xỉu|nổ\s*hũ|88bet|kubet|hi88|jun88|new88|f8bet|789bet|shopee|lazada|tiktok\s*shop|chốt\s*đơn|mã\s*giảm\s*giá|freeship|nhận\s*hoa\s*hồng)\b/gi;

// Cắt bỏ phần tên sản phẩm thương mại (mỹ phẩm, gia dụng...) bị dính ở đầu caption Facebook trước nhãn Mùa/Phần/Tập (KHÔNG BAO GIỜ chạm vào slug/URL!)
const COMMERCIAL_PREFIX_BEFORE_MARKER_RE =
  /^[^:|]{6,95}?\b(?:\d+\s*(?:ml|g|kg|lít|viên|gói|hộp|chai|tuýp)|kèm\s*cọ|lâu\s*trôi|chống\s*nắng|dưỡng\s*ẩm|sữa\s*rửa\s*mặt|gel\s*kẻ|son\s*môi|nước\s*hoa|chính\s*hãng)\b[^:|]{0,40}?(?=\b(?:Mùa|Phần|Tập|Full|Trọn\s*Bộ)\b)/i;

const ADSENSE_SOFTEN_MAP: Array<[RegExp, string]> = [
  [/\bgiết\s*chóc\s*đẫm\s*máu\b/gi, 'xung đột sinh tử khốc liệt'],
  [/\bchém\s*giết\s*máu\s*me\b/gi, 'giao tranh kịch tính'],
  [/\bphanh\s*thây\b/gi, 'đánh bại hoàn toàn'],
  [/\btự\s*tử\b/gi, 'bi kịch tuyệt vọng'],
  [/\bhiếp\s*dâm\b/gi, 'hãm hại'],
];

export function cleanEditorialMovieTitle(rawTitle: string): string {
  const cleanedCommercial = String(rawTitle || '')
    .replace(COMMERCIAL_PREFIX_BEFORE_MARKER_RE, '')
    .trim();
  return formatCleanHeadline(cleanedCommercial || rawTitle || 'Tác Phẩm Mới');
}

export function sanitizeAdSenseText(input: string): string {
  if (!input) return '';
  let text = String(input)
    .normalize('NFKC')
    .replace(/```[a-z]*|```/gi, ' ')
    .replace(/\*\*|__/g, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/(?:^|\s)#[\p{L}\p{N}_]+/gu, ' ')
    .replace(ADSENSE_BANNED_PHRASES_RE, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '');

  for (const [pattern, replacement] of ADSENSE_SOFTEN_MAP) {
    text = text.replace(pattern, replacement);
  }

  return text.replace(/\s+/g, ' ').trim();
}

export function countSeoArticleWords(article?: SeoArticle | null): number {
  if (!article) return 0;
  const chunks: string[] = [
    article.headline || '',
    article.metaDescription || '',
    article.angleLabel || '',
  ];
  for (const b of article.blocks || []) {
    chunks.push(b.heading || '');
    for (const p of b.paragraphs || []) chunks.push(p);
    for (const bl of b.bullets || []) chunks.push(bl);
    for (const ni of b.numberedItems || []) chunks.push(ni);
    for (const row of b.infoTable || []) chunks.push(`${row.label} ${row.value}`);
  }
  for (const f of article.faqs || []) {
    chunks.push(f.question || '', f.answer || '');
  }
  return chunks
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function parseTaggedSections(rawOutput: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!rawOutput) return map;

  // Chuẩn hóa trường hợp LLM bọc **[TAG]**: hoặc ### [TAG]
  const normalized = rawOutput
    .replace(/^[#*\-\s]*\[([A-Z0-9_]+)\][*:\s]*/gm, '[$1] ')
    .replace(/\*+\[([A-Z0-9_]+)\]\*+:?/g, '\n[$1] ');

  const tagRegex = /\[([A-Z0-9_]+)\]\s*([\s\S]*?)(?=\n\s*\[[A-Z0-9_]+\]|$)/g;
  let m: RegExpExecArray | null;
  while ((m = tagRegex.exec(normalized)) !== null) {
    const key = m[1].trim().toUpperCase();
    const val = sanitizeAdSenseText(m[2]);
    if (val) {
      map[key] = val;
    }
  }
  return map;
}

interface EditorialArchetype {
  id: string;
  criticPersona: string;
  focusDirective: string;
  h1Instruction: string;
  h2Instruction: string;
  h3Instruction: string;
}

const EDITORIAL_ARCHETYPES: EditorialArchetype[] = [
  {
    id: 'tu-tien-canh-gioi',
    criticPersona: 'Nhà phê bình chuyên sâu dòng Hoạt Hình 3D Tu Tiên & Huyền Huyễn phương Đông',
    focusDirective:
      'Đi sâu phân tích hệ thống cảnh giới tu luyện, triết lý nhân quả - đạo tâm của nhân vật chính, sự khốc liệt khi tranh đoạt cơ duyên bí cảnh và kỹ thuật dựng pháp trận 3D.',
    h1Instruction: 'Tiêu đề mục 1: Khởi nguồn nghịch cảnh & quy luật sinh tồn nơi tu chân giới',
    h2Instruction: 'Tiêu đề mục 2: Chiến thuật đột phá cảnh giới, đấu trí tông môn & chiều sâu nhân vật',
    h3Instruction: 'Tiêu đề mục 3: Đánh giá đồ họa 3D, hiệu ứng chiến đấu & bản thuyết minh tiếng Việt',
  },
  {
    id: 'trong-sinh-phan-kich',
    criticPersona: 'Biên tập viên phân tích kịch bản dòng Trọng Sinh, Báo Thù & Lật Cờ Chiến Thuật',
    focusDirective:
      'Làm nổi bật nghệ thuật gieo bi kịch tiền kiếp để tạo động lực phản kích, cách nhân vật tận dụng lợi thế biết trước tương lai để bẻ gãy âm mưu đối thủ một cách logic, không khiên cưỡng.',
    h1Instruction: 'Tiêu đề mục 1: Biến cố tiền kiếp và bước ngoặt tái sinh xoay chuyển vận mệnh',
    h2Instruction: 'Tiêu đề mục 2: Nghệ thuật dàn dựng thế trận phản kích & nhịp giải tỏa cảm xúc',
    h3Instruction: 'Tiêu đề mục 3: Nhịp dựng kịch tính, chất giọng thuyết minh & giá trị giải trí trọn bộ',
  },
  {
    id: 'do-thi-tam-ly',
    criticPersona: 'Cây bút bình luận điện ảnh chuyên mảng Tâm Lý Đô Thị, Ngôn Tình & Xung Đột Gia Tộc',
    focusDirective:
      'Phân tích chiều sâu tâm lý, định kiến địa vị xã hội, những hiểu lầm - giằng xé nội tâm và quá trình trưởng thành cảm xúc chân thực giữa các nhân vật.',
    h1Instruction: 'Tiêu đề mục 1: Bức tranh xung đột cảm xúc và rào cản thân phận nơi đô thị',
    h2Instruction: 'Tiêu đề mục 2: Chiều sâu đối thoại, chuyển biến nội tâm & sức hút từ dàn diễn viên/nhân vật',
    h3Instruction: 'Tiêu đề mục 3: Bố cục khung hình, nhạc nền cảm xúc & trải nghiệm xem bản Việt ngữ',
  },
  {
    id: 'xuyen-khong-the-gioi',
    criticPersona: 'Chuyên gia phân tích cấu trúc Thế Giới Quan (World-Building), Xuyên Không & Hệ Thống',
    focusDirective:
      'Giải mã sự sáng tạo trong thiết lập quy tắc thế giới mới, sự va chạm thú vị giữa tư duy hiện đại và bối cảnh dị giới/cổ đại, cùng cách vận hành cơ chế bàn tay vàng hợp lý.',
    h1Instruction: 'Tiêu đề mục 1: Thiết lập không gian xuyên không độc đáo & bài toán thích nghi đầu phim',
    h2Instruction: 'Tiêu đề mục 2: Tư duy thực chiến hiện đại phá vỡ lối mòn & chuỗi tình tiết sáng tạo',
    h3Instruction: 'Tiêu đề mục 3: Thẩm định mỹ thuật bối cảnh, nhịp kể chuyện & chất lượng biên tập âm thanh',
  },
  {
    id: 'mat-the-sinh-ton',
    criticPersona: 'Nhà phê bình phim Khoa Huyễn, Mạt Thế Sinh Tồn & Dị Năng Giả Tưởng',
    focusDirective:
      'Phân tích bầu không khí căng thẳng của kỷ nguyên sinh tồn, bài toán tích trữ - quản trị tài nguyên, xây dựng căn cứ an toàn và phép thử bản chất con người trước thảm họa.',
    h1Instruction: 'Tiêu đề mục 1: Bối cảnh hậu tận thế khốc liệt & bài toán sinh tồn ngay từ giờ đầu',
    h2Instruction: 'Tiêu đề mục 2: Chiến lược quản trị nguồn lực, thức tỉnh dị năng & phép thử nhân tính',
    h3Instruction: 'Tiêu đề mục 3: Thiết kế không gian sinh tồn, tiết tấu gay cấn & bản lồng tiếng thuyết minh',
  },
  {
    id: 'co-trang-quyen-muu',
    criticPersona: 'Nhà nghiên cứu & phê bình phim Cổ Trang, Võ Hiệp Giang Hồ & Quyền Mưu Triều Đường',
    focusDirective:
      'Khắc họa bàn cờ mưu lược nhiều tầng giữa các phe phái, khí phách trọng nghĩa khinh tài nơi giang hồ và sự tinh tế trong phục trang, lễ nghi cổ phong.',
    h1Instruction: 'Tiêu đề mục 1: Thế cuộc giang hồ - triều đường dậy sóng và thân thế nhân vật trung tâm',
    h2Instruction: 'Tiêu đề mục 2: Những nước cờ đấu trí cân não & hệ thống nhân vật đối trọng sắc nét',
    h3Instruction: 'Tiêu đề mục 3: Mỹ thuật cổ phong, chỉ đạo hành động & giọng đọc thuyết minh truyền cảm',
  },
  {
    id: 'hai-huoc-sang-van',
    criticPersona: 'Cây bút review phim Giải Trí, Hài Tình Huống & Phản Sáo Lộ Hiện Đại',
    focusDirective:
      'Đánh giá duyên hài tình huống tự nhiên, những pha bẻ lái ngược mọi dự đoán thông thường giúp giải tỏa căng thẳng mà vẫn giữ được cốt lõi câu chuyện ấm áp, nhân văn.',
    h1Instruction: 'Tiêu đề mục 1: Tiền đề kịch bản độc lạ phá vỡ các mô-típ quen thuộc',
    h2Instruction: 'Tiêu đề mục 2: Duyên hài tình huống duyên dáng đan xen những khoảng lặng ý nghĩa',
    h3Instruction: 'Tiêu đề mục 3: Tiết tấu sảng khoái, lối thuyết minh bắt nhịp & gợi ý đối tượng thưởng thức',
  },
  {
    id: 'marathon-bien-nien-su',
    criticPersona: 'Biên tập viên chuyên mục Tuyển Tập Phim Trường Thiên & Biên Niên Sử Trọn Bộ',
    focusDirective:
      'Phân tích cấu trúc trường thiên nhiều hồi (multi-arc) trong bản gộp thời lượng lớn, làm rõ hành trình lột xác qua từng giai đoạn của nhân vật và lợi thế khi thưởng thức liền mạch một mạch truyện hoàn chỉnh.',
    h1Instruction: 'Tiêu đề mục 1: Toàn cảnh biên niên sử cốt truyện và trục xung đột xuyên suốt các phần',
    h2Instruction: 'Tiêu đề mục 2: Sự tiến hóa thực lực nhân vật qua từng chặng cao trào lớn',
    h3Instruction: 'Tiêu đề mục 3: Trải nghiệm cày trọn bộ liền mạch, chất lượng hình tiếng & tổng kết chuyên môn',
  },
];

function hashSlugSeed(slug: string): number {
  let h = 2166136261;
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function selectEditorialArchetype(input: {
  slug: string;
  title: string;
  categories?: string[];
  duration?: string;
}): EditorialArchetype {
  const combined = `${input.title} ${(input.categories || []).join(' ')}`.toLowerCase();
  const durSec = parseDurationToSeconds(input.duration);
  const seed = hashSlugSeed(input.slug || input.title);

  if (/mạt\s*thế|zombie|tang\s*thi|sinh\s*tồn|băng\s*hà|khoa\s*huyễn|tận\s*thế/i.test(combined)) {
    return EDITORIAL_ARCHETYPES[4];
  }
  if (/hài|cười|vô\s*sỉ|lầy\s*lội|tấu\s*hài/i.test(combined)) {
    return EDITORIAL_ARCHETYPES[6];
  }
  if (/trọng\s*sinh|trùng\s*sinh|báo\s*thù|tái\s*sinh|kiếp\s*trước/i.test(combined)) {
    return seed % 4 === 0 ? EDITORIAL_ARCHETYPES[7] : EDITORIAL_ARCHETYPES[1];
  }
  if (/xuyên\s*không|hệ\s*thống|giao\s*thương|cửa\s*hàng|siêu\s*thị|livestream/i.test(combined)) {
    return EDITORIAL_ARCHETYPES[3];
  }
  if (/tổng\s*tài|ngôn\s*tình|hào\s*môn|ly\s*hôn|kết\s*hôn|đô\s*thị|phu\s*nhân|chồng|vợ/i.test(combined)) {
    return EDITORIAL_ARCHETYPES[2];
  }
  if (/cung\s*đấu|hoàng\s*hậu|vương\s*gia|tướng\s*quân|triều\s*đình|quyền\s*mưu|cổ\s*trang|võ\s*hiệp/i.test(combined)) {
    return EDITORIAL_ARCHETYPES[5];
  }
  if (durSec >= 10800 && seed % 3 === 0) {
    return EDITORIAL_ARCHETYPES[7];
  }
  if (/tu\s*tiên|tiên\s*hiệp|huyền\s*huyễn|linh\s*căn|đại\s*đế|thần\s*vương|tông\s*môn|3d/i.test(combined)) {
    return seed % 5 === 0 && durSec >= 9000 ? EDITORIAL_ARCHETYPES[7] : EDITORIAL_ARCHETYPES[0];
  }

  return EDITORIAL_ARCHETYPES[seed % EDITORIAL_ARCHETYPES.length];
}

function buildFallbackSeriesStub(input: AdSenseArticleInput): { series: Series; episode: Episode } {
  const today = new Date().toISOString().slice(0, 10);
  const ep: Episode = {
    id: `ep-${input.slug}`,
    seriesId: `series-${input.slug}`,
    partNumber: input.totalEpisodes || 1,
    title: input.title,
    originalUrl: '',
    embedUrl: '',
    platform: 'facebook',
    aspectRatio: '16:9',
    duration: input.duration || '45:00',
    publishedAt: today,
  };
  const series: Series = {
    id: `series-${input.slug}`,
    slug: input.slug,
    title: input.title,
    description: input.rawDescription || '',
    thumbnail: '/avatar.jpg',
    channelName: input.channelName || 'Đao Đao Review',
    categories:
      input.categories && input.categories.length > 0 ? input.categories : ['Hoạt Hình 3D', 'Tu Tiên'],
    totalEpisodes: input.totalEpisodes || 1,
    updatedAt: today,
    episodes: [ep],
  };
  return { series, episode: ep };
}

type WorkersAiBinding = ReturnType<typeof getCloudflareEnv>['AI'];

export async function generateAdSenseEditorialArticleAsync(
  ai: WorkersAiBinding,
  input: AdSenseArticleInput
): Promise<{
  article: SeoArticle | null;
  source: 'workers-ai' | 'editorial-engine' | 'ai-quota-paused';
  wordCount: number;
  archetypeId: string;
  modelUsed?: string;
}> {
  const cleanTitle = cleanEditorialMovieTitle(input.title || 'Tác Phẩm Mới');
  const partInfo = extractPartInfo(cleanTitle);
  const partBadge = input.latestEpisodeLabel || partInfo.badge || null;
  const cleanChannel = sanitizeAdSenseText(input.channelName || 'Đao Đao Review') || 'Đao Đao Review';
  const readableDur = formatReadableDuration(input.duration);
  const categories =
    input.categories && input.categories.length > 0
      ? input.categories.filter(Boolean)
      : ['Hoạt Hình 3D', 'Review Tóm Tắt'];
  const cleanPremise = sanitizeAdSenseText(input.rawDescription || '');
  const today = new Date().toISOString().slice(0, 10);
  const scores = computeEditorialScores(input.slug, input.totalEpisodes || 1, input.duration);
  const archetype = selectEditorialArchetype({
    slug: input.slug,
    title: cleanTitle,
    categories,
    duration: input.duration,
  });

  const { series: stubSeries, episode: stubEp } = buildFallbackSeriesStub({
    ...input,
    title: cleanTitle,
    rawDescription: cleanPremise,
    channelName: cleanChannel,
    categories,
  });
  const baseFallback = buildDynamicSeoArticle(stubSeries, stubEp, null);

  if (!ai) {
    if (input.strictAiOnly) {
      return { article: null, source: 'ai-quota-paused', wordCount: 0, archetypeId: archetype.id };
    }
    return {
      article: baseFallback,
      source: 'editorial-engine',
      wordCount: countSeoArticleWords(baseFallback),
      archetypeId: archetype.id,
    };
  }

  const systemPrompt = [
    `Bạn là ${archetype.criticPersona} của chuyên trang điện ảnh Đao Đao Review.`,
    'Nhiệm vụ: Viết bài REVIEW, PHÂN TÍCH CỐT TRUYỆN & ĐÁNH GIÁ NGHỆ THUẬT chuyên sâu đạt tổng độ dài 560 - 740 từ tiếng Việt chuẩn mực, 100% độc bản theo tiêu chuẩn Google AdSense Publisher Policies & Helpful Content.',
    `TRỌNG TÂM PHÊ BÌNH RIÊNG CHO TÁC PHẨM NÀY: ${archetype.focusDirective}`,
    'QUY TẮC BẮT BUỘC:',
    '1. Mở đầu mỗi đoạn bằng góc nhìn phân tích trực diện vào cốt truyện và nhân vật của phim này; TUYỆT ĐỐI KHÔNG dùng các câu sáo rỗng lặp lại như "Trong thế giới phim ảnh ngày nay" hay nhắc đến sản phẩm quảng cáo ngoại luồng.',
    '2. Tuyệt đối KHÔNG dùng ngôn từ bạo lực máu me, cờ bạc, 18+, từ khóa vi phạm bản quyền (phim lậu, xem chùa, reup), Shopee, hashtag hay emoji.',
    '3. Trả lời ĐÚNG theo các thẻ [TAG] dưới đây (mỗi thẻ 1 dòng, không dùng dấu ** quanh thẻ):',
    '[HEADLINE] Tiêu đề bài phân tích sắc sảo, giàu tính báo chí điện ảnh (12-20 từ)',
    '[META] Tóm tắt chuẩn SEO Google (135-155 ký tự)',
    '[GENRE_LABEL] Nhãn chuyên mục phê bình (5-9 từ)',
    '[ANGLE_LABEL] Góc nhìn biên tập riêng cho bộ phim (15-24 từ)',
    `[H1] ${archetype.h1Instruction}`,
    '[P1A] Đoạn phân tích bối cảnh mở màn và biến cố khởi phát của phim (90-120 từ)',
    '[P1B] Đoạn phân tích xung đột trung tâm, động cơ và cá tính nhân vật chính (90-120 từ)',
    `[H2] ${archetype.h2Instruction}`,
    '[P2A] Đoạn đánh giá cấu trúc kịch bản, bước ngoặt cao trào và sự phát triển tuyến nhân vật (85-115 từ)',
    '[P2B] Đoạn phân tích chiều sâu thông điệp hoặc sự đối lập giữa các phe phái trong phim (70-95 từ)',
    '[B1] Điểm sáng nghệ thuật / kịch bản số 1 (32-48 từ)',
    '[B2] Điểm sáng nghệ thuật / nhân vật số 2 (32-48 từ)',
    '[B3] Điểm sáng biên tập / trải nghiệm số 3 (32-48 từ)',
    `[H3] ${archetype.h3Instruction}`,
    '[P3A] Đoạn nhận định kỹ thuật hình ảnh, nhịp dựng và chất lượng giọng đọc thuyết minh tiếng Việt (90-120 từ)',
    '[FAQ1_Q] Câu hỏi cụ thể số 1 về cốt truyện / điểm hấp dẫn riêng của phim',
    '[FAQ1_A] Câu trả lời phân tích hữu ích, rõ ý (45-65 từ)',
    '[FAQ2_Q] Câu hỏi cụ thể số 2 về cấu trúc thời lượng / cách theo dõi trọn bộ',
    '[FAQ2_A] Câu trả lời chi tiết, thực tế (40-60 từ)',
    '[FAQ3_Q] Câu hỏi cụ thể số 3 về gu khán giả phù hợp nhất với tác phẩm này',
    '[FAQ3_A] Câu trả lời gợi ý rõ ràng (40-60 từ)',
  ].join('\n');

  const userPrompt = [
    'Thông tin tác phẩm cần viết bài phê bình chuyên sâu (560 - 740 từ):',
    `- Tên tác phẩm: ${cleanTitle}${partBadge ? ` (${partBadge})` : ''}`,
    `- Tóm tắt tình tiết / dữ liệu gốc: ${
      cleanPremise ||
      'Tác phẩm xoay quanh hành trình vượt qua nghịch cảnh, vận dụng bản lĩnh chiến thuật và ý chí tự cường của nhân vật trung tâm giữa vòng xoáy xung đột nhiều tầng.'
    }`,
    `- Nhóm thể loại: ${categories.join(', ')}`,
    `- Nguồn biên tập thuyết minh: ${cleanChannel}`,
    `- Thời lượng bản phát: ${readableDur} (${input.totalEpisodes || 1} phần / server phát)`,
  ].join('\n');

  // Chế độ nâng cấp hàng loạt ưu tiên Llama 3.1 8B Fast trước (tiết kiệm 10x Neurons -> viết miễn phí 250-380 bài độc bản/ngày!)
  const candidateModels = input.preferFastModel
    ? [
        '@cf/meta/llama-3.1-8b-instruct-fast',
        '@cf/qwen/qwen2.5-7b-instruct',
        '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      ]
    : [
        '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
        '@cf/meta/llama-3.1-8b-instruct-fast',
        '@cf/qwen/qwen2.5-7b-instruct',
      ];

  for (const modelName of candidateModels) {
    try {
      const aiRes = await ai.run(modelName, {
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        max_tokens: 1850,
        temperature: 0.54,
      });

      const rawText = String(
        (aiRes as any)?.response || (aiRes as any)?.choices?.[0]?.message?.content || ''
      ).trim();
      if (!rawText || rawText.length < 450) continue;

      const tags = parseTaggedSections(rawText);
      if (!tags.P1A || !tags.P2A || !tags.P3A) continue;
      if (tags.P1A.length + tags.P2A.length + tags.P3A.length < 360) continue;

      const p1List = [tags.P1A, tags.P1B].filter((p): p is string => Boolean(p && p.length >= 35));
      const p2List = [tags.P2A, tags.P2B].filter((p): p is string => Boolean(p && p.length >= 35));
      const p3List = [tags.P3A].filter((p): p is string => Boolean(p && p.length >= 35));

      const bullets = [tags.B1, tags.B2, tags.B3].filter((b): b is string =>
        Boolean(b && b.length >= 25)
      );

      const faqs = [
        tags.FAQ1_Q && tags.FAQ1_A ? { question: tags.FAQ1_Q, answer: tags.FAQ1_A } : null,
        tags.FAQ2_Q && tags.FAQ2_A ? { question: tags.FAQ2_Q, answer: tags.FAQ2_A } : null,
        tags.FAQ3_Q && tags.FAQ3_A ? { question: tags.FAQ3_Q, answer: tags.FAQ3_A } : null,
      ].filter((f): f is { question: string; answer: string } => Boolean(f));

      if (bullets.length < 2 || faqs.length < 2) continue;

      const metaRaw =
        tags.META ||
        `${cleanTitle} — Bài review, phân tích cốt truyện và đánh giá chuyên sâu (${readableDur}) tại Đao Đao Review.`;
      const metaDescription =
        metaRaw.length > 158 ? `${metaRaw.slice(0, 155).trim()}...` : metaRaw;

      const article: SeoArticle = {
        slug: input.slug,
        headline: tags.HEADLINE || baseFallback.headline,
        metaDescription,
        genreLabel: tags.GENRE_LABEL || baseFallback.genreLabel,
        angleLabel: tags.ANGLE_LABEL || baseFallback.angleLabel,
        updatedAt: today,
        blocks: [
          {
            heading:
              tags.H1 ||
              `Bối cảnh cốt truyện và xung đột mở màn trong ${cleanTitle}`,
            paragraphs: p1List,
          },
          {
            heading:
              tags.H2 ||
              `Phân tích chiều sâu kịch bản & hành trình nhân vật`,
            paragraphs: p2List,
            bullets,
          },
          {
            heading:
              tags.H3 ||
              `Đánh giá hình ảnh, thuyết minh & hồ sơ tác phẩm`,
            paragraphs: p3List,
            infoTable: [
              {
                label: 'Tên tác phẩm',
                value: `${cleanTitle}${partBadge ? ` (${partBadge})` : ''}`,
              },
              { label: 'Chuyên mục / Thể loại', value: categories.slice(0, 3).join(' • ') },
              { label: 'Nguồn thuyết minh', value: cleanChannel },
              {
                label: 'Thời lượng & Quy mô',
                value: `${readableDur} • ${input.totalEpisodes || 1} phần / server phát`,
              },
              {
                label: 'Chấm điểm biên tập',
                value: `${scores.overall}/10 (Kịch bản ${scores.plot} • Hình ảnh ${scores.visuals} • Nhịp phim ${scores.pacing})`,
              },
            ],
          },
        ],
        faqs,
      };

      const wc = countSeoArticleWords(article);
      if (wc >= 480) {
        return {
          article,
          source: 'workers-ai',
          wordCount: wc,
          archetypeId: archetype.id,
          modelUsed: modelName,
        };
      }
    } catch {
      // Thử model kế tiếp
    }
  }

  if (input.strictAiOnly) {
    return {
      article: null,
      source: 'ai-quota-paused',
      wordCount: 0,
      archetypeId: archetype.id,
    };
  }

  return {
    article: baseFallback,
    source: 'editorial-engine',
    wordCount: countSeoArticleWords(baseFallback),
    archetypeId: archetype.id,
  };
}
