import { getCloudflareEnv } from '@/lib/cfEnv';

export const FB_BOT_UA = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
export const DISCORD_BOT_UA = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';
export const TELEGRAM_BOT_UA = 'TelegramBot (like TwitterBot)';
export const CHROME_DOC_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
export const CURL_UA = 'curl/8.4.0';

export function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isNaN(code) ? '' : String.fromCodePoint(code);
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isNaN(code) ? '' : String.fromCodePoint(code);
    })
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export function extractMetaContent(html: string, key: string): string {
  if (!html) return '';
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patternA = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["']`,
    'i'
  );
  const patternB = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i'
  );
  const raw = html.match(patternA)?.[1] || html.match(patternB)?.[1] || '';
  return decodeHtmlEntities(raw.trim());
}

export function extractCanonicalLink(html: string): string {
  if (!html) return '';
  const m =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1] ||
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i)?.[1] ||
    '';
  return decodeHtmlEntities(m.trim());
}

function isLikelyImageBytes(bytes: Uint8Array, contentType: string): boolean {
  if (!bytes || bytes.byteLength < 2048) return false;
  if (contentType.startsWith('image/')) return true;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return true;
  return false;
}

export async function cacheFacebookThumbnailInR2(cleanId: string, imageUrl: string): Promise<boolean> {
  if (!/^\d{6,25}$/.test(cleanId) || !imageUrl || !imageUrl.startsWith('http')) return false;
  try {
    const env = getCloudflareEnv();
    if (!env?.R2_BUCKET) return false;

    const imgRes = await fetch(imageUrl, {
      headers: { 'User-Agent': FB_BOT_UA },
      redirect: 'follow',
      signal: AbortSignal.timeout(7000),
    });
    if (!imgRes.ok) return false;

    const contentType = (imgRes.headers.get('content-type') || 'image/jpeg').split(';')[0].trim().toLowerCase();
    const buf = await imgRes.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (!isLikelyImageBytes(bytes, contentType)) return false;

    await env.R2_BUCKET.put(`thumbnails/${cleanId}.jpg`, buf, {
      httpMetadata: {
        contentType: contentType.startsWith('image/') ? contentType : 'image/jpeg',
        cacheControl: 'public, max-age=31536000, immutable',
      },
    });
    return true;
  } catch {
    return false;
  }
}

export function extractVideoIdFromUrlOrHtml(candidates: string[], html: string = ''): string {
  for (const raw of candidates) {
    if (!raw) continue;
    const urlsToInspect = [raw];
    if (raw.includes('next=')) {
      try {
        const nextParam = new URL(raw, 'https://www.facebook.com').searchParams.get('next');
        if (nextParam) {
          urlsToInspect.unshift(decodeURIComponent(nextParam));
        }
      } catch {}
    }

    for (const s of urlsToInspect) {
      const reelMatch = s.match(/\/reels?\/(\d{8,25})/);
      if (reelMatch) return reelMatch[1];

      const videosMatch = s.match(/\/videos\/(?:[^/?#]+\/)?(\d{8,25})/);
      if (videosMatch) return videosMatch[1];

      const watchMatch = s.match(/[?&]v=(\d{8,25})/);
      if (watchMatch) return watchMatch[1];

      const storyMatch = s.match(/[?&](?:story_fbid|fbid)=(\d{8,25})/);
      if (storyMatch) return storyMatch[1];
    }
  }

  if (html) {
    const jsonVideoId = html.match(/"video_id":"(\d{10,25})"/)?.[1];
    if (jsonVideoId) return jsonVideoId;
    const htmlReel = html.match(/https?:\/\/(?:www\.|m\.)?facebook\.com\/reel\/(\d{10,25})/)?.[1];
    if (htmlReel) return htmlReel;
    const htmlVideos = html.match(/https?:\/\/(?:www\.|m\.)?facebook\.com\/[^/"'\s]+\/videos\/(?:[^/"'\s]+\/)?(\d{10,25})/)?.[1];
    if (htmlVideos) return htmlVideos;
  }

  return '';
}

const FB_GENERIC_BOILERPLATE_RE =
  /^(?:facebook|facebook\s*watch|video|reels?|log\s*in(?:\s*or\s*sign\s*up)?(?:\s*to\s*view)?|đăng\s*nhập(?:\s*facebook)?|discover\s*popular\s*videos(?:\s*\|\s*facebook)?|khám\s*phá\s*các\s*video\s*phổ\s*biến(?:\s*\|\s*facebook)?)$/i;

const FB_GENERIC_DESC_RE =
  /(?:video is the place to enjoy videos and shows together|watch the latest reels,\s*discover original shows|tab video là nơi để cùng thưởng thức các video và chương trình|xem thước phim mới nhất,\s*khám phá các chương trình nguyên tác|log in to facebook to start sharing and connecting|hãy đăng nhập facebook để bắt đầu chia sẻ)/i;

export function isFacebookGenericBoilerplate(text?: string | null): boolean {
  if (!text) return true;
  const trimmed = text.trim();
  if (!trimmed) return true;
  return FB_GENERIC_BOILERPLATE_RE.test(trimmed) || FB_GENERIC_DESC_RE.test(trimmed);
}

function extractRelayJsonMetadata(html: string): {
  relayCaption: string;
  relayOwnerName: string;
  relayThumb: string;
  isLoginLockedNullVideo: boolean;
} {
  if (!html || html.length < 5000) {
    return { relayCaption: '', relayOwnerName: '', relayThumb: '', isLoginLockedNullVideo: false };
  }

  const isLoginLockedNullVideo =
    /"result"\s*:\s*\{\s*"data"\s*:\s*\{\s*"video"\s*:\s*null\b/.test(html) &&
    /"__typename"\s*:\s*"LoggedOutUser"/.test(html);

  const decoded = html.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) =>
    String.fromCharCode(parseInt(h, 16))
  );

  let relayCaption = '';
  const msgMatches = [
    ...decoded.matchAll(/"message"\s*:\s*\{\s*"text"\s*:\s*"((?:[^"\\]|\\.)*)"/g),
    ...decoded.matchAll(/"seo_title"\s*:\s*"((?:[^"\\]|\\.)*)"/g),
    ...decoded.matchAll(/"creation_story"[\s\S]{0,1200}?"text"\s*:\s*"((?:[^"\\]|\\.)*)"/g),
  ];
  for (const m of msgMatches) {
    const candidate = (m[1] || '')
      .replace(/\\n/g, ' ')
      .replace(/\\"/g, '"')
      .replace(/\\\//g, '/')
      .trim();
    if (candidate.length >= 4 && !isFacebookGenericBoilerplate(candidate)) {
      relayCaption = candidate;
      break;
    }
  }

  let relayOwnerName = '';
  const ownerMatch =
    decoded.match(/"video_owner"\s*:\s*\{[^{}]*"name"\s*:\s*"((?:[^"\\]|\\.)*)"/) ||
    decoded.match(/"actors"\s*:\s*\[\s*\{[^{}]*"name"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  if (ownerMatch?.[1]) {
    relayOwnerName = ownerMatch[1].replace(/\\"/g, '"').trim();
  }

  let relayThumb = '';
  const thumbMatch = decoded.match(/"preferred_thumbnail"\s*:\s*\{\s*"image"\s*:\s*\{\s*"uri"\s*:\s*"([^"]+)"/);
  if (thumbMatch?.[1]) {
    relayThumb = thumbMatch[1].replace(/\\\//g, '/').replace(/&amp;/g, '&');
  }

  return { relayCaption, relayOwnerName, relayThumb, isLoginLockedNullVideo };
}

async function fetchHtmlWithUa(targetUrl: string, ua: string, timeoutMs: number = 8000, useSecFetchDoc = false) {
  let finalUrl = targetUrl;
  let html = '';
  let status = 0;
  try {
    const headers: Record<string, string> = {
      'User-Agent': ua,
      'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8',
    };
    if (useSecFetchDoc) {
      headers['Accept'] = 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';
      headers['Sec-Fetch-Dest'] = 'document';
      headers['Sec-Fetch-Mode'] = 'navigate';
      headers['Sec-Fetch-Site'] = 'none';
    }
    const res = await fetch(targetUrl, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    status = res.status;
    finalUrl = res.url || targetUrl;
    if (res.ok) {
      html = await res.text();
    }
  } catch {}

  const rawOgTitle = extractMetaContent(html, 'og:title');
  const rawOgDesc = extractMetaContent(html, 'og:description') || extractMetaContent(html, 'description');
  const relay = extractRelayJsonMetadata(html);

  const cleanTitle = isFacebookGenericBoilerplate(rawOgTitle) ? '' : rawOgTitle;
  const cleanDesc = isFacebookGenericBoilerplate(rawOgDesc) ? '' : rawOgDesc;

  return {
    status,
    finalUrl,
    html,
    ogUrl: extractMetaContent(html, 'og:url'),
    canonicalLink: extractCanonicalLink(html),
    ogTitle: cleanTitle || (relay.relayCaption ? `${relay.relayCaption}${relay.relayOwnerName ? ` | ${relay.relayOwnerName}` : ''}` : ''),
    ogDesc: cleanDesc || relay.relayCaption,
    ogImage: extractMetaContent(html, 'og:image') || extractMetaContent(html, 'twitter:image') || relay.relayThumb,
    ogType: extractMetaContent(html, 'og:type'),
    isLoginLockedNullVideo: relay.isLoginLockedNullVideo,
  };
}

export function extractFacebookChannelInfo(ogUrl: string, ogTitle: string, extraUrls: string[] = []): {
  channelDirectUrl: string;
  detectedChannelName: string;
} {
  let channelDirectUrl = '';
  for (const candidate of [ogUrl, ...extraUrls]) {
    if (!candidate) continue;
    const pageMatch = candidate.match(/facebook\.com\/([^/?#]+)\/videos\//i);
    if (pageMatch && pageMatch[1]) {
      const slugOrId = pageMatch[1].trim();
      if (!/^(watch|reel|reels|share|login|permalink\.php|story\.php|profile\.php)$/i.test(slugOrId)) {
        // Cấm vĩnh viễn fanpage Khu Trú Ẩn 2AM (61590438917651) theo quy tắc dự án
        if (slugOrId === '61590438917651') break;
        channelDirectUrl = /^\d+$/.test(slugOrId)
          ? `https://www.facebook.com/profile.php?id=${slugOrId}&sk=videos`
          : `https://www.facebook.com/${slugOrId}/videos`;
        break;
      }
    }
    const profileIdMatch = candidate.match(/profile\.php\?id=(\d{8,25})/i);
    if (profileIdMatch && profileIdMatch[1] && profileIdMatch[1] !== '61590438917651') {
      channelDirectUrl = `https://www.facebook.com/profile.php?id=${profileIdMatch[1]}&sk=videos`;
      break;
    }
  }

  let detectedChannelName = '';
  if (ogTitle) {
    const pipeParts = ogTitle.split('|').map((p) => p.trim()).filter(Boolean);
    if (pipeParts.length >= 2) {
      const tail = pipeParts[pipeParts.length - 1].replace(/\s+/g, ' ').trim();
      if (
        tail.length >= 2 &&
        tail.length <= 60 &&
        !/^(facebook|facebook watch|reels|video|khu trú ẩn 2am)$/i.test(tail)
      ) {
        detectedChannelName = tail;
      }
    }
  }

  return { channelDirectUrl, detectedChannelName };
}

/**
 * Giải mã mọi loại link Facebook sao chép trên điện thoại/máy tính (/share/v/..., /share/r/..., fb.watch/..., /videos/...)
 * hoạt động bền bỉ ngay trên Cloudflare Workers (ASN 13335):
 * - Tầng 1: Thử Discordbot/TelegramBot trên cả www & m.facebook.com (Meta cho phép crawler đám mây bên thứ 3 đọc /share/v/).
 * - Tầng 2: Nếu /share/ bị chuyển qua /login, dùng m.facebook.com + curl để bóc ID thật trong tham số ?next=%2Freel%2F{id}.
 * - Tầng 3: Khi đã có videoId, tự động gọi /watch/?v={videoId} với FB_BOT_UA để lấy trọn bộ caption, tên kênh & og:image lưu vào R2.
 */
export async function resolveFacebookVideoUrlAsync(inputUrl: string): Promise<{
  resStatus: number;
  canonicalUrl: string;
  videoId: string;
  isReel: boolean;
  ogTitle: string;
  ogDesc: string;
  ogImage: string;
  ogType: string;
  ogUrl: string;
  finalUrl: string;
  html: string;
  channelDirectUrl: string;
  detectedChannelName: string;
  isLoginLockedNullVideo?: boolean;
}> {
  const trimmed = inputUrl.trim();
  if (!trimmed.includes('facebook.com') && !trimmed.includes('fb.watch')) {
    return {
      resStatus: 200,
      canonicalUrl: trimmed,
      videoId: '',
      isReel: false,
      ogTitle: '',
      ogDesc: '',
      ogImage: '',
      ogType: '',
      ogUrl: '',
      finalUrl: trimmed,
      html: '',
      channelDirectUrl: '',
      detectedChannelName: '',
    };
  }

  const isShareOrShort = trimmed.includes('/share/') || trimmed.includes('fb.watch');
  const mobileUrl = trimmed.replace('://www.facebook.com/', '://m.facebook.com/');

  // Tầng 1: Với link /share/ ưu tiên dùng Discordbot / TelegramBot (không bị Meta chặn ASN spoofing như facebookexternalhit trên /share/)
  let attempt = await fetchHtmlWithUa(trimmed, isShareOrShort ? DISCORD_BOT_UA : FB_BOT_UA);
  let videoId = extractVideoIdFromUrlOrHtml(
    [trimmed, attempt.ogUrl, attempt.canonicalLink, attempt.finalUrl],
    attempt.html
  );

  if (!videoId && isShareOrShort) {
    // Tầng 2A: Thử m.facebook.com với TelegramBot
    const mobAttempt = await fetchHtmlWithUa(mobileUrl, TELEGRAM_BOT_UA, 7000);
    videoId = extractVideoIdFromUrlOrHtml(
      [mobAttempt.ogUrl, mobAttempt.canonicalLink, mobAttempt.finalUrl],
      mobAttempt.html
    );
    if (mobAttempt.ogImage && !attempt.ogImage) attempt = mobAttempt;

    // Tầng 2B: Thử m.facebook.com với curl (m.facebook.com giải mã /share/v/ thành /login/?next=%2Freel%2F{id})
    if (!videoId) {
      const curlAttempt = await fetchHtmlWithUa(mobileUrl, CURL_UA, 7000);
      videoId = extractVideoIdFromUrlOrHtml(
        [curlAttempt.finalUrl, curlAttempt.ogUrl, curlAttempt.canonicalLink],
        curlAttempt.html
      );
    }

    // Tầng 2C: Dự phòng FB_BOT_UA trên mobileUrl
    if (!videoId) {
      const fbMobAttempt = await fetchHtmlWithUa(mobileUrl, FB_BOT_UA, 7000);
      videoId = extractVideoIdFromUrlOrHtml(
        [fbMobAttempt.finalUrl, fbMobAttempt.ogUrl, fbMobAttempt.canonicalLink],
        fbMobAttempt.html
      );
      if (fbMobAttempt.ogImage && !attempt.ogImage) attempt = fbMobAttempt;
    }
  }

  // Tầng 3: Khi đã bóc được videoId nhưng trang gốc (/Page/videos/ID, /reel/ID hoặc /share/) chưa nhả og:image / og:title trên Cloudflare IP:
  // Thử lần lượt /watch/?v={id} (FB_BOT + DISCORD) VÀ /reel/{id}/ (DISCORD + CHROME_DOC Relay JSON) để bóc sạch mọi caption công khai!
  if (videoId && (!attempt.ogImage || !attempt.ogTitle)) {
    const hydrateTargets: Array<[string, string, boolean]> = [
      [`https://www.facebook.com/watch/?v=${videoId}`, FB_BOT_UA, false],
      [`https://www.facebook.com/watch/?v=${videoId}`, DISCORD_BOT_UA, false],
      [`https://www.facebook.com/reel/${videoId}/`, DISCORD_BOT_UA, false],
      [`https://www.facebook.com/reel/${videoId}/`, CHROME_DOC_UA, true],
    ];

    for (const [hUrl, hUa, useSec] of hydrateTargets) {
      if (attempt.ogTitle && attempt.ogImage) break;
      const hydrated = await fetchHtmlWithUa(hUrl, hUa, 7500, useSec);
      if (hydrated.isLoginLockedNullVideo) {
        attempt.isLoginLockedNullVideo = true;
      }
      if (hydrated.ogImage || hydrated.ogTitle || hydrated.ogDesc) {
        attempt = {
          ...attempt,
          status: hydrated.status || attempt.status,
          ogUrl: hydrated.ogUrl || attempt.ogUrl,
          ogTitle: attempt.ogTitle || hydrated.ogTitle,
          ogDesc: attempt.ogDesc || hydrated.ogDesc,
          ogImage: attempt.ogImage || hydrated.ogImage,
          ogType: attempt.ogType || hydrated.ogType,
          html: hydrated.html || attempt.html,
          isLoginLockedNullVideo: Boolean(attempt.isLoginLockedNullVideo || hydrated.isLoginLockedNullVideo),
        };
      }
    }
  }

  const explicitReel = trimmed.includes('/share/r/') || trimmed.includes('/reel/') || trimmed.includes('/reels/');
  const explicitWatchVideo =
    trimmed.includes('/share/v/') ||
    trimmed.includes('/watch') ||
    trimmed.includes('/videos/') ||
    attempt.ogUrl.includes('/videos/');
  const isReel = explicitReel || (!explicitWatchVideo && attempt.finalUrl.includes('/reel/'));

  const canonicalUrl = videoId
    ? isReel
      ? `https://www.facebook.com/reel/${videoId}/`
      : `https://www.facebook.com/watch/?v=${videoId}`
    : (attempt.ogUrl || attempt.canonicalLink || attempt.finalUrl || trimmed).split('#')[0];

  if (videoId && attempt.ogImage) {
    await cacheFacebookThumbnailInR2(videoId, attempt.ogImage);
  }

  const { channelDirectUrl, detectedChannelName } = extractFacebookChannelInfo(
    attempt.ogUrl,
    attempt.ogTitle,
    [attempt.canonicalLink, attempt.finalUrl, trimmed]
  );

  return {
    resStatus: attempt.status,
    canonicalUrl,
    videoId,
    isReel,
    ogTitle: attempt.ogTitle,
    ogDesc: attempt.ogDesc,
    ogImage: attempt.ogImage,
    ogType: attempt.ogType,
    ogUrl: attempt.ogUrl,
    finalUrl: attempt.finalUrl,
    html: attempt.html,
    channelDirectUrl,
    detectedChannelName,
    isLoginLockedNullVideo: Boolean(attempt.isLoginLockedNullVideo),
  };
}
