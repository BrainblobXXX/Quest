import type { GameState } from './types';

export type Settings = {
  sound: boolean;
  music: boolean;
  soundVolume: number;
  musicVolume: number;
  crt: boolean;
  textScale: number;
  buttonScale: number;
  /** Скорость появления текста: 1 = 100%, 0.75–1.25. */
  textSpeed: number;
};

const SAVE_KEY = (id: string) => `quest:save:${id}`;
const SETTINGS_KEY = 'quest:settings';
const SETTINGS_VERSION = 2;
const DEFAULT_SCALE = 1.1;
const DEFAULT_TEXT_SPEED = 1;

function clampTextSpeed(value: unknown): number {
  const parsed = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_TEXT_SPEED;
  return Math.min(1.25, Math.max(0.75, Math.round(parsed * 100) / 100));
}

export function loadSave(id: string): GameState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SAVE_KEY(id));
    return raw ? (JSON.parse(raw) as GameState) : null;
  } catch {
    return null;
  }
}

export function saveState(state: GameState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SAVE_KEY(state.game), JSON.stringify(state));
  } catch {
    /* переполнение или приватный режим — молча теряем автосейв */
  }
}

export function clearSave(id: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(SAVE_KEY(id));
}

function clampScale(value: unknown): number {
  const parsed = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_SCALE;
  return Math.min(1.2, Math.max(0.8, Math.round(parsed * 100) / 100));
}

export function loadSettings(): Settings {
  const fallback: Settings = {
    sound: true,
    music: true,
    soundVolume: 1,
    musicVolume: 0.7,
    crt: true,
    textScale: DEFAULT_SCALE,
    buttonScale: DEFAULT_SCALE,
    textSpeed: DEFAULT_TEXT_SPEED,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Settings> & { version?: number };
    const version = typeof parsed.version === 'number' ? parsed.version : 1;
    const migrateLegacyDefault = (value: unknown) => {
      // В первой версии настроек базовым был 100%. Меняем его на 110%,
      // но сохранённые пользователем нестандартные значения не трогаем.
      const resolved = typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_SCALE;
      return clampScale(version < SETTINGS_VERSION && resolved === 1 ? DEFAULT_SCALE : resolved);
    };
    return {
      ...fallback,
      ...parsed,
      textScale: migrateLegacyDefault(parsed.textScale),
      buttonScale: migrateLegacyDefault(parsed.buttonScale),
      textSpeed: clampTextSpeed(parsed.textSpeed),
    };
  } catch {
    return fallback;
  }
}

export function saveSettings(settings: Settings): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, version: SETTINGS_VERSION }));
}
