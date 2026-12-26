'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getTypingSpeed, subscribeTypingSpeed } from './typingSpeed';

type Options = {
  /** Пауза между порциями символов, мс. */
  speedMs?: number;
  /** Сколько символов добавлять за один тик. */
  charsPerTick?: number;
  /** Выключено — текст показывается сразу. */
  enabled?: boolean;
  /** Сброс при смене сцены/строки, даже если текст совпал. */
  resetKey?: string | number;
  /** Микропауза после запятой и точки с запятой. */
  commaPauseMs?: number;
  /** Микропауза после точки, восклицательного и вопросительного знака. */
  periodPauseMs?: number;
};

/**
 * Общий эффект «ввода текста с экрана»: посимвольное появление,
 * возможность мгновенно показать весь текст и сигнал завершения.
 */
export function useTypewriter(text: string, options: Options = {}) {
  const { speedMs = 24, charsPerTick = 1, enabled = true, resetKey, commaPauseMs = 56, periodPauseMs = 110 } = options;
  const typingSpeed = useSyncExternalStore(subscribeTypingSpeed, getTypingSpeed, () => 1);
  const [count, setCount] = useState(0);
  const timerRef = useRef<number | null>(null);
  const speedRef = useRef(speedMs);
  const commaPauseRef = useRef(commaPauseMs);
  const periodPauseRef = useRef(periodPauseMs);
  const finishedRef = useRef(false);
  const [prevLine, setPrevLine] = useState({ resetKey, text });
  const freshLine = prevLine.resetKey !== resetKey || prevLine.text !== text;

  useEffect(() => {
    speedRef.current = Math.max(1, speedMs / typingSpeed);
    commaPauseRef.current = Math.max(1, commaPauseMs / typingSpeed);
    periodPauseRef.current = Math.max(1, periodPauseMs / typingSpeed);
  }, [speedMs, commaPauseMs, periodPauseMs, typingSpeed]);

  useEffect(() => {
    setPrevLine({ resetKey, text });
  }, [resetKey, text]);

  useEffect(() => {
    finishedRef.current = false;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!enabled || !text) {
      finishedRef.current = true;
      setCount(text.length);
      return;
    }
    setCount(0);
    let index = 0;
    const tick = () => {
      if (finishedRef.current) return;
      index = Math.min(text.length, index + Math.max(1, charsPerTick));
      setCount(index);
      if (index < text.length) {
        const previous = text[index - 1] ?? '';
        const punctuationPause = /^[,;]$/.test(previous)
          ? commaPauseRef.current
          : /^[.!?…]$/.test(previous)
            ? periodPauseRef.current
            : 0;
        timerRef.current = window.setTimeout(tick, Math.max(1, speedRef.current + punctuationPause));
      } else {
        timerRef.current = null;
        finishedRef.current = true;
      }
    };
    timerRef.current = window.setTimeout(tick, Math.max(1, speedRef.current));
    return () => {
      finishedRef.current = true;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [text, charsPerTick, enabled, resetKey]);

  const skip = useCallback(() => {
    setPrevLine({ resetKey, text });
    finishedRef.current = true;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setCount(text.length);
  }, [resetKey, text, text.length]);
  const visible = freshLine ? 0 : Math.min(count, text.length);
  return {
    count: visible,
    done: freshLine ? (!enabled || !text) : (!enabled || visible >= text.length),
    skip,
  };
}
