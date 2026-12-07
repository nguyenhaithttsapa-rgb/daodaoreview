import fs from 'fs';
import path from 'path';
import { buildEnrichedSummarySync, countWords, stripTitleNoise } from './lib_summary_enricher.mjs';

const DB_PATH = path.resolve('src/data/database.json');

const PURE_TRASH_PATTERN = new RegExp(
  [
    'bản tin tối',
    'bản tin sáng',
    'bản tin trưa',
    'số xá ứng thiên',
    'chào buổi sáng thứ',
    'đảng viên và nhân dân',
    'sunday service',
    'sunday churc',
    'cop mckeown',
    'temple asokwa',
    'children dedication',
    'greater works crusade',
    'by my spirit',
    'area zonal monthly prayers',
    'worship with us',
    'pháp thoại',
    'vấn đáp phật pháp',
    'lược giảng về pháp',
    'giảng kinh địa tạng',
    'bích tọa đàm',
    'diệu âm diệu ngộ',
    'thích nhật từ',
    'thích đạo thịnh',
    'chùa khai nguyên',
    'chùa giác ngộ',
    'giải clan mẹ thiên hạ',
    'fc pro champions cup',
    'student cup 2026',
    'ea sports fc online',
    'blv pang',
    'tp solar',
    'đèn năng lượng mặt trời',
    'an thư kim cương',
    'ancarat jewelry',
    'xoài shop',
    'thế giới sữa',
    'thegioisua\\.com',
    'kosmen eco',
    'mua tour tặng tour',
    'trợ giá mùa mưa',
    'siêu hội mua sắm cuối năm',
    'sale đôi 10\\.10',
    'sale đôi 11\\.11',
    'chính thức khai trương thế giới sữa',
    'len nhanh loat mau pijama',
    'lên nhanh loạt mẫu pijama',
    'lên tiếp quần áo nữ',
    'tổng kho chuyên cung cấp sỉ lẻ quần áo',
    'shop chuyên cung cấp đồ bộ nữ',
    'shop quần áo nam nữ',
    'trọn bộ ở youtobe nhé',
    'vén tóc chụp tấm ảnh giáng sinh',
    'muốn chọn quà giáng sinh, người thợ nhìn',
    'gần bốn tuần nữa là tiệc giáng sinh',
    'sắm sớm bộ trang sức đi tiệc cưới',
    'nhẫn đi làm: tròn mềm hay vuông gọn',
    'chồng và con chọn quà tặng vợ',
    'gom đồng bộ nhẫn và bông tai',
    'chiếc nhẫn đeo êm tay đi làm',
    'black friday tại ancarat',
    'đúng combo, hợp máy xay',
    'chính thức bắt đầu ngày hôm nay',
    'tìm lại sự cân bằng, giải tỏa căng thẳng và nhận ngay ưu đãi',
    'tin tức bản tin sáng 10/5',
  ].join('|'),
  'i'
);

function main() {
  const raw = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  const isWrapped = !Array.isArray(raw) && Array.isArray(raw.series);
  const list = isWrapped ? raw.series : raw;

  const cleanedList = [];
  let removedCount = 0;
  let titleCleanedCount = 0;
  let enrichedCount = 0;

  for (const s of list) {
    const titleLower = String(s.title || '').toLowerCase();
    const channelLower = String(s.channelName || '').toLowerCase();

    // Remove pure non-movie trash (church, sales, news, esports, Buddhist sermons)
    const isRealDramaWithBadChannel =
      channelLower.includes('cop mckeown') &&
      /(tổng tài|cô dẫn con gái|cô gái kiếp trước|cô gái xuyên không)/i.test(s.title || '');

    if (
      !isRealDramaWithBadChannel &&
      (PURE_TRASH_PATTERN.test(titleLower) ||
        /^(tp solar|tp solar việt nam|an thư kim cương|xoài shop|thế giới sữa|cop mckeown temple|pháp thoại thường chiếu|diệu âm diệu ngộ|thích nhật từ|blv pang|fc online|ea sports|ancarat jewelry|shop quần áo)/i.test(
          channelLower
        ))
    ) {
      removedCount++;
      continue;
    }

    // Fix channelName if bad channel leaked onto a real drama
    if (isRealDramaWithBadChannel) {
      s.channelName = 'Đao Đao Review';
      s.title = String(s.title || '').replace(/\|\s*COP McKeown Temple[^|(]*/gi, '| Đao Đao Review');
    }

    // Strip any inline Shopee pajama/cosmetic promo appended inside real movie titles
    const nextTitle = String(s.title || '')
      .replace(/\[SET ĐỒ NGỦ\][\s\S]*?(?=\s*\||\(Full|$)/gi, '')
      .replace(/\bBộ\s+(?:Đồ\s+Ngủ|pijama)[\s\S]*?(?=\s*\||\(Full|$)/gi, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (nextTitle !== s.title) {
      s.title = nextTitle;
      titleCleanedCount++;
    }

    // Re-enrich description cleanly at sentence boundaries to 100-200 words
    const existingRaw = s.description || '';
    const isPrevGenerated = /^(?:Bộ phim "|Trong "|Nếu bạn yêu thích dòng phim tóm tắt|")/.test(existingRaw);
    const cleanSourceDesc = isPrevGenerated ? '' : stripTitleNoise(existingRaw);
    s.description = buildEnrichedSummarySync({
      title: s.title,
      rawDescription: cleanSourceDesc,
      channelName: s.channelName,
      categories: s.categories || s.genres || [],
      duration: s.episodes?.[0]?.duration || '',
      totalEpisodes: s.episodes?.length || s.totalEpisodes || 1,
      slug: s.slug,
    });
    delete s._enrichedSummaryV2;
    enrichedCount++;

    cleanedList.push(s);
  }

  const outData = isWrapped ? { ...raw, series: cleanedList } : cleanedList;
  fs.writeFileSync(DB_PATH, JSON.stringify(outData, null, 2), 'utf8');

  const wcAll = cleanedList.map((x) => countWords(x.description || ''));
  const under95 = wcAll.filter((w) => w < 95).length;
  const in100_200 = wcAll.filter((w) => w >= 100 && w <= 210).length;

  console.log(
    JSON.stringify(
      {
        before: list.length,
        removedTrash: removedCount,
        after: cleanedList.length,
        titleCleanedCount,
        enrichedCount,
        under95WordsRemaining: under95,
        in100To200Words: in100_200,
      },
      null,
      2
    )
  );
}

main();
