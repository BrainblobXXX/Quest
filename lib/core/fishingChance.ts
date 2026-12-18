export const FISHING_CHANCE_CELLS = 100;

/**
 * Шкала из 100 секторов. Количество успешных секторов определяется шансом;
 * они образуют три равные зелёные зоны в паттерне
 * красный—зелёный—красный—зелёный—красный—зелёный—красный.
 */
export function fishingChanceCells(chance: number): boolean[] {
  const safe = Math.max(0, Math.min(1, chance));
  const successCount = Math.round(safe * FISHING_CHANCE_CELLS);
  if (successCount <= 0) return Array.from({ length: FISHING_CHANCE_CELLS }, () => false);
  if (successCount >= FISHING_CHANCE_CELLS) return Array.from({ length: FISHING_CHANCE_CELLS }, () => true);

  // Семь зон: красная — зелёная — красная — зелёная — красная — зелёная — красная.
  // Суммарная зелёная площадь соответствует шансу; три зелёные части равны
  // между собой, четыре красные — между собой (с точностью до сектора).
  const greenBase = Math.floor(successCount / 3);
  const greenRemainder = successCount - greenBase * 3;
  const green = [0, 1, 2].map((index) => greenBase + (index < greenRemainder ? 1 : 0));
  const failureCount = FISHING_CHANCE_CELLS - successCount;
  const redBase = Math.floor(failureCount / 4);
  const redRemainder = failureCount - redBase * 4;
  const red = [0, 1, 2, 3].map((index) => redBase + (index < redRemainder ? 1 : 0));
  return [
    ...Array.from({ length: red[0] }, () => false),
    ...Array.from({ length: green[0] }, () => true),
    ...Array.from({ length: red[1] }, () => false),
    ...Array.from({ length: green[1] }, () => true),
    ...Array.from({ length: red[2] }, () => false),
    ...Array.from({ length: green[2] }, () => true),
    ...Array.from({ length: red[3] }, () => false),
  ];
}

export type FishingChanceZone = {
  success: boolean;
  start: number;
  end: number;
};

/** Непрерывные зоны шкалы для отрисовки кольца: 0..1 по прогрессу таймера. */
export function fishingChanceZones(chance: number): FishingChanceZone[] {
  const cells = fishingChanceCells(chance);
  const zones: FishingChanceZone[] = [];
  let start = 0;
  for (let index = 1; index <= cells.length; index += 1) {
    if (index === cells.length || cells[index] !== cells[start]) {
      zones.push({ success: cells[start], start: start / cells.length, end: index / cells.length });
      start = index;
    }
  }
  return zones;
}

export function fishingChanceHit(chance: number, position: number): boolean {
  const cellWidth = 100 / FISHING_CHANCE_CELLS;
  const cell = Math.max(0, Math.min(FISHING_CHANCE_CELLS - 1, Math.floor(position / cellWidth)));
  return fishingChanceCells(chance)[cell] ?? false;
}
