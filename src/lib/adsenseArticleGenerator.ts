import { getCloudflareEnv } from '@/lib/cfEnv';
import { buildDynamicSeoArticle, computeEditorialScores, formatReadableDuration } from '@/lib/editorialArticleBuilder';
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
}

const ADSENSE_BANNED_PHRASES_RE =
  /\b(phim\s*lậu|xem\s*chùa|web\s*lậu|tải\s*lậu|reup\s*lậu|crack|link\s*không\s*che|18\+|sex|khiêu\s*dâm|cờ\s*bạc|cá\s*cược|nhà\s*cái|tài\s*xỉu|nổ\s*hũ|88bet|kubet|hi88|jun88|new88|f8bet|789bet|shopee|lazada|tiktok\s*shop|chốt\s*đơn|mã\s*giảm\s*giá)\b/gi;

const ADSENSE_SOFTEN_MAP: Array<[RegExp, string]> = [
  [/\bgiết\s*chóc\s*đẫm\s*máu\b/gi, 'xung đột sinh tử khốc liệt'],
  [/\bchém\s*giết\s*máu\s*me\b/gi, 'giao tranh kịch tính'],
  [/\bphanh\s*thây\b/gi, 'đánh bại hoàn toàn'],
  [/\btự\s*tử\b/gi, 'bi kịch tuyệt vọng'],
  [/\bhiếp\s*dâm\b/gi, 'hãm hại'],
];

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

  const tagRegex = /\[([A-Z0-9_]+)\]\s*([\s\S]*?)(?=\n\s*\[[A-Z0-9_]+\]|$)/g;
  let m: RegExpExecArray | null;
  while ((m = tagRegex.exec(rawOutput)) !== null) {
    const key = m[1].trim().toUpperCase();
    const val = sanitizeAdSenseText(m[2]);
    if (val) {
      map[key] = val;
    }
  }
  return map;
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
    categories: input.categories && input.categories.length > 0 ? input.categories : ['Hoạt Hình 3D', 'Tu Tiên'],
    totalEpisodes: input.totalEpisodes || 1,
    updatedAt: today,
    episodes: [ep],
  };
  return { series, episode: ep };
}

/**
 * Sinh bài review & phân tích chuyên sâu 500–750 từ chuẩn chính sách Google AdSense (Original Editorial Value).
 * Dùng giao thức thẻ [TAG] thay cho JSON thô để không bao giờ vỡ cú pháp dấu ngoặc kép tiếng Việt.
 */
type WorkersAiBinding = ReturnType<typeof getCloudflareEnv>['AI'];

export async function generateAdSenseEditorialArticleAsync(
  ai: WorkersAiBinding,
  input: AdSenseArticleInput
): Promise<{ article: SeoArticle; source: 'workers-ai' | 'editorial-engine'; wordCount: number }> {
  const cleanTitle = formatCleanHeadline(input.title || 'Tác Phẩm Mới');
  const partInfo = extractPartInfo(input.title || '');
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

  const { series: stubSeries, episode: stubEp } = buildFallbackSeriesStub({
    ...input,
    title: cleanTitle,
    rawDescription: cleanPremise,
    channelName: cleanChannel,
    categories,
  });
  const baseFallback = buildDynamicSeoArticle(stubSeries, stubEp, null);

  if (!ai) {
    return {
      article: baseFallback,
      source: 'editorial-engine',
      wordCount: countSeoArticleWords(baseFallback),
    };
  }

  const systemPrompt = [
    'Bạn là Biên tập viên & Nhà phê bình phim chuyên nghiệp của chuyên trang Đao Đao Review.',
    'Nhiệm vụ: Viết bài REVIEW, PHÂN TÍCH CỐT TRUYỆN & ĐÁNH GIÁ NGHỆ THUẬT chuyên sâu (tổng độ dài 500 - 700 từ tiếng Việt chuẩn mực, giàu giá trị biên tập độc bản theo tiêu chuẩn Google AdSense Publisher Policies).',
    'QUY TẮC BẮT BUỘC:',
    '1. Văn phong báo chí điện ảnh khách quan, sắc sảo, mạch lạc; phân tích rõ bối cảnh, động cơ nhân vật, xung đột kịch bản, nhịp dựng và chất lượng thuyết minh.',
    '2. Tuyệt đối KHÔNG dùng ngôn từ bạo lực máu me, cờ bạc, 18+, từ khóa vi phạm bản quyền (phim lậu, xem chùa, reup), hashtag hay emoji.',
    '3. Bám sát tên tác phẩm, tên nhân vật và tình tiết riêng của bộ phim được cung cấp; không bịa đặt thông tin sai lệch.',
    '4. Trả lời ĐÚNG theo định dạng thẻ [TAG] dưới đây (mỗi thẻ nằm trên dòng riêng, không bọc markdown):',
    '[HEADLINE] Tiêu đề bài phân tích sắc sảo (12-20 từ)',
    '[META] Tóm tắt chuẩn SEO Google (135-155 ký tự)',
    '[GENRE_LABEL] Nhãn chuyên mục (ví dụ: Hoạt Hình 3D Tu Tiên • Phân Tích Chuyên Sâu)',
    '[ANGLE_LABEL] Góc nhìn biên tập (15-25 từ)',
    '[H1] Tiêu đề mục 1: Bối cảnh & nút thắt cốt truyện',
    '[P1A] Đoạn văn phân tích mở đầu (85-115 từ)',
    '[P1B] Đoạn văn phân tích xung đột trung tâm & động lực nhân vật (85-115 từ)',
    '[H2] Tiêu đề mục 2: Diễn biến tâm lý, nhịp điệu kịch bản & điểm nhấn đáng xem',
    '[P2A] Đoạn văn đánh giá chiều sâu kịch bản và diễn biến (80-110 từ)',
    '[B1] Điểm nhấn phân tích số 1 (30-45 từ)',
    '[B2] Điểm nhấn phân tích số 2 (30-45 từ)',
    '[B3] Điểm nhấn phân tích số 3 (30-45 từ)',
    '[H3] Tiêu đề mục 3: Đánh giá mỹ thuật hình ảnh, giọng đọc thuyết minh & trải nghiệm khán giả',
    '[P3A] Đoạn văn nhận định kỹ thuật dựng hình, âm thanh thuyết minh và giá trị thưởng thức (85-115 từ)',
    '[FAQ1_Q] Câu hỏi thường gặp số 1 về nội dung phim',
    '[FAQ1_A] Câu trả lời chi tiết, hữu ích (40-60 từ)',
    '[FAQ2_Q] Câu hỏi thường gặp số 2 về điểm nhấn / thứ tự theo dõi',
    '[FAQ2_A] Câu trả lời chi tiết, hữu ích (40-60 từ)',
    '[FAQ3_Q] Câu hỏi thường gặp số 3 về đối tượng khán giả phù hợp',
    '[FAQ3_A] Câu trả lời chi tiết, hữu ích (35-55 từ)',
  ].join('\n');

  const userPrompt = [
    `Hãy viết bài phân tích chuyên sâu chuẩn AdSense cho tác phẩm sau:`,
    `- Tên phim / tập: ${cleanTitle}${partBadge ? ` (${partBadge})` : ''}`,
    `- Dữ liệu cốt truyện / mô tả gốc: ${cleanPremise || 'Tác phẩm khai thác hành trình vượt nghịch cảnh, đấu trí và trưởng thành của nhân vật trung tâm giữa vòng xoáy xung đột kịch tính.'}`,
    `- Thể loại: ${categories.join(', ')}`,
    `- Kênh thuyết minh / biên tập: ${cleanChannel}`,
    `- Thời lượng bản phát: ${readableDur} (${input.totalEpisodes || 1} phần/nguồn phát)`,
  ].join('\n');

  const candidateModels = [
    '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
    '@cf/meta/llama-3.1-8b-instruct-fast',
  ];

  for (const modelName of candidateModels) {
    try {
      const aiRes = await ai.run(modelName, {
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        max_tokens: 1700,
        temperature: 0.48,
      });

      const rawText = String(
        (aiRes as any)?.response ||
          (aiRes as any)?.choices?.[0]?.message?.content ||
          ''
      ).trim();
      if (!rawText || rawText.length < 400) continue;

      const tags = parseTaggedSections(rawText);
      const p1a = tags.P1A || baseFallback.blocks[0]?.paragraphs[0] || '';
      const p1b = tags.P1B || baseFallback.blocks[0]?.paragraphs[1] || '';
      const p2a = tags.P2A || baseFallback.blocks[1]?.paragraphs[0] || '';
      const p3a = tags.P3A || baseFallback.blocks[2]?.paragraphs[0] || '';

      // Đảm bảo AI thực sự sinh ra ít nhất 3 đoạn phân tích chất lượng
      if (!tags.P1A || !tags.P2A || (p1a.length + p2a.length < 240)) {
        continue;
      }

      const bullets = [tags.B1, tags.B2, tags.B3].filter((b): b is string => Boolean(b && b.length >= 25));
      const finalBullets =
        bullets.length >= 2 ? bullets : baseFallback.blocks[1]?.bullets || [];

      const faqs = [
        tags.FAQ1_Q && tags.FAQ1_A ? { question: tags.FAQ1_Q, answer: tags.FAQ1_A } : null,
        tags.FAQ2_Q && tags.FAQ2_A ? { question: tags.FAQ2_Q, answer: tags.FAQ2_A } : null,
        tags.FAQ3_Q && tags.FAQ3_A ? { question: tags.FAQ3_Q, answer: tags.FAQ3_A } : null,
      ].filter((f): f is { question: string; answer: string } => Boolean(f));

      const metaRaw = tags.META || `${cleanTitle} — Bài review, tóm tắt cốt truyện và đánh giá chuyên sâu (${readableDur}) tại Đao Đao Review.`;
      const metaDescription = metaRaw.length > 158 ? `${metaRaw.slice(0, 155).trim()}...` : metaRaw;

      const article: SeoArticle = {
        slug: input.slug,
        headline: tags.HEADLINE || baseFallback.headline,
        metaDescription,
        genreLabel: tags.GENRE_LABEL || baseFallback.genreLabel,
        angleLabel: tags.ANGLE_LABEL || baseFallback.angleLabel,
        updatedAt: today,
        blocks: [
          {
            heading: tags.H1 || baseFallback.blocks[0]?.heading || `Bối cảnh cốt truyện và xung đột mở màn trong ${cleanTitle}`,
            paragraphs: [p1a, p1b].filter((p) => p && p.length >= 30),
          },
          {
            heading: tags.H2 || baseFallback.blocks[1]?.heading || `Phân tích nhịp điệu kịch bản & điểm nhấn nhân vật`,
            paragraphs: [p2a].filter((p) => p && p.length >= 30),
            bullets: finalBullets,
          },
          {
            heading: tags.H3 || baseFallback.blocks[2]?.heading || `Đánh giá hình ảnh, thuyết minh & thông tin tổng hợp`,
            paragraphs: [p3a, ...(baseFallback.blocks[2]?.paragraphs?.slice(1, 2) || [])].filter(
              (p) => p && p.length >= 30
            ),
            infoTable: [
              { label: 'Tên tác phẩm', value: `${cleanTitle}${partBadge ? ` (${partBadge})` : ''}` },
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
        faqs: faqs.length >= 2 ? faqs : baseFallback.faqs,
      };

      const wc = countSeoArticleWords(article);
      if (wc >= 320) {
        return { article, source: 'workers-ai', wordCount: wc };
      }
    } catch {
      // Chuyển sang model tiếp theo hoặc bộ dựng biên tập chuẩn
    }
  }

  return {
    article: baseFallback,
    source: 'editorial-engine',
    wordCount: countSeoArticleWords(baseFallback),
  };
}
