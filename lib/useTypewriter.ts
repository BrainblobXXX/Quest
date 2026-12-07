'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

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
  const [count, setCount] = useState(0);
  const timerRef = useRef<number | null>(null);
  const finishedRef = useRef(false);
  const activeResetRef = useRef(resetKey);
  const activeTextRef = useRef(text);
  const freshLine = activeResetRef.current !== resetKey || activeTextRef.current !== text;
  if (freshLine) {
    activeResetRef.current = resetKey;
    activeTextRef.current = text;
  }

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
          ? commaPauseMs
          : /^[.!?…]$/.test(previous)
            ? periodPauseMs
            : 0;
        timerRef.current = window.setTimeout(tick, Math.max(1, speedMs + punctuationPause));
      } else {
        timerRef.current = null;
        finishedRef.current = true;
      }
    };
    timerRef.current = window.setTimeout(tick, Math.max(1, speedMs));
    return () => {
      finishedRef.current = true;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [text, speedMs, charsPerTick, enabled, resetKey, commaPauseMs, periodPauseMs]);

  const skip = useCallback(() => {
    activeResetRef.current = resetKey;
    activeTextRef.current = text;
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
