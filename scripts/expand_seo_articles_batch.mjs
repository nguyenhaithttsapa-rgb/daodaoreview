import fs from 'fs';
import path from 'path';
import {
  extractFranchiseHubCandidate,
  extractPartMetaNode,
  formatCleanHeadlineNode,
  inferPrimaryCategorySlug,
  parseDurationSecondsNode,
} from './lib_hub_builder.mjs';

const DB_PATH = path.resolve('src/data/database.json');
const SEO_ARTICLES_PATH = path.resolve('src/data/seo_articles.json');

const TARGET_NEW_COUNT = 360;

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick(arr, seed, offset = 0) {
  return arr[(seed + offset) % arr.length];
}

function formatReadableRuntime(durStr) {
  const sec = parseDurationSecondsNode(durStr);
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0 && m > 0) return `${h} giờ ${m} phút`;
  if (h > 0) return `${h} giờ chẵn`;
  return `${Math.max(30, m)} phút`;
}

// Trích xuất các câu cốt truyện gốc đặc trưng nhất từ phần mô tả của chính bộ phim đó
function extractDistinctPlotSentences(desc, cleanTitle) {
  const raw = String(desc || '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = raw
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length >= 35 &&
        !/Đao Đao Review|không quảng cáo|xoay ngang toàn màn hình|Theo dõi trọn vẹn diễn biến/i.test(s)
    );

  const corePlot =
    sentences[0] ||
    `Mạch truyện của ${cleanTitle} mở ra từ biến cố bước ngoặt buộc nhân vật chính phải tự lực phá vỡ thế cục bủa vây.`;
  const secondPlot =
    sentences[1] ||
    `Từng tình tiết phát triển dựa trên hệ quả nhân quả chặt chẽ giữa lựa chọn cá nhân và áp lực từ các thế lực đối lập.`;

  return { corePlot, secondPlot };
}

const ARCHETYPES = {
  'tu-tien-3d': {
    genres: [
      'Hoạt Hình 3D Tu Tiên • Huyền Huyễn Đại Trường Thiên',
      'Donghua 3D Kiếm Đạo • Nghịch Thiên Chứng Thánh',
      'Tiên Hiệp 3D • Phàm Nhân Tu Tiên Lưu',
      'Huyền Huyễn Cổ Giới • Đột Phá Cảnh Giới',
    ],
    angles: [
      'Phân tích lộ trình tu luyện, hệ thống cảnh giới và bước ngoặt thực chiến',
      'Góc nhìn thế giới quan tu chân, tranh đoạt cơ duyên bí cảnh và bản lĩnh đạo tâm',
      'Đánh giá chiều sâu kỹ xảo 3D, tiết tấu đại chiến và mạch nhân quả tông môn',
      'Giải mã sức hút cốt truyện dài hơi và sự trưởng thành qua từng kiếp nạn',
    ],
    h1Templates: [
      (name, badge) => `Thiết lập thế giới tu chân và điểm bùng nổ của ${name}${badge ? ` ở ${badge}` : ''}`,
      (name, badge) => `Hành trình rèn giũa đạo tâm giữa vòng xoáy tranh đoạt linh cơ trong ${name}${badge ? ` (${badge})` : ''}`,
      (name, badge) => `Bức tranh cảnh giới và xung đột thế lực tạo nên sức nặng cho ${name}`,
    ],
    bulletsPool: [
      (name, rt) => `Hệ thống phân tầng thực lực rõ nét: Xuyên suốt ${rt}, mỗi bước đột phá tu vi trong ${name} đều gắn liền với trả giá thực chiến chứ không tăng cấp khiên cưỡng.`,
      (name) => `Chất lượng dàn dựng pháp trận và giao chiến 3D: Các phân cảnh đối kháng linh lực, kiếm ý và uy áp cổ thú giữ nhịp độ dồn dập, có chiều sâu không gian.`,
      (name) => `Ứng xử tỉnh táo của nhân vật trung tâm: Biết ẩn nhẫn tích lũy át chủ bài trước kẻ địch mạnh hơn và ra tay dứt điểm khi thời cơ chín muồi.`,
      (name) => `Mạng lưới phe phái đa chiều: Từ nội bộ tông môn, thương hội luyện đan cho tới các cổ tộc ẩn thế đều có toan tính lợi ích riêng biệt.`,
    ],
  },
  'tien-hiep-tien-su-xuong-nui': {
    genres: [
      'Tiên Hiệp Sảng Văn • Kiếm Tu Đoàn Sủng',
      'Cao Thủ Xuất Quan • Chấn Hưng Gia Tộc',
      'Tiên Hiệp Tông Môn • Lôi Đài Tranh Phong',
    ],
    angles: [
      'Sự đối lập giữa vẻ ngoài khiêm nhường và nội lực nghiền ép mọi định kiến',
      'Nhịp điệu sảng văn gãy gọn, thanh toán ân oán dứt khoát không câu giờ',
      'Tinh thần gắn kết đồng môn và màn lập uy chấn động các đại thế gia',
    ],
    h1Templates: [
      (name, badge) => `Cú lật ngược định kiến tông môn đầy sảng khoái trong ${name}${badge ? ` — ${badge}` : ''}`,
      (name) => `Khi thực lực chân chính lên tiếng xóa nhòa mọi toan tính chèn ép ở ${name}`,
    ],
    bulletsPool: [
      (name) => `Giải quyết xung đột trực diện: ${name} không sa đà vào hiểu lầm rườm rà mà để kết quả trên lôi đài trực tiếp định đoạt danh phận.`,
      () => `Sự tương phản thú vị giữa phong thái ung dung đời thường và uy thế áp đảo khi nhân vật chính chính thức xuất thủ.`,
      () => `Tuyến nhân vật phụ đồng hành có cá tính riêng, tạo nên điểm tựa tình nghĩa ấm áp giữa thế giới tu tiên khắc nghiệt.`,
    ],
  },
  'mat-the-phao-dai-di-dong': {
    genres: [
      'Mạt Thế Sinh Tồn • Không Gian Tích Trữ Vật Tư',
      'Tận Thế Xác Sống • Pháo Đài Bất Khả Xâm Phạm',
      'Trọng Sinh Trước Giờ G • Sinh Tồn Cực Hàn',
    ],
    angles: [
      'Chiến lược hậu cần, gia cố căn cứ an toàn và bài kiểm tra bản chất con người',
      'Góc nhìn quản trị tài nguyên sinh tồn dài hạn giữa trật tự xã hội sụp đổ',
    ],
    h1Templates: [
      (name) => `Chiến thuật chuẩn bị vật tư và phòng tuyến sinh tồn thực tế trong ${name}`,
      (name) => `Sự đối lập giữa pháo đài tiện nghi kiên cố và cơn ác mộng mạt thế bên ngoài ở ${name}`,
    ],
    bulletsPool: [
      (name, rt) => `Chi tiết gom kho và cải tạo nơi trú ẩn bài bản: Bản phim dài ${rt} của ${name} mô tả thuyết phục từ nguồn điện, lọc nước, lương khô đến y tế.`,
      () => `Nhân vật chính quyết đoán, không thánh mẫu: Giữ vững ranh giới an toàn trước những kẻ vụ lợi từng quay lưng lúc bình yên.`,
      () => `Áp lực môi trường leo thang liên tục từ dịch bệnh, thiếu hụt nhiên liệu đến sự tiến hóa của sinh vật biến dị.`,
    ],
  },
  'xuyen-khong-co-dai': {
    genres: [
      'Xuyên Không Cổ Đại • Tri Thức Khởi Nghiệp',
      'Xuyên Sách Niên Đại • Cải Tạo Gia Phong Làm Giàu',
      'Cổ Trang Thương Chiến • Quyền Mưu Vương Triều',
    ],
    angles: [
      'Ứng dụng tư duy hiện đại để hóa giải bài toán kinh tế và định kiến thời xưa',
      'Sự giao thoa duyên dáng giữa nhịp sống đời thường hài hước và mưu lược làm giàu',
    ],
    h1Templates: [
      (name) => `Dùng tư duy thực tiễn hiện đại xoay chuyển nghịch cảnh thời xưa trong ${name}`,
      (name) => `Từ điểm xuất phát bất lợi đến hành trình gầy dựng cơ ngơi vững chắc ở ${name}`,
    ],
    bulletsPool: [
      (name) => `Khai thác hợp lý lợi thế tri thức: Nhân vật trong ${name} đi lên bằng cải tiến sản xuất, ẩm thực, y dược hoặc giao thương sát với bối cảnh thời đại.`,
      () => `Đối thoại sắc sảo, giàu tính giải trí khi hóa giải những hủ tục hoặc mưu mô vặt vãnh của họ hàng, đối thủ cạnh tranh.`,
      () => `Mạch phát triển sự nghiệp song hành tự nhiên với quá trình xây dựng uy tín và chỗ đứng trong xã hội cổ đại.`,
    ],
  },
  'bao-thu-trung-sinh': {
    genres: [
      'Trùng Sinh Báo Thù • Đấu Trí Lật Kèo',
      'Sống Lại Đời Thứ Hai • Thu Hồi Hào Quang',
      'Phản Kích Cao Tay • Vạch Mặt Giả Tạo',
    ],
    angles: [
      'Nghệ thuật dùng chính bẫy rập của kẻ phản bội để phản đòn bằng chứng cứ đanh thép',
      'Hành trình tỉnh ngộ rũ bỏ sự hy sinh mù quáng để làm chủ vận mệnh chính mình',
    ],
    h1Templates: [
      (name) => `Bàn cờ phục thù lạnh lùng và màn thu hồi toàn bộ giá trị bản thân trong ${name}`,
      (name) => `Không còn nhường nhịn mù quáng: Bước ngoặt sống lại làm chủ cuộc chơi của ${name}`,
    ],
    bulletsPool: [
      (name) => `Kế hoạch phản công có lớp lang: Trong ${name}, từng bước thu thập bằng chứng và cắt đứt nguồn lực của kẻ bội bạc đều được tính toán kỹ.`,
      () => `Khắc họa rõ sự sụp đổ tất yếu của những kẻ quen sống ký sinh khi mất đi người âm thầm gánh vác phía sau.`,
      () => `Nhịp phim gọn, cao trào đối chất công khai mang lại cảm giác giải tỏa trọn vẹn cho khán giả.`,
    ],
  },
  'ngon-tinh-tong-tai': {
    genres: [
      'Ngôn Tình Đô Thị • Hào Môn Thế Gia',
      'Tổng Tài Ẩn Danh • Cưới Trước Yêu Sau',
      'Nữ Cường Hiện Đại • Thương Chiến Đô Thị',
    ],
    angles: [
      'Sự cân bằng giữa tương tác tình cảm ăn ý và bản lĩnh độc lập chốn thương trường',
      'Giải mã sức hút dòng phim ngắn đô thị bản gộp trọn bộ không ngắt quãng',
    ],
    h1Templates: [
      (name) => `Sức hút từ mối quan hệ đồng hành bình đẳng và kịch tính hào môn trong ${name}`,
      (name) => `Nhịp kể hiện đại, gãy gọn giúp ${name} giữ chân khán giả suốt bản Full`,
    ],
    bulletsPool: [
      (name) => `Nhân vật nữ trong ${name} giữ được sự tự chủ về sự nghiệp và lập trường rõ ràng thay vì phụ thuộc một chiều.`,
      () => `Các nút thắt thân phận thật — giả được tháo gỡ đúng thời điểm, tạo hiệu ứng bất ngờ vừa vặn ở cao trào.`,
      () => `Bản gộp trọn bộ xóa bỏ hoàn toàn sự ức chế bị cắt tập lẻ vài phút như trên mạng xã hội.`,
    ],
  },
  'cung-dau-gia-dau': {
    genres: [
      'Cung Đấu Quyền Mưu • Gia Đấu Thế Gia',
      'Trạch Đấu Cổ Trang • Đấu Trí Nội Trạch',
    ],
    angles: [
      'Những nước cờ tâm lý tinh vi nơi từng quy tắc lễ nghi đều ẩn chứa sát cơ',
      'Bản lĩnh sinh tồn và nắm giữ quyền chủ động giữa vòng xoáy gia tộc cổ đại',
    ],
    h1Templates: [
      (name) => `Bàn cờ tâm lý sắc lạnh phía sau bức màn lễ giáo gia tộc trong ${name}`,
      (name) => `Từng bước xoay chuyển thế cờ nội trạch bằng sự điềm tĩnh ở ${name}`,
    ],
    bulletsPool: [
      (name) => `Mỗi màn đối đáp trong ${name} đều cài cắm ẩn ý, đề cao trí tuệ quan sát hơn là xung đột ồn ào.`,
      () => `Phục trang, bối cảnh cổ trang và nhịp thuyết minh truyền cảm tôn lên bầu không khí quyền mưu đặc trưng.`,
      () => `Nhân vật chính biết mượn sức đánh sức, để kẻ chủ mưu tự phơi bày sơ hở trước bậc trưởng bối.`,
    ],
  },
};

function buildUniqueSeoArticleForSeries(s) {
  const cleanTitle = formatCleanHeadlineNode(s.title, 92);
  const hubCand = extractFranchiseHubCandidate(s.title);
  const partMeta = extractPartMetaNode(s.title);
  const catSlug = inferPrimaryCategorySlug(s);
  const arch = ARCHETYPES[catSlug] || ARCHETYPES['tu-tien-3d'];
  const seed = hashSeed(s.slug || s.id || cleanTitle);

  const ep0 = s.episodes?.[0] || {};
  const durStr = ep0.duration || '45:00';
  const readableRt = formatReadableRuntime(durStr);
  const epCount = s.episodes?.length || 1;
  const cleanChannel = (s.channelName || 'Đao Đao Review').replace(/\s*#\d+(?:\.\d+)?$/, '').trim();
  const displayName = hubCand ? hubCand.title : cleanTitle;
  const badge = partMeta.badge;

  const { corePlot, secondPlot } = extractDistinctPlotSentences(s.description, cleanTitle);

  const genreLabel = pick(arch.genres, seed, 0);
  const angleLabel = pick(arch.angles, seed, 1);

  const headline =
    hubCand && badge && !cleanTitle.toLowerCase().includes('phân tích')
      ? `${hubCand.title} (${badge}): Phân Tích Diễn Biến & Bản Thuyết Minh ${readableRt}`
      : `Review & Phân Tích ${cleanTitle} (Bản Full ${readableRt})`;

  const metaDescription = `Xem và phân tích ${cleanTitle} bản Full ${readableRt} thuyết minh kênh ${cleanChannel}: ${corePlot}`
    .replace(/\s+/g, ' ')
    .slice(0, 156);

  const block1Heading = pick(arch.h1Templates, seed, 2)(displayName, badge);
  const bullets = [
    pick(arch.bulletsPool, seed, 0)(displayName, readableRt),
    pick(arch.bulletsPool, seed, 1)(displayName, readableRt),
    epCount > 1
      ? `Tích hợp sẵn ${epCount} tập/nguồn phát liên hoàn: Giúp người xem chuyển đổi hoặc theo dõi nối tiếp toàn bộ mạch truyện ngay trên cùng giao diện.`
      : pick(arch.bulletsPool, seed, 2)(displayName, readableRt),
  ];

  const blocks = [
    {
      heading: block1Heading,
      paragraphs: [
        corePlot,
        `${secondPlot} Đặt trong tổng thể thời lượng ${readableRt} do kênh ${cleanChannel} thể hiện, tác phẩm có đủ không gian để xây dựng động cơ nhân vật thuyết phục trước khi bước vào các chặng đối đầu then chốt.`,
      ],
    },
    {
      heading: `Điểm nhấn kịch bản & cấu trúc nhịp điệu trong bản ${readableRt}`,
      paragraphs: [
        `Sức hút giúp ${cleanTitle} nổi bật giữa kho phim cùng đề tài đến từ cách phân bổ cao trào hợp lý và giữ vững logic tính cách nhân vật từ đầu đến cuối:`,
      ],
      bullets,
    },
    {
      heading: 'Bảng thông tin tổng hợp & Trải nghiệm theo dõi trọn bộ',
      paragraphs: [
        hubCand
          ? `Tác phẩm nằm trong hệ liệt ${hubCand.title} đã được Đao Đao Review liên kết mục lục đầy đủ các phần theo đúng thứ tự xem chuẩn, hoàn toàn không chèn quảng cáo làm đứt mạch cảm xúc.`
          : `Phiên bản phát tại Đao Đao Review đã được kiểm duyệt chất lượng khung hình chuẩn và âm thanh thuyết minh liền mạch, hỗ trợ xem toàn màn hình sắc nét trên mọi thiết bị.`,
      ],
      infoTable: [
        { label: 'Tên tác phẩm', value: cleanTitle },
        ...(badge ? [{ label: 'Chặng / Phần phim', value: badge }] : []),
        { label: 'Thời lượng bản phát', value: `${readableRt} (${durStr})` },
        { label: 'Số tập / Nguồn phát', value: epCount > 1 ? `${epCount} tập thuyết minh dài` : 'Bản gộp trọn vẹn 1 video' },
        { label: 'Kênh thuyết minh', value: cleanChannel },
      ],
    },
  ];

  const faqs = [
    {
      question: `Bản phim ${cleanTitle} trên Đao Đao Review có thời lượng bao lâu và đã trọn vẹn chặng truyện chưa?`,
      acceptedAnswer: undefined,
      answer: `Phiên bản hiện tại có thời lượng ${readableRt} (${durStr})${epCount > 1 ? ` kèm danh sách ${epCount} tập/nguồn liên kết` : ''}, truyền tải đầy đủ diễn biến chính mà không bị cắt vụn thành các clip ngắn vài phút.`,
    },
    hubCand
      ? {
          question: `Làm sao để xem trọn bộ các mùa và phần khác cùng hệ liệt ${hubCand.title}?`,
          answer: `Bạn có thể bấm trực tiếp vào nút "Mục Lục Trọn Bộ ${hubCand.title}" ngay dưới phần tóm tắt hoặc chọn trong khu vực Các Tập Cùng Phim ở cuối trang để xem theo đúng thứ tự từ Phần 1.`,
        }
      : {
          question: `${cleanTitle} phù hợp với khán giả yêu thích phong cách kể chuyện như thế nào?`,
          answer: `Bộ phim đặc biệt phù hợp với người xem ưa chuộng dòng ${genreLabel.split('•')[0].trim()} có tiết tấu mạch lạc, nhân vật chính quyết đoán và thuyết minh tiếng Việt rõ ràng.`,
        },
  ];

  return {
    slug: s.slug,
    headline,
    metaDescription,
    genreLabel,
    angleLabel,
    updatedAt: '2026-12-12',
    blocks,
    faqs: faqs.map(({ question, answer }) => ({ question, answer })),
  };
}

function main() {
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  const seoArticles = fs.existsSync(SEO_ARTICLES_PATH)
    ? JSON.parse(fs.readFileSync(SEO_ARTICLES_PATH, 'utf8'))
    : {};

  // Xếp hạng ưu tiên Top các bộ phim xứng đáng có Bài Phân Tích SEO Chuyên Sâu nhất:
  // 1. Bộ nhiều tập (episodes.length > 1)
  // 2. Thuộc các Hệ Liệt Dài Kỳ (Franchise Hub)
  // 3. Các bản Marathon thời lượng siêu dài (2h - 10h)
  const candidates = db
    .filter((s) => s && s.slug && !seoArticles[s.slug])
    .map((s) => {
      const epCount = s.episodes?.length || 1;
      const durSec = parseDurationSecondsNode(s.episodes?.[0]?.duration);
      const hasHub = Boolean(extractFranchiseHubCandidate(s.title));
      const priorityScore =
        Math.min(epCount, 40) * 120 +
        (hasHub ? 1500 : 0) +
        Math.min(Math.floor(durSec / 60), 600) * 6 +
        Math.min(Math.floor((s.totalViews || 0) / 5000), 200);
      return { s, priorityScore };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);

  const selected = candidates.slice(0, TARGET_NEW_COUNT);
  let generated = 0;
  for (const { s } of selected) {
    seoArticles[s.slug] = buildUniqueSeoArticleForSeries(s);
    generated++;
  }

  fs.writeFileSync(SEO_ARTICLES_PATH, JSON.stringify(seoArticles, null, 2), 'utf8');
  console.log(
    JSON.stringify(
      {
        previouslyExisting: Object.keys(seoArticles).length - generated,
        newlyGenerated: generated,
        totalSeoArticles: Object.keys(seoArticles).length,
        catalogCoveragePct: ((Object.keys(seoArticles).length / db.length) * 100).toFixed(2) + '%',
      },
      null,
      2
    )
  );
}

main();
