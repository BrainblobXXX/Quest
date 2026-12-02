import { rollFormula } from '../../rng';
import { CORE_TIMING } from '../timing';
import type { MechanicPlugin, PluginResult } from '../plugin';
import type { CoreEffect } from '../types';
import type { CoreViewNode, CoreViewModel } from '../view';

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
      ...[1, 2, 3, 4, 5].map((n) => `assets/effects/grenade/throw/grenade-0${n}.png`),
      ...[1, 2, 3, 4, 5].map((n) => `assets/effects/grenade/explosion/explosion-0${n}.png`),
    ];
  }
  if (kind === 'browning') {
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `assets/effects/browning/machinegun-${String(n).padStart(2, '0')}.png`);
  }
  return [];
}

export const zombieAttritionPlugin: MechanicPlugin<ZombieAttritionState, ZombieAttritionConfig> = {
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
    const actions = state.phase === 'ready'
      ? [
          ...(state.hasItem ? [{ id: 'start', label: state.config.consume ? 'БРОСИТЬ ГРАНАТУ' : 'ПРИМЕНИТЬ ЭФФЕКТ', tone: 'primary' as const }] : []),
          ...((state.config.choices ?? []).map((choice, index) => ({ id: `go:${index}`, label: choice.label, tone: 'secondary' as const }))),
        ]
      : state.phase === 'result'
        ? [
            ...((state.config.choices ?? []).map((choice, index) => ({ id: `go:${index}`, label: choice.label, tone: 'secondary' as const }))),
            ...(!state.config.choices?.length ? [{ id: 'finish', label: 'ПРОДОЛЖИТЬ', tone: 'primary' as const }] : []),
          ]
        : [];
    const body: CoreViewNode[] = [];
    body.push({
      type: 'activity',
      presentation: 'generic',
      layout: {
        status: [
          { label: 'ЗОМБИ', value: state.count },
          ...(state.config.consume ? [{ label: 'ГРАНАТЫ', value: state.grenades ?? 0 }] : []),
        ],
        log: state.log.slice(-3),
        ...(state.result && state.phase === 'rolling' ? {
          dice: {
            faces: state.result.faces,
            total: state.result.total,
            formula: state.config.formula,
            label: 'УРОН',
            actor: 'player' as const,
          },
        } : {}),
        stage: {
          kind: state.config.animation ?? 'grenade',
          showPrimary: state.phase === 'ready' || state.phase === 'animation',
          title: state.config.animation === 'grenade' ? 'ГРАНАТА' : 'ЭФФЕКТ',
          frames,
          animate: state.phase === 'animation',
          loop: false,
          secondary: {
            asset: 'assets/zombies/zombies.json',
            state: state.phase === 'result' && state.count <= 0 ? 'death' : 'passive',
            loop: false,
            label: 'ЗОМБИ',
            count: state.count,
          },
        },
        actions,
      },
    });
    if (state.phase === 'ready' && state.config.autoStart && state.hasItem) body.push({ type: 'auto', action: 'start', delayMs: 450 });
    if (state.phase === 'rolling') body.push({ type: 'auto', action: 'animate', delayMs: CORE_TIMING.roll + CORE_TIMING.resultHold });
    if (state.phase === 'result' && !(state.config.choices?.length) && (state.config.next || state.config.empty || state.count <= 0)) {
      // Даём игроку увидеть обновлённую плашку зомби перед переходом.
      body.push({ type: 'auto', action: 'finish', delayMs: 500 });
    }
    if (state.phase === 'animation') {
      if (state.config.animation === 'grenade' || state.config.animation === 'browning') {
        body.push({
          type: 'sound',
          id: `attrition-sound-${state.phase}`,
          src: `assets/sounds/effects/${state.config.animation === 'browning' ? 'machinegun' : 'grenade-throw'}.mp3`,
          volume: state.config.animation === 'browning' ? 0.5 : 0.65,
        });
      }
      body.push({ type: 'auto', action: 'resolve', delayMs: 2200 });
    }
    return { title: 'СТОЛКНОВЕНИЕ', presentation: 'generic', body };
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
        ...(state.config.consume ? [{ type: 'add_item' as const, id: state.config.consume, count: -1 }] : []),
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
        effects: [{ type: 'goto', scene: choice.to }],
        status: 'completed',
      };
    }

    if (state.phase === 'result' && event.type === 'finish') {
      const target = state.count <= 0 ? state.config.empty ?? state.config.next : state.config.next;
      return {
        state,
        effects: target ? [{ type: 'goto', scene: target }] : [],
        status: target ? 'completed' : 'active',
      };
    }

    return { state, effects: [], status: 'active' };
  },
};
