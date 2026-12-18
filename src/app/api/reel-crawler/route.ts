import { NextResponse } from 'next/server';
import { getCloudflareEnv } from '@/lib/cfEnv';
import { getSeriesApiPayloadAsync } from '@/lib/r2Store';
import { isReelEmbeddable } from '@/lib/videoChecker';
import { isFacebookGenericBoilerplate, resolveFacebookVideoUrlAsync } from '@/lib/facebookResolver';
import { cleanCaption } from '@/lib/captionCleaner';
import { getSafeThumbnail } from '@/lib/thumbnailHelper';
import { enrichMovieSummaryWithAI } from '@/lib/summaryEnricher';
import { generateAdSenseEditorialArticleAsync } from '@/lib/adsenseArticleGenerator';
import { analyzeMovieAndFindYoutubeAsync } from '@/lib/aiMovieAnalyzer';
import { searchCleanVietnameseYoutubeCandidatesAsync } from '@/lib/youtubeFallback';

const FB_BOT_UA = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';

const TITLE_TEMPLATES = [
  { film: 'Chiến Thần Hắc Giáp', category: 'Tu Tiên' },
  { film: 'Vạn Cổ Đệ Nhất Thần', category: 'Huyền Huyễn' },
  { film: 'Phàm Nhân Tu Tiên Chi Lộ', category: 'Tu Tiên' },
  { film: 'Đại Chiến Đô Thị 3D', category: 'Hành Động' },
  { film: 'Trọng Sinh Thành Bá Chủ', category: 'Trọng Sinh' },
  { film: 'Nữ Tổng Tài Quyền Lực', category: 'Đô Thị' },
  { film: 'Thần Y Rể Quý Xuất Sơn', category: 'Kịch Tính' },
  { film: 'Cổ Trang Tuyệt Sắc Y Nữ', category: 'Cổ Trang' },
  { film: 'Nghịch Thiên Chí Tôn', category: 'Nghịch Thiên' },
  { film: 'Màn Lật Kèo Kinh Điển', category: 'Kịch Tính' },
  { film: 'Công Chúa Tiên Giới', category: 'Cổ Trang' },
  { film: 'Đoạn Kết Mãn Nhãn', category: 'Kịch Tính' },
];

interface CrawledVideo {
  id: string;
  url: string;
  poster: string;
  rawCaption: string;
  description?: string;
  detectedChannelName?: string;
  channelUrl?: string;
  isReel: boolean;
  ogMeta?: {
    videoId?: string;
    ogImage?: string;
    ogType?: string;
    ogTitle?: string;
    resStatus?: number;
    finalUrl?: string;
    htmlLen?: number;
    isLoginLockedNullVideo?: boolean;
  };
}

function decodeHtmlEntities(input: string): string {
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

function extractMetaContent(html: string, key: string): string {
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

function extractCanonicalLink(html: string): string {
  const m =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1] ||
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i)?.[1] ||
    '';
  return decodeHtmlEntities(m.trim());
}

function extractVideoIdFromStrings(candidates: string[], html: string = ''): { videoId: string; isReel: boolean } {
  const inputTarget = candidates[candidates.length - 1] || '';
  const explicitReel =
    inputTarget.includes('/share/r/') || inputTarget.includes('/reel/') || inputTarget.includes('/reels/');
  const explicitWatchVideo =
    inputTarget.includes('/share/v/') ||
    inputTarget.includes('/watch') ||
    inputTarget.includes('/videos/') ||
    candidates.some((c) => c && c.includes('/videos/'));

  for (const raw of candidates) {
    if (!raw) continue;
    let s = raw;
    if (s.includes('/login') && s.includes('next=')) {
      try {
        const nextParam = new URL(s, 'https://www.facebook.com').searchParams.get('next');
        if (nextParam) s = decodeURIComponent(nextParam);
      } catch {}
    }

    const reelMatch = s.match(/\/reels?\/(\d{8,25})/);
    if (reelMatch) {
      return { videoId: reelMatch[1], isReel: explicitReel || !explicitWatchVideo };
    }

    const videosMatch = s.match(/\/videos\/(?:[^/?#]+\/)?(\d{8,25})/);
    if (videosMatch) return { videoId: videosMatch[1], isReel: explicitReel };

    const watchMatch = s.match(/[?&]v=(\d{8,25})/);
    if (watchMatch) return { videoId: watchMatch[1], isReel: explicitReel };

    const storyMatch = s.match(/[?&](?:story_fbid|fbid)=(\d{8,25})/);
    if (storyMatch) return { videoId: storyMatch[1], isReel: explicitReel };
  }

  if (html) {
    const jsonVideoId = html.match(/"video_id":"(\d{10,25})"/)?.[1];
    if (jsonVideoId) {
      return { videoId: jsonVideoId, isReel: explicitReel };
    }
    const htmlReel = html.match(/https?:\/\/(?:www\.|m\.)?facebook\.com\/reel\/(\d{10,25})/)?.[1];
    if (htmlReel) return { videoId: htmlReel, isReel: explicitReel || !explicitWatchVideo };
  }

  return { videoId: '', isReel: explicitReel };
}

function parseFacebookMetaText(ogTitle: string, ogDesc: string): {
  rawCaption: string;
  description: string;
  detectedChannelName: string;
} {
  const safeOgTitle = isFacebookGenericBoilerplate(ogTitle) ? '' : ogTitle;
  const safeOgDesc = isFacebookGenericBoilerplate(ogDesc) ? '' : ogDesc;

  let titleText = safeOgTitle
    .replace(
      /^\d[\d.,KMBkmb]*\s*(?:lượt xem|views?|likes?|lượt thích|cảm xúc|reactions?|bình luận|comments?)(?:\s*[·•|\-]\s*\d[\d.,KMBkmb]*\s*(?:lượt xem|views?|likes?|lượt thích|cảm xúc|reactions?|bình luận|comments?))*\s*[|·•\-]*\s*/i,
      ''
    )
    .trim();

  let detectedChannelName = '';
  const pipeParts = titleText.split(' | ').map((p) => p.trim()).filter(Boolean);
  if (pipeParts.length >= 2) {
    const tail = pipeParts[pipeParts.length - 1];
    if (
      tail.length >= 2 &&
      tail.length <= 60 &&
      !isFacebookGenericBoilerplate(tail) &&
      !/^(facebook|facebook watch|reels|video)$/i.test(tail)
    ) {
      detectedChannelName = tail;
      titleText = pipeParts.slice(0, -1).join(' | ').trim();
    }
  }

  if (isFacebookGenericBoilerplate(titleText)) titleText = '';

  const descCleaned = safeOgDesc.trim();
  const baseText = descCleaned.length >= 8 ? descCleaned : titleText;
  const cleanedTitle = cleanCaption(baseText) || cleanCaption(titleText) || titleText;

  return {
    rawCaption: isFacebookGenericBoilerplate(cleanedTitle) ? '' : cleanedTitle,
    description: descCleaned || titleText,
    detectedChannelName,
  };
}

function detectCategory(textToScan: string, explicitCategory?: string): string {
  if (explicitCategory?.trim()) return explicitCategory.trim();
  const lower = textToScan.toLowerCase();
  if (lower.includes('trọng sinh') || lower.includes('chuyển sinh') || lower.includes('hồi sinh')) {
    return 'Trọng Sinh';
  }
  if (
    lower.includes('đô thị') ||
    lower.includes('tổng tài') ||
    lower.includes('thiếu gia') ||
    lower.includes('chủ tịch')
  ) {
    return 'Đô Thị';
  }
  if (
    lower.includes('cổ trang') ||
    lower.includes('hoàng cung') ||
    lower.includes('vương gia') ||
    lower.includes('nữ nhi') ||
    lower.includes('hoàng phi')
  ) {
    return 'Cổ Trang';
  }
  if (
    lower.includes('nghịch thiên') ||
    lower.includes('phá giới') ||
    lower.includes('sát phạt') ||
    lower.includes('vô địch')
  ) {
    return 'Nghịch Thiên';
  }
  if (
    lower.includes('khoa huyễn') ||
    lower.includes('tận thế') ||
    lower.includes('hệ thống') ||
    lower.includes('mecha') ||
    lower.includes('tinh không')
  ) {
    return 'Khoa Huyễn 3D';
  }
  if (
    lower.includes('kịch tính') ||
    lower.includes('lật kèo') ||
    lower.includes('trả thù') ||
    lower.includes('hãm hại')
  ) {
    return 'Kịch Tính';
  }
  if (
    lower.includes('hành động') ||
    lower.includes('chiến thần') ||
    lower.includes('đánh nhau') ||
    lower.includes('combat')
  ) {
    return 'Hành Động';
  }
  if (lower.includes('hài hước') || lower.includes('tấu hài') || lower.includes('bựa')) {
    return 'Hài Hước';
  }
  if (
    lower.includes('tu tiên') ||
    lower.includes('nguyên anh') ||
    lower.includes('luyện đan') ||
    lower.includes('tông môn') ||
    lower.includes('độ kiếp') ||
    lower.includes('linh căn')
  ) {
    return 'Tu Tiên';
  }
  if (
    lower.includes('huyền huyễn') ||
    lower.includes('dị giới') ||
    lower.includes('thần ma') ||
    lower.includes('đại lục')
  ) {
    return 'Huyền Huyễn';
  }
  return 'Phim Ngắn';
}

function isLikelyImageBytes(bytes: Uint8Array, contentType: string): boolean {
  if (!bytes || bytes.byteLength < 2048) return false;
  if (contentType.startsWith('image/')) return true;
  // JPEG (FF D8 FF), PNG (89 50 4E 47), WEBP (RIFF....WEBP)
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true;
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true;
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return true;
  return false;
}

async function cacheThumbnailInR2(cleanId: string, imageUrl: string): Promise<boolean> {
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

async function resolveFacebookTarget(targetUrl: string) {
  return resolveFacebookVideoUrlAsync(targetUrl);
}

function isSingleVideoTarget(url: string): boolean {
  return (
    (url.includes('/reel/') ||
      url.includes('/share/v/') ||
      url.includes('/share/r/') ||
      url.includes('/watch') ||
      /\/videos\/\d+/.test(url) ||
      url.includes('fb.watch/') ||
      /[?&]v=\d+/.test(url)) &&
    !url.includes('sk=reels_tab')
  );
}

async function crawlFacebookWithFetch(
  targetUrl: string,
  maxVideos: number
): Promise<{ videos: CrawledVideo[]; isFanpageEmpty: boolean }> {
  const meta = await resolveFacebookTarget(targetUrl);
  const looksSingle =
    isSingleVideoTarget(targetUrl) ||
    isSingleVideoTarget(meta.finalUrl) ||
    isSingleVideoTarget(meta.ogUrl) ||
    meta.ogType.includes('video') ||
    Boolean(meta.videoId);

  if (looksSingle) {
    const fallbackIdMatch =
      meta.finalUrl.match(/\/([a-zA-Z0-9_-]{6,})(?:\/|\?|$)/)?.[1] ||
      targetUrl.match(/\/([a-zA-Z0-9_-]{6,})(?:\/|\?|$)/)?.[1] ||
      Date.now().toString();
    const videoId = meta.videoId || fallbackIdMatch;
    const canonicalVideoUrl = meta.videoId
      ? meta.isReel
        ? `https://www.facebook.com/reel/${meta.videoId}/`
        : `https://www.facebook.com/watch/?v=${meta.videoId}`
      : (meta.ogUrl || meta.canonicalUrl || meta.finalUrl || targetUrl).split('#')[0];

    const parsedText = parseFacebookMetaText(meta.ogTitle, meta.ogDesc);
    if (meta.videoId && meta.ogImage) {
      await cacheThumbnailInR2(meta.videoId, meta.ogImage);
    }

    const poster = /^\d{6,25}$/.test(videoId) ? `/api/thumbnail/${videoId}` : meta.ogImage;

    return {
      videos: [
        {
          id: videoId,
          url: canonicalVideoUrl,
          poster,
          rawCaption: parsedText.rawCaption,
          description: parsedText.description,
          detectedChannelName: parsedText.detectedChannelName || meta.detectedChannelName,
          channelUrl: meta.channelDirectUrl,
          isReel: meta.isReel,
          ogMeta: {
            videoId: meta.videoId,
            ogImage: meta.ogImage,
            ogType: meta.ogType,
            ogTitle: meta.ogTitle,
            resStatus: meta.resStatus,
            finalUrl: meta.finalUrl,
            htmlLen: meta.html.length,
            isLoginLockedNullVideo: meta.isLoginLockedNullVideo,
          },
        },
      ],
      isFanpageEmpty: false,
    };
  }

  // Trường hợp dán link Fanpage / mục Reels hoặc Videos
  const extractedIds = new Set<string>();
  const linkMatches = meta.html.matchAll(
    /(?:\/reel\/|\/videos\/(?:[^/"'?#]+\/)?|[?&]v=|"video_id":")(\d{12,20})/g
  );
  for (const m of linkMatches) {
    if (m[1]) extractedIds.add(m[1]);
    if (extractedIds.size >= Math.min(maxVideos, 8)) break;
  }

  if (extractedIds.size === 0) {
    return { videos: [], isFanpageEmpty: true };
  }

  const isReelPage = targetUrl.includes('/reel');
  const results: CrawledVideo[] = [];
  for (const id of extractedIds) {
    const videoUrl = isReelPage
      ? `https://www.facebook.com/reel/${id}/`
      : `https://www.facebook.com/watch/?v=${id}`;
    const itemMeta = await resolveFacebookTarget(videoUrl);
    const parsedText = parseFacebookMetaText(itemMeta.ogTitle, itemMeta.ogDesc);
    if (itemMeta.ogImage) {
      await cacheThumbnailInR2(id, itemMeta.ogImage);
    }
    results.push({
      id,
      url: videoUrl,
      poster: `/api/thumbnail/${id}`,
      rawCaption: parsedText.rawCaption,
      description: parsedText.description,
      detectedChannelName: parsedText.detectedChannelName,
      isReel: isReelPage || itemMeta.isReel,
    });
  }

  return { videos: results, isFanpageEmpty: false };
}

async function crawlFacebookWithPlaywrightFallback(
  targetUrl: string,
  maxVideos: number
): Promise<CrawledVideo[]> {
  let browser: any = null;
  try {
    const pw = await import('playwright');
    browser = await pw.chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    const context = await browser.newContext({
      userAgent: CHROME_UA,
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 20000 });
    } catch {}
    await page.waitForTimeout(2000);
    await page.keyboard.press('Escape');

    const allReels: CrawledVideo[] = [];
    let noChangeCount = 0;
    let previousCount = 0;

    for (let i = 0; i < 15; i++) {
      const currentBatch = await page.evaluate(() => {
        const results: Array<{ id: string; url: string; poster: string; rawCaption: string; isReel: boolean }> = [];
        const links = Array.from(document.querySelectorAll('a[href*="/reel/"], a[href*="/videos/"]'));
        for (const a of links) {
          const href = (a as HTMLAnchorElement).href;
          const reelMatch = href.match(/reel\/(\d+)/);
          const videoMatch = href.match(/videos\/(\d+)/);
          const match = reelMatch || videoMatch;
          if (!match) continue;
          const id = match[1];
          const isReel = Boolean(reelMatch);
          const url = isReel ? `https://www.facebook.com/reel/${id}/` : `https://www.facebook.com/watch/?v=${id}`;
          const img = a.querySelector('img') || a.parentElement?.querySelector('img');
          const poster = img ? (img as HTMLImageElement).src : '';
          let text = (a as HTMLElement).innerText || a.getAttribute('aria-label') || '';
          if (!text && a.parentElement) {
            text = (a.parentElement as HTMLElement).innerText || '';
          }
          results.push({
            id,
            url,
            poster,
            rawCaption: text.replace(/\n+/g, ' ').trim(),
            isReel,
          });
        }
        return results;
      });

      for (const reel of currentBatch) {
        if (!allReels.some((r) => r.id === reel.id)) {
          allReels.push(reel);
        }
      }
      if (allReels.length >= maxVideos) break;

      if (allReels.length === previousCount) {
        noChangeCount++;
        if (noChangeCount >= 3) break;
      } else {
        noChangeCount = 0;
        previousCount = allReels.length;
      }

      await page.evaluate(() => {
        document.body.style.overflow = 'auto';
        document.documentElement.style.overflow = 'auto';
        document.querySelectorAll('div[role="dialog"]').forEach((d) => d.remove());
      });
      await page.keyboard.press('Escape');
      await page.mouse.wheel(0, 3000);
      await page.keyboard.press('PageDown');
      await page.waitForTimeout(1000);
    }

    return allReels;
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch {}
    }
  }
}

export async function POST(req: Request) {
  try {
    const {
      url,
      channelName,
      filmName,
      rawCaptionHint,
      category,
      uploadedImage,
      maxVideos = 50,
      debug = false,
    } = await req.json();

    // Chế độ ĐỘC LẬP PHẦN 1: Nếu người dùng chỉ tải/dán ảnh chụp màn hình mà KHÔNG điền link ở Phần 2 -> Tự chạy Vision AI tìm nguồn YouTube + viết bài chuẩn AdSense ngay!
    if ((!url || !url.trim()) && uploadedImage) {
      const imgAnalysis = await analyzeMovieAndFindYoutubeAsync({
        filmNameHint: filmName?.trim() || '',
        channelHint: channelName?.trim() || '',
        imageDataUrl: uploadedImage,
        minDurationSec: 1800,
      });

      const chosenCat = category?.trim() || imgAnalysis.category || 'Tu Tiên';
      if (imgAnalysis.candidates.length > 0) {
        const topYt = imgAnalysis.candidates[0];
        const cleanBase = (filmName?.trim() || imgAnalysis.movieTitle || topYt.title || 'Phim Mới')
          .replace(/\(Full[^)]*\)/gi, '')
          .trim();
        const autoTitle = `${cleanBase} (Full Trọn Bộ ${topYt.duration})`;
        const autoChannel = channelName?.trim() || topYt.channelName || imgAnalysis.detectedChannel || 'YouTube Phim Việt';
        const enrichedSum = await enrichMovieSummaryWithAI(getCloudflareEnv().AI, {
          title: autoTitle,
          rawDescription: imgAnalysis.plotSummary || topYt.title,
          channelName: autoChannel,
          categories: [chosenCat, 'Hoạt Hình 3D', 'Phim Dài Full'],
          duration: topYt.duration,
          slug: `yt_${topYt.videoId}`,
        });
        const autoAdSense = await generateAdSenseEditorialArticleAsync(getCloudflareEnv().AI, {
          slug: `yt_${topYt.videoId}`,
          title: autoTitle,
          rawDescription: `${imgAnalysis.plotSummary || ''} ${enrichedSum.description}`.trim(),
          channelName: autoChannel,
          categories: [chosenCat, 'Hoạt Hình 3D', 'Phim Dài Full'],
          duration: topYt.duration,
          totalEpisodes: 1,
          latestEpisodeLabel: imgAnalysis.episodeOrSeasonBadge || undefined,
        });

        const stagedFromImg = {
          id: `yt_${topYt.videoId}`,
          url: topYt.originalUrl,
          embedUrl: topYt.embedUrl,
          title: autoTitle,
          description: enrichedSum.description,
          seoArticle: autoAdSense.article,
          articleWordCount: autoAdSense.wordCount,
          category: chosenCat,
          poster: topYt.thumbnail,
          duration: topYt.duration,
          channelName: autoChannel,
          channelUrl: '',
          platform: 'youtube',
          aspectRatio: '16:9',
          replacedFromBlocked: true,
        };

        return NextResponse.json({
          success: true,
          foundCount: imgAnalysis.candidates.length,
          blockedCount: 0,
          aiMovieAnalysis: imgAnalysis,
          initialYoutubeQuery: imgAnalysis.movieTitle,
          suggestedYoutubeCandidates: imgAnalysis.candidates,
          channelName: autoChannel,
          message: `📸 Vision AI đã đọc ảnh nhận diện phim "${imgAnalysis.movieTitle}", tự tìm thấy ${imgAnalysis.candidates.length} nguồn YouTube tiếng Việt sạch và viết sẵn bài phân tích chuẩn AdSense (${autoAdSense.wordCount} từ) bên dưới!`,
          stagedItems: [stagedFromImg],
        });
      }

      return NextResponse.json({
        success: false,
        aiMovieAnalysis: imgAnalysis,
        initialYoutubeQuery: imgAnalysis.movieTitle,
        suggestedYoutubeCandidates: [],
        message: imgAnalysis.movieTitle
          ? `📸 Vision AI đã đọc ảnh nhận diện tên phim "${imgAnalysis.movieTitle}", nhưng hiện chưa thấy bản YouTube tiếng Việt dài >= 30 phút cho phép nhúng.`
          : '⚠️ Chưa đọc được chữ tên phim rõ ràng từ ảnh chụp màn hình. Bạn hãy chụp rõ phần tiêu đề phim hoặc nhập thêm tên gợi ý.',
      });
    }

    if (!url || !url.trim()) {
      return NextResponse.json(
        { error: 'Vui lòng tải/dán ảnh chụp màn hình ở Phần 1 HOẶC cung cấp link Video / Reel ở Phần 2!' },
        { status: 400 }
      );
    }

    // Nếu người dùng dán cả đoạn chữ caption lẫn link vào cùng 1 ô, tự động tách link và giữ phần chữ để AI đọc tên phim!
    const rawUrlField = url.trim();
    const embeddedLinkMatch = rawUrlField.match(/https?:\/\/[^\s"'<>]+/i);
    const targetUrl = embeddedLinkMatch ? embeddedLinkMatch[0].trim() : rawUrlField;
    const inlinePastedCaption = embeddedLinkMatch
      ? rawUrlField.replace(embeddedLinkMatch[0], ' ').replace(/\s+/g, ' ').trim()
      : '';
    const externalCaptionHint = [String(rawCaptionHint || '').trim(), inlinePastedCaption]
      .filter(Boolean)
      .join('\n')
      .trim();

    // 0. XỬ LÝ NHANH CHO LINK YOUTUBE
    if (targetUrl.includes('youtube.com') || targetUrl.includes('youtu.be')) {
      const ytMatch = targetUrl.match(/(?:watch\?v=|shorts\/|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      if (ytMatch) {
        const videoId = ytMatch[1];
        const isShort = targetUrl.includes('/shorts/');
        let ytTitle = filmName?.trim() || '';
        let ytPoster = uploadedImage || `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;

        try {
          const ytRes = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
            headers: {
              'User-Agent': CHROME_UA,
              'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
            },
            signal: AbortSignal.timeout(8000),
          });
          const html = await ytRes.text();

          const matchTitle = html.match(/<meta property="og:title" content="([^"]+)"/);
          const matchThumb = html.match(/<meta property="og:image" content="([^"]+)"/);
          if (!filmName && matchTitle && matchTitle[1]) {
            ytTitle = decodeHtmlEntities(matchTitle[1]).replace(/ - YouTube$/, '').trim();
          }
          if (!uploadedImage && matchThumb && matchThumb[1]) {
            ytPoster = decodeHtmlEntities(matchThumb[1]);
          }

          if (html.includes('"playableInEmbed":false')) {
            const ytCat = detectCategory(`${filmName || ''} ${ytTitle}`, category);
            const cleanQuery = (filmName?.trim() || ytTitle || '').trim();
            const suggestedYoutubeCandidates = cleanQuery.length >= 2
              ? await searchCleanVietnameseYoutubeCandidatesAsync({ query: cleanQuery, minDurationSec: 1800, maxResults: 6 })
              : [];
            const blockedYtItem = {
              id: videoId,
              url: `https://www.youtube.com/watch?v=${videoId}`,
              title: `${ytTitle || 'Phim Mới'} - Review Tóm Tắt - ${ytCat} - Full Thuyết Minh`,
              detectedQuery: cleanQuery,
              category: ytCat,
              poster: ytPoster,
              channelName: channelName?.trim() || 'YouTube Phim',
              platform: 'youtube',
              aspectRatio: isShort ? '9:16' : '16:9',
              embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&iv_load_policy=3&modestbranding=1`,
            };
            return NextResponse.json({
              success: false,
              foundCount: 1,
              blockedCount: 1,
              blockedItems: [blockedYtItem],
              initialYoutubeQuery: cleanQuery,
              suggestedYoutubeCandidates,
              message: `⚠️ Video YouTube gốc (${videoId}) đã bị chủ kênh tắt nhúng! Bạn có thể chọn nguồn YouTube tiếng Việt sạch thay thế bên dưới, hoặc bấm "Cho phép nhúng để xem xét & chỉnh sửa".`,
            });
          }
        } catch {}

        if (!ytTitle) ytTitle = 'Phim Hay Tu Tiên Mới';

        ytTitle = ytTitle
          .replace(/(?:tập|tap|part|ep|hồi)\s*\d+/gi, '')
          .replace(/#\d+/g, '')
          .replace(/\s*-\s*$/, '')
          .replace(/\s*:\s*$/, '')
          .replace(/\s+/g, ' ')
          .trim();

        const ytCat = detectCategory(`${filmName || ''} ${ytTitle}`, category);
        const videoTitle = `${ytTitle} - Review Tóm Tắt - ${ytCat} - Full Thuyết Minh`;
        const ytChannelDisplay = channelName?.trim() || 'Mỡ Lạc Review';
        const ytEnriched = await enrichMovieSummaryWithAI(getCloudflareEnv().AI, {
          title: videoTitle,
          rawDescription: ytTitle,
          channelName: ytChannelDisplay,
          categories: [ytCat, 'Hoạt Hình 3D'],
          slug: videoId,
        });
        const ytAdSense = await generateAdSenseEditorialArticleAsync(getCloudflareEnv().AI, {
          slug: videoId,
          title: videoTitle,
          rawDescription: ytEnriched.description,
          channelName: ytChannelDisplay,
          categories: [ytCat, 'Hoạt Hình 3D'],
          duration: '45:00',
          totalEpisodes: 1,
        });

        const stagedItem = {
          id: videoId,
          url: `https://www.youtube.com/watch?v=${videoId}`,
          title: videoTitle,
          description: ytEnriched.description,
          seoArticle: ytAdSense.article,
          articleWordCount: ytAdSense.wordCount,
          category: ytCat,
          poster: ytPoster,
          channelName: ytChannelDisplay,
          platform: 'youtube',
          aspectRatio: isShort ? '9:16' : '16:9',
          embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&iv_load_policy=3&modestbranding=1`,
        };

        return NextResponse.json({
          success: true,
          foundCount: 1,
          blockedCount: 0,
          channelName: stagedItem.channelName,
          message: `🎉 Đã bóc tách video YouTube & tự động viết bài phân tích chuẩn AdSense (${ytAdSense.wordCount} từ)! Bạn hãy kiểm tra bên dưới rồi bấm 'Duyệt Vào Web'! 🚀`,
          stagedItems: [stagedItem],
        });
      }
    }

    // 1. CÀO VIDEO FACEBOOK QUA HTTP FETCH (Chạy được cả trên Cloudflare Workers lẫn Node.js)
    const env = getCloudflareEnv();
    const isCloudflareRuntime = Boolean(env?.R2_BUCKET);
    let { videos: reels, isFanpageEmpty } = await crawlFacebookWithFetch(targetUrl, maxVideos);

    // Nếu dán link Fanpage ở môi trường Node.js cục bộ có Playwright thì mở trình duyệt dự phòng
    if (reels.length === 0 && isFanpageEmpty && !isCloudflareRuntime) {
      try {
        reels = await crawlFacebookWithPlaywrightFallback(targetUrl, maxVideos);
      } catch {
        // Fallback giữ thông báo thân thiện bên dưới nếu không chạy được Playwright
      }
    }

    if (!reels || reels.length === 0) {
      return NextResponse.json({
        success: false,
        message: isFanpageEmpty
          ? '⚠️ Facebook chặn quét danh sách tự động của trang Fanpage khi chạy trên máy chủ web. Bạn hãy dán trực tiếp link từng Video / Reel / Share (/share/v/..., /reel/..., /watch?v=...) hoặc dùng mục "Nhập Hàng Loạt Link Phim" bên dưới!'
          : 'Không tìm thấy video Facebook nào tại link này. Hãy đảm bảo video hoặc Reels ở chế độ công khai.',
      });
    }

    // 2. ĐỌC CSDL HIỆN HÀNH TỪ R2 (HOẶC LOCAL JSON) ĐỂ CHỐNG TRÙNG LẶP
    let db: any[] = [];
    try {
      const payload = await getSeriesApiPayloadAsync(true);
      db = typeof payload === 'string' ? JSON.parse(payload) : await new Response(payload).json();
    } catch {
      db = [];
    }

    let blockedCount = 0;
    let duplicateCount = 0;
    const addedItems: any[] = [];
    const blockedItems: any[] = [];
    let resolvedChannelName = channelName?.trim() || '';

    for (let idx = 0; idx < reels.length; idx++) {
      const r = reels[idx];
      const cleanId = r.id;

      const exists = db.some((s: any) =>
        s.episodes?.some(
          (ep: any) => ep.originalUrl && (ep.originalUrl === r.url || (cleanId.length >= 8 && ep.originalUrl.includes(cleanId)))
        )
      );
      if (exists) {
        duplicateCount++;
        continue;
      }

      const canEmbed = await isReelEmbeddable(r.url, 7000, r.ogMeta);

      const template = TITLE_TEMPLATES[idx % TITLE_TEMPLATES.length];
      let baseFilm = filmName?.trim();
      const hasRealCaption = Boolean(
        r.rawCaption &&
          r.rawCaption.length >= 4 &&
          !r.rawCaption.startsWith('http') &&
          !isFacebookGenericBoilerplate(r.rawCaption)
      );

      if (!baseFilm) {
        if (hasRealCaption) {
          let firstLine = r.rawCaption
            .split('\n')[0]
            .replace(/#\w+/g, '')
            .replace(/[🔥⚡💥✨🎉🎬❤️👍👇👉\[\]\(\)]/g, '')
            .trim();
          if (firstLine.length > 100) firstLine = firstLine.slice(0, 100).trim();
          baseFilm = firstLine || template.film;
        } else {
          baseFilm = template.film;
        }
      }

      baseFilm = baseFilm
        .replace(/(?:tập|tap|part|ep|hồi)\s*\d+/gi, '')
        .replace(/#\d+/g, '')
        .replace(/\s*-\s*$/, '')
        .replace(/\s*:\s*$/, '')
        .replace(/\s+/g, ' ')
        .trim();

      const detectedQuery = (filmName?.trim() || (hasRealCaption ? baseFilm : '')).trim();
      const cat = detectCategory(`${r.rawCaption || ''} ${baseFilm}`, category);
      const videoTitle = `${baseFilm} - Review Tóm Tắt - ${cat} - Full Thuyết Minh`;
      const effectiveChannelName = channelName?.trim() || r.detectedChannelName || 'Đại Đạo Review';
      if (!resolvedChannelName) resolvedChannelName = effectiveChannelName;

      const posterImg = uploadedImage || getSafeThumbnail(r.poster || r.url, cleanId);
      const enrichedSummary = await enrichMovieSummaryWithAI(getCloudflareEnv().AI, {
        title: videoTitle,
        rawDescription: r.description || r.rawCaption,
        channelName: effectiveChannelName,
        categories: [cat, 'Hoạt Hình 3D', 'Reels'],
        slug: cleanId,
      });

      // Tự động viết sẵn bài phân tích chuyên sâu chuẩn Google AdSense (500-700 từ) ngay khi cào cho 3 video đầu tiên; các video còn lại sẽ tự sinh khi bấm Duyệt để tránh timeout lô lớn
      const preGeneratedAdSense =
        canEmbed && addedItems.length < 3
          ? await generateAdSenseEditorialArticleAsync(getCloudflareEnv().AI, {
              slug: cleanId,
              title: videoTitle,
              rawDescription: `${r.description || r.rawCaption || ''} ${enrichedSummary.description}`.trim(),
              channelName: effectiveChannelName,
              categories: [cat, 'Hoạt Hình 3D'],
              duration: '30:00',
              totalEpisodes: 1,
            })
          : null;

      const candidateObj = {
        id: cleanId,
        url: r.url,
        title: videoTitle,
        detectedQuery,
        rawCaption: hasRealCaption ? r.rawCaption : '',
        description: enrichedSummary.description,
        ...(preGeneratedAdSense
          ? {
              seoArticle: preGeneratedAdSense.article,
              articleWordCount: preGeneratedAdSense.wordCount,
            }
          : {}),
        category: cat,
        poster: posterImg,
        duration: '30:00',
        channelName: effectiveChannelName,
        channelUrl: r.channelUrl || '',
        platform: 'facebook',
        aspectRatio: r.isReel ? '9:16' : '16:9',
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(r.url)}&show_text=0&autoplay=0`,
      };

      if (!canEmbed) {
        console.log(`[ReelCrawler] ⚠️ Video bị chặn nhúng hoặc chưa công khai (chuyển sang bảng xử lý tay Admin): ${r.url}`);
        blockedCount++;
        blockedItems.push(candidateObj);
        continue;
      }

      addedItems.push(candidateObj);
    }

    const firstBlockedRawText =
      [
        externalCaptionHint,
        blockedItems
          .map((b) => [b.rawCaption, b.detectedQuery].filter(Boolean).join('\n'))
          .find((t) => t && t.trim().length >= 3) || '',
      ]
        .filter(Boolean)
        .join('\n')
        .trim();
    const firstBlockedRemoteOgImage =
      reels.find((rv) => rv?.ogMeta?.ogImage)?.ogMeta?.ogImage || undefined;
    const isMetaNullPrivateVideo = Boolean(
      reels.length === 1 &&
        reels[0]?.ogMeta?.isLoginLockedNullVideo &&
        !firstBlockedRawText &&
        !firstBlockedRemoteOgImage
    );

    const aiMovieAnalysis =
      blockedItems.length > 0 &&
      (firstBlockedRawText || filmName?.trim() || uploadedImage || firstBlockedRemoteOgImage)
        ? await analyzeMovieAndFindYoutubeAsync({
            rawText: firstBlockedRawText,
            filmNameHint: filmName?.trim() || '',
            channelHint: resolvedChannelName,
            imageDataUrl: uploadedImage || undefined,
            remoteImageUrl: firstBlockedRemoteOgImage,
            minDurationSec: 1800,
          })
        : null;

    const firstQueryHint =
      (aiMovieAnalysis?.movieTitle || filmName?.trim() || blockedItems.find((b) => b.detectedQuery)?.detectedQuery || '').trim();
    const suggestedYoutubeCandidates = aiMovieAnalysis
      ? aiMovieAnalysis.candidates
      : [];

    if (aiMovieAnalysis?.movieTitle && blockedItems.length > 0) {
      blockedItems[0].detectedQuery = aiMovieAnalysis.movieTitle;
      if (aiMovieAnalysis.plotSummary) {
        blockedItems[0].description = aiMovieAnalysis.plotSummary;
      }
      if (aiMovieAnalysis.category) {
        blockedItems[0].category = aiMovieAnalysis.category;
      }
    }

    // Nếu từ link Reels bị chặn nhúng mà AI đã tự đọc được tên phim và tìm thấy bản YouTube tiếng Việt sạch:
    // Tự động đưa ứng viên #1 kèm bài viết chuẩn AdSense xuống sẵn Danh Sách Chờ Duyệt để bạn xem xét & ấn Duyệt ngay!
    if (addedItems.length === 0 && blockedItems.length > 0 && suggestedYoutubeCandidates.length > 0) {
      const topYt = suggestedYoutubeCandidates[0];
      const refBlocked = blockedItems[0];
      const autoCat = aiMovieAnalysis?.category || refBlocked.category || 'Tu Tiên';
      const autoTitle = `${aiMovieAnalysis?.movieTitle || topYt.title} (Full Trọn Bộ ${topYt.duration})`;
      const autoChannel = channelName?.trim() || topYt.channelName || refBlocked.channelName || 'YouTube Phim Việt';
      const autoDesc = aiMovieAnalysis?.plotSummary || refBlocked.description || '';
      const autoAdSense = await generateAdSenseEditorialArticleAsync(getCloudflareEnv().AI, {
        slug: `yt_${topYt.videoId}`,
        title: autoTitle,
        rawDescription: autoDesc,
        channelName: autoChannel,
        categories: [autoCat, 'Hoạt Hình 3D'],
        duration: topYt.duration,
        totalEpisodes: 1,
      });

      addedItems.push({
        id: `yt_${topYt.videoId}`,
        url: topYt.originalUrl,
        title: autoTitle,
        description: autoDesc,
        seoArticle: autoAdSense.article,
        articleWordCount: autoAdSense.wordCount,
        category: autoCat,
        poster: topYt.thumbnail,
        duration: topYt.duration,
        channelName: autoChannel,
        channelUrl: refBlocked.channelUrl || '',
        platform: 'youtube',
        aspectRatio: '16:9',
        embedUrl: topYt.embedUrl,
        replacedFromBlocked: true,
      });

      return NextResponse.json({
        success: true,
        foundCount: reels.length,
        blockedCount,
        blockedItems,
        aiMovieAnalysis,
        initialYoutubeQuery: firstQueryHint,
        suggestedYoutubeCandidates,
        channelName: autoChannel,
        message: `🤖 Từ link Reels bị chặn nhúng, AI đã tự đọc tên phim "${aiMovieAnalysis?.movieTitle || topYt.title}", tự tìm nguồn YouTube tiếng Việt sạch (${topYt.duration}) và viết sẵn bài AdSense (${autoAdSense.wordCount} từ) bên dưới để bạn xem xét & ấn Duyệt!`,
        stagedItems: addedItems,
      });
    }

    if (addedItems.length === 0) {
      if (blockedCount > 0 && duplicateCount === 0) {
        return NextResponse.json({
          success: false,
          foundCount: reels.length,
          blockedCount,
          blockedItems,
          aiMovieAnalysis,
          isMetaNullPrivateVideo,
          initialYoutubeQuery: firstQueryHint,
          suggestedYoutubeCandidates,
          ...(debug ? { debugMeta: reels[0]?.ogMeta, debugUrl: reels[0]?.url, isCloudflareRuntime } : {}),
          message: isMetaNullPrivateVideo
            ? `🔒 Riêng link "${targetUrl}" trả về "video: null" từ cơ sở dữ liệu Meta khi không đăng nhập (video thuộc Nhóm kín / Riêng tư / Đã gỡ nên máy chủ ngoài nhận 0 byte chữ & 0 byte ảnh). Với mọi link Reels công khai khác, Bot sẽ tự đọc tên phim từ link & ảnh bìa tự động 100%! Với riêng link nhóm kín này, bạn chỉ cần gõ tên phim hoặc bấm Ctrl+V dán ảnh chụp vào ô bên dưới.`
            : aiMovieAnalysis?.movieTitle
              ? `⚠️ Facebook chặn nhúng video này — 🤖 AI đã tự đọc tên phim "${aiMovieAnalysis.movieTitle}" từ link Reels nhưng trên YouTube hiện chưa có bản dài >= 30 phút khớp tên này. Bạn có thể bỏ tích ">= 30 phút" để tìm bản ngắn hơn hoặc bấm Cho phép nhúng thủ công.`
              : `⚠️ Facebook khóa kín dữ liệu công khai của link này. Bạn hãy nhập tên phim hoặc dán (Ctrl+V) ảnh chụp màn hình vào ô bên dưới để tìm YouTube.`,
        });
      }
      if (duplicateCount > 0) {
        return NextResponse.json({
          success: false,
          foundCount: reels.length,
          blockedCount,
          blockedItems,
          aiMovieAnalysis,
          initialYoutubeQuery: firstQueryHint,
          suggestedYoutubeCandidates,
          message: `ℹ️ Đã quét ${reels.length} video: ${duplicateCount} video đã tồn tại trên website từ trước${blockedCount > 0 ? `, ${blockedCount} video bị chặn nhúng` : ''}. Không có video mới cần thêm!`,
        });
      }
    }

    const resultMessage =
      addedItems.length > 0
        ? `🎉 Bot đã cào xong! Tìm thấy ${addedItems.length} video hợp lệ${blockedCount > 0 ? ` (Có ${blockedCount} video bị chặn nhúng bạn có thể tìm nguồn YouTube thay thế hoặc bấm cho phép nhúng thủ công bên dưới)` : ''}. Bạn hãy kiểm tra, chỉnh sửa tiêu đề/thể loại rồi bấm 'Duyệt Vào Web'! 🚀`
        : `✅ Đã quét ${reels.length} video (Bỏ qua ${blockedCount} video không hợp lệ), không có video mới nào cần thêm!`;

    return NextResponse.json({
      success: true,
      foundCount: reels.length,
      blockedCount,
      blockedItems,
      aiMovieAnalysis,
      initialYoutubeQuery: firstQueryHint,
      suggestedYoutubeCandidates,
      channelName: resolvedChannelName || 'Đại Đạo Review',
      message: resultMessage,
      stagedItems: addedItems,
    });
  } catch (error: any) {
    console.error('Reel Crawler Bot Error:', error);
    return NextResponse.json({ error: 'Lỗi khi Bot cào video: ' + (error?.message || error) }, { status: 500 });
  }
}
