'use client';

import { useEffect, useRef, useState } from 'react';
import { DiceView } from './DiceView';
import { rollDie } from '@/lib/rng';
import { CORE_TIMING } from '@/lib/core/timing';
import { audio } from '@/lib/audio';

function diceCount(formula: string): number {
  return Math.max(1, Math.min(6, Number(/^(\d+)d/i.exec(formula)?.[1] ?? 1)));
}

function diceSides(formula: string): number {
  return Math.max(2, Number(/d(\d+)/i.exec(formula)?.[1] ?? 6));
}

/** Компактный бросок сцены в том же виде, что и бросок игрока в бою. */
export function SceneRoll({
  formula,
  onRoll,
  label,
  buttonClassName = 'choice',
  assetBase = '',
  modifier = 0,
}: {
  formula: string;
  onRoll: (faces: number[], total: number) => void;
  label: string;
  /** Бонус/штраф счётчика, который движок добавит к броску. */
  modifier?: number;
  buttonClassName?: string;
  assetBase?: string;
}) {
  const [roll, setRoll] = useState<{ faces: number[]; total: number } | null>(null);
  const committed = useRef(false);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const commitRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    if (!roll) return;
    const frame = window.requestAnimationFrame(() => {
      cardRef.current?.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    });
    // Страховка для мобильных браузеров: даже если onHidden/анимация
    // задержались, бросок не должен оставить игрока на замершем экране.
    const fallback = window.setTimeout(() => commitRef.current(), CORE_TIMING.roll + 600 + 1200);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(fallback);
    };
  }, [roll]);

  const start = () => {
    if (roll) return;
    const faces = Array.from({ length: diceCount(formula) }, () => rollDie(diceSides(formula)));
    audio.click();
    setRoll({ faces, total: faces.reduce((sum, value) => sum + value, 0) });
  };

  const commit = () => {
    if (!roll || committed.current) return;
    committed.current = true;
    onRoll(roll.faces, roll.total);
  };
  commitRef.current = commit;

  if (!roll) {
    return (
      <button type="button" className={buttonClassName} onClick={start}>
        {label}
      </button>
    );
  }

  return (
    <div className="scene-roll-inline" ref={cardRef} onClick={commit}>
      <DiceView
        actor="player"
        faces={roll.faces}
        total={roll.total + modifier}
        formula={formula}
        label="БРОСОК"
        sound={`${assetBase}${/^1d2$/i.test(formula.replace(/\s+/g, '')) ? 'assets/sounds/effects/coin-flip.mp3' : 'assets/sounds/effects/dice-roll.mp3'}`}
        hideAfterMs={600}
        onHidden={commit}
      />
    </div>
  );
}
