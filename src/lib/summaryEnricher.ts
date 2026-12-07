import type { WorkersAiBinding } from '@/lib/cfEnv';

export interface SummaryEnrichInput {
  title: string;
  rawDescription?: string;
  channelName?: string;
  categories?: string[];
  duration?: string;
  totalEpisodes?: number;
  slug?: string;
}

export function countWords(text: string): number {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function stripTitleNoise(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/[\uE000-\uF8FF]/g, '')
    .replace(/\*\*|__/g, '')
    .replace(/^\s*\[\d+\+\]\s*/g, '')
    .replace(/\(Nội dung giải trí hư cấu[^)]*\)/gi, '')
    .replace(/^\d[\d.,KMBkmb]*\s*(?:lượt\s*(?:xem|chia sẻ)|cảm xúc|bình luận)[^|]*\|\s*/i, '')
    .replace(
      /^(?:\[[^\]]+\]\s*)?(?:Bảng phấn mắt|Phấn má hồng|Son kem lì|Sữa rửa mặt|Kem đánh răng|Kem chống nắng|Kem Blush|Serum hỗ trợ)[\s\S]*?(?=Mùa\s*\d+\s*:|Phần\s*\d+\s*:|Tập\s*\d+\s*:|Full\s*:|Xuyên\s+(?:Về|Không|Sách)|Trùng\s+Sinh|Trọng\s+Sinh|Tưởng\s+Về)/i,
      ''
    )
    .replace(/\[SET ĐỒ NGỦ\][\s\S]*?(?=\||\(Full|$)/gi, '')
    .replace(/Bộ (?:Đồ Ngủ|pijama)[\s\S]*?(?=\||\(Full|$)/gi, '')
    .replace(/Ủng hộ\s*\d*\s*lượt click Shopee[^|(\n]*/gi, ' ')
    .replace(/Link\s*Shopee\s*:?\s*https?:\/\/\S+/gi, ' ')
    .replace(/\(Full Trọn Bộ[^)]*\)/gi, '')
    .replace(/-\s*Review Tóm Tắt\s*-\s*[^-]+-\s*Full Thuyết Minh/gi, '')
    .replace(/,\s*phim thuyết minh mới nhất,\s*phim AI/gi, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/#\S+/g, '')
    .replace(/\s*\|\s*[^|]{2,45}$/, '')
    .replace(/^\s*(?:FULL|Full|Trọn Bộ|TRỌN BỘ|REVIEW PHIM|Review Phim)\s*[:\-–|]*\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanChannelDisplay(ch?: string): string {
  if (!ch) return 'Đao Đao Review';
  const cleaned = ch.replace(/\s*#\d+(?:\.\d+)?$/, '').trim();
  return cleaned || 'Đao Đao Review';
}

function formatReadableDuration(dur?: string): string {
  if (!dur) return 'hơn 30 phút';
  const parts = dur.trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return dur;
  if (parts.length === 3) {
    const [h, m] = parts;
    if (h > 0 && m > 0) return `${h} giờ ${m} phút`;
    if (h > 0) return `${h} giờ trọn vẹn`;
    return `${m} phút`;
  }
  if (parts.length === 2) {
    const [m] = parts;
    if (m >= 60) {
      const h = Math.floor(m / 60);
      const rem = m % 60;
      return rem > 0 ? `${h} giờ ${rem} phút` : `${h} giờ trọn vẹn`;
    }
    return `${m} phút`;
  }
  return dur;
}

interface TropeDetail {
  settingHook: string;
  conflictArc: string;
  payoffLine: string;
}

function detectTropeProfile(textLower: string): TropeDetail {
  if (/(ly hôn|chồng ceo|tổng tài|hào môn|cưới trước|nhẫn nhịn|bạch nguyệt|ngoại tình|xem mắt|vợ ngoan|từ hôn)/.test(textLower)) {
    return {
      settingHook:
        'Tác phẩm khai thác sâu những góc khuất tình cảm nơi hào môn và gia tộc, nơi sự chân thành từng bị xem nhẹ trước tham vọng và hiểu lầm kéo dài.',
      conflictArc:
        'Sau quãng thời gian dài nhẫn nhịn và chịu nhiều tổn thương, nhân vật chính dứt khoát buông bỏ ràng buộc cũ để tìm lại giá trị bản thân. Chính bước ngoặt bản lĩnh này đã đẩy đối phương vào thế hối hận muộn màng, mở ra chuỗi màn đối đầu căng thẳng lẫn những lần lật ngược tình thế đầy bất ngờ.',
      payoffLine:
        'Nhịp truyện dồn dập, cài cắm nhiều tình tiết vả mặt sảng khoái xen lẫn khoảnh khắc chữa lành cảm xúc, khiến người xem khó lòng rời mắt qua từng chặng diễn biến.',
    };
  }

  if (/(thập niên|năm 60|năm 70|năm 80|1960|1970|1980|nông thôn|chia nhà|không gian|làm giàu|lên núi|bao gạo|đổi đời)/.test(textLower)) {
    return {
      settingHook:
        'Lấy bối cảnh giai đoạn thập niên xưa đầy thiếu thốn nhưng giàu nghị lực vươn lên, câu chuyện mở ra hành trình xoay chuyển vận mệnh bằng trí tuệ và bàn tay vàng hiếm có.',
      conflictArc:
        'Từ xuất phát điểm bị chèn ép, thiếu ăn thiếu mặc hay bị người thân hắt hủi, nhân vật chính tận dụng cơ duyên đặc biệt để gây dựng cuộc sống sung túc, khéo léo hóa giải mưu mô của những kẻ ganh ghét xung quanh.',
      payoffLine:
        'Từng phân đoạn kiếm sống, tích lũy tài nguyên và chăm lo gia đình được kể mạch lạc, chân thực, mang lại cảm giác ấm áp và hả hê trọn vẹn.',
    };
  }

  if (/(tu tiên|linh căn|luyện đan|tông môn|độ kiếp|trường sinh|cảnh giới|tiên nghịch|tạp dịch|kiếm đạo|phàm nhân|huyền huyễn|đại lục)/.test(textLower)) {
    return {
      settingHook:
        'Bước vào thế giới tu chân khắc nghiệt lấy thực lực làm tôn, nơi mỗi bước đột phá cảnh giới đều gắn liền với sinh tử, cơ duyên và những bí mật cổ xưa.',
      conflictArc:
        'Dù mang xuất thân bình phàm hoặc từng bị đồng môn khinh rẻ vì tư chất thấp kém, nhân vật chính vẫn âm thầm bứt phá nhờ nghị lực kiên cường cùng kỳ ngộ nghịch thiên, từng bước nghiền ép thiên kiêu và vén màn âm mưu sau hậu trường.',
      payoffLine:
        'Những trường đoạn chiến đấu mãn nhãn, hệ thống tu luyện rõ ràng và nhịp kể chuyện cuốn hút tạo nên trải nghiệm giải trí đậm chất tiên hiệp.',
    };
  }

  if (/(mạt thế|ngự thú|thần thú|game online|triệu hồi|phế thổ|xây dựng đế chế|hệ thống|thức tỉnh|sss)/.test(textLower)) {
    return {
      settingHook:
        'Đặt nhân vật vào thế giới sinh tồn khốc liệt trước làn sóng dị biến và những quy tắc trò chơi tàn khốc, mọi quyết định sai lầm đều phải trả giá bằng sinh mạng.',
      conflictArc:
        'Nhờ nắm giữ thiên phú thức tỉnh vượt chuẩn cùng hệ thống hỗ trợ độc nhất, nhân vật chính nhanh chóng bứt khỏi đám đông, thu phục đồng minh mạnh mẽ và từng bước xây dựng thế lực bất khả xâm phạm.',
      payoffLine:
        'Tiết tấu nhanh, liên tục mở khóa năng lực mới và những màn lội ngược dòng áp đảo giúp câu chuyện giữ sức nóng từ đầu đến phút cuối.',
    };
  }

  if (/(cổ trang|vương phi|hoàng đế|triều đình|cung đấu|nữ hiệp|thái hậu|phản diện|nha dịch|thời đường|hoàng cung)/.test(textLower)) {
    return {
      settingHook:
        'Bức tranh cổ trang đầy sóng gió hiện lên qua những cuộc đấu trí chốn hậu cung, triều đường và giang hồ, nơi một nước đi sai có thể xoay chuyển cả cục diện.',
      conflictArc:
        'Đối mặt với cạm bẫy quyền mưu và sự đố kỵ chốn hoàng thành, nhân vật chính dùng mưu lược sắc bén cùng khí phách kiên định để lật tẩy kẻ gian, bảo vệ người thân cận và khẳng định vị thế vững chắc.',
      payoffLine:
        'Âm mưu đan xen duyên phận tạo nên chiều sâu kịch tính, mang đến những cao trào vừa gay cấn vừa giàu cảm xúc.',
    };
  }

  return {
    settingHook:
      'Câu chuyện mở ra với tình huống giàu kịch tính, đưa khán giả theo sát hành trình nhân vật chính đối mặt với biến cố lớn làm đảo lộn cuộc sống quen thuộc.',
    conflictArc:
      'Trước hàng loạt thử thách và những âm mưu ngấm ngầm từ đối thủ, nhân vật từng bước giữ vững bản lĩnh, xoay chuyển cục diện từ thế yếu sang chủ động và khiến những kẻ từng xem thường phải trả giá xứng đáng.',
    payoffLine:
      'Mạch truyện gọn gàng, cao trào nối tiếp nhau hợp lý cùng nhiều bước ngoặt khó đoán giúp người xem dễ dàng theo dõi liền mạch.',
  };
}

function trimAtSentenceBoundary(text: string, maxWords: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return text.trim();
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  let acc = '';
  for (const s of sentences) {
    const candidate = acc ? `${acc} ${s}` : s;
    if (countWords(candidate) <= maxWords) {
      acc = candidate;
    } else {
      break;
    }
  }
  if (acc && countWords(acc) >= Math.floor(maxWords * 0.5)) return acc.trim();
  return sentences[0]?.trim() || text.trim();
}

/**
 * Tạo đoạn tóm tắt nội dung giàu thông tin (100–200 từ) cho các bộ phim thường chưa có bài phân tích SEO riêng.
 * Bảo đảm mỗi phim có văn phong tự nhiên, bám sát tên phim và thể loại cụ thể, không bị sơ sài 1 dòng.
 */
export function enrichMovieSummary(input: SummaryEnrichInput): string {
  const coreTitle = stripTitleNoise(input.title) || input.title.trim();
  const rawClean = stripTitleNoise(input.rawDescription || '');
  const channel = cleanChannelDisplay(input.channelName);
  const durationLabel = formatReadableDuration(input.duration);
  const seasonMatch = input.title.match(/(?:Mùa|Phần|Tập|SS)\s*\d+(?:\s*[-–]\s*\d+)?/i);
  const seasonTag = seasonMatch ? seasonMatch[0].trim() : '';
  const seasonNote =
    seasonTag && !coreTitle.toLowerCase().includes(seasonTag.toLowerCase()) ? ` (${seasonTag})` : '';
  const epCount = Math.max(1, Number(input.totalEpisodes || 1));

  const combinedLower = `${coreTitle} ${rawClean} ${(input.categories || []).join(' ')}`.toLowerCase();
  const trope = detectTropeProfile(combinedLower);

  const hash = stableHash(input.slug || coreTitle);
  const openings = [
    `Bộ phim "${coreTitle}"${seasonNote} mang đến câu chuyện lôi cuốn xoay quanh hành trình vượt qua nghịch cảnh và giành lại công bằng cho nhân vật trung tâm.`,
    `Trong "${coreTitle}"${seasonNote}, khán giả sẽ được dõi theo từng bước chuyển mình đầy bất ngờ từ những biến cố tưởng chừng như bế tắc nhất.`,
    `Nếu bạn yêu thích dòng phim tóm tắt có nhịp kể dồn dập, "${coreTitle}"${seasonNote} là lựa chọn nổi bật với chuỗi tình tiết đan xen kịch tính.`,
    `"${coreTitle}"${seasonNote} thu hút người xem ngay từ mở đầu nhờ xung đột trực diện và hành trình lội ngược dòng đầy thuyết phục.`,
  ];

  const extraSnippet =
    rawClean &&
    rawClean.length >= 28 &&
    !coreTitle.toLowerCase().includes(rawClean.toLowerCase().slice(0, 24)) &&
    !rawClean.toLowerCase().includes(coreTitle.toLowerCase().slice(0, 24))
      ? ` Điểm nhấn của phần này nằm ở tình tiết: ${rawClean.slice(0, 140).replace(/[.,;:]+$/, '')}.`
      : '';

  const epSummary =
    epCount > 1
      ? `Phiên bản hiện tại đã tổng hợp ${epCount} phần/tập liền mạch với tổng thời lượng khoảng ${durationLabel}`
      : `Phiên bản trọn bộ có thời lượng khoảng ${durationLabel} được biên tập liền mạch`;

  let paragraph1 = `${openings[hash % openings.length]} ${trope.settingHook} ${trope.conflictArc}${extraSnippet}`.trim();
  let paragraph2 = `${trope.payoffLine} ${epSummary}, âm thanh thuyết minh rõ ràng do kênh ${channel} thực hiện, giúp bạn thưởng thức trọn vẹn nội dung trên Đao Đao Review mà không bị ngắt quãng.`.trim();

  if (countWords(paragraph1) > 125) {
    paragraph1 = trimAtSentenceBoundary(paragraph1, 122);
  }
  if (countWords(paragraph1) + countWords(paragraph2) > 195) {
    paragraph2 = `${epSummary}, âm thanh thuyết minh rõ ràng do kênh ${channel} thực hiện, mang lại trải nghiệm xem trọn vẹn và liền mạch trên Đao Đao Review.`;
  }

  let result = `${paragraph1}\n\n${paragraph2}`;
  if (countWords(result) < 105) {
    result += ` Người xem có thể theo dõi xuyên suốt toàn bộ diễn biến cao trào ngay trong một lần xem với chất lượng trình phát tối ưu cho cả điện thoại lẫn máy tính.`;
  }

  return result.trim();
}

function sanitizeAiSummary(text: string): string {
  return text
    .replace(/\*\*|__|#{1,6}\s*/g, '')
    .replace(/^(?:Tóm tắt nội dung|Nội dung phim|Giới thiệu)\s*:?\s*/i, '')
    .replace(/#\S+/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Dùng Cloudflare Workers AI (`env.AI`) viết tóm tắt 110–185 từ bằng tiếng Việt tự nhiên.
 * Tự động dự phòng sang `enrichMovieSummary` nếu chưa cấu hình AI binding hoặc model timeout.
 */
export async function enrichMovieSummaryWithAI(
  ai: WorkersAiBinding | undefined,
  input: SummaryEnrichInput
): Promise<{ description: string; source: 'workers-ai' | 'template'; wordCount: number; debugNote?: string }> {
  const fallbackDesc = enrichMovieSummary(input);
  if (!ai) {
    return { description: fallbackDesc, source: 'template', wordCount: countWords(fallbackDesc), debugNote: 'no-ai-binding' };
  }

  const coreTitle = stripTitleNoise(input.title) || input.title;
  const rawNote = stripTitleNoise(input.rawDescription || '');
  const durationLabel = formatReadableDuration(input.duration);
  const channel = cleanChannelDisplay(input.channelName);
  const cats = (input.categories || []).filter(Boolean).join(', ') || 'Phim Review Tóm Tắt';

  const prompt = [
    `Hãy viết một bài tóm tắt nội dung tiếng Việt dài khoảng 130 đến 170 từ (chia thành 2 đoạn văn rõ ràng) cho bộ phim review dưới đây.`,
    `Yêu cầu bắt buộc:`,
    `- Chỉ dùng tiếng Việt tự nhiên, lôi cuốn, đúng thể loại phim, không viết hoa toàn bộ, không dùng markdown (** hay #), không gắn hashtag.`,
    `- Không bịa thêm tên riêng nhân vật không có trong tiêu đề/mô tả gốc; khai thác đúng xung đột, bối cảnh và điểm hấp dẫn gợi ra từ tiêu đề.`,
    `- Đoạn 1 (80-105 từ): Giới thiệu bối cảnh, nhân vật chính, biến cố mở đầu và xung đột cốt truyện chính.`,
    `- Đoạn 2 (45-65 từ): Nêu nhịp độ cao trào, cảm xúc mang lại cho người xem và trải nghiệm xem bản dài trọn bộ (${durationLabel}, kênh ${channel}).`,
    ``,
    `Tên phim: ${coreTitle}`,
    rawNote && rawNote !== coreTitle ? `Mô tả gốc: ${rawNote.slice(0, 260)}` : '',
    `Thể loại: ${cats}`,
    `Thời lượng: ${durationLabel}`,
    `Kênh thực hiện: ${channel}`,
  ]
    .filter(Boolean)
    .join('\n');

  const models = [
    '@cf/meta/llama-3.1-8b-instruct-fast',
    '@cf/meta/llama-3.1-8b-instruct',
    '@cf/google/gemma-3-12b-it',
  ];
  const debugNotes: string[] = [];

  for (const model of models) {
    try {
      const res: any = await Promise.race([
        ai.run(model, {
          messages: [
            {
              role: 'system',
              content:
                'Bạn là biên tập viên nội dung phim của Đao Đao Review. Luôn trả lời trực tiếp bằng 2 đoạn văn tiếng Việt thuần túy dài 120-180 từ, không lời dẫn, không markdown.',
            },
            { role: 'user', content: prompt },
          ],
          max_tokens: 450,
          temperature: 0.65,
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('AI timeout')), 7000)),
      ]);

      const rawOut =
        typeof res?.response === 'string'
          ? res.response
          : typeof res?.result?.response === 'string'
            ? res.result.response
            : typeof res?.choices?.[0]?.message?.content === 'string'
              ? res.choices[0].message.content
              : '';

      let cleanOut = sanitizeAiSummary(rawOut);
      let wc = countWords(cleanOut);
      if (wc > 200) {
        cleanOut = trimAtSentenceBoundary(cleanOut, 190);
        wc = countWords(cleanOut);
      }
      const hasVietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(cleanOut);

      if (hasVietnamese && wc >= 90 && wc <= 210) {
        return { description: cleanOut, source: 'workers-ai', wordCount: wc, debugNote: model };
      }
      debugNotes.push(`${model}:wc=${wc},vi=${hasVietnamese}`);
    } catch (err: any) {
      debugNotes.push(`${model}:err=${err?.message || String(err)}`);
    }
  }

  return {
    description: fallbackDesc,
    source: 'template',
    wordCount: countWords(fallbackDesc),
    debugNote: debugNotes.join(' | '),
  };
}
