'use client';

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { audio } from '@/lib/audio';

type NailItem = {
  asset: string;
  state: number;
  selected: boolean;
  greenDegrees: number;
  greenCenter: number;
  speed: number;
};

type NailsLayout = {
  items: readonly NailItem[];
  selected: number | null;
};

function assetSrc(base: string, asset: string, version?: string): string {
  const url = /^(https?:|data:|\/)/.test(asset) ? asset : `${base}${asset.replace(/^\//, '')}`;
  return version ? `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(version)}` : url;
}

export function TaphophobiaNails({
  nails,
  assetBase,
  assetVersion,
  status = [],
  log = [],
  onAction,
}: {
  nails: NailsLayout;
  assetBase: string;
  assetVersion?: string;
  status?: readonly { label: string; value: number; max?: number; tone?: string }[];
  log?: readonly string[];
  onAction: (action: string) => void;
}) {
  const selectedIndex = nails.selected;
  const selected = selectedIndex !== null ? nails.items[selectedIndex] : undefined;
  const selectedState = selected?.state ?? 0;
  const [angle, setAngle] = useState(180);
  const angleRef = useRef(180);

  useEffect(() => {
    angleRef.current = 180;
    setAngle(180);
  }, [selectedIndex, selectedState]);

  const dragRef = useRef<number | null>(null);
  const updateAngleFromPointer = (
    clientX: number,
    clientY: number,
    element: SVGSVGElement,
  ) => {
    const rect = element.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const dx = clientX - centerX;
    const dy = clientY - centerY;
    if (Math.hypot(dx, dy) < Math.max(8, rect.width * 0.08)) return;
    const next = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
    angleRef.current = next;
    setAngle(next);
  };

  const onTargetPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const index = selectedRef.current;
    if (index === null || (nailsRef.current.items[index]?.state ?? 2) >= 2) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // pointer capture может быть недоступен
    }
    updateAngleFromPointer(event.clientX, event.clientY, event.currentTarget);
  };

  const onTargetPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragRef.current !== event.pointerId) return;
    event.preventDefault();
    updateAngleFromPointer(event.clientX, event.clientY, event.currentTarget);
  };

  const onTargetPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (dragRef.current !== event.pointerId) return;
    dragRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // ignore
    }
  };

  const previousNailStates = useRef(nails.items.map((nail) => nail.state));
  useEffect(() => {
    const previous = previousNailStates.current;
    nails.items.forEach((nail, index) => {
      if (nail.state > (previous[index] ?? 0)) {
        audio.sfx(assetSrc(assetBase, 'assets/sounds/effects/nail-pulled.mp3', assetVersion), 0.75);
      }
    });
    previousNailStates.current = nails.items.map((nail) => nail.state);
  }, [nails.items, assetBase, assetVersion]);

  const nailsRef = useRef(nails);
  nailsRef.current = nails;
  const selectedRef = useRef(selectedIndex);
  selectedRef.current = selectedIndex;
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable="true"]')) return;
      const items = nailsRef.current.items;
      const key = event.key;
      if (/^[1-4]$/.test(key)) {
        if (event.repeat) return;
        const index = Number(key) - 1;
        if (items[index] && items[index].state < 2) {
          event.preventDefault();
          event.stopImmediatePropagation();
          onActionRef.current(`nail:select:${index}`);
        }
        return;
      }
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const index = selectedRef.current;
        if (index === null || (items[index]?.state ?? 2) >= 2) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const delta = key === 'ArrowRight' ? 5 : -5;
        const next = ((angleRef.current + delta) % 360 + 360) % 360;
        angleRef.current = next;
        setAngle(next);
        return;
      }
      if (key === ' ' || key === 'Enter') {
        if (event.repeat || selectedRef.current === null) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        onActionRef.current(`nail:press:${selectedRef.current}:${Math.round(angleRef.current)}`);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const angleInGreen = selected
    ? Math.min(
        (((angle - selected.greenCenter) % 360) + 360) % 360,
        (((selected.greenCenter - angle) % 360) + 360) % 360,
      ) <= selected.greenDegrees / 2
    : false;
  const removed = nails.items.filter((nail) => nail.state >= 2);
  const actionLabel = selected
    ? selected.state === 0
      ? 'A. ПОДДЕТЬ'
      : 'A. ВЫТАЩИТЬ'
    : 'ВЫБЕРИТЕ ГВОЗДЬ';
  const coffinBackdrop = assetSrc(assetBase, 'assets/dialogue/backgrounds/coffin.webp', assetVersion);

  return (
    <div className="combat-panel combat-with-visual generic-activity-panel is-nails" role="region" aria-label="Гвозди в крышке гроба">
      <div className="combat-layout combat-layout-with-visual nails-layout">
        <div className="combat-main nails-main">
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
          <div className="nails-control-panel">
            <div className="nails-hint">
              {selected
                ? selected.state === 0
                  ? 'Потяните пряжку по кругу или используйте ← →. Нажмите «Поддеть», когда пряжка станет зелёной.'
                  : 'Гвоздь наполовину вытянут. Вторая зелёная зона шире — нажмите «Вытащить».'
                : 'Выберите один из четырёх гвоздей. Сложность вам неизвестна.'}
              <div className="nails-keyboard-hint">
                Клавиши 1–4 — выбрать гвоздь. ← → — вращать пряжку. Пробел или Enter — нажать.
              </div>
            </div>
            <button
              type="button"
              className="choice nails-pull-button"
              disabled={!selected}
              onClick={() => {
                if (selectedIndex !== null) onAction(`nail:press:${selectedIndex}:${Math.round(angleRef.current)}`);
              }}
            >
              {actionLabel}
            </button>
          </div>
        </div>

        <aside
          className="fishing-visual generic-activity-stage nails-stage"
          style={{ backgroundImage: `linear-gradient(180deg, rgba(3, 3, 3, 0), rgba(3, 3, 3, .18)), url("${coffinBackdrop}")` }}
        >
          <div className="nails-board" role="list" aria-label="Гвозди в крышке гроба">
            {nails.items.map((nail, index) => {
              const isSelected = nails.selected === index;
              const removedNail = nail.state >= 2;
              const style = {
                '--nail-visible': nail.state === 0 ? 0.105 : nail.state === 1 ? 0.56 : 0,
              } as CSSProperties;
              return (
                <button
                  key={`${nail.asset}-${index}`}
                  type="button"
                  className={`nails-nail${isSelected ? ' is-selected' : ''}${removedNail ? ' is-removed' : ''}`}
                  style={style}
                  role="listitem"
                  aria-label={`Гвоздь ${index + 1}${removedNail ? ', вытащен' : ''}`}
                  aria-pressed={isSelected}
                  disabled={removedNail}
                  onClick={() => onAction(`nail:select:${index}`)}
                >
                  {!removedNail && (
                    <span className="nails-nail-clip">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        className="nails-nail-img"
                        src={assetSrc(assetBase, nail.asset, assetVersion)}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                      />
                    </span>
                  )}

                  {isSelected && !removedNail && (
                    <svg
                      className="nails-target"
                      viewBox="0 0 100 100"
                      aria-hidden="true"
                      onPointerDown={onTargetPointerDown}
                      onPointerMove={onTargetPointerMove}
                      onPointerUp={onTargetPointerEnd}
                      onPointerCancel={onTargetPointerEnd}
                      onLostPointerCapture={onTargetPointerEnd}
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                      }}
                    >
                      <circle className="nails-drag-area" cx="50" cy="50" r="49" />
                      <g transform={`rotate(${angle} 50 50)`}>
                        <image
                          className={`nails-target-image ${angleInGreen ? 'is-green' : 'is-red'}`}
                          href={assetSrc(assetBase, 'assets/coffin/buckle.webp', assetVersion)}
                          x="33.5"
                          y="-8.5"
                          width="33"
                          height="33"
                          preserveAspectRatio="xMidYMid meet"
                        />
                      </g>
                    </svg>
                  )}
                </button>
              );
            })}
          </div>

          <div className="nails-removed" aria-label="Вытащенные гвозди">
            {removed.length === 0 ? (
              <span className="nails-removed-empty">вытащенные гвозди</span>
            ) : (
              removed.map((nail, index) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={`${nail.asset}-${index}`}
                  className="nails-removed-img"
                  src={assetSrc(assetBase, nail.asset, assetVersion)}
                  alt={`Вытащенный гвоздь ${index + 1}`}
                  draggable={false}
                />
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
