declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

/** Gửi sự kiện GA4 an toàn trên trình duyệt (không lỗi nếu bị chặn quảng cáo). */
export function trackGaEvent(eventName: string, params: Record<string, unknown> = {}) {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  try {
    window.gtag('event', eventName, params);
  } catch {
    // Bỏ qua khi trình duyệt chặn gtag
  }
}
