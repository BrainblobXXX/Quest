import { DuelNetworkScreen } from '@/components/duel/DuelNetworkScreen';
import { FIGHTER_CHARACTERS } from '@/lib/duel/config';
import { preloadDuelStoryAssets } from '@/lib/duel/preload';
import { duelMenuTrackUrls } from '@/lib/duel/soundtrack';
import {
  DUEL_DIFFICULTY_CHANGE_EVENT,
  DUEL_DIFFICULTY_HP,
  DUEL_DIFFICULTY_TITLES,
  applyDuelDifficultyToStory,
  loadDuelDifficulty,
  saveDuelDifficulty,
  type DuelDifficulty,
} from '@/lib/duel/difficulty';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { BookAdapter } from './adapter';
import type { BookOptionDef } from './types';

function loadSavedDuelDifficulty(storyId: string): DuelDifficulty | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`quest:core:${storyId}`);
    if (!raw) return null;
    const value = (JSON.parse(raw) as { state?: { runOptions?: Record<string, string> } }).state?.runOptions?.duelDifficulty;
    return value === 'easy' || value === 'normal' || value === 'hard' ? value : null;
  } catch {
    return null;
  }
}

export const duelBookAdapter: BookAdapter = {
  prepareGame(core, modeId, resume, _selection, selectionFlags) {
    const contentBase = `${core.assetBase}assets/`;
    const difficulty = resume
      ? (loadSavedDuelDifficulty(core.story.id) ?? loadDuelDifficulty())
      : loadDuelDifficulty();

    if (modeId === 'story') {
      const baseStory = !resume && selectionFlags
        ? {
            ...core.story,
            start: 'chapter_1',
            initial: {
              ...core.story.initial,
              flags: { ...(core.story.initial?.flags ?? {}), ...selectionFlags },
            },
          }
        : core.story;
      return {
        game: { ...core, assetBase: contentBase, story: applyDuelDifficultyToStory(baseStory, difficulty) },
        saveProgress: true,
        runOptions: resume ? undefined : { duelDifficulty: difficulty },
      };
    }

    // bot-battle
    const baseStory = selectionFlags
      ? {
          ...core.story,
          start: 'bot_battle',
          initial: {
            ...core.story.initial,
            flags: { ...(core.story.initial?.flags ?? {}), ...selectionFlags },
          },
        }
      : core.story;
    return {
      game: { ...core, assetBase: contentBase, story: applyDuelDifficultyToStory(baseStory, difficulty) },
      saveProgress: false,
    };
  },

  resolveSelection(modeId, value): { scene: string; flags: Record<string, string> } | undefined {
    if (modeId === 'story') return { scene: 'chapter_1', flags: { heroine: value } };
    const opponent = FIGHTER_CHARACTERS[Math.floor(Math.random() * FIGHTER_CHARACTERS.length)] ?? 'gopnic';
    return { scene: 'bot_battle', flags: { botPlayer: value, botOpponent: opponent } };
  },

  optionValue(): string | boolean {
    return loadDuelDifficulty();
  },

  optionChoiceLabel(_option: BookOptionDef, value: string | boolean): string {
    const difficulty = value as DuelDifficulty;
    const selected = loadDuelDifficulty() === difficulty;
    return `${DUEL_DIFFICULTY_TITLES[difficulty]} — ${DUEL_DIFFICULTY_HP[difficulty]} ЖИЗНИ${selected ? ' · ВЫБРАНО' : ''}`;
  },

  setOptionValue(_option: BookOptionDef, value: string | boolean): void {
    saveDuelDifficulty(value as DuelDifficulty);
  },

  subscribeOptions(onChange: () => void): () => void {
    window.addEventListener(DUEL_DIFFICULTY_CHANGE_EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(DUEL_DIFFICULTY_CHANGE_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  },

  networkScreen(core: LoadedCoreGame, onExit: () => void) {
    return <DuelNetworkScreen core={core} onExit={onExit} />;
  },

  menuMusic(core: LoadedCoreGame): string[] {
    return duelMenuTrackUrls(`${core.assetBase}assets/`);
  },

  preload(core: LoadedCoreGame): void {
    void preloadDuelStoryAssets(core.story, `${core.assetBase}assets/`, core.assetVersion);
  },
};
