import type { CoreEffect, CoreItemState } from './types';
import type { CoreViewModel } from './view';

/**
 * Контракт механики. В MVP плагины встроенные и доверенные;
 * этот интерфейс не требует React/DOM.
 */
export type PluginManifest = {
  id: string;
  version: string;
  /** Версия формы activity state для миграций. */
  stateVersion?: number;
  apiVersion: string;
  kind: 'mechanic' | 'presentation';
  /** id профиля отрисовки; UI выбирает renderer по нему. */
  presentation?: string;
  configSchema?: string;
  capabilities?: readonly ('assets' | 'audio' | 'network' | 'storage')[];
  /** Подсказки generic-UI; книги не должны требовать правок CoreGameScreen. */
  ui?: {
    /** Показывать экран как соревнование/отдельную арену. */
    competition?: boolean;
    /** Подпись кнопки запуска activity. */
    startLabel?: string;
    /** Подпись блока полученных предметов. */
    foundLabel?: string;
  };
};

export type PluginContext = {
  rng: () => number;
  now: () => number;
  /** Числа игрока и мира; actor counters имеют приоритет. */
  counters: Readonly<Record<string, number>>;
  /** Стартовые значения после бросков. */
  initialCounters: Readonly<Record<string, number>>;
  items: Readonly<Record<string, CoreItemState>>;
  flags: Readonly<Record<string, import('./types').CoreFlagValue>>;
  encounters: Readonly<Record<string, import('./types').CoreEncounterState>>;
  getAssetUrl: (path: string) => string;
};

export type PluginEvent = {
  type: string;
  payload?: unknown;
  /** Роль отправителя в сетевом PvP: устанавливается адаптером, а не payload. */
  actor?: 'host' | 'guest';
};

export type PluginResult<TState = unknown> = {
  state: TState;
  effects: readonly CoreEffect[];
  status: 'active' | 'completed' | 'cancelled';
  outcome?: unknown;
};

export type MechanicPlugin<TState = unknown, TConfig = unknown> = {
  manifest: PluginManifest;
  /** JSON Schema конфига; регистрируется автоматически по manifest.id. */
  configSchema?: Record<string, unknown>;
  validate?: (config: TConfig) => string[];
  createState?: (config: TConfig, ctx: PluginContext) => TState;
  reduce: (state: TState, event: PluginEvent, ctx: PluginContext) => PluginResult<TState>;
  view?: (state: TState) => CoreViewModel;
  migrate?: (state: unknown, fromVersion: string) => TState;
};

export type PresentationProfileId = 'classic' | 'combat-vs' | 'visual-novel' | 'map';
