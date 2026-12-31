import type { CoreScene } from '@/lib/core';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { BookAdapter, PreparedGame } from './adapter';
import type { BookOptionDef, BookSelect } from './types';
import { steelRatArenaPlugin } from './steelRat/arena/plugin';
import { buildStandaloneCore } from './standalone';

const ARCADE_STORY_ID = 'steel-rat-arcade';
const ARENA_STORY_ID = 'steel-rat-arena';
const TIR_ROBIN_STORY_ID = 'steel-rat-tir-robin';
const TIR_GREEN_STORY_ID = 'steel-rat-tir-green-belly';
const TIR_WIN_SCENE = 'tir_arcade_win';
const TIR_LOSE_SCENE = 'tir_arcade_lose';
const STEEL_RAT_PLUGINS = [steelRatArenaPlugin];
const ARCADE_WIN_SCENE = 'arcade_win';
const ARCADE_LOSE_SCENE = 'arcade_lose';
const DEFAULT_ARCADE_SCENE = 'brawl_thug';

export const STEEL_RAT_ARCADE_ROSTER: BookSelect['roster'] = [
  {
    value: 'brawl_thug',
    label: 'ПОМОЧЬ БЕТСИ',
    portrait: 'enemies/arbutnot/passive_1.webp',
  },
  {
    value: 'brawl_betsy',
    label: 'ПОМОЧЬ ГРОМИЛЕ',
    portrait: 'enemies/betsy/passive_1.webp',
  },
  {
    value: 'brawl_tavern',
    label: 'ДРАКА В ТАВЕРНЕ',
    portrait: 'enemies/bruiser/passive_1.webp',
  },
  {
    value: 'brawl_sly',
    label: 'РАБОТОРГОВЕЦ СЛЮЙ',
    portrait: 'enemies/sly/passive_1.webp',
  },
  {
    value: 'brawl_harry',
    label: 'ВОЛОСАТЫЙ ГАРРИ',
    portrait: 'enemies/harry/passive_1.webp',
  },
  {
    value: 'brawl_giant',
    label: 'ГИГАНТ',
    portrait: 'enemies/giant/passive_1.webp',
  },
  {
    value: 'brawl_guards_missing',
    label: 'ДВА ОХРАННИКА',
    portrait: 'enemies/guard/passive_1.webp',
  },
  {
    value: 'brawl_brutes',
    label: 'ДВА ГРОМИЛЫ',
    portrait: 'enemies/grunt/passive_1.webp',
  },
  {
    value: 'brawl_brutes_four',
    label: 'ЧЕТЫРЕ ГРОМИЛЫ',
    portrait: 'enemies/grunt/passive_1.webp',
  },
  {
    value: 'brawl_guard',
    label: 'СТРАЖНИК',
    portrait: 'enemies/guard/passive_1.webp',
  },
  {
    value: 'brawl_robot',
    label: 'РОБОТ-СТРАЖНИК',
    portrait: 'enemies/robot/passive_1.webp',
  },
  {
    value: '58',
    label: 'АРЕНА · СЕТЬ И ТРЕЗУБЕЦ',
    portrait: 'enemies/grunt/passive_1.webp',
  },
  {
    value: '144',
    label: 'АРЕНА · ЩИТ И МЕЧ',
    portrait: 'enemies/grunt/passive_1.webp',
  },
  {
    value: '331',
    label: 'АРЕНА · ЛЕВ',
    portrait: 'enemies/lion/passive_1.webp',
  },
  {
    value: '112',
    label: 'АРЕНА · ВОЛК',
    portrait: 'enemies/wolf/passive_1.webp',
  },
];

export const steelRatArcadeSelect: BookSelect = {
  title: 'ВЫБЕРИ БОЙ',
  hint: 'АРКАДА · СТАЛЬНАЯ КРЫСА',
  roster: STEEL_RAT_ARCADE_ROSTER,
};

/**
 * Собирает изолированную story для одного аркадного боя.
 * Сюжетные win/lose-сцены заменяются на синтетические финалы, а исходный
 * story не мутируется.
 */
export function buildSteelRatArcadeCore(core: LoadedCoreGame, selection?: string): LoadedCoreGame {
  const selectedSceneId = selection && STEEL_RAT_ARCADE_ROSTER.some((entry) => entry.value === selection)
    ? selection
    : DEFAULT_ARCADE_SCENE;
  const scene = core.story.scenes[selectedSceneId];
  if (!scene?.activity || scene.activity.type !== 'brawl') {
    throw new Error(`E_ARCADE_SCENE_INVALID:${selectedSceneId}`);
  }

  const originalConfig = (scene.activity.config ?? {}) as Record<string, unknown> & {
    availableItems?: readonly string[];
    allowItems?: boolean;
    party?: readonly string[];
    outcomes?: Record<string, unknown>;
  };
  // В аркаде аптечка и гранаты доступны всегда: они лежат в инвентаре.
  // Гранаты здесь — расходуемые оглушающие предметы, а не сюжетный пропуск боя.
  const arcadeItems = ['smoke', 'sleep', 'medkit'];
  const availableItems = originalConfig.availableItems
    ? Array.from(new Set([...originalConfig.availableItems, ...arcadeItems]))
    : originalConfig.allowItems === true
      ? undefined
      : arcadeItems;
  const activity = {
    ...scene.activity,
    config: {
      ...originalConfig,
      allowItems: true,
      ...(availableItems ? { availableItems } : {}),
      outcomes: {
        ...(originalConfig.outcomes ?? {}),
        smoke: {
          result: 'stun',
          message: 'Дымовая граната оглушает противника.',
        },
        sleep: {
          result: 'stun',
          message: 'Сонная граната оглушает противника.',
        },
      },
      winScene: ARCADE_WIN_SCENE,
      loseScene: ARCADE_LOSE_SCENE,
    },
  };
  const winScene: CoreScene = {
    id: ARCADE_WIN_SCENE,
    title: 'ПОБЕДА',
    view: 'classic',
    text: 'Аркадный бой пройден. Можно начать заново или выбрать другой бой.',
    ending: 'won',
  };
  const loseScene: CoreScene = {
    id: ARCADE_LOSE_SCENE,
    title: 'ПОРАЖЕНИЕ',
    view: 'classic',
    text: 'Аркадный бой проигран. Попробуй ещё раз или выбери другой бой.',
    ending: 'lost',
  };
  const brawlItems = (core.story.plugins?.brawl as { items?: readonly { itemId?: string; kind?: string }[] } | undefined)?.items ?? [];
  const starterItems: Record<string, number> = { ...(core.story.initial?.items ?? {}) };
  for (const item of brawlItems) {
    if (item.itemId && item.kind !== 'belt') {
      starterItems[item.itemId] = Math.max(starterItems[item.itemId] ?? 0, 1);
    }
  }
  // Аркада — песочница: оружие доступно во всех боях, а доспехи — там,
  // где сцена изначально рассчитана на игрока в броне (стражник/робот).
  for (const itemId of ['sword', 'morning_star', 'knife', 'staff']) {
    starterItems[itemId] = Math.max(starterItems[itemId] ?? 0, 1);
  }
  if (originalConfig.party?.includes('player_armour')) {
    for (const itemId of ['chainmail', 'helmet']) {
      starterItems[itemId] = Math.max(starterItems[itemId] ?? 0, 1);
    }
  }
  return buildStandaloneCore(core, {
    id: ARCADE_STORY_ID,
    title: `АРКАДА · ${scene.title}`,
    start: selectedSceneId,
    scenes: {
      [selectedSceneId]: { ...scene, activity },
      [ARCADE_WIN_SCENE]: winScene,
      [ARCADE_LOSE_SCENE]: loseScene,
    },
    preserveStoryData: true,
    runtimePlugins: STEEL_RAT_PLUGINS,
    initial: {
      ...core.story.initial,
      items: starterItems,
    },
  });
}


/** Собирает изолированную story аркады «Арена Сейди-Садистик». */
export function buildSteelRatArenaCore(core: LoadedCoreGame): LoadedCoreGame {
  const brawl = core.story.plugins?.brawl;
  if (!brawl || typeof brawl !== 'object') {
    throw new Error('E_ARENA_BRAWL_CONFIG_MISSING');
  }
  return buildStandaloneCore(core, {
    id: ARENA_STORY_ID,
    title: 'АРЕНА СЕЙДИ-САДИСТИК',
    start: 'arena',
    scenes: {
      arena: {
        id: 'arena',
        title: 'Арена Сейди-Садистик',
        text: '',
        activity: {
          type: 'steel-rat-arena',
          id: 'arena',
          autoStart: true,
          config: { brawl },
        },
      },
    },
    runtimePlugins: [steelRatArenaPlugin],
  });
}


/** Собирает изолированную story для отдельного захода в тир. */
export function buildSteelRatTirCore(
  core: LoadedCoreGame,
  modeId: 'tir-robin' | 'tir-green-belly',
): LoadedCoreGame {
  const sceneId = modeId === 'tir-robin' ? 'tir_robin' : 'tir_green_belly';
  const source = core.story.scenes[sceneId];
  if (!source?.activity || source.activity.type !== 'tir') {
    throw new Error(`E_TIR_SCENE_INVALID:${sceneId}`);
  }
  const originalConfig = (source.activity.config ?? {}) as Record<string, unknown>;
  const activity = {
    ...source.activity,
    config: {
      ...originalConfig,
      winScene: TIR_WIN_SCENE,
      loseScene: TIR_LOSE_SCENE,
    },
  };
  const isRobin = modeId === 'tir-robin';
  const storyId = isRobin ? TIR_ROBIN_STORY_ID : TIR_GREEN_STORY_ID;
  const title = isRobin ? 'ТИР · СОСТЯЗАНИЕ С РОББИНОМ ГУТОМ' : 'ТИР · ОХОТА НА ЗЕЛЁНОГО ПУПКА';
  const winScene: CoreScene = {
    id: TIR_WIN_SCENE,
    title: 'ПОБЕДА',
    view: 'classic',
    text: isRobin
      ? 'Ты победил Роббина Гута в стрельбе из лука.'
      : 'Зелёный Пупок повержен метким выстрелом.',
    ending: 'won',
  };
  const loseScene: CoreScene = {
    id: TIR_LOSE_SCENE,
    title: 'ПОРАЖЕНИЕ',
    view: 'classic',
    text: isRobin
      ? 'Роббин Гут оказался точнее в стрельбе из лука.'
      : 'Зелёный Пупок оказался быстрее.',
    ending: 'lost',
  };
  return buildStandaloneCore(core, {
    id: storyId,
    title,
    start: sceneId,
    scenes: {
      [sceneId]: { ...source, activity },
      [TIR_WIN_SCENE]: winScene,
      [TIR_LOSE_SCENE]: loseScene,
    },
    runtimePlugins: STEEL_RAT_PLUGINS,
  });
}

export { steelRatArenaPlugin };
export type { SteelRatArenaConfig, SteelRatArenaState, SteelRatArenaViewState } from './steelRat/arena/types';

export const steelRatBookAdapter: BookAdapter = {
  prepareGame(core, modeId, _resume, selection): PreparedGame {
    if (modeId === 'tir-robin' || modeId === 'tir-green-belly') {
      const game = buildSteelRatTirCore(core, modeId);
      return { game, saveProgress: false, clearSave: true };
    }
    if (modeId === 'arena') {
      return { game: buildSteelRatArenaCore(core), saveProgress: false, clearSave: true };
    }
    if (modeId === 'quick' || modeId === 'arcade') {
      // Аркада не должна ни читать, ни писать сохранение. Заодно убираем
      // старый сейв, если он остался от предыдущей версии.
      return { game: buildSteelRatArcadeCore(core, selection), saveProgress: false, clearSave: true };
    }
    return { game: { ...core, runtimePlugins: [...(core.runtimePlugins ?? []), ...STEEL_RAT_PLUGINS] }, saveProgress: true };
  },

  optionValue(_option: BookOptionDef): string | boolean {
    return false;
  },

  optionChoiceLabel(): string {
    return '';
  },

  setOptionValue(): void {},

  subscribeOptions(): () => void {
    return () => {};
  },

  menuMusic(core: LoadedCoreGame): string {
    return `${core.assetBase}assets/sounds/music/steelrat-intro.mp3`;
  },
};
