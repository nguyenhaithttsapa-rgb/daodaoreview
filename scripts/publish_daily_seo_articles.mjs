import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const ARTICLES_PATH = path.resolve('src/data/seo_articles.json');

function getShingles(article) {
  const fullText = [
    article.headline || '',
    ...(article.blocks || []).flatMap((b) => [
      b.heading || '',
      ...(b.paragraphs || []),
      ...(b.bullets || []),
      ...(b.numberedItems || []),
    ]),
  ]
    .join(' ')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const set = new Set();
  for (let i = 0; i < fullText.length - 2; i++) {
    set.add(`${fullText[i]} ${fullText[i + 1]} ${fullText[i + 2]}`);
  }
  return set;
}

async function main() {
  if (!fs.existsSync(ARTICLES_PATH)) {
    throw new Error(`Không tìm thấy file ${ARTICLES_PATH}`);
  }

  const articlesMap = JSON.parse(fs.readFileSync(ARTICLES_PATH, 'utf-8'));
  const entries = Object.entries(articlesMap);

  // 1. Kiểm định cấu trúc & chống trùng lặp câu chữ (3-gram Jaccard < 20%)
  for (const [slug, art] of entries) {
    if (!art.headline || !art.metaDescription || !Array.isArray(art.blocks) || art.blocks.length < 2) {
      throw new Error(`Bài viết "${slug}" thiếu cấu trúc bắt buộc (headline, metaDescription, >= 2 blocks).`);
    }
  }

  let headArticlesMap = {};
  try {
    const headRaw = execSync('git show HEAD:src/data/seo_articles.json', { encoding: 'utf-8', maxBuffer: 50 * 1024 * 1024 });
    headArticlesMap = JSON.parse(headRaw);
  } catch {
    headArticlesMap = {};
  }

  const targetSlugSet = new Set();
  for (const [slug, art] of entries) {
    if (!headArticlesMap[slug] || JSON.stringify(headArticlesMap[slug]) !== JSON.stringify(art)) {
      targetSlugSet.add(slug);
    }
  }
  if (targetSlugSet.size === 0) {
    for (const [slug] of entries.slice(-10)) {
      targetSlugSet.add(slug);
    }
  }

  let maxOverlap = 0;
  let maxPair = '';
  const shingleCache = entries.map(([slug, art]) => [slug, getShingles(art)]);
  for (let i = 0; i < shingleCache.length; i++) {
    const [slugA, sA] = shingleCache[i];
    for (let j = i + 1; j < shingleCache.length; j++) {
      const [slugB, sB] = shingleCache[j];
      // Chỉ kiểm định các bài mới thêm hoặc vừa chỉnh sửa so với toàn bộ kho bài viết (tránh kẹt bởi các cặp mẫu cũ trước đó)
      if (!targetSlugSet.has(slugA) && !targetSlugSet.has(slugB)) continue;
      if (!sA.size || !sB.size) continue;
      let inter = 0;
      for (const x of sA) if (sB.has(x)) inter++;
      const jac = inter / (sA.size + sB.size - inter);
      if (jac > maxOverlap) {
        maxOverlap = jac;
        maxPair = `${slugA} <-> ${slugB}`;
      }
      if (jac >= 0.2) {
        throw new Error(`Phát hiện trùng lặp nội dung ${(jac * 100).toFixed(1)}% vượt ngưỡng 20%: ${slugA} <-> ${slugB}`);
      }
    }
  }
  console.log(`✅ Kiểm định ${targetSlugSet.size} bài mới/cập nhật trên kho ${entries.length} bài SEO đạt chuẩn (trùng lặp tối đa ${(maxOverlap * 100).toFixed(2)}%: ${maxPair || 'N/A'})`);

  // 2. Đồng bộ các bài mới / thay đổi lên Cloudflare R2
  execSync('node scripts/sync_articles_to_r2.mjs', { stdio: 'inherit' });

  // 3. Kiểm tra thực tế tối đa 10 bài mới nhất trên https://daodaoreview.com
  const latestSlugs = entries.slice(-10).map(([slug]) => slug);
  let verified = 0;
  for (const slug of latestSlugs) {
    const res = await fetch(`https://daodaoreview.com/watch/${slug}`, {
      signal: AbortSignal.timeout(15000),
    });
    const html = await res.text();
    if (res.status === 200 && html.includes('<article') && html.includes('"@type":"Article"')) {
      verified++;
    } else {
      console.warn(`⚠️ Kiểm tra chưa khớp cho /watch/${slug} (HTTP ${res.status})`);
    }
  }
  console.log(`🌐 Đã xác minh trực tiếp ${verified}/${latestSlugs.length} trang bài viết mới nhất trên https://daodaoreview.com`);

  // 4. Lưu và đẩy bản sao lưu seo_articles.json lên GitHub nếu có thay đổi
  const gitDiff = execSync('git status --porcelain src/data/seo_articles.json', { encoding: 'utf-8' }).trim();
  if (gitDiff) {
    const today = new Date().toISOString().split('T')[0];
    execSync('git add src/data/seo_articles.json', { stdio: 'inherit' });
    execSync(`git commit -m "Daily 3AM SEO: Add deep analysis articles (${today})"`, { stdio: 'inherit' });
    execSync('git push origin main', { stdio: 'inherit' });
    console.log('🚀 Đã commit & push src/data/seo_articles.json lên GitHub main!');
  } else {
    console.log('ℹ️ Không có thay đổi mới cần commit lên GitHub.');
  }
}

main().catch((err) => {
  console.error('❌ Lỗi khi xuất bản bài SEO hằng ngày:', err.message);
  process.exit(1);
});
