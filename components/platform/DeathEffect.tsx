'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import type { CoreDeathEffect } from '@/lib/core';

const DURATIONS: Record<CoreDeathEffect, number> = {
  infection: 2000,
  gunshot: 1200,
  explosion: 1500,
  fall: 1600,
  vehicle: 1300,
  beast: 1600,
  poison: 1900,
  bleed: 2000,
};

/** Полноэкранный glitch-эффект смерти. Не перехватывает управление. */
export function DeathEffect({ kind }: { kind: CoreDeathEffect }) {
  const duration = DURATIONS[kind];
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), duration);
    return () => window.clearTimeout(timer);
  }, [duration]);

  if (!visible) return null;
  return (
    <div
      className={`death-effect death-${kind}`}
      style={{ '--death-duration': `${duration}ms` } as CSSProperties}
      aria-hidden="true"
    />
  );
}
