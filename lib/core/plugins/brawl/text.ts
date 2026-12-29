import type { BrawlConfig } from './types';

/** Английский fallback: книга задаёт свои строки через `config.text`. */
export const DEFAULT_TEXT: Record<string, string> = {
  title: 'BRAWL',
  round: 'ROUND',
  hp: 'HP',
  turn: 'TURN',
  order: 'ORDER',
  headsWord: 'heads',
  tailsWord: 'tails',
  successWord: 'hit',
  failureWord: 'blocked',
  checkLog: '{actor} → {target}: {faces} ({heads}/{coins} {headsWord}) — {result}.',
  orderLog: 'Turn order: {order}.',
  turnStart: "{actor}'s turn.",
  abilityUse: '{actor} uses "{ability}" on {target}.',
  hitLog: '{target}: −{damage} HP.',
  debuffLog: '{target}: {debuff}.',
  blockLog: '{target} blocks the attack.',
  vulnerableLog: '{target} is vulnerable: the attack cannot be blocked.',
  weakNote: '{actor} is weak: damage reduced to {damage}.',
  bleedLog: '{actor} bleeds: -1 HP.',
  stunSkipLog: '{actor} is stunned and skips the turn.',
  stunResistLog: '{target} resists the stun.',
  stunResistTitle: 'Stun resistance',
  defeatLog: '{actor} is defeated.',
  finishWin: 'Victory!',
  finishLose: 'Defeat...',
  finishScene: 'The fight is over.',
  itemUse: '{actor} uses {item}.',
  itemTarget: 'Target: {target}.',
  itemStunDefault: '{target} is stunned.',
  itemWinDefault: 'The item decides the fight.',
  itemLoseDefault: 'The item backfires...',
  itemSceneDefault: 'You use the item and leave the fight.',
  itemFailDefault: 'The item has no effect.',
  itemSleepWin: 'The enemy falls asleep.',
  itemHealLog: '{actor} restores {healed} HP.',
  itemBeltLog: 'The next hit against you will be blocked.',
  invisibleTitle: 'Invisible',
  chanceLabel: '{label}: {chance}%',
  abilityAction: '{ability} ({damage})',
  abilityTarget: '{ability} → {target}',
  abilityDetail: 'Damage {damage} · chance {chance}',
  abilityDetailDebuff: 'Damage {damage} · chance {chance} · {debuff}',
  abilityActionArea: '{ability} ({damage}) — all enemies',
  abilityDetailArea: 'Damage {damage} · 50% chance each',
  abilityDetailAreaDebuff: 'Damage {damage} · 50% chance each · {debuff}',
  allTargets: 'All enemies',
  areaCheckLabel: '{actor} → all enemies',
  areaCheckLog: '{actor} → all enemies: {faces}.',
  itemAction: '{item} ×{count}',
};

export function resolveText(config: BrawlConfig): Record<string, string> {
  return { ...DEFAULT_TEXT, ...(config.text ?? {}) };
}

export function formatText(
  text: Record<string, string>,
  key: string,
  vars: Record<string, string | number> = {},
  fallback?: string,
): string {
  const template = text[key] ?? DEFAULT_TEXT[key] ?? fallback ?? key;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => (
    name in vars ? String(vars[name]) : `{${name}}`
  ));
}
