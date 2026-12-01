'use client';

import { useEffect, useRef, useState } from 'react';
import { DieFace } from '@/components/screens/Dice';
import { rollDie } from '@/lib/rng';
import { audio } from '@/lib/audio';
import { CORE_TIMING } from '@/lib/core/timing';

function diceCount(formula: string): number {
  return Math.max(1, Math.min(6, Number(/^(\d+)d/i.exec(formula)?.[1] ?? 1)));
}

/** Полноэкранный бросок сцены: автоматически, без подтверждения. */
function SceneRollOverlay({
  formula,
  onRoll,
}: {
  formula: string;
  onRoll: (faces: number[], total: number) => void;
}) {
  const count = diceCount(formula);
  const [faces, setFaces] = useState<number[]>([]);
  const [result, setResult] = useState<number[] | null>(null);
  const finished = useRef(false);
  const finishRef = useRef<() => void>(() => {});
  const onRollRef = useRef(onRoll);
  onRollRef.current = onRoll;
  const resultRef = useRef<number[] | null>(null);
  resultRef.current = result;
  const finalRef = useRef<number[] | null>(null);
  const resultFinishRef = useRef<number | null>(null);

  useEffect(() => {
    audio.click();
    const final = Array.from({ length: count }, () => rollDie(6));
    setFaces(Array.from({ length: count }, () => rollDie(6)));
    const spin = window.setInterval(() => {
      setFaces(Array.from({ length: count }, () => rollDie(6)));
    }, 80);

    finalRef.current = final;
    const finish = () => {
      const current = resultRef.current ?? finalRef.current;
      if (!current || finished.current) return;
      resultRef.current = current;
      setResult(current);
      finished.current = true;
      onRollRef.current(current, current.reduce((sum, value) => sum + value, 0));
    };
    finishRef.current = finish;

    const settle = window.setTimeout(() => {
      window.clearInterval(spin);
      setFaces(final);
      setResult(final);
      audio.beep();
      // Дублирующий таймер: эффект по result может быть потерян при
      // перерисовке/приостановке вкладки, а результат обязан примениться.
      resultFinishRef.current = window.setTimeout(() => finishRef.current(), 650);
    }, CORE_TIMING.roll);

    // Аварийный предел: оверлей не должен висеть вечно.
    const emergency = window.setTimeout(() => finishRef.current(), CORE_TIMING.roll + 2400);

    return () => {
      window.clearInterval(spin);
      window.clearTimeout(settle);
      window.clearTimeout(emergency);
      if (resultFinishRef.current !== null) window.clearTimeout(resultFinishRef.current);
    };
  }, [count]);

  useEffect(() => {
    if (!result) return;
    const timer = window.setTimeout(() => finishRef.current(), 650);
    return () => window.clearTimeout(timer);
  }, [result]);

  useEffect(() => {
    // Watchdog: даже если setTimeout после результата потерян/задушен,
    // повторная проверка всё равно завершит бросок.
    const timer = window.setInterval(() => {
      if (resultRef.current) finishRef.current();
    }, 700);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div
      className="scene-roll-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Бросок кубиков"
      onPointerDown={() => finishRef.current()}
    >
      <div className="scene-roll-panel">
        <div className="scene-roll-kicker">БРОСОК</div>
        <div className="scene-roll-formula">{formula.toUpperCase()}</div>
        <div className="scene-roll-stage">
          {faces.map((face, index) => (
            <DieFace value={face} key={index} className="combat-die-face scene-roll-die" />
          ))}
        </div>
        {result ? (
          <div className="scene-roll-total">
            {result.join(' + ')} = <strong>{result.reduce((sum, value) => sum + value, 0)}</strong>
          </div>
        ) : (
          <div className="scene-roll-wait">БРОСОК…</div>
        )}
      </div>
    </div>
  );
}

export function SceneRoll({
  formula,
  onRoll,
  label,
  buttonClassName = 'choice',
}: {
  formula: string;
  onRoll: (faces: number[], total: number) => void;
  label: string;
  buttonClassName?: string;
}) {
  const [rolling, setRolling] = useState(false);

  if (rolling) {
    return <SceneRollOverlay formula={formula} onRoll={onRoll} />;
  }

  return (
    <button type="button" className={buttonClassName} onClick={() => setRolling(true)}>
      {label}
    </button>
  );
}
