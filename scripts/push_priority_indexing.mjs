import fs from 'fs';
import path from 'path';

const HOST = 'daodaoreview.com';
const BASE_URL = `https://${HOST}`;
const INDEXNOW_KEY = '5d1a03a3348433d435e89b34514de8f0';
const KEY_LOCATION = `${BASE_URL}/${INDEXNOW_KEY}.txt`;
const WATCHLIST_PATH = path.resolve('src/data/priority_watchlist.json');
const GOOGLEBOT_UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

async function postIndexNow(endpoint, urls) {
  const payload = {
    host: HOST,
    key: INDEXNOW_KEY,
    keyLocation: KEY_LOCATION,
    urlList: urls,
  };
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
    const text = await res.text().catch(() => '');
    return { endpoint, status: res.status, body: text.slice(0, 160) };
  } catch (err) {
    return { endpoint, status: 0, body: err?.message || String(err) };
  }
}

async function fetchAsGooglebot(url) {
  try {
    const t0 = Date.now();
    const res = await fetch(url, {
      headers: { 'User-Agent': GOOGLEBOT_UA, Accept: 'text/html,application/xml;q=0.9,*/*;q=0.8' },
      signal: AbortSignal.timeout(15000),
    });
    const text = await res.text();
    return { url, status: res.status, ms: Date.now() - t0, text };
  } catch (err) {
    return { url, status: 0, ms: 0, text: '', error: err?.message || String(err) };
  }
}

async function main() {
  const watchlist = fs.existsSync(WATCHLIST_PATH)
    ? JSON.parse(fs.readFileSync(WATCHLIST_PATH, 'utf8'))
    : [];
  const prioritySlugs = (Array.isArray(watchlist) ? watchlist : [])
    .filter((w) => w && w.active !== false && w.slug)
    .map((w) => w.slug)
    .reverse();

  const priorityWatchUrls = prioritySlugs.map((sl) => `${BASE_URL}/watch/${sl}`);
  const submitUrls = [
    `${BASE_URL}/`,
    ...priorityWatchUrls,
    `${BASE_URL}/priority-sitemap.xml`,
    `${BASE_URL}/sitemap.xml`,
    `${BASE_URL}/video-sitemap.xml`,
    `${BASE_URL}/feed.xml`,
  ];

  console.log(`🚀 Submitting ${submitUrls.length} priority URLs via IndexNow (key: ${INDEXNOW_KEY})...`);
  submitUrls.forEach((u, i) => console.log(`   ${i + 1}. ${u}`));

  const endpoints = [
    'https://www.bing.com/indexnow',
    'https://api.indexnow.org/indexnow',
    'https://yandex.com/indexnow',
  ];

  const indexNowResults = await Promise.all(endpoints.map((ep) => postIndexNow(ep, submitUrls)));
  console.log('\n📡 IndexNow Submission Results:');
  for (const r of indexNowResults) {
    const ok = r.status === 200 || r.status === 202;
    console.log(`   ${ok ? '✅' : '❌'} ${r.endpoint} -> HTTP ${r.status}${r.body ? ` (${r.body})` : ''}`);
  }

  console.log('\n🤖 Verifying Live Accessibility & Signals as Googlebot/2.1...');
  const hubChecks = [
    `${BASE_URL}/`,
    `${BASE_URL}/priority-sitemap.xml`,
    `${BASE_URL}/feed.xml`,
    `${BASE_URL}/sitemap.xml`,
    `${BASE_URL}/video-sitemap.xml`,
  ];

  const hubResponses = new Map();
  for (const hubUrl of hubChecks) {
    const r = await fetchAsGooglebot(hubUrl);
    hubResponses.set(hubUrl, r);
    const has1102 = r.text.includes('Error 1102');
    console.log(`   ${r.status === 200 && !has1102 ? '✅' : '❌'} ${hubUrl} -> HTTP ${r.status} (${r.ms}ms, ${(r.text.length / 1024).toFixed(1)} KB)${has1102 ? ' [ERROR 1102!]' : ''}`);
  }

  console.log('\n🎯 Priority Watchlist Slug Verification (Googlebot/2.1):');
  for (const slug of prioritySlugs) {
    const watchUrl = `${BASE_URL}/watch/${slug}`;
    const r = await fetchAsGooglebot(watchUrl);
    const hasCanonical = r.text.includes(`rel="canonical"`) && r.text.includes(slug);
    const hasVideoSchema = r.text.includes('VideoObject');
    const hasArticleSchema = r.text.includes('"@type":"Article"') || r.text.includes('"@type": "Article"');
    const has1102 = r.text.includes('Error 1102');

    const posHome = (hubResponses.get(`${BASE_URL}/`)?.text || '').indexOf(slug);
    const posPri = (hubResponses.get(`${BASE_URL}/priority-sitemap.xml`)?.text || '').indexOf(slug);
    const posFeed = (hubResponses.get(`${BASE_URL}/feed.xml`)?.text || '').indexOf(slug);
    const posSm = (hubResponses.get(`${BASE_URL}/sitemap.xml`)?.text || '').indexOf(slug);
    const posVsm = (hubResponses.get(`${BASE_URL}/video-sitemap.xml`)?.text || '').indexOf(slug);

    console.log(`   • ${slug}`);
    console.log(`     HTTP ${r.status} (${r.ms}ms) | canonical=${hasCanonical} | VideoObject=${hasVideoSchema} | Article=${hasArticleSchema}${has1102 ? ' | ERROR 1102!' : ''}`);
    console.log(`     Positions (bytes): /=${posHome} | priority-sitemap=${posPri} | feed=${posFeed} | sitemap=${posSm} | video-sitemap=${posVsm}`);
  }
}

main().catch((err) => {
  console.error('❌ Fatal error:', err);
  process.exit(1);
});
