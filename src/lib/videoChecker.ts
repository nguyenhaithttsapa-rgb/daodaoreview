import { getCloudflareEnv } from '@/lib/cfEnv';
import { FB_BOT_UA, resolveFacebookVideoUrlAsync } from '@/lib/facebookResolver';

/**
 * Kiểm tra xem một video Facebook (Reel / Watch / Share) có công khai và nhúng được hay không.
 * - Trên Cloudflare Workers (IP Datacenter ASN 13335): Facebook luôn trả "Video Unavailable" trên endpoint
 *   iframe `plugins/video.php` với mọi IP máy chủ đám mây, nên bắt buộc xác thực qua OpenGraph `facebookexternalhit/1.1`
 *   (video công khai thật luôn có `videoId` số + `og:image` từ `fbcdn.net`; video riêng tư/đã xóa sẽ mất `og:image` fbcdn).
 * - Trên máy cục bộ (IP dân cư): kết hợp kiểm tra thêm `plugins/video.php` để lọc các video tắt quyền nhúng.
 */
export async function isReelEmbeddable(
  url: string,
  timeoutMs: number = 7000,
  preResolved?: { videoId?: string; ogImage?: string; ogType?: string; ogTitle?: string }
): Promise<boolean> {
  const cleanUrl = url.trim();
  if (!cleanUrl) return false;

  if (!cleanUrl.includes('facebook.com') && !cleanUrl.includes('fb.watch')) {
    return true;
  }

  try {
    const env = getCloudflareEnv();
    const isCloudflareWorker = Boolean(env?.R2_BUCKET);

    const meta =
      preResolved && (preResolved.ogImage !== undefined || preResolved.videoId !== undefined)
        ? preResolved
        : await resolveFacebookVideoUrlAsync(cleanUrl);

    const hasValidPoster = Boolean(
      meta.ogImage &&
        meta.ogImage.startsWith('http') &&
        !meta.ogImage.includes('/rsrc.php') &&
        (meta.ogImage.includes('fbcdn.net') ||
          meta.ogImage.includes('fbsbx.com') ||
          meta.ogImage.includes('facebook.com'))
    );
    const lowerTitle = (meta.ogTitle || '').toLowerCase();
    const isLoginOrFallbackPage =
      lowerTitle.includes('khám phá các video phổ biến') ||
      lowerTitle.includes('đăng nhập hoặc đăng ký') ||
      lowerTitle.includes('log into facebook') ||
      lowerTitle.includes('log in or sign up');

    if (!hasValidPoster || isLoginOrFallbackPage || !meta.videoId) {
      return false;
    }

    // Trên Cloudflare Workers dừng tại bước xác thực OpenGraph (tránh bị ASN 13335 chặn giả trên plugins/video.php)
    if (isCloudflareWorker) {
      return true;
    }

    const canonical = cleanUrl.includes('/share/') || cleanUrl.includes('fb.watch')
      ? `https://www.facebook.com/watch/?v=${meta.videoId}`
      : cleanUrl;

    const embedUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(canonical)}&show_text=0`;
    const res = await fetch(embedUrl, {
      headers: {
        'User-Agent': FB_BOT_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'vi,en-US;q=0.9,en;q=0.8',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) return true;
    const html = await res.text();
    if (html.length < 25000) return true;

    const rawBlockPhrases = [
      'Video này không nhúng được do có thể chứa',
      'This video cannot be embedded because it may contain content',
    ];
    if (rawBlockPhrases.some((phrase) => html.includes(phrase))) {
      return false;
    }

    const visibleText = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .toLowerCase();

    const visibleErrorKeywords = [
      'video unavailable',
      'video không khả dụng',
      'nội dung này hiện không khả dụng',
      'may no longer exist',
      "isn't available",
      'isn&#039;t available',
      'chưa sẵn sàng',
      'đã bị gỡ',
    ];

    return !visibleErrorKeywords.some((keyword) => visibleText.includes(keyword));
  } catch {
    return true;
  }
}
