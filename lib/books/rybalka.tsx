import { RybalkaNetworkScreen } from '@/components/rybalka/RybalkaNetworkScreen';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { BookAdapter } from './adapter';
import type { BookOptionDef } from './types';
import { FISHING_HINT_CHANGE_EVENT, loadFishingHint, saveFishingHint } from '@/lib/fishingSettings';

const COMPETITION_STORY_ID = 'rybalka-competition';

function buildCompetitionCore(core: LoadedCoreGame): LoadedCoreGame {
  return {
    ...core,
    story: {
      ...core.story,
      id: COMPETITION_STORY_ID,
      title: 'СОРЕВНОВАНИЕ С БОТОМ',
      start: 'competition',
      scenes: {
        competition: {
          id: 'competition',
          title: 'СОРЕВНОВАНИЕ С БОТОМ',
          text: '',
          activity: {
            type: 'duel-competition',
            id: 'competition',
            autoStart: true,
            config: { contest: 'rybalka', targetScore: 3 },
          },
        },
      },
      stats: {},
      items: {},
      effects: {},
      map: undefined,
      hiddenCounters: [],
      initial: { counters: {} },
    },
  };
}

export const rybalkaBookAdapter: BookAdapter = {
  prepareGame(core, modeId) {
    if (modeId === 'competition') {
      return { game: buildCompetitionCore(core), saveProgress: false };
    }
    return { game: core, saveProgress: true };
  },

  optionValue(): string | boolean {
    return loadFishingHint();
  },

  optionChoiceLabel(_option: BookOptionDef, value: string | boolean): string {
    return `ВЫВОДИТЬ ПОДСКАЗКУ В МИНИ ИГРЕ: ${value ? 'ДА' : 'НЕТ'}`;
  },

  setOptionValue(_option: BookOptionDef, value: string | boolean): void {
    saveFishingHint(Boolean(value));
  },

  subscribeOptions(onChange: () => void): () => void {
    window.addEventListener(FISHING_HINT_CHANGE_EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(FISHING_HINT_CHANGE_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  },

  networkScreen(core: LoadedCoreGame, onExit: () => void) {
    return <RybalkaNetworkScreen core={core} onExit={onExit} />;
  },

  menuMusic(core: LoadedCoreGame): string | undefined {
    return `${core.assetBase}assets/sounds/music/fishing1.mp3`;
  },
};
