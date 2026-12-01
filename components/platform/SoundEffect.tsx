'use client';

import { useEffect } from 'react';

export function SoundEffect({ src, volume = 0.5, delayMs = 0 }: { src: string; volume?: number; delayMs?: number }) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const audio = new Audio(src);
    audio.volume = volume;
    const timer = window.setTimeout(() => { void audio.play().catch(() => {}); }, delayMs);
    return () => {
      window.clearTimeout(timer);
      audio.pause();
      audio.src = '';
    };
  }, [src, volume, delayMs]);
  return null;
}
