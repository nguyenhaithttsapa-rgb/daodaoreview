import fs from 'fs';
import path from 'path';

const DRY_RUN = process.argv.includes('--dry-run');
const DB_PATH = path.resolve('src/data/database.json');
const SEO_PATH = path.resolve('src/data/seo_articles.json');
const WATCHLIST_PATH = path.resolve('src/data/priority_watchlist.json');

export const NEWLY_PURGED_JUNK_SLUGS = new Set([
  'quan-ly-wifi-tu-xa-gia-re-tang-toc-wifi-tenda-ac1200-ac5-bang-tang-kep-3779',
  'bo-tong-do-cat-toc-cao-cap-jichen-jc-0817-tang-kem-7-mon-hoac-9-mon-1--5611',
  'may-phun-son-pt-795-nhieu-anh-em-nganh-son-co-inbox-cho-anh-hung-phat--1329',
  'xem-tron-bo-tap-mp4-hope-quinn-full-tron-bo-1-12-43-4017',
  'xem-tron-bo-tap-mp4-hope-quinn-full-tron-bo-1-12-43-9757',
  'xem-tron-bo-tap-mp4-jackie-west-full-tron-bo-1-12-43-8442',
  'xem-tron-bo-tap-mp4-jeremiah-bates-full-tron-bo-1-12-43-1805',
  'xem-tron-bo-tap-mp4-garrett-malone-full-tron-bo-1-12-43-3006',
  'xem-tron-bo-tap-mp4-eileen-rios-full-tron-bo-1-12-43-8432',
  'xem-tron-bo-tap-mp4-action-reviews-guild-full-tron-bo-1-12-43-4378',
  'xem-tron-bo-tap-mp4-eva-jacobs-full-tron-bo-1-12-43-8619',
  'xem-tron-bo-tap-mp4-juanita-mcbride-full-tron-bo-1-12-43-2458',
]);

export function repairMathUnicodeMojibake(str = '') {
  if (!str) return '';
  let out = '';
  for (const ch of Array.from(String(str))) {
    const cp = ch.codePointAt(0);
    if (cp >= 0xd400 && cp <= 0xd7ff) {
      const candidate = String.fromCodePoint(cp + 0x10000).normalize('NFKC');
      if (/^[A-Za-z0-9]$/.test(candidate)) {
        out += candidate;
        continue;
      }
    }
    out += ch;
  }
  return out.normalize('NFKC').normalize('NFC');
}

function decodeHtmlEntities(str = '') {
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function removeAccents(str = '') {
  return repairMathUnicodeMojibake(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSourceInfo(series) {
  const ep = series?.episodes?.[0];
  if (!ep) return { platform: null, url: null };
  if (ep.originalUrl && ep.originalUrl.includes('facebook.com')) {
    return { platform: 'facebook', url: ep.originalUrl };
  }
  if (ep.embedUrl && ep.embedUrl.includes('facebook.com/plugins/video.php')) {
    try {
      const href = new URL(ep.embedUrl).searchParams.get('href');
      if (href) return { platform: 'facebook', url: href };
    } catch {}
  }
  if (ep.embedUrl && ep.embedUrl.includes('youtube.com/embed/')) {
    const m = ep.embedUrl.match(/youtube\.com\/embed\/([A-Za-z0-9_-]{11})/);
    if (m) return { platform: 'youtube', url: `https://www.youtube.com/watch?v=${m[1]}` };
  }
  return { platform: null, url: null };
}

async function fetchOriginalVideoMetadata(src) {
  if (!src?.url) return null;
  try {
    if (src.platform === 'youtube') {
      const r = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(src.url)}&format=json`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!r.ok) return null;
      const data = await r.json();
      return repairMathUnicodeMojibake(data?.title || '');
    }
    const res = await fetch(src.url, {
      headers: {
        'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
        'Accept-Language': 'vi-VN,vi;q=0.9',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const ogDesc =
      (html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']+)["']/i) || [])[1] ||
      (html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i) || [])[1] ||
      '';
    const ogTitle =
      (html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i) || [])[1] || '';
    const pageTitle = (html.match(/<title[^>]*>([^<]+)<\/title>/i) || [])[1] || '';
    return repairMathUnicodeMojibake(decodeHtmlEntities(`${ogDesc}\n${ogTitle}\n${pageTitle}`)).trim() || null;
  } catch {
    return null;
  }
}

// Note: \b\d+(?:\.\d+)?g\b requires NO space before 'g' (e.g. 14g, 5.5g) so "3 gác" never false-matches!
export const PRODUCT_SPAM_REGEX =
  /(\b\d+(?:\.\d+)?\s*(?:ml|gr|oz)\b|\b\d+(?:\.\d+)?g\b|spf\s*\d+|\b(?:combo\s+\d+|mua\s+\d+\s+tặng\s+\d+|topgia|bao\s+lì\s+xì|nước\s+rửa\s+chén|chocolate\s+hòa\s+tan|aik\s+cheong|nước\s+xả\s+vải|bảng\s+phấn\s+mắt|phấn\s+(?:nước|phủ|má|nền)|má\s+hồng\s+(?:kem|hiệu\s+ứng)|highlight\s+dạng\s+thỏi|gel\s+kẻ\s+mắt|son\s+(?:bóng|tint|kem|thỏi|dưỡng|lì|môi\s+hai\s+đầu)|cushion|sữa\s+rửa\s+mặt|dung\s+dịch\s+làm\s+sạch|tẩy\s+trang\s+công\s+nghệ\s+micellar|kem\s+(?:chống\s*nắng|dưỡng|nền|blush|đánh\s+răng|che\s+khuyết\s+điểm)|che\s+khuyết\s+điểm\s+cover\s+up|bộ\s+kem\s+pdrn|tinh\s+chất\s+(?:anua|cosrx|skin1004|dưỡng\s+trắng)|serum\s+(?:peach|vitamin\s+c|b3|35ml|tăng\s+cường|hỗ\s+trợ|phục\s+hồi|dưỡng\s+sáng)|sivel\s+serum|xịt\s+dưỡng\s+căng\s+bóng|tinh\s+dầu\s+refill|dầu\s+xả\s+giúp\s+tăng|dầu\s+gội\s+(?:royal\s+men|romano)|khăn\s+ướt\s+cao\s+cấp|giấy\s+mini\s+tiểu\s+hạ|thùng\s+24\s+hộp\s+sữa\s+hạt|set\s+5\s+gói\s+mì\s+tươi|set\s+(?:váy\s+ngủ|đồ\s+ngủ|áo\s+dài|áo\s+dệt\s+kim|áo\s+thun|mỹ\s+phẩm)|bộ\s+quà\s+tặng\s+trang\s+điểm|váy\s+ngủ\s+(?:ren\s+lụa|xuyên\s+thấu|2\s+dây)|chân\s+váy\s+(?:xếp\s+ly|nhung)|áo\s+(?:khoác\s+(?:len|trekking|dạ)|dài\s+tết|thun\s+nữ|cardigan\s+nữ)|\[màu\s+mới\]|tai\s+nghe\s+ai\s+thông\s+minh|đệm\s+massage|cặp\s+đèn\s+thờ|túi\s+xách\s+nữ|flower\s+knows|muzigae\s+mansion|joocyee|wakemake|cheeryep|arencia|aqualabel|shiseido|tfit|3ce\s+(?:glazy|mịn\s+lì)|bbia\s+glow|srm\s+svr|sữa\s+rửa\s+mặt\s+svr|torriden|pdrn\s+ampoule|kérastase|kerastase|nars\s+light|tonymoly|mistine|bioderma|judydoll|anua\s+pdrn|cosrx|skin1004|integrate\s+son|e\.l\.f\s+camo|có\s+video\s+test\s+form|mình\s+để\s+link\s+đây)\b)/i;

const CANONICAL_FRANCHISE_RULES = [
  {
    name: 'Lưu Ly Kiếm Tông: Vô Linh Chứng Đạo',
    match: /(?:lưu\s+ly\s+kiếm\s+tông|vô\s+linh\s+chứng\s+đạo|ai\s+(?:bảo|nói)\s+không\s+có\s+linh\s+căn\s+không\s+thể\s+tu\s+tiên)/i,
    onlyIfMissing: /lưu\s+ly\s+kiếm\s+tông/i,
  },
  {
    name: 'Đại Càn Độc Sĩ: Thiên Cổ Đệ Tam Dương Mưu',
    match: /(?:đại\s+càn\s+độc\s+sĩ|thiên\s+cổ\s+đệ\s+tam\s+dương\s+mưu)/i,
    onlyIfMissing: /đại\s+càn\s+độc\s+sĩ/i,
  },
  {
    name: 'Mang Vũ Khí Hiện Đại Vào Thời Tống',
    match: /(?:cầm\s+súng\s+xuyên\s+không\s+về\s+(?:triều|thời\s+đại\s+nhà)\s+tống|mang\s+(?:theo\s+)?(?:khẩu\s+súng|vũ\s+khí).*nhà\s+tống|đội\s+đặc\s+nhiệm\s+xuyên\s+không\s+về\s+đại\s+tống)/i,
    onlyIfMissing: /mang\s+vũ\s+khí\s+hiện\s+đại\s+vào\s+thời\s+tống/i,
  },
  {
    name: 'Phò Mã Trấn Quốc',
    match: /(?:phò\s+mã\s+trấn\s+quốc|quý\s+bình\s+an.*\b(?:phò\s+mã|trấn\s+quốc|công\s+chúa))/i,
    onlyIfMissing: /phò\s+mã\s+trấn\s+quốc/i,
  },
  {
    name: 'Như Như Xuống Núi',
    match: /(?:như\s+như\s+xuống\s+núi|vân\s+như\s+như.*6\s+tuổi)/i,
    onlyIfMissing: /như\s+như\s+xuống\s+núi/i,
  },
  {
    name: 'Vô Địch Tiêu Sư',
    match: /(?:vô\s+địch\s+tiêu\s+sư|khai\s+cục\s+hộ\s+tống\s+diệt\s+thế\s+đế\s+nữ)/i,
    onlyIfMissing: /vô\s+địch\s+tiêu\s+sư/i,
  },
  {
    name: 'Cấm Địa Huyền Bí: Đao Thần Xuất Sơn',
    match: /(?:cấm\s+địa\s+huyền\s+bí.*đao\s+thần\s+xuất\s+sơn)/i,
    onlyIfMissing: /cấm\s+địa\s+huyền\s+bí/i,
  },
];

function isBoilerplateOnlyLine(line) {
  const clean = line
    .replace(/^[\u{1F300}-\u{1FAFF}\u{25A0}-\u{27BF}\u{FE00}-\u{FE0F}\s▶️👉💥🎬🌹🔥💕]+/gu, '')
    .replace(/[:|\-–=>\s]+$/g, '')
    .trim();
  if (clean.length < 8) return true;
  return /^(?:\d[\d.,KMBkmb]*\s*(?:lượt\s*(?:xem|thích|chia\s*sẻ)|cảm\s*xúc|views?|likes?|reactions?).*|tab\s+video\s+là\s+nơi\s+để\s+cùng\s+thưởng\s+thức.*|facebook|watch|reels?|trọn\s+bộ|full\s+bộ|bản\s+full|full\s+trọn\s+bộ|xem\s+(?:hết\s+ở\s+đây|full(?:\s+tại(?:\s+đây)?)?|tiếp|trọn\s+bộ(?:\s+tập)?)|review\s+phim\s+hay\s+trọn\s+bộ(?:\s+vietsub)?(?:\s+mới\s+nhất\s*\d{4})?|ủng\s+hộ\s*\d*\s*lượt\s*click.*|đủ\s+điều\s+kiện\s+nhận.*|mọi\s+người\s+vào\s+nhóm.*|em\s+mới\s+bán\s+hàng.*)$/i.test(
    clean
  );
}

function extractBestMovieLineFromCaption(caption) {
  if (!caption) return null;
  const lines = caption
    .split(/\r?\n/)
    .map((l) =>
      l
        .replace(/https?:\/\/\S+/gi, ' ')
        .replace(/(?:^|\s)#[\p{L}\p{N}_]+/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter((l) => l.length >= 6);

  for (const line of lines) {
    if (isBoilerplateOnlyLine(line)) continue;
    if (PRODUCT_SPAM_REGEX.test(line)) {
      const beforeProd = line.split(
        /\s*(?:\.mp4\s*[-–]?|\bThùng\s+\d+\s+hộp|\bCombo\s+\d+|\bDầu\s+gội\s+(?:Royal|Romano)|\[\s*MỚI\s*\]\s*Kem\s+đánh\s+răng|\[\s*MÀU\s+MỚI\s*\]\s*Áo|\bSet\s+(?:váy\s+ngủ|đồ\s+ngủ|áo\s+dệt\s+kim)|\bVáy\s+ngủ\s+ren\s+lụa)/i
      )[0];
      if (
        beforeProd &&
        beforeProd.trim().length >= 10 &&
        !PRODUCT_SPAM_REGEX.test(beforeProd) &&
        !isBoilerplateOnlyLine(beforeProd)
      ) {
        return beforeProd.trim();
      }
      const afterPart = line.match(/\b((?:Mùa|Phần|Tập)\s*\d+(?:\s+END)?\s*[:|\-–]\s*.{10,})/i);
      if (afterPart && !PRODUCT_SPAM_REGEX.test(afterPart[1])) return afterPart[1];
      continue;
    }
    return line;
  }
  return null;
}

function fixVietnameseCensorshipHyphens(text) {
  return text
    .replace(/\bm-ù\b/gi, (m) => (m[0] === 'M' ? 'Mù' : 'mù'))
    .replace(/\bc-h-ế-t\b|\bch-ết\b/gi, (m) => (m[0] === 'C' ? 'Chết' : 'chết'))
    .replace(/\bg-i-ế-t\b|\bgi-ết\b/gi, (m) => (m[0] === 'G' ? 'Giết' : 'giết'))
    .replace(/\bđ-ộ-c\b/gi, (m) => (m[0] === 'Đ' ? 'Độc' : 'độc'))
    .replace(/\bs-á-t\b/gi, (m) => (m[0] === 'S' ? 'Sát' : 'sát'))
    .replace(/\bh-ạ-i\b/gi, (m) => (m[0] === 'H' ? 'Hại' : 'hại'));
}

function toSmartTitleCase(text) {
  const letters = text.replace(/[^a-zA-ZÀ-ỹ]/g, '');
  if (letters.length < 16) return text;
  const upperLetters = letters.replace(
    /[^A-ZÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/g,
    ''
  );
  if (upperLetters.length / letters.length > 0.68) {
    return text
      .toLowerCase()
      .replace(/(^|[\s\-–—:|("“«\[])(\p{L})/gu, (_, sep, ch) => `${sep}${ch.toUpperCase()}`)
      .replace(/\b(3d|ai|ceo|vip|sss|ss\d+|hd|2d|4k|tv|end)\b/gi, (m) => m.toUpperCase());
  }
  return text;
}

function hasSeoTitleDefect(rawTitle) {
  if (!rawTitle) return true;
  if (/[\uD400-\uD7FF\u{1D400}-\u{1D7FF}]/u.test(rawTitle)) return true;
  const dec = repairMathUnicodeMojibake(rawTitle);
  if (PRODUCT_SPAM_REGEX.test(dec)) return true;
  if (/\.mp4\b/i.test(dec)) return true;
  if (/\b(?:m-ù|ch-ết|c-h-ế-t|gi-ết|g-i-ế-t)\b/i.test(dec)) return true;
  if (/\(Full\s+Trọn\s+Bộ\s+[\d:]+$/i.test(dec.trim())) return true;
  if (
    /^\s*(?:\[\s*(?:\d+\+|FULL|TRỌN\s+BỘ[^\]]*|MỚI|HD|VIETSUB)\s*\]|《\s*TRỌN\s+BỘ\s*》|FULL\s+TRỌN\s+BỘ|\d[\d.,KMBkmb]*\s*(?:lượt\s*xem|views?|cảm\s*xúc)|Phim\s+Hay\s+Trọn\s+Bộ|Review\s+Phim|Nghe\s+truyen\s+hay|Nghe\s+truyện\s+hay|Bản\s+Full\s*[:|-]|Full\s+Bộ\s*[:|-]|Full\s*:\s*|FULL\s+[A-ZÀ-Ỹ]|Trọn\s+Bộ\s*[:|-]|Xem\s+(?:Full|Ngay|Tiếp|Hết|TẠI)|Siêu\s+Phẩm\s*(?:Tiên\s+Hiệp|Hoạt\s+Hình)?\s*[:–—|-]|▶️)/iu.test(
      dec
    )
  ) {
    return true;
  }
  if (/,\s*phim\s+thuyết\s+minh\s+mới\s+nhất/i.test(dec)) return true;
  if (
    /\b(?:link\s+truyện\s+chữ|link\s+youtube|link\s+nghe\s+full|truyện\s+chữ\s*:\s*youtube|mô\s+tả\s+phim\s+tại|xem\s+full\s+tại|cảm\s+ơn\s+mọi\s+người\s+đã)/i.test(
      dec
    )
  ) {
    return true;
  }
  const withoutFullSuffix = dec.replace(/\s*\(\s*Full\s+Trọn\s+Bộ[^)]*\)?\s*$/i, '').trim();
  const pipeParts = withoutFullSuffix.split(/\s*\|\s*/);
  if (pipeParts.length > 1) {
    const lastSeg = pipeParts[pipeParts.length - 1].trim();
    if (!/^(?:Mùa|Phần|Tập|Part|SS)\s*\d+/i.test(lastSeg) && lastSeg.split(/\s+/).length <= 6) {
      return true;
    }
  }
  const letters = withoutFullSuffix.replace(/[^a-zA-ZÀ-ỹ]/g, '');
  const uppers = letters.replace(
    /[^A-ZÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/g,
    ''
  );
  if (letters.length >= 20 && uppers.length / letters.length > 0.68) return true;
  if (withoutFullSuffix.length > 118) return true;

  for (const rule of CANONICAL_FRANCHISE_RULES) {
    if (rule.match.test(withoutFullSuffix) && !rule.onlyIfMissing.test(withoutFullSuffix)) {
      return true;
    }
  }

  return false;
}

export function buildStandardSeoTitle(rawInput, originalDurationSuffix = '') {
  let t = repairMathUnicodeMojibake(rawInput)
    .replace(/[\uE000-\uF8FF\uFFFD]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{25A0}-\u{27BF}\u{FE00}-\u{FE0F}]/gu, ' ')
    .replace(/\*\*|__/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/(?:^|\s)#[\p{L}\p{N}_]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  t = fixVietnameseCensorshipHyphens(t);

  const durMatch =
    t.match(/\(\s*Full\s+Trọn\s+Bộ(?:\s+([\d:]+))?\s*\)?/i) ||
    originalDurationSuffix.match(/\(\s*Full\s+Trọn\s+Bộ(?:\s+([\d:]+))?\s*\)?/i);
  const cleanSuffix = durMatch
    ? durMatch[1] && /^\d+:\d{2}(?::\d{2})?$/.test(durMatch[1])
      ? `(Full Trọn Bộ ${durMatch[1]})`
      : '(Full Trọn Bộ)'
    : '';

  t = t
    .replace(/\(\s*Full\s+Trọn\s+Bộ[^)]*\)?/gi, ' ')
    .replace(/\(\s*Nội\s+dung\s+giải\s+trí\s+hư\s+cấu[^)]*\)?/gi, ' ')
    .replace(/\(\s*Có\s+video\s+test\s+form[^)]*\)?/gi, ' ')
    .replace(/《\s*(?:TRỌN\s+BỘ|FULL|PHIM\s+HAY)\s*》/gi, ' ')
    .replace(/(?:\s+\d+_\d+)?\.mp4(?:\s+Bộ)?\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Extract explicit "BẢN DỊCH Phim <Tên Phim> Bộ phim kể..." pattern (e.g. "FULL TRỌN BỘ - (Thần bếp nhí...) BẢN DỊCH Phim THẦN BẾP NHÍ Bộ phim kể...")
  const banDichMatch = t.match(/BẢN\s+DỊCH\s+Phim\s+([A-ZÀ-Ỹ0-9\s:]{4,45}?)(?:\s+Bộ\s+phim\s+kể|\s*\||$)/iu);
  if (banDichMatch) {
    t = banDichMatch[1].trim();
  }

  // Preserve Part/Season inside leading brackets `[TRỌN BỘ PHẦN 11]` before stripping `[TRỌN BỘ]`
  t = t.replace(
    /^\[\s*(?:FULL|TRỌN\s+BỘ|BẢN\s+FULL)\s+((?:PHẦN|MÙA|TẬP)\s*\d+(?:\s*[-–+]\s*\d+)?)\s*\]\s*/i,
    '$1: '
  );

  // Strip age tags & view counts
  t = t
    .replace(/^\s*\[\s*\d+\+\s*\]\s*/g, '')
    .replace(
      /^\d[\d.,KMBkmb]*\s*(?:lượt\s*(?:xem|chia sẻ|thích)|views?|likes?|cảm xúc|reactions?)(?:\s*[·•|\-]\s*\d[\d.,KMBkmb]*\s*(?:lượt\s*(?:xem|chia sẻ|thích)|views?|likes?|cảm xúc|reactions?))*\s*[|·•\-:]*\s*/i,
      ''
    );

  // Strip Shopee / Cosmetic / FMCG lead blocks before plot starter
  const plotStarterLookahead =
    '(?=\\[\\s*(?:Mùa|Phần|Tập|\\d+\\s*H)|(?:Mùa|Phần|Tập)\\s*\\d+(?:\\s+END)?\\s*[:|\\-–]|Xuyên\\s+(?:Về|Không|Sách|Vào|Qua|Đến|Thành)|Trùng\\s+Sinh|Trọng\\s+Sinh|Tái\\s+Sinh|Sống\\s+Lại|Kiếp\\s+Trước|Cha\\s+Mẹ\\s+Hạ\\s+Thuốc|Nữ\\s+Ma\\s+Đầu|Chú\\s+Chó\\s+Đầu\\s+Thai|Thanh\\s+Vân\\s+Tông|Mẹ\\s+Kế\\s+Chiếm\\s+Đoạt|Cô\\s+(?:Gái|Bé|Vợ|Nàng|Con)|Chàng\\s+Trai|Hai\\s+Cô\\s+Gái|Từ\\s+Một|Bị\\s+(?:Ép|Gia|Hãm|Đuổi|Bạn|Cả|Cổ)|Vừa\\s+Xuyên|Thập\\s+Niên|Cầm\\s+Súng|Nhặt\\s+Được|Tổng\\s+Tài)';
  const shopeeLeadRegex = new RegExp(
    `^(?:(?:Xem\\s+(?:Tiếp|hết\\s+ở\\s+đây|Full\\s+Tại)|Full\\s*bộ|Bản\\s*full|Trọn\\s*bộ|\\[\\s*(?:Mới|Arencia|\\d+ml|Torriden[^\\]]*|MUA\\s+30[^\\]]*)\\s*\\])\\s*(?:=>|[:|\\-–])?\\s*)*(?:Bảng\\s+phấn\\s+mắt|Phấn\\s+(?:má|nước|phủ|nền)|Má\\s+hồng\\s+(?:kem|hiệu\\s+ứng)|Sản\\s+phẩm\\s+(?:chính\\s+hãng|highlight)|TONYMOLY|Dung\\s+dịch\\s+làm\\s+sạch|Khăn\\s+Ướt\\s+Cao\\s+Cấp|Tinh\\s+chất\\s+(?:Anua|Cosrx|Skin1004)|INTEGRATE\\s+Son|Serum\\s+(?:Peach|B3|Vitamin)|Sivel\\s+Serum|Bộ\\s+(?:kem\\s+PDRN|quà\\s+tặng\\s+trang\\s+điểm)|Dầu\\s+xả\\s+giúp|Che\\s+Khuyết\\s+Điểm|Kem\\s+Che\\s+Khuyết\\s+Điểm|AQUALABEL|Sữa\\s+rửa\\s+mặt|Xịt\\s+dưỡng|Tinh\\s+Dầu\\s+Refill|Son\\s+(?:bóng|tint|kem|thỏi|dưỡng|môi)|Set\\s+(?:5\\s+Gói\\s+Mì|áo\\s+dài|áo\\s+dệt\\s+kim|áo\\s+thun|váy\\s+ngủ|đồ\\s+ngủ)|Váy\\s+ngủ\\s+(?:ren\\s+lụa|xuyên\\s+thấu|2\\s+dây)|Chân\\s+váy\\s+(?:xếp\\s+ly|nhung)?|Áo\\s+(?:khoác\\s+(?:len(?:\\s+nữ)?|trekking|dạ)|dài\\s+tết(?:\\s+\\d{4})?|thun\\s+nữ)|Tai\\s+nghe\\s+AI\\s+thông\\s+minh)[\\s\\S]{0,145}?${plotStarterLookahead}`,
    'i'
  );
  t = t.replace(shopeeLeadRegex, '').trim();

  // Strip trailing or mid-string Shopee / FMCG ads
  t = t
    .replace(/\.\s*Thùng\s+24\s+hộp\s+Sữa\s+hạt[^|()]*/gi, ' ')
    .replace(/\s+Dầu\s+gội\s+(?:Royal\s+Men|Romano)[\s\S]*$/gi, ' ')
    .replace(/\s*[-–]?\s*\[\s*MỚI\s*\]\s*Kem\s+đánh\s+răng\s+P\/S[^|()]*/gi, ' ')
    .replace(
      /(?:[-–|]\s*)?(?:Full\s*trọn\s*bộ|Full\s*bộ|Bản\s*full|Trọn\s*bộ)?\s*[:\-–]?\s*(?:\[\s*MÀU\s+MỚI\s*\]\s*)?(?:Áo\s+Cardigan\s+Nữ[^|()]*|Set\s+váy\s+ngủ\s+2\s+dây[^|()]*|Váy\s+ngủ\s+ren\s+lụa\s+mềm\s+mịn[^|()]*|Set\s+đồ\s+ngủ\s+lụa\s+ren[^|()]*|Set\s+Áo\s+Dệt\s+Kim\s+Tiêu\s+Croptop[^|()]*)/gi,
      ' '
    )
    .replace(
      /(?:Set\s+Áo\s+Dài\s+Cách\s+Tân|Áo\s+khoác\s+(?:trekking|len\s+nữ|dạ)|Áo\s+dài\s+tết\s*\d*|Áo\s+Thun\s+Nữ|Chân\s+váy\s+xếp\s+ly(?:\s+bồng\s+bềnh\s+công\s+sở\s+thanh\s+lịch)?|Chân\s+váy\s+nhung\s+nữ|Son\s+Bóng\s+3CE(?:\s+Glazy\s+Lip)?|Son\s+tint\s+bóng\s+căng\s+mọng,\s*trong\s+trẻo\s+BBIA\s+Glow\s+Tint|Túi\s+xách\s+nữ\s+đeo\s+chéo)\s*/gi,
      ' '
    )
    .replace(/Em\s+mới\s+bán\s+hàng\s+mọi\s+người\s+ủng\s+hộ\s+em\s*\d*\s*Click\s+nhé\s*/gi, ' ')
    .replace(/Mọi\s+người\s+vào\s+nhóm\s+này\s+để\s+xem\s+những\s+bộ\s+phim\s+mới\s+nhất\s+nhé\s*(?:Hội\s+Mê\s+Phim\s*)?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip duplicate Facebook clickbait & reup boilerplate prefixes
  const prefixPatterns = [
    /^\[\s*(?:FULL|TRỌN\s+BỘ[^\]]*|18\+|16\+|13\+|HD|VIETSUB|THUYẾT\s+MINH)\s*\]\s*[:|\-–]?\s*/i,
    /^Xem\s+Full\s+tại\s+YT\s*[-–:|]\s*Hà\s+Nhân\s+Xuyên\s+Không\s*/i,
    /^Xem\s+(?:Full\s+Tại(?:\s+Đây)?|TẠI|Ngay(?:\s+Bộ\s+Phim|\s+Siêu\s+Phẩm)?|Tiếp|Hết\s+Ở\s+Đây)\s*(?:=>|[:|\-–])\s*/i,
    /^Xem\s+ngay\s+(?:siêu\s+phẩm\s+)?(?:bộ\s+phim\s+)?(?:hoạt\s+hinh|hoạt\s+hình)\s*(?:3D\s*)?(?:Trung\s+Quốc\s*)?[:|\-–]?\s*/i,
    /^(?:Review\s+Phim\s+Hay\s+Trọn\s+Bộ(?:\s+Vietsub)?(?:\s+Mới\s+Nhất\s*\d{4})?|Review\s+Phim\s+Trọn\s+Bộ\s*(?:\(\s*full\s+phim\s*\))?|Review\s+Phim\s+Full\s+Bộ|Phim\s+Hay\s+Trọn\s+Bộ(?:\s+Full)?|Trọn\s+Bộ\s+Phim\s+Hay|Review\s+Phim\s+Ngắn|Review\s+Phim|Nghe\s+truyện\s+hay)\s*[:|\-–]?\s*/i,
    /^REVIEW\s+PHIM\s+(?=[A-ZÀ-Ỹ0-9]{1,}\s+[A-ZÀ-Ỹ0-9]{1,})/u,
    /^(?:Bản\s+Full|Full\s+Trọn\s+Bộ|Full\s+Bộ|Trọn\s+Bộ|Full)\s*(?![\s\-–:|]*(?:Mùa|Phần|Tập)\s*\d)[:|\-–]\s*/i,
    /^FULL\s+(?=[A-ZÀ-Ỹ][a-zà-ỹ])/u,
    /^(?:Siêu\s+Phẩm\s+Tiên\s+Hiệp|Siêu\s+Phẩm\s+Hoạt\s+Hình(?:\s+3D)?|Siêu\s+Phẩm)\s*[:|\-–—]\s*/i,
    /^(?:Tên\s+Phim|Nội\s+dung\s+phim)\s*[:|\-–]\s*/i,
    /^\d+\.\s*(?=[A-ZÀ-Ỹ])/u,
  ];

  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (const re of prefixPatterns) {
      const next = t.replace(re, '').trim();
      if (next !== t && next.length >= 6) {
        t = next;
        changed = true;
      }
    }
    if (!changed) break;
  }

  t = t
    .replace(/^Phim\s+hay\s+trọn\s+bộ\s+(?=[A-ZÀ-Ỹ])/iu, '')
    .replace(/,\s*phim\s+thuyết\s+minh\s+mới\s+nhất(?:,\s*phim\s+AI)?/gi, '')
    .replace(/[-–]\s*phim\s+thuyết\s+minh\s+mới\s+nhất/gi, '')
    .replace(/[-–]\s*Review\s+Tóm\s+Tắt\s*[-–]\s*[^-|]+\s*[-–]\s*Full\s+Thuyết\s+Minh/gi, '');

  // Strip trailing CTA / thank-you / link spam
  t = t
    .replace(
      /\b(?:link\s+truyện\s+chữ|link\s+youtube(?:\s+trọn\s+bộ)?|link\s+nghe\s+full\s+bộ|truyện\s+chữ\s*:\s*youtube|mô\s+tả\s+phim\s+tại(?:\s+đây)?|xem\s+full\s+tại(?:\s+đây)?|nhấn\s+theo\s+dõi|bấm\s+theo\s+dõi|cảm\s+ơn\s+mọi\s+người\s+đã(?:\s+luôn)?(?:\s+theo\s+dõi)?|ủng\s+hộ\s*\d*\s*lượt\s+click)[\s\S]*$/i,
      ''
    )
    .replace(/\s+Mọi\s+người\s+nếu\s*$/i, '')
    .trim();

  // Remove trailing ` | <ChannelName>` while preserving ` | Mùa 4` / ` | Phần 2`
  const pipeParts = t.split(/\s*\|\s*/);
  if (pipeParts.length > 1) {
    const kept = [pipeParts[0]];
    for (let i = 1; i < pipeParts.length; i++) {
      const seg = pipeParts[i].trim();
      if (!seg) continue;
      const isPartOrPlot =
        /^(?:Mùa|Phần|Tập|Part|SS)\s*\d+/i.test(seg) ||
        (i === 1 && kept[0].length < 18 && seg.length >= 16 && !/mỹ\s+phẩm|chính\s+hãng|review/i.test(seg));
      const isChannel =
        /^(?:Review\s+Phim.*|Phim\s+(?:Ngôn\s+Tình|Hay|Ngắn|3D|AI|Cổ\s+Trang\s+Trọng\s+Sinh).*|.*Cosmetics.*|.*Chính\s+Hãng.*|.*Radio|Đọc\s+Truyện\s+Audio|Mẹ\s+Bỉm.*|Mẹ|Cày\s+Phim|Huyền\s+Trang|Mr\d+|Serena|Madison|Thảo\s+Lác|Hoàng|Hilary|Verity|Azaria|Tiểu\s+Oa\s+Truyện.*|Đao\s+Đao.*|Mễ\s+Lạc.*|Sò\s+Vietsub|Kiến\s+Càng.*|Ếch\s+Mần.*|Nương\s+Nương.*|Tủn\s+Mũm\s+Mĩm.*|Phượng\s+Review)$/i.test(
          seg
        ) ||
        (i === pipeParts.length - 1 &&
          seg.split(/\s+/).length <= 6 &&
          kept.join(' ').length >= 16 &&
          !/^(?:Mùa|Phần|Tập)\s*\d+/i.test(seg));
      if (isPartOrPlot && !isChannel) {
        kept.push(seg);
      }
    }
    t = kept.join(' - ');
  }

  // Fix glued words, unclosed parens & punctuation
  t = t
    .replace(/\bbảobối\b/gi, 'bảo bối')
    .replace(/\bsuốtđời\b/gi, 'suốt đời')
    .replace(/\bviệctrồng\b/gi, 'việc trồng')
    .replace(/\(\s*pas\s*:\s*(\d+)\s*\)/gi, '(Part $1)')
    .replace(/\.TRỌN\s+BỘ\b/gi, ': ')
    .replace(/\s+_\s+/g, ': ')
    .replace(/\(\s*(Phần|Mùa|Tập)\s*(\d+)\s*$/i, '- $1 $2')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/,([^\s\d])/g, ', $1')
    .replace(/\[\s*(Mùa|Phần|Tập)\s*(\d+(?:\s*[-–+]\s*\d+)?)\s*\]/gi, '$1 $2:')
    .replace(/^(?:Full|Bản\s+Full)\s+((?:Mùa|Phần|Tập)\s*\d+)/i, '$1')
    .replace(/[:\-–—|]+\s*[:\-–—|]+/g, ': ')
    .replace(/\.\.\.+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Cross-reference Canonical Real Franchise Title if missing
  for (const rule of CANONICAL_FRANCHISE_RULES) {
    if (rule.match.test(t) && !rule.onlyIfMissing.test(t)) {
      const partLead = t.match(/^((?:Mùa|Phần|Tập)\s*\d+(?:\s*[-–+]\s*\d+)?)\s*[:|\-–]\s*(.*)$/i);
      if (partLead) {
        t = `${rule.name} (${partLead[1]}): ${partLead[2]}`;
      } else {
        t = `${rule.name}: ${t}`;
      }
      break;
    }
  }

  t = toSmartTitleCase(t);

  // Trim overly bloated paragraph glued onto title (> 112 chars)
  if (t.length > 112) {
    const sentMatch = t.match(/^(.{20,108}?[!?.;])(?:\s+|$)/);
    if (sentMatch) {
      t = sentMatch[1].trim();
    } else {
      const sub = t.slice(0, 106);
      const commaIdx = Math.max(sub.lastIndexOf(', '), sub.lastIndexOf(' - '), sub.lastIndexOf(' – '));
      if (commaIdx >= 38) {
        t = sub.slice(0, commaIdx).trim();
      } else {
        const spaceIdx = sub.slice(0, 98).lastIndexOf(' ');
        if (spaceIdx >= 38) t = sub.slice(0, spaceIdx).trim();
      }
    }
  }

  // Strip trailing dangling connector words
  for (let pass = 0; pass < 2; pass++) {
    t = t
      .replace(
        /\s+(?:và|nhưng|khi|thì|lại|để|với|của|trong|trên|cho|bị|được|một|những|các|này|đó|rằng|là|vào|tại|từ|khiến|phải|vẫn|còn|đang|sẽ|đã|rồi|mà|nên|vì|do|nhờ|hành|cơ|kó|ai\s+cũng|làm\s+trâu\s+làm|đòi\s+\d+|cái|phần|mùa|tập|liền)\s*$/iu,
        ''
      )
      .replace(/^[|·•\-–—:,.\s]+|[|·•\-–—:,\s.]+$/g, '')
      .trim();
  }

  if (t.length > 0) {
    t = t.charAt(0).toUpperCase() + t.slice(1);
  }

  if (t.length >= 8 && cleanSuffix && !/\(\s*Full\s+Trọn\s+Bộ/i.test(t)) {
    t = `${t} ${cleanSuffix}`;
  }

  return t;
}

async function main() {
  let db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  const seo = JSON.parse(fs.readFileSync(SEO_PATH, 'utf8'));
  const watchlist = fs.existsSync(WATCHLIST_PATH)
    ? JSON.parse(fs.readFileSync(WATCHLIST_PATH, 'utf8'))
    : [];
  const vipSlugSet = new Set(watchlist.map((w) => w.slug).filter(Boolean));

  // Step 0: Purge the 12 newly uncovered non-movie hardware shop demos & 9x empty .mp4 botnet clones
  const beforeLen = db.length;
  db = db.filter((s) => !NEWLY_PURGED_JUNK_SLUGS.has(s.slug));
  let purgedSeoCount = 0;
  for (const jSlug of NEWLY_PURGED_JUNK_SLUGS) {
    if (seo[jSlug]) {
      delete seo[jSlug];
      purgedSeoCount++;
    }
  }
  console.log(`🧹 Purged ${beforeLen - db.length} non-movie hardware demos / empty .mp4 clones (${purgedSeoCount} SEO articles removed).`);

  const siblingByChDur = new Map();
  const siblingByExactRareDur = new Map();
  for (const s of db) {
    const t = repairMathUnicodeMojibake(s.title || '');
    if (PRODUCT_SPAM_REGEX.test(t)) continue;
    const dur = s.episodes?.[0]?.duration || '';
    if (!dur || dur.length < 7) continue;
    const ch = (s.channelName || '').trim();
    if (ch) siblingByChDur.set(`${ch}||${dur}`, s.title);
    if (!siblingByExactRareDur.has(dur)) siblingByExactRareDur.set(dur, []);
    siblingByExactRareDur.get(dur).push({ ch, title: s.title, slug: s.slug });
  }

  const cleanCorePool = db
    .map((s) =>
      repairMathUnicodeMojibake(s.title || '')
        .replace(/\s*\(\s*Full\s+Trọn\s+Bộ[^)]*\)?\s*$/i, '')
        .trim()
    )
    .filter((t) => t.length >= 35 && !PRODUCT_SPAM_REGEX.test(t));

  const needsSourceFetch = db.filter((s) => {
    if (vipSlugSet.has(s.slug)) return false;
    const dec = repairMathUnicodeMojibake(s.title || '');
    const core = dec.replace(/\s*\(\s*Full\s+Trọn\s+Bộ[^)]*\)?\s*$/i, '').trim();
    return (
      PRODUCT_SPAM_REGEX.test(dec) ||
      (/^(?:Mùa|Phần|Tập)\s*\d+\s*:\s*.{4,18}$/i.test(core) && !/chương\s*\d+/i.test(core))
    );
  });

  console.log(`🔍 Fetching original video metadata for ${needsSourceFetch.length} product-polluted / chopped items...`);
  const recoveredMap = new Map();
  const unrecoveredList = [];

  const CONCURRENCY = 14;
  for (let i = 0; i < needsSourceFetch.length; i += CONCURRENCY) {
    const batch = needsSourceFetch.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (s) => {
        const src = extractSourceInfo(s);
        const meta = await fetchOriginalVideoMetadata(src);
        const bestLine = extractBestMovieLineFromCaption(meta);
        if (bestLine && bestLine.length >= 10 && !PRODUCT_SPAM_REGEX.test(bestLine)) {
          recoveredMap.set(s.slug, { source: 'fb_og_metadata', title: bestLine });
          cleanCorePool.push(bestLine.replace(/\.\.\.+$/, '').trim());
          return;
        }
        const selfBest = extractBestMovieLineFromCaption(
          repairMathUnicodeMojibake(s.title || '').replace(/\s*\(\s*Full\s+Trọn\s+Bộ[^)]*\)?\s*$/i, '')
        );
        if (selfBest && selfBest.length >= 12 && !PRODUCT_SPAM_REGEX.test(selfBest)) {
          recoveredMap.set(s.slug, { source: 'self_split_clean', title: selfBest });
          cleanCorePool.push(selfBest);
          return;
        }
        const dur = s.episodes?.[0]?.duration || '';
        const ch = (s.channelName || '').trim();
        if (ch && dur && siblingByChDur.has(`${ch}||${dur}`)) {
          recoveredMap.set(s.slug, {
            source: 'sibling_same_channel_duration',
            title: siblingByChDur.get(`${ch}||${dur}`),
          });
          return;
        }
        const exactDurPeers = dur ? siblingByExactRareDur.get(dur) || [] : [];
        if (exactDurPeers.length === 1) {
          recoveredMap.set(s.slug, {
            source: 'sibling_exact_second_duration',
            title: exactDurPeers[0].title,
          });
          return;
        }
        unrecoveredList.push({ slug: s.slug, curTitle: s.title });
      })
    );
  }

  console.log(`✅ Cross-reference recovery: ${recoveredMap.size}/${needsSourceFetch.length} recovered (${unrecoveredList.length} unrecovered).`);

  let titleChangedCount = 0;
  let descChangedCount = 0;
  let seoChangedCount = 0;
  const changedSlugs = [];
  const recoveryDiffs = [];
  const nowIso = '2026-12-29T10:08:00.000Z';

  for (const s of db) {
    if (vipSlugSet.has(s.slug)) continue;
    const oldTitle = s.title || '';
    const rec = recoveredMap.get(s.slug);

    if (!rec && !hasSeoTitleDefect(oldTitle)) {
      continue;
    }

    const oldCoreWithoutFull = repairMathUnicodeMojibake(oldTitle)
      .replace(/\s*\(\s*Full\s+Trọn\s+Bộ[^)]*\)?\s*$/i, '')
      .trim();

    let candidateInput = rec ? rec.title : oldTitle;
    let newTitle = buildStandardSeoTitle(candidateInput, oldTitle);

    // Pass 2 Cross-Season Sibling Completion (up to 68 chars for FB og:description truncated mid-clause!)
    const newCore = newTitle.replace(/\s*\(\s*Full\s+Trọn\s+Bộ[^)]*\)?\s*$/i, '').trim();
    const choppedPartMatch = newCore.match(/^((?:Mùa|Phần|Tập)\s*\d+(?:\s+END)?)\s*[:\-–]\s*(.{8,62})$/i);
    if (choppedPartMatch && !/[!?]$/.test(choppedPartMatch[2]) && !/\b(?:chương|tập)\s*\d+/i.test(choppedPartMatch[2])) {
      const partLabel = choppedPartMatch[1];
      const fragNorm = removeAccents(choppedPartMatch[2]);
      if (fragNorm.length >= 16) {
        let bestSibling = null;
        for (const c of cleanCorePool) {
          const cWithoutPart = c.replace(/^(?:Mùa|Phần|Tập)\s*\d+(?:\s+END)?\s*[:|\-–]\s*/i, '').trim();
          if (
            cWithoutPart.length >= choppedPartMatch[2].length + 8 &&
            removeAccents(cWithoutPart).startsWith(fragNorm)
          ) {
            if (!bestSibling || cWithoutPart.length > bestSibling.length) {
              bestSibling = cWithoutPart;
            }
          }
        }
        if (bestSibling) {
          newTitle = buildStandardSeoTitle(`${partLabel}: ${bestSibling}`, oldTitle);
        }
      }
    }

    if (
      !newTitle ||
      newTitle.length < 10 ||
      PRODUCT_SPAM_REGEX.test(newTitle) ||
      isBoilerplateOnlyLine(newTitle.replace(/\s*\(\s*Full\s+Trọn\s+Bộ[^)]*\)?\s*$/i, ''))
    ) {
      continue;
    }

    if (newTitle !== oldTitle) {
      titleChangedCount++;
      changedSlugs.push(s.slug);
      if (rec && recoveryDiffs.length < 20) {
        recoveryDiffs.push({ slug: s.slug, via: rec.source, before: oldTitle, after: newTitle });
      }

      s.title = newTitle;
      s.updatedAt = nowIso;

      if (s.description) {
        const oldDesc = s.description;
        const cleanCore = newTitle.replace(/\s*\(\s*Full\s+Trọn\s+Bộ[^)]*\)?\s*$/i, '').trim();
        let nextDesc = repairMathUnicodeMojibake(oldDesc);
        if (oldCoreWithoutFull.length >= 10 && nextDesc.includes(oldCoreWithoutFull)) {
          nextDesc = nextDesc.split(oldCoreWithoutFull).join(cleanCore);
        }
        const rawOldWithoutFull = oldTitle.replace(/\s*\(\s*Full\s+Trọn\s+Bộ[^)]*\)?\s*$/i, '').trim();
        if (rawOldWithoutFull.length >= 10 && nextDesc.includes(rawOldWithoutFull)) {
          nextDesc = nextDesc.split(rawOldWithoutFull).join(cleanCore);
        }
        if (nextDesc !== oldDesc) {
          s.description = nextDesc;
          descChangedCount++;
        }
      }

      const art = seo[s.slug];
      if (art) {
        const beforeArt = JSON.stringify(art);
        const cleanCore = newTitle.replace(/\s*\(\s*Full\s+Trọn\s+Bộ[^)]*\)?\s*$/i, '').trim();
        const epDur = s.episodes?.[0]?.duration || '';
        let durLabel = 'Bản Full';
        const dm = epDur.match(/^(\d+):(\d+)/);
        if (dm) {
          const h = parseInt(dm[1], 10);
          const m = parseInt(dm[2], 10);
          durLabel = h > 0 ? `Bản ${h} giờ ${m} phút` : `Bản ${m} phút`;
        }
        art.headline = `Review & Phân Tích ${cleanCore}: Đánh Giá Chi Tiết ${durLabel}`;
        const rawOldWithoutFull = oldTitle.replace(/\s*\(\s*Full\s+Trọn\s+Bộ[^)]*\)?\s*$/i, '').trim();
        const replaceOldRef = (txt) => {
          if (typeof txt !== 'string') return txt;
          let out = repairMathUnicodeMojibake(txt);
          if (oldCoreWithoutFull.length >= 10 && out.includes(oldCoreWithoutFull)) {
            out = out.split(oldCoreWithoutFull).join(cleanCore);
          }
          if (rawOldWithoutFull.length >= 10 && out.includes(rawOldWithoutFull)) {
            out = out.split(rawOldWithoutFull).join(cleanCore);
          }
          return out;
        };
        if (art.metaDescription) art.metaDescription = replaceOldRef(art.metaDescription);
        if (Array.isArray(art.blocks)) {
          for (const b of art.blocks) {
            if (b.heading) b.heading = replaceOldRef(b.heading);
            if (Array.isArray(b.paragraphs)) b.paragraphs = b.paragraphs.map(replaceOldRef);
          }
        }
        if (Array.isArray(art.faqs)) {
          for (const f of art.faqs) {
            if (f.question) f.question = replaceOldRef(f.question);
            if (f.answer) f.answer = replaceOldRef(f.answer);
          }
        }
        if (JSON.stringify(art) !== beforeArt) {
          art.updatedAt = nowIso;
          seoChangedCount++;
        }
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        dryRun: DRY_RUN,
        totalSeries: db.length,
        titleChangedCount,
        descChangedCount,
        seoChangedCount,
        recoveryDiffs,
      },
      null,
      2
    )
  );

  if (!DRY_RUN) {
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    fs.writeFileSync(SEO_PATH, JSON.stringify(seo, null, 2), 'utf8');
    fs.writeFileSync(
      path.resolve('src/data/recently_standardized_slugs.json'),
      JSON.stringify(changedSlugs.slice(0, 200), null, 2),
      'utf8'
    );
    console.log('✅ Wrote standardized titles to database.json, seo_articles.json, and recently_standardized_slugs.json');
  }
}

if (
  import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}` ||
  process.argv[1]?.endsWith('standardize_seo_titles.mjs')
) {
  main();
}
