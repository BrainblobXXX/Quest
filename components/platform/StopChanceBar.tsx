'use client';

import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { FISHING_HINT_CHANGE_EVENT, loadFishingHint } from '@/lib/fishingSettings';
import { FISHING_CHANCE_CELLS, fishingChanceCells, fishingChanceHit, fishingChanceZones } from '@/lib/mechanics/fishingChance';

type FishingChanceValue = {
  action: string;
  chance: number;
  label: string;
  hint?: string;
  speed: number;
  unstable: boolean;
  fatigued: boolean;
  intoxication: number;
  maxIntoxication: number;
  fatigue: number;
  maxFatigue: number;
  position: number;
  stopped: boolean;
  paused: boolean;
  frozenPosition: number | null;
  result: boolean | null;
  breathPhase: 'inhale' | 'hold' | 'exhale' | 'rest';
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
  intoxication = 0,
  maxIntoxication = 10,
  fatigue = 0,
  maxFatigue = 10,
  pattern = 'linear',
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
  intoxication?: number;
  maxIntoxication?: number;
  fatigue?: number;
  maxFatigue?: number;
  /** linear — обычная шкала; breath — вдох от центра к краю, задержка и выдох обратно. */
  pattern?: 'linear' | 'breath';
  onAction: (action: string) => void;
  children: ReactNode;
}) {
  const safeChance = Math.max(0, Math.min(1, chance));
  const [position, setPosition] = useState(pattern === 'breath' ? 0 : 100);
  const [breathPhase, setBreathPhase] = useState<'inhale' | 'hold' | 'exhale' | 'rest'>('inhale');
  const [stopped, setStopped] = useState(false);
  const [paused, setPaused] = useState(false);
  const [result, setResult] = useState<boolean | null>(null);
  const [frozenPosition, setFrozenPosition] = useState<number | null>(null);
  const positionRef = useRef(100);
  const stoppedRef = useRef(false);
  const pausedRef = useRef(false);
  const commitRef = useRef<number | null>(null);

  useEffect(() => {
    // Это не декоративная анимация, а сама механика остановки.
    // Даже при включённом «уменьшении движения» маркер должен двигаться.
    let frame = 0;
    let cycleStarted = performance.now();
    let pauseUntil = 0;
    const duration = 100 / Math.max(1, speed);
    const inhaleMs = 4200;
    const holdMs = 1200;
    const exhaleMs = 4200;
    const restMs = 500;
    const breathCycle = inhaleMs + holdMs + exhaleMs + restMs;
    positionRef.current = pattern === 'breath' ? 0 : 100;
    pausedRef.current = false;
    stoppedRef.current = false;
    setPosition(pattern === 'breath' ? 0 : 100);
    setBreathPhase('inhale');
    setStopped(false);
    setPaused(false);
    setResult(null);
    setFrozenPosition(null);
    const tick = (now: number) => {
      if (stoppedRef.current) return;
      if (pattern === 'breath') {
        const elapsed = (now - cycleStarted) % breathCycle;
        let next = 0;
        let phase: 'inhale' | 'hold' | 'exhale' | 'rest' = 'inhale';
        if (elapsed < inhaleMs) {
          next = 100 * (elapsed / inhaleMs);
          phase = 'inhale';
        } else if (elapsed < inhaleMs + holdMs) {
          next = 100;
          phase = 'hold';
        } else if (elapsed < inhaleMs + holdMs + exhaleMs) {
          next = 100 * (1 - (elapsed - inhaleMs - holdMs) / exhaleMs);
          phase = 'exhale';
        } else {
          next = 0;
          phase = 'rest';
        }
        positionRef.current = next;
        setPosition(next);
        setBreathPhase(phase);
        frame = window.requestAnimationFrame(tick);
        return;
      }
      if (now < pauseUntil) {
        frame = window.requestAnimationFrame(tick);
        return;
      }
      if (pausedRef.current) {
        pausedRef.current = false;
        setPaused(false);
        cycleStarted = now;
      }
      const elapsed = Math.max(0, (now - cycleStarted) / 1000);
      if (elapsed >= duration) {
        positionRef.current = 0;
        setPosition(0);
        pausedRef.current = true;
        setPaused(true);
        pauseUntil = now + (0.1 + Math.random() * 0.6) * 1000;
        frame = window.requestAnimationFrame(tick);
        return;
      }
      const next = 100 * (1 - elapsed / duration);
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
  }, [action, chance, speed, pattern]);

  const stop = () => {
    if (stoppedRef.current || pausedRef.current) return;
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
      intoxication,
      maxIntoxication,
      fatigue,
      maxFatigue,
      position,
      stopped,
      paused,
      frozenPosition,
      result,
      breathPhase,
      stop,
    }}>
      {children}
    </FishingChanceContext.Provider>
  );
}

export function StopChanceBar({ ringMode = false }: { ringMode?: boolean }) {
  const ctx = useContext(FishingChanceContext);
  if (!ctx) return null;
  const { chance, label, hint, unstable, fatigued, position, stopped, paused, frozenPosition, result, stop } = ctx;

  if (ringMode) {
    return (
      <div className="stop-chance is-ring-mode">
        <div className="stop-chance-odds">ШАНС: {Math.round(chance * 100)}%</div>
        <button
          type="button"
          className="choice stop-chance-button"
          data-shortcut="A"
          disabled={stopped || paused}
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
    <div className={`stop-chance${stopped ? ' is-stopped' : ''}${paused ? ' is-paused' : ''}${unstable ? ' is-unstable' : ''}${fatigued ? ' is-fatigued' : ''}`} aria-label={label}>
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
        disabled={stopped || paused}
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
  const [showHint, setShowHint] = useState(() => loadFishingHint());
  useEffect(() => {
    const onHintChange = () => setShowHint(loadFishingHint());
    window.addEventListener(FISHING_HINT_CHANGE_EVENT, onHintChange);
    window.addEventListener('storage', onHintChange);
    return () => {
      window.removeEventListener(FISHING_HINT_CHANGE_EVENT, onHintChange);
      window.removeEventListener('storage', onHintChange);
    };
  }, []);
  if (!ctx) return null;
  const { chance, position, stopped, paused, frozenPosition, result, intoxication, maxIntoxication, fatigue, maxFatigue } = ctx;
  const displayPosition = stopped ? (frozenPosition ?? position) : position;
  const inZone = result ?? fishingChanceHit(chance, displayPosition);
  const scaleAt = (progress: number) => 1.6 - 1.2 * Math.max(0, Math.min(1, progress));
  const movingScale = scaleAt(displayPosition / 100);
  const zones = fishingChanceZones(chance);
  const level = Math.max(0, Math.min(maxIntoxication, intoxication));
  const colorless = maxIntoxication > 0 && level >= maxIntoxication;
  const fatigueLevel = Math.max(0, Math.min(maxFatigue, fatigue));
  const fatigueBlur = Math.min(5, fatigueLevel * 0.42);
  const cue = stopped ? (result ? 'УСПЕХ' : 'ПРОВАЛ') : paused ? '' : !showHint ? '' : level >= 7 ? '' : inZone ? 'ЖМИ!' : '';
  const ghostCount = level > 2 ? (level >= 5 ? 2 : 1) : 0;
  const strength = Math.max(0, level - 2);
  const layer = () => (
    <>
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
              stroke={colorless ? 'rgba(205, 190, 145, .24)' : zone.success ? 'rgba(155, 232, 107, .42)' : 'rgba(255, 90, 74, .34)'}
              strokeWidth={strokeWidth}
            />
          );
        })}
      </svg>
      <span className="fishing-ring-moving" style={{ transform: `scale(${movingScale})` }} />
    </>
  );
  const ghosts = Array.from({ length: ghostCount }, (_, index) => {
    const direction = index === 0 ? 1 : -1;
    const dx = direction * (2.5 + strength * 1.05);
    const dy = direction * (1.7 + strength * 0.65);
    const rot = direction * (1.4 + strength * 0.55);
    const wobble = 1.5 + strength * 0.9;
    const style = {
      '--dx': `${dx}px`,
      '--dy': `${dy}px`,
      '--rot': `${rot}deg`,
      '--wobble': `${wobble}px`,
      animationDelay: `${index * 0.18}s`,
      opacity: Math.min(.62, .32 + strength * 0.035),
    } as CSSProperties;
    return (
      <div key={`ghost-${index}`} className="fishing-ring-ghost" style={style} aria-hidden="true">
        {layer()}
      </div>
    );
  });

  return (
    <div
      className={`fishing-ring${variant === 'line' ? ' is-line' : ''}${inZone ? ' is-in-zone' : ''}${paused ? ' is-paused' : ''}${stopped ? ' is-stopped' : ''}${result === true ? ' is-success' : result === false ? ' is-failure' : ''}${colorless ? ' is-colorless' : ''}`}
      style={{ '--fatigue-blur': `${fatigueBlur}px` } as CSSProperties}
      aria-hidden="true"
    >
      {layer()}
      {ghosts}
      {cue && <span className="fishing-ring-cue">{cue}</span>}
    </div>
  );
}
