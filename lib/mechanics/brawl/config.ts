import type {
  BrawlAbilityDef,
  BrawlCharacterDef,
  BrawlConfig,
  BrawlInventory,
  BrawlItemDef,
  BrawlOutcome,
} from './types';
import type { PluginContext } from '../../core/plugin';
import type { CoreEffect } from '../../core/types';
import { formatText } from './text';

export const DEFAULT_FINISH_DELAY_MS = 0;

export function itemDefinitions(config: BrawlConfig): readonly BrawlItemDef[] {
  return config.items ?? [];
}

export function itemById(config: BrawlConfig, id: string): BrawlItemDef | undefined {
  return itemDefinitions(config).find((item) => item.id === id);
}

export function availableItemIds(config: BrawlConfig): readonly string[] {
  return config.availableItems ?? itemDefinitions(config).map((item) => item.id);
}

export function itemAllowed(config: BrawlConfig, id: string): boolean {
  return availableItemIds(config).includes(id);
}

export function itemShortTitle(item: BrawlItemDef): string {
  return item.shortTitle ?? item.title;
}

function itemCount(ctx: PluginContext | undefined, item: BrawlItemDef): number {
  if (item.counterId) {
    return Math.max(0, Math.floor(ctx?.counters?.[item.counterId] ?? 0));
  }
  if (!item.itemId) return 0;
  return Math.max(0, Math.floor(ctx?.items?.[item.itemId]?.count ?? 0));
}

export function readInventory(config: BrawlConfig, ctx: PluginContext | undefined): BrawlInventory {
  const inventory: BrawlInventory = {};
  for (const item of itemDefinitions(config)) {
    inventory[item.id] = config.allowItems === true ? itemCount(ctx, item) : 0;
  }
  return inventory;
}

export function readItemCharges(
  config: BrawlConfig,
  ctx: PluginContext | undefined,
  inventory: BrawlInventory,
): BrawlInventory {
  const charges: BrawlInventory = {};
  for (const item of itemDefinitions(config)) {
    if (item.chargesPerBattle === undefined) continue;
    const available = config.allowItems === true ? Math.max(0, Math.floor(inventory[item.id] ?? 0)) : 0;
    charges[item.id] = Math.min(available, Math.max(0, Math.floor(item.chargesPerBattle)));
  }
  return charges;
}

export function consumeItem(
  item: BrawlItemDef,
  items: BrawlInventory,
): { items: BrawlInventory; effects: CoreEffect[] } {
  const count = Math.max(0, items[item.id] ?? 0);
  if (count <= 0) return { items, effects: [] };
  const next = { ...items, [item.id]: count - 1 };
  const effects: CoreEffect[] = [];
  if (item.counterId) {
    effects.push({ type: 'set_counter', id: item.counterId, value: count - 1 });
  } else if (item.itemId) {
    effects.push({ type: 'add_item', id: item.itemId, count: -1 });
  }
  return { items: next, effects };
}

export function itemNeedsTarget(config: BrawlConfig, item: BrawlItemDef): boolean {
  const custom = config.outcomes?.[item.id];
  if (custom) return custom.result === 'stun';
  return item.kind === 'smoke';
}

export function resolveItemOutcome(
  config: BrawlConfig,
  item: BrawlItemDef,
  text: Record<string, string>,
  targetName = '',
): BrawlOutcome {
  const custom = config.outcomes?.[item.id];
  const result = custom?.result ?? (item.kind === 'smoke' ? 'stun' : item.kind === 'sleep' ? 'win' : 'fail');
  const fallback = {
    win: 'itemWinDefault',
    lose: 'itemLoseDefault',
    scene: 'itemSceneDefault',
    fail: 'itemFailDefault',
    stun: 'itemStunDefault',
  }[result];
  const defaultMessage = result === 'stun'
    ? formatText(text, 'itemStunDefault', { target: targetName })
    : item.kind === 'sleep' && result === 'win'
      ? formatText(text, 'itemSleepWin')
      : formatText(text, fallback);
  return {
    result,
    ...(custom?.scene ? { scene: custom.scene } : {}),
    message: custom?.message ?? defaultMessage,
  };
}

export function characterById(config: BrawlConfig, id: string): BrawlCharacterDef | undefined {
  return config.characters?.[id];
}

export function abilityById(config: BrawlConfig, id: string): BrawlAbilityDef | undefined {
  return config.abilities?.[id];
}

export function debuffTitle(config: BrawlConfig, id: string): string {
  return config.debuffs?.[id]?.title ?? id;
}

export function coinChance(coins: number, need: number): number {
  const n = Math.max(1, Math.floor(coins));
  const h = Math.max(1, Math.floor(need));
  if (h > n) return 0;
  let favorable = 0;
  for (let k = h; k <= n; k += 1) {
    let combinations = 1;
    for (let i = 1; i <= k; i += 1) {
      combinations = (combinations * (n - i + 1)) / i;
    }
    favorable += combinations;
  }
  return favorable / 2 ** n;
}

export function percent(chance: number): string {
  return `${Math.round(chance * 100)}%`;
}
