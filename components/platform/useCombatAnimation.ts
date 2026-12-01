'use client';

import { useEffect, useState } from 'react';
import { CORE_TIMING } from '@/lib/core/timing';

/** Локальные визуальные фазы боя, не меняющие состояние ядра. */
export function useCombatAnimation(phase: string, nodeId: string) {
  const [shot, setShot] = useState(false);
  const [enemyHit, setEnemyHit] = useState(false);

  useEffect(() => {
    if (phase !== 'rolling') return;
    setShot(true);
    const timer = window.setTimeout(() => setShot(false), CORE_TIMING.shot);
    return () => window.clearTimeout(timer);
  }, [phase, nodeId]);

  useEffect(() => {
    if (phase !== 'enemy') return;
    setEnemyHit(true);
    const timer = window.setTimeout(() => setEnemyHit(false), CORE_TIMING.enemyHit);
    return () => window.clearTimeout(timer);
  }, [phase, nodeId]);

  return { shot, enemyHit };
}
