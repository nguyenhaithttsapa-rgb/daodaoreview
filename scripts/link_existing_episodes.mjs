import fs from 'fs';
import path from 'path';

const DB_PATH = path.resolve('src/data/database.json');

const INVALID_BASE_NAMES = new Set([
  'full', 'review', 'phim', 'tron bo', 'tom tat', 'phim hay', 'phim ngan',
  ' tap', 'tap 1', 'tap 2', 'tap 3', 'phan 1', 'phan 2', 'mua 1', 'mua 2',
  'mua 3', 'mua 4', 'mua 5', 'full phim', 'review phim', 'hoat hinh 3d',
  'phim hay tron bo', 'thuyet minh', 'vietsub'
]);

function safeWriteJson(filePath, data, maxRetries = 5, retryDelay = 300) {
  const content = JSON.stringify(data, null, 2);
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      fs.writeFileSync(filePath, content, 'utf8');
      return true;
    } catch (err) {
      if (attempt === maxRetries) {
        console.error(`⚠️ safeWriteJson error on ${filePath}: ${err.message}`);
        return false;
      }
      const waitMs = retryDelay * attempt;
      const start = Date.now();
      while (Date.now() - start < waitMs) {}
    }
  }
  return false;
}

function cleanAffiliateSpam(str) {
  if (!str) return '';
  return str
    .replace(/\r?\n/g, ' ')
    .replace(/--+[\s\S]*?(?=\||\(Full|$)/gi, ' ')
    .replace(/Đây có thể không phải sản phẩm bạn cần[\s\S]*?(?=\||\(Full|$)/gi, ' ')
    .replace(/Tình tiết và nội dung phim là hư cấu[\s\S]*?(?=\||\(Full|$)/gi, ' ')
    .replace(/Nội dung, kịch bản, tình tiết trong phim không có thật[\s\S]*?(?=\||\(Full|$)/gi, ' ')
    .replace(/Video được tạo bằng AI với mục đích giải trí[\s\S]*?(?=\||\(Full|$)/gi, ' ')
    .replace(/Nhân vật, hình ảnh và tình tiết đều hư cấu[\s\S]*?(?=\||\(Full|$)/gi, ' ')
    .replace(/\[TRỌN BỘ PHIM FULL HD THUYẾT MINH\]\s*Phim hay mỗi ngày cho mọi nhà\s*XEM TẠI:?[^:]*-\s*Tiêu đề:\s*/gi, '')
    .replace(/Khăn giấy rút[^-|]*-\s*(Tiêu đề:)?/gi, '')
    .replace(/Túi đựng rác[^-|]*/gi, '')
    .replace(/Đến mùa muỗi rồi[\s\S]*?(?=\||\(Full|$)/gi, ' ')
    .replace(/Nhà hết giấy ăn[\s\S]*?(?=\||\(Full|$)/gi, ' ')
    .replace(/-\s*Phù hợp\s*\d+\+?/gi, '')
    .replace(/Trợ thủ đắc lực làm việc nhà.*?(?=\||\(Full|$)/gi, ' ')
    .replace(/Trợ thủ đặc lực làm việc nhà.*?(?=\||\(Full|$)/gi, ' ')
    .replace(/Cây chà sàn 3 trong 1.*?(?=\||\(Full|$)/gi, ' ')
    .replace(/Cây lau nhà tự vắt 2 ngăn/gi, ' ')
    .replace(/Kệ Để Đồ Nhà Bếp\s*/gi, '')
    .replace(/^.*?Xem Full Tại Đây\s*:\s*/gi, '')
    .replace(/Quý vị đi ngang cho em xin 1 lượt click Shopee.*?(?=\||\(Full|$)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractStrictSeriesInfo(title) {
  if (!title) return null;
  let t = cleanAffiliateSpam(title)
    .replace(/\(Full Trọn Bộ[^)]*\)/gi, '')
    .replace(/\(Nội dung giải trí[^)]*\)/gi, '')
    .replace(/\|[^|]+$/g, '')
    .replace(/^\s*\[[^\]]+\]\s*/g, '')
    .replace(/^[🔥🎬📺💥⚡✨\s*]+/u, '')
    .replace(/[*_~`]+/g, '')
    .trim();

  // Mẫu 1: "Mùa 1 - Mùa 3 | Tiên Nhãn ..." hoặc "Mùa 19 | Thái Huyền Thai Châu Truyện ..."
  const prefixSeasonMatch = t.match(/^(?:Mùa|Phần|Tập|Part|Ep)\s*(\d+)(?:\s*[-+–]\s*(?:Mùa|Phần|Tập|P)?\s*\d+)?(?:\s*\([^)]*\))?\s*\|\s*([^|(:\n]{6,60})/i);
  if (prefixSeasonMatch) {
    const partNum = parseInt(prefixSeasonMatch[1], 10);
    let base = prefixSeasonMatch[2].trim();
    // Cắt phần mô tả dài phía sau nếu chỉ có 1 dòng không dấu chấm
    const words = base.split(/\s+/);
    if (words.length > 8) {
      base = words.slice(0, 6).join(' ');
    }
    const baseKey = base.toLowerCase();
    if (base.length >= 6 && !INVALID_BASE_NAMES.has(baseKey) && !/^(mùa|phần|tập)\s*\d+/i.test(base)) {
      return { baseKey, baseName: base, partNum };
    }
  }

  // Mẫu 2: "Vạn Yêu Đồ Lục Truyện - Trọn Bộ Mùa 7 ..." hoặc "TIỂU SƯ MUỘI ... - MÙA 2 ep1"
  const suffixSeasonMatch = t.match(/^([^|(\n]{6,60}?)\s*[-–—:|]\s*(?:Trọn Bộ\s*)?(?:Mùa|Phần|Tập|Part|Ep|P)\s*(\d+)/i);
  if (suffixSeasonMatch) {
    let base = suffixSeasonMatch[1]
      .replace(/^(?:FULL\s+|REVIEW\s+|PHIM\s+)/i, '')
      .trim();
    const partNum = parseInt(suffixSeasonMatch[2], 10);
    const baseKey = base.toLowerCase();
    if (
      base.length >= 6 &&
      base.length <= 55 &&
      !INVALID_BASE_NAMES.has(baseKey) &&
      !/^(?:mùa|phần|tập|part|ep|p)\s*\d+/i.test(base)
    ) {
      return { baseKey, baseName: base, partNum };
    }
  }

  return null;
}

function main() {
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  console.log(`Initial DB series count: ${db.length}`);

  // 1. Lọc bỏ video phi phim & làm sạch affiliate spam, khôi phục mỗi mục về đúng tập gốc của chính nó trước khi gom nhóm chuẩn
  const cleanedDb = [];
  for (const s of db) {
    const lower = (s.title || '').toLowerCase();
    if (
      lower.includes('lễ đăng điện') ||
      lower.includes('cầu siêu cố đạo hữu') ||
      lower.includes('thi công xây dựng trọn gói') ||
      lower.includes('thiết kế kiến trúc & thi công')
    ) {
      continue;
    }

    s.title = cleanAffiliateSpam(s.title);
    s.description = cleanAffiliateSpam(s.description);

    // BẢO TOÀN TUYỆT ĐỐI các bộ phim nhiều tập từ Web Admin, YouTube hoặc đã gắn Server dự phòng (series-yt-*, series-2am-*, series-<timestamp>, hoặc có tập ep-yt-*)!
    const isLegacyFbLongEntry = Boolean(s.id && s.id.startsWith('series-long-'));
    const hasCuratedOrYoutubeEpisodes =
      !isLegacyFbLongEntry ||
      (Array.isArray(s.episodes) &&
        s.episodes.some(
          (ep) =>
            ep?.platform === 'youtube' ||
            String(ep?.id || '').startsWith('ep-yt-') ||
            String(ep?.embedUrl || '').includes('youtube.com/embed/')
        ));

    if (!hasCuratedOrYoutubeEpisodes) {
      const ownVid = (s.id || '').replace('series-long-', '').replace(/_/g, '');
      const safeIdSuffix = ownVid.replace(/(\d{8})(?=\d)/g, '$1_');
      s.id = `series-long-${safeIdSuffix}`;
      if (s.thumbnail && s.thumbnail.startsWith('/thumbnails/')) {
        s.thumbnail = `/api/thumbnail/${ownVid}`;
        s.coverImage = `/api/thumbnail/${ownVid}`;
      }
      let ownEp = (s.episodes || []).find(
        (ep) =>
          (ep.id && ep.id.replace(/_/g, '').includes(ownVid)) ||
          (ep.originalUrl && ep.originalUrl.includes(ownVid))
      );
      if (!ownEp && s.episodes && s.episodes.length > 0) {
        ownEp = s.episodes[0];
      }
      if (ownEp) {
        if (ownEp.thumbnail && ownEp.thumbnail.startsWith('/thumbnails/')) {
          ownEp.thumbnail = `/api/thumbnail/${ownVid}`;
        }
        ownEp = {
          ...ownEp,
          id: `ep-long-${safeIdSuffix}`,
          seriesId: s.id,
          partNumber: 1,
          title: s.title,
        };
        s.episodes = [ownEp];
        s.totalEpisodes = 1;
      }
    } else if (Array.isArray(s.episodes)) {
      s.totalEpisodes = s.episodes.length;
    }
    cleanedDb.push(s);
  }

  // 2. Gom nhóm chính xác tuyệt đối các tập thuộc cùng 1 bộ phim
  const groups = new Map();
  for (const s of cleanedDb) {
    const info = extractStrictSeriesInfo(s.title);
    if (info && info.baseKey) {
      if (!groups.has(info.baseKey)) {
        groups.set(info.baseKey, []);
      }
      groups.get(info.baseKey).push({ series: s, partNum: info.partNum, baseName: info.baseName });
    }
  }

  let linkedSeriesCount = 0;
  for (const [baseKey, items] of groups.entries()) {
    if (items.length > 1) {
      items.sort((a, b) => a.partNum - b.partNum);
      const combinedEpisodes = [];
      const seenUrls = new Set();
      items.forEach((item, idx) => {
        const ep0 = item.series.episodes && item.series.episodes[0];
        if (ep0 && !seenUrls.has(ep0.originalUrl)) {
          seenUrls.add(ep0.originalUrl);
          combinedEpisodes.push({
            ...ep0,
            partNumber: idx + 1
          });
        }
      });

      if (combinedEpisodes.length > 1) {
        for (const item of items) {
          item.series.episodes = combinedEpisodes.map(ep => ({
            ...ep,
            seriesId: item.series.id
          }));
          item.series.totalEpisodes = combinedEpisodes.length;
        }
        linkedSeriesCount++;
      }
    }
  }

  safeWriteJson(DB_PATH, cleanedDb);
  console.log(`✅ Đã chuẩn hóa và liên kết chính xác ${linkedSeriesCount} bộ phim nhiều tập! Tổng số phim trong CSDL: ${cleanedDb.length}`);
}

main();
