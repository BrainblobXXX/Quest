import type { CoreStory, RegisteredPlugin } from '@/lib/core';
import type { LoadedCoreGame } from '@/lib/games-core';

export type StandaloneCoreSpec = {
  id: string;
  title: string;
  start: string;
  scenes: CoreStory['scenes'];
  /** Начальные данные synthetic-story; по умолчанию — пустые счётчики. */
  initial?: CoreStory['initial'];
  /** Сохранить исходные stats/items/effects/map/hiddenCounters (нужно песочнице боя). */
  preserveStoryData?: boolean;
  /** Дополнительные книжные механики для этого режима. */
  runtimePlugins?: readonly RegisteredPlugin[];
};

/**
 * Собирает изолированную synthetic-story для standalone-режима.
 * Исходный пакет и его story не мутируются.
 */
export function buildStandaloneCore(core: LoadedCoreGame, spec: StandaloneCoreSpec): LoadedCoreGame {
  const base = spec.preserveStoryData
    ? {
        ...core.story,
        id: spec.id,
        title: spec.title,
        start: spec.start,
        scenes: spec.scenes,
        map: undefined,
        bleeding: undefined,
        transitionCost: undefined,
        transitionCosts: undefined,
        encounters: undefined,
        ...(spec.initial ? { initial: spec.initial } : {}),
      }
    : {
        ...core.story,
        id: spec.id,
        title: spec.title,
        start: spec.start,
        scenes: spec.scenes,
        stats: {},
        items: {},
        effects: {},
        map: undefined,
        hiddenCounters: [],
        bleeding: undefined,
        transitionCost: undefined,
        transitionCosts: undefined,
        encounters: undefined,
        initial: spec.initial ?? { counters: {} },
      };
  return {
    ...core,
    story: base,
    ...(spec.runtimePlugins
      ? { runtimePlugins: [...(core.runtimePlugins ?? []), ...spec.runtimePlugins] }
      : {}),
  };
}
