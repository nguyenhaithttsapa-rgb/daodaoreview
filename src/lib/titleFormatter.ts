/**
 * Chuẩn hóa tiêu đề phim ngắn gọn, sạch ký tự lỗi Unicode/PUA, loại bỏ đoạn văn dài dính vào tiêu đề
 * và phục vụ xếp hạng tìm kiếm + gom nhóm các phần/mùa cùng bộ phim.
 */

export function removeVietnameseAccents(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

function toSmartTitleCaseIfShouting(text: string): string {
  const letters = text.replace(/[^a-zA-ZÀ-ỹ]/g, '');
  if (letters.length < 22) return text;
  const upperLetters = letters.replace(/[^A-ZÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/g, '');
  // Nếu hơn 72% chữ cái bị viết IN HOA TOÀN BỘ -> chuyển về chữ Hoa Đầu Từ dễ đọc, sang trọng
  if (upperLetters.length / letters.length > 0.72) {
    return text
      .toLowerCase()
      .replace(/(^|[\s\-–—:|("“«\[])(\p{L})/gu, (_, sep, ch) => `${sep}${ch.toUpperCase()}`)
      .replace(/\b(3d|ai|ceo|vip|sss|ss\d+|ost|hd)\b/gi, (m) => m.toUpperCase());
  }
  return text;
}

function repairMathUnicodeMojibake(str: string): string {
  if (!str) return '';
  let out = '';
  for (const ch of Array.from(str)) {
    const cp = ch.codePointAt(0) || 0;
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

export function formatCleanHeadline(raw?: string): string {
  if (!raw) return 'Phim Review Trọn Bộ';

  // 1. Giải mã toàn bộ chữ kiểu toán học (cả U+1D400..1D7FF lẫn lỗi dịch bit 0xD400..D7FF) về chữ thường chuẩn
  let text = repairMathUnicodeMojibake(raw)
    .replace(/[\uE000-\uF8FF\uFFFD]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\*\*|__/g, ' ')
    .replace(/_{3,}|-{3,}|━{2,}/g, ' | ')
    .replace(/^\s*\[\d+\+\]\s*/g, '')
    .replace(/\(Nội dung giải trí hư cấu[^)]*\)/gi, ' ')
    // Bỏ tiền tố lượt xem / lượt thích tiếng Việt & tiếng Anh
    .replace(
      /^\d[\d.,KMBkmb]*\s*(?:lượt\s*(?:xem|chia sẻ|thích)|views?|likes?|cảm xúc|reactions?|bình luận|comments?)(?:\s*[·•|\-]\s*\d[\d.,KMBkmb]*\s*(?:lượt\s*(?:xem|chia sẻ|thích)|views?|likes?|cảm xúc|reactions?|bình luận|comments?))*\s*[|·•\-]*\s*/i,
      ''
    )
    // Bỏ dòng sản phẩm mỹ phẩm / thời trang Shopee & lời mời vào nhóm / bán hàng (cả đầu câu lẫn giữa câu sau "Review & Phân Tích")
    .replace(/Em mới bán hàng mọi người ủng hộ em\s*\d*\s*Click nhé\s*/gi, ' ')
    .replace(/Mọi người vào nhóm này để xem những bộ phim mới nhất nhé\s*(?:Hội Mê Phim\s*)?(?:Full trọn bộ\s*-\s*)?(?:Review phim\s*:\s*)?/gi, ' ')
    .replace(/^Nội dung phim\s*:\s*/i, '')
    .replace(
      /^(?:\[[^\]]+\]\s*)?(?:Bảng phấn mắt|Phấn má hồng|Son kem lì|Son\s+bóng(?:\s*3CE(?:\s*Glazy\s*Lip)?)?|Chân\s+váy(?:\s*xếp\s*ly[\s\S]{0,35}?thanh\s*lịch|\s*nhung\s*nữ)?|Set\s+áo\s+thun[\s\S]{0,35}?chân\s+váy|Váy\s+ngủ\s+xuyên\s+thấu[\s\S]{0,35}?(?:quần\s+chip|Xem\s+Full\s+Tại\s+Đây)|Áo\s+khoác\s+dạ|Sữa rửa mặt|Kem đánh răng|Kem chống nắng|Kem Blush|Serum hỗ trợ|Xịt dưỡng|MAQUILLAGE)[\s\S]*?(?=\[\s*(?:Mùa|Phần|Tập|\d+\s*H)|Mùa\s*\d+|Phần\s*\d+|Tập\s*\d+|Full|Trọn\s+bộ|Xuyên\s+(?:Về|Không|Sách|Vào)|Trùng\s+Sinh|Trọng\s+Sinh|Tưởng\s+Về|Cô\s+Gái)/i,
      ''
    )
    .replace(
      /(?:Son\s+Bóng\s+3CE(?:\s+Glazy\s+Lip)?|Chân\s+váy\s+xếp\s+ly\s+bồng\s+bềnh\s+công\s+sở\s+thanh\s+lịch|Chân\s+váy\s+nhung\s+nữ|Set\s+áo\s+thun\s+tăm\s+viền\s+khuy\s+vàng\s+kèm\s+chân\s+váy|Váy\s+ngủ\s+xuyên\s+thấu(?:\s+kèm\s+quần\s+chip)?(?:\s*[-–|]\s*Xem\s+Full\s+Tại\s+Đây)?|Bảng\s+Phấn\s+Mắt\s+Và\s+Má\s+WAKEMAKE[^:|!\n]{0,60}?(?:-\s*FS)?|Bảng\s+phấn\s+mắt\s+Cheeryep[^:|!\n]{0,60}|Áo\s+Khoác\s+Dạ(?=\s+Cô\s+Gái))\s*/gi,
      ' '
    )
    .replace(/\s+Túi\s+xách(?:\s+nữ(?:\s+đeo(?:\s+chéo)?)?)?(?=\s*\||$)/gi, '')
    .replace(/Cảm ơn mọi người đã luôn theo dõi[\s\S]*$/i, '')
    .replace(/S\.h\.o\.p\.e\.e[\s\S]*$/i, '')
    .replace(/Ủng hộ\s*\d*\s*lượt click Shopee[\s\S]*$/i, '')
    .replace(/\[SET ĐỒ NGỦ\][\s\S]*$/i, '')
    .replace(/\bBộ\s+(?:Đồ\s+Ngủ|pijama)[\s\S]*$/i, '')
    .replace(/(?:^|\s)#[\p{L}\p{N}_]+/gu, ' ')
    .replace(/-\s*Review Tóm Tắt\s*-\s*[^-]+-\s*Full Thuyết Minh/gi, '')
    .replace(/\(\s*Full Trọn Bộ[^)]*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Bỏ hậu tố tên kênh ở sau dấu | cuối cùng nếu phía trước đã đủ nội dung tiêu đề
  const lastPipe = text.lastIndexOf(' | ');
  if (lastPipe >= 20) {
    text = text.slice(0, lastPipe).trim();
  }

  // 2. Nếu tiêu đề bị dính cả đoạn văn mô tả dài (> 105 ký tự), tách lấy đúng câu tiêu đề chính + nhãn Phần/Mùa ngay sau dấu ! / ? / .
  if (text.length > 105) {
    const headlineWithTrailingPart = text.match(
      /^(.{18,115}?[!?.])(?:\s*((?:PHẦN|Phần|MÙA|Mùa|TẬP|Tập)\s*\d+(?:\s*[-–+]\s*\d+)*))?\s+/
    );
    if (headlineWithTrailingPart) {
      const mainSent = headlineWithTrailingPart[1].trim();
      const trailingPart = headlineWithTrailingPart[2]?.trim();
      text = trailingPart ? `${mainSent} (${trailingPart})` : mainSent;
    } else {
      const cut = text.slice(0, 102);
      const lastSpace = cut.lastIndexOf(' ');
      text = `${(lastSpace >= 55 ? cut.slice(0, lastSpace) : cut).replace(/[,:;–—\-|]+$/, '').trim()}...`;
    }
  }

  text = text.replace(/^[|·•\-:\s]+|[|·•\-:\s]+$/g, '').trim();
  text = toSmartTitleCaseIfShouting(text);

  return text || 'Phim Review Trọn Bộ';
}

export function extractPartInfo(rawTitle?: string): { badge: string | null; order: number } {
  if (!rawTitle) return { badge: null, order: 500 };
  const head = rawTitle.slice(0, 160);

  const rangeMatch = head.match(/\b(Phần|Mùa|Tập)\s*(\d+)\s*[-–+]\s*(\d+)/i);
  if (rangeMatch) {
    const kind = rangeMatch[1].charAt(0).toUpperCase() + rangeMatch[1].slice(1).toLowerCase();
    const startNum = parseInt(rangeMatch[2], 10);
    return { badge: `${kind} ${rangeMatch[2]}–${rangeMatch[3]}`, order: startNum };
  }

  const singleMatch = head.match(/\b(Phần|Mùa|Tập|Part|Ep|SS)\s*(\d+(?:\.\d+)?)/i);
  if (singleMatch) {
    const rawKind = singleMatch[1].toLowerCase();
    const kind =
      rawKind === 'mua' || rawKind === 'mùa' || rawKind.startsWith('ss')
        ? 'Mùa'
        : rawKind === 'tap' || rawKind === 'tập' || rawKind === 'ep'
          ? 'Tập'
          : 'Phần';
    const num = parseFloat(singleMatch[2]);
    return { badge: `${kind} ${singleMatch[2]}`, order: num };
  }

  if (/\b(full\s*trọn\s*bộ|trọn\s*bộ|full\s*bộ|full)\b/i.test(head)) {
    return { badge: 'Trọn Bộ', order: 0 };
  }

  return { badge: null, order: 500 };
}

export function extractFranchiseGroupKey(rawTitle?: string): string {
  const clean = formatCleanHeadline(rawTitle);
  const norm = removeVietnameseAccents(clean)
    .replace(/\b(?:phan|mua|tap|part|ep|ss)\s*\d+(?:[.\-–+]\d+)*\b/g, ' ')
    .replace(/\b(?:full|tron bo|thuyet minh|review|phim hay|phim ngan|audio|truyen audio)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = norm.split(' ').filter((w) => w.length >= 2);
  return words.slice(0, 7).join(' ') || norm.slice(0, 36);
}

export function isMalformedPlaceholderTitle(rawTitle?: string): boolean {
  if (!rawTitle) return true;
  const clean = formatCleanHeadline(rawTitle);
  return (
    clean.length < 8 ||
    /^(?:\d[\d.,KMBkmb]*\s*(?:views?|likes?|lượt xem)|reel by\s)/i.test(clean) ||
    /^phim review trọn bộ$/i.test(clean)
  );
}
