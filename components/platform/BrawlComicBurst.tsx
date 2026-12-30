'use client';

export type BrawlComicKind = 'attack' | 'block' | 'hurt' | 'death' | 'shot' | 'hit' | 'miss';

/** Короткие комиксные звуки, подобранные под действия бойцов. */
export const BRAWL_COMIC_WORDS: Record<BrawlComicKind, readonly string[]> = {
  attack: ['БАМ!', 'БАЦ!', 'ТРАХ!', 'ТЫДЫЩ!'],
  block: ['ТУК!', 'БАХ!', 'БАМ!'],
  hurt: ['БАЦ!', 'УФ!', 'БУМ!'],
  death: ['ЗОНК!', 'БАБАХ!', 'БУМ!'],
  shot: ['ТРЫНЬ!'],
  hit: ['ТУК!', 'БУХ!', 'ХРЯСЬ!'],
  miss: ['МИМО!', 'ШЛЁП!', 'ПШШ!'],
};

/** Свои звуки для анимаций оружия и гранаты. */
export const BRAWL_ACTION_SOUNDS: Record<string, readonly string[]> = {
  sword: ['ХРЯСЬ!', 'ВЖИХ!', 'ХЛЯСЬ!'],
  knife: ['ВЗРЕЗ!', 'ШИНК!', 'ЧИК!'],
  mace: ['БАМ!', 'ТРАХ!', 'ХРЯСЬ!'],
  staff: ['ХЛЯСЬ!', 'ТУК!', 'БАМ!'],
  grenade: ['БАБАХ!', 'БУМ!'],
  bleed: ['КАП-КАП!', 'ХЛЮП!', 'ШЛЁП!'],
};

// Палитра взята из спрайтов и темы «Стальной крысы»: приглушённые
// охристые, стальные и ржавые тона вместо ярких «глянцевых» комикс-цветов.
const PALETTE: Record<BrawlComicKind, { fill: string; shade: string; glint: string }> = {
  attack: { fill: '#c99a42', shade: '#8b672a', glint: '#f0d59a' },
  block: { fill: '#548d99', shade: '#345962', glint: '#a9d7dd' },
  hurt: { fill: '#b35b44', shade: '#793a2b', glint: '#e9b79e' },
  death: { fill: '#9c6336', shade: '#654022', glint: '#dbb585' },
  shot: { fill: '#c99a42', shade: '#8b672a', glint: '#f0d59a' },
  hit: { fill: '#c84f36', shade: '#8d3022', glint: '#ffd0a4' },
  miss: { fill: '#6f7f88', shade: '#46555d', glint: '#c7dce3' },
};

const OUTLINE = '#17130f';
const TEXT = '#f2e4c4';
const CELL = 8;
const GRID_W = 28;
const GRID_H = 14;

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function brawlComicWord(kind: BrawlComicKind, seed: string, sound?: string): string {
  const custom = sound ? BRAWL_ACTION_SOUNDS[sound] : undefined;
  const words = custom && (kind === 'attack' || kind === 'hurt')
    ? custom
    : BRAWL_COMIC_WORDS[kind];
  return words[stableHash(seed) % words.length];
}

export type BrawlComicShape =
  | 'burst'
  | 'blast'
  | 'slash'
  | 'shard'
  | 'slam'
  | 'shield'
  | 'puff'
  | 'splat'
  | 'crack';

/** Форма подложки выбирается по звуку: у взрыва, удара, реза и блока разные контуры. */
export function brawlComicShape(kind: BrawlComicKind, text: string, sound?: string): BrawlComicShape {
  if (sound === 'bleed') return 'splat';
  if (sound === 'sword') return 'slash';
  if (sound === 'knife') return 'shard';
  if (sound === 'staff') return 'slam';
  if (sound === 'mace') return 'burst';
  if (sound === 'grenade') return 'blast';
  if (text.includes('УФ') || text.includes('ПФ')) return 'puff';
  if (text.includes('БАБАХ') || text.includes('БУМ')) return 'blast';
  if (text.includes('ЗОНК')) return 'crack';
  if (kind === 'block') return 'shield';
  if (kind === 'death') return 'crack';
  if (kind === 'hurt') return 'splat';
  if (text.includes('ТРАХ')) return 'blast';
  if (kind === 'shot') return 'blast';
  if (kind === 'hit') return 'burst';
  if (kind === 'miss') return 'puff';
  return 'burst';
}

type ShapeMask = (x: number, y: number, pad: number) => boolean;

const SHAPE_MASKS: Record<BrawlComicShape, ShapeMask> = {
  burst: (x, y, pad) => {
    const distance = Math.hypot(x, y);
    const angle = Math.atan2(y, x);
    const radius = 0.72 + 0.28 * Math.cos(angle * 12 + Math.PI / 2) + pad;
    return distance <= radius;
  },
  blast: (x, y, pad) => {
    const distance = Math.hypot(x, y);
    const angle = Math.atan2(y, x);
    const radius = 0.80
      + 0.16 * Math.cos(angle * 18 + 0.4)
      + 0.08 * Math.cos(angle * 7 - 1.1)
      + 0.05 * Math.sin(angle * 29);
    return distance <= radius + pad;
  },
  slash: (x, y, pad) => {
    const c = Math.cos(-0.5);
    const s = Math.sin(-0.5);
    const along = x * c - y * s;
    const across = x * s + y * c;
    const jag = 0.055 * Math.sin(along * 18 + 1.3);
    return Math.abs(along) <= 0.98 + pad && Math.abs(across) <= 0.58 + jag + pad;
  },
  shard: (x, y, pad) => {
    const yy = Math.abs(y);
    const half = 0.66 * (1 - Math.pow(Math.min(1, yy), 1.35)) + 0.07 * Math.sin(y * 22);
    return Math.abs(x) <= half + pad * 0.8 && yy <= 0.90 + pad * 0.35;
  },
  slam: (x, y, pad) => {
    const tx = Math.abs(x) / 0.94;
    const ty = Math.abs(y) / 0.60;
    const jag = 0.10 * Math.max(0, Math.cos(Math.atan2(y, x) * 10));
    return Math.pow(tx, 4) + Math.pow(ty, 4) <= 1 + pad * 1.8 + jag;
  },
  shield: (x, y, pad) => {
    const ax = Math.abs(x);
    const ay = Math.abs(y);
    const taper = 1 - 0.12 * ay;
    const w = 0.82 + pad;
    const h = 0.68 + pad;
    return Math.pow(ax / (w * taper), 6) + Math.pow(ay / h, 6) <= 1;
  },
  puff: (x, y, pad) => {
    const scaledY = y * 1.25;
    const distance = Math.hypot(x, scaledY);
    const angle = Math.atan2(scaledY, x);
    const radius = 0.68 + 0.14 * Math.cos(angle * 7 + 0.3) + 0.06 * Math.cos(angle * 13);
    return distance <= radius + pad;
  },
  splat: (x, y, pad) => {
    const distance = Math.hypot(x, y);
    const angle = Math.atan2(y, x);
    const radius = 0.68 + 0.20 * Math.sin(angle * 5 + 0.7) + 0.08 * Math.cos(angle * 9 - 0.2);
    if (distance <= radius + pad) return true;
    return [
      [-0.88, -0.45, 0.12],
      [0.86, 0.38, 0.13],
      [-0.76, 0.55, 0.09],
      [0.68, -0.62, 0.10],
    ].some(([cx, cy, radius]) => Math.hypot(x - cx, y - cy) <= radius + pad);
  },
  crack: (x, y, pad) => {
    const distance = Math.hypot(x, y);
    const angle = Math.atan2(y, x);
    if (distance <= 0.58 + 0.12 * Math.cos(angle * 10) + pad) return true;
    const c = Math.cos(0.65);
    const s = Math.sin(0.65);
    const u1 = x * c - y * s;
    const v1 = x * s + y * c;
    const u2 = x * c + y * s;
    const v2 = -x * s + y * c;
    return (Math.abs(v1) < 0.20 + pad * 0.7 && Math.abs(u1) < 1.0 + pad)
      || (Math.abs(v2) < 0.20 + pad * 0.7 && Math.abs(u2) < 1.0 + pad);
  },
};

function shapeMaskCells(shape: BrawlComicShape, pad: number): string {
  const mask = SHAPE_MASKS[shape];
  let path = '';
  for (let y = 0; y < GRID_H; y += 1) {
    for (let x = 0; x < GRID_W; x += 1) {
      const nx = (x + 0.5 - GRID_W / 2) / (GRID_W / 2 - 1);
      const ny = (y + 0.5 - GRID_H / 2) / (GRID_H / 2 - 1);
      if (!mask(nx, ny, pad)) continue;
      path += `M${x * CELL} ${y * CELL}h${CELL}v${CELL}h-${CELL}z`;
    }
  }
  return path;
}

const SHAPE_PATHS: Record<BrawlComicShape, { outline: string; fill: string }> = Object.fromEntries(
  (Object.keys(SHAPE_MASKS) as BrawlComicShape[]).map((shape) => [
    shape,
    { outline: shapeMaskCells(shape, 0.16), fill: shapeMaskCells(shape, 0) },
  ]),
) as Record<BrawlComicShape, { outline: string; fill: string }>;

const GLINT_CANDIDATES: Array<[number, number]> = [
  [20, 12], [204, 16], [196, 92], [16, 88],
  [60, 20], [164, 20], [60, 92], [164, 92],
];

function glintCells(shape: BrawlComicShape): Array<[number, number]> {
  const mask = SHAPE_MASKS[shape];
  return GLINT_CANDIDATES.filter(([px, py]) => {
    const x = (px + 2 - GRID_W * CELL / 2) / (GRID_W * CELL / 2 - 8);
    const y = (py + 2 - GRID_H * CELL / 2) / (GRID_H * CELL / 2 - 8);
    return mask(x, y, 0);
  }).slice(0, 4);
}

export function BrawlComicBurst({ text, kind, sound }: { text: string; kind: BrawlComicKind; sound?: string }) {
  const palette = PALETTE[kind];
  const shape = brawlComicShape(kind, text, sound);
  const paths = SHAPE_PATHS[shape];
  const fontSize = text.length >= 6 ? 28 : text.length >= 5 ? 30 : 34;
  const glints = glintCells(shape);
  return (
    <span className={`brawl-comic-burst is-${kind} shape-${shape}`} aria-hidden="true">
      <svg viewBox={`0 0 ${GRID_W * CELL} ${GRID_H * CELL}`} focusable="false" shapeRendering="crispEdges">
        <path d={paths.outline} fill={OUTLINE} />
        <path d={paths.fill} fill={palette.fill} />
        <path d={paths.fill} fill="none" stroke={palette.shade} strokeWidth="2" opacity=".55" transform="translate(2 2)" />
        {glints.map(([x, y]) => <path key={`${x}-${y}`} d={`M${x} ${y}h4v4h-4z`} fill={palette.glint} />)}
        <text
          x={GRID_W * CELL / 2}
          y={GRID_H * CELL / 2 + 2}
          textAnchor="middle"
          dominantBaseline="middle"
          fill={TEXT}
          stroke={OUTLINE}
          strokeWidth="5"
          strokeLinejoin="round"
          style={{
            paintOrder: 'stroke',
            fontFamily: "'Lucida Console', 'DejaVu Sans Mono', 'Courier New', monospace",
            fontWeight: 700,
            letterSpacing: '1px',
          }}
          fontSize={fontSize}
        >
          {text}
        </text>
      </svg>
    </span>
  );
}
