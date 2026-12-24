import type { CoreStory } from './core';

const STORAGE_KEY = 'quest:zombie:story-auto-medkit';
export const ZOMBIE_STORY_AUTO_MEDKIT_CHANGE_EVENT = 'zombie-story-auto-medkit-change';

type StoryActivity = {
  type?: string;
  config?: Record<string, unknown>;
  preActions?: StoryActivity[];
};

/** Включено ли автоматическое лечение при 0 здоровья в сюжетных боях. */
export function loadZombieStoryAutoMedkit(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveZombieStoryAutoMedkit(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // localStorage может быть недоступен — настройка просто не сохранится.
  }
  window.dispatchEvent(new Event(ZOMBIE_STORY_AUTO_MEDKIT_CHANGE_EVENT));
}

function patchActivity(activity: StoryActivity): StoryActivity {
  const patched: StoryActivity = activity.type === 'zombie-combat'
    ? { ...activity, config: { ...(activity.config ?? {}), autoMedkit: false } }
    : activity;
  if (!patched.preActions?.length) return patched;
  return { ...patched, preActions: patched.preActions.map(patchActivity) };
}

/** Выключает автолечение во всех сюжетных боях «Крови зомби». */
export function withZombieStoryAutoMedkitOption(story: CoreStory, enabled: boolean): CoreStory {
  if (enabled) return story;
  const scenes = Object.fromEntries(
    Object.entries(story.scenes).map(([id, scene]) => {
      const activity = scene.activity as StoryActivity | undefined;
      if (!activity) return [id, scene];
      return [id, { ...scene, activity: patchActivity(activity) }];
    }),
  );
  return { ...story, scenes };
}
