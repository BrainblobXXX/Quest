import type { MechanicPlugin, PluginContext, PluginResult } from '../../../../core/plugin';
import duelCompetitionSchema from '../duel-competition.schema.json';
import type { CoreViewModel } from '../../../../core/view';
import { fishingChanceHit } from '../../../../mechanics/fishingChance';
import {
  applyDuelBeer,
  duelBotActionDuration,
  duelBotChance,
  duelChance,
  duelRingSpeed,
  duelRoundScore,
  duelWinner,
  rollDuelBot,
  RYBALKA_DUEL_BASE_BITE,
  RYBALKA_DUEL_BASE_CATCH,
  RYBALKA_DUEL_MAX_FATIGUE,
  RYBALKA_DUEL_TARGET,
} from '../../../../rybalkaCompetition';
import type {
  DuelCompetitionConfig,
  DuelCompetitionEvent,
  DuelCompetitionOutcome,
  DuelCompetitionSide,
  DuelCompetitionState,
  DuelCompetitionViewState,
  RybalkaCompetitionState,
} from './types';

const INITIAL_LOG = [
  { who: 'system' as const, text: 'Соревнование. У вас безлимитные черви и пиво.' },
  { who: 'system' as const, text: 'Каждый раунд — одна попытка на поклёвку и вылов.' },
];

function appendLog(state: DuelCompetitionState, who: 'host' | 'guest' | 'system', text: string): DuelCompetitionState['log'] {
  return [...state.log, { who, text }];
}

function createInitialState(config: DuelCompetitionConfig): DuelCompetitionState {
  return {
    contest: config.contest ?? 'rybalka',
    mode: config.mode ?? 'bot',
    round: 1,
    targetScore: config.targetScore ?? RYBALKA_DUEL_TARGET,
    phase: 'ready',
    host: { score: 0 },
    guest: { score: 0 },
    winner: null,
    log: INITIAL_LOG,
    contestState: {
      fatigue: 0,
      intoxication: 0,
      guestFatigue: 0,
      guestIntoxication: 0,
      hostStage: 'ready',
      guestStage: 'idle',
    },
  };
}

function guestOutcomeFor(plan: DuelCompetitionOutcome | undefined): DuelCompetitionOutcome {
  return plan ?? { bite: false, caught: false };
}

function eventSide(event: { payload?: unknown; actor?: 'host' | 'guest' }): DuelCompetitionSide {
  if (event.actor === 'host' || event.actor === 'guest') return event.actor;
  const payload = event.payload as { side?: unknown } | undefined;
  return payload?.side === 'guest' ? 'guest' : 'host';
}

function sideFatigue(state: DuelCompetitionState, side: DuelCompetitionSide): number {
  return side === 'host' ? state.contestState.fatigue : state.contestState.guestFatigue;
}

function sideChances(state: DuelCompetitionState, side: DuelCompetitionSide): { bite: number; catch: number } {
  if (state.mode === 'bot' && side === 'guest') {
    return {
      bite: duelBotChance(RYBALKA_DUEL_BASE_BITE, state.round),
      catch: duelBotChance(RYBALKA_DUEL_BASE_CATCH, state.round),
    };
  }
  const fatigue = sideFatigue(state, side);
  return {
    bite: duelChance(RYBALKA_DUEL_BASE_BITE, fatigue, state.round),
    catch: duelChance(RYBALKA_DUEL_BASE_CATCH, fatigue, state.round),
  };
}

function competitionChances(state: DuelCompetitionState): Omit<DuelCompetitionViewState, keyof DuelCompetitionState> {
  const host = sideChances(state, 'host');
  const guest = sideChances(state, 'guest');
  const hostIntoxication = state.contestState.intoxication;
  const guestIntoxication = state.mode === 'pvp' ? state.contestState.guestIntoxication : 0;
  return {
    hostBiteChance: host.bite,
    hostCatchChance: host.catch,
    guestBiteChance: guest.bite,
    guestCatchChance: guest.catch,
    ringSpeed: duelRingSpeed(hostIntoxication),
    hostRingSpeed: duelRingSpeed(hostIntoxication),
    guestRingSpeed: duelRingSpeed(guestIntoxication),
  };
}

function finishRoundIfReady(state: DuelCompetitionState): DuelCompetitionState {
  if (state.phase !== 'round' || !state.host.outcome || !state.guest.outcome) return state;
  const points = duelRoundScore(state.host.outcome.caught, state.guest.outcome.caught);
  const hostScore = state.host.score + (points.playerPoint ? 1 : 0);
  const guestScore = state.guest.score + (points.botPoint ? 1 : 0);
  const winner = duelWinner(hostScore, guestScore, state.targetScore);
  const winnerSide = winner === 'player' ? 'host' : winner === 'bot' ? 'guest' : null;
  const roundResult = {
    round: state.round,
    hostOutcome: state.host.outcome,
    guestOutcome: state.guest.outcome,
    hostPoint: points.playerPoint,
    guestPoint: points.botPoint,
  };
  const nextFatigue = Math.min(RYBALKA_DUEL_MAX_FATIGUE, state.contestState.fatigue + 1);
  const nextGuestFatigue = state.mode === 'pvp'
    ? Math.min(RYBALKA_DUEL_MAX_FATIGUE, state.contestState.guestFatigue + 1)
    : state.contestState.guestFatigue;
  return {
    ...state,
    host: { ...state.host, score: hostScore },
    guest: { ...state.guest, score: guestScore },
    winner: winnerSide,
    roundResult,
    phase: winnerSide ? 'finished' : 'round-end',
    contestState: { ...state.contestState, fatigue: nextFatigue, guestFatigue: nextGuestFatigue },
    log: appendLog(state, 'system', `Раунд ${state.round}: ${hostScore} : ${guestScore}.`),
  };
}

function startRound(state: DuelCompetitionState, ctx: PluginContext, side: DuelCompetitionSide): DuelCompetitionState {
  if (state.mode === 'pvp') {
    const stage = side === 'host' ? state.contestState.hostStage : state.contestState.guestStage;
    const canCast = (stage === 'ready' || stage === 'idle') && (state.phase === 'ready' || state.phase === 'round');
    if (!canCast) return state;
    return {
      ...state,
      phase: 'round',
      host: { ...state.host, outcome: undefined },
      guest: { ...state.guest, outcome: undefined },
      roundResult: undefined,
      contestState: {
        ...state.contestState,
        ...(side === 'host' ? { hostStage: 'bite' as const } : { guestStage: 'bite' as const }),
        guestPlan: undefined,
        guestTiming: undefined,
      },
      log: [
        ...(state.phase === 'ready' ? appendLog(state, 'system', `Раунд ${state.round}.`) : state.log),
        { who: side, text: 'забрасывает удочку.' },
      ],
    };
  }
  if (state.phase !== 'ready') return state;
  return {
    ...state,
    phase: 'round',
    host: { ...state.host, outcome: undefined },
    guest: { ...state.guest, outcome: undefined },
    roundResult: undefined,
    contestState: {
      ...state.contestState,
      hostStage: 'bite',
      guestStage: 'casting',
      guestPlan: rollDuelBot(state.round, ctx.rng),
      guestTiming: {
        bite: duelBotActionDuration(ctx.rng),
        catch: duelBotActionDuration(ctx.rng),
      },
    },
    log: [
      ...appendLog(state, 'system', `Раунд ${state.round}. Заброс.`),
      { who: 'guest' as const, text: 'забрасывает удочку.' },
    ],
  };
}

function withSideOutcome(
  state: DuelCompetitionState,
  side: DuelCompetitionSide,
  outcome: DuelCompetitionOutcome,
  stage: 'waiting',
): DuelCompetitionState {
  if (side === 'host') {
    return {
      ...state,
      host: { ...state.host, outcome },
      contestState: { ...state.contestState, hostStage: stage },
    };
  }
  return {
    ...state,
    guest: { ...state.guest, outcome },
    contestState: { ...state.contestState, guestStage: stage },
  };
}

function withSideStage(
  contestState: RybalkaCompetitionState,
  side: DuelCompetitionSide,
  stage: 'catch',
): RybalkaCompetitionState {
  if (side === 'host') return { ...contestState, hostStage: stage };
  return { ...contestState, guestStage: stage };
}

function stopChance(state: DuelCompetitionState, side: DuelCompetitionSide, positionRaw: unknown): DuelCompetitionState {
  const position = typeof positionRaw === 'number' && Number.isFinite(positionRaw) ? positionRaw : -1;
  const stage = side === 'host' ? state.contestState.hostStage : state.contestState.guestStage;
  if (state.phase !== 'round' || (stage !== 'bite' && stage !== 'catch')) return state;
  const chances = sideChances(state, side);
  if (stage === 'bite') {
    const success = fishingChanceHit(chances.bite, position);
    if (success) {
      return {
        ...state,
        contestState: withSideStage(state.contestState, side, 'catch'),
        log: appendLog(state, side, 'поклёвка.'),
      };
    }
    const next = withSideOutcome(state, side, { bite: false, caught: false }, 'waiting');
    return finishRoundIfReady({ ...next, log: appendLog(state, side, 'без поклёвки.') });
  }
  const caught = fishingChanceHit(chances.catch, position);
  const next = withSideOutcome(state, side, { bite: true, caught }, 'waiting');
  return finishRoundIfReady({
    ...next,
    log: appendLog(state, side, caught ? 'поймал рыбу.' : 'сход.'),
  });
}

function guestAdvance(state: DuelCompetitionState): DuelCompetitionState {
  if (state.mode !== 'bot') return state;
  const { guestStage, guestPlan } = state.contestState;
  if (state.phase !== 'round' || guestStage === 'idle' || guestStage === 'done') return state;
  if (guestStage === 'casting') {
    if (guestPlan?.bite) {
      return {
        ...state,
        contestState: { ...state.contestState, guestStage: 'bite' },
        log: appendLog(state, 'guest', 'поклёвка.'),
      };
    }
    const outcome = guestOutcomeFor(guestPlan);
    const next: DuelCompetitionState = {
      ...state,
      guest: { ...state.guest, outcome },
      contestState: { ...state.contestState, guestStage: 'done' },
      log: appendLog(state, 'guest', 'без поклёвки.'),
    };
    return finishRoundIfReady(next);
  }
  if (guestStage === 'bite') {
    return {
      ...state,
      contestState: { ...state.contestState, guestStage: 'catch' },
      log: appendLog(state, 'guest', 'вываживает.'),
    };
  }
  const outcome = guestOutcomeFor(guestPlan);
  const next: DuelCompetitionState = {
    ...state,
    guest: { ...state.guest, outcome },
    contestState: { ...state.contestState, guestStage: 'done' },
    log: appendLog(state, 'guest', outcome.caught ? 'поймал рыбу.' : 'сход.'),
  };
  return finishRoundIfReady(next);
}

function drinkBeer(state: DuelCompetitionState, side: DuelCompetitionSide): DuelCompetitionState {
  const stage = side === 'host' ? state.contestState.hostStage : state.contestState.guestStage;
  const canDrink = state.phase === 'ready' || (state.mode === 'pvp' && state.phase === 'round' && (stage === 'ready' || stage === 'idle'));
  if (!canDrink) return state;
  if (state.mode === 'pvp' && side === 'guest') {
    const applied = applyDuelBeer(state.contestState.guestFatigue, state.contestState.guestIntoxication);
    return {
      ...state,
      contestState: {
        ...state.contestState,
        guestFatigue: applied.fatigue,
        guestIntoxication: applied.intoxication,
      },
      log: appendLog(state, 'guest', 'ПИВО: усталость −2, опьянение +1.'),
    };
  }
  const applied = applyDuelBeer(state.contestState.fatigue, state.contestState.intoxication);
  return {
    ...state,
    contestState: {
      ...state.contestState,
      fatigue: applied.fatigue,
      intoxication: applied.intoxication,
    },
    log: appendLog(state, 'system', 'ПИВО: усталость −2, опьянение +1.'),
  };
}

function resetForReady(state: DuelCompetitionState, round: number): DuelCompetitionState {
  return {
    ...state,
    round,
    phase: 'ready',
    host: { score: state.host.score },
    guest: { score: state.guest.score },
    winner: null,
    roundResult: undefined,
    contestState: {
      ...state.contestState,
      hostStage: 'ready',
      guestStage: 'idle',
      guestPlan: undefined,
      guestTiming: undefined,
    },
  };
}

export const duelCompetitionPlugin: MechanicPlugin<DuelCompetitionState, DuelCompetitionConfig> = {
  configSchema: duelCompetitionSchema,
  manifest: {
    id: 'duel-competition',
    version: '1.0.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'rybalka-competition',
    capabilities: ['assets', 'audio'],
    ui: { competition: true },
  },

  validate(config) {
    if (config.contest && config.contest !== 'rybalka') return ['unsupported contest'];
    if (config.mode && config.mode !== 'bot' && config.mode !== 'pvp') return ['unsupported mode'];
    if (config.targetScore !== undefined && (!Number.isFinite(config.targetScore) || config.targetScore < 1)) {
      return ['targetScore must be >= 1'];
    }
    return [];
  },

  createState(config) {
    return createInitialState(config);
  },

  view(state): CoreViewModel {
    const chances = competitionChances(state);
    const viewState: DuelCompetitionViewState = { ...state, ...chances };
    return {
      title: state.mode === 'pvp' ? 'РЫБАЦКОЕ СОРЕВНОВАНИЕ' : 'СОРЕВНОВАНИЕ С БОТОМ',
      presentation: 'rybalka-competition',
      body: [{
        type: 'activity',
        presentation: 'rybalka-competition',
        layout: {
          status: [],
          log: state.log.map((entry) => entry.text),
          actions: [],
        },
        state: viewState,
      }],
    };
  },

  reduce(state, event, ctx): PluginResult<DuelCompetitionState> {
    const type = (event as DuelCompetitionEvent).type;
    const side = state.mode === 'pvp' ? eventSide(event) : 'host';
    let next = state;
    if (type === 'start-round') next = startRound(state, ctx, side);
    else if (type === 'drink-beer') next = drinkBeer(state, side);
    else if (type === 'stop-chance') {
      const payload = (event as { payload?: { position?: unknown; side?: unknown } }).payload;
      next = stopChance(state, side, payload?.position);
    } else if (type === 'guest-advance') {
      next = guestAdvance(state);
    } else if (type === 'next-round') {
      if (state.phase === 'round-end' && !state.winner) next = resetForReady(state, state.round + 1);
    } else if (type === 'restart') {
      if (state.mode === 'pvp' && event.actor !== 'host') return { state, effects: [], status: 'active' };
      next = createInitialState({ contest: state.contest, mode: state.mode, targetScore: state.targetScore });
    }
    return { state: next, effects: [], status: 'active' };
  },
};
