'use client';

import { useState, useRef, useEffect, useCallback, startTransition, useId } from 'react';
import { useRouter } from 'next/navigation';
import {
  Maximize,
  Minimize,
  ChevronLeft,
  ChevronRight,
  Film,
  Moon,
  Play,
  X,
  RotateCcw,
  RotateCw,
  Lightbulb,
} from 'lucide-react';
import { Episode } from '@/types/video';
import { trackGaEvent } from '@/lib/analytics';

export interface NavFilmInfo {
  slug: string;
  title: string;
  thumbnail?: string;
}

interface VideoPlayerProps {
  episode: Episode;
  prevFilm?: NavFilmInfo;
  nextFilm?: NavFilmInfo;
  currentIndex?: number;
  totalFilms?: number;
}

interface YtPlayerInstance {
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  pauseVideo?: () => void;
  destroy?: () => void;
}

interface FbPlayerInstance {
  seek?: (seconds: number) => void;
  getCurrentPosition?: () => number;
  getDuration?: () => number;
  pause?: () => void;
  play?: () => void;
  subscribe?: (eventName: string, cb: () => void) => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts?: {
          events?: {
            onReady?: (ev: { target: YtPlayerInstance }) => void;
          };
        }
      ) => YtPlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
    FB?: {
      init: (opts: { xfbml: boolean; version: string }) => void;
      Event: {
        subscribe: (
          eventName: string,
          cb: (msg: { type?: string; id?: string; instance?: FbPlayerInstance }) => void
        ) => void;
      };
      XFBML: {
        parse: (dom?: HTMLElement | null) => void;
      };
    };
    fbAsyncInit?: () => void;
    __ddrYtLoaderPromise?: Promise<void>;
    __ddrFbLoaderPromise?: Promise<void>;
    __ddrFbReadyListeners?: Map<string, (instance: FbPlayerInstance) => void>;
    __ddrFbInstancesCache?: Map<string, FbPlayerInstance>;
  }
}

function ensureYouTubeApiLoaded(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve();
  }
  if (window.__ddrYtLoaderPromise) return window.__ddrYtLoaderPromise;

  window.__ddrYtLoaderPromise = new Promise<void>((resolve) => {
    const prevCb = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevCb === 'function') prevCb();
      resolve();
    };
    if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => resolve();
      document.head.appendChild(tag);
    }
  });
  return window.__ddrYtLoaderPromise;
}

function ensureFacebookSdkLoaded(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  // Chặn m.facebook.com tự động cướp Fullscreen trên thẻ iframe con ngay cú chạm Play đầu tiên trên điện thoại (che mất nút ±10s)
  const winAny = window as unknown as { __ddrPatchedFbIframeFs?: boolean };
  if (!winAny.__ddrPatchedFbIframeFs && typeof HTMLIFrameElement !== 'undefined') {
    winAny.__ddrPatchedFbIframeFs = true;
    const isTouchMobile =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    if (isTouchMobile) {
      const origSetAttr = HTMLIFrameElement.prototype.setAttribute;
      HTMLIFrameElement.prototype.setAttribute = function (name: string, value: string) {
        const lower = name.toLowerCase();
        const id = this.id || '';
        if (lower === 'allowfullscreen' && !id.startsWith('ddr_yt_')) {
          return;
        }
        if (lower === 'src' && value.includes('facebook.com') && value.includes('plugins/video.php')) {
          this.removeAttribute('allowfullscreen');
          origSetAttr.call(
            this,
            'allow',
            "autoplay; encrypted-media; picture-in-picture; fullscreen 'none'"
          );
        }
        return origSetAttr.call(this, name, value);
      };
    }
  }
  if (!window.__ddrFbReadyListeners) {
    window.__ddrFbReadyListeners = new Map();
  }
  if (!window.__ddrFbInstancesCache) {
    window.__ddrFbInstancesCache = new Map();
  }
  if (window.FB && window.FB.XFBML) {
    return Promise.resolve();
  }
  if (window.__ddrFbLoaderPromise) return window.__ddrFbLoaderPromise;

  window.__ddrFbLoaderPromise = new Promise<void>((resolve) => {
    if (!document.getElementById('fb-root')) {
      const root = document.createElement('div');
      root.id = 'fb-root';
      document.body.prepend(root);
    }

    const prevInit = window.fbAsyncInit;
    window.fbAsyncInit = () => {
      if (typeof prevInit === 'function') prevInit();
      if (window.FB) {
        window.FB.init({ xfbml: false, version: 'v19.0' });
        window.FB.Event.subscribe('xfbml.ready', (msg) => {
          if (msg?.type === 'video' && msg.instance) {
            if (msg.id) {
              window.__ddrFbInstancesCache?.set(msg.id, msg.instance);
              const listener = window.__ddrFbReadyListeners?.get(msg.id);
              if (listener) {
                listener(msg.instance);
                return;
              }
            }
            if (window.__ddrFbReadyListeners && window.__ddrFbReadyListeners.size === 1) {
              const [[onlyId, onlyCb]] = Array.from(window.__ddrFbReadyListeners.entries());
              window.__ddrFbInstancesCache?.set(onlyId, msg.instance);
              onlyCb(msg.instance);
            }
          }
        });
      }
      resolve();
    };

    if (!document.querySelector('script[src*="connect.facebook.net"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://connect.facebook.net/vi_VN/sdk.js';
      tag.async = true;
      tag.defer = true;
      tag.crossOrigin = 'anonymous';
      tag.onerror = () => resolve();
      document.head.appendChild(tag);
    }
  });

  return window.__ddrFbLoaderPromise;
}

function extractCanonicalFacebookVideoHref(embedUrl: string, originalUrl?: string): string {
  try {
    const parsed = new URL(embedUrl);
    const hrefParam = parsed.searchParams.get('href');
    if (hrefParam && hrefParam.startsWith('http')) return hrefParam;
  } catch {}
  if (originalUrl && originalUrl.startsWith('http')) return originalUrl;
  return '';
}

function formatSeekClock(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function VideoPlayer({
  episode,
  prevFilm,
  nextFilm,
  currentIndex,
  totalFilms,
}: VideoPlayerProps) {
  const router = useRouter();
  const reactUid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const containerRef = useRef<HTMLDivElement>(null);
  const ytIframeRef = useRef<HTMLIFrameElement>(null);
  const fbHostRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<YtPlayerInstance | null>(null);
  const fbPlayerRef = useRef<FbPlayerInstance | null>(null);
  // Cầu nối postMessage trực tiếp cho YouTube Mobile & WebView (hoạt động ngay cả khi YT.Player onReady trễ)
  const ytLiveTimeRef = useRef<number>(0);
  const ytLiveDurRef = useRef<number>(0);
  const ytBridgeReadyRef = useRef<boolean>(false);
  // Bộ đệm vị trí tua cộng dồn liên tiếp (tap-tap-tap +10s/+20s/+30s mượt trên mạng 4G Mobile không bị dội ngược về mốc cũ)
  const optimisticSeekRef = useRef<{ target: number; expiresAt: number } | null>(null);
  // Đồng hồ mềm bổ trợ cho m.facebook.com trên iOS khi getCurrentPosition() chỉ cập nhật theo sự kiện
  const fbClockRef = useRef<{ baseSec: number; startedAtMs: number | null; lastRawPos: number }>({
    baseSec: 0,
    startedAtMs: null,
    lastRawPos: 0,
  });

  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const isFullscreen = isNativeFullscreen || isPseudoFullscreen;
  const [transitioning, setTransitioning] = useState<{
    direction: 'next' | 'prev';
    title: string;
  } | null>(null);

  // Fallback sang iframe Facebook thuần nếu trình duyệt bật AdBlock chặn connect.facebook.net
  const [usePlainFbIframe, setUsePlainFbIframe] = useState(false);

  // HUD thông báo tua nhanh -10s / +10s (cộng dồn khi bấm liên tiếp giống YouTube App)
  const [seekToast, setSeekToast] = useState<{
    accumulatedDelta: number;
    targetTimeLabel?: string;
    hintOnly?: string;
  } | null>(null);
  const seekToastTimerRef = useRef<number | null>(null);
  const lastSeekDirRef = useRef<'back' | 'fwd' | null>(null);

  // Hẹn giờ tắt phim ban đêm (100% Client-side, 0 CPU Worker)
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number>(0);
  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const [isSleepPaused, setIsSleepPaused] = useState(false);
  // Chế độ Tắt đèn Rạp phim (Cinema Lights-Off)
  const [lightsOff, setLightsOff] = useState(false);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.classList.toggle('cinema-lights-off', lightsOff);
    return () => {
      document.body.classList.remove('cinema-lights-off');
    };
  }, [lightsOff]);

  const isVertical =
    episode.aspectRatio === '9:16' ||
    Boolean(episode.title && (episode.title.includes('Dọc') || episode.title.includes('Reel')));

  const isYoutube =
    episode.platform === 'youtube' || episode.embedUrl.includes('youtube.com/embed/');
  const isFacebook =
    !isYoutube &&
    (episode.platform === 'facebook' || episode.embedUrl.includes('facebook.com/plugins/video.php'));

  // Tối ưu link embed chuẩn AGENTS.md + bật enablejsapi=1 & playsinline=1 cho YouTube để điều khiển tua -10s/+10s mượt không tải lại
  let cleanEmbedUrl = episode.embedUrl;
  if (isYoutube) {
    const hasRel = cleanEmbedUrl.includes('rel=');
    const separator = cleanEmbedUrl.includes('?') ? '&' : '?';
    const baseParams = hasRel ? '' : 'rel=0&modestbranding=1&iv_load_policy=3&';
    cleanEmbedUrl = `${cleanEmbedUrl}${separator}${baseParams}enablejsapi=1&playsinline=1`;
  }

  const fbCanonicalHref = isFacebook
    ? extractCanonicalFacebookVideoHref(episode.embedUrl, episode.originalUrl)
    : '';
  const fbDomId = `ddr_fb_${reactUid}_${String(episode.id || 'ep').replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const ytDomId = `ddr_yt_${reactUid}_${String(episode.id || 'ep').replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const formatCountdown = (totalSec: number): string => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const activateSleepTimer = (minutes: number | null) => {
    setSleepMenuOpen(false);
    if (!minutes) {
      setSleepEndAt(null);
      setSleepRemainingSec(0);
      setIsSleepPaused(false);
      return;
    }
    const target = Date.now() + minutes * 60 * 1000;
    setSleepEndAt(target);
    setSleepRemainingSec(minutes * 60);
    setIsSleepPaused(false);
    trackGaEvent('sleep_timer_set', {
      episode_id: episode.id,
      minutes,
    });
  };

  useEffect(() => {
    if (!sleepEndAt) return;
    const checkTimer = () => {
      const remain = Math.max(0, Math.ceil((sleepEndAt - Date.now()) / 1000));
      setSleepRemainingSec(remain);
      if (remain <= 0) {
        setSleepEndAt(null);
        setIsSleepPaused(true);
        setSleepMenuOpen(false);
        trackGaEvent('sleep_timer_triggered', { episode_id: episode.id });
        if (typeof document !== 'undefined' && document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        setIsPseudoFullscreen(false);
        // @ts-ignore
        if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.unlock) {
          try {
            // @ts-ignore
            screen.orientation.unlock();
          } catch {}
        }
      }
    };
    checkTimer();
    const id = window.setInterval(checkTimer, 1000);
    return () => window.clearInterval(id);
  }, [sleepEndAt, episode.id]);

  // Pre-load các trang phim kế tiếp và trước đó
  useEffect(() => {
    if (prevFilm?.slug) router.prefetch(`/watch/${prevFilm.slug}`);
    if (nextFilm?.slug) router.prefetch(`/watch/${nextFilm.slug}`);
  }, [prevFilm?.slug, nextFilm?.slug, router]);

  // Reset trạng thái khi đổi tập/phim
  useEffect(() => {
    setTransitioning(null);
    setIsSleepPaused(false);
    setSeekToast(null);
    setUsePlainFbIframe(false);
    ytPlayerRef.current = null;
    fbPlayerRef.current = null;
    ytLiveTimeRef.current = 0;
    ytLiveDurRef.current = 0;
    ytBridgeReadyRef.current = false;
    optimisticSeekRef.current = null;
    fbClockRef.current = { baseSec: 0, startedAtMs: null, lastRawPos: 0 };
  }, [episode.id, cleanEmbedUrl]);

  // Cầu nối YouTube kép: vừa gắn YT.Player IFrame API vừa bắt trực tiếp postMessage (infoDelivery) để tua ±10s nhạy 100% trên mọi trình duyệt Mobile/WebView
  const sendYtListeningHandshake = useCallback(() => {
    try {
      ytIframeRef.current?.contentWindow?.postMessage(
        JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
        '*'
      );
    } catch {}
  }, []);

  useEffect(() => {
    if (!isYoutube || isSleepPaused) return;
    let cancelled = false;
    let localPlayer: YtPlayerInstance | null = null;

    const handleYtMessage = (ev: MessageEvent) => {
      if (cancelled) return;
      if (typeof ev.origin === 'string' && !ev.origin.includes('youtube')) return;
      if (typeof ev.data !== 'string' || !ev.data.startsWith('{')) return;
      try {
        const payload = JSON.parse(ev.data);
        if (
          (payload?.event === 'initialDelivery' || payload?.event === 'infoDelivery') &&
          payload.info
        ) {
          ytBridgeReadyRef.current = true;
          if (typeof payload.info.currentTime === 'number') {
            ytLiveTimeRef.current = payload.info.currentTime;
          }
          if (typeof payload.info.duration === 'number' && payload.info.duration > 0) {
            ytLiveDurRef.current = payload.info.duration;
          }
        } else if (payload?.event === 'onReady') {
          ytBridgeReadyRef.current = true;
        }
      } catch {}
    };

    window.addEventListener('message', handleYtMessage);
    sendYtListeningHandshake();

    let attempts = 0;
    const handshakeTimer = window.setInterval(() => {
      if (cancelled || ytBridgeReadyRef.current || attempts >= 15) {
        window.clearInterval(handshakeTimer);
        return;
      }
      attempts += 1;
      sendYtListeningHandshake();
    }, 1000);

    void ensureYouTubeApiLoaded().then(() => {
      if (cancelled || !ytIframeRef.current || !window.YT?.Player) return;
      try {
        localPlayer = new window.YT.Player(ytIframeRef.current, {
          events: {
            onReady: (ev) => {
              if (!cancelled) {
                ytPlayerRef.current = ev.target;
                ytBridgeReadyRef.current = true;
              }
            },
          },
        });
      } catch {}
    });

    return () => {
      cancelled = true;
      window.removeEventListener('message', handleYtMessage);
      window.clearInterval(handshakeTimer);
      ytPlayerRef.current = null;
      void localPlayer;
    };
  }, [isYoutube, cleanEmbedUrl, isSleepPaused, sendYtListeningHandshake]);

  // Khởi tạo cầu nối điều khiển Facebook Embedded Video API (+ chặn m.facebook.com tự chiếm fullscreen đè mất nút ±10s trên iPhone)
  useEffect(() => {
    if (!isFacebook || !fbCanonicalHref || isSleepPaused || usePlainFbIframe) return;
    let cancelled = false;

    const stripIframeFullscreenHijack = () => {
      const iframe = fbHostRef.current?.querySelector('iframe');
      if (iframe) {
        if (iframe.hasAttribute('allowfullscreen')) {
          iframe.removeAttribute('allowfullscreen');
        }
        const curAllow = iframe.getAttribute('allow') || '';
        if (!curAllow.includes('autoplay')) {
          iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
        }
      }
    };

    const observer =
      typeof MutationObserver !== 'undefined' && fbHostRef.current
        ? new MutationObserver(() => stripIframeFullscreenHijack())
        : null;
    if (observer && fbHostRef.current) {
      observer.observe(fbHostRef.current, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['allowfullscreen'],
      });
    }

    const bindFbEvents = (instance: FbPlayerInstance) => {
      if (cancelled) return;
      fbPlayerRef.current = instance;
      try {
        instance.subscribe?.('startedPlaying', () => {
          const cur = Number(instance.getCurrentPosition?.() || 0);
          if (cur > 0) {
            fbClockRef.current.baseSec = cur;
            fbClockRef.current.lastRawPos = cur;
          }
          fbClockRef.current.startedAtMs = Date.now();
        });
        const onStopTick = () => {
          const clock = fbClockRef.current;
          const cur = Number(instance.getCurrentPosition?.() || 0);
          if (cur > 0 && Math.abs(cur - clock.lastRawPos) > 0.25) {
            clock.baseSec = cur;
            clock.lastRawPos = cur;
          } else if (clock.startedAtMs !== null) {
            clock.baseSec += Math.max(0, (Date.now() - clock.startedAtMs) / 1000);
          }
          clock.startedAtMs = null;
        };
        instance.subscribe?.('paused', onStopTick);
        instance.subscribe?.('finishedPlaying', onStopTick);
      } catch {}
    };

    if (!window.__ddrFbReadyListeners) {
      window.__ddrFbReadyListeners = new Map();
    }
    window.__ddrFbReadyListeners.set(fbDomId, bindFbEvents);

    const cached = window.__ddrFbInstancesCache?.get(fbDomId);
    if (cached) {
      bindFbEvents(cached);
    }

    void ensureFacebookSdkLoaded().then(() => {
      if (cancelled) return;
      if (window.FB?.XFBML && fbHostRef.current) {
        try {
          window.FB.XFBML.parse(fbHostRef.current);
          stripIframeFullscreenHijack();
        } catch {
          setUsePlainFbIframe(true);
        }
      } else {
        setUsePlainFbIframe(true);
      }
    });

    // Chờ đủ 10s trên mạng 4G di động trước khi kết luận AdBlock chặn connect.facebook.net
    const fallbackTimer = window.setTimeout(() => {
      if (cancelled) return;
      const hasRenderedIframe = Boolean(fbHostRef.current?.querySelector('iframe'));
      if (!hasRenderedIframe) {
        setUsePlainFbIframe(true);
      } else {
        stripIframeFullscreenHijack();
      }
    }, 10000);

    return () => {
      cancelled = true;
      observer?.disconnect();
      window.clearTimeout(fallbackTimer);
      window.__ddrFbReadyListeners?.delete(fbDomId);
      window.__ddrFbInstancesCache?.delete(fbDomId);
      fbPlayerRef.current = null;
    };
  }, [isFacebook, fbCanonicalHref, fbDomId, isSleepPaused, usePlainFbIframe]);

  // Hàm tua nhanh -10s / +10s dùng chung cho cả YouTube & Facebook trên Mobile và Desktop
  const handleSeekBy = useCallback(
    (deltaSec: number) => {
      if (isSleepPaused) return;

      const showToast = (delta: number, targetSec?: number, hintOnly?: string) => {
        if (seekToastTimerRef.current) {
          window.clearTimeout(seekToastTimerRef.current);
        }
        const dir: 'back' | 'fwd' = delta < 0 ? 'back' : 'fwd';
        setSeekToast((prev) => {
          if (hintOnly) {
            lastSeekDirRef.current = null;
            return { accumulatedDelta: delta, hintOnly };
          }
          const sameDir = prev && !prev.hintOnly && lastSeekDirRef.current === dir;
          const nextDelta = sameDir ? prev.accumulatedDelta + delta : delta;
          lastSeekDirRef.current = dir;
          return {
            accumulatedDelta: nextDelta,
            targetTimeLabel: typeof targetSec === 'number' ? formatSeekClock(targetSec) : undefined,
          };
        });
        seekToastTimerRef.current = window.setTimeout(() => {
          setSeekToast(null);
          lastSeekDirRef.current = null;
        }, 950);
      };

      const now = Date.now();

      // 1. Luồng YouTube (kết hợp YT.Player API + postMessage trực tiếp cho Mobile Safari/Chrome/WebView)
      const hasYtApi = Boolean(ytPlayerRef.current && typeof ytPlayerRef.current.seekTo === 'function');
      const hasYtPostBridge = Boolean(ytBridgeReadyRef.current && ytIframeRef.current?.contentWindow);
      if (isYoutube && (hasYtApi || hasYtPostBridge)) {
        try {
          const apiCur = hasYtApi ? Number(ytPlayerRef.current?.getCurrentTime?.() || 0) : 0;
          const liveCur = apiCur > 0 ? apiCur : ytLiveTimeRef.current;
          const baseCur =
            optimisticSeekRef.current && now < optimisticSeekRef.current.expiresAt
              ? optimisticSeekRef.current.target
              : liveCur;
          const dur = Number(ytPlayerRef.current?.getDuration?.() || ytLiveDurRef.current || 0);
          const target =
            dur > 0
              ? Math.min(Math.max(0, baseCur + deltaSec), Math.max(0, dur - 1))
              : Math.max(0, baseCur + deltaSec);

          optimisticSeekRef.current = { target, expiresAt: now + 2000 };
          ytLiveTimeRef.current = target;

          if (hasYtApi) {
            ytPlayerRef.current?.seekTo?.(target, true);
          } else {
            ytIframeRef.current?.contentWindow?.postMessage(
              JSON.stringify({
                event: 'command',
                func: 'seekTo',
                args: [target, true],
                id: 1,
                channel: 'widget',
              }),
              '*'
            );
          }
          showToast(deltaSec, target);
          trackGaEvent('video_seek_10s', {
            episode_id: episode.id,
            platform: 'youtube',
            delta: deltaSec,
          });
          return;
        } catch {}
      }

      // 2. Luồng Facebook Embedded Video Player API (hỗ trợ cả Desktop, Android & m.facebook.com trên iOS)
      if (isFacebook && fbPlayerRef.current && typeof fbPlayerRef.current.seek === 'function') {
        try {
          const rawCur = Number(fbPlayerRef.current.getCurrentPosition?.() || 0);
          const dur = Number(fbPlayerRef.current.getDuration?.() || 0);
          const clock = fbClockRef.current;

          if (rawCur > 0 && Math.abs(rawCur - clock.lastRawPos) > 0.25) {
            clock.baseSec = rawCur;
            clock.lastRawPos = rawCur;
            if (clock.startedAtMs !== null) {
              clock.startedAtMs = now;
            }
          }

          let baseCur: number;
          if (optimisticSeekRef.current && now < optimisticSeekRef.current.expiresAt) {
            baseCur = optimisticSeekRef.current.target;
          } else if (clock.startedAtMs !== null && Math.abs(rawCur - clock.lastRawPos) <= 0.25) {
            baseCur = clock.baseSec + Math.max(0, (now - clock.startedAtMs) / 1000);
          } else {
            baseCur = rawCur > 0 ? rawCur : clock.baseSec;
          }

          const target =
            dur > 0
              ? Math.min(Math.max(0, baseCur + deltaSec), Math.max(0, dur - 1))
              : Math.max(0, baseCur + deltaSec);

          optimisticSeekRef.current = { target, expiresAt: now + 2200 };
          clock.baseSec = target;
          clock.lastRawPos = target;
          if (clock.startedAtMs !== null) {
            clock.startedAtMs = now;
          }

          fbPlayerRef.current.seek(target);
          try {
            fbPlayerRef.current.play?.();
          } catch {}
          showToast(deltaSec, target);
          trackGaEvent('video_seek_10s', {
            episode_id: episode.id,
            platform: 'facebook',
            delta: deltaSec,
          });
          return;
        } catch {}
      }

      // 3. Trường hợp người xem chưa bấm Play lần đầu hoặc trình duyệt bật chặn SDK bên thứ 3
      showToast(
        deltaSec,
        undefined,
        usePlainFbIframe
          ? 'Trình duyệt đang chặn SDK tua nhanh — Hãy chạm thanh thời gian trong video'
          : 'Hãy bấm Phát video trước rồi ấn nút Tua ±10s'
      );
    },
    [isYoutube, isFacebook, isSleepPaused, usePlainFbIframe, episode.id]
  );

  // Đo thời gian xem thực tế & tương tác bên trong iframe cho GA4
  useEffect(() => {
    trackGaEvent('watch_session_start', {
      series_id: episode.seriesId,
      episode_id: episode.id,
      part_number: episode.partNumber,
      platform: episode.platform,
      aspect_ratio: episode.aspectRatio,
      duration: episode.duration || '30:00',
    });

    let visibleSeconds = 0;
    let lastTick = Date.now();
    let engaged60Fired = false;
    let iframeClicked = false;

    const handleWindowBlur = () => {
      if (iframeClicked) return;
      if (typeof document !== 'undefined' && document.activeElement?.tagName === 'IFRAME') {
        iframeClicked = true;
        trackGaEvent('video_play_interact', {
          series_id: episode.seriesId,
          episode_id: episode.id,
          part_number: episode.partNumber,
          platform: episode.platform,
          engagement_time_msec: 1000,
        });
      }
    };

    const tick = () => {
      const now = Date.now();
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        const deltaSec = Math.round((now - lastTick) / 1000);
        if (deltaSec > 0 && deltaSec <= 45) {
          visibleSeconds += deltaSec;
          if (visibleSeconds === 15 || (visibleSeconds >= 30 && visibleSeconds % 30 < deltaSec)) {
            trackGaEvent('watch_heartbeat', {
              series_id: episode.seriesId,
              episode_id: episode.id,
              part_number: episode.partNumber,
              platform: episode.platform,
              elapsed_seconds: visibleSeconds,
              engagement_time_msec: Math.min(deltaSec * 1000, 30000),
            });
          }
          if (!engaged60Fired && visibleSeconds >= 60) {
            engaged60Fired = true;
            trackGaEvent('watch_engaged_60s', {
              series_id: episode.seriesId,
              episode_id: episode.id,
              part_number: episode.partNumber,
              platform: episode.platform,
              engagement_time_msec: 60000,
            });
          }
        }
      }
      lastTick = now;
    };

    const handleVisibility = () => {
      lastTick = Date.now();
    };

    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('visibilitychange', handleVisibility);
    const timer = window.setInterval(tick, 15000);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [episode.id, episode.seriesId, episode.partNumber, episode.platform, episode.aspectRatio, episode.duration]);

  // Lắng nghe sự kiện thoát Fullscreen (chỉ bật cờ khi chính khung containerRef đang Fullscreen để không ẩn nhầm thanh nút ±10s)
  useEffect(() => {
    const handleFullscreenChange = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element | null }).webkitFullscreenElement ||
        null;
      setIsNativeFullscreen(Boolean(fsEl && fsEl === containerRef.current));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  // Khóa cuộn nền khi dùng chế độ Toàn màn hình CSS trên iPhone Safari (nơi div.requestFullscreen không khả dụng)
  useEffect(() => {
    if (!isPseudoFullscreen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsPseudoFullscreen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onEsc);
    };
  }, [isPseudoFullscreen]);

  const navigateToPrev = useCallback(() => {
    if (!prevFilm?.slug) return;
    setTransitioning({ direction: 'prev', title: prevFilm.title });
    requestAnimationFrame(() => {
      trackGaEvent('navigate_prev_film', { from_episode: episode.id, to_slug: prevFilm.slug });
      startTransition(() => {
        router.push(`/watch/${prevFilm.slug}`);
      });
    });
    setTimeout(() => setTransitioning(null), 2000);
  }, [prevFilm, router, episode.id]);

  const navigateToNext = useCallback(() => {
    if (!nextFilm?.slug) return;
    setTransitioning({ direction: 'next', title: nextFilm.title });
    requestAnimationFrame(() => {
      trackGaEvent('navigate_next_film', { from_episode: episode.id, to_slug: nextFilm.slug });
      startTransition(() => {
        router.push(`/watch/${nextFilm.slug}`);
      });
    });
    setTimeout(() => setTransitioning(null), 2000);
  }, [nextFilm, router, episode.id]);

  // Phím tắt chuẩn YouTube trên Desktop: Mũi tên Trái / J = Tua -10s, Mũi tên Phải / L = Tua +10s (không cướp phím cuộn trang Lên/Xuống!)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'ArrowLeft' || e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        handleSeekBy(-10);
      } else if (e.key === 'ArrowRight' || e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        handleSeekBy(10);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleSeekBy]);

  const toggleFullscreen = async () => {
    try {
      if (isPseudoFullscreen) {
        setIsPseudoFullscreen(false);
        return;
      }
      const fsEl =
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element | null }).webkitFullscreenElement;
      if (!fsEl) {
        const el = containerRef.current as (HTMLDivElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
        }) | null;
        if (el && typeof el.requestFullscreen === 'function') {
          await el.requestFullscreen();
          setIsNativeFullscreen(true);
        } else if (el && typeof el.webkitRequestFullscreen === 'function') {
          await el.webkitRequestFullscreen();
          setIsNativeFullscreen(true);
        } else {
          // iPhone Safari không hỗ trợ requestFullscreen trên thẻ <div> -> bật Fullscreen khung viền CSS để giữ cụm nút -10s/+10s nổi trên màn hình
          setIsPseudoFullscreen(true);
        }
        trackGaEvent('episode_fullscreen', { episode_id: episode.id, platform: episode.platform });
        // @ts-ignore
        if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.lock) {
          // @ts-ignore
          await screen.orientation.lock('landscape').catch(() => {});
        }
      } else {
        if (typeof document.exitFullscreen === 'function') {
          await document.exitFullscreen();
        }
        setIsNativeFullscreen(false);
        // @ts-ignore
        if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.unlock) {
          // @ts-ignore
          screen.orientation.unlock();
        }
      }
    } catch {
      // Fallback sang Pseudo Fullscreen nếu trình duyệt di động từ chối requestFullscreen trên thẻ div
      setIsPseudoFullscreen((prev) => !prev);
    }
  };

  return (
    <div
      ref={containerRef}
      className={`flex flex-col relative group items-center transition-all duration-300 ${
        isPseudoFullscreen
          ? 'fixed inset-0 z-[9999] w-screen h-[100dvh] bg-black p-0 justify-center overflow-hidden'
          : isNativeFullscreen
            ? 'w-full h-full bg-black p-0 justify-center overflow-hidden'
            : `overflow-visible rounded-2xl shadow-[0_0_30px_rgba(168,85,247,0.15)] border border-purple-900/40 p-2 sm:p-3.5 space-y-2.5 ${
                lightsOff ? 'z-[55] ring-2 ring-cyan-400/50 shadow-[0_0_60px_rgba(6,182,212,0.3)]' : ''
              } ${
                isVertical
                  ? 'w-full max-w-[420px] mx-auto bg-[#0a0514]/95 backdrop-blur-xl'
                  : 'w-full bg-[#0a0514]/95 backdrop-blur-md'
              }`
      }`}
    >
      {/* Màn che Tắt đèn Rạp phim (bấm ra ngoài để bật lại đèn ngay) */}
      {lightsOff && !isFullscreen && (
        <div
          aria-hidden="true"
          onClick={() => setLightsOff(false)}
          className="fixed inset-0 z-[-1] bg-black/82 backdrop-blur-[2px] cursor-pointer"
        />
      )}
      {/* Huy hiệu thứ tự phim & đồng hồ đếm ngược hẹn giờ ngủ góc trên bên trái */}
      {((typeof currentIndex === 'number' && typeof totalFilms === 'number' && !isFullscreen) ||
        sleepEndAt !== null) && (
        <div className="absolute top-3.5 left-3.5 z-30 flex items-center gap-2 pointer-events-auto">
          {typeof currentIndex === 'number' && typeof totalFilms === 'number' && !isFullscreen && (
            <div className="bg-black/75 backdrop-blur-md border border-cyan-500/30 text-cyan-300 text-[11px] font-mono font-medium px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow-sm pointer-events-none">
              <Film className="w-3 h-3 text-cyan-400" />
              <span>
                #{currentIndex + 1} / {totalFilms}
              </span>
            </div>
          )}
          {sleepEndAt !== null && (
            <button
              type="button"
              onClick={() => activateSleepTimer(null)}
              title="Đang bật hẹn giờ tắt phim — Bấm để hủy"
              className="bg-amber-950/90 hover:bg-rose-950/90 backdrop-blur-md border border-amber-400/50 text-amber-200 text-[11px] font-mono font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Moon className="w-3 h-3 text-amber-300" />
              <span>{formatCountdown(sleepRemainingSec)}</span>
              <X className="w-3 h-3 text-amber-300/80" />
            </button>
          )}
        </div>
      )}

      {/* Cụm nút nổi góc trên bên phải: khi Toàn màn hình có sẵn cả -10s / +10s / Thu nhỏ để bấm bằng 1 ngón cái */}
      <div className="absolute top-3.5 right-3.5 z-[60] flex items-center gap-1.5">
        {isFullscreen && !isSleepPaused && (
          <>
            <button
              type="button"
              onClick={() => handleSeekBy(-10)}
              className="touch-manipulation bg-black/75 hover:bg-black/95 active:scale-95 text-cyan-200 px-3 py-2 rounded-full border border-cyan-500/60 backdrop-blur-md text-xs font-extrabold flex items-center gap-1 shadow-lg transition cursor-pointer"
              title="Tua lùi 10 giây"
            >
              <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
              <span>-10s</span>
            </button>
            <button
              type="button"
              onClick={() => handleSeekBy(10)}
              className="touch-manipulation bg-black/75 hover:bg-black/95 active:scale-95 text-cyan-200 px-3 py-2 rounded-full border border-cyan-500/60 backdrop-blur-md text-xs font-extrabold flex items-center gap-1 shadow-lg transition cursor-pointer"
              title="Tua tới 10 giây"
            >
              <span>+10s</span>
              <RotateCw className="w-3.5 h-3.5 text-cyan-400" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={toggleFullscreen}
          className="touch-manipulation bg-black/75 hover:bg-black/95 text-white p-2.5 rounded-full shadow-[0_0_15px_rgba(6,182,212,0.5)] border border-cyan-500/80 backdrop-blur-sm transition-all flex items-center justify-center opacity-90 hover:opacity-100 cursor-pointer"
          title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình (Tự xoay ngang trên điện thoại)'}
        >
          {isFullscreen ? (
            <Minimize className="w-5 h-5 text-rose-400" />
          ) : (
            <Maximize className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400" />
          )}
        </button>
      </div>

      {/* Khung Video Chính */}
      <div
        className={`relative w-full ${
          isFullscreen
            ? 'h-full flex-1 max-w-none'
            : isVertical
              ? 'aspect-[9/16]'
              : 'max-w-4xl aspect-video'
        } bg-black ${isFullscreen ? '' : 'rounded-xl border border-cyan-500/20 shadow-inner'} overflow-hidden`}
      >
        {isSleepPaused ? (
          <div className="absolute inset-0 z-40 bg-[#040109] flex flex-col items-center justify-center p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shadow-[0_0_25px_rgba(245,158,11,0.25)]">
              <Moon className="w-7 h-7 text-amber-300" />
            </div>
            <div className="space-y-1.5 max-w-md">
              <h3 className="text-base sm:text-lg font-extrabold text-white">
                Đã tự động tắt phim theo hẹn giờ ngủ
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Âm thanh và luồng phát video đã được ngắt hoàn toàn để tiết kiệm pin và bảo vệ giấc ngủ của bạn.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setIsSleepPaused(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 text-white text-xs sm:text-sm font-bold shadow-lg transition cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>Tiếp tục xem phim</span>
              </button>
              <button
                type="button"
                onClick={() => activateSleepTimer(30)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-200 text-xs sm:text-sm font-semibold transition cursor-pointer"
              >
                <Moon className="w-4 h-4 text-amber-300" />
                <span>Xem thêm 30 phút</span>
              </button>
            </div>
          </div>
        ) : isFacebook && fbCanonicalHref && !usePlainFbIframe ? (
          <div key={fbDomId} ref={fbHostRef} className="absolute inset-0 w-full h-full bg-black">
            <div
              id={fbDomId}
              className="fb-video w-full h-full"
              data-href={fbCanonicalHref}
              data-allowfullscreen="false"
              data-autoplay="false"
              data-show-text="false"
            />
          </div>
        ) : (
          <iframe
            ref={ytIframeRef}
            id={ytDomId}
            key={cleanEmbedUrl}
            src={cleanEmbedUrl}
            title={episode.title}
            onLoad={isYoutube ? sendYtListeningHandshake : undefined}
            width={isVertical ? 420 : 896}
            height={isVertical ? 746 : 504}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="absolute top-0 left-0 w-full h-full border-0"
          />
        )}

        {/* HUD Phản hồi tức thì khi bấm Tua -10s / +10s */}
        {seekToast && (
          <div className="absolute inset-0 z-40 flex items-center justify-center pointer-events-none px-4">
            <div className="px-4 py-2.5 rounded-2xl bg-black/80 backdrop-blur-md border border-cyan-400/50 shadow-[0_0_25px_rgba(6,182,212,0.45)] text-center">
              {seekToast.hintOnly ? (
                <span className="text-xs sm:text-sm font-bold text-amber-200">
                  {seekToast.hintOnly}
                </span>
              ) : (
                <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-cyan-200">
                  {seekToast.accumulatedDelta < 0 ? (
                    <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400" />
                  ) : (
                    <RotateCw className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-400" />
                  )}
                  <span>
                    {seekToast.accumulatedDelta > 0
                      ? `+${seekToast.accumulatedDelta}s`
                      : `${seekToast.accumulatedDelta}s`}
                  </span>
                  {seekToast.targetTimeLabel && (
                    <span className="text-xs sm:text-sm font-mono text-white/90 bg-cyan-500/20 px-2 py-0.5 rounded-lg border border-cyan-400/30">
                      {seekToast.targetTimeLabel}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* HUD thông báo chuyển phim */}
        {transitioning && (
          <div className="absolute inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center pointer-events-none">
            <div className="w-14 h-14 rounded-full bg-gradient-to-tr from-cyan-500 to-purple-600 flex items-center justify-center shadow-[0_0_25px_rgba(6,182,212,0.8)] animate-bounce mb-3">
              {transitioning.direction === 'next' ? (
                <ChevronRight className="w-8 h-8 text-white" />
              ) : (
                <ChevronLeft className="w-8 h-8 text-white" />
              )}
            </div>
            <div className="text-cyan-300 font-bold text-xs uppercase tracking-wider mb-1">
              {transitioning.direction === 'next'
                ? 'Đang chuyển sang phim kế tiếp...'
                : 'Đang chuyển về phim trước...'}
            </div>
            <div className="text-white text-sm font-semibold max-w-xs truncate px-2">
              {transitioning.title}
            </div>
          </div>
        )}
      </div>

      {/* Thanh Điều Khiển Tối Ưu Công Thái Học Mobile & Desktop (Chuẩn Tap Target >= 40px cho Google Mobile & AdSense) */}
      {!isFullscreen && (
        <div className="w-full max-w-4xl flex flex-wrap items-center justify-between gap-2 px-0.5 pt-0.5 select-none">
          {/* Cụm nút Tua nhanh -10s / +10s nổi bật, dễ bấm bằng 1 ngón cái trên cả điện thoại lẫn chuột máy tính */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => handleSeekBy(-10)}
              className="touch-manipulation min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl bg-cyan-950/80 hover:bg-cyan-900/90 active:scale-95 border border-cyan-500/45 hover:border-cyan-400 text-cyan-200 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-[0_0_12px_rgba(6,182,212,0.18)] transition cursor-pointer"
              title="Tua lùi 10 giây (Phím tắt: Mũi tên Trái hoặc J)"
            >
              <RotateCcw className="w-4 h-4 text-cyan-400" />
              <span>-10s</span>
            </button>

            <button
              type="button"
              onClick={() => handleSeekBy(10)}
              className="touch-manipulation min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl bg-cyan-950/80 hover:bg-cyan-900/90 active:scale-95 border border-cyan-500/45 hover:border-cyan-400 text-cyan-200 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 shadow-[0_0_12px_rgba(6,182,212,0.18)] transition cursor-pointer"
              title="Tua tới 10 giây (Phím tắt: Mũi tên Phải hoặc L)"
            >
              <span>+10s</span>
              <RotateCw className="w-4 h-4 text-cyan-400" />
            </button>

            {/* Nút Hẹn giờ tắt phim ban đêm */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSleepMenuOpen((v) => !v)}
                className={`min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  sleepEndAt !== null
                    ? 'bg-amber-950/85 border-amber-400/60 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
                    : 'bg-slate-900/90 hover:bg-slate-800 border-purple-500/35 text-slate-200 hover:text-amber-200'
                }`}
                title="Hẹn giờ tự động tắt phim khi ngủ"
              >
                <Moon className="w-3.5 h-3.5 text-amber-300" />
                <span>
                  {sleepEndAt !== null
                    ? formatCountdown(sleepRemainingSec)
                    : 'Hẹn giờ'}
                </span>
              </button>

              {sleepMenuOpen && (
                <div className="absolute bottom-full mb-2 left-0 sm:left-1/2 sm:-translate-x-1/2 z-50 w-44 rounded-2xl bg-[#0d061a] border border-amber-500/40 shadow-[0_8px_30px_rgba(0,0,0,0.85)] p-1.5 space-y-1">
                  <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-300/90 border-b border-slate-800">
                    🌙 Hẹn giờ tắt phim
                  </div>
                  {[15, 30, 60, 90, 120].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => activateSleepTimer(mins)}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:bg-amber-500/20 hover:text-amber-200 transition flex items-center justify-between cursor-pointer"
                    >
                      <span>Sau {mins} phút</span>
                      <span className="text-[10px] text-slate-400">
                        {mins >= 60 ? `${mins / 60}h` : `${mins}p`}
                      </span>
                    </button>
                  ))}
                  {sleepEndAt !== null && (
                    <button
                      type="button"
                      onClick={() => activateSleepTimer(null)}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold text-rose-300 hover:bg-rose-500/20 transition border-t border-slate-800 cursor-pointer"
                    >
                      ✕ Hủy hẹn giờ
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Nút Tắt đèn Rạp phim giúp tập trung xem phim dài không mỏi mắt */}
            <button
              type="button"
              onClick={() => setLightsOff((v) => !v)}
              className={`min-h-[40px] flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                lightsOff
                  ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.6)]'
                  : 'bg-slate-900/90 hover:bg-slate-800 border-purple-500/35 text-slate-200 hover:text-cyan-200'
              }`}
              title={lightsOff ? 'Bật sáng lại giao diện xung quanh' : 'Tắt đèn xung quanh để tập trung xem phim'}
            >
              <Lightbulb className={`w-3.5 h-3.5 ${lightsOff ? 'text-slate-950 fill-slate-950' : 'text-cyan-300'}`} />
              <span className="hidden xs:inline sm:inline">{lightsOff ? 'Bật đèn' : 'Tắt đèn'}</span>
            </button>
          </div>

          {/* Cụm chuyển Phim khác / Phóng to ngang màn hình */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleFullscreen}
              className="touch-manipulation sm:hidden min-h-[40px] px-2.5 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/40 text-cyan-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
              title="Phóng to xoay ngang màn hình"
            >
              <Maximize className="w-3.5 h-3.5" />
              <span>Xoay ngang</span>
            </button>

            <button
              type="button"
              onClick={() => navigateToPrev()}
              disabled={!prevFilm}
              className="hidden sm:flex min-h-[40px] items-center gap-1 text-slate-200 hover:text-cyan-300 py-2 px-3 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-cyan-500/50 transition disabled:opacity-30 cursor-pointer text-xs font-semibold"
              title={prevFilm ? `Bộ trước: ${prevFilm.title}` : 'Không có'}
            >
              <ChevronLeft className="w-4 h-4 text-cyan-400" />
              <span>Bộ trước</span>
            </button>

            <button
              type="button"
              onClick={() => navigateToNext()}
              disabled={!nextFilm}
              className="hidden sm:flex min-h-[40px] items-center gap-1 text-slate-200 hover:text-purple-300 py-2 px-3 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-purple-500/50 transition disabled:opacity-30 cursor-pointer text-xs font-semibold"
              title={nextFilm ? `Bộ tiếp: ${nextFilm.title}` : 'Không có'}
            >
              <span>Bộ tiếp</span>
              <ChevronRight className="w-4 h-4 text-purple-400" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
