import type {
  BrawlAbilityDef,
  BrawlParticipant,
  BrawlState,
  BrawlStatuses,
  BrawlVisual,
} from './types';
import type { PluginContext, PluginResult } from '../../plugin';
import type { CoreEffect } from '../../types';
import {
  abilityById,
  consumeItem,
  debuffTitle,
  itemAllowed,
  itemById,
  itemNeedsTarget,
  readInventory,
  resolveItemOutcome,
} from './config';
import {
  buildOrder,
  coinIndex,
  createParticipants,
  currentParticipant,
  getText,
  livingParticipants,
  makeCheck,
  participantById,
  rollCoins,
} from './state';
import { formatText } from './text';

function updateParticipant(
  state: BrawlState,
  id: string,
  patch: Partial<BrawlParticipant>,
): BrawlState {
  return {
    ...state,
    participants: state.participants.map((participant) => (
      participant.id === id ? { ...participant, ...patch } : participant
    )),
  };
}

function patchStatuses(
  statuses: BrawlStatuses,
  patch: BrawlStatuses,
): BrawlStatuses {
  return { ...statuses, ...patch };
}

function startRound(state: BrawlState, ctx: PluginContext | undefined): BrawlState {
  const order = buildOrder(state.participants, ctx);
  const text = getText(state.config);
  const names = order.map((id) => participantById(state, id)?.name ?? id);
  const log = names.length > 0
    ? [...state.log, formatText(text, 'orderLog', { order: names.join(' → ') })]
    : [...state.log];
  return {
    ...state,
    round: state.round + 1,
    order,
    turnIndex: 0,
    turnStarted: false,
    itemUsed: false,
    log,
  };
}

function nextTurn(state: BrawlState): BrawlState {
  return {
    ...state,
    turnIndex: state.turnIndex + 1,
    turnStarted: false,
    itemUsed: false,
    pause: undefined,
    pending: undefined,
  };
}

function finishBattle(
  state: BrawlState,
  result: 'win' | 'lose' | 'scene',
  sceneOverride?: string,
): BrawlState {
  if (state.finish || state.done) return state;
  const text = getText(state.config);
  const key = result === 'win' ? 'finishWin' : result === 'lose' ? 'finishLose' : 'finishScene';
  const scene = sceneOverride ?? (result === 'win' ? state.config.winScene : result === 'lose' ? state.config.loseScene : undefined);
  const log = [...state.log, formatText(text, key)];
  if (result === 'scene') {
    return { ...state, log, finish: undefined, done: 'scene', exitScene: scene };
  }
  return { ...state, log, finish: { result, ...(scene ? { scene } : {}) }, done: undefined, exitScene: undefined };
}

function checkBattleEnd(state: BrawlState): BrawlState {
  if (state.finish || state.done) return state;
  if (livingParticipants(state, 'enemies').length === 0) return finishBattle(state, 'win');
  if (livingParticipants(state, 'party').length === 0) return finishBattle(state, 'lose');
  return state;
}

function beginAbility(
  state: BrawlState,
  actorId: string,
  abilityId: string,
  targetId: string,
  ctx: PluginContext | undefined,
): BrawlState {
  const actor = participantById(state, actorId);
  const target = participantById(state, targetId);
  const ability: BrawlAbilityDef | undefined = abilityById(state.config, abilityId);
  if (!actor || !target || !ability || actor.hp <= 0 || target.hp <= 0) return state;

  const text = getText(state.config);
  const log = [...state.log, formatText(text, 'abilityUse', {
    actor: actor.name,
    ability: ability.title,
    target: target.name,
  })];
  const weak = Boolean(actor.statuses.weak);
  const damage = weak ? Math.max(1, ability.damage - 1) : ability.damage;
  if (weak) log.push(formatText(text, 'weakNote', { actor: actor.name, damage }));

  let hit = false;
  let check: BrawlState['lastCheck'];
  let targetVisual: BrawlVisual = target.visual;

  if (target.statuses.invisible) {
    log.push(formatText(text, 'blockLog', { target: target.name }));
    targetVisual = 'block';
  } else if (target.statuses.vulnerable) {
    log.push(formatText(text, 'vulnerableLog', { target: target.name }));
    hit = true;
  } else {
    const rolled = rollCoins(ctx, text);
    const label = `${actor.name} → ${target.name}`;
    check = makeCheck(label, rolled.heads);
    log.push(formatText(text, 'checkLog', {
      actor: actor.name,
      target: target.name,
      faces: rolled.faces.join(' + '),
      heads: rolled.heads,
      coins: 3,
      headsWord: formatText(text, 'headsWord'),
      result: check.success ? formatText(text, 'successWord') : formatText(text, 'failureWord'),
    }));
    hit = check.success;
    if (!hit) {
      log.push(formatText(text, 'blockLog', { target: target.name }));
      targetVisual = 'block';
    }
  }

  const targetHp = hit ? Math.max(0, target.hp - damage) : target.hp;
  let targetStatuses = { ...target.statuses };
  const afterLog: string[] = [];
  let targetVisualAfter: BrawlVisual = 'passive';

  if (hit) {
    afterLog.push(formatText(text, 'hitLog', { target: target.name, damage }));
    if (targetStatuses.invisible) targetStatuses = patchStatuses(targetStatuses, { invisible: false });
    if (targetStatuses.vulnerable) targetStatuses = patchStatuses(targetStatuses, { vulnerable: false });
    if (targetHp <= 0) {
      afterLog.push(formatText(text, 'defeatLog', { actor: target.name }));
      targetVisualAfter = 'death';
      targetStatuses = {};
    } else {
      targetStatuses = patchStatuses(targetStatuses, { [ability.debuff]: true });
      afterLog.push(formatText(text, 'debuffLog', {
        target: target.name,
        debuff: debuffTitle(state.config, ability.debuff),
      }));
    }
  } else if (targetStatuses.invisible) {
    targetStatuses = patchStatuses(targetStatuses, { invisible: false });
  }

  const actorStatuses = actor.statuses.weak
    ? patchStatuses(actor.statuses, { weak: false })
    : actor.statuses;

  let next = state;
  // Пока проигрывается анимация, HP и статусы не меняются: только позы.
  next = updateParticipant(next, target.id, { visual: targetVisual });
  next = updateParticipant(next, actor.id, { visual: 'attack' });
  next = {
    ...next,
    log,
    actionSeq: next.actionSeq + 1,
    lastCheck: check,
    lastActorId: actor.id,
    lastTargetId: target.id,
    pending: {
      actorId: actor.id,
      targetId: target.id,
      abilityId,
      damage,
      hit,
      targetHp,
      targetStatuses,
      targetVisual: targetVisualAfter,
      actorStatuses,
      afterLog,
    },
    pause: 'action',
  };
  return next;
}

/** Применить результат атаки после того, как проигралась анимация. */
function commitAbility(state: BrawlState): BrawlState {
  const pending = state.pending;
  if (!pending) return { ...state, pause: undefined };
  let next = state;
  next = updateParticipant(next, pending.targetId, {
    hp: pending.targetHp,
    statuses: pending.targetStatuses,
    visual: pending.targetVisual,
  });
  next = updateParticipant(next, pending.actorId, {
    statuses: pending.actorStatuses,
    visual: 'passive',
  });
  next = {
    ...next,
    participants: next.participants.map((participant) => (
      participant.id === pending.actorId || participant.id === pending.targetId
        ? participant
        : participant.visual === 'death' ? participant : { ...participant, visual: 'passive' as const }
    )),
    log: [...next.log, ...pending.afterLog],
    pending: undefined,
    pause: undefined,
  };
  return checkBattleEnd(next);
}

function pickLowestHp(participants: readonly BrawlParticipant[], ctx: PluginContext | undefined): BrawlParticipant | undefined {
  if (participants.length === 0) return undefined;
  const minHp = Math.min(...participants.map((participant) => participant.hp));
  const candidates = participants.filter((participant) => participant.hp === minHp);
  return candidates[coinIndex(ctx, candidates.length)];
}

function beginAiTurn(state: BrawlState, ctx: PluginContext | undefined): BrawlState {
  const actor = currentParticipant(state);
  if (!actor || actor.side !== 'enemies' || actor.hp <= 0) return state;
  const abilityId = actor.abilities[coinIndex(ctx, actor.abilities.length)];
  if (!abilityId) return state;
  const target = pickLowestHp(livingParticipants(state, 'party'), ctx);
  if (!target) return checkBattleEnd(state);
  return beginAbility(state, actor.id, abilityId, target.id, ctx);
}

function advanceToPlayable(state: BrawlState, ctx: PluginContext | undefined): BrawlState {
  let next = state;
  let guard = 0;
  while (!next.finish && !next.done && !next.pause && guard < 1000) {
    guard += 1;
    if (next.turnIndex >= next.order.length) {
      next = startRound(next, ctx);
      continue;
    }
    const actorBefore = currentParticipant(next);
    if (!actorBefore || actorBefore.hp <= 0) {
      next = nextTurn(next);
      continue;
    }
    if (!next.turnStarted) {
      const text = getText(next.config);
      let log = [...next.log];
      log.push(formatText(text, 'turnStart', { actor: actorBefore.name }));
      next = updateParticipant(next, actorBefore.id, { visual: 'passive' });
      next = { ...next, turnStarted: true, itemUsed: false, log };

      const startedActor = participantById(next, actorBefore.id);
      if (!startedActor || startedActor.hp <= 0) continue;
      if (startedActor.statuses.bleed) {
        const hp = Math.max(0, startedActor.hp - 1);
        const statuses = patchStatuses(startedActor.statuses, { bleed: false });
        next = updateParticipant(next, startedActor.id, {
          hp,
          statuses,
          visual: hp <= 0 ? 'death' : 'passive',
        });
        next = { ...next, log: [...next.log, formatText(text, 'bleedLog', { actor: startedActor.name })] };
        if (hp <= 0) {
          next = { ...next, log: [...next.log, formatText(text, 'defeatLog', { actor: startedActor.name })] };
        }
        next = checkBattleEnd(next);
        if (next.finish || next.done) break;
        if (hp <= 0) {
          next = nextTurn(next);
          continue;
        }
      }
      const afterBleed = participantById(next, actorBefore.id);
      if (afterBleed?.statuses.stun) {
        next = updateParticipant(next, actorBefore.id, {
          statuses: patchStatuses(afterBleed.statuses, { stun: false }),
        });
        next = { ...next, log: [...next.log, formatText(text, 'stunSkipLog', { actor: afterBleed.name })] };
        next = nextTurn(next);
        continue;
      }
    }

    const actor = currentParticipant(next);
    if (!actor || actor.hp <= 0) {
      next = nextTurn(next);
      continue;
    }
    if (actor.side === 'enemies') {
      next = beginAiTurn(next, ctx);
      break;
    }
    return next;
  }
  return next;
}

export function createInitialState(config: BrawlState['config'], ctx: PluginContext | undefined): BrawlState {
  let state: BrawlState = {
    config,
    round: 0,
    participants: createParticipants(config, ctx),
    order: [],
    turnIndex: 0,
    turnStarted: false,
    itemUsed: false,
    items: readInventory(config, ctx),
    log: [],
    actionSeq: 0,
  };
  state = startRound(state, ctx);
  return advanceToPlayable(state, ctx);
}

function resolveItem(
  state: BrawlState,
  itemId: string,
  targetId: string | undefined,
  _ctx: PluginContext | undefined,
): { state: BrawlState; effects: CoreEffect[] } {
  const actor = currentParticipant(state);
  const item = itemById(state.config, itemId);
  if (
    !actor
    || actor.side !== 'party'
    || actor.hp <= 0
    || state.itemUsed
    || state.config.allowItems !== true
    || !item
    || !itemAllowed(state.config, itemId)
    || (state.items[itemId] ?? 0) <= 0
  ) {
    return { state, effects: [] };
  }

  const text = getText(state.config);
  const target = participantById(state, targetId);
  const needsTarget = item.kind === 'smoke'
    || item.kind === 'sleep'
    ? itemNeedsTarget(state.config, item)
    : false;
  if (needsTarget && (!target || target.side !== 'enemies' || target.hp <= 0)) {
    return { state, effects: [] };
  }

  const consumed = consumeItem(item, state.items);
  let next = { ...state, items: consumed.items, itemUsed: true, actionSeq: state.actionSeq + 1 };
  const effects = [...consumed.effects];
  const log = [...next.log, item.useText ?? formatText(text, 'itemUse', {
    actor: actor.name,
    item: item.title,
  })];

  if (item.kind === 'smoke' || item.kind === 'sleep') {
    const outcome = resolveItemOutcome(state.config, item, text, target?.name);
    if (target) log.push(formatText(text, 'itemTarget', { target: target.name }));
    log.push(outcome.message ?? formatText(text, 'itemFailDefault'));
    next = {
      ...next,
      log,
      lastActorId: actor.id,
      lastTargetId: target?.id,
      lastCheck: next.lastCheck,
    };
    if (outcome.result === 'stun' && target) {
      next = updateParticipant(next, target.id, {
        statuses: patchStatuses(target.statuses, { stun: true }),
      });
      next = { ...next, log };
    } else if (outcome.result === 'win') {
      next = { ...next, log };
      next = finishBattle(next, 'win');
    } else if (outcome.result === 'lose') {
      next = { ...next, log };
      next = finishBattle(next, 'lose');
    } else if (outcome.result === 'scene' && outcome.scene) {
      next = { ...next, log };
      next = finishBattle(next, 'scene', outcome.scene);
    }
    next = checkBattleEnd(next);
    return { state: next, effects };
  }

  if (item.kind === 'belt') {
    const cleared: BrawlStatuses = {
      bleed: false,
      stun: false,
      weak: false,
      vulnerable: false,
      invisible: true,
    };
    next = updateParticipant(next, actor.id, {
      statuses: cleared,
      visual: 'passive',
    });
    next = {
      ...next,
      log: [...log, formatText(text, 'itemBeltLog')],
      lastActorId: actor.id,
      lastCheck: next.lastCheck,
    };
    next = checkBattleEnd(next);
    return { state: next, effects };
  }

  if (item.kind === 'heal') {
    const healed = Math.min(item.heal ?? 1, actor.maxHp - actor.hp);
    const hp = Math.min(actor.maxHp, actor.hp + (item.heal ?? 1));
    next = updateParticipant(next, actor.id, { hp, visual: 'passive' });
    next = {
      ...next,
      log: [...log, formatText(text, 'itemHealLog', { actor: actor.name, healed })],
      lastActorId: actor.id,
      lastCheck: next.lastCheck,
    };
    next = checkBattleEnd(next);
    return { state: next, effects };
  }

  next = { ...next, log };
  return { state: next, effects };
}

export function reduceBrawl(
  state: BrawlState,
  event: { type: string },
  ctx: PluginContext | undefined,
): PluginResult<BrawlState> {
  if (state.done) {
    const scene = state.exitScene;
    return {
      state,
      effects: scene ? [{ type: 'goto', scene }] : [],
      status: 'completed',
      outcome: { result: state.done, ...(scene ? { scene } : {}) },
    };
  }

  if (state.finish) {
    if (event.type !== 'finish') return { state, effects: [], status: 'active' };
    const finish = state.finish;
    const next: BrawlState = {
      ...state,
      finish: undefined,
      done: finish.result,
      exitScene: finish.scene,
    };
    return {
      state: next,
      effects: finish.scene ? [{ type: 'goto', scene: finish.scene }] : [],
      status: 'completed',
      outcome: { result: finish.result, ...(finish.scene ? { scene: finish.scene } : {}) },
    };
  }

  if (state.pause === 'action') {
    if (event.type !== 'continue') return { state, effects: [], status: 'active' };
    let next = state.pending ? commitAbility(state) : { ...state, pause: undefined };
    if (next.finish || next.done) {
      if (next.done) {
        const scene = next.exitScene;
        return {
          state: next,
          effects: scene ? [{ type: 'goto', scene }] : [],
          status: 'completed',
          outcome: { result: next.done, ...(scene ? { scene } : {}) },
        };
      }
      return { state: next, effects: [], status: 'active' };
    }
    next = nextTurn(next);
    next = advanceToPlayable(next, ctx);
    if (next.done) {
      const scene = next.exitScene;
      return {
        state: next,
        effects: scene ? [{ type: 'goto', scene }] : [],
        status: 'completed',
        outcome: { result: next.done, ...(scene ? { scene } : {}) },
      };
    }
    return { state: next, effects: [], status: 'active' };
  }

  const actor = currentParticipant(state);
  if (!actor || actor.side !== 'party') return { state, effects: [], status: 'active' };

  const parts = event.type.split('|');
  const kind = parts[0];
  let next = state;
  const effects: CoreEffect[] = [];

  if (kind === 'ability' && actor.hp > 0) {
    const abilityId = parts[1];
    const targetId = parts[2];
    const target = participantById(state, targetId);
    if (!abilityId || !actor.abilities.includes(abilityId) || !target || target.side !== 'enemies' || target.hp <= 0) {
      return { state, effects: [], status: 'active' };
    }
    next = beginAbility(state, actor.id, abilityId, target.id, ctx);
  } else if (kind === 'item') {
    const itemId = parts[1];
    const targetId = parts[2];
    if (!itemId) return { state, effects: [], status: 'active' };
    const item = resolveItem(state, itemId, targetId, ctx);
    next = item.state;
    effects.push(...item.effects);
  } else {
    return { state, effects: [], status: 'active' };
  }

  if (next.done) {
    const scene = next.exitScene;
    return {
      state: next,
      effects: [...effects, ...(scene ? [{ type: 'goto' as const, scene }] : [])],
      status: 'completed',
      outcome: { result: next.done, ...(scene ? { scene } : {}) },
    };
  }

  return { state: next, effects, status: 'active' };
}
