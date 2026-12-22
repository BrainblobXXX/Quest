'use client';

import { useEffect, useRef, useState } from 'react';
import { audio } from '@/lib/audio';
import { fishingChanceHit } from '@/lib/core/fishingChance';

type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'rest';
type BreathResult = 'success' | 'failure';

const INHALE_MS = 4200;
const HOLD_MS = 1200;
const EXHALE_MS = 4200;
const REST_MS = 500;
const CYCLE_MS = INHALE_MS + HOLD_MS + EXHALE_MS + REST_MS;

/**
 * Карточка дыхания: на вдохе кольцо расходится от центра к краю,
 * замирает и на выдохе сжимается обратно. Нужно попасть в зелёную
 * зону на вдохе и ещё раз — на выдохе.
 */
export function TaphophobiaBreathRing({
  chance,
  hint,
  title,
  detail,
  assetBase,
  onAction,
}: {
  chance: number;
  hint?: string;
  title: string;
  detail: string;
  assetBase?: string;
  onAction: (action: string) => void;
}) {
  const safeChance = Math.max(0, Math.min(1, chance));
  const [position, setPosition] = useState(0);
  const [phase, setPhase] = useState<BreathPhase>('inhale');
  const [inhaleDone, setInhaleDone] = useState(false);
  const [exhaleDone, setExhaleDone] = useState(false);
  const [result, setResult] = useState<BreathResult | null>(null);

  const positionRef = useRef(0);
  const phaseRef = useRef<BreathPhase>('inhale');
  const inhaleDoneRef = useRef(false);
  const exhaleDoneRef = useRef(false);
  const finishedRef = useRef(false);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    let frame = 0;
    const started = performance.now();
    const finish = (outcome: BreathResult) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setResult(outcome);
      onActionRef.current(`breath:${outcome}`);
    };
    const tick = (now: number) => {
      if (finishedRef.current) return;
      const elapsed = (now - started) % CYCLE_MS;
      let nextPosition = 0;
      let nextPhase: BreathPhase = 'inhale';
      if (elapsed < INHALE_MS) {
        nextPosition = 100 * (elapsed / INHALE_MS);
        nextPhase = 'inhale';
      } else if (elapsed < INHALE_MS + HOLD_MS) {
        nextPosition = 100;
        nextPhase = 'hold';
      } else if (elapsed < INHALE_MS + HOLD_MS + EXHALE_MS) {
        nextPosition = 100 * (1 - (elapsed - INHALE_MS - HOLD_MS) / EXHALE_MS);
        nextPhase = 'exhale';
      } else {
        nextPosition = 0;
        nextPhase = 'rest';
      }

      if (nextPhase !== phaseRef.current) {
        if (phaseRef.current === 'inhale' && !inhaleDoneRef.current) {
          phaseRef.current = nextPhase;
          setPhase(nextPhase);
          finish('failure');
          return;
        }
        if (phaseRef.current === 'exhale' && inhaleDoneRef.current && !exhaleDoneRef.current) {
          phaseRef.current = nextPhase;
          setPhase(nextPhase);
          finish('failure');
          return;
        }
        phaseRef.current = nextPhase;
        setPhase(nextPhase);
      }

      positionRef.current = nextPosition;
      setPosition(nextPosition);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const press = () => {
    if (finishedRef.current) return;
    const inZone = fishingChanceHit(safeChance, positionRef.current);
    const currentPhase = phaseRef.current;
    if (assetBase) {
      const sound = currentPhase === 'inhale' && !inhaleDoneRef.current
        ? 'assets/sounds/effects/inhale.mp3'
        : currentPhase === 'exhale' && inhaleDoneRef.current && !exhaleDoneRef.current
          ? 'assets/sounds/effects/exhale.mp3'
          : undefined;
      if (sound) audio.sfx(`${assetBase}${sound}`, 0.8);
    }
    if (currentPhase === 'inhale' && !inhaleDoneRef.current && inZone) {
      inhaleDoneRef.current = true;
      setInhaleDone(true);
      return;
    }
    if (currentPhase === 'exhale' && inhaleDoneRef.current && !exhaleDoneRef.current && inZone) {
      exhaleDoneRef.current = true;
      setExhaleDone(true);
      finishedRef.current = true;
      setResult('success');
      onActionRef.current('breath:success');
      return;
    }
    finishedRef.current = true;
    setResult('failure');
    onActionRef.current('breath:failure');
  };

  const displayPosition = Math.max(0, Math.min(100, position));
  const inZone = result ? result === 'success' : fishingChanceHit(safeChance, displayPosition);
  const scale = 0.18 + (displayPosition / 100) * 0.82;
  const phaseLabel = result === 'success'
    ? 'УСПЕХ'
    : result === 'failure'
      ? 'ПРОВАЛ'
      : phase === 'inhale'
        ? 'ВДОХ'
        : phase === 'hold'
          ? 'ЗАДЕРЖКА'
          : phase === 'exhale'
            ? 'ВЫДОХ'
            : 'ПАУЗА';
  const currentHint = result ? undefined : inhaleDone
    ? 'Теперь нажмите на выдохе в зелёной зоне.'
    : (hint ?? 'Нажмите на вдохе в зелёной зоне.');
  const actionLabel = result
    ? (result === 'success' ? 'УСПЕХ' : 'ПРОВАЛ')
    : phase === 'inhale'
      ? (inhaleDone ? 'ЗАДЕРЖКА' : 'ВДОХ')
      : phase === 'hold'
        ? 'ЗАДЕРЖКА'
        : phase === 'exhale'
          ? (exhaleDone ? 'ПАУЗА' : 'ВЫДОХ')
          : 'ПАУЗА';

  return (
    <button
      type="button"
      className={`breath-ring breath-ring-card${inZone ? ' is-success' : ' is-failure'}${result ? ' is-stopped' : ''}`}
      aria-label={`Дыхание: ${actionLabel.toLowerCase()}`}
      onClick={press}
      disabled={Boolean(result)}
    >
      <span className="breath-ring-stage">
        <span className="breath-ring-outer" aria-hidden="true" />
        <span className="breath-ring-moving" style={{ transform: `scale(${scale})` }} aria-hidden="true" />
        <span className="breath-ring-caption">{phaseLabel}</span>
      </span>
      <span className="breath-ring-title">{title}</span>
      <span className="breath-ring-detail">{detail}</span>
      <span className="breath-ring-progress" aria-hidden="true">
        <span className={inhaleDone ? 'is-done' : ''}>ВДОХ</span>
        <span className={exhaleDone ? 'is-done' : ''}>ВЫДОХ</span>
      </span>
      {currentHint && <span className="breath-ring-hint">{currentHint}</span>}
      <span className="breath-ring-action">{actionLabel}</span>
    </button>
  );
}
