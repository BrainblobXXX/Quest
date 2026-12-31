import type { CoreEffect } from '../../core/types';
import duelTeamSchema from '../../../engine_docs/schemas/plugins/duel-team.schema.json';
import type { CoreViewModel } from '../../core/view';
import type { MechanicPlugin, PluginContext, PluginEvent, PluginResult } from '../../core/plugin';
import { botActions, buildProtection, botsTarget, createUnits, livingUnits, resetRound, resolveTeam, shuffled, validateTargets, validateZones, validateZonesFor } from './rules';
import type { DuelTeamConfig, DuelTeamState, TeamActions, TeamTargets } from './types';

function initialState(config: DuelTeamConfig, ctx: PluginContext): DuelTeamState {
  const units = createUnits(config, { ...ctx.flags });
  const players = Object.values(units).filter((unit) => unit.side === 'player').map((unit) => unit.id);
  const enemies = shuffled(Object.values(units).filter((unit) => unit.side === 'enemy').map((unit) => unit.id), ctx.rng);
  const autoTargets: Record<string, string> = {};
  if (config.autoTargets) {
    const firstPlayer = players[0];
    const firstEnemy = enemies[0];
    if (firstPlayer && firstEnemy) {
      autoTargets[firstPlayer] = firstEnemy;
      autoTargets[firstEnemy] = firstPlayer;
    }
  }
  return {
    round: 1,
    phase: config.autoTargets ? 'zones' : 'targets',
    mode: config.mode ?? 'bot',
    autoTargets: Boolean(config.autoTargets),
    units,
    order: [...players, ...enemies],
    targets: autoTargets,
    actions: {},
    protection: {},
    battle: null,
    winnerSide: null,
    background: config.background ?? 'game/arena-background.webp',
    introLog: [...(config.introLog ?? [])],
    successScene: config.successScene,
    failureScene: config.failureScene,
  };
}

function finishedEffects(state: DuelTeamState): CoreEffect[] {
  const scene = state.winnerSide === 'player' ? state.successScene : state.failureScene;
  const zahar = state.units['player-1'];
  const heroine = state.units['player-2'];
  const flags: CoreEffect[] = [
    { type: 'set_flag', id: 'zaharHurt', value: Boolean(zahar && (zahar.hp < zahar.maxHp || !zahar.alive)) },
    { type: 'set_flag', id: 'heroineHurt', value: Boolean(heroine && (heroine.hp < heroine.maxHp || !heroine.alive)) },
    { type: 'set_flag', id: 'zaharDead', value: Boolean(zahar && !zahar.alive) },
    { type: 'set_flag', id: 'heroineDead', value: Boolean(heroine && !heroine.alive) },
  ];
  return [...flags, ...(scene ? [{ type: 'goto' as const, scene }] : [])];
}

export const duelTeamPlugin: MechanicPlugin<DuelTeamState, DuelTeamConfig> = {
  configSchema: duelTeamSchema,
  manifest: {
    id: 'duel-team',
    version: '1.0.0',
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'duel-team',
    capabilities: ['assets', 'audio'],
  },

  validate(config) {
    const errors: string[] = [];
    if (!config.player?.length) errors.push('player team is required');
    if (!config.enemies?.length) errors.push('enemy team is required');
    return errors;
  },

  createState(config, ctx) {
    return initialState(config, ctx);
  },

  view(state): CoreViewModel {
    return {
      title: 'БОЙ',
      presentation: 'duel-team',
      body: [{
        type: 'duel-team',
        state: {
          round: state.round,
          phase: state.phase,
          mode: state.mode,
          units: state.units,
          order: state.order,
          targets: state.targets,
          actions: state.actions,
          protection: state.protection,
          battle: state.battle,
          winnerSide: state.winnerSide,
          background: state.background,
          introLog: state.introLog,
        },
      }],
    };
  },

  reduce(state, event: PluginEvent, ctx): PluginResult<DuelTeamState> {
    if (event.type === 'targets' && event.payload && typeof event.payload === 'object') {
      if (state.phase !== 'targets') return { state, effects: [], status: 'active' };
      const playerTargets = event.payload as TeamTargets;
      const error = validateTargets(state, playerTargets);
      if (error) return { state, effects: [{ type: 'log', text: error }], status: 'active' };
      const targets = { ...playerTargets, ...botsTarget(state) };
      const protection = buildProtection(state.units, targets);
      return { state: { ...state, targets, protection, phase: 'zones' }, effects: [], status: 'active' };
    }

    if (event.type === 'zones' && event.payload && typeof event.payload === 'object') {
      if (state.phase !== 'zones') return { state, effects: [], status: 'active' };
      const raw = event.payload as { side?: 'player' | 'enemy'; actions?: TeamActions } | TeamActions;
      const payloadSide: 'player' | 'enemy' = raw && typeof raw === 'object' && 'side' in raw && raw.side === 'enemy' ? 'enemy' : 'player';
      const side: 'player' | 'enemy' = state.mode === 'pvp'
        ? (event.actor === 'guest' ? 'enemy' : event.actor === 'host' ? 'player' : payloadSide)
        : payloadSide;
      const playerActions = (raw && typeof raw === 'object' && 'actions' in raw && raw.actions ? raw.actions : raw) as TeamActions;
      if (state.mode === 'pvp') {
        const error = validateZonesFor(state, playerActions, side);
        if (error) return { state, effects: [{ type: 'log', text: error }], status: 'active' };
        const merged = { ...state.actions, ...playerActions };
        const sidesReady = livingUnits(state, 'player').every((unit) => merged[unit.id]) && livingUnits(state, 'enemy').every((unit) => merged[unit.id]);
        if (!sidesReady) return { state: { ...state, actions: merged }, effects: [], status: 'active' };
        const next: DuelTeamState = { ...state, actions: merged, phase: 'battle' };
        next.battle = resolveTeam(next, merged, ctx.rng);
        next.winnerSide = next.battle.winnerSide;
        return { state: next, effects: [], status: 'active' };
      }
      const error = validateZones(state, playerActions);
      if (error) return { state, effects: [{ type: 'log', text: error }], status: 'active' };
      const actions = { ...playerActions, ...botActions(state, ctx.rng) };
      const next: DuelTeamState = { ...state, actions, phase: 'battle' };
      next.battle = resolveTeam(next, actions, ctx.rng);
      next.winnerSide = next.battle.winnerSide;
      return { state: next, effects: [], status: 'active' };
    }

    if (event.type === 'battle-done') {
      if (state.phase !== 'battle') return { state, effects: [], status: 'active' };
      // Ничья (обе команды выбыли) тоже завершает бой, а не даёт пустой order.
      if (state.battle?.winnerSide || state.battle?.draw) {
        return {
          state: { ...state, phase: 'finished' },
          effects: finishedEffects(state),
          status: 'completed',
          outcome: { winner: state.battle.winnerSide, draw: state.battle.draw },
        };
      }
      return { state: resetRound(state, ctx.rng), effects: [], status: 'active' };
    }

    return { state, effects: [], status: 'active' };
  },
};
