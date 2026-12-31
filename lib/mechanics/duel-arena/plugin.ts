import type { CoreEffect } from '../../core/types';
import duelArenaSchema from '../../../engine_docs/schemas/plugins/duel-arena.schema.json';
import type { CoreViewModel } from '../../core/view';
import type { MechanicPlugin, PluginContext, PluginResult } from '../../core/plugin';
import { buildBattleScript } from './battleScript';
import { botAction, chooseCharacter, createDuel, resolveRound, startDuel, validateAction } from './rules';
import type { DuelAction, DuelArenaConfig, DuelArenaState, FighterCharacter } from './types';

const ROSTER: readonly FighterCharacter[] = ['gopnic', 'zahar', 'alco', 'bomz', 'bimbo', 'alt_girl', 'normie'];

function flagCharacter(value: unknown): FighterCharacter | null {
  return typeof value === 'string' && (ROSTER as readonly string[]).includes(value) ? (value as FighterCharacter) : null;
}

function resolveCharacter(
  config: DuelArenaConfig,
  ctx: PluginContext,
  key: 'playerCharacter' | 'opponent',
  flagKey: 'playerCharacterFlag' | 'opponentFlag',
): FighterCharacter {
  const flagValue = config[flagKey] ? flagCharacter(ctx.flags[config[flagKey] as string]) : null;
  if (flagValue) return flagValue;
  const raw = config[key];
  if (raw === 'random') {
    const roster = config.roster?.length ? config.roster : ROSTER;
    return roster[Math.floor(ctx.rng() * roster.length)] ?? 'gopnic';
  }
  if (raw && (ROSTER as readonly string[]).includes(raw)) return raw as FighterCharacter;
  return key === 'playerCharacter' ? 'gopnic' : 'bomz';
}

function buildInitialState(config: DuelArenaConfig, ctx: PluginContext): DuelArenaState {
  const player = resolveCharacter(config, ctx, 'playerCharacter', 'playerCharacterFlag');
  const opponent = resolveCharacter(config, ctx, 'opponent', 'opponentFlag');
  let duel = createDuel('arena', 'ИГРОК', config.opponentName ?? 'БОТ');
  duel = chooseCharacter(duel, 'host', player);
  duel = chooseCharacter(duel, 'guest', opponent);
  duel = {
    ...duel,
    guest: {
      ...duel.guest,
      maxHp: config.opponentMaxHp ?? 3,
      baseDefenseLimit: config.opponentBaseDefenseLimit,
    },
  };
  duel = startDuel(duel);
  if (config.opponentStartHp !== undefined) {
    duel = { ...duel, guest: { ...duel.guest, hp: config.opponentStartHp } };
  }
  return {
    duel,
    introLog: [...(config.introLog ?? [])],
    phase: 'select',
    lastRound: null,
    lastScript: null,
    pendingOutcome: null,
    mode: config.mode ?? 'bot',
    background: config.background ?? 'game/arena-background.webp',
    opponentName: config.opponentName ?? 'БОТ',
    successScene: config.successScene,
    failureScene: config.failureScene,
    config,
  };
}

export const duelArenaPlugin: MechanicPlugin<DuelArenaState, DuelArenaConfig> = {
  configSchema: duelArenaSchema,
  manifest: {
    id: 'duel-arena',
    version: '1.0.0',
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'duel-arena',
    capabilities: ['assets', 'audio'],
  },

  validate(config) {
    const errors: string[] = [];
    if (!config.mode) errors.push('mode is required');
    if (config.opponentMaxHp !== undefined && (!Number.isFinite(config.opponentMaxHp) || config.opponentMaxHp < 1)) {
      errors.push('opponentMaxHp must be >= 1');
    }
    return errors;
  },

  createState(config, ctx) {
    return buildInitialState(config, ctx);
  },

  view(state): CoreViewModel {
    return {
      title: 'ДУЭЛЬ',
      presentation: 'duel-arena',
      body: [{
        type: 'duel-arena',
        state: {
          duel: state.duel,
          phase: state.phase,
          introLog: state.introLog,
          lastRound: state.lastRound,
          lastScript: state.lastScript,
          background: state.background,
          opponentName: state.opponentName,
        },
      }],
    };
  },

  reduce(state, event: { type: string; payload?: unknown }, ctx): PluginResult<DuelArenaState> {
    if (event.type === 'battle-done') {
      if (state.phase === 'finished') {
        const scene = state.pendingOutcome === 'win' ? state.successScene : state.failureScene;
        const effects: CoreEffect[] = scene ? [{ type: 'goto', scene }] : [];
        return { state: { ...state, phase: 'finished' }, effects, status: 'completed', outcome: { winner: state.pendingOutcome } };
      }
      return { state: { ...state, phase: 'select', lastRound: null, lastScript: null, pendingHostAction: null, pendingGuestAction: null }, effects: [], status: 'active' };
    }

    if (event.type === 'rematch' || event.type === 'restart') {
      const config = state.config ?? {
        mode: state.mode,
        opponentName: state.opponentName,
        background: state.background,
        successScene: state.successScene,
        failureScene: state.failureScene,
      };
      return { state: buildInitialState(config, ctx), effects: [], status: 'active' };
    }

    if (event.type !== 'action') return { state, effects: [], status: 'active' };
    if (state.phase !== 'select') return { state, effects: [], status: 'active' };
    const raw = event.payload as { slot?: 'host' | 'guest'; action?: DuelAction } | DuelAction | undefined;
    const slot: 'host' | 'guest' = raw && typeof raw === 'object' && 'slot' in raw && raw.slot === 'guest' ? 'guest' : 'host';
    const action = raw && typeof raw === 'object' && 'action' in raw && raw.action
      ? raw.action
      : (raw as DuelAction | undefined);
    if (!action) return { state, effects: [{ type: 'log', text: 'НЕТ ДЕЙСТВИЯ.' }], status: 'active' };
    const error = validateAction(state.duel[slot].effects, action);
    if (error) return { state, effects: [{ type: 'log', text: error }], status: 'active' };

    let hostAction = state.pendingHostAction ?? null;
    let guestAction = state.pendingGuestAction ?? null;
    if (slot === 'host') hostAction = action;
    else guestAction = action;

    if (state.mode === 'pvp') {
      if (!hostAction || !guestAction) {
        return { state: { ...state, pendingHostAction: hostAction, pendingGuestAction: guestAction }, effects: [], status: 'active' };
      }
    } else {
      guestAction = botAction(state.duel.guest.effects, ctx.rng);
    }

    const { state: next, result } = resolveRound(state.duel, hostAction!, guestAction, ctx.rng);
    const script = buildBattleScript(result, state.duel.host.name, state.duel.guest.name, ctx.rng);
    const finished = next.status === 'finished';
    const outcome: 'win' | 'lose' | null = finished ? (next.winner === 'host' ? 'win' : 'lose') : null;
    const nextState = { ...state, duel: next, phase: (finished ? 'finished' : 'battle') as 'finished' | 'battle', lastRound: result, lastScript: script, pendingOutcome: outcome, pendingHostAction: null, pendingGuestAction: null };
    return { state: nextState, effects: [], status: 'active' };
  },
};
