export const FISHING_CHANCE_CELLS = 100;

/**
 * Шкала из 100 секторов. Количество успешных секторов определяется шансом;
 * они образуют две равные зелёные зоны в паттерне красный—зелёный—красный—зелёный—красный.
 */
export function fishingChanceCells(chance: number): boolean[] {
  const safe = Math.max(0, Math.min(1, chance));
  const successCount = Math.round(safe * FISHING_CHANCE_CELLS);
  if (successCount <= 0) return Array.from({ length: FISHING_CHANCE_CELLS }, () => false);
  if (successCount >= FISHING_CHANCE_CELLS) return Array.from({ length: FISHING_CHANCE_CELLS }, () => true);

  // Пять зон: красная — зелёная — красная — зелёная — красная.
  // Суммарная зелёная площадь соответствует шансу; зелёные части равны
  // между собой, красные — между собой (с точностью до одного сектора).
  const greenA = Math.floor(successCount / 2);
  const greenB = successCount - greenA;
  const failureCount = FISHING_CHANCE_CELLS - successCount;
  const redA = Math.floor(failureCount / 3);
  const redB = Math.floor((failureCount - redA) / 2);
  const redC = failureCount - redA - redB;
  return [
    ...Array.from({ length: redA }, () => false),
    ...Array.from({ length: greenA }, () => true),
    ...Array.from({ length: redB }, () => false),
    ...Array.from({ length: greenB }, () => true),
    ...Array.from({ length: redC }, () => false),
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
