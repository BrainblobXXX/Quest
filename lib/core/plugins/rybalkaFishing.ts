import type { MechanicPlugin, PluginResult } from '../plugin';
import type { CoreActivityAction, CoreViewNode, CoreViewModel } from '../view';

export type RybalkaBait = {
  id: string;
  label: string;
  item: string;
};

export type RybalkaFish = {
  id: string;
  label: string;
  item: string;
  money: number;
  baits?: string[];
};

export type RybalkaFishingConfig = {
  baits: RybalkaBait[];
  fish: RybalkaFish[];
  biteChance?: number;
  catchChance?: number;
  maxCasts?: number;
  maxFatigue?: number;
  netItem?: string;
  success?: string;
  failure?: string;
  resolutionSkin?: string;
  showOdds?: boolean;
};

export type RybalkaPhase = 'bait' | 'cast' | 'bite' | 'fight' | 'result';

export type RybalkaFishingState = {
  config: RybalkaFishingConfig;
  phase: RybalkaPhase;
  baitId?: string;
  fishId?: string;
  baitCounts: Record<string, number>;
  casts: number;
  fatigue: number;
  caught: number;
  message: string;
  hasNet?: boolean;
  log: string[];
  animation: { kind: string; title: string; detail: string };
  resolution?: {
    id: string;
    label: string;
    chance: number;
    result: 'success' | 'failure';
    skin?: string;
    showOdds?: boolean;
  };
};

function fishForBait(config: RybalkaFishingConfig, bait: string): RybalkaFish[] {
  const matching = config.fish.filter((fish) => !fish.baits || fish.baits.includes(bait));
  return matching.length > 0 ? matching : config.fish;
}

function pick<T>(items: readonly T[], rng: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
}

function baitLabel(config: RybalkaFishingConfig, id?: string): string {
  return config.baits.find((bait) => bait.id === id)?.label ?? '—';
}

function finishStatus(state: RybalkaFishingState): 'active' | 'completed' {
  return state.phase === 'result' ? 'completed' : 'active';
}

function resolution(
  state: RybalkaFishingState,
  id: string,
  label: string,
  chance: number,
  success: boolean,
): NonNullable<RybalkaFishingState['resolution']> {
  return {
    id,
    label,
    chance,
    result: success ? 'success' : 'failure',
    ...(state.config.resolutionSkin ? { skin: state.config.resolutionSkin } : {}),
    ...(state.config.showOdds ? { showOdds: true } : {}),
  };
}

export const rybalkaFishingPlugin: MechanicPlugin<RybalkaFishingState, RybalkaFishingConfig> = {
  manifest: {
    id: 'rybalka-fishing',
    version: '1.0.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'fishing',
    capabilities: ['assets'],
  },

  validate(config) {
    const errors: string[] = [];
    if (!config.baits?.length) errors.push('baits must not be empty');
    if (!config.fish?.length) errors.push('fish must not be empty');
    if (config.biteChance !== undefined && (config.biteChance < 0 || config.biteChance > 1)) errors.push('biteChance must be 0..1');
    if (config.catchChance !== undefined && (config.catchChance < 0 || config.catchChance > 1)) errors.push('catchChance must be 0..1');
    return errors;
  },

  createState(config, ctx) {
    const baitCounts: Record<string, number> = {};
    for (const bait of config.baits) baitCounts[bait.id] = ctx.items[bait.item]?.count ?? 0;
    return {
      config,
      phase: 'bait',
      baitCounts,
      casts: 0,
      fatigue: ctx.counters.fatigue ?? 0,
      caught: 0,
      message: 'Выберите наживку.',
      ...(config.netItem ? { hasNet: (ctx.items[config.netItem]?.count ?? 0) > 0 } : {}),
      log: ['Выберите наживку.'],
      animation: { kind: 'rod', title: 'УДОЧКА', detail: 'Выберите наживку и подготовьте снасть.' },
    };
  },

  migrate(state: unknown): RybalkaFishingState {
    const old = (state ?? {}) as Partial<RybalkaFishingState>;
    return {
      ...(old as RybalkaFishingState),
      log: old.log ?? ['Выберите наживку.'],
      animation: old.animation ?? { kind: 'rod', title: 'УДОЧКА', detail: 'Выберите наживку и подготовьте снасть.' },
      hasNet: old.hasNet ?? false,
    };
  },

  view(state): CoreViewModel {
    const config = state.config;
    const maxCasts = config.maxCasts ?? 5;
    const maxFatigue = config.maxFatigue ?? 5;
    const exhausted = state.fatigue >= maxFatigue || state.casts >= maxCasts;
    const actions: CoreActivityAction[] = [];
    if (state.phase === 'bait') {
      for (const bait of config.baits) {
        actions.push({
          id: `bait:${bait.id}`,
          label: `${bait.label.toUpperCase()} · ${state.baitCounts[bait.id] ?? 0}`,
          shortcut: String.fromCharCode(65 + config.baits.indexOf(bait)),
          disabled: (state.baitCounts[bait.id] ?? 0) <= 0,
        });
      }
      if (exhausted) actions.push({ id: 'finish', label: 'ЗАВЕРШИТЬ РЫБАЛКУ', tone: 'secondary', shortcut: 'C' });
    } else if (state.phase === 'cast') {
      actions.push({ id: 'cast', label: 'ЗАБРОСИТЬ УДОЧКУ', tone: 'primary', shortcut: 'A' });
    } else if (state.phase === 'bite') {
      actions.push({ id: 'hook', label: 'ПОДСЕЧЬ', tone: 'primary', shortcut: 'A' });
    } else if (state.phase === 'fight') {
      actions.push(
        { id: 'pull', label: 'РЕЗКО ПОТЯНУТЬ', tone: 'primary', shortcut: 'A' },
        { id: 'wait', label: 'ПОДОЖДАТЬ', tone: 'secondary', shortcut: 'B' },
        { id: 'net', label: 'ВЗЯТЬ ПОДСАКОЙ', tone: 'secondary', shortcut: 'C', disabled: !state.hasNet },
      );
    } else {
      actions.push(
        { id: 'continue', label: 'ПРОДОЛЖИТЬ РЫБАЛКУ', tone: 'primary', shortcut: 'A' },
        { id: 'finish', label: 'ЗАВЕРШИТЬ РЫБАЛКУ', tone: 'secondary', shortcut: 'B' },
      );
    }
    const animation = state.animation ?? {
      kind: state.phase === 'result' ? 'net' : 'rod',
      title: state.phase === 'result' ? 'САДОК' : 'УДОЧКА',
      detail: state.message,
    };
    const body: CoreViewNode[] = [{
      type: 'activity',
      presentation: 'fishing',
      layout: {
        status: [
          { label: 'ЗАБРОС', value: state.casts, max: maxCasts },
          { label: 'УСТАЛОСТЬ', value: state.fatigue, max: maxFatigue },
          { label: 'УЛОВ', value: state.caught },
        ],
        log: state.log ?? ['Выберите наживку.'],
        stage: { kind: animation.kind, title: animation.title, detail: animation.detail },
        actions,
      },
    }];
    if (state.resolution) body.push({ type: 'resolution', ...state.resolution });
    return { title: 'РЫБАЛКА', presentation: 'fishing', body };
  },

  reduce(state, event, ctx): PluginResult<RybalkaFishingState> {
    if (state.phase === 'result') {
      if (event.type === 'continue') {
        return {
          state: {
            ...state,
            phase: 'bait',
            fishId: undefined,
            resolution: undefined,
            message: 'Выберите наживку и продолжайте рыбалку.',
            log: [...state.log, 'Продолжаем рыбалку.'],
            animation: { kind: 'rod', title: 'УДОЧКА', detail: 'Вы снова готовите снасть.' },
          },
          effects: [],
          status: 'active',
        };
      }
      if (event.type !== 'finish') return { state, effects: [], status: 'active' };
      return {
        state,
        effects: state.caught > 0 && state.config.success
          ? [{ type: 'goto', scene: state.config.success }]
          : state.config.failure
            ? [{ type: 'goto', scene: state.config.failure }]
            : [],
        status: 'completed',
        outcome: { caught: state.caught },
      };
    }

    if (event.type.startsWith('bait:')) {
      const baitId = event.type.slice('bait:'.length);
      if ((state.baitCounts[baitId] ?? 0) <= 0) return { state, effects: [], status: 'active' };
      return {
        state: {
          ...state,
          baitId,
          phase: 'cast',
          resolution: undefined,
          message: `Наживка: ${baitLabel(state.config, baitId)}. Забросьте удочку.`,
          log: [...state.log, `Наживка: ${baitLabel(state.config, baitId)}.`],
          animation: { kind: 'rod', title: 'УДОЧКА', detail: 'Удочка готова. Пора забрасывать.' },
        },
        effects: [],
        status: 'active',
      };
    }

    if (event.type === 'cast') {
      if (state.phase !== 'cast' || !state.baitId) return { state, effects: [], status: 'active' };
      const maxCasts = state.config.maxCasts ?? 5;
      const maxFatigue = state.config.maxFatigue ?? 5;
      const nextCasts = state.casts + 1;
      const bait = state.config.baits.find((entry) => entry.id === state.baitId);
      const nextCounts = { ...state.baitCounts, [state.baitId]: Math.max(0, (state.baitCounts[state.baitId] ?? 1) - 1) };
      const effects = [
        ...(bait ? [{ type: 'add_item' as const, id: bait.item, count: -1 }] : []),
      ];

      const biteChance = state.config.biteChance ?? 0.65;
      if (ctx.rng() >= biteChance) {
        const fatigue = state.fatigue + 1;
        const exhausted = fatigue >= maxFatigue || nextCasts >= maxCasts;
        return {
          state: {
            ...state,
            casts: nextCasts,
            fatigue,
            baitCounts: nextCounts,
            phase: 'bait',
            resolution: exhausted ? undefined : resolution(state, `cast-${nextCasts}`, 'ПОКЛЁВКА', biteChance, false),
            message: exhausted ? 'Вы устали. Пора заканчивать.' : 'Поклёвки нет. Выберите наживку снова.',
            log: [...state.log, `Заброс ${nextCasts}/${maxCasts}.`, 'ПУСТО: поклёвки не было.'],
            animation: { kind: 'empty', title: 'ПУСТО', detail: exhausted ? 'Вы устали.' : 'Поплавок стоит неподвижно.' },
          },
          effects: [
            ...effects,
            { type: 'add_counter', id: 'fatigue', delta: 1 },
            ...(exhausted && state.config.failure ? [{ type: 'goto' as const, scene: state.config.failure }] : []),
          ],
          status: exhausted ? 'completed' : 'active',
          ...(exhausted ? { outcome: { caught: state.caught } } : {}),
        };
      }

      const fish = pick(fishForBait(state.config, state.baitId), ctx.rng);
      return {
        state: {
          ...state,
          casts: nextCasts,
          baitCounts: nextCounts,
          fishId: fish.id,
          phase: 'bite',
          resolution: resolution(state, `cast-${nextCasts}`, 'ПОКЛЁВКА', biteChance, true),
          message: `Поклёвка! На крючке ${fish.label}.`,
          log: [...state.log, `Заброс ${nextCasts}/${maxCasts}.`, `ПОКЛЁВКА: ${fish.label}.`],
          animation: { kind: 'bite', title: 'ПОКЛЁВКА', detail: 'Поплавок ушёл под воду. Подсекайте!' },
        },
        effects,
        status: 'active',
      };
    }

    if (event.type === 'hook') {
      if (state.phase !== 'bite') return { state, effects: [], status: 'active' };
      return {
        state: {
          ...state,
          phase: 'fight',
          resolution: undefined,
          message: 'Рыба у берега. Как будете вываживать?',
          log: [...state.log, 'ПОДСЕЧКА: рыба на крючке.'],
          animation: { kind: 'fish', title: 'ЛЕСКА С РЫБОЙ', detail: 'Рыба тянет леску. Нужно вываживать.' },
        },
        effects: [],
        status: 'active',
      };
    }

    if (event.type === 'pull' || event.type === 'wait' || event.type === 'net') {
      if (state.phase !== 'fight' || !state.fishId) return { state, effects: [], status: 'active' };
      const fish = state.config.fish.find((entry) => entry.id === state.fishId);
      if (!fish) return { state, effects: [], status: 'active' };
      const net = event.type === 'net' && state.config.netItem && (ctx.items[state.config.netItem]?.count ?? 0) > 0;
      const chance = event.type === 'pull' ? (state.config.catchChance ?? 0.55) : (state.config.catchChance ?? 0.55) - 0.15;
      const caught = Boolean(net) || ctx.rng() < chance;
      if (caught) {
        return {
          state: {
            ...state,
            caught: state.caught + 1,
            phase: 'result',
            resolution: resolution(state, `fight-${state.casts}-${fish.id}`, 'ВЫВАЖИВАНИЕ', chance, true),
            message: `Вы поймали ${fish.label}.`,
            log: [...state.log, `УЛОВ: ${fish.label}. Деньги +${fish.money}.`],
            animation: { kind: 'net', title: 'САДОК', detail: `${fish.label} отправляется в садок.` },
          },
          effects: [
            { type: 'add_item', id: fish.item, count: 1 },
            { type: 'add_counter', id: 'money', delta: fish.money },
          ],
          status: 'active',
        };
      }
      return {
        state: {
          ...state,
          phase: 'bait',
          fishId: undefined,
          fatigue: state.fatigue + 1,
          resolution: resolution(state, `fight-${state.casts}-${fish.id}`, 'ВЫВАЖИВАНИЕ', chance, false),
          message: `${fish.label} сорвалась. Попробуйте снова.`,
          log: [...state.log, `СОРВАЛАСЬ: ${fish.label}.`],
          animation: { kind: 'empty', title: 'СОРВАЛАСЬ', detail: 'Леска ослабла, рыба ушла.' },
        },
        effects: [
          { type: 'add_counter', id: 'fatigue', delta: 1 },
        ],
        status: 'active',
      };
    }

    return { state, effects: [], status: finishStatus(state) };
  },
};
