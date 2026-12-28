'use client';

export type BrawlComicKind = 'attack' | 'block' | 'hurt' | 'death';

/** Короткие комиксные звуки, подобранные под действия бойцов. */
export const BRAWL_COMIC_WORDS: Record<BrawlComicKind, readonly string[]> = {
  attack: ['БАМ!', 'БАЦ!', 'ТРАХ!', 'ТЫДЫЩ!'],
  block: ['ТУК!', 'БАХ!', 'БАМ!'],
  hurt: ['БАЦ!', 'УФ!', 'БУМ!'],
  death: ['ЗОНК!', 'БАБАХ!', 'БУМ!'],
};

const FILL: Record<BrawlComicKind, string> = {
  attack: '#ffd23f',
  block: '#57c7ff',
  hurt: '#ff5e55',
  death: '#ff9f2e',
};

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function brawlComicWord(kind: BrawlComicKind, seed: string): string {
  const words = BRAWL_COMIC_WORDS[kind];
  return words[stableHash(seed) % words.length];
}

const STAR_POINTS = (() => {
  const points: string[] = [];
  const spikes = 14;
  for (let index = 0; index < spikes * 2; index += 1) {
    const angle = (Math.PI * index) / spikes - Math.PI / 2;
    const outer = index % 2 === 0;
    const rx = outer ? 112 : 78;
    const ry = outer ? 58 : 38;
    points.push(`${(120 + Math.cos(angle) * rx).toFixed(1)},${(65 + Math.sin(angle) * ry).toFixed(1)}`);
  }
  return points.join(' ');
})();

export function BrawlComicBurst({ text, kind }: { text: string; kind: BrawlComicKind }) {
  const fontSize = text.length > 8 ? 26 : text.length > 6 ? 31 : text.length > 4 ? 37 : 44;
  return (
    <span className={`brawl-comic-burst is-${kind}`} aria-hidden="true">
      <svg viewBox="0 0 240 130" focusable="false">
        <polygon
          points={STAR_POINTS}
          fill={FILL[kind]}
          stroke="#120f0b"
          strokeWidth="7"
          strokeLinejoin="round"
        />
        <polygon
          points={STAR_POINTS}
          fill="none"
          stroke="#fff6d8"
          strokeWidth="2"
          strokeLinejoin="round"
          opacity=".55"
          transform="translate(2 -2)"
        />
        <text
          x="120"
          y="67"
          textAnchor="middle"
          dominantBaseline="middle"
          fill="#fffdf3"
          stroke="#120f0b"
          strokeWidth="7"
          strokeLinejoin="round"
          style={{ paintOrder: 'stroke', fontFamily: "'Arial Black', Impact, sans-serif", fontWeight: 900, letterSpacing: '1px' }}
          fontSize={fontSize}
        >
          {text}
        </text>
        <circle cx="28" cy="24" r="5" fill="#fff6d8" stroke="#120f0b" strokeWidth="2" />
        <circle cx="212" cy="100" r="4" fill="#fff6d8" stroke="#120f0b" strokeWidth="2" />
      </svg>
    </span>
  );
}
