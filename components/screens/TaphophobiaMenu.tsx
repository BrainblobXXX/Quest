'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { MusicEffect } from '@/components/platform/MusicEffect';

const CROW_FRAMES = Array.from({ length: 10 }, (_, index) => index + 1);
const APPROACH_MS = 3000;
const SETTLE_MS = 1200;
const PREEN_MS = 7000;
const TAKEOFF_MS = 700;
const DEPART_MS = 3200;
const PAUSE_MS = 15000;
const CYCLE_MS = APPROACH_MS + SETTLE_MS + PREEN_MS + TAKEOFF_MS + DEPART_MS + PAUSE_MS;

const LANDING_X = 58;
const LANDING_Y = 29.5;
const APPROACH_FRAMES = [8, 6, 7, 10, 9, 2];
const PREEN_FRAMES = [2, 3, 4, 3, 4, 3, 4, 3, 5, 1, 5, 4, 3, 2];
const TAKEOFF_FRAMES = [9, 7, 6, 10];
const DEPART_FRAMES = [7, 6, 8, 10, 6];

function easeInOut(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
}

function easeOut(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return 1 - (1 - t) ** 3;
}

function easeIn(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t ** 2.2;
}

type CrowPose = {
  frame: number;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  flip: 1 | -1;
};

function crowPose(elapsed: number, wideDesktop: boolean): CrowPose {
  const approachEnd = APPROACH_MS;
  const settleEnd = approachEnd + SETTLE_MS;
  const preenEnd = settleEnd + PREEN_MS;
  const takeoffEnd = preenEnd + TAKEOFF_MS;
  const departEnd = takeoffEnd + DEPART_MS;

  if (elapsed < approachEnd) {
    const progress = elapsed / approachEnd;
    const eased = easeOut(progress);
    const index = Math.min(APPROACH_FRAMES.length - 1, Math.floor(progress * APPROACH_FRAMES.length));
    const startX = wideDesktop ? 24 : -12;
    const startY = wideDesktop ? -14 : 4;
    return {
      frame: APPROACH_FRAMES[index],
      x: startX + (LANDING_X - startX) * eased,
      y: startY + (LANDING_Y - startY) * eased,
      scale: 1,
      opacity: 1,
      flip: 1,
    };
  }
  if (elapsed < settleEnd) {
    return { frame: 2, x: LANDING_X, y: LANDING_Y, scale: 1, opacity: 1, flip: 1 };
  }
  if (elapsed < preenEnd) {
    const progress = (elapsed - settleEnd) / PREEN_MS;
    const index = Math.min(PREEN_FRAMES.length - 1, Math.floor(progress * PREEN_FRAMES.length));
    return { frame: PREEN_FRAMES[index], x: LANDING_X, y: LANDING_Y, scale: 1, opacity: 1, flip: 1 };
  }
  if (elapsed < takeoffEnd) {
    const progress = (elapsed - preenEnd) / TAKEOFF_MS;
    const index = Math.min(TAKEOFF_FRAMES.length - 1, Math.floor(progress * TAKEOFF_FRAMES.length));
    return {
      frame: TAKEOFF_FRAMES[index],
      x: LANDING_X + 2 * progress,
      y: LANDING_Y - 3 * easeInOut(progress),
      scale: 1,
      opacity: 1,
      flip: 1,
    };
  }
  if (elapsed < departEnd) {
    const progress = (elapsed - takeoffEnd) / DEPART_MS;
    const eased = easeIn(progress);
    const index = Math.min(DEPART_FRAMES.length - 1, Math.floor(progress * DEPART_FRAMES.length));
    const targetX = wideDesktop ? 24 : 122;
    const targetY = wideDesktop ? -14 : LANDING_Y - 28;
    return {
      frame: DEPART_FRAMES[index],
      x: LANDING_X + (targetX - LANDING_X) * eased,
      y: LANDING_Y + (targetY - LANDING_Y) * eased,
      scale: 1,
      opacity: 1 - Math.max(0, (progress - 0.78) / 0.22),
      flip: wideDesktop ? -1 : 1,
    };
  }
  return { frame: 8, x: -20, y: 0, scale: 1, opacity: 0, flip: 1 };
}

function CrowActor({
  assetBase,
  assetVersion,
}: {
  assetBase: string;
  assetVersion: string;
}) {
  const [pose, setPose] = useState<CrowPose>(() => crowPose(0, typeof window !== 'undefined' && window.innerWidth >= 1000));

  useEffect(() => {
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = (now - started) % CYCLE_MS;
      setPose(crowPose(elapsed, typeof window !== 'undefined' && window.innerWidth >= 1000));
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      className="tapho-menu-crow"
      aria-hidden="true"
      style={{
        left: `${pose.x}%`,
        top: `${pose.y}%`,
        opacity: pose.opacity,
        transform: `translate(-50%, -100%) scale(${pose.scale}) scaleX(${pose.flip})`,
      }}
    >
      {CROW_FRAMES.map((frame) => (
         
        <img
          key={frame}
          className={`tapho-menu-crow-frame${frame === pose.frame ? ' is-active' : ''}`}
          src={`${assetBase}assets/menu/crow/crow_${frame}.webp?v=${encodeURIComponent(assetVersion)}`}
          alt=""
          draggable={false}
        />
      ))}
    </div>
  );
}

export default function TaphophobiaMenu({
  assetBase,
  assetVersion,
  hasSave,
  onContinue,
  onStartNew,
  onAuthors,
}: {
  assetBase: string;
  assetVersion: string;
  hasSave: boolean;
  onContinue: () => void;
  onStartNew: () => void;
  onAuthors: () => void;
}) {
  const [activeOption, setActiveOption] = useState<'continue' | 'new' | 'authors'>(hasSave ? 'continue' : 'new');
  const [confirmNew, setConfirmNew] = useState(false);
  const continueRef = useRef<HTMLButtonElement>(null);
  const newRef = useRef<HTMLButtonElement>(null);
  const authorsRef = useRef<HTMLButtonElement>(null);
  const menuBase = `${assetBase}assets/menu/`;
  const version = `?v=${encodeURIComponent(assetVersion)}`;
  const frames = useMemo(
    () => CROW_FRAMES.map((frame) => `${menuBase}crow/crow_${frame}.webp${version}`),
    [menuBase, version],
  );

  useEffect(() => {
    for (const src of [
      `${menuBase}background.webp${version}`,
      `${menuBase}title.webp${version}`,
      ...frames,
    ]) {
      const image = new Image();
      image.src = src;
    }
  }, [frames, menuBase, version]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (document.querySelector('.settings-overlay, .confirm-overlay')) return;
      const target = event.target;
      if (target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        const available = (['continue', 'new', 'authors'] as const).filter((option) => option !== 'continue' || hasSave);
        const current = available.indexOf(activeOption);
        const step = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1;
        const next = available[(Math.max(0, current) + step + available.length) % available.length];
        setActiveOption(next);
        const buttons = { continue: continueRef, new: newRef, authors: authorsRef };
        buttons[next].current?.focus({ preventScroll: true });
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        if (activeOption === 'continue' && hasSave) onContinue();
        else if (activeOption === 'new') {
          if (hasSave) setConfirmNew(true);
          else onStartNew();
        }
        else if (activeOption === 'authors') onAuthors();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeOption, hasSave, onContinue, onStartNew, onAuthors]);

  useEffect(() => {
    if (!confirmNew) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setConfirmNew(false);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        setConfirmNew(false);
        onStartNew();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmNew, onStartNew]);

  const style = {
    '--tapho-menu-bg': `url("${menuBase}background.webp${version}")`,
  } as CSSProperties;

  return (
    <div className="tapho-menu" style={style}>
      <MusicEffect src={`${assetBase}assets/sounds/music/taphophobia.mp3${version}`} />
      <div className="tapho-menu-bg" aria-hidden="true">
        <div className="tapho-menu-canvas">
          <div className="tapho-menu-shade" aria-hidden="true" />
          <CrowActor assetBase={assetBase} assetVersion={assetVersion} />
        </div>
      </div>
      { }
      <img
        className="tapho-menu-title"
        src={`${menuBase}title.webp${version}`}
        alt="Тафофобия"
        draggable={false}
      />
      <div className="tapho-menu-options" role="group" aria-label="Главное меню игры">
        <button
          type="button"
          ref={continueRef}
          className={`tapho-menu-option${activeOption === 'continue' ? ' is-active' : ''}`}
          onClick={onContinue}
          onMouseEnter={() => { if (hasSave) setActiveOption('continue'); }}
          onFocus={() => { if (hasSave) setActiveOption('continue'); }}
          disabled={!hasSave}
        >
          ПРОДОЛЖИТЬ
        </button>
        <button
          type="button"
          ref={newRef}
          className={`tapho-menu-option${activeOption === 'new' ? ' is-active' : ''}`}
          onClick={() => { if (hasSave) setConfirmNew(true); else onStartNew(); }}
          onMouseEnter={() => setActiveOption('new')}
          onFocus={() => setActiveOption('new')}
        >
          НАЧАТЬ ЗАНОВО
        </button>
        <button
          type="button"
          ref={authorsRef}
          className={`tapho-menu-option${activeOption === 'authors' ? ' is-active' : ''}`}
          onClick={onAuthors}
          onMouseEnter={() => setActiveOption('authors')}
          onFocus={() => setActiveOption('authors')}
        >
          ОБ АВТОРАХ
        </button>
      </div>
      {confirmNew && (
        <div
          className="confirm-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Подтверждение нового старта"
          onClick={() => setConfirmNew(false)}
        >
          <div className="confirm-box" onClick={(event) => event.stopPropagation()}>
            <div className="duel-kicker">НОВАЯ ИГРА</div>
            <p>Начать заново? Текущее сохранение будет удалено.</p>
            <div className="choices">
              <button
                type="button"
                className="choice"
                onClick={() => { setConfirmNew(false); onStartNew(); }}
              >
                НАЧАТЬ ЗАНОВО
              </button>
              <button type="button" className="choice" onClick={() => setConfirmNew(false)}>
                ОТМЕНА
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
