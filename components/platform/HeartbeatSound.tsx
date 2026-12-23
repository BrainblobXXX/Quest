'use client';

import { useEffect } from 'react';
import { audio } from '@/lib/audio';

/** Синтетический стук сердца; умеет ускоряться и переходить в flatline. */
export function HeartbeatSound({
  active,
  bpm = 78,
  accelerate = false,
  flatline = false,
  accelerateMs = 9000,
}: {
  active: boolean;
  bpm?: number;
  accelerate?: boolean;
  flatline?: boolean;
  accelerateMs?: number;
}) {
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    let timer = 0;
    let flatTimer = 0;

    if (!accelerate) {
      const interval = Math.max(350, Math.round(60000 / bpm));
      timer = window.setInterval(() => audio.heartbeat(), interval);
      return () => window.clearInterval(timer);
    }

    const started = performance.now();
    const beat = () => {
      if (stopped) return;
      const progress = Math.min(1, (performance.now() - started) / accelerateMs);
      // 64 → 190 уд/мин: ускорение по нарастающей.
      const currentBpm = 64 + (190 - 64) * Math.pow(progress, 1.7);
      audio.heartbeat();
      if (progress >= 1) {
        if (flatline) {
          flatTimer = window.setTimeout(() => {
            if (!stopped) audio.flatline();
          }, 260);
        }
        return;
      }
      timer = window.setTimeout(beat, 60000 / currentBpm);
    };
    beat();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.clearTimeout(flatTimer);
    };
  }, [active, bpm, accelerate, flatline, accelerateMs]);

  return null;
}
