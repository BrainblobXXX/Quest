import type { MechanicPlugin, PluginResult } from '../plugin';
import { fishingChanceHit } from '../fishingChance';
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
  dayStart?: number;
  dayEnd?: number;
  castMinutes?: number;
  fightMinutes?: number;
  lunchMinutes?: number;
  beerMinutes?: number;
  coffeeMinutes?: number;
  dayLowStart?: number;
  dayLowEnd?: number;
  netItem?: string;
  netDurability?: number;
  beerItem?: string;
  lunchItem?: string;
  coffeeItem?: string;
  maxIntoxication?: number;
  success?: string;
  failure?: string;
  victory?: string;
  defeat?: string;
  shop?: string;
  resolutionSkin?: string;
  showOdds?: boolean;
};

export type RybalkaPhase = 'bait' | 'cast' | 'casting' | 'chance' | 'bite' | 'fight' | 'escape' | 'result';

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
  netUses?: number;
  lastCatchMethod?: 'rod' | 'net';
  beerCount?: number;
  lunchCount?: number;
  coffeeCount?: number;
  intoxication: number;
  time: number;
  money: number;
  inventoryFish: string[];
  log: string[];
  animation: { kind: string; title: string; detail: string };
  pendingChance?: {
    kind: 'bite' | 'catch';
    chance: number;
    label: string;
    fishId?: string;
  };
  resolution?: {
    id: string;
    label: string;
    chance: number;
    result: 'success' | 'failure';
    skin?: string;
    showOdds?: boolean;
  };
};

const STAGE_ANIMATIONS: Record<string, { frames: readonly string[]; fps: number; loop: boolean }> = {
  // Статичная удочка до нажатия «ЗАБРОСИТЬ».
  idle: {
    frames: ['assets/fishing/cast-1.png'],
    fps: 1,
    loop: false,
  },
  // Кадры заброса запускаются только по кнопке.
  cast: {
    frames: [
      'assets/fishing/cast-1.png',
      'assets/fishing/cast-2.png',
      'assets/fishing/cast-3.png',
      'assets/fishing/cast-4.png',
    ],
    fps: 2.5,
    loop: false,
  },
  escape: {
    frames: [
      'assets/fishing/fight-2.png',
      'assets/fishing/bubbles.png',
      'assets/fishing/fight-1.png',
    ],
    fps: 3.2,
    loop: false,
  },
  fight: {
    frames: ['assets/fishing/fight-1.png'],
    fps: 1,
    loop: false,
  },
  empty: {
    frames: ['assets/fishing/bobber-1.png', 'assets/fishing/bobber-2.png'],
    fps: 1.4,
    loop: true,
  },
  bite: {
    frames: [
      'assets/fishing/bobber-2.png',
      'assets/fishing/bobber-3.png',
      'assets/fishing/bubbles.png',
    ],
    fps: 4,
    loop: true,
  },
  fish: {
    frames: [
      'assets/fishing/fight-1.png',
      'assets/fishing/fight-2.png',
      'assets/fishing/fight-3.png',
    ],
    fps: 2.4,
    loop: false,
  },
  net: {
    frames: [
      'assets/fishing/net-1.png',
      'assets/fishing/net-2.png',
      'assets/fishing/net-3.png',
    ],
    fps: 1.6,
    loop: false,
  },
};

/**
 * Усталость сужает зелёную зону: при максимуме усталости
 * остаётся половина исходного шанса.
 */
function fatigueAdjustedChance(base: number, fatigue: number, maxFatigue: number): number {
  const safeBase = Math.max(0, Math.min(1, base));
  const ratio = Math.max(0, Math.min(1, maxFatigue > 0 ? fatigue / maxFatigue : 0));
  return Math.max(0.05, safeBase * (1 - ratio * 0.5));
}

function timeMultiplier(time: number, config: RybalkaFishingConfig): number {
  const lowStart = config.dayLowStart ?? 600; // 10:00
  const lowEnd = config.dayLowEnd ?? 960; // 16:00
  return time >= lowStart && time < lowEnd ? 0.5 : 1;
}

function formatTime(minutes: number): string {
  const safe = Math.max(0, Math.floor(minutes));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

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
      fatigue: Math.min(config.maxFatigue ?? 10, Math.max(0, ctx.counters.fatigue ?? 0)),
      caught: 0,
      message: 'Выберите наживку.',
      ...(config.netItem ? {
        hasNet: (ctx.items[config.netItem]?.count ?? 0) > 0,
        netUses: (ctx.items[config.netItem]?.count ?? 0) > 0
          ? ((ctx.counters.netDurability ?? 0) > 0
            ? (ctx.counters.netDurability ?? 0)
            : (config.netDurability ?? 3))
          : 0,
      } : {}),
      beerCount: config.beerItem ? (ctx.items[config.beerItem]?.count ?? 0) : 0,
      lunchCount: config.lunchItem ? (ctx.items[config.lunchItem]?.count ?? 0) : 0,
      coffeeCount: config.coffeeItem ? (ctx.items[config.coffeeItem]?.count ?? 0) : 0,
      intoxication: Math.min(config.maxIntoxication ?? 5, Math.max(0, ctx.counters.intoxication ?? 0)),
      time: Math.max(config.dayStart ?? 240, Math.min(config.dayEnd ?? 1320, ctx.counters.fishingTime ?? config.dayStart ?? 240)),
      money: ctx.counters.money ?? 0,
      inventoryFish: config.fish
        .filter((fish) => (ctx.items[fish.item]?.count ?? 0) > 0)
        .map((fish) => fish.id),
      log: [`Время: ${formatTime(Math.max(config.dayStart ?? 240, Math.min(config.dayEnd ?? 1320, ctx.counters.fishingTime ?? config.dayStart ?? 240)))}.`, 'Выберите наживку.'],
      animation: { kind: 'idle', title: 'УДОЧКА', detail: 'Выберите наживку и подготовьте снасть.' },
    };
  },

  migrate(state: unknown): RybalkaFishingState {
    const old = (state ?? {}) as Partial<RybalkaFishingState>;
    return {
      ...(old as RybalkaFishingState),
      log: old.log ?? ['Выберите наживку.'],
      animation: old.animation ?? { kind: 'idle', title: 'УДОЧКА', detail: 'Выберите наживку и подготовьте снасть.' },
      hasNet: old.hasNet ?? false,
      netUses: old.netUses ?? (old.hasNet ? 3 : 0),
      lastCatchMethod: old.lastCatchMethod,
      beerCount: old.beerCount ?? 0,
      lunchCount: old.lunchCount ?? 0,
      coffeeCount: old.coffeeCount ?? 0,
      intoxication: Math.min(old.config?.maxIntoxication ?? 5, Math.max(0, old.intoxication ?? 0)),
      time: old.time ?? 240,
      money: old.money ?? 0,
      inventoryFish: old.inventoryFish ?? [],
    };
  },

  view(state): CoreViewModel {
    const config = state.config;
    const maxFatigue = config.maxFatigue ?? 5;
    const maxIntoxication = config.maxIntoxication ?? 5;
    const dayEnd = config.dayEnd ?? 1320;
    const dayOver = state.time >= dayEnd;
    const totalBait = Object.values(state.baitCounts).reduce((sum, count) => sum + count, 0);
    const baitExhausted = totalBait <= 0;
    const hasSellableFish = state.inventoryFish.length > 0;
    const canReturnShop = !dayOver && baitExhausted
      && (state.money > 0 || hasSellableFish);
    const allFish = config.fish.length > 0
      && config.fish.every((fish) => state.inventoryFish.includes(fish.id));
    const actions: CoreActivityAction[] = [];
    const addConsumables = () => {
      if ((state.beerCount ?? 0) > 0) {
        actions.push({
          id: 'drink-beer',
          label: `ВЫПИТЬ ПИВО · ${state.beerCount}`,
          tone: 'secondary',
          shortcut: 'D',
        });
      }
      if ((state.lunchCount ?? 0) > 0 && (state.fatigue > 0 || state.intoxication > 0)) {
        actions.push({
          id: 'eat-lunch',
          label: `СЪЕСТЬ ОБЕД · ${state.lunchCount}`,
          tone: 'secondary',
          shortcut: 'E',
        });
      }
      if ((state.coffeeCount ?? 0) > 0 && (state.fatigue > 0 || state.intoxication > 0)) {
        actions.push({
          id: 'drink-coffee',
          label: `ВЫПИТЬ КОФЕ · ${state.coffeeCount}`,
          tone: 'secondary',
          shortcut: 'F',
        });
      }
    };

    if ((state.phase === 'bait' || state.phase === 'result') && allFish) {
      actions.push({ id: 'return-home-full', label: 'ВЕРНУТЬСЯ ДОМОЙ С ПОЛНЫМ САДКОМ', tone: 'primary', shortcut: 'A' });
    } else if ((state.phase === 'bait' || state.phase === 'result') && dayOver) {
      actions.push({ id: 'return-home-empty', label: 'ВЕРНУТЬСЯ ДОМОЙ С ТЕМ, ЧТО ЕСТЬ', tone: 'primary', shortcut: 'A' });
    } else if ((state.phase === 'bait' || state.phase === 'result') && canReturnShop) {
      actions.push(
        { id: 'return-shop', label: 'ВЕРНУТЬСЯ В ЛАВКУ', tone: 'primary', shortcut: 'A' },
        { id: 'return-home-empty', label: 'ВЕРНУТЬСЯ ДОМОЙ С ТЕМ, ЧТО ЕСТЬ', tone: 'secondary', shortcut: 'B' },
      );
      addConsumables();
    } else if ((state.phase === 'bait' || state.phase === 'result') && baitExhausted) {
      actions.push({ id: 'return-home-empty', label: 'УЙТИ ДОМОЙ', tone: 'primary', shortcut: 'A' });
    } else if (state.phase === 'bait') {
      for (const bait of config.baits) {
        actions.push({
          id: `bait:${bait.id}`,
          label: `${bait.label.toUpperCase()} · ${state.baitCounts[bait.id] ?? 0}`,
          shortcut: String.fromCharCode(65 + config.baits.indexOf(bait)),
          disabled: (state.baitCounts[bait.id] ?? 0) <= 0,
        });
      }
      addConsumables();
    } else if (state.phase === 'cast') {
      actions.push({ id: 'cast', label: 'ЗАБРОСИТЬ УДОЧКУ', tone: 'primary', shortcut: 'A' });
    } else if (state.phase === 'bite') {
      actions.push({ id: 'hook', label: 'ПОДСЕЧЬ', tone: 'primary', shortcut: 'A' });
    } else if (state.phase === 'fight') {
      actions.push(
        { id: 'pull', label: 'РЕЗКО ПОТЯНУТЬ', tone: 'primary', shortcut: 'A' },
        { id: 'wait', label: 'ПОДОЖДАТЬ', tone: 'secondary', shortcut: 'B' },
        { id: 'net', label: `ВЗЯТЬ ПОДСАКОЙ · ${state.netUses ?? 0}`, tone: 'secondary', shortcut: 'C', disabled: !state.hasNet || (state.netUses ?? 0) <= 0 },
      );
    } else if (state.phase === 'result') {
      actions.push(
        { id: 'continue', label: 'ПРОДОЛЖИТЬ РЫБАЛКУ', tone: 'primary', shortcut: 'A' },
        { id: 'finish', label: 'ЗАВЕРШИТЬ РЫБАЛКУ', tone: 'secondary', shortcut: 'B' },
      );
    }
    const animation = state.animation ?? {
      kind: state.phase === 'result' ? 'net' : 'idle',
      title: state.phase === 'result' ? 'САДОК' : 'УДОЧКА',
      detail: state.message,
    };
    const pending = state.phase === 'chance' ? state.pendingChance : undefined;
    const body: CoreViewNode[] = [{
      type: 'activity',
      presentation: 'fishing',
      layout: {
        status: [
          { label: 'УСТАЛОСТЬ', value: state.fatigue, max: maxFatigue },
          { label: 'ОПЬЯНЕНИЕ', value: state.intoxication, max: maxIntoxication },
          { label: 'УЛОВ', value: state.caught },
        ],
        log: state.log ?? ['Выберите наживку.'],
        stage: {
          kind: animation.kind,
          title: animation.title,
          detail: animation.detail,
          ...(STAGE_ANIMATIONS[animation.kind] ?? {}),
        },
        ...(pending
          ? {
              stopChance: {
                action: 'stop-chance',
                chance: pending.chance,
                label: pending.label,
                hint: pending.kind === 'bite'
                  ? 'Остановите маркер, когда поплавок в зелёной зоне'
                  : 'Остановите маркер, чтобы подсечь и вытащить рыбу',
                speed: (75 + (Math.max(0, Math.min(maxIntoxication, state.intoxication)) / Math.max(1, maxIntoxication)) * 75) * 1.1,
                unstable: state.intoxication >= maxIntoxication,
                fatigued: state.fatigue >= maxFatigue,
              },
            }
          : {}),
        actions,
      },
    }];
    if (state.phase === 'casting') {
      body.push({ type: 'auto', action: 'cast-complete', delayMs: 1700 });
      body.push({ type: 'sound', id: 'fishing-cast-sound', src: 'assets/sounds/sfx/cast.mp3', volume: 0.65 });
    }
    if (state.phase === 'escape') {
      body.push({ type: 'auto', action: 'escape-done', delayMs: 1100 });
    }
    if (state.phase === 'chance' && state.pendingChance?.kind === 'catch') {
      body.push({ type: 'sound', id: 'fishing-reel-sound', src: 'assets/sounds/sfx/reel.mp3', volume: 0.7 });
    }
    if (state.phase === 'result' && state.lastCatchMethod === 'net') {
      body.push({ type: 'sound', id: 'fishing-net-sound', src: 'assets/sounds/sfx/net.mp3', volume: 0.7 });
    }
    if (state.resolution) body.push({ type: 'resolution', ...state.resolution });
    return { title: 'РЫБАЛКА', presentation: 'fishing', body };
  },

  reduce(state, event, ctx): PluginResult<RybalkaFishingState> {
    if (event.type === 'return-home-full' || event.type === 'return-home-empty' || event.type === 'return-shop') {
      if (state.phase !== 'bait' && state.phase !== 'result') return { state, effects: [], status: 'active' };
      const scene = event.type === 'return-home-full'
        ? state.config.victory
        : event.type === 'return-home-empty'
          ? state.config.defeat
          : state.config.shop;
      if (!scene) return { state, effects: [], status: 'active' };
      const travelMinutes = event.type === 'return-shop' ? 15 : 0;
      const nextTime = Math.min(state.config.dayEnd ?? 1320, state.time + travelMinutes);
      return {
        state: { ...state, time: nextTime },
        effects: [
          { type: 'goto', scene },
          ...(travelMinutes ? [{ type: 'set_counter' as const, id: 'fishingTime', value: nextTime }] : []),
        ],
        status: 'completed',
        outcome: { caught: state.caught },
      };
    }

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
            animation: { kind: 'idle', title: 'УДОЧКА', detail: 'Вы снова готовите снасть.' },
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

    if (event.type === 'drink-beer') {
      if (state.phase !== 'bait' || (state.beerCount ?? 0) <= 0) {
        return { state, effects: [], status: 'active' };
      }
      const dayEnd = state.config.dayEnd ?? 1320;
      if (state.time >= dayEnd) return { state, effects: [], status: 'active' };
      const maxIntoxication = state.config.maxIntoxication ?? 5;
      const fatigue = Math.max(0, state.fatigue - 2);
      const intoxication = Math.min(maxIntoxication, state.intoxication + 1);
      const time = Math.min(dayEnd, state.time + (state.config.beerMinutes ?? 15));
      return {
        state: {
          ...state,
          fatigue,
          intoxication,
          time,
          beerCount: (state.beerCount ?? 0) - 1,
          message: `Пиво взбодрило. Время: ${formatTime(time)}.`,
          log: [...state.log, `ПИВО: усталость −2, опьянение +1. Время: ${formatTime(time)}.`],
          animation: { kind: 'idle', title: 'УДОЧКА', detail: 'Пиво немного взбодрило.' },
        },
        effects: [
          { type: 'add_item', id: 'beer', count: -1 },
          { type: 'set_counter', id: 'fatigue', value: fatigue },
          { type: 'set_counter', id: 'intoxication', value: intoxication },
          { type: 'set_counter', id: 'fishingTime', value: time },
        ],
        status: 'active',
      };
    }

    if (event.type === 'eat-lunch') {
      if (state.phase !== 'bait' || (state.lunchCount ?? 0) <= 0) {
        return { state, effects: [], status: 'active' };
      }
      if (state.fatigue <= 0 && state.intoxication <= 0) {
        return { state, effects: [], status: 'active' };
      }
      const dayEnd = state.config.dayEnd ?? 1320;
      if (state.time >= dayEnd) return { state, effects: [], status: 'active' };
      const maxIntoxication = state.config.maxIntoxication ?? 5;
      const fatigue = Math.max(0, state.fatigue - 2);
      const intoxication = Math.max(0, state.intoxication - 2);
      const time = Math.min(dayEnd, state.time + (state.config.lunchMinutes ?? 30));
      return {
        state: {
          ...state,
          fatigue,
          intoxication,
          time,
          lunchCount: (state.lunchCount ?? 0) - 1,
          message: `Сытный обед восстановил силы. Время: ${formatTime(time)}.`,
          log: [...state.log, `ОБЕД: усталость −2, опьянение −2. Время: ${formatTime(time)}.`],
          animation: { kind: 'idle', title: 'УДОЧКА', detail: 'Обед вернул силы.' },
        },
        effects: [
          { type: 'add_item', id: 'lunch', count: -1 },
          { type: 'set_counter', id: 'fatigue', value: fatigue },
          { type: 'set_counter', id: 'intoxication', value: Math.max(0, Math.min(maxIntoxication, intoxication)) },
          { type: 'set_counter', id: 'fishingTime', value: time },
        ],
        status: 'active',
      };
    }

    if (event.type === 'drink-coffee') {
      if (state.phase !== 'bait' || (state.coffeeCount ?? 0) <= 0) {
        return { state, effects: [], status: 'active' };
      }
      if (state.fatigue <= 0 && state.intoxication <= 0) {
        return { state, effects: [], status: 'active' };
      }
      const maxIntoxication = state.config.maxIntoxication ?? 5;
      const fatigue = Math.max(0, state.fatigue - 1);
      const intoxication = Math.max(0, state.intoxication - 1);
      const time = Math.min(state.config.dayEnd ?? 1320, state.time + (state.config.coffeeMinutes ?? 15));
      return {
        state: {
          ...state,
          fatigue,
          intoxication,
          time,
          coffeeCount: (state.coffeeCount ?? 0) - 1,
          message: `Крепкий кофе прогнал сонливость. Время: ${formatTime(time)}.`,
          log: [...state.log, `КОФЕ: усталость −1, опьянение −1. Время: ${formatTime(time)}.`],
          animation: { kind: 'idle', title: 'УДОЧКА', detail: 'Кофе взбодрил.' },
        },
        effects: [
          { type: 'add_item', id: 'coffee', count: -1 },
          { type: 'set_counter', id: 'fatigue', value: fatigue },
          { type: 'set_counter', id: 'intoxication', value: Math.max(0, Math.min(maxIntoxication, intoxication)) },
          { type: 'set_counter', id: 'fishingTime', value: time },
        ],
        status: 'active',
      };
    }

    if (event.type === 'escape-done') {
      if (state.phase !== 'escape') return { state, effects: [], status: 'active' };
      return {
        state: {
          ...state,
          phase: 'bait',
          animation: { kind: 'idle', title: 'УДОЧКА', detail: 'Попробуйте снова.' },
        },
        effects: [],
        status: 'active',
      };
    }

    if (event.type === 'finish') {
      const maxFatigue = state.config.maxFatigue ?? 5;
      const exhausted = state.fatigue >= maxFatigue || state.time >= (state.config.dayEnd ?? 1320);
      if (!exhausted) return { state, effects: [], status: 'active' };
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
      const maxFatigue = state.config.maxFatigue ?? 5;
      if (state.time >= (state.config.dayEnd ?? 1320)) return { state, effects: [], status: 'active' };
      return {
        state: {
          ...state,
          baitId,
          phase: 'cast',
          resolution: undefined,
          message: `Наживка: ${baitLabel(state.config, baitId)}. Забросьте удочку.`,
          log: [...state.log, `Наживка: ${baitLabel(state.config, baitId)}.`],
          animation: { kind: 'idle', title: 'УДОЧКА', detail: 'Удочка готова. Пора забрасывать.' },
        },
        effects: [],
        status: 'active',
      };
    }

    if (event.type === 'cast') {
      if (state.phase !== 'cast' || !state.baitId) return { state, effects: [], status: 'active' };
      const dayEnd = state.config.dayEnd ?? 1320;
      if (state.time >= dayEnd) {
        return { state, effects: [], status: 'active' };
      }
      const nextCasts = state.casts + 1;
      const nextTime = Math.min(dayEnd, state.time + (state.config.castMinutes ?? 15));
      const bait = state.config.baits.find((entry) => entry.id === state.baitId);
      const nextCounts = { ...state.baitCounts, [state.baitId]: Math.max(0, (state.baitCounts[state.baitId] ?? 1) - 1) };
      const effects = [
        ...(bait ? [{ type: 'add_item' as const, id: bait.item, count: -1 }] : []),
        { type: 'set_counter' as const, id: 'fishingTime', value: nextTime },
      ];
      const fish = pick(fishForBait(state.config, state.baitId), ctx.rng);
      const chance = Math.max(0.05, fatigueAdjustedChance(
        state.config.biteChance ?? 0.65,
        state.fatigue,
        state.config.maxFatigue ?? 5,
      ) * timeMultiplier(nextTime, state.config));

      return {
        state: {
          ...state,
          casts: nextCasts,
          time: nextTime,
          baitCounts: nextCounts,
          fishId: fish.id,
          phase: 'casting',
          lastCatchMethod: undefined,
          pendingChance: { kind: 'bite', chance, label: 'ПОДСЕЧКА', fishId: fish.id },
          resolution: undefined,
          message: `Заброс ${nextCasts}. Время: ${formatTime(nextTime)}. Ждём поклёвки…`,
          log: [...state.log, `Заброс ${nextCasts}. Время: ${formatTime(nextTime)}.`],
          animation: { kind: 'cast', title: 'ЗАБРОС', detail: 'Поплавок уходит в воду.' },
        },
        effects,
        status: 'active',
      };
    }

    if (event.type === 'cast-complete') {
      if (state.phase !== 'casting' || !state.pendingChance) return { state, effects: [], status: 'active' };
      const fish = state.pendingChance.fishId
        ? state.config.fish.find((entry) => entry.id === state.pendingChance?.fishId)
        : undefined;
      return {
        state: {
          ...state,
          phase: 'chance',
          message: fish ? `Поклёвка! На крючке ${fish.label}. Остановите шкалу.` : 'Поклёвка! Остановите шкалу.',
          log: [...state.log, fish ? `ПОКЛЁВКА: ${fish.label}.` : 'ПОКЛЁВКА.'],
          animation: { kind: 'bite', title: 'ПОДСЕЧКА', detail: 'Остановите маркер в зелёной зоне.' },
        },
        effects: [],
        status: 'active',
      };
    }

    if (event.type.startsWith('stop-chance:')) {
      if (state.phase !== 'chance' || !state.pendingChance) return { state, effects: [], status: 'active' };
      const pending = state.pendingChance;
      const position = Number(event.type.slice('stop-chance:'.length));
      const hit = Number.isFinite(position) && fishingChanceHit(pending.chance, position);
      const fish = pending.fishId
        ? state.config.fish.find((entry) => entry.id === pending.fishId)
        : undefined;

      if (pending.kind === 'bite') {
        if (hit) {
          return {
            state: {
              ...state,
              phase: 'fight',
              pendingChance: undefined,
              resolution: undefined,
              message: 'Подсечка удалась! Рыба у берега. Как будете вываживать?',
              log: [...state.log, 'ПОДСЕЧКА: УСПЕХ. Рыба на крючке.'],
              animation: { kind: 'fight', title: 'ВЫВАЖИВАНИЕ', detail: 'Рыба тянет леску. Выберите, как вываживать.' },
            },
            effects: [],
            status: 'active',
          };
        }
        const maxFatigue = state.config.maxFatigue ?? 5;
        const fatigue = Math.min(maxFatigue, state.fatigue + 1);
        return {
          state: {
            ...state,
            phase: 'escape',
            fishId: undefined,
            fatigue,
            pendingChance: undefined,
            resolution: undefined,
            message: 'Поклёвка сорвалась. Попробуйте ещё раз.',
            log: [...state.log, 'ПОДСЕЧКА: ПРОВАЛ. Рыба ушла.'],
            animation: { kind: 'escape', title: 'СХОД', detail: 'Рыба сорвалась с крючка.' },
          },
          effects: [
            { type: 'set_counter', id: 'fatigue', value: fatigue },
          ],
          status: 'active',
        };
      }

      // catch
      if (hit) {
        return {
          state: {
            ...state,
            caught: state.caught + 1,
            fatigue: Math.min(state.config.maxFatigue ?? 5, state.fatigue + 1),
            fishId: fish?.id ?? state.fishId,
            inventoryFish: fish && !state.inventoryFish.includes(fish.id)
              ? [...state.inventoryFish, fish.id]
              : state.inventoryFish,
            lastCatchMethod: 'rod',
            phase: 'result',
            pendingChance: undefined,
            resolution: undefined,
            message: fish ? `Вы поймали ${fish.label}.` : 'Вы поймали рыбу.',
            log: [...state.log, `ВЫВАЖИВАНИЕ: УСПЕХ. ${fish ? `УЛОВ: ${fish.label}.` : 'УЛОВ.'} Рыба в садке — продайте её в лавке.`],
            animation: { kind: 'fish', title: 'УЛОВ', detail: fish ? `${fish.label} на леске.` : 'Рыба на леске.' },
          },
          effects: [
            ...(fish ? [{ type: 'add_item' as const, id: fish.item, count: 1 }] : []),
            { type: 'set_counter', id: 'fatigue', value: Math.min(state.config.maxFatigue ?? 5, state.fatigue + 1) },
          ],
          status: 'active',
        };
      }
      const fatigue = Math.min(state.config.maxFatigue ?? 10, state.fatigue + 1);
      return {
        state: {
          ...state,
          phase: 'escape',
          fishId: undefined,
          fatigue,
          pendingChance: undefined,
          resolution: undefined,
          message: fish ? `${fish.label} сорвалась. Попробуйте снова.` : 'Рыба сорвалась. Попробуйте снова.',
          log: [...state.log, `ВЫВАЖИВАНИЕ: ПРОВАЛ. ${fish ? `СОРВАЛАСЬ: ${fish.label}.` : 'СОРВАЛАСЬ.'}`],
          animation: { kind: 'escape', title: 'СХОД', detail: 'Рыба сорвалась с крючка.' },
        },
        effects: [
          { type: 'set_counter', id: 'fatigue', value: fatigue },
        ],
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
      const net = event.type === 'net' && state.config.netItem && state.hasNet && (state.netUses ?? 0) > 0 && (ctx.items[state.config.netItem]?.count ?? 0) > 0;

      if (net) {
        const netUses = Math.max(0, (state.netUses ?? 1) - 1);
        const netBroke = netUses <= 0;
        return {
          state: {
            ...state,
            caught: state.caught + 1,
            fatigue: Math.min(state.config.maxFatigue ?? 5, state.fatigue + 1),
            inventoryFish: !state.inventoryFish.includes(fish.id)
              ? [...state.inventoryFish, fish.id]
              : state.inventoryFish,
            hasNet: !netBroke,
            netUses,
            lastCatchMethod: 'net',
            phase: 'result',
            pendingChance: undefined,
            resolution: undefined,
            message: netBroke
              ? `Вы поймали ${fish.label}. Подсака порвалась.`
              : `Вы поймали ${fish.label}. Подсака выдержала.`,
            log: [
              ...state.log,
              `ВЫВАЖИВАНИЕ: УСПЕХ. УЛОВ: ${fish.label}. Рыба в садке — продайте её в лавке.`,
              netBroke ? 'ПОДСАКА: порвалась.' : `ПОДСАКА: осталось ${netUses}.`,
            ],
            animation: { kind: 'net', title: 'САДОК', detail: `${fish.label} отправляется в садок.` },
          },
          effects: [
            { type: 'add_item', id: fish.item, count: 1 },
            { type: 'set_counter', id: 'fatigue', value: Math.min(state.config.maxFatigue ?? 5, state.fatigue + 1) },
            { type: 'set_counter', id: 'netDurability', value: netUses },
            ...(netBroke ? [{ type: 'add_item' as const, id: 'net', count: -1 }] : []),
          ],
          status: 'active',
        };
      }

      const baseCatchChance = event.type === 'pull'
        ? (state.config.catchChance ?? 0.55)
        : Math.max(0.05, (state.config.catchChance ?? 0.55) - 0.15);
      const time = Math.min(state.config.dayEnd ?? 1320, state.time + (state.config.fightMinutes ?? 15));
      const chance = Math.max(0.05, fatigueAdjustedChance(
        baseCatchChance,
        state.fatigue,
        state.config.maxFatigue ?? 5,
      ) * timeMultiplier(time, state.config));

      return {
        state: {
          ...state,
          time,
          phase: 'chance',
          pendingChance: { kind: 'catch', chance, label: 'ВЫВАЖИВАНИЕ', fishId: fish.id },
          resolution: undefined,
          message: `Рыба тянет леску. Время: ${formatTime(time)}.`,
          log: [...state.log, `ВЫВАЖИВАНИЕ: шкала пошла. Время: ${formatTime(time)}.`],
          animation: { kind: 'fight', title: 'ВЫВАЖИВАНИЕ', detail: 'Остановите маркер, чтобы подсечь и вытащить рыбу.' },
        },
        effects: [
          { type: 'set_counter', id: 'fishingTime', value: time },
        ],
        status: 'active',
      };
    }

    return { state, effects: [], status: finishStatus(state) };
  },
};
