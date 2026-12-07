'use client';

import { useEffect, useRef, useState } from 'react';
import { CoinFace, DieFace } from '@/components/screens/Dice';
import { CORE_TIMING } from '@/lib/core/timing';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function DiceView({
  faces,
  total,
  label,
  onDone,
  hideAfterMs = 0,
  onHidden,
  actor,
  name,
  formula,
  controlled = false,
  rollingOverride,
}: {
  faces: readonly number[];
  total?: number;
  label?: string;
  onDone?: () => void;
  hideAfterMs?: number;
  onHidden?: () => void;
  actor?: 'player' | 'enemy' | 'ally';
  name?: string;
  formula?: string;
  controlled?: boolean;
  rollingOverride?: boolean;
}) {
  const [rolling, setRolling] = useState(!prefersReducedMotion());
  const sides = Math.max(2, Number(/d(\d+)/i.exec(formula ?? '')?.[1] ?? 6));
  const isCoin = /^1d2$/i.test((formula ?? '').replace(/\s+/g, ''));
  const [hidden, setHidden] = useState(false);
  const [shown, setShown] = useState<readonly number[]>(faces);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const hiddenRef = useRef(onHidden);
  hiddenRef.current = onHidden;

  useEffect(() => {
    if (controlled) return;
    setHidden(false);
    let hideTimer: number | null = null;
    const finish = () => {
      doneRef.current?.();
      if (hideAfterMs > 0) {
        hideTimer = window.setTimeout(() => {
          setHidden(true);
          hiddenRef.current?.();
        }, hideAfterMs);
      }
    };
    if (prefersReducedMotion()) {
      setShown(faces);
      setRolling(false);
      finish();
      return () => { if (hideTimer !== null) window.clearTimeout(hideTimer); };
    }
    setRolling(true);
    const started = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - started;
      if (elapsed > CORE_TIMING.roll) {
        setShown(faces);
        setRolling(false);
        window.clearInterval(timer);
        finish();
        return;
      }
      setShown(Array.from({ length: faces.length }, () => 1 + Math.floor(Math.random() * sides)));
    }, CORE_TIMING.rollTick);
    return () => {
      window.clearInterval(timer);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
    };
  }, [faces, hideAfterMs, controlled]);
  if (hidden) return null;
  const isRolling = rollingOverride ?? rolling;
  const shownFaces = controlled ? faces : shown;
  if (actor) {
    return (
      <div className={`combat-roll-card actor-${actor}${isRolling ? ' is-rolling' : ''}`} aria-live="polite">
        <div className="combat-roll-head">
          <span>{actor === 'player' ? 'ИГРОК' : actor === 'enemy' ? (name ?? 'ПРОТИВНИК') : (name ?? 'СОЮЗНИК')}</span>
        </div>
        <div className="combat-dice-live">
          <span className="combat-dice-faces">
            {isCoin
              ? <CoinFace value={shownFaces[0] ?? 1} rolling={isRolling} />
              : shownFaces.map((face, index) => <DieFace value={face} key={index} />)}
          </span>
          <span className="combat-roll-formula">{formula} {isRolling ? '…' : `= ${total ?? ''}`}</span>
        </div>
      </div>
    );
  }
  return (
    <div className={`core-dice${rolling ? ' is-rolling' : ''}`} aria-label={label ?? 'Бросок кубика'}>
      {label && <span className="core-dice-label">{label}</span>}
      <div className="core-dice-faces">
        {isCoin
          ? <CoinFace value={shown[0] ?? 1} rolling={rolling} />
          : shown.map((face, index) => <DieFace value={face} key={index} />)}
      </div>
      <span className="core-dice-total">{rolling ? '…' : total !== undefined ? `= ${total}` : ''}</span>
    </div>
  );
}
