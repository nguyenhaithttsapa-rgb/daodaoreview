declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    'ga-disable-G-HYVH98WXZN'?: boolean;
    __ddrGaHold?: boolean;
    __ddrGaBooted?: boolean;
  }
}

const AUTOMATED_BOT_UA_RE =
  /HeadlessChrome|PhantomJS|Playwright|Puppeteer|Selenium|Cypress|SlimerJS|Bytespider|PetalBot|SemrushBot|AhrefsBot|MJ12bot|DotBot|BLEXBot|bot|crawler|spider|Preview/i;

/** Nhận diện trình duyệt tự động / headless scraper để không làm bẩn số liệu GA4 & AdSense IVT. */
export function isAutomatedBotBrowser(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return true;
  if (navigator.webdriver === true) return true;
  const ua = navigator.userAgent || '';
  if (AUTOMATED_BOT_UA_RE.test(ua)) return true;
  const navAny = navigator as unknown as Record<string, unknown>;
  if (navAny._phantom || navAny.__nightmare || navAny.callPhantom) return true;
  if (window.outerWidth === 0 && window.outerHeight === 0) return true;
  return false;
}

/**
 * Gửi sự kiện GA4 an toàn trên trình duyệt:
 * - Tự động chặn trình duyệt bot/headless (`navigator.webdriver`).
 * - Tự động xếp hàng vào `window.dataLayer` nếu `gtag.js` chưa tải xong (khắc phục lỗi rớt 97% sự kiện `watch_session_start` lúc mới mở trang).
 */
export function trackGaEvent(eventName: string, params: Record<string, unknown> = {}) {
  if (typeof window === 'undefined' || isAutomatedBotBrowser() || window.__ddrGaHold === true) return;
  try {
    window.dataLayer = window.dataLayer || [];
    if (typeof window.gtag !== 'function') {
      // Định nghĩa hàm shim chuẩn của Google Tag để đẩy đối tượng Arguments vào dataLayer trước khi gtag.js tải xong
      window.gtag = function gtagShim() {
        // eslint-disable-next-line prefer-rest-params
        window.dataLayer?.push(arguments);
      };
    }
    window.gtag('event', eventName, params);
  } catch {
    // Bỏ qua khi trình duyệt chặn gtag
  }
}
