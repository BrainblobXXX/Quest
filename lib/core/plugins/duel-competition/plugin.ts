import type { MechanicPlugin, PluginContext, PluginResult } from '../../plugin';
import type { CoreViewModel } from '../../view';
import { fishingChanceHit } from '../../fishingChance';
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
  RYBALKA_DUEL_MAX_INTOXICATION,
  RYBALKA_DUEL_TARGET,
} from '../../../rybalkaCompetition';
import type {
  DuelCompetitionConfig,
  DuelCompetitionEvent,
  DuelCompetitionOutcome,
  DuelCompetitionState,
  DuelCompetitionViewState,
  RybalkaCompetitionGuestStage,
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
      hostStage: 'ready',
      guestStage: 'idle',
    },
  };
}

function guestOutcomeFor(plan: DuelCompetitionOutcome | undefined): DuelCompetitionOutcome {
  return plan ?? { bite: false, caught: false };
}

function finishRoundIfReady(state: DuelCompetitionState): DuelCompetitionState {
  if (state.phase !== 'round' || !state.host.outcome || !state.guest.outcome) return state;
  const points = duelRoundScore(state.host.outcome.caught, state.guest.outcome.caught);
  const hostScore = state.host.score + (points.playerPoint ? 1 : 0);
  const guestScore = state.guest.score + (points.botPoint ? 1 : 0);
  const winner = duelWinner(hostScore, guestScore);
  const winnerSide = winner === 'player' ? 'host' : winner === 'bot' ? 'guest' : null;
  const roundResult = {
    round: state.round,
    hostOutcome: state.host.outcome,
    guestOutcome: state.guest.outcome,
    hostPoint: points.playerPoint,
    guestPoint: points.botPoint,
  };
  const nextFatigue = Math.min(RYBALKA_DUEL_MAX_FATIGUE, state.contestState.fatigue + 1);
  return {
    ...state,
    host: { ...state.host, score: hostScore },
    guest: { ...state.guest, score: guestScore },
    winner: winnerSide,
    roundResult,
    phase: winnerSide ? 'finished' : 'round-end',
    contestState: { ...state.contestState, fatigue: nextFatigue },
    log: appendLog(state, 'system', `Раунд ${state.round}: ${hostScore} : ${guestScore}.`),
  };
}

function hostChances(state: DuelCompetitionState) {
  const { fatigue, intoxication } = state.contestState;
  return {
    hostBiteChance: duelChance(RYBALKA_DUEL_BASE_BITE, fatigue, state.round),
    hostCatchChance: duelChance(RYBALKA_DUEL_BASE_CATCH, fatigue, state.round),
    guestBiteChance: duelBotChance(RYBALKA_DUEL_BASE_BITE, state.round),
    guestCatchChance: duelBotChance(RYBALKA_DUEL_BASE_CATCH, state.round),
    ringSpeed: duelRingSpeed(intoxication),
  };
}

function startRound(state: DuelCompetitionState, ctx: PluginContext): DuelCompetitionState {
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

function stopChance(state: DuelCompetitionState, positionRaw: unknown): DuelCompetitionState {
  const position = typeof positionRaw === 'number' && Number.isFinite(positionRaw) ? positionRaw : -1;
  const { hostStage } = state.contestState;
  if (state.phase !== 'round' || (hostStage !== 'bite' && hostStage !== 'catch')) return state;
  const chances = hostChances(state);
  if (hostStage === 'bite') {
    const success = fishingChanceHit(chances.hostBiteChance, position);
    if (success) {
      return {
        ...state,
        contestState: { ...state.contestState, hostStage: 'catch' },
        log: appendLog(state, 'host', 'поклёвка.'),
      };
    }
    const next: DuelCompetitionState = {
      ...state,
      host: { ...state.host, outcome: { bite: false, caught: false } },
      contestState: { ...state.contestState, hostStage: 'waiting' },
      log: appendLog(state, 'host', 'без поклёвки.'),
    };
    return finishRoundIfReady(next);
  }
  const caught = fishingChanceHit(chances.hostCatchChance, position);
  const next: DuelCompetitionState = {
    ...state,
    host: { ...state.host, outcome: { bite: true, caught } },
    contestState: { ...state.contestState, hostStage: 'waiting' },
    log: appendLog(state, 'host', caught ? 'поймал рыбу.' : 'сход.'),
  };
  return finishRoundIfReady(next);
}

function guestAdvance(state: DuelCompetitionState): DuelCompetitionState {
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
  manifest: {
    id: 'duel-competition',
    version: '1.0.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'rybalka-competition',
    capabilities: ['assets', 'audio'],
  },

  validate(config) {
    if (config.contest && config.contest !== 'rybalka') return ['unsupported contest'];
    if (config.targetScore !== undefined && (!Number.isFinite(config.targetScore) || config.targetScore < 1)) {
      return ['targetScore must be >= 1'];
    }
    return [];
  },

  createState(config) {
    return createInitialState(config);
  },

  view(state): CoreViewModel {
    const chances = hostChances(state);
    const viewState: DuelCompetitionViewState = { ...state, ...chances };
    return {
      title: 'СОРЕВНОВАНИЕ С БОТОМ',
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
    let next = state;
    if (type === 'start-round') next = startRound(state, ctx);
    else if (type === 'drink-beer') {
      if (state.phase === 'ready') {
        const applied = applyDuelBeer(state.contestState.fatigue, state.contestState.intoxication);
        next = {
          ...state,
          contestState: {
            ...state.contestState,
            fatigue: applied.fatigue,
            intoxication: applied.intoxication,
          },
          log: appendLog(state, 'system', 'ПИВО: усталость −2, опьянение +1.'),
        };
      }
    } else if (type === 'stop-chance') {
      const payload = (event as { payload?: { position?: unknown } }).payload;
      next = stopChance(state, payload?.position);
    } else if (type === 'guest-advance') {
      next = guestAdvance(state);
    } else if (type === 'next-round') {
      if (state.phase === 'round-end' && !state.winner) next = resetForReady(state, state.round + 1);
    } else if (type === 'restart') {
      next = createInitialState({ contest: state.contest, targetScore: state.targetScore });
    }
    return { state: next, effects: [], status: 'active' };
  },
};
