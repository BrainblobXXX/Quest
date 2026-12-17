'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { FISHING_CHANCE_CELLS, fishingChanceCells, fishingChanceHit, fishingChanceZones } from '@/lib/core/fishingChance';

type FishingChanceValue = {
  action: string;
  chance: number;
  label: string;
  hint?: string;
  speed: number;
  unstable: boolean;
  fatigued: boolean;
  position: number;
  stopped: boolean;
  frozenPosition: number | null;
  result: boolean | null;
  stop: () => void;
};

const FishingChanceContext = createContext<FishingChanceValue | null>(null);

/**
 * Общее состояние тайминга для шкалы и кольца вокруг поплавка.
 * Провайдер создаётся только на время фазы подсечки/вываживания.
 */
export function FishingChanceProvider({
  action,
  chance,
  label,
  hint,
  speed = 150,
  unstable = false,
  fatigued = false,
  onAction,
  children,
}: {
  action: string;
  chance: number;
  label: string;
  hint?: string;
  speed?: number;
  unstable?: boolean;
  fatigued?: boolean;
  onAction: (action: string) => void;
  children: ReactNode;
}) {
  const safeChance = Math.max(0, Math.min(1, chance));
  const [position, setPosition] = useState(50);
  const [stopped, setStopped] = useState(false);
  const [result, setResult] = useState<boolean | null>(null);
  const [frozenPosition, setFrozenPosition] = useState<number | null>(null);
  const positionRef = useRef(0);
  const stoppedRef = useRef(false);
  const commitRef = useRef<number | null>(null);

  useEffect(() => {
    // Это не декоративная анимация, а сама механика остановки.
    // Даже при включённом «уменьшении движения» маркер должен двигаться.
    let frame = 0;
    const started = performance.now();
    positionRef.current = 50;
    stoppedRef.current = false;
    setPosition(50);
    setStopped(false);
    setResult(null);
    setFrozenPosition(null);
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
    return () => {
      window.cancelAnimationFrame(frame);
      if (commitRef.current !== null) {
        window.clearTimeout(commitRef.current);
        commitRef.current = null;
      }
    };
  }, [action, chance, speed]);

  const stop = () => {
    if (stoppedRef.current) return;
    stoppedRef.current = true;
    setStopped(true);
    const frozen = Math.round(positionRef.current);
    setFrozenPosition(frozen);
    setResult(fishingChanceHit(safeChance, frozen));
    commitRef.current = window.setTimeout(() => {
      commitRef.current = null;
      onAction(`${action}:${frozen}`);
    }, 450);
  };

  return (
    <FishingChanceContext.Provider value={{
      action,
      chance: safeChance,
      label,
      hint,
      speed,
      unstable,
      fatigued,
      position,
      stopped,
      frozenPosition,
      result,
      stop,
    }}>
      {children}
    </FishingChanceContext.Provider>
  );
}

export function StopChanceBar({ ringMode = false }: { ringMode?: boolean }) {
  const ctx = useContext(FishingChanceContext);
  if (!ctx) return null;
  const { chance, label, hint, unstable, fatigued, position, stopped, frozenPosition, result, stop } = ctx;

  if (ringMode) {
    return (
      <div className="stop-chance is-ring-mode">
        <div className="stop-chance-odds">ШАНС: {Math.round(chance * 100)}%</div>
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
  const cells = fishingChanceCells(chance);
  const displayPosition = stopped ? (frozenPosition ?? position) : position;
  const inZone = result ?? fishingChanceHit(chance, displayPosition);
  const cellWidth = 100 / FISHING_CHANCE_CELLS;
  const activeCell = Math.max(0, Math.min(FISHING_CHANCE_CELLS - 1, Math.floor(displayPosition / cellWidth)));

  return (
    <div className={`stop-chance${stopped ? ' is-stopped' : ''}${unstable ? ' is-unstable' : ''}${fatigued ? ' is-fatigued' : ''}`} aria-label={label}>
      <div className="stop-chance-head">
        <span>{label}</span>
        <span className="stop-chance-hint">{hint ?? 'Остановите маркер в зелёной зоне'}</span>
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
        <div className="stop-chance-marker" style={{ left: `${displayPosition}%` }} />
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

/**
 * Кольцо вокруг поплавка. Движущееся кольцо сжимается и при совпадении
 * с целевым кольцом загорается зелёным — в этот момент нужно нажать.
 */
export function FishingRing({ variant = 'bobber' }: { variant?: 'bobber' | 'line' }) {
  const ctx = useContext(FishingChanceContext);
  if (!ctx) return null;
  const { chance, position, stopped, frozenPosition, result } = ctx;
  const displayPosition = stopped ? (frozenPosition ?? position) : position;
  const inZone = result ?? fishingChanceHit(chance, displayPosition);
  const scaleAt = (progress: number) => 1.6 - 1.2 * Math.max(0, Math.min(1, progress));
  const movingScale = scaleAt(displayPosition / 100);
  const zones = fishingChanceZones(chance);
  const cue = stopped ? (result ? 'УСПЕХ' : 'ПРОВАЛ') : inZone ? 'ЖМИ!' : '';

  return (
    <div
      className={`fishing-ring${variant === 'line' ? ' is-line' : ''}${inZone ? ' is-in-zone' : ''}${stopped ? ' is-stopped' : ''}${result === true ? ' is-success' : result === false ? ' is-failure' : ''}`}
      aria-hidden="true"
    >
      <svg className="fishing-ring-zones" viewBox="0 0 100 100" preserveAspectRatio="none">
        {zones.map((zone, index) => {
          const outerScale = scaleAt(zone.start);
          const innerScale = scaleAt(zone.end);
          const radius = ((outerScale + innerScale) / 2) * 50;
          const strokeWidth = Math.max(0.8, (outerScale - innerScale) * 50);
          return (
            <ellipse
              key={index}
              cx="50"
              cy="50"
              rx={radius}
              ry={radius}
              fill="none"
              stroke={zone.success ? 'rgba(155, 232, 107, .42)' : 'rgba(255, 90, 74, .34)'}
              strokeWidth={strokeWidth}
            />
          );
        })}
      </svg>
      <span className="fishing-ring-moving" style={{ transform: `scale(${movingScale})` }} />
      {cue && <span className="fishing-ring-cue">{cue}</span>}
    </div>
  );
}
