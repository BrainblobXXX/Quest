import type { CoreScene, CoreStory } from '@/lib/core';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { BookAdapter, PreparedGame } from './adapter';
import type { BookOptionDef, BookSelect } from './types';

const ARCADE_STORY_ID = 'steel-rat-arcade';
const ARCADE_WIN_SCENE = 'arcade_win';
const ARCADE_LOSE_SCENE = 'arcade_lose';
const DEFAULT_ARCADE_SCENE = 'brawl_thug';

export const STEEL_RAT_ARCADE_ROSTER: BookSelect['roster'] = [
  {
    value: 'brawl_thug',
    label: 'ПОМОЧЬ БЕТСИ',
    portrait: 'enemies/grunt/passive_1.webp',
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

  const activity = {
    ...scene.activity,
    config: {
      ...(scene.activity.config ?? {}),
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
  const story: CoreStory = {
    ...core.story,
    id: ARCADE_STORY_ID,
    title: `АРКАДА · ${scene.title}`,
    start: selectedSceneId,
    scenes: {
      [selectedSceneId]: { ...scene, activity },
      [ARCADE_WIN_SCENE]: winScene,
      [ARCADE_LOSE_SCENE]: loseScene,
    },
    map: undefined,
    initial: {
      ...core.story.initial,
      items: {
        ...(core.story.initial?.items ?? {}),
        smoke_grenade: 1,
        sleep_grenade: 1,
        medkit: 1,
      },
    },
  };
  return { ...core, story };
}

export const steelRatBookAdapter: BookAdapter = {
  prepareGame(core, modeId, _resume, selection): PreparedGame {
    if (modeId === 'arcade') {
      return { game: buildSteelRatArcadeCore(core, selection), saveProgress: false };
    }
    return { game: core, saveProgress: true };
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
};
