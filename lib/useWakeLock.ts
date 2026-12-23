'use client';

import { useEffect } from 'react';

type WakeLockSentinelLike = {
  release: () => Promise<void>;
};

/**
 * Не даёт экрану мобильного уходить в сон, пока идёт автоввод текста.
 * Сначала используется Screen Wake Lock API; если он недоступен
 * (например, на локальном HTTP), включается тихий зацикленный WebM.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof document === 'undefined') return;

    let cancelled = false;
    let sentinel: WakeLockSentinelLike | null = null;
    let fallbackVideo: HTMLVideoElement | null = null;

    const releaseWakeLock = () => {
      if (sentinel) {
        const current = sentinel;
        sentinel = null;
        void current.release().catch(() => {});
      }
    };

    const releaseFallback = () => {
      if (!fallbackVideo) return;
      const video = fallbackVideo;
      fallbackVideo = null;
      try {
        video.pause();
        video.removeAttribute('src');
        video.load();
      } catch {
        // элемент мог быть уже удалён
      }
      video.remove();
    };

    const startFallback = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      if (!fallbackVideo) {
        const video = document.createElement('video');
        video.src = '/keep-awake.webm';
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.setAttribute('playsinline', '');
        video.setAttribute('aria-hidden', 'true');
        video.tabIndex = -1;
        video.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
        document.body.appendChild(video);
        fallbackVideo = video;
      }
      try {
        await fallbackVideo.play();
      } catch {
        // браузер мог не разрешить фоновое воспроизведение
      }
    };

    const acquire = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      const wakeLock = (navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      }).wakeLock;
      if (wakeLock) {
        try {
          const current = await wakeLock.request('screen');
          if (cancelled) {
            void current.release().catch(() => {});
            return;
          }
          sentinel = current;
          return;
        } catch {
          // ниже — тихий видео-фолбэк
        }
      }
      await startFallback();
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void acquire();
      } else {
        releaseWakeLock();
        releaseFallback();
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onVisibility);
      releaseWakeLock();
      releaseFallback();
    };
  }, [active]);
}
