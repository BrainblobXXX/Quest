'use client';

import { useEffect, useRef, useState } from 'react';
import { audio } from '@/lib/audio';

const BANDAGE_FRAME_MS = 320;
const BANDAGE_PAUSE_MS = 500;

type WoundLayout = {
  safeMin: number;
  safeMax: number;
  speed: number;
  misses: number;
  maxMisses: number;
  bandageAssets: readonly string[];
};

function assetSrc(base: string, asset: string, version?: string): string {
  const url = /^(https?:|data:|\/)/.test(asset) ? asset : `${base}${asset.replace(/^\//, '')}`;
  return version ? `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(version)}` : url;
}

export function TaphophobiaWound({
  wound,
  assetBase,
  assetVersion,
  status = [],
  log = [],
  onAction,
}: {
  wound: WoundLayout;
  assetBase: string;
  assetVersion?: string;
  status?: readonly { label: string; value: number; max?: number; tone?: string }[];
  log?: readonly string[];
  onAction: (action: string) => void;
}) {
  const [tension, setTension] = useState(0);
  const [completing, setCompleting] = useState(false);
  const [animationFrame, setAnimationFrame] = useState(0);
  const completingRef = useRef(false);
  const completionValueRef = useRef(0);
  const tensionRef = useRef(0);
  const holdingRef = useRef(false);
  const frameRef = useRef(0);
  const startedAtRef = useRef(0);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
  const speedRef = useRef(wound.speed);
  speedRef.current = wound.speed;

  const startHold = () => {
    if (holdingRef.current || completingRef.current) return;
    holdingRef.current = true;
    audio.sfx(assetSrc(assetBase, 'assets/sounds/effects/bandage-pulling.mp3', assetVersion), 0.7);
    startedAtRef.current = performance.now();
    const tick = (now: number) => {
      if (!holdingRef.current) return;
      const next = Math.min(100, ((now - startedAtRef.current) / 1000) * speedRef.current);
      tensionRef.current = next;
      setTension(next);
      if (next < 100) frameRef.current = window.requestAnimationFrame(tick);
    };
    frameRef.current = window.requestAnimationFrame(tick);
  };

  const releaseHold = () => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    window.cancelAnimationFrame(frameRef.current);
    const value = Math.round(tensionRef.current);
    tensionRef.current = 0;
    setTension(0);
    if (value >= wound.safeMin && value <= wound.safeMax) {
      completionValueRef.current = value;
      completingRef.current = true;
      setCompleting(true);
      setAnimationFrame(0);
      return;
    }
    audio.sfx(assetSrc(assetBase, 'assets/sounds/effects/bandage-ripped.mp3', assetVersion), 0.75);
    onActionRef.current(`wound:release:${value}`);
  };

  const startRef = useRef(startHold);
  const releaseRef = useRef(releaseHold);
  startRef.current = startHold;
  releaseRef.current = releaseHold;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.code !== 'Space' && event.key !== 'Enter') return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      startRef.current();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space' && event.key !== 'Enter') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      releaseRef.current();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
      holdingRef.current = false;
      window.cancelAnimationFrame(frameRef.current);
    };
  }, []);

  useEffect(() => {
    if (!completing) return;
    let cancelled = false;
    const timers: number[] = [];
    const frames = wound.bandageAssets.length;
    for (let index = 0; index < frames; index += 1) {
      timers.push(window.setTimeout(() => {
        if (!cancelled) setAnimationFrame(index);
      }, index * BANDAGE_FRAME_MS));
    }
    timers.push(window.setTimeout(() => {
      if (!cancelled) {
        onActionRef.current(`wound:release:${completionValueRef.current}`);
      }
    }, frames * BANDAGE_FRAME_MS + BANDAGE_PAUSE_MS));
    return () => {
      cancelled = true;
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [completing, wound.bandageAssets.length]);

  const inSafeZone = tension >= wound.safeMin && tension <= wound.safeMax;
  const highlightColor = !holdingRef.current || tension <= 0
    ? '#f4f1e8'
    : inSafeZone
      ? '#a7e58e'
      : '#e24a58';
  const hint = holdingRef.current
    ? 'Держите жгут и отпустите кнопку, когда натяжение окажется в зелёной зоне.'
    : 'Зажмите и удерживайте кнопку «Затянуть», затем отпустите в зелёной зоне.';
  const bandageIndex = !holdingRef.current || tension <= 0 ? 0 : inSafeZone ? 2 : 1;
  const bandageAsset = wound.bandageAssets[bandageIndex] ?? wound.bandageAssets[0];

  return (
    <div className="combat-panel combat-with-visual generic-activity-panel is-wound" role="region" aria-label="Перетягивание раны">
      <div className="combat-layout combat-layout-with-visual wound-layout">
        <div className="combat-main wound-main">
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
          <div className="wound-control-panel">
            <div className="wound-hint">
              {hint}
              <div className="wound-keyboard-hint">
                Клавиатура: удерживайте Пробел или Enter, отпустите в зелёной зоне.
              </div>
            </div>
            <button
              type="button"
              className="choice wound-tighten-button"
              disabled={completing}
              onPointerDown={(event) => {
                event.preventDefault();
                try {
                  event.currentTarget.setPointerCapture(event.pointerId);
                } catch {
                  // pointer capture недоступен — удерживаем кнопку и без него
                }
                startHold();
              }}
              onPointerUp={(event) => {
                event.preventDefault();
                releaseHold();
              }}
              onPointerCancel={releaseHold}
              onLostPointerCapture={releaseHold}
            >
              {completing ? 'ПЕРЕВЯЗЫВАЕМ…' : holdingRef.current ? 'ОТПУСТИТЕ В ЗЕЛЁНОЙ ЗОНЕ' : 'ЗАЖМИТЕ И УДЕРЖИВАЙТЕ'}
            </button>
          </div>
        </div>

        <aside className="fishing-visual generic-activity-stage wound-stage" aria-label="Перевязка ноги">
          {bandageAsset && (
            <div className="wound-bandage-frame">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="wound-bandage-img"
                src={assetSrc(assetBase, bandageAsset, assetVersion)}
                alt="Перевязка ноги"
                draggable={false}
              />
              <span
                className="wound-bandage-tint"
                style={{ backgroundColor: highlightColor }}
                aria-hidden="true"
              />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
