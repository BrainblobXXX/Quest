/** Чистая логика одиночной «Рыбацкой дуэли»: игрок против бота до 3 очков. */

export const RYBALKA_DUEL_TARGET = 3;
export const RYBALKA_DUEL_BASE_BITE = 0.9;
export const RYBALKA_DUEL_BASE_CATCH = 0.72;
export const RYBALKA_DUEL_MAX_FATIGUE = 10;
export const RYBALKA_DUEL_MAX_INTOXICATION = 10;
export const RYBALKA_DUEL_BEER_FATIGUE = 2;
/** Скрытый бонус бота к шансам: он не устаёт и ловит чуть лучше игрока. */
export const RYBALKA_DUEL_BOT_ADVANTAGE = 1.12;

export type RybalkaDuelPhase = 'ready' | 'bite' | 'catch' | 'round-end' | 'finished';

export type RybalkaDuelRoundResult = {
  round: number;
  playerBite: boolean;
  playerCaught: boolean;
  botBite: boolean;
  botCaught: boolean;
  playerPoint: boolean;
  botPoint: boolean;
};

export type RybalkaDuelWinner = 'player' | 'bot' | null;

export function duelRoundFactor(round: number): number {
  // Каждый следующий раунд уменьшает шанс на 10%; ниже 15% не опускаемся.
  return Math.max(0.15, 0.9 ** Math.max(0, round - 1));
}

export function duelChance(base: number, fatigue: number, round: number, maxFatigue = RYBALKA_DUEL_MAX_FATIGUE): number {
  const fatigueRatio = Math.max(0, Math.min(1, maxFatigue > 0 ? fatigue / maxFatigue : 0));
  const value = base * (1 - fatigueRatio * 0.8) * duelRoundFactor(round);
  return Math.max(0.05, Math.min(1, value));
}

export function duelBotChance(base: number, round: number): number {
  return Math.min(0.98, duelChance(base, 0, round) * RYBALKA_DUEL_BOT_ADVANTAGE);
}

export function duelRingSpeed(intoxication: number, maxIntoxication = RYBALKA_DUEL_MAX_INTOXICATION): number {
  const ratio = Math.max(0, Math.min(1, maxIntoxication > 0 ? intoxication / maxIntoxication : 0));
  return (75 + ratio * 75) * 1.32;
}

export function applyDuelBeer(fatigue: number, intoxication: number): { fatigue: number; intoxication: number } {
  return {
    fatigue: Math.max(0, fatigue - RYBALKA_DUEL_BEER_FATIGUE),
    intoxication: Math.min(RYBALKA_DUEL_MAX_INTOXICATION, intoxication + 1),
  };
}

export function duelBotActionDuration(random: () => number = Math.random): number {
  // Анимация действий бота длится от 5 до 8 секунд.
  return 5 + Math.max(0, Math.min(0.999999, random())) * 3;
}

export function rollDuelBot(round: number, random: () => number = Math.random): { bite: boolean; caught: boolean } {
  const bite = random() < duelBotChance(RYBALKA_DUEL_BASE_BITE, round);
  const caught = bite && random() < duelBotChance(RYBALKA_DUEL_BASE_CATCH, round);
  return { bite, caught };
}

export function duelRoundScore(playerCaught: boolean, botCaught: boolean): { playerPoint: boolean; botPoint: boolean } {
  if (playerCaught === botCaught) return { playerPoint: false, botPoint: false };
  return { playerPoint: playerCaught, botPoint: botCaught };
}

export function duelWinner(playerScore: number, botScore: number, targetScore: number = RYBALKA_DUEL_TARGET): RybalkaDuelWinner {
  if (playerScore >= targetScore) return 'player';
  if (botScore >= targetScore) return 'bot';
  return null;
}
