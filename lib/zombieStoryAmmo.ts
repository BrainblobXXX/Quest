import type { CoreStory } from './core';

const STORAGE_KEY = 'quest:zombie:story-ammo';
export const ZOMBIE_STORY_AMMO_CHANGE_EVENT = 'zombie-story-ammo-change';

type StoryActivity = {
  type?: string;
  config?: Record<string, unknown>;
  preActions?: StoryActivity[];
};

/** Включён ли расход патронов в сюжетных боях. По умолчанию — выключен. */
export function loadZombieStoryConsumeAmmo(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveZombieStoryConsumeAmmo(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // localStorage может быть недоступен — настройка просто не сохранится.
  }
  window.dispatchEvent(new Event(ZOMBIE_STORY_AMMO_CHANGE_EVENT));
}

function patchActivity(activity: StoryActivity): StoryActivity {
  const patched: StoryActivity = activity.type === 'zombie-combat'
    ? { ...activity, config: { ...(activity.config ?? {}), consumeAmmo: true } }
    : activity;
  if (!patched.preActions?.length) return patched;
  return { ...patched, preActions: patched.preActions.map(patchActivity) };
}

/**
 * Включает расход патронов во всех сюжетных боях «Крови зомби».
 * Выключенный режим возвращает исходный story без изменений.
 */
export function withZombieStoryAmmoOption(story: CoreStory, enabled: boolean): CoreStory {
  if (!enabled) return story;
  const scenes = Object.fromEntries(
    Object.entries(story.scenes).map(([id, scene]) => {
      const activity = scene.activity as StoryActivity | undefined;
      if (!activity) return [id, scene];
      return [id, { ...scene, activity: patchActivity(activity) }];
    }),
  );
  return { ...story, scenes };
}
