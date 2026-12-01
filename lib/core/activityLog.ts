/** Строки, которые activity пишет в общий story-лог. */
const ACTIVITY_LINE = /^(ИГРОК:|ВЫ:|ОТВЕТ:|ВРАГ:|ПРОТИВНИК:|ОРУЖИЕ:|РАУНД:|БОЙ НАЧАЛСЯ|ПРОТИВНИКИ УНИЧТОЖЕНЫ|УЛОВ:|ПОКЛЁВКА:|СОРВАЛАСЬ:|ПУСТО:|ДО БОЯ:|ПОБЕДА\.|ПОРАЖЕНИЕ\.|ВЫ ПОГИБЛИ)/i;

export function isActivityLogLine(line: string): boolean {
  return ACTIVITY_LINE.test(line);
}

/** Убрать хвост activity-лога, если старый сейв не сохранил logStart. */
export function stripActivityLog(lines: readonly string[]): string[] {
  return lines.filter((line) => !isActivityLogLine(line));
}
