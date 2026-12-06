/**
 * Kiểm tra xem một video (Facebook Reel / Watch) có cho phép nhúng ngoại trang hay không.
 * Trả về true nếu nhúng được, false nếu bị lỗi "Video Unavailable" hoặc bị chặn.
 */
export async function isReelEmbeddable(url: string, timeoutMs: number = 6000): Promise<boolean> {
  const cleanUrl = url.trim();
  if (!cleanUrl) return false;

  // Nếu không phải Facebook (ví dụ YouTube, TikTok), mặc định cho qua
  if (!cleanUrl.includes('facebook.com') && !cleanUrl.includes('fb.watch')) {
    return true;
  }

  try {
    const embedUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(cleanUrl)}&show_text=0`;
    const res = await fetch(embedUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'vi,en-US;q=0.9,en;q=0.8'
      },
      signal: AbortSignal.timeout(timeoutMs)
    });

    if (!res.ok) {
      return false;
    }

    const html = await res.text();
    if (html.length < 30000) {
      return false;
    }

    // Kiểm tra thông báo lỗi nhúng trực tiếp và nội dung hiển thị (loại bỏ <script>/<style> để tránh dính từ điển i18n)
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

    // Lưu ý: KHÔNG lọc 'không thể phát' hay '_3i0p' vì Facebook luôn nhúng sẵn chuỗi fallback ẩn trong mọi video hợp lệ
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

    const hasError = visibleErrorKeywords.some((keyword) => visibleText.includes(keyword));
    return !hasError;
  } catch {
    // Nếu timeout hoặc rớt mạng nhẹ, tạm cho qua để tránh bỏ sót
    return true;
  }
}
