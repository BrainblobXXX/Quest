/** Пользовательские настройки мини-игр рыбалки. */

const STORAGE_KEY = 'quest:fishing:show-hint';
export const FISHING_HINT_CHANGE_EVENT = 'fishing-hint-change';

export function loadFishingHint(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'no';
  } catch {
    return true;
  }
}

export function saveFishingHint(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? 'yes' : 'no');
  } catch {
    // localStorage может быть недоступен — настройка просто не сохранится.
  }
  window.dispatchEvent(new Event(FISHING_HINT_CHANGE_EVENT));
}
