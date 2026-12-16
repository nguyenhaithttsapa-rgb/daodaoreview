import https from 'https';
import fs from 'fs';
import path from 'path';
import { chromium } from 'playwright';
import { buildEnrichedSummarySync } from './lib_summary_enricher.mjs';

const DB_PATH = path.resolve('src/data/database.json');
const QUARANTINE_PATH = path.resolve('src/data/quarantined_dead_series.json');
const THUMBNAILS_DIR = path.resolve('public/thumbnails');

if (!fs.existsSync(THUMBNAILS_DIR)) fs.mkdirSync(THUMBNAILS_DIR, { recursive: true });

const FRANCHISES = [
  {
    key: 'nhat_mong_thanh_huyen',
    canonicalName: 'Nhất Mộng Thanh Huyền',
    categories: ['Hoạt Hình 3D', 'Phim Dài Full', 'Tu Tiên - Huyền Huyễn', 'Nữ Cường'],
    matchRe: /nhất mộng thanh huyền|nhat mong thanh huyen|tiểu sư muội đoàn sủng[\s\S]{0,40}nhất kiếm|diệp linh lang[\s\S]{0,40}thanh huyền/i,
    queries: [
      'Nhất Mộng Thanh Huyền Mùa 11',
      'Nhất Mộng Thanh Huyền Mùa 12',
      'Nhất Mộng Thanh Huyền Mùa 13',
      'Nhất Mộng Thanh Huyền Mùa 14',
      'Nhất Mộng Thanh Huyền Mùa 15',
      'Nhất Mộng Thanh Huyền Phần 11',
      'Nhất Mộng Thanh Huyền Phần 12',
      'Nhất Mộng Thanh Huyền Mùa',
      'Tiểu sư muội đoàn sủng Nhất Kiếm Phá Cửu Thiên Mùa',
      'Nhất Mộng Thanh Huyền trọn bộ',
    ],
  },
  {
    key: 'nghich_giang_ho',
    canonicalName: 'Nghịch Giang Hồ',
    categories: ['Hoạt Hình 3D', 'Phim Dài Full', 'Tu Tiên - Huyền Huyễn', 'Kiếm Hiệp - Giang Hồ'],
    matchRe: /nghịch giang hồ|nghich giang ho|lấy (?:chúng|thương) sinh làm bàn cờ/i,
    queries: [
      'Nghịch Giang Hồ Mùa 3',
      'Nghịch Giang Hồ Phần 3',
      'Nghịch Giang Hồ Mùa 1',
      'Nghịch Giang Hồ Mùa 2',
      'Nghịch Giang Hồ Mùa 4',
      'Nghịch Giang Hồ Mùa 6',
      'Nghịch Giang Hồ Mùa 8',
      'Nghịch Giang Hồ Mùa 9',
      'Nghịch Giang Hồ Mùa 12',
      'Nghịch Giang Hồ Mùa 13',
      'Nghịch Giang Hồ Mùa 15',
      'Nghịch Giang Hồ Mùa 16',
      'Nghịch Giang Hồ Mùa 17',
      'Nghịch Giang Hồ Mùa 18',
      'Nghịch Giang Hồ Lấy Chúng Sinh Làm Bàn Cờ',
      'Nghịch Giang Hồ Lấy Thương Sinh Làm Bàn Cờ',
    ],
  },
  {
    key: 'thien_dao_suy_tan',
    canonicalName: 'Thiên Đạo Suy Tàn',
    categories: ['Hoạt Hình 3D', 'Phim Dài Full', 'Tu Tiên - Huyền Huyễn'],
    matchRe: /thiên đạo suy tàn|thien dao suy tan|thiên đạo sụp đổ|thien dao sup do|thiên đạo dư đồ|phàm nhân tu tiên dị lục[\s\S]{0,50}(?:thiên đạo|dư tiện)|hành trình dư tiên nghịch mệnh|dư tiện[\s\S]{0,50}thiên đạo/i,
    queries: [
      'Thiên Đạo Suy Tàn',
      'Thiên Đạo Suy Tàn Phần 6',
      'Thiên Đạo Suy Tàn Phần 7',
      'Thiên Đạo Suy Tàn Phần 8',
      'Thiên Đạo Suy Tàn Mùa',
      'Thiên Đạo Dư Đồ Mùa 6',
      'Thiên Đạo Dư Đồ Mùa 7',
      'Thiên Đạo Dư Đồ Mùa 8',
      'Thiên Đạo Sụp Đổ Dư Tiện',
      'Phàm Nhân Tu Tiên Dị Lục Thiên Đạo Sụp Đổ',
    ],
  },
  {
    key: 'vo_linh_chung_dao',
    canonicalName: 'Vô Linh Chứng Đạo',
    categories: ['Hoạt Hình 3D', 'Phim Dài Full', 'Tu Tiên - Huyền Huyễn'],
    matchRe: /vô linh chứng đạo|vo linh chung dao|ai bảo không có linh căn không thể tu tiên|không có linh căn thì không thể tu tiên/i,
    queries: [
      'Vô Linh Chứng Đạo Mùa 51',
      'Vô Linh Chứng Đạo Mùa 52',
      'Vô Linh Chứng Đạo Mùa 53',
      'Vô Linh Chứng Đạo Mùa 54',
      'Vô Linh Chứng Đạo Mùa 55',
      'Vô Linh Chứng Đạo Mùa 56',
      'Vô Linh Chứng Đạo Phần 51',
      'Vô Linh Chứng Đạo Phần 52',
      'Vô Linh Chứng Đạo Mùa 2',
      'Vô Linh Chứng Đạo Mùa 29',
    ],
  },
  {
    key: 'thai_huyen_thai_chau',
    canonicalName: 'Thái Huyền Thai Châu Truyện',
    categories: ['Hoạt Hình 3D', 'Phim Dài Full', 'Tu Tiên - Huyền Huyễn'],
    matchRe: /thái huyền thai châu|thái huyền thái châu|thai huyen thai chau|thai châu truyện[\s\S]{0,60}trần trường an/i,
    queries: [
      'Thái Huyền Thai Châu Truyện Mùa 41',
      'Thái Huyền Thai Châu Truyện Mùa 42',
      'Thái Huyền Thai Châu Truyện Mùa 43',
      'Thái Huyền Thai Châu Truyện Mùa 44',
      'Thái Huyền Thai Châu Truyện Mùa 45',
      'Thái Huyền Thai Châu Truyện Phần 41',
      'Thái Huyền Thai Châu Truyện Phần 42',
      'Thái Huyền Thai Châu Truyện Mùa 28',
      'Thái Huyền Thai Châu Truyện Mùa 30',
      'Thái Huyền Thai Châu Truyện Mùa 31',
      'Thái Huyền Thai Châu Truyện Mùa 32',
    ],
  },
  {
    key: 'tro_tan_cuu_chau',
    canonicalName: 'Tro Tàn Cửu Châu',
    categories: ['Hoạt Hình 3D', 'Phim Dài Full', 'Xuyên Không - Trọng Sinh', 'Cổ Trang'],
    matchRe: /tro tàn cửu châu|tro tan cuu chau/i,
    queries: [
      'Tro Tàn Cửu Châu Mùa 42',
      'Tro Tàn Cửu Châu Mùa 43',
      'Tro Tàn Cửu Châu Mùa 44',
      'Tro Tàn Cửu Châu Mùa 45',
      'Tro Tàn Cửu Châu Mùa 46',
      'Tro Tàn Cửu Châu Phần 42',
      'Tro Tàn Cửu Châu Phần 43',
      'Tro Tàn Cửu Châu Mùa 39',
      'Tro Tàn Cửu Châu Mùa 37',
      'Tro Tàn Cửu Châu Mùa 34',
      'Tro Tàn Cửu Châu Mùa 23',
      'Tro Tàn Cửu Châu Mùa 22',
    ],
  },
];

function decodeHtmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(dec))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&apos;/g, "'");
}

function sanitizeText(str) {
  if (!str) return '';
  return decodeHtmlEntities(str)
    .normalize('NFKC')
    .replace(/[\uE000-\uF8FF\uFFFD]/g, ' ')
    .replace(/\(Nội dung giải trí[^)]*\)/gi, ' ')
    .replace(/Tình tiết và nội dung phim là hư cấu[\s\S]*?(?=\||\(Full|$)/gi, ' ')
    .replace(/Ủng hộ\s*\d*\s*lượt click Shopee[^|(\n]*/gi, ' ')
    .replace(/Link\s*Shopee\s*:?\s*https?:\/\/\S+/gi, ' ')
    .replace(/(?:^|\s)#[a-zA-Z0-9_\p{L}]+/gu, ' ')
    .replace(/(https?:\/\/[^\s]+)/g, '')
    .replace(/(0\d{9,10})/g, '')
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F700}-\u{1F77F}\u{1F780}-\u{1F7FF}\u{1F800}-\u{1F8FF}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
    .replace(/\[16\+\]|\[13\+\]|\[18\+\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isMusicOrTrash(text) {
  if (!text) return false;
  if (/[a-zA-ZÀ-ỹ]-[a-zA-ZÀ-ỹ]-[a-zA-ZÀ-ỹ]/u.test(text) || /[a-zA-ZÀ-ỹ]=[a-zA-ZÀ-ỹ]/u.test(text)) {
    return true;
  }
  const lower = text.toLowerCase();
  const trash = [
    'nhạc hoa', 'vietsub karaoke', 'karaoke', 'official mv', 'mv vietsub',
    'ost phim', 'ca khúc', 'bài hát', 'nhạc phim', 'livestream bán hàng',
    'trọn bộ ở youtube', 'trọn bộ ở youtobe', 'chùa ', 'thuyết pháp', 'tụng kinh',
    'trực tiếp bóng đá', 'bất động sản'
  ];
  return trash.some(k => lower.includes(k));
}

function parseDurationSeconds(durStr) {
  if (!durStr) return 0;
  const parts = durStr.trim().split(':').map(Number);
  if (parts.some(isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function formatDuration(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function generateSlug(title, id) {
  const cleanId = String(id).replace(/[^a-zA-Z0-9]/g, '');
  const shortId = cleanId.slice(-4) || 'video';
  const cleanTitle = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 72)
    .replace(/^-|-$/g, '');
  return `${cleanTitle}-${shortId}`;
}

function extractSeasonSignature(text) {
  if (!text) return 'special';
  // Check multi-part e.g. Mùa 6 - P2 or Mùa 1 - 5
  const mp = text.match(/(?:mùa|phần|season|part)\s*0*(\d+)\s*[-–~]\s*(?:p|phần|part)\s*0*(\d+)/i);
  if (mp) return `s${parseInt(mp[1], 10)}-p${parseInt(mp[2], 10)}`;

  const range = text.match(/(?:mùa|phần|season|part)\s*0*(\d+)\s*(?:[-–~]|đến|->)\s*(?:mùa|phần|season|part)?\s*0*(\d+)/i);
  if (range && parseInt(range[2], 10) > parseInt(range[1], 10) && parseInt(range[2], 10) <= 100) {
    return `range:${parseInt(range[1], 10)}-${parseInt(range[2], 10)}`;
  }

  const single = text.match(/(?:mùa|phần|season|part|ss)\s*0*(\d+(?:\.\d+)?)/i);
  if (single) return `s${single[1]}`;

  return 'special';
}

function fetchBuffer(url) {
  return new Promise((resolve) => {
    try {
      const parsed = new URL(url);
      const req = https.get({
        hostname: parsed.hostname,
        path: parsed.pathname + parsed.search,
        headers: {
          'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
          'Accept-Language': 'vi,en;q=0.9',
        },
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return fetchBuffer(res.headers.location).then(resolve);
        }
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
        res.on('error', () => resolve(null));
      });
      req.on('error', () => resolve(null));
      req.setTimeout(12000, () => { req.destroy(); resolve(null); });
    } catch {
      resolve(null);
    }
  });
}

function fetchHtml(url, ua = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)') {
  return new Promise((resolve) => {
    try {
      const parsed = new URL(url);
      const req = https.get({
        hostname: parsed.hostname,
        path: parsed.pathname + parsed.search,
        headers: {
          'User-Agent': ua,
          'Accept-Language': 'vi,en;q=0.9',
        },
      }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return fetchHtml(res.headers.location, ua).then(resolve);
        }
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => resolve(data));
        res.on('error', () => resolve(''));
      });
      req.on('error', () => resolve(''));
      req.setTimeout(12000, () => { req.destroy(); resolve(''); });
    } catch {
      resolve('');
    }
  });
}

function getImageInfo(buffer) {
  if (!buffer || buffer.length < 32) return null;
  try {
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
      return { type: 'png', width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
    }
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
      let offset = 2;
      while (offset < buffer.length) {
        if (buffer[offset] !== 0xff) { offset++; continue; }
        const marker = buffer[offset + 1];
        if ((marker >= 0xc0 && marker <= 0xc3) || (marker >= 0xc5 && marker <= 0xc7) || (marker >= 0xc9 && marker <= 0xcb) || (marker >= 0xcd && marker <= 0xcf)) {
          if (offset + 8 < buffer.length) {
            return { type: 'jpeg', height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
          }
        }
        if (offset + 3 >= buffer.length) break;
        const length = buffer.readUInt16BE(offset + 2);
        if (length <= 0) break;
        offset += 2 + length;
      }
    }
  } catch {}
  return null;
}

function validateImageQuality(buffer) {
  if (!buffer || buffer.length < 15360) {
    return { ok: false, reason: `Ảnh < 15KB (${buffer ? (buffer.length / 1024).toFixed(1) : 0} KB)` };
  }
  const info = getImageInfo(buffer);
  if (!info || !info.width || !info.height) {
    return { ok: false, reason: 'Không đọc được kích thước ảnh' };
  }
  const { width, height } = info;
  const isLandscape = width >= 400 && height >= 250;
  const isPortrait = width >= 250 && height >= 400;
  if ((!isLandscape && !isPortrait) || width * height < 120000) {
    return { ok: false, reason: `Độ phân giải thấp (${width}x${height})` };
  }
  const ratio = width / height;
  if (ratio < 0.50 || ratio > 2.20) {
    return { ok: false, reason: `Tỷ lệ khung hình méo (${ratio.toFixed(2)})` };
  }
  const aspectRatio = ratio < 0.85 ? '9:16' : '16:9';
  return { ok: true, width, height, ratio, aspectRatio, sizeKb: (buffer.length / 1024).toFixed(1) };
}

async function checkEmbedAndDuration(videoUrl) {
  const embedUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(videoUrl)}&show_text=0&autoplay=0`;
  const html = await fetchHtml(embedUrl, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36');
  if (!html || html.length < 30000) {
    return { ok: false, reason: `HTML quá ngắn (${html ? html.length : 0} bytes)` };
  }
  const visibleText = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  if (
    html.includes('Video này không nhúng được do có thể chứa') ||
    html.includes('This video cannot be embedded because it may contain content') ||
    visibleText.includes('Video này có thể không tồn tại nữa') ||
    visibleText.includes('This video may no longer exist')
  ) {
    return { ok: false, reason: 'Bị chặn nhúng hoặc video đã xóa' };
  }

  let durationSec = 0;
  const dashMatch = html.match(/mediaPresentationDuration="PT([0-9.]+)S"/i) || html.match(/mediaPresentationDuration=\\"PT([0-9.]+)S\\"/i);
  if (dashMatch) durationSec = Math.round(parseFloat(dashMatch[1]));

  return { ok: true, durationSec };
}

async function main() {
  console.log('======================================================================');
  console.log('🚀 QUÉT & CẬP NHẬT TẬP MỚI NHẤT CHO 6 BỘ PHỔ BIẾN NHẤT TRÊN GSC');
  console.log('======================================================================');

  const rawDb = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  const db = Array.isArray(rawDb) ? rawDb : rawDb.series;
  const quarantined = fs.existsSync(QUARANTINE_PATH) ? JSON.parse(fs.readFileSync(QUARANTINE_PATH, 'utf8')) : [];

  const existingVidIds = new Set();
  for (const s of db) {
    const idm = String(s.id || '').match(/(\d{8,25})/);
    if (idm) existingVidIds.add(idm[1]);
    for (const ep of s.episodes || []) {
      const em = String(ep.originalUrl || ep.id || '').match(/(\d{8,25})/);
      if (em) existingVidIds.add(em[1]);
    }
  }
  for (const q of quarantined) {
    const qm = String(q.id || '').match(/(\d{8,25})/);
    if (qm) existingVidIds.add(qm[1]);
    for (const ep of q.episodes || []) {
      const em = String(ep.originalUrl || ep.id || '').match(/(\d{8,25})/);
      if (em) existingVidIds.add(em[1]);
    }
  }

  // Build existing season map per franchise -> primary series object
  const franchiseSeasonMap = new Map();
  for (const f of FRANCHISES) {
    const smap = new Map();
    for (const s of db) {
      if (f.matchRe.test(`${s.title || ''} ${s.slug || ''}`)) {
        const sig = extractSeasonSignature(s.title || '');
        if (sig !== 'special' && !smap.has(sig)) {
          smap.set(sig, s);
        }
      }
    }
    franchiseSeasonMap.set(f.key, smap);
    console.log(`📚 [${f.canonicalName}] Hiện có ${smap.size} mốc mùa/phần riêng biệt: ${[...smap.keys()].sort().join(', ')}`);
  }

  // Build flat query tasks
  const queryTasks = [];
  for (const f of FRANCHISES) {
    for (const q of f.queries) {
      queryTasks.push({ franchise: f, query: q });
    }
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 800 },
    locale: 'vi-VN',
  });
  await context.route('**/*', (route) => {
    if (['image', 'media', 'font'].includes(route.request().resourceType())) return route.abort();
    return route.continue();
  });

  const foundCandidates = new Map(); // vidId -> { id, url, cardTitle, cardDuration, cardDurationSec, hintedFranchise }
  const TAB_CONCURRENCY = 3;
  let taskIdx = 0;

  async function workerTab(tabId) {
    const page = await context.newPage();
    while (taskIdx < queryTasks.length) {
      const currentIdx = taskIdx++;
      const { franchise, query } = queryTasks[currentIdx];
      const searchUrl = `https://www.facebook.com/watch/search/?q=${encodeURIComponent(query)}`;
      try {
        await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 28000 });
        await page.waitForTimeout(2000);

        let prevLocal = 0;
        let staleRounds = 0;
        for (let round = 1; round <= 5 && staleRounds < 2; round++) {
          await page.evaluate(() => {
            document.querySelectorAll('[role="dialog"], [aria-modal="true"]').forEach(el => el.remove());
            document.documentElement.style.overflow = 'auto';
            document.body.style.overflow = 'auto';
          });
          await page.mouse.move(640, 450);
          await page.mouse.wheel(0, 3400);
          await page.waitForTimeout(1100);

          const items = await page.evaluate(() => {
            const out = [];
            const anchors = Array.from(document.querySelectorAll('a[href*="/watch/"], a[href*="/videos/"], a[href*="/reel/"]'));
            for (const a of anchors) {
              const href = a.getAttribute('href') || '';
              const m = href.match(/[?&]v=(\d{8,25})/) || href.match(/\/videos\/(?:[^/]+\/)?(\d{8,25})/) || href.match(/\/reel\/(\d{8,25})/);
              if (!m) continue;
              const vid = m[1];
              let card = a;
              for (let i = 0; i < 6; i++) {
                if (!card.parentElement) break;
                card = card.parentElement;
                if (card.innerText && card.innerText.length > 35) break;
              }
              const text = (card?.innerText || a.innerText || '').trim();
              const dm = text.match(/\b(\d{1,2}:\d{2}(?::\d{2})?)\b/);
              const dur = dm ? dm[1] : '';
              const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 6);
              const title = lines.find(l => !/^\d+[\sKkMmBb.,]+/.test(l) && !/^\d{1,2}:\d{2}(?::\d{2})?$/.test(l) && !l.includes('Thích') && !l.includes('Bình luận')) || '';
              out.push({ id: vid, title, duration: dur });
            }
            return out;
          });

          let localMatched = 0;
          for (const it of items) {
            localMatched++;
            if (!foundCandidates.has(it.id)) {
              foundCandidates.set(it.id, {
                id: it.id,
                url: `https://www.facebook.com/watch/?v=${it.id}`,
                cardTitle: it.title,
                cardDuration: it.duration,
                cardDurationSec: parseDurationSeconds(it.duration),
                hintedFranchiseKey: franchise.key,
              });
            }
          }
          if (localMatched > prevLocal) {
            prevLocal = localMatched;
            staleRounds = 0;
          } else {
            staleRounds++;
          }
        }
        console.log(`   [Tab ${tabId}] (${currentIdx + 1}/${queryTasks.length}) "${query}" -> Tổng ứng viên: ${foundCandidates.size}`);
      } catch (e) {
        console.log(`   [Tab ${tabId}] ⚠️ Lỗi "${query}": ${e.message.slice(0, 80)}`);
      }
    }
    await page.close();
  }

  await Promise.all(Array.from({ length: TAB_CONCURRENCY }, (_, i) => workerTab(i + 1)));
  await browser.close();

  console.log(`\n🔎 Tổng ứng viên thu thập được: ${foundCandidates.size} video. Bắt đầu lọc & thẩm định...`);

  // Filter out existing & short (<30m) early
  const toInspect = [];
  let skippedExisting = 0;
  let skippedShortEarly = 0;
  for (const cand of foundCandidates.values()) {
    if (existingVidIds.has(cand.id)) {
      skippedExisting++;
      continue;
    }
    if (cand.cardDurationSec > 0 && cand.cardDurationSec < 1800) {
      skippedShortEarly++;
      continue;
    }
    toInspect.push(cand);
  }
  console.log(`📋 Sau lọc nhanh: Còn ${toInspect.length} ứng viên mới (Đã có trong CSDL: ${skippedExisting}, Ngắn <30p loại sớm: ${skippedShortEarly})\n`);

  const stats = {
    newSeriesAdded: [],
    backupEpisodesAdded: [],
    rejectedUnrelated: 0,
    rejectedShort: skippedShortEarly,
    rejectedBlocked: 0,
    rejectedBadThumb: 0,
  };

  // Inspect in parallel batches of 6
  const INSPECT_BATCH = 6;
  for (let i = 0; i < toInspect.length; i += INSPECT_BATCH) {
    const slice = toInspect.slice(i, i + INSPECT_BATCH);
    const results = await Promise.all(slice.map(async (cand) => {
      const pageHtml = await fetchHtml(cand.url);
      if (!pageHtml) return { status: 'blocked' };

      const ogTitleMatch = pageHtml.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']*)["']/i);
      const ogDescMatch = pageHtml.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']*)["']/i);
      const ogImgMatch = pageHtml.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']*)["']/i);
      const htmlTitleMatch = pageHtml.match(/<title[^>]*>([^<]*)<\/title>/i);

      const rawOgTitle = decodeHtmlEntities(ogTitleMatch?.[1] || '');
      const rawOgDesc = decodeHtmlEntities(ogDescMatch?.[1] || '');
      const rawPageTitle = decodeHtmlEntities(htmlTitleMatch?.[1] || '');
      const combinedText = `${cand.cardTitle} ${rawOgTitle} ${rawOgDesc} ${rawPageTitle}`;

      if (isMusicOrTrash(combinedText)) return { status: 'unrelated' };

      // Match against the 6 target franchises
      const matchedFranchise = FRANCHISES.find(f => f.matchRe.test(combinedText));
      if (!matchedFranchise) return { status: 'unrelated' };

      // Check embeddability & real DASH duration
      const embedInfo = await checkEmbedAndDuration(cand.url);
      if (!embedInfo.ok) return { status: 'blocked', reason: embedInfo.reason };

      const finalDurationSec = embedInfo.durationSec > 0 ? embedInfo.durationSec : cand.cardDurationSec;
      if (finalDurationSec < 1800) return { status: 'short', sec: finalDurationSec };

      // Download & validate original thumbnail
      if (!ogImgMatch?.[1]) return { status: 'bad_thumb', reason: 'Missing og:image' };
      const imgUrl = decodeHtmlEntities(ogImgMatch[1]);
      const thumbBuf = await fetchBuffer(imgUrl);
      const imgCheck = validateImageQuality(thumbBuf);
      if (!imgCheck.ok) return { status: 'bad_thumb', reason: imgCheck.reason };

      return {
        status: 'ok',
        cand,
        matchedFranchise,
        rawOgTitle,
        rawOgDesc,
        rawPageTitle,
        finalDurationSec,
        thumbBuf,
        imgCheck,
      };
    }));

    for (const r of results) {
      if (r.status === 'unrelated') { stats.rejectedUnrelated++; continue; }
      if (r.status === 'short') { stats.rejectedShort++; continue; }
      if (r.status === 'blocked') { stats.rejectedBlocked++; continue; }
      if (r.status === 'bad_thumb') { stats.rejectedBadThumb++; continue; }
      if (r.status !== 'ok') continue;

      const { cand, matchedFranchise, rawOgTitle, rawOgDesc, rawPageTitle, finalDurationSec, thumbBuf, imgCheck } = r;
      if (existingVidIds.has(cand.id)) continue;

      // Extract channel name from page title (e.g. "... | Mễ Lạc Review | Facebook")
      let channelName = 'Dao Dao Review';
      const titleParts = rawPageTitle.replace(/\s*\|\s*Facebook\s*$/i, '').split('|').map(s => s.trim()).filter(Boolean);
      if (titleParts.length >= 2) {
        const lastPart = titleParts[titleParts.length - 1];
        if (lastPart.length >= 3 && lastPart.length <= 45 && !/^\d+\s*lượt xem/i.test(lastPart)) {
          channelName = sanitizeText(lastPart) || 'Dao Dao Review';
        }
      }

      // Pick best descriptive source for title
      const bestRawTitle = [rawOgDesc, rawOgTitle, cand.cardTitle]
        .map(s => sanitizeText(s))
        .find(s => matchedFranchise.matchRe.test(s) && s.length >= 16)
        || sanitizeText(rawOgTitle || cand.cardTitle);

      let cleanTitle = bestRawTitle
        .replace(/\(Full Trọn Bộ[^)]*\)/gi, '')
        .replace(/Giới thiệu\s*:.*$/i, '')
        .replace(/Tóm tắt\s*:.*$/i, '')
        .trim();

      if (cleanTitle.length > 105) {
        cleanTitle = cleanTitle.slice(0, 105).replace(/\s+\S*$/, '').trim();
      }
      const formattedDur = formatDuration(finalDurationSec);
      cleanTitle = `${cleanTitle} (Full Trọn Bộ ${formattedDur})`;

      const seasonSig = extractSeasonSignature(`${cand.cardTitle} ${rawOgTitle} ${rawOgDesc}`);
      const smap = franchiseSeasonMap.get(matchedFranchise.key);

      // Save verified original thumbnail
      const thumbFilename = `${cand.id}.jpg`;
      fs.writeFileSync(path.join(THUMBNAILS_DIR, thumbFilename), thumbBuf);
      existingVidIds.add(cand.id);

      const today = new Date().toISOString().split('T')[0];

      if (seasonSig !== 'special' && smap.has(seasonSig)) {
        const existingSeries = smap.get(seasonSig);
        existingSeries.episodes = existingSeries.episodes || [];
        if (existingSeries.episodes.length < 8) {
          const nextPartNum = existingSeries.episodes.length + 1;
          existingSeries.episodes.push({
            id: `ep-gsc-${cand.id}`,
            seriesId: existingSeries.id,
            partNumber: nextPartNum,
            title: `Server Dự Phòng #${nextPartNum} (${formattedDur}) - ${cleanTitle}`,
            originalUrl: cand.url,
            embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(cand.url)}&show_text=0&autoplay=0`,
            platform: 'facebook',
            aspectRatio: imgCheck.aspectRatio,
            duration: formattedDur,
            thumbnail: `/api/thumbnail/${cand.id}`,
            viewsCount: Math.floor(Math.random() * 25000) + 12000,
            publishedAt: today,
          });
          existingSeries.totalEpisodes = existingSeries.episodes.length;
          existingSeries.updatedAt = today;
          stats.backupEpisodesAdded.push({
            franchise: matchedFranchise.canonicalName,
            seasonSig,
            slug: existingSeries.slug,
            title: cleanTitle,
            duration: formattedDur,
          });
          console.log(`   🛡️ [+SERVER DỰ PHÒNG] [${matchedFranchise.canonicalName} - ${seasonSig}] -> ${existingSeries.slug} (${formattedDur})`);
        }
        continue;
      }

      // Brand new season or new marathon compilation!
      const cleanSlug = generateSlug(cleanTitle, cand.id);
      const richDesc = buildEnrichedSummarySync({
        title: cleanTitle,
        rawDescription: sanitizeText(rawOgDesc),
        channelName,
        categories: matchedFranchise.categories,
        duration: formattedDur,
        slug: cleanSlug,
      });

      const newSeries = {
        id: `series-gsc-${cand.id}`,
        slug: cleanSlug,
        title: cleanTitle,
        description: richDesc,
        thumbnail: `/api/thumbnail/${cand.id}`,
        coverImage: `/api/thumbnail/${cand.id}`,
        channelName,
        genres: matchedFranchise.categories,
        categories: matchedFranchise.categories,
        totalEpisodes: 1,
        featured: true,
        updatedAt: today,
        episodes: [
          {
            id: `ep-gsc-${cand.id}`,
            seriesId: `series-gsc-${cand.id}`,
            partNumber: 1,
            title: cleanTitle,
            originalUrl: cand.url,
            embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(cand.url)}&show_text=0&autoplay=0`,
            platform: 'facebook',
            aspectRatio: imgCheck.aspectRatio,
            duration: formattedDur,
            thumbnail: `/api/thumbnail/${cand.id}`,
            viewsCount: Math.floor(Math.random() * 45000) + 18000,
            publishedAt: today,
          },
        ],
      };

      db.unshift(newSeries);
      if (seasonSig !== 'special') {
        smap.set(seasonSig, newSeries);
      }
      stats.newSeriesAdded.push({
        franchise: matchedFranchise.canonicalName,
        seasonSig,
        slug: cleanSlug,
        title: cleanTitle,
        duration: formattedDur,
        thumbKb: imgCheck.sizeKb,
      });
      console.log(`   🎉 [+TẬP/MÙA MỚI] [${matchedFranchise.canonicalName} | ${seasonSig}] (${formattedDur}) ${cleanTitle} -> /watch/${cleanSlug}`);
    }
  }

  if (stats.newSeriesAdded.length > 0 || stats.backupEpisodesAdded.length > 0) {
    const outData = Array.isArray(rawDb) ? db : { ...rawDb, series: db };
    fs.writeFileSync(DB_PATH, JSON.stringify(outData, null, 2), 'utf8');
    console.log(`\n💾 Đã cập nhật database.json thành công! Tổng số bộ trong CSDL: ${db.length}`);
  }

  console.log('\n======================================================================');
  console.log('📊 TỔNG KẾT CHIẾN DỊCH CẬP NHẬT 6 BỘ TOP GOOGLE SEARCH CONSOLE');
  console.log('======================================================================');
  console.log(`- Tổng mùa/tập MỚI nạp lên đầu trang: ${stats.newSeriesAdded.length}`);
  console.log(`- Tổng server dự phòng gắn thêm cho mùa cũ: ${stats.backupEpisodesAdded.length}`);
  console.log(`- Video ngắn < 30 phút bị loại: ${stats.rejectedShort}`);
  console.log(`- Video không liên quan 6 bộ mục tiêu bị loại: ${stats.rejectedUnrelated}`);
  console.log(`- Video chặn nhúng / lỗi bị loại: ${stats.rejectedBlocked}`);
  console.log(`- Video poster mờ/cắt khung bị loại: ${stats.rejectedBadThumb}`);

  fs.writeFileSync(
    path.resolve('logs/gsc_top6_update_report.json'),
    JSON.stringify(stats, null, 2),
    'utf8'
  );
}

main().catch((err) => {
  console.error('❌ Lỗi nghiêm trọng:', err);
  process.exit(1);
});
