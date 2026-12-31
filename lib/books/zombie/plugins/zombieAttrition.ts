import { rollFormula } from '../../../rng';
import { CORE_TIMING } from '../../../core/timing';
import type { MechanicPlugin, PluginResult } from '../../../core/plugin';
import zombieAttritionSchema from './zombie-attrition.schema.json';
import type { CoreEffect } from '../../../core/types';
import type { CoreActivityAction, CoreCombatNode, CoreViewModel } from '../../../core/view';

export type ZombieAttritionChoice = {
  label: string;
  to: string;
};

export type ZombieAttritionConfig = {
  formula: string;
  count?: number;
  counter?: string;
  encounterId?: string;
  consume?: string;
  next?: string;
  empty?: string;
  animation?: 'grenade' | 'browning' | 'damage';
  choices?: ZombieAttritionChoice[];
  /** автоматически запускать бросок при входе */
  autoStart?: boolean;
};

export type ZombieAttritionState = {
  config: ZombieAttritionConfig;
  count: number;
  phase: 'ready' | 'rolling' | 'animation' | 'result';
  result?: { total: number; text: string; faces: number[] };
  hasItem: boolean;
  log: string[];
  grenades?: number;
};

function prebattleFrames(kind?: string): string[] {
  if (kind === 'grenade') {
    return [
      ...[1, 2, 3, 4, 5].map((n) => `assets/effects/grenade/throw/grenade-0${n}.webp`),
      ...[1, 2, 3, 4, 5].map((n) => `assets/effects/grenade/explosion/explosion-0${n}.webp`),
    ];
  }
  if (kind === 'browning') {
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `assets/effects/browning/machinegun-${String(n).padStart(2, '0')}.webp`);
  }
  return [];
}

export const zombieAttritionPlugin: MechanicPlugin<ZombieAttritionState, ZombieAttritionConfig> = {
  configSchema: zombieAttritionSchema,
  manifest: {
    id: 'zombie-attrition',
    version: '1.0.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'combat',
    capabilities: ['assets', 'audio'],
  },

  validate(config) {
    return config.formula ? [] : ['formula is required'];
  },

  createState(config, ctx) {
    return {
      config,
      count: config.encounterId
        ? ctx.encounters[config.encounterId]?.count ?? config.count ?? 0
        : config.counter
          ? ctx.counters[config.counter] ?? config.count ?? 0
          : config.count ?? 0,
      phase: 'ready',
      hasItem: !config.consume || (ctx.items[config.consume]?.count ?? 0) > 0,
      grenades: config.consume ? (ctx.items[config.consume]?.count ?? 0) : 0,
      log: [],
    };
  },

  migrate(state: unknown): ZombieAttritionState {
    const old = (state ?? {}) as Partial<ZombieAttritionState>;
    const config = (old.config ?? { formula: '1d6' }) as ZombieAttritionConfig;
    return {
      config,
      count: old.count ?? config.count ?? 0,
      phase: old.phase ?? 'ready',
      hasItem: old.hasItem ?? true,
      grenades: old.grenades ?? (old.hasItem ? 1 : 0),
      log: old.log ?? [],
      ...(old.result ? { result: old.result } : {}),
    };
  },

  view(state): CoreViewModel {
    const frames = prebattleFrames(state.config.animation);
    const isBrowning = state.config.animation === 'browning';
    const effectLabel = isBrowning ? 'БРАУНИНГ' : 'ГРАНАТА';
    const actions: CoreActivityAction[] = state.phase === 'ready'
      ? [
          ...(state.hasItem ? [{ id: 'start', label: state.config.consume ? 'A. БРОСИТЬ ГРАНАТУ' : 'A. ПРИМЕНИТЬ ЭФФЕКТ', tone: 'primary' as const }] : []),
          ...((state.config.choices ?? []).map((choice, index) => ({ id: `go:${index}`, label: choice.label, tone: 'secondary' as const }))),
        ]
      : state.phase === 'result'
        ? [
            ...((state.config.choices ?? []).map((choice, index) => ({ id: `go:${index}`, label: choice.label, tone: 'secondary' as const }))),
            ...(!state.config.choices?.length ? [{ id: 'finish', label: 'A. ПРОДОЛЖИТЬ', tone: 'primary' as const }] : []),
          ]
        : [];
    const phase: CoreCombatNode['phase'] = state.phase === 'rolling'
      ? 'rolling'
      : state.phase === 'animation'
        ? 'enemy'
        : state.phase === 'result'
          ? (state.count <= 0 ? 'victory' : 'fight')
          : 'fight';
    const node: CoreCombatNode = {
      type: 'combat',
      id: 'combat-attrition',
      prebattle: true,
      phase,
      round: 1,
      stamina: 20,
      maxStamina: 20,
      enemy: {
        name: 'ЗОМБИ',
        count: state.count,
        initialCount: state.config.count ?? state.count,
      },
      weapons: [{
        id: state.config.animation ?? 'grenade',
        title: effectLabel,
        damage: state.config.formula,
        ...(isBrowning ? { icon: 'assets/weapons/submachine.webp' } : { icon: 'assets/items/grenade.webp' }),
      }],
      playerWeapon: effectLabel,
      selectedWeaponId: state.config.animation ?? 'grenade',
      enemyAsset: 'assets/zombies/zombies.json',
      ...(frames.length ? { effectFrames: frames, effectLabel } : {}),
      ...(state.phase === 'rolling' && state.result ? {
        lastRoll: {
          faces: state.result.faces,
          total: state.result.total,
          label: 'УРОН',
          formula: state.config.formula,
        },
      } : {}),
      ...(frames.length ? {
        playerSound: {
          id: `attrition-sound-${state.phase}`,
          src: `assets/sounds/effects/${isBrowning ? 'machinegun' : 'grenade-throw'}.mp3`,
        },
      } : {}),
      log: state.log,
      ...(actions.length ? { actions } : {}),
      ...(state.phase === 'ready' && state.config.autoStart && state.hasItem
        ? { autoAction: 'start', autoDelay: 450 }
        : state.phase === 'rolling'
          ? { autoAction: 'animate', autoDelay: CORE_TIMING.roll + CORE_TIMING.resultHold + 250 }
          : state.phase === 'animation'
            ? { autoAction: 'resolve', autoDelay: 3200 }
            : {}),
    };
    return { title: 'ПЕРЕД БОЕМ', presentation: 'combat', body: [node] };
  },

  reduce(state, event, ctx): PluginResult<ZombieAttritionState> {
    if (state.phase === 'ready' && event.type === 'start') {
      if (state.config.consume && !state.hasItem) return { state, effects: [], status: 'active' };
      const rolled = rollFormula(state.config.formula, ctx.rng);
      return {
        state: {
          ...state,
          phase: 'rolling',
          result: { total: rolled.total, text: rolled.text, faces: rolled.rolls },
        },
        effects: [],
        status: 'active',
      };
    }

    if (state.phase === 'ready' && event.type.startsWith('go:')) {
      const index = Number(event.type.slice(3));
      const choice = state.config.choices?.[index];
      if (!choice) return { state, effects: [], status: 'active' };
      return {
        state,
        effects: [{ type: 'goto', scene: choice.to }],
        status: 'completed',
      };
    }

    if (state.phase === 'rolling' && event.type === 'animate') {
      return { state: { ...state, phase: 'animation' }, effects: [], status: 'active' };
    }

    if (state.phase === 'animation' && event.type === 'resolve') {
      const rolled = state.result ?? rollFormula(state.config.formula, ctx.rng);
      const faces = 'faces' in rolled ? rolled.faces : rolled.rolls;
      const count = Math.max(0, state.count - rolled.total);
      const killed = Math.max(0, state.count - count);
      const effects: CoreEffect[] = [
        ...(killed ? [{ type: 'add_counter' as const, id: 'zombiesKilled', delta: killed }] : []),
        { type: 'log', text: `ДО БОЯ: ${rolled.text} → осталось ${count}.` },
        ...(state.config.counter ? [{ type: 'set_counter' as const, id: state.config.counter, value: count }] : []),
        ...(state.config.encounterId ? [{ type: 'set_encounter' as const, id: state.config.encounterId, count }] : []),
      ];
      const choices = state.config.choices ?? [];
      if (!choices.length) {
        return {
          state: { ...state, count, phase: 'result', result: { total: rolled.total, text: rolled.text, faces }, hasItem: false, grenades: Math.max(0, (state.grenades ?? 0) - (state.config.consume ? 1 : 0)), log: [...state.log, ...effects.filter((e) => e.type === 'log').map((e) => e.text)] },
          effects,
          status: 'active',
          outcome: { count },
        };
      }
      return {
        state: { ...state, count, phase: 'result', result: { total: rolled.total, text: rolled.text, faces }, hasItem: false, log: [...state.log, ...effects.filter((e) => e.type === 'log').map((e) => e.text)] },
        effects,
        status: 'active',
      };
    }

    if (state.phase === 'result' && event.type.startsWith('go:')) {
      const index = Number(event.type.slice(3));
      const choice = state.config.choices?.[index];
      if (!choice) return { state, effects: [], status: 'active' };
      return {
        state,
        effects: [
          ...(state.config.consume ? [{ type: 'add_item' as const, id: state.config.consume, count: -1 }] : []),
          { type: 'goto', scene: choice.to },
        ],
        status: 'completed',
      };
    }

    if (state.phase === 'result' && event.type === 'finish') {
      const target = state.count <= 0 ? state.config.empty ?? state.config.next : state.config.next;
      return {
        state,
        effects: [
          ...(state.config.consume ? [{ type: 'add_item' as const, id: state.config.consume, count: -1 }] : []),
          ...(target ? [{ type: 'goto' as const, scene: target }] : []),
        ],
        status: target ? 'completed' : 'active',
      };
    }

    return { state, effects: [], status: 'active' };
  },
};
