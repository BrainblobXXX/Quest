'use client';

import { useEffect } from 'react';

export function AutoAction({ action, delayMs = 600, onAction }: { action: string; delayMs?: number; onAction: (action: string) => void }) {
  useEffect(() => {
    const timer = window.setTimeout(() => onAction(action), delayMs);
    return () => window.clearTimeout(timer);
  }, [action, delayMs, onAction]);
  return null;
}
