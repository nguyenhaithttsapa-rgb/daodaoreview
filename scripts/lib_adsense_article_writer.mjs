import fs from 'fs';
import path from 'path';

const SEO_ARTICLES_PATH = path.resolve('src/data/seo_articles.json');
const CF_ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || '48777b1a8744f7681cd7e137985d181e';
const WORKER_ARTICLE_ENDPOINT =
  process.env.WORKER_ARTICLE_ENDPOINT || 'https://daodaoreview.com/api/generate-seo-article';

const ADSENSE_BANNED_RE =
  /\b(phim\s*lậu|xem\s*chùa|web\s*lậu|tải\s*lậu|reup\s*lậu|crack|link\s*không\s*che|18\+|sex|khiêu\s*dâm|cờ\s*bạc|cá\s*cược|nhà\s*cái|tài\s*xỉu|nổ\s*hũ|88bet|kubet|hi88|jun88|new88|f8bet|789bet|shopee|lazada|tiktok\s*shop|chốt\s*đơn|mã\s*giảm\s*giá)\b/gi;

export function sanitizeAdSenseText(input = '') {
  if (!input) return '';
  return String(input)
    .normalize('NFKC')
    .replace(/```[a-z]*|```/gi, ' ')
    .replace(/\*\*|__/g, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/(?:^|\s)#[\p{L}\p{N}_]+/gu, ' ')
    .replace(ADSENSE_BANNED_RE, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function countArticleWords(article) {
  if (!article) return 0;
  const parts = [article.headline || '', article.metaDescription || '', article.angleLabel || ''];
  for (const b of article.blocks || []) {
    parts.push(b.heading || '');
    for (const p of b.paragraphs || []) parts.push(p);
    for (const bl of b.bullets || []) parts.push(bl);
    for (const ni of b.numberedItems || []) parts.push(ni);
    for (const row of b.infoTable || []) parts.push(`${row.label} ${row.value}`);
  }
  for (const f of article.faqs || []) {
    parts.push(f.question || '', f.answer || '');
  }
  return parts.join(' ').trim().split(/\s+/).filter(Boolean).length;
}

function formatReadableDuration(durStr = '') {
  const parts = String(durStr || '').trim().split(':').map(Number);
  let sec = 2700;
  if (!parts.some(Number.isNaN)) {
    if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
    else if (parts.length === 2) sec = parts[0] * 60 + parts[1];
  }
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0 && m > 0) return `${h} giờ ${m} phút`;
  if (h > 0) return `${h} giờ chẵn`;
  return `${Math.max(30, m)} phút`;
}

function parseTaggedOutput(rawOutput = '') {
  const map = {};
  const tagRegex = /\[([A-Z0-9_]+)\]\s*([\s\S]*?)(?=\n\s*\[[A-Z0-9_]+\]|$)/g;
  let m;
  while ((m = tagRegex.exec(rawOutput)) !== null) {
    const key = m[1].trim().toUpperCase();
    const val = sanitizeAdSenseText(m[2]);
    if (val) map[key] = val;
  }
  return map;
}

function buildLocalAdSenseFallbackArticle({
  slug,
  title,
  rawDescription = '',
  channelName = 'Đao Đao Review',
  categories = ['Hoạt Hình 3D', 'Review Tóm Tắt'],
  duration = '45:00',
  totalEpisodes = 1,
}) {
  const cleanTitle = sanitizeAdSenseText(title).replace(/\(Full[^)]*\)/gi, '').trim() || 'Tác Phẩm Mới';
  const cleanChannel = sanitizeAdSenseText(channelName) || 'Đao Đao Review';
  const readableDur = formatReadableDuration(duration);
  const today = new Date().toISOString().slice(0, 10);
  const cleanDesc = sanitizeAdSenseText(rawDescription);
  const genreStr = (categories && categories.length ? categories : ['Hoạt Hình 3D']).slice(0, 3).join(' • ');

  const p1a =
    cleanDesc.length >= 90
      ? cleanDesc
      : `Tác phẩm ${cleanTitle} mở ra từ biến cố mang tính bước ngoặt, đặt nhân vật trung tâm vào cục diện thử thách khốc liệt về cả ý chí lẫn năng lực ứng biến. Ngay từ những phút mở màn của bản thuyết minh dài ${readableDur}, kịch bản đã xác lập rõ hệ thống mâu thuẫn cốt lõi, giúp khán giả nắm bắt trọn vẹn động cơ hành động và mục tiêu dài hạn của từng tuyến nhân vật.`;

  const p1b = `Điểm tạo nên sức hút bền vững của ${cleanTitle} nằm ở mạch nhân quả chặt chẽ: mỗi bước tiến hay mỗi cuộc đối đầu đều đòi hỏi sự tính toán chiến thuật tỉnh táo thay vì dựa vào yếu tố may mắn ngẫu nhiên. Cách dẫn dắt nhịp nhàng giữa các chặng tích lũy thực lực và những phân cảnh giải quyết nút thắt giữ cho câu chuyện luôn duy trì được độ căng cần thiết.`;

  const p2a = `Xét trên bình diện cấu trúc kịch bản qua ${totalEpisodes} phần phát sóng do kênh ${cleanChannel} biên tập, tác phẩm thể hiện sự cân bằng tốt giữa chiều sâu tâm lý nhân vật và nhịp độ giải trí. Dàn nhân vật phụ — từ đồng minh sát cánh cho tới các thế lực đối trọng — đều có lập trường, nguyên tắc và góc nhìn riêng, tạo nên bức tranh tương tác đa chiều thay vì mô-típ một chiều đơn giản.`;

  const p3a = `Về mặt trải nghiệm nghe nhìn, bản phát ${readableDur} ghi điểm nhờ bố cục khung hình sắc nét, chuyển cảnh mạch lạc cùng phần lồng tiếng — thuyết minh tiếng Việt rõ chữ, truyền tải đúng sắc thái cảm xúc ở các trường đoạn cao trào. Với nội dung hoàn chỉnh liền mạch trên Đao Đao Review, đây là lựa chọn rất đáng thưởng thức cho khán giả yêu thích dòng ${genreStr.toLowerCase()} có cốt truyện lớp lang.`;

  const metaRaw = `Review & phân tích chuyên sâu ${cleanTitle} (${readableDur}): tóm tắt cốt truyện, đánh giá nhân vật, nhịp phim và bản thuyết minh tiếng Việt tại Đao Đao Review.`;

  return {
    slug,
    headline: `Phân Tích & Đánh Giá ${cleanTitle}: Diễn Biến Cốt Truyện Và Điểm Nhấn Kịch Bản`,
    metaDescription: metaRaw.length > 158 ? `${metaRaw.slice(0, 155).trim()}...` : metaRaw,
    genreLabel: `${categories?.[0] || 'Hoạt Hình 3D'} • Phân Tích & Bình Luận Chuyên Sâu`,
    angleLabel: `Đánh giá cấu trúc kịch bản, chiều sâu nhân vật và chất lượng bản thuyết minh ${readableDur}`,
    updatedAt: today,
    blocks: [
      {
        heading: `Tổng quan bối cảnh và xung đột trung tâm trong ${cleanTitle}`,
        paragraphs: [p1a, p1b],
      },
      {
        heading: `Phân tích nhịp điệu kịch bản, phát triển nhân vật & điểm sáng đáng chú ý`,
        paragraphs: [p2a],
        bullets: [
          `Cấu trúc cao trào mạch lạc xuyên suốt ${readableDur}: Các tình tiết mở nút và tháo gỡ mâu thuẫn trong ${cleanTitle} được sắp đặt hợp lý, không kéo dài lê thê.`,
          `Khắc họa bản lĩnh nhân vật trung tâm thuyết phục: Sự trưởng thành về tư duy chiến thuật và bản lĩnh đối diện nghịch cảnh tạo được sự đồng cảm rõ nét.`,
          `Biên tập thuyết minh Việt ngữ chỉn chu từ ${cleanChannel}: Giọng đọc mạch lạc, giữ trọn nhịp cảm xúc và giúp người xem dễ nắm bắt hệ thống tình tiết dài.`,
        ],
      },
      {
        heading: `Đánh giá kỹ thuật hình ảnh, trải nghiệm thưởng thức & hồ sơ tác phẩm`,
        paragraphs: [p3a],
        infoTable: [
          { label: 'Tên tác phẩm', value: cleanTitle },
          { label: 'Chuyên mục / Thể loại', value: genreStr },
          { label: 'Nguồn thuyết minh', value: cleanChannel },
          { label: 'Thời lượng & Quy mô', value: `${readableDur} • ${totalEpisodes} phần / server phát` },
          { label: 'Đánh giá biên tập', value: '8.9/10 — Cốt truyện mạch lạc, nhịp kể cuốn hút' },
        ],
      },
    ],
    faqs: [
      {
        question: `Nội dung cốt lõi của ${cleanTitle} xoay quanh chủ đề gì?`,
        answer: `${cleanTitle} tập trung khắc họa hành trình vượt qua nghịch cảnh, vận dụng trí tuệ và thực lực để tháo gỡ các tầng mâu thuẫn, đồng thời khẳng định bản lĩnh tự cường của nhân vật chính.`,
      },
      {
        question: `Bản phát ${cleanTitle} trên Đao Đao Review có thời lượng bao lâu?`,
        answer: `Phiên bản hiện tại có thời lượng tổng hợp ${readableDur} với ${totalEpisodes} phần/nguồn phát thuyết minh tiếng Việt liền mạch, kèm bài phân tích biên tập chi tiết.`,
      },
      {
        question: `Tác phẩm này phù hợp với nhóm khán giả nào?`,
        answer: `Bộ phim đặc biệt phù hợp với khán giả yêu thích thể loại ${genreStr.toLowerCase()} đề cao tính logic trong kịch bản, nhịp giải quyết xung đột gãy gọn và trải nghiệm xem trọn bộ dài.`,
      },
    ],
  };
}

/**
 * Gọi Cloudflare Workers AI (qua REST API hoặc qua Worker endpoint live) để viết bài review 500-700 từ chuẩn Google AdSense.
 */
export async function generateAdSenseArticleForCrawler({
  slug,
  title,
  rawDescription = '',
  channelName = 'Đao Đao Review',
  categories = ['Hoạt Hình 3D', 'Review Tóm Tắt'],
  duration = '45:00',
  totalEpisodes = 1,
  latestEpisodeLabel = '',
}) {
  if (!slug || !title) return null;

  // Ưu tiên 1: Gọi trực tiếp Cloudflare Workers AI REST API nếu token có quyền AI, hoặc gọi qua Worker endpoint live của daodaoreview.com
  const cfToken = process.env.CLOUDFLARE_API_TOKEN;
  if (cfToken) {
    try {
      const cleanTitle = sanitizeAdSenseText(title).replace(/\(Full[^)]*\)/gi, '').trim() || title;
      const readableDur = formatReadableDuration(duration);
      const systemPrompt = [
        'Bạn là Biên tập viên & Nhà phê bình phim chuyên nghiệp của Đao Đao Review.',
        'Viết bài REVIEW, PHÂN TÍCH CỐT TRUYỆN & ĐÁNH GIÁ NGHỆ THUẬT chuyên sâu (500-700 từ tiếng Việt chuẩn mực, độc bản theo chuẩn Google AdSense Publisher Policies).',
        'Không dùng từ khóa bạo lực máu me, cờ bạc, 18+, phim lậu, reup, shopee, hashtag hay emoji.',
        'Trả lời ĐÚNG theo các thẻ [TAG] sau (mỗi thẻ 1 dòng):',
        '[HEADLINE] Tiêu đề bài phân tích (12-20 từ)',
        '[META] Tóm tắt SEO (135-155 ký tự)',
        '[GENRE_LABEL] Nhãn chuyên mục',
        '[ANGLE_LABEL] Góc nhìn biên tập (15-25 từ)',
        '[H1] Tiêu đề mục 1',
        '[P1A] Đoạn phân tích mở đầu (85-115 từ)',
        '[P1B] Đoạn phân tích xung đột & động cơ nhân vật (85-115 từ)',
        '[H2] Tiêu đề mục 2',
        '[P2A] Đoạn đánh giá diễn biến & chiều sâu kịch bản (80-110 từ)',
        '[B1] Điểm nhấn phân tích 1 (30-45 từ)',
        '[B2] Điểm nhấn phân tích 2 (30-45 từ)',
        '[B3] Điểm nhấn phân tích 3 (30-45 từ)',
        '[H3] Tiêu đề mục 3',
        '[P3A] Đoạn nhận định kỹ thuật hình ảnh & thuyết minh (85-115 từ)',
        '[FAQ1_Q] Câu hỏi 1',
        '[FAQ1_A] Trả lời 1 (40-60 từ)',
        '[FAQ2_Q] Câu hỏi 2',
        '[FAQ2_A] Trả lời 2 (40-60 từ)',
        '[FAQ3_Q] Câu hỏi 3',
        '[FAQ3_A] Trả lời 3 (35-55 từ)',
      ].join('\n');

      const userPrompt = `Phân tích tác phẩm:\n- Tên phim: ${cleanTitle}${latestEpisodeLabel ? ` (${latestEpisodeLabel})` : ''}\n- Cốt truyện: ${sanitizeAdSenseText(rawDescription)}\n- Thể loại: ${(categories || []).join(', ')}\n- Kênh thuyết minh: ${channelName}\n- Thời lượng: ${readableDur} (${totalEpisodes} phần)`;

      const aiApiUrl = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/run/@cf/meta/llama-3.1-8b-instruct-fast`;
      const res = await fetch(aiApiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          max_tokens: 1650,
          temperature: 0.48,
        }),
        signal: AbortSignal.timeout(15000),
      });

      if (res.ok) {
        const j = await res.json();
        const rawText = String(j?.result?.response || '').trim();
        const tags = parseTaggedOutput(rawText);
        if (tags.P1A && tags.P2A && tags.P1A.length + tags.P2A.length >= 220) {
          const base = buildLocalAdSenseFallbackArticle({
            slug,
            title,
            rawDescription,
            channelName,
            categories,
            duration,
            totalEpisodes,
          });
          const bullets = [tags.B1, tags.B2, tags.B3].filter((b) => b && b.length >= 25);
          const faqs = [
            tags.FAQ1_Q && tags.FAQ1_A ? { question: tags.FAQ1_Q, answer: tags.FAQ1_A } : null,
            tags.FAQ2_Q && tags.FAQ2_A ? { question: tags.FAQ2_Q, answer: tags.FAQ2_A } : null,
            tags.FAQ3_Q && tags.FAQ3_A ? { question: tags.FAQ3_Q, answer: tags.FAQ3_A } : null,
          ].filter(Boolean);
          const metaRaw = tags.META || base.metaDescription;
          const article = {
            ...base,
            headline: tags.HEADLINE || base.headline,
            metaDescription: metaRaw.length > 158 ? `${metaRaw.slice(0, 155).trim()}...` : metaRaw,
            genreLabel: tags.GENRE_LABEL || base.genreLabel,
            angleLabel: tags.ANGLE_LABEL || base.angleLabel,
            blocks: [
              {
                heading: tags.H1 || base.blocks[0].heading,
                paragraphs: [tags.P1A, tags.P1B || base.blocks[0].paragraphs[1]].filter(Boolean),
              },
              {
                heading: tags.H2 || base.blocks[1].heading,
                paragraphs: [tags.P2A],
                bullets: bullets.length >= 2 ? bullets : base.blocks[1].bullets,
              },
              {
                heading: tags.H3 || base.blocks[2].heading,
                paragraphs: [tags.P3A || base.blocks[2].paragraphs[0]],
                infoTable: base.blocks[2].infoTable,
              },
            ],
            faqs: faqs.length >= 2 ? faqs : base.faqs,
          };
          return { article, source: 'cloudflare-rest-ai', wordCount: countArticleWords(article) };
        }
      }
    } catch {}
  }

  // Ưu tiên 2: Gọi qua Worker endpoint live (sử dụng trực tiếp binding env.AI trên Cloudflare Worker daodaoreview-web)
  try {
    const wRes = await fetch(WORKER_ARTICLE_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; DaoDaoCrawlerBot/2.0; +https://daodaoreview.com)',
      },
      body: JSON.stringify({
        slug,
        title,
        description: rawDescription,
        channelName,
        duration,
        totalEpisodes,
        categories,
        latestEpisodeLabel,
      }),
      signal: AbortSignal.timeout(18000),
    });
    if (wRes.ok) {
      const wJson = await wRes.json();
      if (wJson?.article && wJson.article.blocks?.length >= 2) {
        return {
          article: wJson.article,
          source: wJson.source || 'worker-ai',
          wordCount: wJson.wordCount || countArticleWords(wJson.article),
        };
      }
    }
  } catch {}

  const fallback = buildLocalAdSenseFallbackArticle({
    slug,
    title,
    rawDescription,
    channelName,
    categories,
    duration,
    totalEpisodes,
  });
  return {
    article: fallback,
    source: 'local-editorial-fallback',
    wordCount: countArticleWords(fallback),
  };
}

/**
 * Lưu bền vững danh sách bài phân tích chuẩn AdSense mới vào src/data/seo_articles.json (an toàn retry chống khóa file).
 */
export function upsertLocalSeoArticles(articlesMapToMerge = {}) {
  const entries = Object.entries(articlesMapToMerge).filter(([k, v]) => k && v);
  if (entries.length === 0) return 0;

  let existing = {};
  if (fs.existsSync(SEO_ARTICLES_PATH)) {
    try {
      existing = JSON.parse(fs.readFileSync(SEO_ARTICLES_PATH, 'utf8'));
    } catch {
      existing = {};
    }
  }

  for (const [slug, art] of entries) {
    existing[slug] = art;
  }

  const content = JSON.stringify(existing, null, 2);
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      fs.writeFileSync(SEO_ARTICLES_PATH, content, 'utf8');
      return entries.length;
    } catch {
      const waitUntil = Date.now() + 250 * attempt;
      while (Date.now() < waitUntil) {}
    }
  }
  return 0;
}
