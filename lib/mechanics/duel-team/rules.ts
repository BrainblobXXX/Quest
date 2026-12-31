import { createDuel, chooseCharacter, resolveRound, startDuel, validateAction, NO_EFFECT } from '../duel-arena/rules';
import type { DuelAction, DuelRoundResult, DuelState, DuelZone, FighterCharacter } from '../duel-arena/types';
import type { DuelTeamConfig, DuelTeamState, TeamBattleEvent, TeamBattleResult, TeamSide, TeamUnit, TeamUnitConfig } from './types';

export const TEAM_MAX_HP = 3;

const ROSTER: readonly FighterCharacter[] = ['gopnic', 'zahar', 'alco', 'bomz', 'bimbo', 'alt_girl', 'normie'];

function isFighterCharacter(value: unknown): value is FighterCharacter {
  return typeof value === 'string' && (ROSTER as readonly string[]).includes(value);
}

function resolveCharacter(unit: TeamUnitConfig, flags: Record<string, unknown>, fallback: FighterCharacter): FighterCharacter {
  if (unit.characterFlag) {
    const value = flags[unit.characterFlag];
    if (isFighterCharacter(value)) return value;
  }
  return unit.character && isFighterCharacter(unit.character) ? unit.character : fallback;
}

function unitFromConfig(id: string, side: TeamSide, config: TeamUnitConfig, flags: Record<string, unknown>, fallback: FighterCharacter): TeamUnit {
  const character = resolveCharacter(config, flags, fallback);
  const maxHp = config.maxHp ?? TEAM_MAX_HP;
  return {
    id,
    side,
    name: config.name,
    character,
    hp: config.hp ?? maxHp,
    maxHp,
    effects: config.baseDefenseLimit === undefined ? NO_EFFECT : { ...NO_EFFECT, defenseLimit: config.baseDefenseLimit },
    ...(config.baseDefenseLimit !== undefined ? { baseDefenseLimit: config.baseDefenseLimit } : {}),
    alive: true,
  };
}

export function createUnits(config: DuelTeamConfig, flags: Record<string, unknown>): Record<string, TeamUnit> {
  const units: Record<string, TeamUnit> = {};
  config.player.forEach((unit, index) => {
    const id = unit.id ?? `player-${index + 1}`;
    units[id] = unitFromConfig(id, 'player', unit, flags, 'alt_girl');
  });
  config.enemies.forEach((unit, index) => {
    const id = unit.id ?? `enemy-${index + 1}`;
    units[id] = unitFromConfig(id, 'enemy', unit, flags, 'gopnic');
  });
  return units;
}

export function livingUnits(state: DuelTeamState, side?: TeamSide): TeamUnit[] {
  return Object.values(state.units).filter((unit) => unit.alive && (!side || unit.side === side));
}

export function isProtector(state: DuelTeamState, unitId: string): boolean {
  return Object.values(state.protection).includes(unitId);
}

export function defenseLimitFor(state: DuelTeamState, unitId: string): number {
  const unit = state.units[unitId];
  if (!unit) return 0;
  return unit.effects.defenseLimit + (isProtector(state, unitId) ? 1 : 0);
}

export function validateZonesFor(state: DuelTeamState, actions: Record<string, DuelAction>, side: TeamSide): string | null {
  for (const unit of livingUnits(state, side)) {
    const action = actions[unit.id];
    if (!action) return `НЕТ ДЕЙСТВИЯ ДЛЯ ${unit.name}.`;
    if (!action.attackZone) return `${unit.name}: ВЫБЕРИ ЗОНУ УДАРА.`;
    const limit = defenseLimitFor(state, unit.id);
    if (action.defenseZones.length !== limit) return `${unit.name}: НУЖНО ЗАЩИТ ${limit}.`;
    const error = validateAction({ ...unit.effects, defenseLimit: limit }, action);
    if (error) return error;
  }
  return null;
}

export function validateZones(state: DuelTeamState, actions: Record<string, DuelAction>): string | null {
  return validateZonesFor(state, actions, 'player');
}

export function validateTargets(state: DuelTeamState, targets: Record<string, string>): string | null {
  for (const unit of livingUnits(state, 'player')) {
    const targetId = targets[unit.id];
    if (!targetId) return `${unit.name}: ВЫБЕРИ ЦЕЛЬ.`;
    const target = state.units[targetId];
    if (!target || !target.alive) return `${unit.name}: ЦЕЛЬ ДОЛЖНА БЫТЬ ЖИВОЙ.`;
    if (target.id === unit.id) return `${unit.name}: НЕЛЬЗЯ ВЫБРАТЬ СЕБЯ.`;
  }
  return null;
}

export function botsTarget(state: DuelTeamState): Record<string, string> {
  const targets: Record<string, string> = {};
  const livingPlayers = livingUnits(state, 'player');
  const target = livingPlayers[0];
  for (const bot of livingUnits(state, 'enemy')) {
    if (target) targets[bot.id] = target.id;
  }
  return targets;
}

export function buildProtection(units: Record<string, TeamUnit>, targets: Record<string, string>): Record<string, string> {
  const protection: Record<string, string> = {};
  for (const [actorId, targetId] of Object.entries(targets)) {
    const actor = units[actorId];
    const target = units[targetId];
    if (actor?.alive && target?.alive && actor.side === target.side) protection[targetId] = actorId;
  }
  return protection;
}

function defenderProtection(state: DuelTeamState, targetId: string): TeamUnit | null {
  const protectorId = state.protection[targetId];
  const protector = protectorId ? state.units[protectorId] : null;
  return protector?.alive ? protector : null;
}

function retarget(state: DuelTeamState, attackerId: string, currentTargetId: string): string | null {
  const attacker = state.units[attackerId];
  const current = state.units[currentTargetId];
  if (current?.alive) return currentTargetId;
  const candidates = livingUnits(state, attacker.side === 'player' ? 'enemy' : 'player');
  return candidates[0]?.id ?? null;
}

function applyPair(state: DuelTeamState, aId: string, bId: string, events: TeamBattleEvent[], rng: () => number): { a: TeamUnit; b: TeamUnit } {
  const a = state.units[aId];
  const b = state.units[bId];
  const makeState = (host: TeamUnit, guest: TeamUnit): DuelState => {
    let duel = createDuel('pair');
    duel = chooseCharacter(duel, 'host', host.character);
    duel = chooseCharacter(duel, 'guest', guest.character);
    duel = startDuel(duel);
    duel = {
      ...duel,
      host: { ...duel.host, name: host.name, hp: host.hp, maxHp: host.maxHp, effects: host.effects, ...(host.baseDefenseLimit !== undefined ? { baseDefenseLimit: host.baseDefenseLimit } : {}) },
      guest: { ...duel.guest, name: guest.name, hp: guest.hp, maxHp: guest.maxHp, effects: guest.effects, ...(guest.baseDefenseLimit !== undefined ? { baseDefenseLimit: guest.baseDefenseLimit } : {}) },
    };
    return duel;
  };
  const duel = makeState(a, b);
  const result = resolveRound(duel, state.actions[aId], state.actions[bId], rng);
  const firstSlot = result.result.firstPlayer;
  if (firstSlot) {
    const firstUnit = firstSlot === 'host' ? a : b;
    events.push({ kind: 'initiative', coin: result.result.coin, firstId: firstUnit.id, firstSide: firstUnit.side });
  }
  const slotToUnit: Record<'host' | 'guest', TeamUnit> = { host: a, guest: b };
  const final = { ...state.units };
  final[aId] = { ...a, hp: result.state.host.hp, alive: result.state.host.hp > 0, effects: result.state.host.effects };
  final[bId] = { ...b, hp: result.state.guest.hp, alive: result.state.guest.hp > 0, effects: result.state.guest.effects };
  const event = (strike: DuelRoundResult['strikes'][number]) => {
    const attacker = slotToUnit[strike.attacker];
    const defender = slotToUnit[strike.defender];
    events.push({
      kind: 'attack',
      attackerId: attacker.id,
      defenderId: defender.id,
      originalTargetId: defender.id,
      zone: strike.attackZone,
      blocked: strike.blocked,
      damage: strike.damage,
      hpAfter: { [attacker.id]: strike.hpAfter[strike.attacker], [defender.id]: strike.hpAfter[strike.defender] },
      mutual: true,
    });
  };
  result.result.strikes.forEach(event);
  for (const unit of [final[aId], final[bId]]) if (!unit.alive) events.push({ kind: 'death', unitId: unit.id, side: unit.side });
  state.units = final;
  return { a: final[aId], b: final[bId] };
}

function applyStrike(attacker: TeamUnit, defender: TeamUnit, action: DuelAction, defenderAction: DuelAction, events: TeamBattleEvent[], originalTarget: string) {
  const blocked = defenderAction.defenseZones.includes(action.attackZone!);
  const damage = blocked ? 0 : 1;
  defender.hp = Math.max(0, defender.hp - damage);
  defender.alive = defender.hp > 0;
  events.push({ kind: 'attack', attackerId: attacker.id, defenderId: defender.id, originalTargetId: originalTarget, zone: action.attackZone!, blocked, damage, hpAfter: { [attacker.id]: attacker.hp, [defender.id]: defender.hp } });
  if (!defender.alive) events.push({ kind: 'death', unitId: defender.id, side: defender.side });
}

export function resolveTeam(state: DuelTeamState, actions: Record<string, DuelAction>, rng: () => number): TeamBattleResult {
  const startUnits = Object.fromEntries(Object.entries(state.units).map(([id, unit]) => [id, { ...unit, effects: { ...unit.effects } }]));
  const events: TeamBattleEvent[] = [];
  state.actions = actions;
  const resolved = new Set<string>();
  const order = state.order;
  for (const unitId of order) {
    if (resolved.has(unitId)) continue;
    const unit = state.units[unitId];
    if (!unit.alive) continue;
    const action = actions[unitId];
    if (!action || !action.attackZone) continue;
    const rawTarget = state.targets[unitId];
    if (!rawTarget) continue;
    const targetId = retarget(state, unitId, rawTarget);
    if (!targetId) continue;
    const target = state.units[targetId];
    if (target.side === unit.side) continue;
    const protector = defenderProtection(state, targetId);
    const effective = protector ?? target;
    const effectiveTargetId = effective.id;

    // Mutually attacking pair (after protection).
    if (effective.alive && effective.side !== unit.side) {
      const effectiveAction = actions[effectiveTargetId];
      const effectiveRawTarget = state.targets[effectiveTargetId];
      const effectiveTarget = effectiveAction?.attackZone && effectiveRawTarget ? retarget(state, effectiveTargetId, effectiveRawTarget) : null;
      if (effectiveTarget === unitId && !resolved.has(effectiveTargetId)) {
        applyPair(state, unitId, effectiveTargetId, events, rng);
        resolved.add(unitId);
        resolved.add(effectiveTargetId);
        continue;
      }
    }

    const defender = effective;
    const defenderAction = actions[defender.id] ?? { attackZone: null, defenseZones: [] };
    applyStrike(unit, defender, action, defenderAction, events, targetId);
    if (defender.alive && protector && defender.id === protector.id) {
      const counterAction = actions[defender.id];
      if (counterAction?.attackZone) {
        const counterBlocked = action.defenseZones.includes(counterAction.attackZone);
        const counterDamage = counterBlocked ? 0 : 1;
        unit.hp = Math.max(0, unit.hp - counterDamage);
        unit.alive = unit.hp > 0;
        events.push({ kind: 'counter', attackerId: defender.id, defenderId: unit.id, zone: counterAction.attackZone, blocked: counterBlocked, damage: counterDamage, hpAfter: { [defender.id]: defender.hp, [unit.id]: unit.hp } });
        if (!unit.alive) events.push({ kind: 'death', unitId: unit.id, side: unit.side });
      }
    }
    resolved.add(unitId);
    const playersAlive = livingUnits(state, 'player').length;
    const enemiesAlive = livingUnits(state, 'enemy').length;
    if (!playersAlive || !enemiesAlive) break;
  }
  const playersAlive = livingUnits(state, 'player').length;
  const enemiesAlive = livingUnits(state, 'enemy').length;
  const winnerSide: TeamSide | null = playersAlive === 0 && enemiesAlive === 0 ? null : playersAlive === 0 ? 'enemy' : enemiesAlive === 0 ? 'player' : null;
  return { round: state.round, events, winnerSide, draw: playersAlive === 0 && enemiesAlive === 0, startUnits };
}

export function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function botActions(state: DuelTeamState, rng: () => number): Record<string, DuelAction> {
  const actions: Record<string, DuelAction> = {};
  for (const bot of livingUnits(state, 'enemy')) {
    const zones = shuffled(['head', 'torso', 'arms', 'groin', 'legs'] as DuelZone[], rng);
    const limit = bot.effects.defenseLimit;
    actions[bot.id] = { attackZone: zones[0], defenseZones: zones.slice(1, 1 + limit) };
  }
  return actions;
}

export function resetRound(state: DuelTeamState, rng: () => number): DuelTeamState {
  const playerUnits = livingUnits(state, 'player').map((u) => u.id);
  const enemyUnits = shuffled(livingUnits(state, 'enemy').map((u) => u.id), rng);
  const targets: Record<string, string> = {};
  if (state.autoTargets && playerUnits[0] && enemyUnits[0]) {
    targets[playerUnits[0]] = enemyUnits[0];
    targets[enemyUnits[0]] = playerUnits[0];
  }
  return {
    ...state,
    round: state.round + 1,
    phase: state.autoTargets ? 'zones' : 'targets',
    order: [...playerUnits, ...enemyUnits],
    targets,
    actions: {},
    protection: {},
    battle: null,
    winnerSide: null,
  };
}
