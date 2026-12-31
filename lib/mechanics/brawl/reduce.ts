import type {
  BrawlAbilityDef,
  BrawlItemDef,
  BrawlParticipant,
  BrawlState,
  BrawlStatuses,
  BrawlVisual,
} from './types';
import type { PluginContext, PluginResult } from '../../core/plugin';
import type { CoreEffect } from '../../core/types';
import {
  abilityById,
  consumeItem,
  debuffTitle,
  itemAllowed,
  itemById,
  itemNeedsTarget,
  readInventory,
  readItemCharges,
  resolveItemOutcome,
} from './config';
import {
  buildOrder,
  coinIndex,
  createParticipants,
  currentParticipant,
  getText,
  isPlayerControlled,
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

const STUN_RESIST_CHANCE = 0.75;

/** Проверка 75%-ного сопротивления стану после оглушения. */
function stunResisted(statuses: BrawlStatuses, ctx: PluginContext | undefined): boolean {
  if (!statuses.stunResist) return false;
  const rng = ctx?.rng ?? Math.random;
  return rng() < STUN_RESIST_CHANCE;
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

function resolveAttackOutcome(
  state: BrawlState,
  text: Record<string, string>,
  ctx: PluginContext | undefined,
  ability: BrawlAbilityDef,
  target: BrawlParticipant,
  damage: number,
  hit: boolean,
): { targetHp: number; targetStatuses: BrawlStatuses; targetVisual: BrawlVisual; afterLog: string[] } {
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
    } else if (ability.debuff) {
      if (ability.debuff === 'stun' && !targetStatuses.stun && stunResisted(targetStatuses, ctx)) {
        targetStatuses = patchStatuses(targetStatuses, { stunResist: false });
        afterLog.push(formatText(text, 'stunResistLog', { target: target.name }));
      } else {
        targetStatuses = patchStatuses(targetStatuses, {
          [ability.debuff]: true,
          ...(ability.debuff === 'stun' ? { stunResist: false } : {}),
        });
        afterLog.push(formatText(text, 'debuffLog', {
          target: target.name,
          debuff: debuffTitle(state.config, ability.debuff),
        }));
      }
    }
  } else if (targetStatuses.invisible) {
    targetStatuses = patchStatuses(targetStatuses, { invisible: false });
  }

  return { targetHp, targetStatuses, targetVisual: targetVisualAfter, afterLog };
}

function beginAbility(
  state: BrawlState,
  actorId: string,
  abilityId: string,
  targetId: string | undefined,
  ctx: PluginContext | undefined,
): BrawlState {
  const actor = participantById(state, actorId);
  const ability: BrawlAbilityDef | undefined = abilityById(state.config, abilityId);
  if (!actor || !ability || actor.hp <= 0) return state;

  const area = ability.area === true;
  const singleTarget = area ? undefined : participantById(state, targetId);
  const targets = area
    ? livingParticipants(state, actor.side === 'party' ? 'enemies' : 'party')
    : singleTarget && singleTarget.hp > 0 ? [singleTarget] : [];
  if (targets.length === 0) return state;

  const text = getText(state.config);
  const targetLabel = area ? formatText(text, 'allTargets') : targets[0].name;
  const log = [...state.log, formatText(text, 'abilityUse', {
    actor: actor.name,
    ability: ability.title,
    target: targetLabel,
  })];
  const weak = Boolean(actor.statuses.weak);
  const damage = weak ? Math.max(1, ability.damage - 1) : ability.damage;
  if (weak) log.push(formatText(text, 'weakNote', { actor: actor.name, damage }));

  let singleHit = false;
  let check: BrawlState['lastCheck'];
  if (area) {
    const rolled = rollCoins(ctx, text, targets.length);
    const pairs = targets.map((target, index) => `${target.name}: ${rolled.faces[index]}`).join(', ');
    log.push(formatText(text, 'areaCheckLog', { actor: actor.name, faces: pairs }));
    for (const target of targets) {
      if (target.statuses.vulnerable) {
        log.push(formatText(text, 'vulnerableLog', { target: target.name }));
      }
    }
    const made = makeCheck(
      formatText(text, 'areaCheckLabel', { actor: actor.name }),
      rolled.heads,
      targets.length,
      1,
      rolled.faces,
    );
    check = {
      ...made,
      success: rolled.heads > 0,
      chance: 0.5,
    };
  } else {
    const target = targets[0];
    if (target.statuses.invisible) {
      log.push(formatText(text, 'blockLog', { target: target.name }));
    } else if (target.statuses.vulnerable) {
      log.push(formatText(text, 'vulnerableLog', { target: target.name }));
      singleHit = true;
    } else {
      const coins = ability.coins ?? 3;
      const need = ability.need ?? Math.min(2, coins);
      const rolled = rollCoins(ctx, text, coins);
      const label = `${actor.name} → ${target.name}`;
      const made = makeCheck(label, rolled.heads, coins, need, rolled.faces);
      check = made;
      log.push(formatText(text, 'checkLog', {
        actor: actor.name,
        target: target.name,
        faces: rolled.faces.join(' + '),
        heads: rolled.heads,
        coins,
        headsWord: formatText(text, 'headsWord'),
        result: made.success ? formatText(text, 'successWord') : formatText(text, 'failureWord'),
      }));
      singleHit = made.success;
      if (!singleHit) {
        log.push(formatText(text, 'blockLog', { target: target.name }));
      }
    }
  }

  const headsWord = formatText(text, 'headsWord');
  const results = targets.map((target, index) => {
    let hit = singleHit;
    if (area) {
      if (target.statuses.invisible) hit = false;
      else if (target.statuses.vulnerable) hit = true;
      else hit = check?.faces[index] === headsWord;
    }
    const outcome = resolveAttackOutcome(state, text, ctx, ability, target, damage, hit);
    const afterLog = [...outcome.afterLog];
    if (area && !hit) {
      afterLog.unshift(formatText(text, 'blockLog', { target: target.name }));
    }
    return {
      targetId: target.id,
      damage,
      hit,
      targetHp: outcome.targetHp,
      targetStatuses: outcome.targetStatuses,
      targetVisual: outcome.targetVisual,
      afterLog,
    };
  });
  const primary = results[0];

  const actorStatuses = actor.statuses.weak
    ? patchStatuses(actor.statuses, { weak: false })
    : actor.statuses;

  // Сначала (если был бросок) все остаются в idle и крутятся монеты.
  // После roll:done начинается удар, а реакция цели — только на impact.
  const pause: 'roll' | 'attack' = check ? 'roll' : 'attack';
  const targetedIds = new Set(targets.map((target) => target.id));
  const next: BrawlState = {
    ...state,
    participants: state.participants.map((participant) => {
      if (participant.id === actor.id) {
        return { ...participant, visual: pause === 'roll' ? 'passive' : 'attack' };
      }
      if (targetedIds.has(participant.id)) {
        return { ...participant, visual: 'passive' };
      }
      return participant.visual === 'death' ? participant : { ...participant, visual: 'passive' };
    }),
    log,
    actionSeq: state.actionSeq + 1,
    lastCheck: check,
    lastActorId: actor.id,
    lastTargetId: primary.targetId,
    pending: {
      actorId: actor.id,
      targetId: primary.targetId,
      abilityId,
      damage,
      hit: primary.hit,
      ...(ability.animation ? { animation: ability.animation } : {}),
      ...(ability.sound ? { sound: ability.sound } : {}),
      targetHp: primary.targetHp,
      targetStatuses: primary.targetStatuses,
      targetVisual: primary.targetVisual,
      ...(area ? { targets: results } : {}),
      actorStatuses,
      afterLog: results.flatMap((result) => result.afterLog),
    },
    pause,
  };
  return next;
}

/** Применить результат атаки после того, как проигралась анимация. */
function commitAbility(state: BrawlState): BrawlState {
  const pending = state.pending;
  if (!pending) return { ...state, pause: undefined };
  const results = pending.targets ?? [{
    targetId: pending.targetId,
    damage: pending.damage,
    hit: pending.hit,
    targetHp: pending.targetHp,
    targetStatuses: pending.targetStatuses,
    targetVisual: pending.targetVisual,
    afterLog: pending.afterLog,
  }];
  const byTargetId = new Map(results.map((result) => [result.targetId, result]));
  let next = state;
  next = updateParticipant(next, pending.actorId, {
    statuses: pending.actorStatuses,
    visual: 'passive',
  });
  next = {
    ...next,
    participants: next.participants.map((participant) => {
      if (participant.id === pending.actorId) return participant;
      const result = byTargetId.get(participant.id);
      if (result) {
        return {
          ...participant,
          hp: result.targetHp,
          statuses: result.targetStatuses,
          visual: result.targetVisual,
        };
      }
      return participant.visual === 'death' ? participant : { ...participant, visual: 'passive' as const };
    }),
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
  if (!actor || isPlayerControlled(actor) || actor.hp <= 0) return state;
  const abilityId = actor.abilities[coinIndex(ctx, actor.abilities.length)];
  if (!abilityId) return state;
  const targetSide = actor.side === 'enemies' ? 'party' : 'enemies';
  const target = pickLowestHp(livingParticipants(state, targetSide), ctx);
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
          // Кровотечение — тоже повреждение: цель проигрывает hurt-анимацию,
          // получает комиксную плашку и паузу, как после обычного удара.
          visual: hp <= 0 ? 'death' : 'hurt',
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
        // Даём UI проиграть hurt-анимацию и показать комиксный «звук» крови.
        return { ...next, pause: 'bleed' };
      }
    }
    const afterBleed = participantById(next, actorBefore.id);
    if (afterBleed?.statuses.stun) {
      const text = getText(next.config);
      next = updateParticipant(next, actorBefore.id, {
        statuses: patchStatuses(afterBleed.statuses, { stun: false, stunResist: true }),
      });
      next = { ...next, log: [...next.log, formatText(text, 'stunSkipLog', { actor: afterBleed.name })] };
      next = nextTurn(next);
      continue;
    }

    const actor = currentParticipant(next);
    if (!actor || actor.hp <= 0) {
      next = nextTurn(next);
      continue;
    }
    if (!isPlayerControlled(actor)) {
      next = beginAiTurn(next, ctx);
      break;
    }
    return next;
  }
  return next;
}

export function createInitialState(config: BrawlState['config'], ctx: PluginContext | undefined): BrawlState {
  const items = readInventory(config, ctx);
  let state: BrawlState = {
    config,
    round: 0,
    participants: createParticipants(config, ctx),
    order: [],
    turnIndex: 0,
    turnStarted: false,
    itemUsed: false,
    items,
    itemCharges: readItemCharges(config, ctx, items),
    log: [],
    actionSeq: 0,
  };
  state = startRound(state, ctx);
  return advanceToPlayable(state, ctx);
}

function withItemAnimation(
  next: BrawlState,
  actorId: string,
  item: BrawlItemDef,
): BrawlState {
  if (!item.animation || next.finish || next.done || !next.config.actionPack) return next;
  return {
    ...next,
    pause: 'item',
    itemAnimation: { actorId, animation: item.animation },
  };
}

function resolveItem(
  state: BrawlState,
  itemId: string,
  targetId: string | undefined,
  ctx: PluginContext | undefined,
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
  const remainingCharges = item.chargesPerBattle !== undefined
    ? (state.itemCharges?.[itemId] ?? item.chargesPerBattle)
    : undefined;
  if (remainingCharges !== undefined && remainingCharges <= 0) {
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

  const consumed = item.keepInventory
    ? { items: state.items, effects: [] as CoreEffect[] }
    : consumeItem(item, state.items);
  const itemCharges = remainingCharges === undefined
    ? state.itemCharges
    : { ...(state.itemCharges ?? {}), [itemId]: remainingCharges - 1 };
  let next: BrawlState = {
    ...state,
    items: consumed.items,
    ...(itemCharges ? { itemCharges } : {}),
    itemUsed: true,
    actionSeq: state.actionSeq + 1,
  };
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
      if (!target.statuses.stun && stunResisted(target.statuses, ctx)) {
        next = updateParticipant(next, target.id, {
          statuses: patchStatuses(target.statuses, { stunResist: false }),
        });
        log.push(formatText(text, 'stunResistLog', { target: target.name }));
      } else {
        next = updateParticipant(next, target.id, {
          statuses: patchStatuses(target.statuses, { stun: true, stunResist: false }),
        });
      }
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
    return { state: withItemAnimation(next, actor.id, item), effects };
  }

  if (item.kind === 'belt') {
    const customOutcome = state.config.outcomes?.[item.id];
    if (customOutcome) {
      const outcome = resolveItemOutcome(state.config, item, text, target?.name);
      next = {
        ...next,
        log: [...log, outcome.message ?? formatText(text, 'itemFailDefault')],
        lastActorId: actor.id,
        lastTargetId: target?.id,
        lastCheck: next.lastCheck,
      };
      if (outcome.result === 'win') {
        next = finishBattle(next, 'win');
      } else if (outcome.result === 'lose') {
        next = finishBattle(next, 'lose');
      } else if (outcome.result === 'scene' && outcome.scene) {
        next = finishBattle(next, 'scene', outcome.scene);
      }
      next = checkBattleEnd(next);
      return { state: withItemAnimation(next, actor.id, item), effects };
    }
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
    return { state: withItemAnimation(next, actor.id, item), effects };
  }

  if (item.kind === 'heal') {
    const healAmount = item.fullHeal
      ? actor.maxHp - actor.hp
      : Math.min(item.heal ?? 1, actor.maxHp - actor.hp);
    const healed = Math.max(0, healAmount);
    const hp = Math.min(actor.maxHp, actor.hp + healed);
    next = updateParticipant(next, actor.id, { hp, visual: 'passive' });
    next = {
      ...next,
      log: [...log, formatText(text, 'itemHealLog', { actor: actor.name, healed })],
      lastActorId: actor.id,
      lastCheck: next.lastCheck,
    };
    next = checkBattleEnd(next);
    return { state: withItemAnimation(next, actor.id, item), effects };
  }

  next = { ...next, log };
  return { state: withItemAnimation(next, actor.id, item), effects };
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

  if (state.pause === 'bleed') {
    if (event.type !== 'bleed:done') return { state, effects: [], status: 'active' };
    const bleeding = currentParticipant(state);
    let next: BrawlState = { ...state, pause: undefined };
    if (bleeding && bleeding.hp > 0) {
      next = updateParticipant(next, bleeding.id, { visual: 'passive' });
    }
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

  if (state.pause === 'item') {
    if (event.type !== 'item:done') return { state, effects: [], status: 'active' };
    return {
      state: { ...state, pause: undefined, itemAnimation: undefined },
      effects: [],
      status: 'active',
    };
  }

  if (state.pause === 'roll') {
    if (event.type !== 'roll:done') return { state, effects: [], status: 'active' };
    const pending = state.pending;
    if (!pending) return { state: { ...state, pause: 'action' }, effects: [], status: 'active' };
    return {
      state: {
        ...state,
        participants: state.participants.map((participant) => {
          if (participant.id === pending.actorId) return { ...participant, visual: 'attack' };
          return participant.visual === 'death' ? participant : { ...participant, visual: 'passive' };
        }),
        pause: 'attack',
      },
      effects: [],
      status: 'active',
    };
  }

  if (state.pause === 'attack') {
    if (event.type !== 'impact') return { state, effects: [], status: 'active' };
    const pending = state.pending;
    if (!pending) return { state: { ...state, pause: 'action' }, effects: [], status: 'active' };
    const results = pending.targets ?? [{ targetId: pending.targetId, hit: pending.hit }];
    const byTargetId = new Map(results.map((result) => [result.targetId, result]));
    return {
      state: {
        ...state,
        participants: state.participants.map((participant) => {
          const result = byTargetId.get(participant.id);
          if (result) {
            return { ...participant, visual: result.hit ? 'hurt' : 'block' };
          }
          return participant.visual === 'death' ? participant : participant;
        }),
        pause: 'action',
      },
      effects: [],
      status: 'active',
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
  if (!actor || !isPlayerControlled(actor)) return { state, effects: [], status: 'active' };

  const parts = event.type.split('|');
  const kind = parts[0];
  let next = state;
  const effects: CoreEffect[] = [];

  if (kind === 'ability' && actor.hp > 0) {
    const abilityId = parts[1];
    const targetId = parts[2];
    const ability = abilityId ? abilityById(state.config, abilityId) : undefined;
    if (!abilityId || !ability || !actor.abilities.includes(abilityId)) {
      return { state, effects: [], status: 'active' };
    }
    if (ability.area) {
      next = beginAbility(state, actor.id, abilityId, undefined, ctx);
    } else {
      const target = participantById(state, targetId);
      if (!target || target.side !== 'enemies' || target.hp <= 0) {
        return { state, effects: [], status: 'active' };
      }
      next = beginAbility(state, actor.id, abilityId, target.id, ctx);
    }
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
