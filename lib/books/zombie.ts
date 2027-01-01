import { clearCoreSession } from '@/lib/coreStorage';
import { maxDiceTotal } from '@/lib/initialRolls';
import type { CoreActivityRef, CoreStory } from '@/lib/core';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { BookAdapter } from './adapter';
import type { BookOptionDef } from './types';
import { buildStandaloneCore } from './standalone';
import { zombieInstruction } from './instructions';
import { ZOMBIE_WEAPON_IMAGES } from './zombie/weaponIcons';
import { arcadeMiniBattlePlugin, zombieAttritionPlugin, zombieCombatPlugin } from './zombie/plugins';
import {
  ZOMBIE_DIFFICULTY_CHANGE_EVENT,
  ZOMBIE_DIFFICULTY_STAMINA,
  ZOMBIE_DIFFICULTY_TITLES,
  loadZombieDifficulty,
  saveZombieDifficulty,
  zombieStartingStamina,
  type ZombieDifficulty,
} from '@/lib/zombieDifficulty';
import {
  ZOMBIE_STORY_AMMO_CHANGE_EVENT,
  loadZombieStoryConsumeAmmo,
  saveZombieStoryConsumeAmmo,
  withZombieStoryAmmoOption,
} from '@/lib/zombieStoryAmmo';
import {
  ZOMBIE_STORY_AUTO_MEDKIT_CHANGE_EVENT,
  loadZombieStoryAutoMedkit,
  saveZombieStoryAutoMedkit,
  withZombieStoryAutoMedkitOption,
} from '@/lib/zombieStoryAutoMedkit';

const ARCADE_STORY_ID = 'zombie-arcade';

const ZOMBIE_PLUGINS = [arcadeMiniBattlePlugin, zombieCombatPlugin, zombieAttritionPlugin];

function buildArcadeCore(core: LoadedCoreGame, difficulty: ZombieDifficulty): LoadedCoreGame {
  return buildStandaloneCore(core, {
    id: ARCADE_STORY_ID,
    title: 'АРКАДА · КРОВЬ ЗОМБИ',
    start: 'arcade',
    scenes: {
      arcade: {
        id: 'arcade',
        title: 'АРКАДА · КРОВЬ ЗОМБИ',
        text: '',
        activity: {
          type: 'arcade-mini-battle',
          id: 'arcade',
          autoStart: true,
          config: { contest: 'zombie-blood', difficulty },
        },
      },
    },
    runtimePlugins: ZOMBIE_PLUGINS,
  });
}

/** Обновляет maxStamina/initialStamina во всех конфигах activity (вкл. preActions). */
function applyZombieStaminaLimits(value: unknown, initial: number, max: number): unknown {
  if (Array.isArray(value)) return value.map((item) => applyZombieStaminaLimits(item, initial, max));
  if (!value || typeof value !== 'object') return value;
  const record = value as Record<string, unknown>;
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(record)) {
    if (key === 'maxStamina' && typeof nested === 'number') {
      next[key] = max;
      changed ||= nested !== max;
    } else if (key === 'initialStamina' && typeof nested === 'number') {
      next[key] = initial;
      changed ||= nested !== initial;
    } else {
      const transformed = applyZombieStaminaLimits(nested, initial, max);
      next[key] = transformed;
      if (transformed !== nested) changed = true;
    }
  }
  return changed ? next : value;
}

/**
 * Применить сюжетные опции и сложность к story.
 * Сложность меняет стартовую выносливость в обоих источниках
 * (`stats.stamina.initial` и `initial.counters.stamina`), чтобы `createPlayer`
 * и `initialCounters` не разошлись. Потолок (`max` и `maxStamina` в конфигах
 * activity) поднимается на максимальный бросок, чтобы база сложности + 2d6
 * не превышала максимум.
 */
export function buildZombieStory(
  story: CoreStory,
  difficulty: ZombieDifficulty,
  consumeAmmo: boolean,
  autoMedkit: boolean,
): CoreStory {
  const withOptions = withZombieStoryAutoMedkitOption(withZombieStoryAmmoOption(story, consumeAmmo), autoMedkit);
  const stamina = withOptions.stats?.stamina;
  if (!stamina) return withOptions;
  const initialStamina = zombieStartingStamina(difficulty);
  const maxStamina = Math.max(stamina.max ?? 0, initialStamina + maxDiceTotal(stamina.roll));
  const scenes = Object.fromEntries(
    Object.entries(withOptions.scenes).map(([sceneId, scene]) => [
      sceneId,
      scene.activity
        ? { ...scene, activity: applyZombieStaminaLimits(scene.activity, initialStamina, maxStamina) as CoreActivityRef }
        : scene,
    ]),
  );
  return {
    ...withOptions,
    scenes,
    initial: withOptions.initial
      ? { ...withOptions.initial, counters: { ...(withOptions.initial.counters ?? {}), stamina: initialStamina } }
      : withOptions.initial,
    stats: {
      ...withOptions.stats,
      stamina: { ...stamina, initial: initialStamina, max: maxStamina },
    },
  };
}

function buildStoryCore(core: LoadedCoreGame, difficulty: ZombieDifficulty, consumeAmmo: boolean, autoMedkit: boolean): LoadedCoreGame {
  return {
    ...core,
    runtimePlugins: [...(core.runtimePlugins ?? []), ...ZOMBIE_PLUGINS],
    story: buildZombieStory(core.story, difficulty, consumeAmmo, autoMedkit),
  };
}

export const zombieBookAdapter: BookAdapter = {
  instruction(core) { return zombieInstruction(core.story); },

  prepareGame(core, modeId) {
    const difficulty = loadZombieDifficulty();
    if (modeId === 'arcade') {
      return { game: { ...buildArcadeCore(core, difficulty), weaponImages: ZOMBIE_WEAPON_IMAGES }, saveProgress: false, clearSave: true };
    }
    const consumeAmmo = loadZombieStoryConsumeAmmo();
    const autoMedkit = loadZombieStoryAutoMedkit();
    return { game: { ...buildStoryCore(core, difficulty, consumeAmmo, autoMedkit), weaponImages: ZOMBIE_WEAPON_IMAGES }, saveProgress: true };
  },

  optionValue(option: BookOptionDef): string | boolean {
    if (option.id === 'difficulty') return loadZombieDifficulty();
    if (option.id === 'consumeAmmo') return loadZombieStoryConsumeAmmo();
    return loadZombieStoryAutoMedkit();
  },

  optionChoiceLabel(option: BookOptionDef, value: string | boolean): string {
    if (option.id === 'difficulty') {
      const difficulty = value as ZombieDifficulty;
      const selected = loadZombieDifficulty() === difficulty;
      return `${ZOMBIE_DIFFICULTY_TITLES[difficulty]} — ${ZOMBIE_DIFFICULTY_STAMINA[difficulty]} ЖИЗНЕЙ${selected ? ' · ВЫБРАНО' : ''}`;
    }
    if (option.id === 'consumeAmmo') return `РАСХОД ПАТРОНОВ В ИСТОРИИ — ${value ? 'ВКЛЮЧЕН' : 'ВЫКЛЮЧЕН'}`;
    return `АВТОЛЕЧЕНИЕ ПРИ 0 ЗДОРОВЬЯ — ${value ? 'ВКЛЮЧЕНО' : 'ВЫКЛЮЧЕНО'}`;
  },

  setOptionValue(option: BookOptionDef, value: string | boolean): void {
    if (option.id === 'difficulty') {
      saveZombieDifficulty(value as ZombieDifficulty);
      clearCoreSession(ARCADE_STORY_ID);
      return;
    }
    if (option.id === 'consumeAmmo') saveZombieStoryConsumeAmmo(Boolean(value));
    else saveZombieStoryAutoMedkit(Boolean(value));
  },

  subscribeOptions(onChange: () => void): () => void {
    window.addEventListener(ZOMBIE_DIFFICULTY_CHANGE_EVENT, onChange);
    window.addEventListener(ZOMBIE_STORY_AMMO_CHANGE_EVENT, onChange);
    window.addEventListener(ZOMBIE_STORY_AUTO_MEDKIT_CHANGE_EVENT, onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener(ZOMBIE_DIFFICULTY_CHANGE_EVENT, onChange);
      window.removeEventListener(ZOMBIE_STORY_AMMO_CHANGE_EVENT, onChange);
      window.removeEventListener(ZOMBIE_STORY_AUTO_MEDKIT_CHANGE_EVENT, onChange);
      window.removeEventListener('storage', onChange);
    };
  },

  menuMusic(core: LoadedCoreGame): string | undefined {
    return `${core.assetBase}music/zombieblood-tense.mp3`;
  },
};
