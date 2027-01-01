'use client';

import { useEffect, useRef, useState } from 'react';
import { DieFace } from '@/components/screens/Dice';
import { parseDice, rollDie } from '@/lib/rng';
import { initialRollTotal } from '@/lib/initialRolls';
import { audio } from '@/lib/audio';

export function CoreInitialRoll({
  title,
  base,
  formula,
  max,
  onDone,
}: {
  title: string;
  base: number;
  formula: string;
  /** Потолок счётчика (stat.max): итог броска клампится к нему. */
  max?: number;
  onDone: (value: number, faces?: number[]) => void;
}) {
  const parsed = parseDice(formula) ?? { count: 2, faces: 6, bonus: 0 };
  const count = Math.max(1, Math.min(6, parsed.count));
  const sides = parsed.faces;
  const bonus = parsed.bonus;
  const [phase, setPhase] = useState<'offer' | 'rolling' | 'done'>('offer');
  const [faces, setFaces] = useState<number[]>([]);
  const [rolls, setRolls] = useState<number[]>([]);
  const timer = useRef<number | null>(null);
  const interval = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    if (interval.current !== null) window.clearInterval(interval.current);
  }, []);

  const roll = () => {
    if (phase !== 'offer') return;
    const values = Array.from({ length: count }, () => rollDie(sides));
    setRolls(values);
    setFaces(Array.from({ length: count }, () => rollDie(sides)));
    setPhase('rolling');
    audio.click();
    interval.current = window.setInterval(() => {
      setFaces(Array.from({ length: count }, () => rollDie(sides)));
    }, 80);
    timer.current = window.setTimeout(() => {
      if (interval.current !== null) window.clearInterval(interval.current);
      setFaces(values);
      setPhase('done');
      timer.current = null;
      audio.beep();
    }, 1500);
  };

  const sum = rolls.reduce((total, value) => total + value, 0);
  const rawTotal = base + sum + bonus;
  const total = initialRollTotal(base, rolls, max, bonus);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ' && event.key !== '1') return;
      if (phase === 'offer') {
        event.preventDefault();
        roll();
      } else if (phase === 'done') {
        event.preventDefault();
        onDone(total, rolls);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="stamina-roll">
      <div className="stamina-roll-kicker">НАЧАЛО ПРИКЛЮЧЕНИЯ</div>
      <h1 className="stamina-roll-title">БРОСОК: {title.toUpperCase()}</h1>
      <div className="stamina-roll-text">
        Чтобы определить {base ? `начальную ${title.toLowerCase()}` : 'результат'}, бросьте {formula}{base ? ` и добавьте ${base}` : ''}.
      </div>
      <div className="stamina-roll-stage">
        {faces.map((face, index) => <DieFace value={face} sides={sides} key={index} className="combat-die-face stamina-die-face" />)}
        {faces.length === 0 && <span className="stamina-roll-empty">—</span>}
      </div>
      {phase === 'offer' && (
        <div className="choices stamina-roll-choices">
          <button type="button" className="choice selected" onClick={roll}>1. БРОСИТЬ КУБИКИ</button>
        </div>
      )}
      {phase === 'rolling' && <div className="stamina-roll-note">БРОСОК…</div>}
      {phase === 'done' && (
        <div className="stamina-roll-result">
          {rolls.join(' + ')}{base ? ` + ${base}` : ''}{bonus ? ` ${bonus > 0 ? '+' : '−'} ${Math.abs(bonus)}` : ''} = <strong>{total}</strong>
          {max !== undefined && rawTotal > total && <span className="stamina-roll-max"> (макс. {max})</span>}
          <div className="choices stamina-roll-choices">
            <button type="button" className="choice selected" onClick={() => onDone(total, rolls)}>1. ПРОДОЛЖИТЬ</button>
          </div>
        </div>
      )}
    </div>
  );
}
