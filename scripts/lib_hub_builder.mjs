// Shared Node ESM builder for Franchise Hubs, Category Hubs, and Edge Search Index

export const CATEGORY_HUB_RULES = [
  {
    slug: 'tu-tien-3d',
    label: 'Tu Tiên 3D',
    keywords: ['tu tiên', 'linh căn', 'kiếm tông', 'hoạt hình 3d', 'donghua', 'huyền huyễn', 'trường sinh', 'chứng đạo', 'thai châu'],
  },
  {
    slug: 'tien-hiep-tien-su-xuong-nui',
    label: 'Tiên Hiệp - Tiên Sư Xuống Núi',
    keywords: ['tiên hiệp', 'tiên sư', 'lão tổ', 'tông môn', 'sư muội', 'kiếm đạo', 'xuống núi', 'đế tộc', 'kiếm tôn'],
  },
  {
    slug: 'mat-the-phao-dai-di-dong',
    label: 'Mạt Thế - Pháo Đài Di Động',
    keywords: ['mạt thế', 'tận thế', 'xác sống', 'zombie', 'tích trữ', 'vật tư', 'pháo đài', 'cực hàn', 'sinh tồn'],
  },
  {
    slug: 'xuyen-khong-co-dai',
    label: 'Xuyên Không - Cổ Đại',
    keywords: ['xuyên không', 'cổ đại', 'cổ trang', 'xuyên sách', 'thập niên', 'hoàng đế', 'vương phi', 'biên ải', 'ăn mày'],
  },
  {
    slug: 'bao-thu-trung-sinh',
    label: 'Báo Thù - Trùng Sinh',
    keywords: ['báo thù', 'trùng sinh', 'trọng sinh', 'sống lại', 'lật kèo', 'phản bội', 'vạch mặt', 'thiên kim', 'ngôi sao'],
  },
  {
    slug: 'ngon-tinh-tong-tai',
    label: 'Ngôn Tình - Tổng Tài',
    keywords: ['ngôn tình', 'tổng tài', 'chủ tịch', 'hào môn', 'ly hôn', 'cưới', 'bá đạo', 'tiểu thư', 'manh bảo'],
  },
  {
    slug: 'cung-dau-gia-dau',
    label: 'Cung Đấu - Gia Đấu',
    keywords: ['cung đấu', 'gia đấu', 'hậu cung', 'hoàng hậu', 'quý phi', 'trạch đấu', 'hầu phủ', 'thái hậu'],
  },
];

export function removeAccents(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFKC')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function slugifyVi(str) {
  return removeAccents(str).replace(/\s+/g, '-').replace(/^-+|-+$/g, '');
}

export function toSmartTitleCase(text) {
  const letters = (text.match(/\p{L}/gu) || []).length;
  const uppers = (text.match(/\p{Lu}/gu) || []).length;
  if (letters > 6 && uppers / letters > 0.6) {
    return text
      .toLowerCase()
      .replace(/(^|[\s\-–—:|([{/"“'])(\p{L})/gu, (_, sep, ch) => `${sep}${ch.toUpperCase()}`);
  }
  return text;
}

export function formatCleanHeadlineNode(rawTitle, maxLen = 115) {
  if (!rawTitle) return 'Phim Trọn Bộ Thuyết Minh';
  let t = String(rawTitle)
    .normalize('NFKC')
    .replace(/[\uE000-\uF8FF\uFFFD]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\*\*|__/g, ' ')
    .replace(/^\[?\d+\+\]?\s*/i, '')
    .replace(/\s*\(Full Trọn Bộ[^)]*\)\s*$/i, '')
    .replace(/\s*\(Nội dung giải trí[^)]*\)\s*/gi, ' ')
    .replace(/(?:^|\s)#[a-zA-Z0-9_\p{L}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const pipeIdx = t.lastIndexOf(' | ');
  if (pipeIdx >= 28 && t.length - pipeIdx <= 48) {
    t = t.slice(0, pipeIdx).trim();
  }

  if (t.length > maxLen) {
    const breakMatch = t.slice(28).search(/[.!?]\s+/);
    if (breakMatch > 0 && 28 + breakMatch <= maxLen + 10) {
      t = t.slice(0, 28 + breakMatch).trim();
    }
  }

  if (t.length > maxLen) {
    const cut = t.slice(0, maxLen);
    const sp = cut.lastIndexOf(' ');
    t = (sp >= 48 ? cut.slice(0, sp) : cut).replace(/[,:;–—\-|]+$/, '').trim();
  }

  return toSmartTitleCase(t) || 'Phim Trọn Bộ Thuyết Minh';
}

export function extractPartMetaNode(rawTitle) {
  const norm = String(rawTitle || '').normalize('NFKC');
  const rangeMatch = norm.match(/\b(Phần|Mùa|Tập|Part|Season|P)\.?\s*(\d+)\s*([+–-])\s*(\d+)(?:\s*[+–-]\s*(\d+))?/i);
  if (rangeMatch) {
    const kind = rangeMatch[1].toLowerCase().startsWith('m')
      ? 'Mùa'
      : rangeMatch[1].toLowerCase().startsWith('t')
        ? 'Tập'
        : 'Phần';
    const n1 = parseInt(rangeMatch[2], 10);
    const label = rangeMatch[5]
      ? `${kind} ${rangeMatch[2]}-${rangeMatch[5]}`
      : `${kind} ${rangeMatch[2]}${rangeMatch[3]}${rangeMatch[4]}`;
    return { badge: label, order: n1 - 0.2 };
  }

  const singleMatch = norm.match(/\b(Phần|Phan|Mùa|Mua|Tập|Tap|Season|Part|Ep|P)\.?\s*(\d{1,3}(?:\.\d+)?)\b/i);
  if (singleMatch) {
    const rawKind = singleMatch[1].toLowerCase();
    const num = parseFloat(singleMatch[2]);
    if (!isNaN(num) && num >= 1 && num <= 500) {
      const kind = rawKind.startsWith('m')
        ? 'Mùa'
        : rawKind.startsWith('t') || rawKind === 'ep'
          ? 'Tập'
          : 'Phần';
      return { badge: `${kind} ${singleMatch[2]}`, order: num };
    }
  }

  if (/tập\s*cuối|đại\s*kết\s*cục/i.test(norm)) {
    return { badge: 'Tập Cuối', order: 998 };
  }
  if (/full\s*trọn\s*bộ|trọn\s*bộ/i.test(norm)) {
    return { badge: 'Full Trọn Bộ', order: 0 };
  }
  return { badge: null, order: 999 };
}

export function parseDurationSecondsNode(durStr) {
  if (!durStr) return 1800;
  const parts = String(durStr).trim().split(':').map(Number);
  if (parts.some(isNaN)) return 1800;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 1800;
}

export function formatTotalHoursLabel(totalSeconds) {
  const hours = Math.max(1, Math.round((totalSeconds / 3600) * 10) / 10);
  return `${hours} giờ thuyết minh`;
}

const BLOCKED_HUB_SLUGS = new Set([
  'phim-hay',
  'phim-ngan',
  'review-phim',
  'tom-tat-phim',
  'tron-bo',
  'full-tron-bo',
  'truyen-audio',
  'meomeo-audio',
  'tap-cuoi',
  'truc-tiep',
  'hoat-hinh-3d',
  'phim-thuyet-minh',
  'phim-moi',
  'phim-co-trang',
  'phim-xuyen-khong',
]);

export function extractFranchiseHubCandidate(rawTitle) {
  if (!rawTitle) return null;
  let t = String(rawTitle)
    .normalize('NFKC')
    .replace(/[\uE000-\uF8FF\uFFFD]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\*\*|__/g, ' ')
    .replace(/^\[?\d+\+\]?\s*/i, '')
    .replace(/^\[?\s*MEOMEO\s*AUDIO\s*\]?\s*[-:|–—]*\s*/i, '')
    .replace(/^(?:Truyện\s*Audio|Audio\s*Truyện|Xem\s*Full\s*tại\s*YT|Xem\s*Tiếp\s*tại\s*P\d+)\s*[-:|–—]+\s*/i, '')
    .replace(/\s*\(Full Trọn Bộ[^)]*\)\s*$/i, '')
    .replace(/\s*\(Nội dung giải trí[^)]*\)\s*/gi, '')
    .replace(/\s*\(Trọn bộ\s*\d+\s*Tập\)\s*/gi, ' ')
    .replace(/\s*\(Bổ sung\s*\d+\s*tập\)\s*/gi, ' ')
    .trim();

  // Strip leading "Full Phần 1+2+3: ", "Mùa 20 | ", "Phần 6 - ", "Tập Cuối | "
  for (let pass = 0; pass < 2; pass++) {
    t = t
      .replace(
        /^(?:full\s*)?(?:trọn\s*bộ\s*)?\[?(?:mùa|mua|phần|phan|tập|tap|season|part|ep|p)\.?\s*(?:\d+(?:\.\d+)?(?:\s*[-+–]\s*\d+)*|cuối)\]?\s*(?:[:|\-–—]+|\s+(?=[A-ZÀ-Ỹ]))\s*/i,
        ''
      )
      .replace(/^(?:thuyết\s*minh|review\s*phim(?:\s*trọn\s*bộ)?|full\s*trọn\s*bộ(?:\s*review\s*phim)?|phim\s*hay(?:\s*trọn\s*bộ)?)\s*[:|\-–—]+\s*/i, '')
      .trim();
  }

  // Extract main series name before colon, pipe, long dash, or character bio clauses
  const splitMatch = t.match(
    /^([^:|–—]{6,52}?)(?:\s*(?:[:|–—]|\s+-\s+|\s+(?:mùa|phần|tập)\s+\d+|\s+Tôi là\b|\s+Trần Trường An\b|\s+Ta từ\b|\s+Xoài đã\b|\s+Hàn Phàm\b))/i
  );
  let core = splitMatch ? splitMatch[1].trim() : t.split(/\s*[|:]\s*/)[0].trim();

  // Remove trailing "Audio", "Mùa X", "Phần Y", "Full"
  core = core
    .replace(/\s+(?:mùa|phần|tập|part|ss)\s*\d+.*$/i, '')
    .replace(/\s+audio$/i, '')
    .replace(/\s+full(?:\s+trọn\s+bộ)?$/i, '')
    .replace(/[,:;–—\-|[\]]+$/g, '')
    .replace(/^[,:;–—\-|[\]]+/g, '')
    .trim();

  // Canonicalize well-known franchises that have long subtitle variants
  if (/^tro\s+tan\s+cuu\s+chau\b/i.test(removeAccents(core))) {
    core = 'Tro Tàn Cửu Châu';
  } else if (/^xuyen\s+thanh\s+lao\s+to\s+gia\s+toc\s+suy\s+tan/i.test(removeAccents(core))) {
    core = 'Xuyên Thành Lão Tổ Gia Tộc Suy Tàn';
  } else if (/^hai\s+nang\s+dau\s+xuyen\s+khong\s+ve\s+thap\s+nien\s+70/i.test(removeAccents(core))) {
    core = 'Hai Nàng Dâu Xuyên Không Về Thập Niên 70';
  } else if (/^dien\s+cuong\s+tich\s+tru\s+vat\s+tu\s+ngay\s+11/i.test(removeAccents(core))) {
    core = 'Điên Cuồng Tích Trữ Vật Tư Ngày 11/11';
  } else if (/^tu\s+tay\s+nang\s+do\s+ban\s+than\s+thanh\s+ngoi\s+sao/i.test(removeAccents(core))) {
    core = 'Tự Tay Nâng Đỡ Bạn Thân Thành Ngôi Sao Hàng Đầu';
  } else if (/^mot\s+giac\s+mong\s+thanh\s+van/i.test(removeAccents(core))) {
    core = 'Một Giấc Mộng Thanh Vân';
  }

  if (core.length > 50) {
    const cut = core.slice(0, 50);
    const sp = cut.lastIndexOf(' ');
    core = (sp >= 22 ? cut.slice(0, sp) : cut).replace(/[,:;–—\-|]+$/, '').trim();
  }

  core = toSmartTitleCase(core);
  const slug = slugifyVi(core);
  const wordCount = slug.split('-').filter(Boolean).length;
  if (!slug || slug.length < 8 || wordCount < 2 || BLOCKED_HUB_SLUGS.has(slug)) {
    return null;
  }
  if (/^(phim-hay|review-phim|tron-bo|full-tron-bo|xem-full|xem-tiep)/.test(slug)) {
    return null;
  }

  return { hubSlug: slug, title: core };
}

export function inferPrimaryCategorySlug(series) {
  const titleLower = String(series.title || '').toLowerCase();
  const hay = `${(series.categories || []).join(' ')} ${(series.genres || []).join(' ')} ${titleLower}`.toLowerCase();

  if (/(mạt thế|tận thế|xác sống|zombie|tích trữ vật tư|pháo đài|cực hàn)/.test(hay)) {
    return 'mat-the-phao-dai-di-dong';
  }
  if (/(tu tiên|linh căn|thai châu|chứng đạo|kiếm tôn|ma chủ|càn khôn|tụ bảo tiên bồn|mục thần ký|đấu phá|tiên nghịch|lưu ly tông)/.test(titleLower)) {
    return 'tu-tien-3d';
  }
  if (/(tiên hiệp|tiên sư|lão tổ|sư muội|sư huynh|thanh huyền|xuống núi|đế tộc)/.test(titleLower)) {
    return 'tien-hiep-tien-su-xuong-nui';
  }
  for (const rule of CATEGORY_HUB_RULES) {
    if (rule.slug === 'tu-tien-3d') continue;
    if (rule.keywords.some((kw) => hay.includes(kw))) return rule.slug;
  }
  return 'tu-tien-3d';
}

export function buildHubsIndex(allSeries) {
  const bucketMap = new Map();

  for (const s of allSeries) {
    if (!s || !s.slug) continue;
    const cand = extractFranchiseHubCandidate(s.title);
    if (!cand) continue;

    if (!bucketMap.has(cand.hubSlug)) {
      bucketMap.set(cand.hubSlug, {
        hubSlug: cand.hubSlug,
        titleCounts: new Map(),
        rawSeries: [],
      });
    }
    const b = bucketMap.get(cand.hubSlug);
    b.titleCounts.set(cand.title, (b.titleCounts.get(cand.title) || 0) + 1);
    b.rawSeries.push(s);
  }

  const franchises = [];
  const slugToHub = {};

  for (const b of bucketMap.values()) {
    const totalEpsSum = b.rawSeries.reduce((acc, x) => acc + (x.episodes?.length || 1), 0);
    // Qualify as a Pillar Franchise Hub if >= 3 parts OR (>= 2 parts with >= 4 combined episodes or flagship title)
    const qualifies =
      b.rawSeries.length >= 3 ||
      (b.rawSeries.length >= 2 && totalEpsSum >= 3) ||
      (b.rawSeries.length === 1 && (b.rawSeries[0].episodes?.length || 1) >= 8);

    if (!qualifies) continue;

    // Pick cleanest display title with highest frequency
    let bestTitle = '';
    let bestFreq = -1;
    for (const [tName, freq] of b.titleCounts.entries()) {
      if (freq > bestFreq) {
        bestFreq = freq;
        bestTitle = tName;
      }
    }

    let totalDurationSeconds = 0;
    let latestDate = '2026-10-01';
    const catSet = new Set();

    const items = b.rawSeries.map((s) => {
      const partMeta = extractPartMetaNode(s.title);
      const ep0 = s.episodes?.[0];
      const durSec = parseDurationSecondsNode(ep0?.duration);
      totalDurationSeconds += durSec;
      if (s.updatedAt && s.updatedAt > latestDate) latestDate = s.updatedAt;
      for (const c of s.categories || []) if (c) catSet.add(c);

      return {
        id: s.id,
        slug: s.slug,
        title: s.title,
        cleanTitle: formatCleanHeadlineNode(s.title),
        description: (s.description || '').slice(0, 160),
        thumbnail: s.thumbnail,
        channelName: (s.channelName || 'Đao Đao Review').replace(/\s*#\d+(?:\.\d+)?$/, '').trim(),
        duration: ep0?.duration || '45:00',
        partBadge: partMeta.badge,
        partOrder: partMeta.order,
        totalEpisodes: s.totalEpisodes || s.episodes?.length || 1,
        totalViews: s.totalViews || ep0?.viewsCount || 18500,
        updatedAt: s.updatedAt || '2026-12-01',
      };
    });

    // Sort naturally: Trọn Bộ (0) -> Phần 1 / Mùa 1 -> Phần 2 / Mùa 2 -> ...
    items.sort((a, bItem) => {
      if (a.partOrder !== bItem.partOrder) return a.partOrder - bItem.partOrder;
      return a.cleanTitle.localeCompare(bItem.cleanTitle, 'vi');
    });

    const primaryCategorySlug = inferPrimaryCategorySlug(b.rawSeries[0]);
    const hubEntry = {
      hubSlug: b.hubSlug,
      title: bestTitle,
      partCount: items.length,
      totalEpisodes: totalEpsSum,
      totalDurationSeconds,
      totalDurationLabel: formatTotalHoursLabel(totalDurationSeconds),
      thumbnail: items[0]?.thumbnail || '/avatar.jpg',
      categories: Array.from(catSet).slice(0, 4),
      primaryCategorySlug,
      updatedAt: latestDate,
      items,
    };

    franchises.push(hubEntry);
    for (const it of items) {
      slugToHub[it.slug] = {
        hubSlug: b.hubSlug,
        title: bestTitle,
        partCount: items.length,
      };
    }
  }

  // Sort hubs by richness (partCount + multi-episode weight)
  franchises.sort((a, b) => {
    const scoreA = a.partCount * 3 + Math.min(a.totalEpisodes, 40);
    const scoreB = b.partCount * 3 + Math.min(b.totalEpisodes, 40);
    return scoreB - scoreA;
  });

  return { franchises, slugToHub };
}

export function buildEdgeSearchIndex(allSeries) {
  const seenShortUrls = new Set();
  const shortCandidates = [];

  const records = allSeries.map((s, idx) => {
    const cleanTitle = formatCleanHeadlineNode(s.title);
    const partMeta = extractPartMetaNode(s.title);
    const hubCand = extractFranchiseHubCandidate(s.title);
    const franchiseKey = hubCand ? hubCand.hubSlug : slugifyVi(cleanTitle).slice(0, 36);
    const ep0 = s.episodes?.[0];
    const cleanChannel = (s.channelName || 'Đao Đao Review').replace(/\s*#\d+(?:\.\d+)?$/, '').trim();

    for (const ep of s.episodes || []) {
      if (ep.aspectRatio !== '9:16' || !ep.embedUrl) continue;
      const rawUrl = (ep.originalUrl || ep.videoUrl || '').split('?')[0].replace(/\/$/, '');
      if (!rawUrl || seenShortUrls.has(rawUrl)) continue;
      seenShortUrls.add(rawUrl);
      shortCandidates.push({
        id: ep.id,
        partNumber: ep.partNumber || 1,
        cleanTitle: ep.title && ep.title !== s.title ? formatCleanHeadlineNode(ep.title) : cleanTitle,
        viewsCount: ep.viewsCount || 15000,
        seriesSlug: s.slug,
        seriesThumbnail: ep.thumbnail || s.thumbnail,
        categories: s.categories || [],
        genres: s.genres || [],
        rawTitleLower: (s.title || '').toLowerCase(),
        postedTs: Date.parse(s.updatedAt || ep.publishedAt || '') || 0,
        orderIndex: idx,
      });
    }

    const normHead = removeAccents(cleanTitle);
    const headSet = new Set(normHead.split(' '));
    const extraWords = removeAccents(
      `${cleanChannel} ${(s.categories || []).join(' ')} ${(s.description || '').slice(0, 120)}`
    )
      .split(' ')
      .filter((w) => w.length >= 2 && !headSet.has(w));
    const normExtra = Array.from(new Set(extraWords)).join(' ');

    return {
      id: s.id,
      slug: s.slug,
      title: cleanTitle,
      description: (s.description || '').slice(0, 130),
      thumbnail: s.thumbnail,
      channelName: cleanChannel,
      categories: (s.categories || []).slice(0, 3),
      totalEpisodes: s.totalEpisodes || s.episodes?.length || 1,
      totalViews: s.totalViews || ep0?.viewsCount || 15000,
      updatedAt: s.updatedAt,
      duration: ep0?.duration || '',
      aspectRatio: ep0?.aspectRatio || '16:9',
      embedUrl: ep0?.embedUrl || '',
      partBadge: partMeta.badge,
      partOrder: partMeta.order,
      franchiseKey,
      normHead,
      normExtra,
    };
  });

  shortCandidates.sort((a, b) => (b.postedTs !== a.postedTs ? b.postedTs - a.postedTs : a.orderIndex - b.orderIndex));

  return {
    totalCount: records.length,
    topShorts: shortCandidates.slice(0, 48),
    records,
  };
}
