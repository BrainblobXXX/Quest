/** Сложность одиночной игры и аркады «Кровь зомби». */

export type ZombieDifficulty = 'easy' | 'normal' | 'hard';

export const ZOMBIE_DIFFICULTY_ITEMS: readonly ZombieDifficulty[] = ['easy', 'normal', 'hard'];
export const ZOMBIE_DIFFICULTY_STAMINA: Record<ZombieDifficulty, number> = {
  easy: 30,
  normal: 20,
  hard: 10,
};
export const ZOMBIE_DIFFICULTY_TITLES: Record<ZombieDifficulty, string> = {
  easy: 'ЛЕГКО',
  normal: 'НОРМА',
  hard: 'СЛОЖНО',
};

const STORAGE_KEY = 'quest:zombie:difficulty';
export const ZOMBIE_DIFFICULTY_CHANGE_EVENT = 'zombie-difficulty-change';

export function loadZombieDifficulty(): ZombieDifficulty {
  if (typeof window === 'undefined') return 'normal';
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'easy' || value === 'normal' || value === 'hard' ? value : 'normal';
  } catch {
    return 'normal';
  }
}

export function saveZombieDifficulty(difficulty: ZombieDifficulty): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, difficulty);
  } catch {
    // localStorage может быть недоступен — настройка просто не сохранится.
  }
  window.dispatchEvent(new Event(ZOMBIE_DIFFICULTY_CHANGE_EVENT));
}

export function zombieStartingStamina(difficulty: ZombieDifficulty): number {
  return ZOMBIE_DIFFICULTY_STAMINA[difficulty];
}
