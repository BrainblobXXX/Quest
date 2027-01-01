import type { MechanicPlugin, PluginContext, PluginResult } from '../../../core/plugin';
import type { CoreViewModel } from '../../../core/view';
import steelRatArenaSchema from './schema.json';
import { brawlPlugin, type BrawlConfig, type BrawlState } from '../../../mechanics/brawl';
import {
  STEEL_RAT_ARENA_BACKGROUND,
  STEEL_RAT_ARENA_MAX_HP_BONUS,
  STEEL_RAT_ARENA_SHOP,
  STEEL_RAT_ARENA_START_HP,
  STEEL_RAT_ARENA_START_MONEY,
  STEEL_RAT_ARENA_START_WEAPONS,
  STEEL_RAT_ARENA_TOTAL_WAVES,
  steelRatArenaMaxHp,
  steelRatArenaWave,
  steelRatArenaWaveLoot,
  type SteelRatArenaShopOffer,
} from './data';
import type {
  SteelRatArenaConfig,
  SteelRatArenaInventory,
  SteelRatArenaState,
  SteelRatArenaViewState,
  SteelRatArenaWeaponId,
} from './types';

const WEAPON_IDS: readonly SteelRatArenaWeaponId[] = ['knife', 'sword', 'morning_star', 'staff'];
const INVENTORY_IDS: readonly (keyof SteelRatArenaInventory)[] = ['smoke', 'sleep', 'medkit', 'belt'];

function initialState(config: SteelRatArenaConfig): SteelRatArenaState {
  return {
    phase: 'intro',
    waveNumber: 1,
    money: STEEL_RAT_ARENA_START_MONEY,
    hp: STEEL_RAT_ARENA_START_HP,
    hpBonus: 0,
    armor: false,
    weapons: [...STEEL_RAT_ARENA_START_WEAPONS],
    inventory: { smoke: 0, sleep: 0, medkit: 1, belt: 0 },
    lastLoot: 0,
    brawlConfig: config.brawl,
    log: [],
  };
}

function maxHpOf(state: SteelRatArenaState): number {
  return steelRatArenaMaxHp(state);
}

function inventoryFromBattle(state: SteelRatArenaState, battle: BrawlState): SteelRatArenaInventory {
  const inventory = { ...state.inventory };
  for (const id of INVENTORY_IDS) {
    const count = battle.items[id];
    if (typeof count === 'number') inventory[id] = Math.max(0, Math.floor(count));
  }
  return inventory;
}

function arenaBattleConfig(state: SteelRatArenaState, waveNumber: number, base: BrawlConfig): BrawlConfig {
  const wave = steelRatArenaWave(waveNumber);
  const characters = { ...(base.characters ?? {}) };
  for (const [id, hp] of Object.entries(wave.hp ?? {})) {
    const character = characters[id];
    if (character) characters[id] = { ...character, hp };
  }
  const items = (base.items ?? []).map((item) => (
    item.id === 'medkit' && item.chargesPerBattle !== undefined
      ? { ...item, chargesPerBattle: Math.max(1, Math.floor(state.inventory.medkit)) }
      : item
  ));
  return {
    ...base,
    background: STEEL_RAT_ARENA_BACKGROUND,
    party: [state.armor ? 'player_armour' : 'player'],
    enemies: wave.enemies,
    characters,
    ...(items.length > 0 ? { items } : {}),
    allowItems: true,
    availableItems: ['smoke', 'sleep', 'medkit', 'belt'],
    outcomes: {
      ...(base.outcomes ?? {}),
      smoke: { result: 'stun', message: 'Дымовая граната оглушает противника.' },
      sleep: { result: 'stun', message: 'Сонная граната оглушает противника.' },
    },
    winScene: '__arena_win',
    loseScene: '__arena_lose',
  };
}

function arenaBattleContext(state: SteelRatArenaState, ctx: PluginContext): PluginContext {
  const items: Record<string, { count: number }> = {
    smoke_grenade: { count: state.inventory.smoke },
    sleep_grenade: { count: state.inventory.sleep },
    medkit: { count: state.inventory.medkit },
    invisible_belt: { count: state.inventory.belt > 0 ? 1 : 0 },
    chainmail: { count: state.armor ? 1 : 0 },
    helmet: { count: state.armor ? 1 : 0 },
  };
  for (const id of WEAPON_IDS) {
    items[id] = { count: state.weapons.includes(id) ? 1 : 0 };
  }
  return {
    ...ctx,
    items,
    counters: { ...ctx.counters, belt_charges: state.inventory.belt },
    initialCounters: { ...ctx.initialCounters, belt_charges: state.inventory.belt },
    flags: {},
    encounters: {},
  };
}

function startWave(state: SteelRatArenaState, waveNumber: number, ctx: PluginContext): SteelRatArenaState {
  const wave = steelRatArenaWave(waveNumber);
  const battleConfig = arenaBattleConfig(state, waveNumber, state.brawlConfig);
  const battle = brawlPlugin.createState?.(battleConfig, arenaBattleContext(state, ctx));
  if (!battle) throw new Error('arena: brawl plugin did not create a state');
  const hp = Math.max(1, Math.min(state.hp, maxHpOf(state)));
  return {
    ...state,
    phase: 'battle',
    waveNumber,
    battle: {
      ...battle,
      participants: battle.participants.map((participant) => (
        participant.side === 'party'
          ? { ...participant, hp, maxHp: maxHpOf(state) }
          : participant
      )),
    },
    battleConfig,
    log: [...state.log, `Волна ${wave.wave}: ${wave.title}.`],
  };
}

function startShop(state: SteelRatArenaState, battle: BrawlState): SteelRatArenaState {
  const wave = steelRatArenaWave(state.waveNumber);
  const loot = steelRatArenaWaveLoot(wave.wave, wave.boss === true);
  const party = battle.participants.find((participant) => participant.side === 'party');
  const hp = Math.max(0, party?.hp ?? state.hp);
  const inventory = inventoryFromBattle(state, battle);
  const finished = wave.wave >= STEEL_RAT_ARENA_TOTAL_WAVES;
  return {
    ...state,
    phase: finished ? 'victory' : 'shop',
    hp,
    inventory,
    money: state.money + loot,
    lastLoot: loot,
    battle: undefined,
    battleConfig: undefined,
    log: [
      ...state.log,
      finished
        ? `Волна ${wave.wave} пройдена. Арена покорена!`
        : `Волна ${wave.wave} пройдена. Добыча: +${loot} монет.`,
    ],
  };
}

function finishDefeat(state: SteelRatArenaState, battle: BrawlState): SteelRatArenaState {
  const party = battle.participants.find((participant) => participant.side === 'party');
  return {
    ...state,
    phase: 'defeat',
    hp: Math.max(0, party?.hp ?? 0),
    inventory: inventoryFromBattle(state, battle),
    battle: undefined,
    battleConfig: undefined,
    log: [...state.log, `Поражение на волне ${state.waveNumber}.`],
  };
}

function buyOffer(state: SteelRatArenaState, offer: SteelRatArenaShopOffer): SteelRatArenaState {
  if (state.phase !== 'shop' || state.money < offer.price) return state;
  if (offer.kind === 'item') {
    const id = offer.id as keyof SteelRatArenaInventory;
    if (!INVENTORY_IDS.includes(id)) return state;
    const max = offer.max ?? 3;
    if (state.inventory[id] >= max) return state;
    return {
      ...state,
      money: state.money - offer.price,
      inventory: { ...state.inventory, [id]: state.inventory[id] + 1 },
      log: [...state.log, `Куплено: ${offer.title}.`],
    };
  }
  if (offer.kind === 'weapon') {
    const id = offer.id as SteelRatArenaWeaponId;
    if (!WEAPON_IDS.includes(id) || state.weapons.includes(id)) return state;
    return {
      ...state,
      money: state.money - offer.price,
      weapons: [...state.weapons, id],
      log: [...state.log, `Куплено оружие: ${offer.title}.`],
    };
  }
  if (offer.kind === 'armor') {
    if (state.armor) return state;
    const hp = Math.min(maxHpOf({ ...state, armor: true }), state.hp + 3);
    return {
      ...state,
      money: state.money - offer.price,
      armor: true,
      hp,
      log: [...state.log, 'Куплена броня: кольчуга и шлем.'],
    };
  }
  if (offer.kind === 'upgrade') {
    if (state.hpBonus >= STEEL_RAT_ARENA_MAX_HP_BONUS) return state;
    return {
      ...state,
      money: state.money - offer.price,
      hpBonus: state.hpBonus + 1,
      hp: state.hp + 1,
      log: [...state.log, 'Куплена закалка: +1 к максимальному HP.'],
    };
  }
  if (offer.kind === 'heal') {
    const maxHp = maxHpOf(state);
    if (state.hp >= maxHp) return state;
    return {
      ...state,
      money: state.money - offer.price,
      hp: maxHp,
      log: [...state.log, 'Куплена передышка: HP полностью восстановлено.'],
    };
  }
  return state;
}

function viewStateOf(state: SteelRatArenaState): SteelRatArenaViewState {
  const { brawlConfig: _brawlConfig, battle: _battle, battleConfig: _battleConfig, ...rest } = state;
  return {
    ...rest,
    maxHp: maxHpOf(state),
    offers: STEEL_RAT_ARENA_SHOP,
    totalWaves: STEEL_RAT_ARENA_TOTAL_WAVES,
    waveTitle: steelRatArenaWave(state.waveNumber).title,
  };
}

export const steelRatArenaPlugin: MechanicPlugin<SteelRatArenaState, SteelRatArenaConfig> = {
  manifest: {
    id: 'steel-rat-arena',
    version: '1.0.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'steel-rat-arena',
    capabilities: ['assets', 'audio'],
    ui: { competition: true },
  },

  configSchema: steelRatArenaSchema,


  validate(config) {
    if (!config || typeof config !== 'object') return ['config must be an object'];
    if (!config.brawl || typeof config.brawl !== 'object') return ['brawl config is required'];
    const baseState = initialState(config);
    const errors: string[] = [];
    for (let wave = 1; wave <= STEEL_RAT_ARENA_TOTAL_WAVES; wave += 1) {
      const waveConfig = arenaBattleConfig(baseState, wave, config.brawl);
      for (const message of brawlPlugin.validate?.(waveConfig) ?? []) {
        errors.push(`brawl.wave${wave}.${message}`);
      }
    }
    return errors;
  },

  createState(config) {
    return initialState(config);
  },

  view(state): CoreViewModel {
    const battleView = state.battle ? brawlPlugin.view?.(state.battle) : undefined;
    const viewState = viewStateOf(state);
    return {
      title: 'АРЕНА СЕЙДИ-САДИСТИК',
      presentation: 'steel-rat-arena',
      body: [{
        type: 'activity',
        presentation: 'steel-rat-arena',
        layout: { status: [], log: state.log, actions: [] },
        state: {
          ...viewState,
          ...(battleView ? { battleView } : {}),
        },
      }],
    };
  },

  reduce(state, event, ctx): PluginResult<SteelRatArenaState> {
    const type = event.type;
    let next = state;

    if (type === 'start' && state.phase === 'intro') {
      // Конфиг brawl передаётся в activity-конфиге; берём его из события-контекста
      // через сохранённую копию в state при создании.
      next = startWave(state, 1, ctx);
    } else if (type === 'next-wave' && state.phase === 'shop') {
      next = startWave(state, state.waveNumber + 1, ctx);
    } else if (type === 'restart') {
      next = initialState({ brawl: state.brawlConfig });
    } else if (type === 'buy') {
      const id = (event.payload as { id?: string } | undefined)?.id;
      const offer = STEEL_RAT_ARENA_SHOP.find((item) => item.id === id);
      if (offer) next = buyOffer(state, offer);
    } else if (type === 'battle' && state.phase === 'battle' && state.battle) {
      const payload = event.payload as { type?: string; payload?: unknown } | undefined;
      if (payload?.type) {
        const result = brawlPlugin.reduce(
          state.battle,
          { type: payload.type, ...(payload.payload === undefined ? {} : { payload: payload.payload }) },
          arenaBattleContext(state, ctx),
        );
        const resultKind = (result.outcome as { result?: string } | undefined)?.result ?? result.state.done;
        if (resultKind === 'win') {
          next = startShop({ ...state, battle: result.state }, result.state);
        } else if (resultKind === 'lose') {
          next = finishDefeat(state, result.state);
        } else {
          next = { ...state, battle: result.state };
        }
      }
    }

    return { state: next, effects: [], status: 'active' };
  },
};

