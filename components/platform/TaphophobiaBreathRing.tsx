'use client';

import { useEffect, useRef, useState } from 'react';
import { audio } from '@/lib/audio';

type BreathStage = 'inhale-wait' | 'inhale-anim' | 'exhale-wait' | 'exhale-anim' | 'done';
type HeartHighlight = 'red' | 'green';
type ExhaleOutcome = 'success' | 'failure';

const INHALE_MS = 2100;
const HOLD_MS = 1200;
const EXHALE_MS = 2100;
const SUCCESS_PAUSE_MS = 1000;
const BEAT_MS = 700;
const RED_BEATS = 3;
const GREEN_WINDOW_MS = 1000;
const BREATH_FRAMES = [
  'assets/breath/breath-1.webp',
  'assets/breath/breath-2.webp',
  'assets/breath/breath-3.webp',
  'assets/breath/breath-4.webp',
  'assets/breath/breath-5.webp',
];

/**
 * Дыхательная мини-игра:
 *  - сердце в области груди бьётся три раза красным, затем загорается зелёная точка;
 *  - в зелёное окно (1 секунда) игрок нажимает «Вдох»;
 *  - после этого проигрывается анимация вдоха и звук вдоха;
 *  - затем даётся один сердечный цикл на выдох; при промахе — авто-выдох и рестарт;
 *  - успешный выдох доигрывает анимацию и через секунду завершает мини-игру.
 * Кадры лёгких до выбора игрока стоят на первом кадре.
 */
export function TaphophobiaBreathRing({
  hint,
  title,
  detail,
  tutorial = false,
  status = [],
  log = [],
  assetBase,
  assetVersion,
  onAction,
}: {
  chance?: number;
  hint?: string;
  title: string;
  detail: string;
  tutorial?: boolean;
  status?: readonly { label: string; value: number; max?: number; tone?: string }[];
  log?: readonly string[];
  assetBase?: string;
  assetVersion?: string;
  onAction: (action: string) => void;
}) {
  const [stage, setStage] = useState<BreathStage>('inhale-wait');
  const [frameIndex, setFrameIndex] = useState(0);
  const [highlight, setHighlight] = useState<HeartHighlight>('red');
  const [heartbeatPulse, setHeartbeatPulse] = useState(0);
  const [heartLoopKey, setHeartLoopKey] = useState(0);
  const [penaltyNotice, setPenaltyNotice] = useState(false);

  const stageRef = useRef<BreathStage>('inhale-wait');
  const highlightRef = useRef<HeartHighlight>('red');
  const exhaleOutcomeRef = useRef<ExhaleOutcome>('success');
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  stageRef.current = stage;

  const setHighlightValue = (value: HeartHighlight) => {
    highlightRef.current = value;
    setHighlight(value);
  };

  const applyPenalty = () => {
    setPenaltyNotice(true);
    onActionRef.current('breath:penalty');
  };

  // Сердечный цикл: 3 красных удара → зелёная точка → 1 секунда на нажатие.
  // Во время анимации вдоха сердечный цикл и его звук ставятся на паузу.
  useEffect(() => {
    if (stage === 'done' || stage === 'inhale-anim') return;
    let cancelled = false;
    const timers: number[] = [];
    const schedule = (delay: number, callback: () => void) => {
      const id = window.setTimeout(() => {
        if (!cancelled) callback();
      }, delay);
      timers.push(id);
    };

    const beat = (color: HeartHighlight) => {
      if (cancelled) return;
      setHighlightValue(color);
      setHeartbeatPulse((value) => value + 1);
      audio.heartbeat();
    };

    const runLoop = () => {
      // Планируем удары от одной точки, чтобы таймеры не «уползали»
      // относительно звука и пульсации сердца.
      const startedAt = performance.now();
      const at = (index: number, callback: () => void) => {
        const target = startedAt + index * BEAT_MS;
        schedule(Math.max(0, target - performance.now()), callback);
      };
      for (let index = 0; index < RED_BEATS; index += 1) {
        at(index, () => beat('red'));
      }
      at(RED_BEATS, () => {
        beat('green');
        schedule(GREEN_WINDOW_MS, () => {
          if (cancelled) return;
          if (stageRef.current === 'inhale-wait') {
            // Пропуск зелёного окна сам по себе не считается провалом:
            // просто запускаем новый цикл. Штраф — только за нажатие не вовремя.
            setHeartLoopKey((value) => value + 1);
            return;
          }
          if (stageRef.current === 'exhale-wait') {
            exhaleOutcomeRef.current = 'failure';
            applyPenalty();
            stageRef.current = 'exhale-anim';
            setStage('exhale-anim');
            return;
          }
          // Во время анимации сердце продолжает биться без наказаний.
          runLoop();
        });
      });
    };

    runLoop();
    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [stage, heartLoopKey]);

  // Анимация вдоха/выдоха и таймеры переходов между этапами.
  useEffect(() => {
    if (stage === 'inhale-wait') {
      setFrameIndex(0);
      return;
    }
    if (stage === 'exhale-wait') {
      setFrameIndex(BREATH_FRAMES.length - 1);
      return;
    }
    if (stage === 'done') return;
    let cancelled = false;
    let raf = 0;
    let holdTimer = 0;
    let finishTimer = 0;

    if (stage === 'inhale-anim') {
      setFrameIndex(0);
      if (assetBase) audio.sfx(`${assetBase}assets/sounds/effects/inhale.mp3`, 0.8);
      const started = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const progress = Math.min(1, (now - started) / INHALE_MS);
        const next = Math.floor(progress * (BREATH_FRAMES.length - 1));
        setFrameIndex(next);
        if (progress < 1) {
          raf = window.requestAnimationFrame(tick);
          return;
        }
        setFrameIndex(BREATH_FRAMES.length - 1);
        holdTimer = window.setTimeout(() => {
          if (!cancelled) {
            setFrameIndex(BREATH_FRAMES.length - 1);
            setStage('exhale-wait');
          }
        }, HOLD_MS);
      };
      raf = window.requestAnimationFrame(tick);
      return () => {
        cancelled = true;
        window.cancelAnimationFrame(raf);
        window.clearTimeout(holdTimer);
      };
    }

    // exhale-anim
    setFrameIndex(BREATH_FRAMES.length - 1);
    if (assetBase) audio.sfx(`${assetBase}assets/sounds/effects/exhale.mp3`, 0.8);
    const started = performance.now();
    const tick = (now: number) => {
      if (cancelled) return;
      const progress = Math.min(1, (now - started) / EXHALE_MS);
      const next = (BREATH_FRAMES.length - 1) - Math.floor(progress * (BREATH_FRAMES.length - 1));
      setFrameIndex(next);
      if (progress < 1) {
        raf = window.requestAnimationFrame(tick);
        return;
      }
      setFrameIndex(0);
      if (exhaleOutcomeRef.current === 'success') {
        finishTimer = window.setTimeout(() => {
          if (!cancelled) {
            stageRef.current = 'done';
            setStage('done');
            onActionRef.current('breath:success');
          }
        }, SUCCESS_PAUSE_MS);
      } else {
        stageRef.current = 'inhale-wait';
        setStage('inhale-wait');
        setHeartLoopKey((value) => value + 1);
      }
    };
    raf = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(raf);
      window.clearTimeout(finishTimer);
    };
  }, [stage, assetBase]);

  const press = () => {
    if (stage !== 'inhale-wait' && stage !== 'exhale-wait') return;
    if (penaltyNotice) setPenaltyNotice(false);
    if (highlightRef.current === 'green') {
      if (stage === 'inhale-wait') {
        stageRef.current = 'inhale-anim';
        setStage('inhale-anim');
      } else {
        exhaleOutcomeRef.current = 'success';
        stageRef.current = 'exhale-anim';
        setStage('exhale-anim');
      }
      return;
    }
    // Нажатие в красную фазу — сбитая попытка.
    applyPenalty();
    if (stage === 'inhale-wait') {
      setHeartLoopKey((value) => value + 1);
    } else {
      exhaleOutcomeRef.current = 'failure';
      stageRef.current = 'exhale-anim';
      setStage('exhale-anim');
    }
  };

  const phaseLabel = stage === 'done'
    ? 'УСПЕХ'
    : stage === 'inhale-anim'
      ? 'ВДОХ'
      : stage === 'exhale-wait'
        ? 'ВЫДОХ'
        : stage === 'exhale-anim'
          ? 'ВЫДОХ'
          : 'ВДОХ';
  const actionLabel = stage === 'done'
    ? 'УСПЕХ'
    : stage === 'exhale-wait' || stage === 'exhale-anim'
      ? 'ВЫДОХ'
      : 'ВДОХ';
  const currentHint = stage === 'done'
    ? undefined
    : penaltyNotice && (stage === 'inhale-wait' || stage === 'exhale-wait')
      ? (tutorial ? 'Ничего страшного. Попробуйте ещё раз.' : 'Дыхание сбилось. Попробуйте ещё раз.')
      : stage === 'inhale-anim'
        ? 'Вдох. Сердце замерло.'
        : stage === 'exhale-wait'
          ? (tutorial ? 'Теперь выдох: дождитесь зелёной точки и нажмите «Выдох».' : 'Зелёная точка — нажмите «Выдох».')
          : stage === 'exhale-anim'
            ? 'Выдох...'
            : highlight === 'green'
              ? (tutorial ? 'Зелёная точка! Нажмите «Вдох» — у вас 1 секунда.' : 'Зелёная точка! Нажмите сейчас.')
              : (tutorial ? 'Ждите: три красных удара сердца, затем зелёная точка.' : (hint ?? 'Слушайте сердце: три красных удара, затем зелёная точка.'));
  const tutorialStep = stage === 'exhale-wait' || stage === 'exhale-anim'
    ? 'ШАГ 2 ИЗ 2 · ВЫДОХ'
    : 'ШАГ 1 ИЗ 2 · ВДОХ';

  return (
    <div
      className={`combat-panel combat-with-visual generic-activity-panel is-breath breath-game-panel${penaltyNotice ? ' is-penalty' : ''}${tutorial ? ' is-tutorial' : ''}`}
      role="region"
      aria-label={title}
    >
      <div className="combat-layout combat-layout-with-visual">
        <div className="combat-main breath-game-main">
          <div className="combat-status-line">
            {status.map((item) => (
              <span key={item.label} className={item.tone === 'danger' ? 'low' : undefined}>
                {item.label}: {item.value}{item.max !== undefined ? ` / ${item.max}` : ''}
              </span>
            ))}
          </div>
          <div className="combat-log" aria-live="polite">
            {log.slice(-12).map((line, index, lines) => (
              <div key={`${line}-${index}`} className={index === lines.length - 1 ? 'combat-log-last' : ''}>
                &gt; {line}
              </div>
            ))}
          </div>
          <div className="breath-control-panel">
            {tutorial && <span className="breath-ring-step">{tutorialStep}</span>}
            {currentHint && <div className="breath-ring-hint">{currentHint}</div>}
            {tutorial && (
              <div className="breath-tutorial-legend" aria-hidden="true">
                <span><i className="is-red" />красная — ждите</span>
                <span><i className="is-green" />зелёная — нажмите</span>
              </div>
            )}
            <div className="breath-ring-progress" aria-hidden="true">
              <span className={stage !== 'inhale-wait' ? 'is-done' : ''}>ВДОХ</span>
              <span className={stage === 'exhale-anim' || stage === 'done' ? 'is-done' : ''}>ВЫДОХ</span>
            </div>
            <button
              type="button"
              className="choice breath-action-button"
              onClick={press}
              disabled={stage === 'inhale-anim' || stage === 'exhale-anim' || stage === 'done'}
            >
              {actionLabel}
            </button>
          </div>
        </div>
        <aside className="fishing-visual generic-activity-stage stage-breath breath-visual-panel">
          <div className="breath-ring-stage">
            {BREATH_FRAMES.map((frame, index) => (
              <img
                key={frame}
                className={`breath-ring-frame${index === frameIndex ? ' is-active' : ''}`}
                src={`${assetBase ?? ''}${frame}${assetVersion ? `?v=${encodeURIComponent(assetVersion)}` : ''}`}
                alt=""
                aria-hidden="true"
                draggable={false}
              />
            ))}
            <span
              key={heartbeatPulse}
              className={`breath-heart-dot is-${highlight}`}
              style={{ animationDuration: `${BEAT_MS}ms` }}
              data-stage={stage}
              aria-hidden="true"
            />
            <span className="breath-ring-caption">{phaseLabel}</span>
          </div>
          <div className="breath-ring-title">{title}</div>
          <div className="breath-ring-detail">{detail}</div>
        </aside>
      </div>
    </div>
  );
}
