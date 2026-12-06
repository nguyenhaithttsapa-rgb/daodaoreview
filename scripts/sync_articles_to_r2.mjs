import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || '48777b1a8744f7681cd7e137985d181e';
const BUCKET_NAME = process.env.CLOUDFLARE_R2_BUCKET || 'daodaoreview';
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;

const ARTICLES_PATH = path.resolve('src/data/seo_articles.json');
const MANIFEST_PATH = path.resolve('src/data/r2_articles_manifest.json');
const FORCE_FULL = process.argv.includes('--full');

function md5(str) {
  return crypto.createHash('md5').update(str).digest('hex');
}

async function putObjectR2(key, body) {
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  const url = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${BUCKET_NAME}/objects/${encodedKey}`;

  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${API_TOKEN}`,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
      body,
      signal: AbortSignal.timeout(20000),
    });
    if (res.ok) return true;
    const errText = await res.text().catch(() => '');
    if (attempt === 4) {
      throw new Error(`HTTP ${res.status} uploading ${key}: ${errText.slice(0, 200)}`);
    }
    await new Promise((r) => setTimeout(r, 600 * attempt));
  }
  return false;
}

async function main() {
  if (!API_TOKEN) {
    throw new Error('Missing CLOUDFLARE_API_TOKEN environment variable');
  }
  if (!fs.existsSync(ARTICLES_PATH)) {
    throw new Error(`Missing ${ARTICLES_PATH}`);
  }

  const articlesMap = JSON.parse(fs.readFileSync(ARTICLES_PATH, 'utf-8'));
  let manifest = {};
  if (!FORCE_FULL && fs.existsSync(MANIFEST_PATH)) {
    try {
      manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
    } catch {
      manifest = {};
    }
  }

  const slugs = Object.keys(articlesMap);
  let uploaded = 0;
  let skipped = 0;

  for (const slug of slugs) {
    const payload = JSON.stringify(articlesMap[slug]);
    const digest = md5(payload);
    if (!FORCE_FULL && manifest[slug] === digest) {
      skipped++;
      continue;
    }
    await putObjectR2(`articles/${slug}.json`, payload);
    manifest[slug] = digest;
    uploaded++;
    console.log(`✅ Uploaded R2 articles/${slug}.json (${payload.length} bytes)`);
  }

  const indexBody = JSON.stringify(
    slugs.map((slug) => ({
      slug,
      headline: articlesMap[slug].headline,
      updatedAt: articlesMap[slug].updatedAt,
    }))
  );
  await putObjectR2('data/seo-articles-index.json', indexBody);

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf-8');
  console.log(`🎉 Done! Uploaded: ${uploaded}, Skipped unchanged: ${skipped}, Total SEO articles: ${slugs.length}`);
}

main().catch((err) => {
  console.error('❌ Failed syncing SEO articles to R2:', err.message);
  process.exit(1);
});
