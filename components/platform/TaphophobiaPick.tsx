'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';

type PickPin = {
  position: number;
  state: 'locked' | 'active' | 'idle';
};

type PickLayout = {
  position: number;
  progress: number;
  total: number;
  target: number;
  tolerance: number;
  pins: readonly PickPin[];
  lockAsset: string;
  pickAsset: string;
};

type PickAction = {
  id: string;
  label: string;
  action?: string;
  shortcut?: string;
  tone?: 'primary' | 'secondary' | 'danger';
  detail?: string;
  disabled?: boolean;
};

function assetSrc(base: string, asset: string, version?: string): string {
  const url = /^(https?:|data:|\/)/.test(asset) ? asset : `${base}${asset.replace(/^\//, '')}`;
  return version ? `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(version)}` : url;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

// Координаты слотов взяты из шаблона замка (1429×1532).
const SLOT_CENTERS = [26.2, 42.5, 62.8, 83.8] as const;
const SLOT_WIDTH = 10.8;
const SLOT_TOP = 17;
const SLOT_TRAVEL = 27;
const PIN_HEIGHT = 23;

function pinTop(position: number): number {
  return SLOT_TOP + (1 - clamp(position, 0, 100) / 100) * SLOT_TRAVEL;
}

export function TaphophobiaPick({
  pick,
  actions,
  assetBase,
  assetVersion,
  status = [],
  log = [],
  onAction,
}: {
  pick: PickLayout;
  actions: readonly PickAction[];
  assetBase: string;
  assetVersion?: string;
  status?: readonly { label: string; value: number; max?: number; tone?: string }[];
  log?: readonly string[];
  onAction: (action: string) => void;
}) {
  const [position, setPosition] = useState(pick.position);
  const positionRef = useRef(pick.position);
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ pointerId: number; startY: number; startPosition: number } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    positionRef.current = pick.position;
    setPosition(pick.position);
  }, [pick.position, pick.progress]);

  const moveTo = (value: number) => {
    const next = clamp(Math.round(value), 0, 100);
    const previous = positionRef.current;
    positionRef.current = next;
    setPosition(next);
    if (next !== previous) onActionRef.current(`pick:move:${next}`);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'ArrowUp' && event.code !== 'ArrowDown' && event.key.toLowerCase() !== 'a' && event.key.toLowerCase() !== 'b') {
        return;
      }
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (event.code === 'ArrowUp' || event.code === 'ArrowDown') {
        event.preventDefault();
        event.stopImmediatePropagation();
        moveTo(positionRef.current + (event.code === 'ArrowUp' ? 5 : -5));
        return;
      }
      if (event.key.toLowerCase() === 'a') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onActionRef.current('pick:fix');
      } else if (event.key.toLowerCase() === 'b') {
        event.preventDefault();
        event.stopImmediatePropagation();
        onActionRef.current('timing:cancel');
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const onPointerDown = (event: ReactPointerEvent<HTMLImageElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // pointer capture может быть недоступен в некоторых webview
    }
    dragRef.current = { pointerId: event.pointerId, startY: event.clientY, startPosition: positionRef.current };
    setDragging(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLImageElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const rect = stageRef.current?.getBoundingClientRect();
    const travel = Math.max(90, (rect?.height ?? 320) * 0.3);
    moveTo(drag.startPosition + ((drag.startY - event.clientY) / travel) * 100);
  };

  const endDrag = (event: ReactPointerEvent<HTMLImageElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // ignore
    }
  };

  const pins = pick.pins.map((pin, index) => (
    pin.state === 'active' ? { ...pin, position } : pin
  ));
  const targetCenter = pinTop(pick.target) + PIN_HEIGHT / 2;
  const targetBandHeight = Math.max(4, (pick.tolerance * 2 * SLOT_TRAVEL) / 100);
  // Отмычка движется вместе со штифтом: её жало находится у нижнего края штифта.
  const pickTop = 32 + (1 - position / 100) * SLOT_TRAVEL;
  const pickStyle = { top: `${pickTop}%` } as CSSProperties;

  return (
    <div className="combat-panel combat-with-visual generic-activity-panel is-lockpick" role="region" aria-label="Взлом замка отмычкой">
      <div className="combat-layout combat-layout-with-visual lockpick-layout">
        <div className="combat-main lockpick-main">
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
          <div className="lockpick-control-panel">
            <div className="lockpick-hint">
              Стрелками ↑ ↓ или потяните отмычку за ручку, чтобы поднять штифт в зелёную зону, затем нажмите «Зафиксировать».
              <div className="lockpick-keyboard-hint">
                Клавиатура: ↑ ↓ — движение, A — зафиксировать, B — отступить.
              </div>
            </div>
            <div className="lockpick-actions">
              {actions.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  className={`choice lockpick-action${action.tone === 'danger' ? ' is-danger' : action.tone === 'primary' ? ' is-primary' : ''}`}
                  disabled={action.disabled}
                  data-shortcut={action.shortcut}
                  onClick={() => onActionRef.current(action.action ?? action.id)}
                >
                  {action.shortcut ? `${action.shortcut}. ` : ''}{action.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <aside className="fishing-visual generic-activity-stage lockpick-stage" aria-label="Замок и отмычка">
          <div className="lockpick-stage-inner" ref={stageRef}>
            <div className="lockpick-lock">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="lockpick-lock-img"
                src={assetSrc(assetBase, pick.lockAsset, assetVersion)}
                alt="Замок"
                draggable={false}
              />
              {pins.map((pin, index) => {
                const center = SLOT_CENTERS[index] ?? 50;
                const slotStyle = {
                  left: `${center - SLOT_WIDTH / 2}%`,
                  width: `${SLOT_WIDTH}%`,
                } as CSSProperties;
                return (
                  <div className="lockpick-slot" style={slotStyle} key={index}>
                    <span className="lockpick-slot-label" aria-hidden="true">{index + 1}</span>
                    {pin.state === 'active' && (
                      <span
                        className="lockpick-target-zone"
                        style={{ top: `${targetCenter - targetBandHeight / 2}%`, height: `${targetBandHeight}%` }}
                        aria-hidden="true"
                      />
                    )}
                    <span
                      className={`lockpick-pin is-${pin.state}`}
                      style={{ top: `${pinTop(pin.position)}%` }}
                      aria-hidden="true"
                    />
                  </div>
                );
              })}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className={`lockpick-pick${dragging ? ' is-dragging' : ''}`}
                src={assetSrc(assetBase, pick.pickAsset, assetVersion)}
                alt="Отмычка — потяните вверх или вниз"
                draggable={false}
                style={pickStyle}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onLostPointerCapture={endDrag}
              />
            </div>
            <div className="lockpick-caption">
              {pick.progress >= pick.total ? 'ЗАМОК ОТКРЫТ' : `ШТИФТ ${Math.min(pick.progress + 1, pick.total)} ИЗ ${pick.total}`}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
