import { RybalkaNetworkScreen } from '@/components/rybalka/RybalkaNetworkScreen';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { BookAdapter } from './adapter';
import type { BookOptionDef } from './types';
import { FISHING_HINT_CHANGE_EVENT, loadFishingHint, saveFishingHint } from '@/lib/fishingSettings';
import { duelCompetitionPlugin, rybalkaFishingPlugin } from './rybalka/plugins';
import { buildStandaloneCore } from './standalone';
import { rybalkaInstruction } from './instructions';

const COMPETITION_STORY_ID = 'rybalka-competition';

const RYBALKA_PLUGINS = [rybalkaFishingPlugin, duelCompetitionPlugin];

function buildCompetitionCore(core: LoadedCoreGame): LoadedCoreGame {
  return buildStandaloneCore(core, {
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
    runtimePlugins: RYBALKA_PLUGINS,
  });
}

export const rybalkaBookAdapter: BookAdapter = {
  instruction(core) { return rybalkaInstruction(core.story); },

  prepareGame(core, modeId) {
    if (modeId === 'competition') {
      return { game: buildCompetitionCore(core), saveProgress: false, clearSave: true };
    }
    return { game: { ...core, runtimePlugins: [...(core.runtimePlugins ?? []), ...RYBALKA_PLUGINS] }, saveProgress: true };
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
