import type {
  CoreActorState,
  CoreCondition,
  CoreOp,
  CoreState,
} from './types';

function actorOf(state: CoreState, actor?: string): CoreActorState | undefined {
  if (!actor || actor === 'player' || actor === state.player.id) return state.player;
  return state.party.find((member) => member.id === actor);
}

export function compare(left: number, op: CoreOp, right: number): boolean {
  switch (op) {
    case '=': return left === right;
    case '!=': return left !== right;
    case '<': return left < right;
    case '<=': return left <= right;
    case '>': return left > right;
    case '>=': return left >= right;
  }
}

export function evaluateCondition(state: CoreState, condition: CoreCondition | undefined): boolean {
  if (!condition) return true;

  if ('always' in condition) return condition.always;
  if ('not' in condition) return !evaluateCondition(state, condition.not);
  if ('all' in condition) return condition.all.every((item) => evaluateCondition(state, item));
  if ('any' in condition) return condition.any.some((item) => evaluateCondition(state, item));

  if ('counter' in condition) {
    const actor = actorOf(state, condition.counter.actor);
    if (!actor) return false;
    return compare(actor.counters[condition.counter.id] ?? 0, condition.counter.op, condition.counter.value);
  }

  if ('item' in condition) {
    const actor = actorOf(state, condition.item.actor);
    if (!actor) return false;
    return (actor.items[condition.item.id]?.count ?? 0) >= (condition.item.min ?? 1);
  }

  if ('flag' in condition) {
    if (!(condition.flag.id in state.flags)) {
      return condition.flag.equals === undefined ? false : state.flags[condition.flag.id] === condition.flag.equals;
    }
    return condition.flag.equals === undefined
      ? Boolean(state.flags[condition.flag.id])
      : state.flags[condition.flag.id] === condition.flag.equals;
  }

  if ('clue' in condition) return state.clues.includes(condition.clue);
  if ('quest' in condition) {
    const quest = state.quests[condition.quest.id];
    return Boolean(quest && (!condition.quest.status || quest.status === condition.quest.status));
  }
  if ('visited' in condition) return state.visited.includes(condition.visited);
  if ('scene' in condition) return state.scene === condition.scene;
  if ('time' in condition) return compare(state.time[condition.time.field] ?? 0, condition.time.op, condition.time.value);

  return false;
}
