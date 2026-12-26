import type { CoreSession, CoreStory, PluginRegistry } from '@/lib/core';
import { createSave, restoreSession } from '@/lib/core';
import { stripActivityLog } from '@/lib/core/activityLog';

const key = (storyId: string) => `quest:core:${storyId}`;

export function loadCoreSession(story: CoreStory, registry: PluginRegistry): CoreSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key(story.id));
    if (!raw) return null;
    const save = JSON.parse(raw);
    // Seed нужен только тестам/симулятору. В обычной игре продолжаем
    // со свежей случайной последовательностью, иначе старые сохранения
    // с seed=1 навсегда фиксируют броски.
    delete save.seed;
    const session = restoreSession(story, save, registry);
    if (session.state.sceneLogStart === undefined) session.state.sceneLogStart = session.state.log.length;
    const sceneRef = story.scenes[session.state.scene]?.activity;
    if (session.state.activity && (!sceneRef || sceneRef.type !== session.state.activity.pluginId)) {
      session.state.activity = undefined;
      session.state.activityQueue = undefined;
    }
    if (!session.state.activity) {
      session.state.log = stripActivityLog(session.state.log);
    }
    return session;
  } catch {
    return null;
  }
}

function isQuotaError(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'QuotaExceededError' || error.code === 22);
}

/** Возвращает true, если сейв записался; false при переполнении/приватном режиме. */
export function saveCoreSession(session: CoreSession): boolean {
  if (typeof window === 'undefined') return false;
  const save = createSave(session);
  try {
    window.localStorage.setItem(key(session.story.id), JSON.stringify(save));
    return true;
  } catch (error) {
    if (isQuotaError(error)) {
      // Переполнение: пробуем минимальный сейв без журнала событий.
      try {
        window.localStorage.setItem(key(session.story.id), JSON.stringify({ ...save, events: [] }));
        return true;
      } catch {
        // всё ещё переполнено/приватный режим — не ломаем игру
      }
    }
    return false;
  }
}

export function clearCoreSession(storyId: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(key(storyId));
}

export function hasCoreSave(storyId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(key(storyId)));
  } catch {
    return false;
  }
}
