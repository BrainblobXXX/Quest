import type { CoreStory } from '@/lib/core';

/** Сложность одиночной игры «Файтинг на районе». */

export type DuelDifficulty = 'easy' | 'normal' | 'hard';

export const DUEL_DIFFICULTY_ITEMS: readonly DuelDifficulty[] = ['easy', 'normal', 'hard'];
export const DUEL_DIFFICULTY_HP: Record<DuelDifficulty, number> = {
  easy: 4,
  normal: 3,
  hard: 2,
};
export const DUEL_DIFFICULTY_TITLES: Record<DuelDifficulty, string> = {
  easy: 'ЛЕГКО',
  normal: 'НОРМА',
  hard: 'СЛОЖНО',
};

const STORAGE_KEY = 'quest:duel:difficulty';
export const DUEL_DIFFICULTY_CHANGE_EVENT = 'duel-difficulty-change';

export function loadDuelDifficulty(): DuelDifficulty {
  if (typeof window === 'undefined') return 'normal';
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'easy' || value === 'normal' || value === 'hard' ? value : 'normal';
  } catch {
    return 'normal';
  }
}

export function saveDuelDifficulty(difficulty: DuelDifficulty): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, difficulty);
  } catch {
    // localStorage может быть недоступен — настройка просто не сохранится.
  }
  window.dispatchEvent(new Event(DUEL_DIFFICULTY_CHANGE_EVENT));
}

export function duelStartingHp(difficulty: DuelDifficulty): number {
  return DUEL_DIFFICULTY_HP[difficulty];
}

/** Подставляет стартовые жизни только юнитам игрока в одиночных боях. */
export function applyDuelDifficultyToStory(story: CoreStory, difficulty: DuelDifficulty): CoreStory {
  const hp = duelStartingHp(difficulty);
  let changed = false;
  const scenes = { ...story.scenes };
  for (const [sceneId, scene] of Object.entries(scenes)) {
    const activity = scene.activity;
    if (!activity || activity.type !== 'duel-team') continue;
    const config = activity.config as
      | { player?: Array<Record<string, unknown>> }
      | undefined;
    if (!Array.isArray(config?.player)) continue;
    scenes[sceneId] = {
      ...scene,
      activity: {
        ...activity,
        config: {
          ...config,
          player: config.player.map((unit) => ({ ...unit, maxHp: hp, hp })),
        },
      },
    };
    changed = true;
  }
  return changed ? { ...story, scenes } : story;
}
