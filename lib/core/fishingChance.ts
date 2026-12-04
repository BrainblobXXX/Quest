export const FISHING_CHANCE_CELLS = 100;

/**
 * Шкала из 100 секторов. Количество успешных секторов определяется шансом,
 * а сами сектора распределяются по шкале с чередованием.
 */
export function fishingChanceCells(chance: number): boolean[] {
  const safe = Math.max(0, Math.min(1, chance));
  const successCount = Math.round(safe * FISHING_CHANCE_CELLS);
  if (successCount <= 0) return Array.from({ length: FISHING_CHANCE_CELLS }, () => false);
  if (successCount >= FISHING_CHANCE_CELLS) return Array.from({ length: FISHING_CHANCE_CELLS }, () => true);

  // Распределяем успешные сектора равномерно, чтобы зелёные и красные
  // сектора чередовались, а не шли сплошными блоками.
  const cells = Array.from({ length: FISHING_CHANCE_CELLS }, () => false);
  for (let index = 0; index < successCount; index += 1) {
    const cell = Math.round(((index + 0.5) * FISHING_CHANCE_CELLS) / successCount - 0.5);
    cells[Math.max(0, Math.min(FISHING_CHANCE_CELLS - 1, cell))] = true;
  }
  return cells;
}

export function fishingChanceHit(chance: number, position: number): boolean {
  const cellWidth = 100 / FISHING_CHANCE_CELLS;
  const cell = Math.max(0, Math.min(FISHING_CHANCE_CELLS - 1, Math.floor(position / cellWidth)));
  return fishingChanceCells(chance)[cell] ?? false;
}
