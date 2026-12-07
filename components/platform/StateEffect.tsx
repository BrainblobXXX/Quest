'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import type { CoreStateEffect } from '@/lib/core';

const DURATIONS: Record<CoreStateEffect, number> = {
  gas: 1800,
  knockout: 1700,
  stun: 1400,
  net: 1500,
  dizzy: 1800,
};

/** Короткий полноэкранный эффект состояния: газ, удар, сеть, головокружение. */
export function StateEffect({ kind }: { kind: CoreStateEffect }) {
  const duration = DURATIONS[kind];
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), duration);
    return () => window.clearTimeout(timer);
  }, [duration]);

  if (!visible) return null;
  return (
    <div
      className={`state-effect state-${kind}`}
      style={{ '--state-duration': `${duration}ms` } as CSSProperties}
      aria-hidden="true"
    />
  );
}
