'use client';

import { useId } from 'react';
import { GAME_ZONE_LABELS, FIGHTER_GENDER, fighterSilhouette, type FighterAction } from '@/lib/duel/config';
import type { DuelZone, FighterCharacter } from '@/lib/duel/types';

const SILHOUETTES = {
  М: { width: 285, height: 690 },
  Ж: { width: 267, height: 703 },
} as const;

const ZONE_SHAPES: Record<DuelZone, string[]> = {
  head: ['M50 1 C68 1 79 14 79 30 C79 48 67 58 50 58 C33 58 21 48 21 30 C21 14 32 1 50 1 Z'],
  arms: [
    'M8 58 Q18 52 27 58 L27 116 Q26 143 18 158 Q7 156 5 141 Z',
    'M92 58 Q82 52 73 58 L73 116 Q74 143 82 158 Q93 156 95 141 Z',
  ],
  torso: ['M29 55 Q50 49 71 55 L69 111 Q50 128 31 111 Z'],
  groin: ['M32 116 Q50 126 68 116 L65 154 Q50 163 35 154 Z'],
  legs: [
    'M34 151 Q43 147 50 152 L50 238 L25 238 Q26 194 34 151 Z',
    'M50 152 Q57 147 66 151 Q74 194 75 238 L50 238 Z',
  ],
};

const GLOW_POINTS: Record<DuelZone, Array<{ x: number; y: number; rx: number; ry: number }>> = {
  head: [{ x: 50, y: 29, rx: 20, ry: 21 }],
  torso: [{ x: 50, y: 82, rx: 23, ry: 25 }],
  arms: [
    { x: 17, y: 105, rx: 14, ry: 23 },
    { x: 83, y: 105, rx: 14, ry: 23 },
  ],
  groin: [{ x: 50, y: 137, rx: 17, ry: 15 }],
  legs: [
    { x: 38, y: 195, rx: 14, ry: 24 },
    { x: 62, y: 195, rx: 14, ry: 24 },
  ],
};

const GLOW = {
  attack: { id: 'zone-glow-red', color: '#FF3B3B' },
  defense: { id: 'zone-glow-green', color: '#33FF00' },
  highlight: { id: 'zone-glow-amber', color: '#FFB000' },
} as const;

export function DuelBodyTarget({
  attack,
  defenses,
  highlighted = null,
  onSelect,
  disabled = false,
  character,
  assetBase,
}: {
  attack: DuelZone | null;
  defenses: DuelZone[];
  highlighted?: DuelZone | null;
  onSelect: (zone: DuelZone) => void;
  disabled?: boolean;
  character: FighterCharacter;
  assetBase: string;
}) {
  const gender = FIGHTER_GENDER[character];
  const silhouette = SILHOUETTES[gender];
  const src = `${assetBase}${fighterSilhouette(gender)}`;
  const uid = useId().replace(/:/g, '');
  const glowId = (id: string) => `${uid}-${id}`;
  const maskStyle = {
    WebkitMaskImage: `url(${src})`,
    maskImage: `url(${src})`,
    WebkitMaskSize: '100% 100%',
    maskSize: '100% 100%',
    WebkitMaskRepeat: 'no-repeat',
    maskRepeat: 'no-repeat',
    WebkitMaskPosition: 'center',
    maskPosition: 'center',
  } as const;

  const glowFor = (zone: DuelZone) =>
    attack === zone ? GLOW.attack : defenses.includes(zone) ? GLOW.defense : highlighted === zone ? GLOW.highlight : null;

  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[110px] flex-col items-center">
      <div className="flex min-h-0 w-full flex-1 items-center justify-center">
        <div className="relative h-full max-h-full max-w-full" style={{ aspectRatio: `${silhouette.width} / ${silhouette.height}` }}>
          <img src={src} alt="" aria-hidden="true" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full object-contain select-none" />
          <div className="absolute inset-0" style={maskStyle} aria-hidden="true">
            <svg viewBox="0 0 100 240" preserveAspectRatio="none" className="h-full w-full">
              <defs>
                {Object.values(GLOW).map((glow) => (
                  <radialGradient key={glow.id} id={glowId(glow.id)} cx="50%" cy="50%" r="62%">
                    <stop offset="0%" stopColor={glow.color} stopOpacity="0.95" />
                    <stop offset="55%" stopColor={glow.color} stopOpacity="0.62" />
                    <stop offset="100%" stopColor={glow.color} stopOpacity="0" />
                  </radialGradient>
                ))}
              </defs>
              {Object.entries(GLOW_POINTS).map(([zone, points]) => {
                const key = zone as DuelZone;
                const glow = glowFor(key);
                if (!glow) return null;
                return points.map((point, index) => (
                  <ellipse key={`${key}-${index}`} cx={point.x} cy={point.y} rx={point.rx} ry={point.ry} fill={`url(#${glowId(glow.id)})`} />
                ));
              })}
            </svg>
          </div>
          <svg viewBox="0 0 100 240" preserveAspectRatio="none" className="absolute inset-0 h-full w-full select-none" role="group" aria-label="Силуэт человека: выбери зону">
            {Object.entries(ZONE_SHAPES).map(([zone, paths]) => {
              const key = zone as DuelZone;
              return (
                <g
                  key={key}
                  role="button"
                  tabIndex={disabled ? -1 : 0}
                  aria-label={GAME_ZONE_LABELS[key]}
                  aria-pressed={attack === key || defenses.includes(key)}
                  onClick={() => !disabled && onSelect(key)}
                  onKeyDown={(event) => {
                    if (disabled) return;
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect(key);
                    }
                  }}
                  className={disabled ? 'cursor-default' : 'cursor-pointer'}
                >
                  {paths.map((d) => <path key={d} d={d} fill="transparent" pointerEvents={disabled ? 'none' : 'all'} />)}
                </g>
              );
            })}
          </svg>
        </div>
      </div>
      <div className="mt-1 flex shrink-0 flex-wrap justify-center gap-1">
        {attack && <span className="duel-pill is-attack">{GAME_ZONE_LABELS[attack]}</span>}
        {defenses.map((zone) => <span key={zone} className="duel-pill is-defense">{GAME_ZONE_LABELS[zone]}</span>)}
      </div>
    </div>
  );
}
