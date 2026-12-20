import fs from 'fs';
import path from 'path';

const DB_PATH = path.resolve('src/data/database.json');
const ARTICLES_PATH = path.resolve('src/data/seo_articles.json');

// Từ khóa loại bỏ thẳng các video lạc đề (livestream game, quảng cáo dưỡng lão, bán ấm trà, ca nhạc...)
const JUNK_KEYWORDS = [
  'aoe ',
  'chim sẻ đi nắng',
  'hồng anh',
  'daycare',
  'homecare',
  'senior center',
  'quý cao niên',
  'ấm tử sa',
  'chế tác ấm',
  'lô tô',
  'karaoke',
  'nhạc hoa',
  'mv ',
  'ost ',
  'livestream',
  'phát trực tiếp',
  'vào live',
  'mua 1 tặng',
  'black friday',
  'tp solar',
  'miễn phí vận chuyển',
  'bảo hành chính hãng',
  'chào mừng đến với',
  'trực tiếp bóng đá',
  'giải clan',
  'lịch thi đấu',
  'caster:',
  'ban/pick',
  'blv ',
];

function parseDurationSeconds(dur = '') {
  const parts = String(dur).trim().split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function classifyMotif(text) {
  const t = text.toLowerCase();
  if (/mạt thế|tận thế|zombie|băng phong|vật tư|sinh tồn/.test(t)) return 'mat-the-sinh-ton';
  if (/phá án|kỳ án|hình sự|thám tử|ng仵 tác|ngỗ tác|mộ cổ|quái đản/.test(t)) return 'pha-an-huyen-nghi';
  if (/dân quốc|thiếu soái|thượng hải/.test(t)) return 'dan-quoc';
  if (/triều đình|hoàng đế|thái tử|hoàng tử|quyền mưu|tướng quân|biên ải/.test(t)) return 'co-trang-quyen-muu';
  if (/tông môn|tu tiên|đại đế|nguyên anh|độ kiếp|linh căn|kiếm tiên|hh3d|hoạt hình 3d/.test(t)) return 'tu-tien-huyen-huyen';
  if (/niên đại|thập niên|197|198|199|thanh niên trí thức|làm giàu/.test(t)) return 'nien-dai-lam-giau';
  if (/xuyên sách|phản diện|nữ phụ|tiếng lòng/.test(t)) return 'xuyen-sach-phan-dien';
  if (/hào môn|tổng tài|ly hôn|thiên kim|ẩn danh/.test(t)) return 'do-thi-hao-mon';
  if (/y thuật|thần y|bác sĩ/.test(t)) return 'than-y-do-thi';
  return 'khac';
}

function normalizeTitleTokens(title) {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['full', 'tron', 'phim', 'review', 'tom', 'tat', 'thuyet', 'minh', 'tap', 'phan', 'moi', 'nhat', 'hay'].includes(w));
}

function jaccardSimilarity(tokensA, tokensB) {
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const w of setA) if (setB.has(w)) inter++;
  return inter / (setA.size + setB.size - inter);
}

function selectTop10(db, existingArticles, windowSize) {
  const recentWindow = db.slice(0, windowSize);
  const candidates = [];

  for (let idx = 0; idx < recentWindow.length; idx++) {
    const s = recentWindow[idx];
    if (!s || !s.slug || existingArticles[s.slug]) continue;

    const fullText = `${s.title || ''} ${s.description || ''}`;
    const lower = fullText.toLowerCase();
    if (JUNK_KEYWORDS.some((kw) => lower.includes(kw))) continue;

    const ep0 = s.episodes?.[0] || {};
    const durSec = parseDurationSeconds(ep0.duration);
    if (durSec < 2400) continue; // Ưu tiên phim dài >= 40 phút

    const cleanTitle = (s.title || '').replace(/\(Full Trọn Bộ[^)]*\)/gi, '').trim();
    if (cleanTitle.length < 25) continue;

    // Điểm đặc sắc: thời lượng dài + độ chi tiết của caption/tiêu đề + độ mới + nhiều tập
    let score = 0;
    score += Math.min(durSec / 1800, 6) * 10; // tối đa 60đ cho phim dài 3h+
    score += Math.min(cleanTitle.length, 280) * 0.25; // tiêu đề/mô tả càng nhiều chi tiết cốt truyện càng cao
    score += Math.max(0, windowSize - idx) * 0.12; // ưu tiên phim mới đăng
    if ((s.totalEpisodes || 1) > 1) score += 12;
    if (/trọn bộ|full/i.test(cleanTitle)) score += 10;
    // Ưu tiên cao cho các bộ Tu Tiên / Huyền Huyễn dài kỳ có tên riêng & số mùa/phần (nhóm kéo 90%+ click từ Google Search & AI Overviews)
    if (/(?:mùa|phần|ss)\s*\d+/i.test(cleanTitle) && /tu tiên|linh căn|tông môn|cửu châu|thiên đạo|chứng đạo|kiếm|tiên|thánh|đế|huyền/i.test(fullText)) {
      score += 28;
    }

    const motif = classifyMotif(fullText);
    const tokens = normalizeTitleTokens(cleanTitle);

    candidates.push({
      rankScore: Math.round(score * 10) / 10,
      slug: s.slug,
      title: s.title,
      channelName: s.channelName,
      duration: ep0.duration,
      totalEpisodes: s.totalEpisodes || s.episodes?.length || 1,
      updatedAt: s.updatedAt,
      motif,
      tokens,
      description: s.description || '',
    });
  }

  candidates.sort((a, b) => b.rankScore - a.rankScore);

  // Chọn Top 10 đảm bảo đa dạng mô-típ (tối đa 2 phim / cùng 1 motif) & không trùng cốt truyện (Jaccard < 0.25)
  const selected = [];
  const motifCounts = {};

  for (const c of candidates) {
    if (selected.length >= 10) break;
    const count = motifCounts[c.motif] || 0;
    if (c.motif !== 'khac' && count >= 2) continue;
    const tooSimilar = selected.some((sel) => jaccardSimilarity(sel.tokens, c.tokens) >= 0.25);
    if (tooSimilar) continue;

    selected.push(c);
    motifCounts[c.motif] = count + 1;
  }

  return selected;
}

function main() {
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
  const existingArticles = fs.existsSync(ARTICLES_PATH)
    ? JSON.parse(fs.readFileSync(ARTICLES_PATH, 'utf-8'))
    : {};

  // Xét nhóm 260 phim mới nạp gần nhất ở đầu danh sách (Newest First), tự mở rộng cửa sổ nếu nhóm đầu đã phủ đủ bài SEO
  let selected = [];
  for (const windowSize of [260, 600, 1200, 2500, db.length]) {
    selected = selectTop10(db, existingArticles, Math.min(windowSize, db.length));
    if (selected.length >= 10 || windowSize >= db.length) break;
  }

  console.log(JSON.stringify(selected.map(({ tokens, ...rest }) => rest), null, 2));
}

main();
