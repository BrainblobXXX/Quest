'use client';

import { useEffect, useRef, useState } from 'react';
import type { CoreActivityLayout } from '@/lib/core';
import { CORE_TIMING } from '@/lib/core/timing';
import { useTypewriter } from '@/lib/useTypewriter';
import { DiceView } from './DiceView';

type BrawlDice = NonNullable<CoreActivityLayout['dice']>;

type TypingLine = {
  text: string;
  id: number;
};

/**
 * Лог боя «Стальной крысы»: новые строки печатаются по очереди, а бросок
 * монет показывается карточкой с анимацией до появления его результата.
 */
export function BrawlLog({
  log,
  dice,
  actionKey,
  assetBase,
  assetVersion,
}: {
  log: readonly string[];
  dice?: BrawlDice;
  actionKey?: string | number;
  assetBase: string;
  assetVersion?: string;
}) {
  const startsWithDice = Boolean(dice);
  const [displayed, setDisplayed] = useState<string[]>(startsWithDice ? [] : [...log]);
  const [queue, setQueue] = useState<string[]>(startsWithDice ? [...log] : []);
  const [typing, setTyping] = useState<TypingLine | null>(null);
  const [diceDone, setDiceDone] = useState(!dice);
  const previousLog = useRef<readonly string[]>(log);
  const nextId = useRef(1);
  const logRef = useRef<HTMLDivElement>(null);

  const diceSignature = dice
    ? `${String(actionKey ?? '')}:${dice.formula ?? ''}:${dice.faces.join(',')}:${dice.label ?? ''}`
    : '';

  useEffect(() => {
    setDiceDone(!dice);
  }, [diceSignature, Boolean(dice)]);

  useEffect(() => {
    const previous = previousLog.current;
    const isPrefix = previous.length <= log.length && previous.every((line, index) => line === log[index]);
    previousLog.current = log;
    if (!isPrefix) {
      setDisplayed([...log]);
      setQueue([]);
      setTyping(null);
      return;
    }
    if (log.length > previous.length) {
      const added = log.slice(previous.length);
      setQueue((current) => [...current, ...added]);
    }
  }, [log]);

  useEffect(() => {
    if (typing || queue.length === 0 || !diceDone) return;
    const [next, ...rest] = queue;
    setQueue(rest);
    setTyping({ text: next, id: nextId.current });
    nextId.current += 1;
  }, [queue, typing, diceDone]);

  const typingText = typing?.text ?? '';
  const typer = useTypewriter(typingText, {
    speedMs: 14,
    charsPerTick: 1,
    enabled: Boolean(typing),
    resetKey: typing?.id,
  });

  useEffect(() => {
    if (!typing || !typer.done) return;
    const timer = window.setTimeout(() => {
      setDisplayed((current) => [...current, typing.text]);
      setTyping(null);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [typing, typer.done]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const node = logRef.current;
      if (node) node.scrollTop = node.scrollHeight;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [displayed, typing, typer.count, diceDone]);

  const lines = displayed.slice(-12);
  const sound = dice
    ? `${assetBase}assets/sounds/effects/coin-flip.mp3${assetVersion ? `?v=${encodeURIComponent(assetVersion)}` : ''}`
    : undefined;

  return (
    <div className="combat-log brawl-log" ref={logRef} aria-live="polite">
      {lines.map((line, index) => (
        <div key={`${line}-${index}`} className={!typing && index === lines.length - 1 ? 'combat-log-last' : ''}>
          &gt; {line}
        </div>
      ))}
      {typing && (
        <div key={`typing-${typing.id}`} className="combat-log-last brawl-log-typing">
          &gt; {typingText.slice(0, typer.count)}<span className="brawl-log-caret">▌</span>
        </div>
      )}
      {dice && !diceDone && (
        <DiceView
          key={`brawl-roll-${diceSignature}`}
          actor={dice.actor}
          name={dice.name}
          faces={dice.faces}
          total={dice.total}
          formula={dice.formula}
          label={dice.label}
          sound={sound}
          soundVolume={0.5355}
          sequential={dice.faces.length > 1}
          rollDurationMs={420}
          hideAfterMs={CORE_TIMING.resultHold}
          onHidden={() => setDiceDone(true)}
        />
      )}
    </div>
  );
}
