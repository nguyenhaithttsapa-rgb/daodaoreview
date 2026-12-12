import fs from 'fs';
import path from 'path';

const DB_PATH = path.resolve('src/data/database.json');
const SEO_ARTICLES_PATH = path.resolve('src/data/seo_articles.json');
const REDIRECTS_PATH = path.resolve('src/data/slug_redirects.json');

const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
const seoArticles = fs.existsSync(SEO_ARTICLES_PATH)
  ? JSON.parse(fs.readFileSync(SEO_ARTICLES_PATH, 'utf8'))
  : {};
const existingRedirects = fs.existsSync(REDIRECTS_PATH)
  ? JSON.parse(fs.readFileSync(REDIRECTS_PATH, 'utf8'))
  : {};

// Top URLs đang có lượt click & hiển thị trên Google Search Console + Cloudflare Analytics (bảo vệ tuyệt đối)
const GSC_PROTECTED_SLUGS = new Set([
  'phan-3-1-bo-sung-152-tap-thien-dao-suy-tan-du-tien-nghich-menh-tu-tien-2117',
  'mua-20-thai-huyen-thai-chau-truyen-thai-chau-huyen-bi-tien-lo-vo-tan-b-1050',
  'mua-2-nhat-mong-thanh-huyen-tieu-su-muoi-doan-sung-nhat-kiem-pha-cuu-t-2921',
  'mua-4-nhat-mong-thanh-huyen-tieu-su-muoi-doan-sung-nhat-kiem-pha-cuu-t-2247',
  'mua-39-vo-linh-chung-dao-ai-bao-khong-co-linh-can-khong-the-tu-tien-fu-9652',
  'phan-49-nhat-kiem-truong-sinh-ta-tu-phe-vat-tap-dich-tai-luu-ly-tong-d-6689',
  'phan-6-tron-bo-202-tap-nhat-mong-thanh-huyen-tieu-su-muoi-doan-sung-nh-1956',
  '16-mua-10-nhat-mong-thanh-huyen-tieu-su-muoi-doan-sung-nhat-kiem-pha-c-0500',
  'phan-5-xuyen-thanh-lao-to-gia-toc-suy-tan-xuat-quan-kich-hoat-he-thong-3488',
  'full-phan-1-2-3-hai-nang-dau-xuyen-khong-ve-thap-nien-70-ca-nha-chong--8907',
  'phan-1-dien-cuong-tich-tru-vat-tu-ngay-11-11-tan-the-xac-song-bat-ngo--2319',
  'dien-cuong-tich-tru-vat-tu-ngay-11-11-tan-the-xac-song-bat-ngo-giang-l-3127',
  'full-phan-43-vo-linh-chung-dao-han-pham-xoai-da-up-full-tu-phan-1-phan-1687',
]);

const CHANTING_TRASH_RE =
  /(a di đà phật\s*[-–]?\s*thời khóa|thời khóa kinh a di đà|thời khóa trì chú lăng nghiêm|lễ phật niệm phật sám hối|niệm phật sám hối mỗi quý)/i;

function stripSpamTitlePrefix(raw) {
  if (!raw) return '';
  return String(raw)
    .normalize('NFKC')
    .replace(
      /^\[?\s*TRỌN BỘ PHIM FULL HD THUYẾT MINH\s*\]?\s*Phim hay mỗi ngày cho mọi nhà\s*(?:XEM TẠI\s*:?)?\s*/i,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDurationSec(durStr) {
  if (!durStr) return 0;
  const parts = String(durStr).trim().split(':').map(Number);
  if (parts.some(isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function extractPartKey(title) {
  const t = String(title || '').normalize('NFKC').toLowerCase();
  if (/tập\s*cuối|tap\s*cuoi/i.test(t)) return 'tap:cuoi';
  const m = t.match(
    /\b(mùa|mua|phần|phan|tập|tap|season|part|p)\s*\.?\s*(\d+(?:\.\d+)?(?:\s*[-+–]\s*\d+)*)/i
  );
  if (m) {
    const kind = m[1]
      .replace('mua', 'mùa')
      .replace('phan', 'phần')
      .replace('tap', 'tập')
      .replace(/^p$/, 'phần')
      .replace('season', 'mùa')
      .replace('part', 'phần');
    const nums = m[2].replace(/\s+/g, '').replace(/–/g, '-');
    return `${kind}:${nums}`;
  }
  if (/full\s*trọn\s*bộ|trọn\s*bộ/i.test(t)) return 'full';
  return 'default';
}

const GENERIC_WORDS = new Set([
  'phim', 'hay', 'tron', 'bo', 'full', 'thuyet', 'minh', 'review', 'tom', 'tat',
  'moi', 'nhat', 'hoat', 'hinh', '3d', 'hd', 'cho', 'nha', 'xem', 'tai', 'ngay',
  'ngan', 'drama', 'ai', 'noi', 'dung', 'giai', 'tri', 'hu', 'cau', 'ho', 'tro', 'boi',
]);

function extractCleanStoryWords(title) {
  const cleaned = stripSpamTitlePrefix(title)
    .replace(/\s*\(Full Trọn Bộ[^)]*\)\s*$/i, ' ')
    .replace(/\s*\(Nội dung giải trí[^)]*\)\s*/gi, ' ')
    .replace(/\|[^|]*$/g, ' ')
    .replace(/\b(?:mùa|mua|phần|phan|tập|tap|season|part)\s*\d+(?:\.\d+)?(?:\s*[-+–]\s*\d+)*/gi, ' ')
    .replace(/\bP\.?\d+\b/gi, ' ')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ');

  return cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !GENERIC_WORDS.has(w));
}

function areTrueDuplicates(a, b) {
  const epsA = Array.isArray(a.episodes) ? a.episodes : [];
  const epsB = Array.isArray(b.episodes) ? b.episodes : [];
  const urlsA = new Set(epsA.map((e) => (e.originalUrl || '').trim()).filter(Boolean));
  for (const e of epsB) {
    const u = (e.originalUrl || '').trim();
    if (u && urlsA.has(u)) return true;
  }

  const durA = parseDurationSec(epsA[0]?.duration);
  const durB = parseDurationSec(epsB[0]?.duration);
  if (durA >= 1800 && durB >= 1800 && Math.abs(durA - durB) <= 90) {
    return true;
  }

  const wordsA = new Set(extractCleanStoryWords(a.title));
  const wordsB = new Set(extractCleanStoryWords(b.title));
  if (wordsA.size < 5 || wordsB.size < 5) return false;
  let shared = 0;
  for (const w of wordsA) if (wordsB.has(w)) shared++;
  const jaccard = shared / (wordsA.size + wordsB.size - shared);
  return jaccard >= 0.78;
}

function scoreCanonicalCandidate(s) {
  let score = 0;
  if (GSC_PROTECTED_SLUGS.has(s.slug)) score += 100000;
  if (seoArticles[s.slug]) score += 50000;
  if (String(s.id || '').startsWith('series-2am-')) score += 25000;
  const epCount = Array.isArray(s.episodes) ? s.episodes.length : 0;
  score += Math.min(epCount, 60) * 50;
  const dur = parseDurationSec(s.episodes?.[0]?.duration);
  score += Math.min(Math.floor(dur / 60), 600);
  if (s.slug && s.slug.length <= 82) score += 100;
  return score;
}

let chantingRemoved = 0;
let spamPrefixesCleaned = 0;

// Bước 1: Lọc bỏ các video tụng kinh sót lại & làm sạch tiền tố kênh rác trên tiêu đề
const cleanedDb = [];
for (const s of db) {
  if (!s || !s.slug) continue;
  const hay = `${s.title || ''} ${s.description || ''}`;
  if (CHANTING_TRASH_RE.test(hay)) {
    chantingRemoved++;
    continue;
  }

  const stripped = stripSpamTitlePrefix(s.title);
  if (stripped && stripped.length >= 16 && stripped !== s.title) {
    s.title = stripped;
    if (Array.isArray(s.episodes) && s.episodes[0]) {
      const epStripped = stripSpamTitlePrefix(s.episodes[0].title);
      if (epStripped.length >= 16) s.episodes[0].title = epStripped;
    }
    spamPrefixesCleaned++;
  }
  cleanedDb.push(s);
}

// Bước 2: Gom cụm các trang trùng lặp cùng Tên Phim + Cùng Phần/Mùa
const signatureBuckets = new Map();
for (const s of cleanedDb) {
  const words = extractCleanStoryWords(s.title);
  const sig = words.join(' ').slice(0, 48).trim();
  const partKey = extractPartKey(s.title);
  if (sig.length < 24 || words.length < 5) {
    signatureBuckets.set(`__unique__::${s.slug}`, [s]);
    continue;
  }
  const bucketKey = `${partKey}::${sig}`;
  if (!signatureBuckets.has(bucketKey)) signatureBuckets.set(bucketKey, []);
  signatureBuckets.get(bucketKey).push(s);
}

const redirectMap = { ...existingRedirects };
const slugsToDrop = new Set();
let mergedClustersCount = 0;
let mergedDuplicatesCount = 0;

for (const [bucketKey, items] of signatureBuckets.entries()) {
  if (bucketKey.startsWith('__unique__::') || items.length <= 1) continue;

  // Chia thành các sub-cluster thỏa mãn điều kiện trùng thật 100% (areTrueDuplicates)
  const clusters = [];
  for (const item of items) {
    let placed = false;
    for (const cl of clusters) {
      // Không bao giờ gộp 2 URL đều nằm trong danh sách GSC_PROTECTED_SLUGS
      if (GSC_PROTECTED_SLUGS.has(item.slug) && cl.some((x) => GSC_PROTECTED_SLUGS.has(x.slug))) {
        continue;
      }
      if (areTrueDuplicates(cl[0], item)) {
        cl.push(item);
        placed = true;
        break;
      }
    }
    if (!placed) clusters.push([item]);
  }

  for (const cl of clusters) {
    if (cl.length <= 1) continue;

    // Chọn ra 1 URL Canonical mạnh nhất
    cl.sort((a, b) => scoreCanonicalCandidate(b) - scoreCanonicalCandidate(a));
    const winner = cl[0];

    // Gộp các tập video không trùng originalUrl từ các bản phụ về bản chính
    const seenUrls = new Set(
      (winner.episodes || []).map((e) => (e.originalUrl || '').trim()).filter(Boolean)
    );
    const combinedEps = [...(winner.episodes || [])];

    for (let i = 1; i < cl.length; i++) {
      const dup = cl[i];
      for (const ep of dup.episodes || []) {
        const u = (ep.originalUrl || '').trim();
        if (u && !seenUrls.has(u)) {
          seenUrls.add(u);
          combinedEps.push({
            ...ep,
            seriesId: winner.id,
            partNumber: combinedEps.length + 1,
          });
        }
      }

      // Nếu bản phụ có seoArticle mà winner chưa có -> chuyển bài SEO sang winner!
      if (!seoArticles[winner.slug] && seoArticles[dup.slug]) {
        seoArticles[winner.slug] = {
          ...seoArticles[dup.slug],
          slug: winner.slug,
        };
      }

      redirectMap[dup.slug] = winner.slug;
      slugsToDrop.add(dup.slug);
      mergedDuplicatesCount++;
    }

    winner.episodes = combinedEps.map((ep, idx) => ({
      ...ep,
      seriesId: winner.id,
      partNumber: idx + 1,
    }));
    winner.totalEpisodes = winner.episodes.length;
    mergedClustersCount++;
  }
}

// Chuẩn hóa chuỗi bắc cầu trong redirectMap (A -> B -> C thành A -> C) và loại bỏ trỏ vào slug đã xóa
const survivingSlugs = new Set(cleanedDb.filter((s) => !slugsToDrop.has(s.slug)).map((s) => s.slug));
for (const [fromSlug, toSlug] of Object.entries(redirectMap)) {
  let target = toSlug;
  let hops = 0;
  while (redirectMap[target] && redirectMap[target] !== target && hops < 5) {
    target = redirectMap[target];
    hops++;
  }
  if (fromSlug === target || !survivingSlugs.has(target)) {
    delete redirectMap[fromSlug];
  } else {
    redirectMap[fromSlug] = target;
  }
}

const finalDb = cleanedDb.filter((s) => !slugsToDrop.has(s.slug));

fs.writeFileSync(DB_PATH, JSON.stringify(finalDb, null, 2), 'utf8');
fs.writeFileSync(REDIRECTS_PATH, JSON.stringify(redirectMap, null, 2), 'utf8');
fs.writeFileSync(SEO_ARTICLES_PATH, JSON.stringify(seoArticles, null, 2), 'utf8');

console.log(
  JSON.stringify(
    {
      beforeCount: db.length,
      chantingRemoved,
      spamPrefixesCleaned,
      mergedClustersCount,
      mergedDuplicatesCount,
      afterCount: finalDb.length,
      totalRedirectMappings: Object.keys(redirectMap).length,
      allGscProtectedPreserved: Array.from(GSC_PROTECTED_SLUGS).every((sl) => survivingSlugs.has(sl)),
    },
    null,
    2
  )
);
