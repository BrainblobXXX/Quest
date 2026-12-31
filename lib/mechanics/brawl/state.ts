import type {
  BrawlCheck,
  BrawlConfig,
  BrawlParticipant,
  BrawlSide,
  BrawlState,
  BrawlStatuses,
} from './types';
import type { PluginContext } from '../../core/plugin';
import { abilityById, characterById, coinChance } from './config';
import { formatText, resolveText } from './text';

export function coinFlip(ctx: PluginContext | undefined): boolean {
  const rng = ctx?.rng ?? Math.random;
  return rng() < 0.5;
}

export function coinIndex(ctx: PluginContext | undefined, maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  let bits = 1;
  while (2 ** bits < maxExclusive) bits += 1;
  let value = 0;
  do {
    value = 0;
    for (let i = 0; i < bits; i += 1) {
      value = (value << 1) | (coinFlip(ctx) ? 1 : 0);
    }
  } while (value >= maxExclusive);
  return value;
}

function shuffleByCoins(ids: readonly string[], ctx: PluginContext | undefined): string[] {
  const result = [...ids];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = coinIndex(ctx, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function participantById(state: BrawlState, id: string | undefined): BrawlParticipant | undefined {
  return id ? state.participants.find((participant) => participant.id === id) : undefined;
}

export function currentParticipant(state: BrawlState): BrawlParticipant | undefined {
  return participantById(state, state.order[state.turnIndex]);
}

/** Игрок управляет только персонажем player; союзники ходят под управлением бота. */
export function isPlayerCharacterId(config: BrawlConfig, characterId: string): boolean {
  const playerId = config.playerCharacterId ?? 'player';
  const armoredId = config.armoredPlayerCharacterId ?? 'player_armour';
  return characterId === playerId || characterId === armoredId;
}

export function isPlayerControlled(participant: BrawlParticipant): boolean {
  if (participant.controlled !== undefined) return participant.controlled;
  return participant.side === 'party' && (participant.characterId === 'player' || participant.characterId === 'player_armour');
}

export function livingParticipants(state: BrawlState, side?: BrawlSide): BrawlParticipant[] {
  return state.participants.filter((participant) => participant.hp > 0 && (!side || participant.side === side));
}

export function buildOrder(participants: readonly BrawlParticipant[], ctx: PluginContext | undefined): string[] {
  const alive = [...participants].filter((participant) => participant.hp > 0).sort((a, b) => a.hp - b.hp);
  const order: string[] = [];
  let index = 0;
  while (index < alive.length) {
    let end = index + 1;
    while (end < alive.length && alive[end].hp === alive[index].hp) end += 1;
    const group = alive.slice(index, end).map((participant) => participant.id);
    order.push(...shuffleByCoins(group, ctx));
    index = end;
  }
  return order;
}

export function createParticipants(config: BrawlConfig, ctx: PluginContext | undefined): BrawlParticipant[] {
  const playerId = config.playerCharacterId ?? 'player';
  const armoredId = config.armoredPlayerCharacterId ?? 'player_armour';
  const partyIds = config.party ?? [playerId];
  const sides: Array<{ side: BrawlSide; ids: readonly string[] }> = [
    { side: 'party', ids: partyIds },
    { side: 'enemies', ids: config.enemies },
  ];
  const armorItemIds = config.playerArmorItemIds ?? ['chainmail', 'helmet'];
  const hasArmor = armorItemIds.length > 0 && armorItemIds.every((id) => (ctx?.items?.[id]?.count ?? 0) > 0);
  const resolveCharacterId = (side: BrawlSide, characterId: string): string => {
    if (side !== 'party') return characterId;
    if (isPlayerCharacterId(config, characterId)) {
      return hasArmor && config.characters?.[armoredId] ? armoredId : playerId;
    }
    return characterId;
  };
  const participants: BrawlParticipant[] = [];
  for (const { side, ids } of sides) {
    const resolvedIds = ids.map((id) => resolveCharacterId(side, id));
    const occurrences = new Map<string, number>();
    resolvedIds.forEach((characterId, index) => {
      const character = characterById(config, characterId);
      if (!character) throw new Error(`E_BRAWL_CHARACTER:${characterId}`);
      const occurrence = (occurrences.get(characterId) ?? 0) + 1;
      occurrences.set(characterId, occurrence);
      const sameSideCount = resolvedIds.filter((id) => id === characterId).length;
      const name = sameSideCount > 1 ? `${character.name} ${occurrence}` : character.name;
      const equipmentAbilities = side === 'party' && isPlayerCharacterId(config, characterId)
        ? Object.entries(config.equipmentAbilities ?? {}).flatMap(([itemId, abilityIds]) => (
          (ctx?.items?.[itemId]?.count ?? 0) > 0 ? abilityIds : []
        ))
        : [];
      const abilities = Array.from(new Set([
        ...character.abilities,
        ...equipmentAbilities.filter((abilityId) => Boolean(abilityById(config, abilityId))),
      ]));
      participants.push({
        id: `${side}:${index}:${characterId}`,
        characterId,
        name,
        side,
        hp: character.hp,
        maxHp: character.hp,
        sprite: character.sprite,
        abilities,
        controlled: side === 'party' && isPlayerCharacterId(config, characterId),
        statuses: {},
        visual: 'passive',
      });
    });
  }
  return participants;
}

export function rollCoins(ctx: PluginContext | undefined, text: Record<string, string>, coins = 3): {
  faces: string[];
  heads: number;
} {
  const headsWord = formatText(text, 'headsWord');
  const tailsWord = formatText(text, 'tailsWord');
  const faces: string[] = [];
  let heads = 0;
  for (let i = 0; i < coins; i += 1) {
    if (coinFlip(ctx)) {
      faces.push(headsWord);
      heads += 1;
    } else {
      faces.push(tailsWord);
    }
  }
  return { faces, heads };
}

export function makeCheck(label: string, heads: number, coins = 3, need = 2, faces: readonly string[] = []): BrawlCheck {
  return {
    label,
    coins,
    heads,
    need,
    faces,
    success: heads >= need,
    chance: coinChance(coins, need),
  };
}

export function statusTitles(statuses: BrawlStatuses, text: Record<string, string>, debuffs: BrawlConfig['debuffs']): string[] {
  const titles: string[] = [];
  for (const id of ['bleed', 'stun', 'weak', 'vulnerable'] as const) {
    if (statuses[id]) titles.push(debuffs?.[id]?.title ?? id);
  }
  if (statuses.invisible) titles.push(formatText(text, 'invisibleTitle'));
  if (statuses.stunResist) titles.push(formatText(text, 'stunResistTitle'));
  return titles;
}

export function getText(config: BrawlConfig): Record<string, string> {
  return resolveText(config);
}
