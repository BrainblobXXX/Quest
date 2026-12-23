'use client';

import { useEffect, useRef, useState } from 'react';

type RouletteLayout = {
  turn: 'player' | 'host';
  chambers: number;
  bullets: number;
  safeDegrees: number;
  guard: boolean;
  double: boolean;
  pistolAsset: string;
};

function assetSrc(base: string, asset: string, version?: string): string {
  const url = /^(https?:|data:|\/)/.test(asset) ? asset : `${base}${asset.replace(/^\//, '')}`;
  return version ? `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(version)}` : url;
}

export function TaphophobiaRoulette({
  roulette,
  assetBase,
  assetVersion,
  status = [],
  log = [],
  onAction,
}: {
  roulette: RouletteLayout;
  assetBase: string;
  assetVersion?: string;
  status?: readonly { label: string; value: number; max?: number; tone?: string }[];
  log?: readonly string[];
  onAction: (action: string) => void;
}) {
  const isPlayer = roulette.turn === 'player';
  const [angle, setAngle] = useState(180);
  const angleRef = useRef(180);

  useEffect(() => {
    if (!isPlayer) return;
    angleRef.current = 180;
    setAngle(180);
    let frame = 0;
    const started = performance.now();
    const speed = 140;
    const tick = (now: number) => {
      const next = (180 + ((now - started) / 1000) * speed) % 360;
      angleRef.current = next;
      setAngle(next);
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [isPlayer, roulette.chambers, roulette.bullets]);

  const angleInGreen = Math.min(angle, 360 - angle) <= roulette.safeDegrees / 2;
  const chamberStep = 360 / roulette.chambers;
  const bulletAngles = Array.from({ length: roulette.bullets }, (_, index) =>
    180 + (index - (roulette.bullets - 1) / 2) * chamberStep,
  );
  const emptyAngles = Array.from({ length: roulette.chambers }, (_, index) => index * chamberStep)
    .filter((candidate) => !bulletAngles.some((loaded) => Math.abs(((candidate - loaded + 540) % 360) - 180) < 0.01));
  const chambers = [
    ...bulletAngles.map((position, index) => ({ angle: position, loaded: true, key: `loaded-${index}` })),
    ...emptyAngles.map((position, index) => ({ angle: position, loaded: false, key: `empty-${index}` })),
  ].map((chamber) => {
    const radians = chamber.angle * (Math.PI / 180);
    return {
      ...chamber,
      x: 100 + 58 * Math.sin(radians),
      y: 100 - 58 * Math.cos(radians),
    };
  });

  return (
    <div className="combat-panel combat-with-visual generic-activity-panel is-roulette" role="region" aria-label="Русская рулетка">
      <div className="combat-layout combat-layout-with-visual roulette-layout">
        <div className="combat-main roulette-main">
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
          <div className="roulette-control-panel">
            <div className="roulette-hint">
              {isPlayer
                ? `В барабане ${roulette.bullets} из ${roulette.chambers} патронов. Остановите метку в зелёной зоне — это пустая камора. Красная — патрон.`
                : 'Распорядитель приставляет револьвер к виску. Нажмите, чтобы узнать исход его хода.'}
            </div>
            <div className="roulette-actions">
              {isPlayer ? (
                <button
                  type="button"
                  className="choice roulette-fire-button"
                  onClick={() => onAction(`roulette:fire:${Math.round(angleRef.current)}`)}
                >
                  A. СПУСТИТЬ КУРОК
                </button>
              ) : (
                <button
                  type="button"
                  className="choice roulette-fire-button"
                  onClick={() => onAction('roulette:host')}
                >
                  A. ВЫСТРЕЛ РАСПОРЯДИТЕЛЯ
                </button>
              )}
              {isPlayer && roulette.guard && (
                <button type="button" className="choice roulette-guard-button" onClick={() => onAction('roulette:guard')}>
                  B. ВЫСТРЕЛИТЬ В ОХРАННИКА
                </button>
              )}
              {isPlayer && roulette.double && (
                <button type="button" className="choice roulette-double-button" onClick={() => onAction('roulette:double')}>
                  C. ВЫСТРЕЛИТЬ В СЕБЯ ДВА РАЗА
                </button>
              )}
            </div>
          </div>
        </div>

        <aside className="fishing-visual generic-activity-stage roulette-stage" aria-label="Барабан револьвера">
          <div className="roulette-stage-inner">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="roulette-pistol"
              src={assetSrc(assetBase, roulette.pistolAsset, assetVersion)}
              alt="Револьвер"
              draggable={false}
            />
            <svg className="roulette-drum" viewBox="0 0 200 200" role="img" aria-label={`В барабане ${roulette.bullets} патронов из ${roulette.chambers}`}>
              <circle className="roulette-body" cx="100" cy="100" r="82" />
              {chambers.map((chamber) => (
                <circle
                  key={chamber.key}
                  className={`roulette-chamber${chamber.loaded ? ' is-loaded' : ''}`}
                  cx={chamber.x}
                  cy={chamber.y}
                  r="13"
                />
              ))}
              <circle className="roulette-hub" cx="100" cy="100" r="18" />
              <circle className="roulette-hub-ring" cx="100" cy="100" r="11" />
              {isPlayer && (
                <>
                  <circle className="roulette-target-rest" cx="100" cy="100" r="88" />
                  <circle
                    className="roulette-target-zone"
                    cx="100"
                    cy="100"
                    r="88"
                    pathLength="100"
                    strokeDasharray={`${roulette.safeDegrees / 3.6} 100`}
                    transform={`rotate(${-90 - roulette.safeDegrees / 2} 100 100)`}
                  />
                  <g transform={`rotate(${angle} 100 100)`}>
                    <circle cx="100" cy="12" r="6" className={angleInGreen ? 'roulette-marker is-green' : 'roulette-marker is-red'} />
                  </g>
                </>
              )}
            </svg>
            <div className="roulette-stage-caption">
              {isPlayer ? 'ВАШ ХОД' : 'ХОД РАСПОРЯДИТЕЛЯ'}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
