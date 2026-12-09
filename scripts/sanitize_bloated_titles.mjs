import fs from 'fs';
import path from 'path';

const DB_PATH = path.resolve('src/data/database.json');
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || '48777b1a8744f7681cd7e137985d181e';
const BUCKET_NAME = process.env.CLOUDFLARE_R2_BUCKET || 'daodaoreview';
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;

function decodeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;|&apos;/g, "'");
}

function toSmartTitleCaseIfShouting(text) {
  const letters = text.replace(/[^a-zA-ZÀ-ỹ]/g, '');
  if (letters.length < 22) return text;
  const upper = letters.replace(/[^A-ZÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ]/g, '');
  if (upper.length / letters.length > 0.72) {
    return text
      .toLowerCase()
      .replace(/(^|[\s\-–—:|("“«\[])(\p{L})/gu, (_, sep, ch) => `${sep}${ch.toUpperCase()}`)
      .replace(/\b(3d|ai|ceo|vip|sss|ss\d+|ost|hd)\b/gi, (m) => m.toUpperCase());
  }
  return text;
}

function cleanDatabaseTitle(raw) {
  if (!raw) return raw;
  const fullDurMatch = raw.match(/\(Full Trọn Bộ[^)]*\)/i);
  const fullDurSuffix = fullDurMatch ? ` ${fullDurMatch[0].trim()}` : '';

  let t = raw
    .normalize('NFKC')
    .replace(/[\uE000-\uF8FF\uFFFD]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/\*\*|__/g, ' ')
    .replace(/_{3,}|-{3,}|━{2,}/g, ' | ')
    .replace(/^\s*\[\d+\+\]\s*/g, '')
    .replace(/\(Nội dung giải trí hư cấu[^)]*\)/gi, ' ')
    .replace(
      /^\d[\d.,KMBkmb]*\s*(?:lượt\s*(?:xem|chia sẻ|thích)|views?|likes?|cảm xúc|reactions?|bình luận|comments?)(?:\s*[·•|\-]\s*\d[\d.,KMBkmb]*\s*(?:lượt\s*(?:xem|chia sẻ|thích)|views?|likes?|cảm xúc|reactions?|bình luận|comments?))*\s*[|·•\-]*\s*/i,
      ''
    )
    .replace(
      /^(?:\[[^\]]+\]\s*)?(?:Bảng phấn mắt|Phấn má hồng|Son kem lì|Sữa rửa mặt|Kem đánh răng|Kem chống nắng|Kem Blush|Serum hỗ trợ|Xịt dưỡng|MAQUILLAGE)[\s\S]*?(?=Mùa\s*\d+\s*:|Phần\s*\d+\s*:|Tập\s*\d+\s*:|Full\s*:|Xuyên\s+(?:Về|Không|Sách|Vào)|Trùng\s+Sinh|Trọng\s+Sinh|Tưởng\s+Về)/i,
      ''
    )
    .replace(/Cảm ơn mọi người đã luôn theo dõi[\s\S]*$/i, '')
    .replace(/S\.h\.o\.p\.e\.e[\s\S]*$/i, '')
    .replace(/Ủng hộ\s*\d*\s*lượt click Shopee[\s\S]*$/i, '')
    .replace(/\[SET ĐỒ NGỦ\][\s\S]*$/i, '')
    .replace(/\bBộ\s+(?:Đồ\s+Ngủ|pijama)[\s\S]*$/i, '')
    .replace(/(?:^|\s)#[\p{L}\p{N}_]+/gu, ' ')
    .replace(/\(Full Trọn Bộ[^)]*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const lastPipe = t.lastIndexOf(' | ');
  let channelTail = '';
  if (lastPipe >= 20) {
    const candTail = t.slice(lastPipe + 3).trim();
    if (candTail.length >= 2 && candTail.length <= 42) {
      channelTail = ` | ${candTail}`;
    }
    t = t.slice(0, lastPipe).trim();
  }

  if (t.length > 110) {
    const sentMatch = t.match(
      /^(.{18,120}?[!?.])(?:\s*((?:PHẦN|Phần|MÙA|Mùa|TẬP|Tập)\s*\d+(?:\s*[-–+]\s*\d+)*))?\s+/
    );
    if (sentMatch) {
      t = sentMatch[2] ? `${sentMatch[1].trim()} (${sentMatch[2].trim()})` : sentMatch[1].trim();
    } else {
      const cut = t.slice(0, 108);
      const sp = cut.lastIndexOf(' ');
      t = (sp >= 55 ? cut.slice(0, sp) : cut).replace(/[,:;–—\-|]+$/, '').trim();
    }
  }

  t = t.replace(/^[|·•\-:\s]+|[|·•\-:\s]+$/g, '').trim();
  t = toSmartTitleCaseIfShouting(t);
  if (!t) return raw;
  return `${t}${channelTail}${fullDurSuffix}`.trim();
}

async function main() {
  let db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));

  // Merge web-admin items from R2 first so nothing approved on /admin is lost
  if (API_TOKEN) {
    try {
      const r2Res = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${BUCKET_NAME}/objects/data/series-compact.json`,
        { headers: { Authorization: `Bearer ${API_TOKEN}` }, signal: AbortSignal.timeout(15000) }
      );
      if (r2Res.ok) {
        const remoteList = await r2Res.json();
        const localIds = new Set(db.map((s) => s.id));
        for (const rs of [...remoteList].reverse()) {
          if (
            rs &&
            rs.id &&
            !localIds.has(rs.id) &&
            (String(rs.id).startsWith('series-2am-') || /^series-\d+/.test(String(rs.id)))
          ) {
            db.unshift(rs);
            localIds.add(rs.id);
          }
        }
      }
    } catch {}
  }

  // Fix any "729K views • 12K likes" web-admin item by hydrating its og:description from Facebook
  for (const s of db) {
    if (/^\d[\d.,KMBkmb]*\s*(?:views?|likes?|lượt xem)/i.test(s.title || '')) {
      const vid = (s.id || '').match(/(\d{10,25})/)?.[1];
      if (vid) {
        try {
          const fbRes = await fetch(`https://www.facebook.com/watch/?v=${vid}`, {
            headers: { 'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)' },
            signal: AbortSignal.timeout(8000),
          });
          const html = await fbRes.text();
          const ogDesc = decodeHtml(html.match(/property="og:description" content="([^"]+)"/i)?.[1] || '').trim();
          if (ogDesc.length >= 10) {
            s.title = cleanDatabaseTitle(ogDesc);
          }
        } catch {}
      }
    }
  }

  let updatedTitles = 0;
  for (const s of db) {
    const next = cleanDatabaseTitle(s.title);
    if (next && next !== s.title) {
      s.title = next;
      if (Array.isArray(s.episodes) && s.episodes.length === 1) {
        s.episodes[0].title = next;
      }
      updatedTitles++;
    }
    if (s.description) {
      s.description = s.description.normalize('NFKC').replace(/[\uE000-\uF8FF\uFFFD]/g, '').trim();
    }
  }

  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  const over200After = db.filter((s) => (s.title || '').length > 200).length;
  const puaAfter = db.filter((s) => /[\uE000-\uF8FF]/.test(s.title || '')).length;
  console.log(JSON.stringify({ total: db.length, updatedTitles, over200After, puaAfter }, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
