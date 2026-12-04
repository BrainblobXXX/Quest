'use client';

import { useEffect, useRef, useState } from 'react';
import { FISHING_CHANCE_CELLS, fishingChanceCells, fishingChanceHit } from '@/lib/core/fishingChance';

/**
 * Интерактивная шкала шанса: маркер движется, пока игрок не нажмёт
 * «ОСТАНОВИТЬ». Результат определяется положением маркера.
 */
export function StopChanceBar({
  action,
  chance,
  label,
  hint,
  speed = 150,
  unstable = false,
  fatigued = false,
  onAction,
}: {
  action: string;
  chance: number;
  label: string;
  hint?: string;
  speed?: number;
  unstable?: boolean;
  fatigued?: boolean;
  onAction: (action: string) => void;
}) {
  const safeChance = Math.max(0, Math.min(1, chance));
  const cells = fishingChanceCells(safeChance);
  const [position, setPosition] = useState(50);
  const [stopped, setStopped] = useState(false);
  const [result, setResult] = useState<boolean | null>(null);
  const positionRef = useRef(0);
  const stoppedRef = useRef(false);
  const commitRef = useRef<number | null>(null);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      positionRef.current = 5;
      setPosition(5);
      return;
    }
    let frame = 0;
    const started = performance.now();
    positionRef.current = 50;
    setPosition(50);
    const tick = (now: number) => {
      if (stoppedRef.current) return;
      const phase = 50 + ((now - started) / 1000) * speed;
      const cycle = phase % 200;
      const next = cycle <= 100 ? cycle : 200 - cycle;
      positionRef.current = next;
      setPosition(next);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const stop = () => {
    if (stoppedRef.current) return;
    stoppedRef.current = true;
    setStopped(true);
    const frozenPosition = Math.round(positionRef.current);
    setResult(fishingChanceHit(safeChance, frozenPosition));
    const payload = `${action}:${frozenPosition}`;
    // Даём игроку увидеть, где остановился маркер.
    commitRef.current = window.setTimeout(() => onAction(payload), 450);
  };

  useEffect(() => () => {
    if (commitRef.current !== null) window.clearTimeout(commitRef.current);
  }, []);

  const inZone = result ?? fishingChanceHit(safeChance, position);
  const cellWidth = 100 / FISHING_CHANCE_CELLS;
  const activeCell = Math.max(0, Math.min(FISHING_CHANCE_CELLS - 1, Math.floor(position / cellWidth)));

  return (
    <div className={`stop-chance${stopped ? ' is-stopped' : ''}${unstable ? ' is-unstable' : ''}${fatigued ? ' is-fatigued' : ''}`} aria-label={label}>
      <div className="stop-chance-head">
        <span>{label}</span>
        <span className="stop-chance-hint">{hint ?? '100 делений: зелёные — успех, красные — провал'}</span>
      </div>
      <div className="stop-chance-track" aria-hidden="true">
        <div className="stop-chance-cells">
          {cells.map((success, index) => (
            <span
              key={index}
              className={`stop-chance-cell ${success ? 'is-success' : 'is-failure'}${index === activeCell ? ' is-active' : ''}`}
            />
          ))}
        </div>
        <div className="stop-chance-marker" style={{ left: `${position}%` }} />
      </div>
      <div className="stop-chance-scale">
        <span>0</span><span>50</span><span>100</span>
      </div>
      <div className={`stop-chance-result${stopped ? (inZone ? ' is-success' : ' is-failure') : ''}`}>
        {stopped ? (inZone ? 'УСПЕХ' : 'ПРОВАЛ') : '…'}
      </div>
      <button
        type="button"
        className="choice stop-chance-button"
        data-shortcut="A"
        disabled={stopped}
        onClick={stop}
      >
        A. ОСТАНОВИТЬ
      </button>
    </div>
  );
}
