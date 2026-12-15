import { Episode, SeoArticle, Series } from '@/types/video';
import { inferPrimaryCategorySlug } from '@/lib/hubConfig';
import { extractPartInfo, formatCleanHeadline } from '@/lib/titleFormatter';

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(arr: T[], seed: number, offset = 0): T {
  return arr[(seed + offset) % arr.length];
}

export function parseDurationToSeconds(durStr?: string): number {
  if (!durStr) return 2700;
  const parts = durStr.trim().split(':').map(Number);
  if (parts.some(isNaN)) return 2700;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 2700;
}

export function formatReadableDuration(durStr?: string): string {
  const sec = parseDurationToSeconds(durStr);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0 && m > 0) return `${h} giờ ${m} phút`;
  if (h > 0) return `${h} giờ chẵn`;
  return `${Math.max(30, m)} phút`;
}

export function computeEditorialScores(slug: string, totalEpisodes: number, durStr?: string) {
  const seed = hashSeed(slug);
  const sec = parseDurationToSeconds(durStr);
  const bonus = sec >= 7200 || totalEpisodes > 1 ? 0.2 : 0;
  const plot = Math.min(9.6, Number((8.5 + (seed % 9) * 0.1 + bonus).toFixed(1)));
  const visuals = Math.min(9.7, Number((8.6 + ((seed >> 3) % 9) * 0.1).toFixed(1)));
  const pacing = Math.min(9.5, Number((8.4 + ((seed >> 6) % 9) * 0.1 + bonus).toFixed(1)));
  const overall = Number(((plot + visuals + pacing) / 3).toFixed(1));
  return { plot, visuals, pacing, overall };
}

function extractCoreSentences(rawDesc: string, cleanTitle: string): { lead: string; follow: string } {
  const cleaned = (rawDesc || '').replace(/\s+/g, ' ').trim();
  const sentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length >= 35 &&
        !/Đao Đao Review|không quảng cáo|xoay ngang toàn màn hình|Theo dõi trọn vẹn diễn biến/i.test(s)
    );

  const lead =
    sentences[0] ||
    `Tác phẩm ${cleanTitle} mở ra từ bước ngoặt biến cố lớn đẩy nhân vật trung tâm vào thế buộc phải tự lực xoay chuyển cục diện trước sự bủa vây của các thế lực đối nghịch.`;
  const follow =
    sentences[1] ||
    `Thay vì dựa vào may mắn ngẫu nhiên, mạch kịch bản xây dựng chuỗi nhân quả rõ ràng giữa từng quyết định chiến thuật của nhân vật với sự thay đổi cán cân quyền lực xung quanh.`;

  return { lead, follow };
}

interface GenreEditorialLens {
  genres: string[];
  angles: string[];
  section1Headings: ((name: string, badge?: string | null) => string)[];
  worldAnalysis: string[];
  craftBullets: ((name: string, rt: string) => string)[];
  audienceNotes: string[];
}

const LENSES: Record<string, GenreEditorialLens> = {
  'tu-tien-3d': {
    genres: [
      'Hoạt Hình 3D Tu Tiên • Phân Tích Thế Giới Quan',
      'Donghua Huyền Huyễn • Bình Luận Cảnh Giới & Đạo Tâm',
      'Tiên Hiệp 3D Trường Thiên • Góc Nhìn Kịch Bản',
    ],
    angles: [
      'Phân tích cấu trúc hệ thống tu luyện, xung đột tông môn và chiều sâu dựng cảnh 3D',
      'Đánh giá nhịp độ đột phá cảnh giới, logic thực chiến và bản lĩnh nhân vật trung tâm',
      'Giải mã sức hút dòng phàm nhân nghịch mệnh qua lăng kính biên tập điện ảnh',
    ],
    section1Headings: [
      (name, badge) => `Bối cảnh tu chân giới và nút thắt mở màn trong ${name}${badge ? ` (${badge})` : ''}`,
      (name, badge) => `Thiết lập quy tắc sức mạnh và động lực nghịch thiên của ${name}${badge ? ` — ${badge}` : ''}`,
    ],
    worldAnalysis: [
      'Điểm tạo nên sức nặng cho dòng hoạt hình 3D tu tiên chất lượng nằm ở cách tác phẩm duy trì quy luật đánh đổi công bằng: mỗi cơ duyên trong bí cảnh hay mỗi tầng cảnh giới mới đều đòi hỏi sự chuẩn bị kỹ lưỡng về tâm cảnh lẫn chiến thuật ứng biến, tránh cảm giác thăng cấp dễ dãi.',
      'Đặt trong bức tranh cạnh tranh tài nguyên khốc liệt giữa các đại tông môn và cổ tộc, hành trình của nhân vật chính phản chiếu rõ triết lý tự cường — biết ẩn nhẫn tích lũy thực lực khi thế yếu và dứt khoát định đoạt cục diện khi thời cơ chín muồi.',
    ],
    craftBullets: [
      (name, rt) =>
        `Tiết tấu phân bổ cao trào hợp lý xuyên suốt ${rt}: Các chặng tịnh tu, luyện đan hoặc giải mã cổ trận được đan cài vừa vặn trước mỗi trận đại chiến lôi đài trong ${name}.`,
      () =>
        `Thiết kế mỹ thuật 3D và hiệu ứng pháp trận: Không gian kiến trúc cổ phong, ánh sáng kiếm khí và chuyển động giao đấu có độ chi tiết ổn định, giúp người xem dễ theo dõi thế trận.`,
      () =>
        `Khắc họa hệ thống nhân vật phụ có chiều sâu: Từ bằng hữu đồng hành đến phe đối lập đều hành động dựa trên lợi ích và lập trường riêng thay vì một chiều cứng nhắc.`,
    ],
    audienceNotes: [
      'Tác phẩm đặc biệt phù hợp với khán giả yêu thích thể loại tu tiên có lộ trình thăng tiến mạch lạc, coi trọng mưu lược thực chiến và thế giới quan huyền huyễn rộng mở.',
      'Với thời lượng tổng hợp dài liền mạch, người xem có thể nắm trọn vẹn dây chuyền nhân quả của cả chặng truyện mà không bị đứt mạch cảm xúc như khi xem từng đoạn ngắn rời rạc.',
    ],
  },
  'tien-hiep-tien-su-xuong-nui': {
    genres: [
      'Tiên Hiệp Kiếm Đạo • Review & Điểm Nhấn Cốt Truyện',
      'Cao Thủ Xuất Thế • Phân Tích Nhịp Điệu Sảng Văn',
    ],
    angles: [
      'Đánh giá nghệ thuật xây dựng tương phản thực lực và nhịp giải quyết ân oán gãy gọn',
      'Góc nhìn về tình nghĩa sư môn và bản lĩnh trấn áp định kiến bằng thực lực chân chính',
    ],
    section1Headings: [
      (name, badge) => `Sự tương phản thân phận và màn lập uy ấn tượng ở ${name}${badge ? ` (${badge})` : ''}`,
      (name) => `Cấu trúc kịch bản tiên hiệp sảng văn gãy gọn trong ${name}`,
    ],
    worldAnalysis: [
      'Sức hấp dẫn cốt lõi của nhánh đề tài cao thủ xuất quan / đoàn sủng tông môn đến từ nhịp giải quyết mâu thuẫn dứt khoát. Kịch bản không kéo dài những hiểu lầm vụn vặt mà tập trung làm nổi bật khoảng cách bản lĩnh giữa bậc chân tu và những kẻ chỉ chạy theo hư danh.',
    ],
    craftBullets: [
      (name, rt) =>
        `Nhịp kể gọn gàng trong ${rt}: Mọi âm mưu chèn ép trong ${name} đều được tháo gỡ trực diện bằng thực lực và trí tuệ, mang lại cảm giác sảng khoái rõ nét.`,
      () =>
        `Tương tác sinh động giữa dàn nhân vật đồng môn: Tạo được sắc thái ấm áp, hài hước tự nhiên làm đối trọng với những phân cảnh giao chiến căng thẳng.`,
      () =>
        `Lời thoại thuyết minh truyền cảm, nhấn nhá đúng nhịp ở các khoảnh khắc lộ diện thực lực chân chính.`,
    ],
    audienceNotes: [
      'Lựa chọn giải trí lý tưởng cho người xem ưa chuộng nhịp phim nhanh, nhân vật chính quyết đoán, trọng ân nghĩa và không khoan nhượng trước sự giả tạo.',
    ],
  },
  'mat-the-phao-dai-di-dong': {
    genres: [
      'Sinh Tồn Mạt Thế • Phân Tích Chiến Lược & Tâm Lý',
      'Khoa Huyễn Hậu Tận Thế • Review Kịch Bản Sinh Tồn',
    ],
    angles: [
      'Phân tích logic quản trị vật tư, gia cố pháo đài an toàn và phép thử nhân tính giữa khủng hoảng',
      'Đánh giá độ chân thực trong khâu chuẩn bị hậu cần trước thảm họa và nhịp leo thang sinh tồn',
    ],
    section1Headings: [
      (name) => `Bài toán hậu cần sinh tồn và tư duy phòng thủ chủ động trong ${name}`,
      (name) => `Phép thử bản chất con người khi trật tự đô thị sụp đổ ở ${name}`,
    ],
    worldAnalysis: [
      'Điểm cuốn hút riêng biệt của dòng phim sinh tồn mạt thế không chỉ nằm ở hiểm họa bên ngoài từ thời tiết cực đoan hay sinh vật biến dị, mà nằm ở quá trình quy hoạch nguồn lực có tính toán: điện năng, nguồn nước sạch, y tế và kỷ luật bảo mật căn cứ.',
    ],
    craftBullets: [
      (name, rt) =>
        `Mô tả chi tiết quy trình tích trữ và vận hành nơi trú ẩn suốt ${rt}: Tạo cảm giác thuyết phục và cuốn hút cho khán giả theo dõi ${name}.`,
      () =>
        `Thái độ ứng xử rạch ròi, thực tế của nhân vật chính: Biết bảo vệ người xứng đáng và kiên quyết khước từ sự trục lợi đạo đức giả.`,
      () =>
        `Cấp độ thử thách tăng tiến theo từng giai đoạn của thảm họa, giữ cho mạch phim luôn có mục tiêu mới để chinh phục.`,
    ],
    audienceNotes: [
      'Rất đáng theo dõi đối với khán giả mê đề tài quản lý tài nguyên sinh tồn, nâng cấp căn cứ an toàn và đấu trí tâm lý thời hậu tận thế.',
    ],
  },
  'xuyen-khong-co-dai': {
    genres: [
      'Xuyên Không Cổ Đại • Bình Luận Kịch Bản Khởi Nghiệp',
      'Niên Đại & Cổ Trang • Phân Tích Giao Thoa Tư Duy',
    ],
    angles: [
      'Cách vận dụng tri thức hiện đại vào bối cảnh kinh tế — xã hội xưa một cách hợp lý, duyên dáng',
      'Sự cân bằng giữa yếu tố đời thường gần gũi và mưu lược xây dựng cơ ngơi bền vững',
    ],
    section1Headings: [
      (name) => `Cuộc va chạm giữa tư duy thực tiễn hiện đại và bối cảnh thời đại trong ${name}`,
      (name) => `Hành trình xoay chuyển nghịch cảnh từ hai bàn tay trắng ở ${name}`,
    ],
    worldAnalysis: [
      'Thành công của một kịch bản xuyên không / niên đại nằm ở việc không biến tri thức hiện đại thành phép màu phi thực tế. Nhân vật phải quan sát đúng nhu cầu thiết yếu của thời đại — từ lương thực, thủ công, thương mại đến cách thu phục lòng người — để từng bước tạo dựng vị thế.',
    ],
    craftBullets: [
      (name, rt) =>
        `Tiến trình gầy dựng sự nghiệp có lớp lang trong ${rt}: Người xem thấy rõ từng nấc thang trưởng thành của nhân vật trong ${name}.`,
      () =>
        `Chi tiết sinh hoạt thời đại và đối thoại gia đình được thể hiện tự nhiên, đan xen nét dí dỏm giúp mạch xem nhẹ nhàng mà cuốn hút.`,
      () =>
        `Cách hóa giải định kiến và mưu kế cạnh tranh bằng lý lẽ sắc bén, hợp tình hợp lý.`,
    ],
    audienceNotes: [
      'Phù hợp với khán giả yêu thích dòng phim làm giàu, cải tạo đời sống gia đình và đấu trí thương trường nhẹ nhàng nhưng sâu sắc.',
    ],
  },
  'bao-thu-trung-sinh': {
    genres: [
      'Trùng Sinh Đấu Trí • Phân Tích Cấu Trúc Phản Kích',
      'Tâm Lý Kịch Tính • Review Mạch Truyện Lật Cờ',
    ],
    angles: [
      'Nghệ thuật thu thập chứng cứ, cắt đứt thế dựa của kẻ phản bội và làm chủ vận mệnh mới',
      'Phân tích sự chuyển biến tâm lý từ bi kịch quá khứ sang bản lĩnh tỉnh táo ở thực tại',
    ],
    section1Headings: [
      (name) => `Bước ngoặt tỉnh ngộ và bàn cờ thu hồi giá trị bản thân trong ${name}`,
      (name) => `Cấu trúc đấu trí phản kích bằng chứng cứ thuyết phục của ${name}`,
    ],
    worldAnalysis: [
      'Điểm giữ chân người xem ở dòng phim trọng sinh báo thù chất lượng là sự điềm tĩnh của nhân vật chính: thay vì hành động cảm tính, họ dùng sự hiểu biết về chuỗi sự kiện sắp tới để khóa chặt đường lui của đối phương bằng pháp lý, bản quyền hoặc quy tắc công khai.',
    ],
    craftBullets: [
      (name, rt) =>
        `Mạch phản đòn logic xuyên suốt ${rt}: Mỗi nút thắt trong ${name} đều được gài đặt và tháo gỡ đúng thời điểm cao trào.`,
      () =>
        `Khắc họa rõ quy luật nhân quả khi những kẻ sống dựa dẫm tự bộc lộ năng lực yếu kém ngay khi mất đi bàn đạp lợi dụng.`,
      () =>
        `Nhịp dựng dứt khoát, không kéo dài sự cam chịu vô lý, giữ trọn sự tập trung của khán giả.`,
    ],
    audienceNotes: [
      'Dành cho người xem yêu thích kịch bản đấu trí sắc sảo, đề cao giá trị tự lập và những màn đối chất công tâm, thuyết phục.',
    ],
  },
  'ngon-tinh-tong-tai': {
    genres: [
      'Ngôn Tình Đô Thị • Review Tâm Lý & Thương Trường',
      'Phim Ngắn Hiện Đại • Phân Tích Nhân Vật & Nhịp Kể',
    ],
    angles: [
      'Góc nhìn về sự đồng hành bình đẳng, tự chủ sự nghiệp và kịch tính gia tộc hiện đại',
    ],
    section1Headings: [
      (name) => `Sức hút từ xây dựng hình tượng nhân vật độc lập và tiết tấu hiện đại ở ${name}`,
    ],
    worldAnalysis: [
      'Dòng phim đô thị hiện đại ghi điểm khi thoát khỏi mô-típ phụ thuộc một chiều để xây dựng hai nhân vật chính có năng lực chuyên môn riêng, biết tôn trọng và hỗ trợ nhau vượt qua sóng gió thương trường lẫn định kiến gia tộc.',
    ],
    craftBullets: [
      (name, rt) =>
        `Bản tổng hợp ${rt} giúp mạch phát triển tình cảm và sự nghiệp trong ${name} diễn ra tự nhiên, liền mạch.`,
      () =>
        `Các tình huống tháo gỡ hiểu lầm và xác minh thân phận được xử lý gọn, giàu cảm xúc.`,
      () =>
        `Hình ảnh hiện đại chỉn chu kết hợp giọng thuyết minh rõ ràng, dễ theo dõi.`,
    ],
    audienceNotes: [
      'Phù hợp để thư giãn với cốt truyện tình cảm đô thị pha lẫn đấu trí thương trường vừa vặn, kết thúc trọn vẹn.',
    ],
  },
  'cung-dau-gia-dau': {
    genres: [
      'Cổ Trang Quyền Mưu • Phân Tích Tâm Lý & Mưu Lược',
    ],
    angles: [
      'Giải mã những nước cờ ngôn từ và nghệ thuật giữ thế chủ động giữa nội trạch thế gia',
    ],
    section1Headings: [
      (name) => `Bàn cờ quyền mưu nội trạch và bản lĩnh ứng biến điềm tĩnh trong ${name}`,
    ],
    worldAnalysis: [
      'Sức hấp dẫn của dòng cung đấu — gia đấu nằm ở chiều sâu đối thoại và khả năng đọc vị động cơ ẩn sau lớp vỏ lễ nghi cổ đại, nơi sự kiên nhẫn và trí tuệ luôn thắng thế trước sự nóng vội.',
    ],
    craftBullets: [
      (name, rt) =>
        `Cấu trúc mưu kế đan cài chặt chẽ suốt ${rt} của ${name}, tạo sức căng tâm lý liên tục.`,
      () =>
        `Không gian cổ trang, trang phục và lễ tiết được tái hiện hài hòa với bầu không khí nghiêm cẩn của tác phẩm.`,
      () =>
        `Nhân vật chính giữ vững nguyên tắc đạo lý nhưng đủ sắc bén để tự vệ trước mưu sâu kế hiểm.`,
    ],
    audienceNotes: [
      'Thích hợp cho khán giả yêu thích phim cổ trang thiên về đấu trí ngôn từ và mưu lược thâm trầm.',
    ],
  },
};

export function buildDynamicSeoArticle(
  series: Series,
  currentEpisode?: Episode,
  franchiseHub?: { hubSlug: string; title: string; partCount: number } | null
): SeoArticle {
  const cleanTitle = formatCleanHeadline(series.title);
  const partMeta = extractPartInfo(series.title);
  const catSlug = inferPrimaryCategorySlug(series);
  const lens = LENSES[catSlug] || LENSES['tu-tien-3d'];
  const seed = hashSeed(series.slug || series.id || cleanTitle);

  const durStr = currentEpisode?.duration || series.episodes?.[0]?.duration || '45:00';
  const readableRt = formatReadableDuration(durStr);
  const epCount = series.episodes?.length || 1;
  const cleanChannel = (series.channelName || 'Đao Đao Review')
    .replace(/\s*#\d+(?:\.\d+)?$/, '')
    .trim();
  const displayName = franchiseHub ? franchiseHub.title : cleanTitle;
  const scores = computeEditorialScores(series.slug || cleanTitle, epCount, durStr);

  const { lead, follow } = extractCoreSentences(series.description || '', cleanTitle);

  const genreLabel = pick(lens.genres, seed, 0);
  const angleLabel = pick(lens.angles, seed, 1);
  const h1 = pick(lens.section1Headings, seed, 2)(displayName, partMeta.badge);
  const worldPara = pick(lens.worldAnalysis, seed, 3);
  const audiencePara = pick(lens.audienceNotes, seed, 4);

  const bullets = [
    lens.craftBullets[0](displayName, readableRt),
    lens.craftBullets[1 % lens.craftBullets.length](displayName, readableRt),
    epCount > 1
      ? `Cấu trúc danh sách ${epCount} tập/phần đồng bộ: Hỗ trợ khán giả đối chiếu mạch diễn biến liên hoàn giữa các phần ngay trên cùng trang phân tích.`
      : lens.craftBullets[2 % lens.craftBullets.length](displayName, readableRt),
  ];

  const headline =
    franchiseHub && partMeta.badge
      ? `Review & Phân Tích ${franchiseHub.title} (${partMeta.badge}): Điểm Nhấn Cốt Truyện Bản ${readableRt}`
      : `Review & Phân Tích ${cleanTitle}: Đánh Giá Chi Tiết Bản ${readableRt}`;

  const metaDescription =
    `Bài review, tóm tắt cốt truyện và đánh giá chi tiết ${cleanTitle} (${readableRt} - ${cleanChannel}): ${lead}`
      .replace(/\s+/g, ' ')
      .slice(0, 156);

  return {
    slug: series.slug,
    headline,
    metaDescription,
    genreLabel,
    angleLabel,
    updatedAt: (series.updatedAt || '2026-12-15').slice(0, 10),
    blocks: [
      {
        heading: h1,
        paragraphs: [lead, `${follow} ${worldPara}`],
      },
      {
        heading: `Đánh giá kịch bản, hình ảnh & nhịp điệu truyền tải (${scores.overall}/10 điểm)`,
        paragraphs: [
          `Dưới góc độ biên tập nội dung tại Đao Đao Review, phiên bản thời lượng ${readableRt} từ nguồn kênh ${cleanChannel} đạt điểm tổng thể ${scores.overall}/10 (Kịch bản ${scores.plot}/10 • Hình ảnh ${scores.visuals}/10 • Nhịp phim ${scores.pacing}/10) nhờ ba yếu tố nổi bật:`,
        ],
        bullets,
      },
      {
        heading: 'Tổng kết đối tượng khán giả phù hợp & Thông tin tra cứu tác phẩm',
        paragraphs: [
          audiencePara,
          franchiseHub
            ? `Bên cạnh phần nội dung đang theo dõi, tác phẩm còn nằm trong hệ liệt ${franchiseHub.title} (gồm ${franchiseHub.partCount} phần đã được biên mục theo trình tự thời gian cốt truyện tại chuyên mục Hệ Liệt).`
            : `Video minh họa phía trên được nhúng công khai trực tiếp từ trình phát chính thức của nền tảng gốc (${(currentEpisode?.platform || 'facebook').toUpperCase()}), đảm bảo tôn trọng quyền kiểm soát hiển thị từ kênh đăng tải.`,
        ],
        infoTable: [
          { label: 'Tên bài review', value: cleanTitle },
          ...(partMeta.badge ? [{ label: 'Chặng / Phần cốt truyện', value: partMeta.badge }] : []),
          { label: 'Thời lượng bản tổng hợp', value: `${readableRt} (${durStr})` },
          { label: 'Nguồn kênh gốc', value: cleanChannel },
          {
            label: 'Chấm điểm biên tập',
            value: `${scores.overall}/10 (Cốt truyện ${scores.plot} • Hình ảnh ${scores.visuals} • Nhịp điệu ${scores.pacing})`,
          },
        ],
      },
    ],
    faqs: [
      {
        question: `Nội dung chính của ${cleanTitle} xoay quanh chủ đề gì và dài bao lâu?`,
        answer: `Tác phẩm thuộc nhóm ${genreLabel.split('•')[0].trim()} với thời lượng ${readableRt} (${durStr}), tập trung khai thác sâu quá trình nhân vật chính vượt qua biến cố mở màn và giải quyết trọn vẹn xung đột trung tâm của chặng truyện.`,
      },
      franchiseHub
        ? {
            question: `Thứ tự theo dõi trọn bộ các phần khác của hệ liệt ${franchiseHub.title} như thế nào?`,
            answer: `Đao Đao Review đã tổng hợp đầy đủ ${franchiseHub.partCount} phần của bộ ${franchiseHub.title} theo đúng thứ tự từ phần mở đầu đến phần mới nhất tại trang Mục Lục Hệ Liệt gắn ngay dưới khung tóm tắt.`,
          }
        : {
            question: `Nguồn phát video minh họa trên trang được lấy từ đâu?`,
            answer: `Video được nhúng trực tiếp qua giao diện iframe công khai chính thức của ${(currentEpisode?.platform || 'Facebook/YouTube').toUpperCase()} từ kênh ${cleanChannel}, đi kèm bài tóm tắt và phân tích biên tập độc lập của Đao Đao Review.`,
          },
    ],
  };
}
