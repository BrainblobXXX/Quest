/**
 * Прямоугольная карта на odd-q offset-координатах.
 * q — колонка, r — строка. Нечётные колонки сдвинуты вниз на полгекса.
 * Для расстояний и поиска пути координаты временно переводятся в axial.
 */
export type Hex = { q: number; r: number };

export function hexKey(hex: Hex): string {
  return `${hex.q},${hex.r}`;
}

function toAxial(hex: Hex): { q: number; r: number } {
  return { q: hex.q, r: hex.r - (hex.q - (hex.q & 1)) / 2 };
}

function fromAxial(hex: { q: number; r: number }): Hex {
  return { q: hex.q, r: hex.r + (hex.q - (hex.q & 1)) / 2 };
}

export function hexDistance(a: Hex, b: Hex): number {
  const aa = toAxial(a);
  const bb = toAxial(b);
  const dq = aa.q - bb.q;
  const dr = aa.r - bb.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function hexNeighbors(hex: Hex): Hex[] {
  const axial = toAxial(hex);
  const deltas = [
    { q: 1, r: 0 },
    { q: 1, r: -1 },
    { q: 0, r: -1 },
    { q: -1, r: 0 },
    { q: -1, r: 1 },
    { q: 0, r: 1 },
  ];
  return deltas.map((delta) => fromAxial({ q: axial.q + delta.q, r: axial.r + delta.r }));
}

export function insideBoard(hex: Hex, width: number, height: number): boolean {
  return hex.q >= 0 && hex.r >= 0 && hex.q < width && hex.r < height;
}

/** Кратчайший путь по гексам; карта прототипа полностью проходима. */
export function hexPath(from: Hex, to: Hex): Hex[] {
  let current = { ...from };
  const path: Hex[] = [current];
  let guard = 0;
  while ((current.q !== to.q || current.r !== to.r) && guard < 1000) {
    guard += 1;
    const neighbors = hexNeighbors(current).sort((a, b) => {
      const da = hexDistance(a, to);
      const db = hexDistance(b, to);
      return da - db || a.q - b.q || a.r - b.r;
    });
    const next = neighbors[0];
    if (!next) break;
    current = next;
    path.push(current);
  }
  return path;
}

export function reachableHexes(start: Hex, width: number, height: number, range: number): Hex[] {
  const result: Hex[] = [];
  for (let q = 0; q < width; q += 1) {
    for (let r = 0; r < height; r += 1) {
      if (q === start.q && r === start.r) continue;
      if (hexDistance(start, { q, r }) <= range) result.push({ q, r });
    }
  }
  return result;
}
