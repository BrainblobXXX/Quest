const GAME_MAX_HP = 3;
const GAME_ZONES: readonly DuelZone[] = ['head', 'torso', 'arms', 'groin', 'legs'];
import type {
  DuelAction,
  DuelEffect,
  DuelFighter,
  DuelRoundResult,
  DuelSlot,
  DuelState,
  DuelStrike,
  DuelZone,
  FighterCharacter,
} from './types';

export const NO_EFFECT: DuelEffect = {
  zone: null,
  defenseLimit: 2,
  initiative: null,
};

export function effectForZone(zone: DuelZone | null): DuelEffect {
  if (zone === 'head') return { zone, defenseLimit: 2, initiative: 'second' };
  if (zone === 'groin') return { zone, defenseLimit: 2, initiative: 'first' };
  if (zone === 'arms' || zone === 'legs') return { zone, defenseLimit: 1, initiative: null };
  return { ...NO_EFFECT, zone };
}

export function effectsFromRound(round: DuelRoundResult | null, slot: DuelSlot): DuelEffect {
  if (!round) return NO_EFFECT;
  const attacker: DuelSlot = slot === 'host' ? 'guest' : 'host';
  const attack = round.attacks[attacker];
  const damage = round.damage[attacker];
  return attack && damage > 0 ? effectForZone(attack) : NO_EFFECT;
}

/** Учитывает постоянный лимит защит бойца (алкаш — 1, и дебаф может снять её до 0). */
export function effectWithBaseLimit(effect: DuelEffect, fighter: DuelFighter): DuelEffect {
  if (fighter.baseDefenseLimit === undefined) return effect;
  const reduction = Math.max(0, NO_EFFECT.defenseLimit - effect.defenseLimit);
  return { ...effect, defenseLimit: Math.max(0, fighter.baseDefenseLimit - reduction) };
}

export function initialEffect(fighter: DuelFighter): DuelEffect {
  return fighter.baseDefenseLimit === undefined
    ? NO_EFFECT
    : { ...NO_EFFECT, defenseLimit: fighter.baseDefenseLimit };
}

export function validateAction(effect: DuelEffect, action: DuelAction): string | null {
  if (!GAME_ZONES.includes(action.attackZone as DuelZone)) return 'Нужно выбрать зону удара.';
  if (action.defenseZones.some((zone) => !GAME_ZONES.includes(zone))) return 'Неизвестная зона защиты.';
  if (new Set(action.defenseZones).size !== action.defenseZones.length) return 'Зоны защиты повторяются.';
  if (action.defenseZones.length !== effect.defenseLimit) return `Нужно зон защиты: ${effect.defenseLimit}.`;
  return null;
}

export function createDuel(id: string, hostName = 'ХОЗЯИН', guestName = 'ГОСТЬ'): DuelState {
  const fighter = (slot: DuelSlot, name: string): DuelFighter => ({
    slot,
    name,
    character: null,
    hp: GAME_MAX_HP,
    effects: NO_EFFECT,
    ready: false,
  });
  return {
    id,
    round: 1,
    status: 'selecting',
    host: fighter('host', hostName),
    guest: fighter('guest', guestName),
    winner: null,
    finishReason: null,
    lastRound: null,
  };
}

export function chooseCharacter(state: DuelState, slot: DuelSlot, character: FighterCharacter): DuelState {
  if (state.status !== 'selecting') return state;
  return { ...state, [slot]: { ...state[slot], character, ready: false } };
}

export function setReady(state: DuelState, slot: DuelSlot, ready = true): DuelState {
  if (state.status !== 'selecting') return state;
  return { ...state, [slot]: { ...state[slot], ready } };
}

export function startDuel(state: DuelState): DuelState {
  if (!state.host.character || !state.guest.character) return state;
  return {
    ...state,
    status: 'active',
    round: 1,
    winner: null,
    finishReason: null,
    lastRound: null,
    host: { ...state.host, hp: state.host.maxHp ?? GAME_MAX_HP, effects: initialEffect(state.host), ready: true },
    guest: { ...state.guest, hp: state.guest.maxHp ?? GAME_MAX_HP, effects: initialEffect(state.guest), ready: true },
  };
}

/** Порядок, заданный дебафами head/groin. null — нужен бросок монетки. */
function forcedFirstPlayer(state: DuelState, canHostAttack: boolean, canGuestAttack: boolean): DuelSlot | null {
  if (!canHostAttack) return canGuestAttack ? 'guest' : null;
  if (!canGuestAttack) return 'host';

  const host = state.host.effects.initiative;
  const guest = state.guest.effects.initiative;

  if (host === 'first' && guest !== 'first') return 'host';
  if (guest === 'first' && host !== 'first') return 'guest';
  if (host === 'second' && guest !== 'second') return 'guest';
  if (guest === 'second' && host !== 'second') return 'host';
  return null;
}

export function resolveRound(
  state: DuelState,
  hostAction: DuelAction,
  guestAction: DuelAction,
  rng: () => number = Math.random,
): { state: DuelState; result: DuelRoundResult } {
  if (state.status !== 'active') throw new Error('DUEL_NOT_ACTIVE');
  const hostError = validateAction(state.host.effects, hostAction);
  if (hostError) throw new Error(`HOST_ACTION: ${hostError}`);
  const guestError = validateAction(state.guest.effects, guestAction);
  if (guestError) throw new Error(`GUEST_ACTION: ${guestError}`);

  const hostAttack = hostAction.attackZone;
  const guestAttack = guestAction.attackZone;
  const hostDefense = hostAction.defenseZones;
  const guestDefense = guestAction.defenseZones;
  const canHostAttack = Boolean(hostAttack);
  const canGuestAttack = Boolean(guestAttack);
  const forced = forcedFirstPlayer(state, canHostAttack, canGuestAttack);
  const coin = forced === null && canHostAttack && canGuestAttack;
  const firstPlayer: DuelSlot | null = forced ?? (coin ? (rng() < 0.5 ? 'host' : 'guest') : null);

  const startHp: Record<DuelSlot, number> = { host: state.host.hp, guest: state.guest.hp };
  const endHp: Record<DuelSlot, number> = { ...startHp };
  const strikes: DuelStrike[] = [];
  const damage: Record<DuelSlot, number> = { host: 0, guest: 0 };

  const attack = (attacker: DuelSlot) => {
    const defender: DuelSlot = attacker === 'host' ? 'guest' : 'host';
    const attackZone = attacker === 'host' ? hostAttack : guestAttack;
    if (!attackZone) return;
    const defenderDefense = defender === 'host' ? hostDefense : guestDefense;
    const blocked = defenderDefense.includes(attackZone);
    const dealt = blocked ? 0 : 1;
    damage[attacker] = dealt;
    endHp[defender] = Math.max(0, endHp[defender] - dealt);
    strikes.push({
      attacker,
      defender,
      attackZone,
      defenseZones: defenderDefense,
      blocked,
      damage: dealt,
      hpAfter: { ...endHp },
    });
  };

  if (firstPlayer) {
    const order: DuelSlot[] = firstPlayer === 'host' ? ['host', 'guest'] : ['guest', 'host'];
    for (const attacker of order) {
      attack(attacker);
      const defender: DuelSlot = attacker === 'host' ? 'guest' : 'host';
      if (endHp[defender] === 0) break;
    }
  }

  const hostDead = endHp.host === 0;
  const guestDead = endHp.guest === 0;
  const draw = hostDead && guestDead;
  const winner: DuelSlot | null = draw ? null : hostDead ? 'guest' : guestDead ? 'host' : null;
  const finished = Boolean(winner) || draw;

  const result: DuelRoundResult = {
    round: state.round,
    firstPlayer,
    coin,
    startHp,
    endHp,
    attacks: { host: hostAttack, guest: guestAttack },
    defenses: { host: hostDefense, guest: guestDefense },
    damage,
    strikes,
    winner,
    draw,
  };

  const next: DuelState = {
    ...state,
    status: finished ? 'finished' : 'active',
    round: finished ? state.round : state.round + 1,
    winner,
    finishReason: finished ? 'ko' : null,
    lastRound: result,
    host: {
      ...state.host,
      hp: endHp.host,
      effects: finished ? NO_EFFECT : effectWithBaseLimit(effectsFromRound(result, 'host'), state.host),
    },
    guest: {
      ...state.guest,
      hp: endHp.guest,
      effects: finished ? NO_EFFECT : effectWithBaseLimit(effectsFromRound(result, 'guest'), state.guest),
    },
  };

  return { state: next, result };
}

export function rematch(state: DuelState): DuelState {
  return {
    ...startDuel(state),
    status: state.host.character && state.guest.character ? 'active' : 'selecting',
  };
}

export function forfeit(state: DuelState, loser: DuelSlot): DuelState {
  if (state.status !== 'active') return state;
  return {
    ...state,
    status: 'finished',
    winner: loser === 'host' ? 'guest' : 'host',
    finishReason: 'forfeit',
    lastRound: null,
  };
}

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function botAction(effect: DuelEffect, rng: () => number = Math.random): DuelAction {
  const zones = shuffled(GAME_ZONES, rng);
  return {
    attackZone: zones[0],
    defenseZones: zones.slice(1, 1 + effect.defenseLimit),
  };
}

export function duelFinishText(state: DuelState): string {
  if (state.status !== 'finished') return '';
  if (state.winner === null) return 'НИЧЬЯ.';
  return `${state[state.winner].name} ПОБЕЖДАЕТ.`;
}

export function duelEffectLabel(effect: DuelEffect): string {
  if (!effect.zone) return '';
  if (effect.initiative === 'second') return 'ГОЛОВА: АТАКУЕШЬ ВТОРЫМ';
  if (effect.initiative === 'first') return 'ПАХ: АТАКУЕШЬ ПЕРВЫМ';
  if (effect.defenseLimit === 1) return 'РУКИ/НОГИ: ОДНА ЗАЩИТА';
  return '';
}
