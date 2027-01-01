import type { CoreEffect, CoreItemDef, CoreState } from './types';
import { evaluateCondition } from './conditions';
import { rollFormula, type Rng } from '../rng';
import { CoreStoryError } from './story';

function actorIndex(state: CoreState, actor?: string): number {
  if (!actor || actor === 'player' || actor === state.player.id) return -1;
  return state.party.findIndex((member) => member.id === actor);
}

function withActor(
  state: CoreState,
  actor: string | undefined,
  update: (actorState: CoreState['player']) => CoreState['player'],
): CoreState {
  const index = actorIndex(state, actor);
  if (index < 0) {
    // Неизвестный actor не должен молча менять игрока.
    if (actor && actor !== 'player' && actor !== state.player.id) return state;
    return { ...state, player: update(state.player) };
  }
  const party = state.party.map((member, i) => (i === index ? update(member) : member));
  return { ...state, party };
}

function damageScore(formula: string | undefined): number {
  if (!formula) return 0;
  const match = /^(\d+)d(\d+)([+-]\d+)?$/i.exec(formula.trim());
  if (!match) return 0;
  return Math.max(1, Number(match[1])) * ((Math.max(1, Number(match[2])) + 1) / 2) + Number(match[3] ?? 0);
}

/** Применить один эффект. Функция чистая: возвращает новое состояние. */
export function applyEffect(state: CoreState, effect: CoreEffect, items?: Readonly<Record<string, CoreItemDef>>, rng: Rng = Math.random): CoreState {
  switch (effect.type) {
    case 'set_counter':
      return withActor(state, effect.actor, (actor) => ({
        ...actor,
        counters: { ...actor.counters, [effect.id]: effect.value },
      }));

    case 'add_counter':
      return withActor(state, effect.actor, (actor) => ({
        ...actor,
        counters: {
          ...actor.counters,
          [effect.id]: Math.max(
            effect.min ?? -Infinity,
            Math.min(effect.max ?? Infinity, (actor.counters[effect.id] ?? 0) + effect.delta),
          ),
        },
      }));

    case 'subtract_counter':
      return withActor(state, effect.actor, (actor) => ({
        ...actor,
        counters: {
          ...actor.counters,
          [effect.id]: Math.max(0, (actor.counters[effect.id] ?? 0) - Math.max(0, actor.counters[effect.source] ?? 0)),
        },
      }));

    case 'roll_counter': {
      const rolled = rollFormula(effect.formula, rng);
      return withActor(state, effect.actor, (actor) => ({
        ...actor,
        counters: {
          ...actor.counters,
          [effect.id]: Math.max(0, (actor.counters[effect.id] ?? 0) + (effect.mode === 'subtract' ? -rolled.total : rolled.total)),
        },
      }));
    }

    case 'random_counter': {
      const min = Math.min(effect.min, effect.max);
      const max = Math.max(effect.min, effect.max);
      // Защита от rng()===1: не выходим за max.
      const sample = Math.max(0, Math.min(rng(), 1 - Number.EPSILON));
      const value = min + Math.floor(sample * (max - min + 1));
      return withActor(state, effect.actor, (actor) => ({
        ...actor,
        counters: { ...actor.counters, [effect.id]: value },
      }));
    }

    case 'keep_items':
      return withActor(state, effect.actor, (actor) => {
        const items: typeof actor.items = {};
        for (const id of effect.ids) {
          const item = actor.items[id];
          if (!item || item.count <= 0) continue;
          const cap = effect.max?.[id];
          const count = cap === undefined ? item.count : Math.min(item.count, cap);
          if (count > 0) items[id] = { ...item, count };
        }
        return { ...actor, items };
      });

    case 'drop_best_weapon': {
      let best: string | null = null;
      let bestScore = -1;
      for (const [id, item] of Object.entries(state.player.items)) {
        if (item.count <= 0 || !items?.[id]?.damage) continue;
        const score = damageScore(items[id].damage);
        if (score > bestScore) {
          bestScore = score;
          best = id;
        }
      }
      if (!best) return state;
      return withActor(state, undefined, (actor) => {
        const inventory = { ...actor.items };
        delete inventory[best as string];
        return { ...actor, items: inventory };
      });
    }

    case 'set_item':
      return withActor(state, effect.actor, (actor) => {
        const items = { ...actor.items };
        if (effect.count <= 0) delete items[effect.id];
        else items[effect.id] = { ...items[effect.id], count: effect.count };
        return { ...actor, items };
      });

    case 'add_item':
      return withActor(state, effect.actor, (actor) => {
        const current = actor.items[effect.id]?.count ?? 0;
        const next = current + effect.count;
        const items = { ...actor.items };
        if (next <= 0) delete items[effect.id];
        else items[effect.id] = { ...items[effect.id], count: next };
        return { ...actor, items };
      });

    case 'set_encounter':
    case 'add_encounter': {
      const current = state.encounters?.[effect.id];
      if (!current) return state;
      const delta = effect.type === 'set_encounter' ? effect.count - current.count : effect.delta;
      if (delta === 0) return state;
      const count = Math.max(0, current.count + delta);
      return {
        ...state,
        encounters: {
          ...(state.encounters ?? {}),
          [effect.id]: {
            ...current,
            count,
            history: [...current.history, { scene: state.scene, delta, count }],
          },
        },
      };
    }

    case 'set_flag':
      return { ...state, flags: { ...state.flags, [effect.id]: effect.value } };

    case 'add_clue':
      return state.clues.includes(effect.id)
        ? state
        : { ...state, clues: [...state.clues, effect.id] };

    case 'remove_clue':
      return { ...state, clues: state.clues.filter((id) => id !== effect.id) };

    case 'quest': {
      const previous = state.quests[effect.id];
      return {
        ...state,
        quests: {
          ...state.quests,
          [effect.id]: {
            status: effect.status ?? previous?.status ?? 'active',
            ...(effect.step ?? previous?.step ? { step: effect.step ?? previous?.step } : {}),
          },
        },
      };
    }

    case 'time':
      return {
        ...state,
        time: {
          ...state.time,
          day: state.time.day + (effect.days ?? 0),
          turn: state.time.turn + (effect.turns ?? 0),
          ...(state.time.seconds !== undefined || effect.seconds !== undefined
            ? { seconds: (state.time.seconds ?? 0) + (effect.seconds ?? 0) }
            : {}),
        },
      };

    case 'log':
      return { ...state, log: [...state.log, effect.text] };

    case 'goto':
      return { ...state, scene: effect.scene };

    case 'remember_scene':
      return { ...state, memory: { ...(state.memory ?? {}), [effect.id]: state.scene } };

    case 'learn_code': {
      const known = state.knownCodes ?? [];
      return known.includes(effect.id) ? state : { ...state, knownCodes: [...known, effect.id] };
    }

    case 'status':
      return { ...state, status: effect.status };

    default:
      throw new CoreStoryError('E_EFFECT_TYPE', `unknown effect type: ${(effect as { type: string }).type}`);
  }
}

export function applyEffects(state: CoreState, effects: readonly CoreEffect[] | undefined, items?: Readonly<Record<string, CoreItemDef>>, rng: Rng = Math.random): CoreState {
  return (effects ?? []).reduce((current, effect) => {
    if (effect.if && !evaluateCondition(current, effect.if)) return current;
    return applyEffect(current, effect, items, rng);
  }, state);
}
