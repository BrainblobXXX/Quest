'use client';

import { useEffect, useRef, useState } from 'react';
import { CoinFace, DieFace } from '@/components/screens/Dice';
import { CORE_TIMING } from '@/lib/core/timing';
import { audio } from '@/lib/audio';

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
  sound,
  soundVolume = 0.85,
  sequential = false,
  rollDurationMs = CORE_TIMING.roll,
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
  /** Звук, который играет вместе с началом анимации. */
  sound?: string;
  soundVolume?: number;
  /** Несколько монет бросаются по одной: следующая появляется после предыдущей. */
  sequential?: boolean;
  /** Длительность броска одной монеты в последовательном режиме. */
  rollDurationMs?: number;
}) {
  const [rolling, setRolling] = useState(true);
  const sides = Math.max(2, Number(/d(\d+)/i.exec(formula ?? '')?.[1] ?? 6));
  const isCoin = /^\d+d2$/i.test((formula ?? '').replace(/\s+/g, ''));
  const [hidden, setHidden] = useState(false);
  const [shown, setShown] = useState<readonly number[]>(faces);
  const [revealedCount, setRevealedCount] = useState(0);
  const [visibleCount, setVisibleCount] = useState(sequential && faces.length > 1 ? 1 : faces.length);
  const revealCountRef = useRef(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const hiddenRef = useRef(onHidden);
  hiddenRef.current = onHidden;

  useEffect(() => {
    if (controlled || (sequential && faces.length > 1)) return;
    setHidden(false);
    let hideTimer: number | null = null;
    const revealTimers: number[] = [];
    const finish = () => {
      doneRef.current?.();
      if (hideAfterMs > 0) {
        hideTimer = window.setTimeout(() => {
          setHidden(true);
          hiddenRef.current?.();
        }, hideAfterMs);
      }
    };
    const randomFaces = () => Array.from({ length: faces.length }, () => 1 + Math.floor(Math.random() * sides));
    setShown(randomFaces());
    setRolling(true);
    setRevealedCount(0);
    revealCountRef.current = 0;
    setVisibleCount(faces.length);
    if (sound) audio.sfx(sound, soundVolume);
    if (faces.length === 0) {
      setRolling(false);
      finish();
      return () => {
        if (hideTimer !== null) window.clearTimeout(hideTimer);
      };
    }
    const started = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - started;
      if (elapsed > CORE_TIMING.roll) {
        window.clearInterval(timer);
        // После общего броска монеты останавливаются по одной.
        faces.forEach((face, index) => {
          const revealTimer = window.setTimeout(() => {
            setShown((current) => {
              const next = [...current];
              next[index] = face;
              return next;
            });
            revealCountRef.current = index + 1;
            setRevealedCount(index + 1);
            if (index === faces.length - 1) {
              setRolling(false);
              finish();
            }
          }, index * 180);
          revealTimers.push(revealTimer);
        });
        return;
      }
      setShown((current) => current.map((value, index) => (
        index >= revealCountRef.current ? 1 + Math.floor(Math.random() * sides) : value
      )));
    }, CORE_TIMING.rollTick);
    return () => {
      window.clearInterval(timer);
      for (const revealTimer of revealTimers) window.clearTimeout(revealTimer);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
    };
  }, [faces, hideAfterMs, controlled, sequential, sound, soundVolume]);

  useEffect(() => {
    if (controlled || !sequential || faces.length <= 1 || !isCoin) return;
    setHidden(false);
    let hideTimer: number | null = null;
    let spinTimer: number | null = null;
    let finishTimer: number | null = null;
    const finish = () => {
      doneRef.current?.();
      if (hideAfterMs > 0) {
        hideTimer = window.setTimeout(() => {
          setHidden(true);
          hiddenRef.current?.();
        }, hideAfterMs);
      }
    };
    const randomValue = () => 1 + Math.floor(Math.random() * sides);
    setShown(Array.from({ length: faces.length }, randomValue));
    setRolling(true);
    setRevealedCount(0);
    revealCountRef.current = 0;
    setVisibleCount(1);
    let current = 0;
    const playSound = () => {
      if (sound) audio.sfx(sound, soundVolume);
    };
    const finishCoin = () => {
      if (spinTimer !== null) {
        window.clearInterval(spinTimer);
        spinTimer = null;
      }
      finishTimer = null;
      setShown((currentShown) => {
        const next = [...currentShown];
        next[current] = faces[current];
        return next;
      });
      if (current >= faces.length - 1) {
        setRevealedCount(faces.length);
        revealCountRef.current = faces.length;
        setVisibleCount(faces.length);
        setRolling(false);
        finish();
        return;
      }
      current += 1;
      setRevealedCount(current);
      revealCountRef.current = current;
      setVisibleCount(current + 1);
      startSpin();
    };
    const startSpin = () => {
      spinTimer = window.setInterval(() => {
        setShown((currentShown) => currentShown.map((value, index) => (
          index === current ? 1 + Math.floor(Math.random() * sides) : value
        )));
      }, CORE_TIMING.rollTick);
      finishTimer = window.setTimeout(finishCoin, Math.max(80, rollDurationMs));
    };
    playSound();
    startSpin();
    return () => {
      if (spinTimer !== null) window.clearInterval(spinTimer);
      if (finishTimer !== null) window.clearTimeout(finishTimer);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
    };
  }, [faces, hideAfterMs, controlled, sequential, rollDurationMs, sound, soundVolume, sides, isCoin]);

  if (hidden) return null;
  const isRolling = rollingOverride ?? rolling;
  const shownFaces = controlled ? faces : shown;
  const isSequentialCoins = sequential && faces.length > 1 && isCoin;
  const visibleFaces = isSequentialCoins ? shownFaces.slice(0, visibleCount) : shownFaces;
  const coinIsRolling = (index: number) => (
    isSequentialCoins
      ? rolling && index === revealedCount
      : isRolling && index >= revealedCount
  );
  if (actor) {
    return (
      <div className={`combat-roll-card actor-${actor}${isRolling ? ' is-rolling' : ''}`} aria-live="polite">
        <div className="combat-roll-head">
          <span>{actor === 'player' ? 'ИГРОК' : actor === 'enemy' ? (name ?? 'ПРОТИВНИК') : (name ?? 'СОЮЗНИК')}</span>
        </div>
        <div className="combat-dice-live">
          <span className="combat-dice-faces">
            {isCoin
              ? visibleFaces.map((face, index) => (
                  <CoinFace key={index} value={face} rolling={coinIsRolling(index)} />
                ))
              : visibleFaces.map((face, index) => <DieFace value={face} key={index} />)}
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
          ? visibleFaces.map((face, index) => (
              <CoinFace key={index} value={face} rolling={coinIsRolling(index)} />
            ))
          : visibleFaces.map((face, index) => <DieFace value={face} key={index} />)}
      </div>
      <span className="core-dice-total">{rolling ? '…' : total !== undefined ? `= ${total}` : ''}</span>
    </div>
  );
}
