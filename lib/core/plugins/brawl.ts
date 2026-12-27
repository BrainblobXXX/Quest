import type { CoreEffect } from '../types';
import type { MechanicPlugin, PluginContext, PluginEvent, PluginResult } from '../plugin';
import type { CoreActivityAction, CoreActivityLayout, CoreViewModel } from '../view';

export type BrawlWeapon = {
  id: string;
  title: string;
  damage: number;
  defense: number;
  icon?: string;
};

export type BrawlIntentKind = 'attack' | 'grab' | 'stun';

export type BrawlIntent = {
  id: string;
  title: string;
  kind?: BrawlIntentKind;
  damage?: number;
  /** Для намерения-проверки (например, оглушения). */
  coins?: number;
  need?: number;
};

export type BrawlTraits = {
  armor?: number;
  /** Сонная граната не действует на такого врага. */
  gasImmune?: boolean;
  counterOnDodge?: number;
  dodgePenalty?: number;
  rage?: { threshold: number; damageBonus: number };
};

export type BrawlEnemyConfig = {
  id: string;
  name: string;
  hp: number;
  sprite?: string;
  intents: readonly BrawlIntent[];
  traits?: BrawlTraits;
};

export type BrawlGrenadeId = 'smoke_grenade' | 'sleep_grenade';

export type BrawlItemId = BrawlGrenadeId | 'invisible_belt' | 'medkit';

export type BrawlGrenadeOutcomeResult = 'win' | 'lose' | 'fail' | 'stun' | 'scene';

export type BrawlGrenadeOutcome = {
  result: BrawlGrenadeOutcomeResult;
  /** Куда перейти, если result === 'scene'. */
  scene?: string;
  message?: string;
};

export type BrawlConfig = {
  enemy: BrawlEnemyConfig;
  weapon: BrawlWeapon;
  allowItems?: boolean;
  /** Спрайт игрока; по умолчанию assets/enemies/player/player.json. */
  playerSprite?: string;
  /** Какие предметы доступны в бою. По умолчанию все. */
  itemIds?: readonly BrawlItemId[];
  /** Сюжетно-детерминированные исходы гранат. По умолчанию сонная усыпляет, дымовая срывает ход. */
  grenadeOutcomes?: Partial<Record<BrawlGrenadeId, BrawlGrenadeOutcome>>;
  background?: string;
  winScene: string;
  loseScene: string;
  heroHp?: number;
  heroMaxHp?: number;
  anger?: number;
  maxAnger?: number;
};

export type BrawlInventory = {
  smoke: number;
  sleep: number;
  belt: number;
  medkit: number;
};

export type BrawlCheck = {
  label: string;
  coins: number;
  heads: number;
  need: number;
  success: boolean;
  chance: number;
};

export type BrawlEnemyState = {
  id: string;
  name: string;
  hp: number;
  maxHp: number;
  sprite?: string;
  intents: readonly BrawlIntent[];
  traits?: BrawlTraits;
};

export type BrawlVisual = 'passive' | 'attack' | 'block' | 'death';

export type BrawlState = {
  config: BrawlConfig;
  round: number;
  heroHp: number;
  heroMaxHp: number;
  anger: number;
  maxAnger: number;
  enemy: BrawlEnemyState;
  /** Текущее намерение врага; undefined — если у врага нет намерений. */
  intent?: BrawlIntent;
  heroSkipNext: boolean;
  heroVisual: BrawlVisual;
  enemyVisual: BrawlVisual;
  items: BrawlInventory;
  log: string[];
  lastCheck?: BrawlCheck;
  done?: 'win' | 'lose' | 'scene';
};

const DEFAULT_HERO_HP = 8;
const DEFAULT_PLAYER_SPRITE = 'assets/enemies/player/player.json';
const DEFAULT_ANGER = 2;
const DEFAULT_MAX_ANGER = 3;
const TRICK_DAMAGE = 1;
const MEDKIT_HEAL = 3;

/** Вероятность успеха при `coins` монетах и `need` орлах. */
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

function percent(chance: number): string {
  return `${Math.round(chance * 100)}%`;
}

function countItem(ctx: PluginContext | undefined, id: string): number {
  return Math.max(0, Math.floor(ctx?.items?.[id]?.count ?? 0));
}

function readInventory(config: BrawlConfig, ctx: PluginContext | undefined): BrawlInventory {
  if (config.allowItems !== true) {
    return { smoke: 0, sleep: 0, belt: 0, medkit: 0 };
  }
  return {
    smoke: countItem(ctx, 'smoke_grenade'),
    sleep: countItem(ctx, 'sleep_grenade'),
    belt: Math.max(0, Math.floor(ctx?.counters?.belt_charges ?? 0)),
    medkit: countItem(ctx, 'medkit'),
  };
}

function allowedItemIds(config: BrawlConfig): readonly BrawlItemId[] {
  return config.itemIds ?? ['smoke_grenade', 'sleep_grenade', 'invisible_belt', 'medkit'];
}

function itemAllowed(config: BrawlConfig, id: BrawlItemId): boolean {
  return allowedItemIds(config).includes(id);
}

function resolveGrenadeOutcome(state: BrawlState, id: BrawlGrenadeId): BrawlGrenadeOutcome {
  const custom = state.config.grenadeOutcomes?.[id];
  if (custom) return custom;
  if (id === 'sleep_grenade') {
    if (state.enemy.traits?.gasImmune) {
      return {
        result: 'fail',
        message: 'Сонный газ не действует: противник к нему устойчив.',
      };
    }
    return {
      result: 'win',
      message: 'Сонная граната срабатывает: противник засыпает.',
    };
  }
  return {
    result: 'stun',
    message: 'Дымовая граната скрывает тебя: враг теряет ход.',
  };
}

function pickIntent(intents: readonly BrawlIntent[], rng: (() => number) | undefined): BrawlIntent | undefined {
  if (intents.length === 0) return undefined;
  const value = rng ? rng() : Math.random();
  const index = Math.min(intents.length - 1, Math.max(0, Math.floor(value * intents.length)));
  return intents[index];
}

function withRoundStart(state: BrawlState, intent: BrawlIntent | undefined): BrawlState {
  const log = [...state.log, `Раунд ${state.round}.`];
  if (intent) {
    log.push(`Намерение ${state.enemy.name}: ${intent.title}${intent.damage !== undefined ? ` (${intent.damage})` : ''}.`);
  } else {
    log.push(`${state.enemy.name} пропускает ход.`);
  }
  return { ...state, intent, log };
}

function createInitialState(config: BrawlConfig, ctx: PluginContext | undefined): BrawlState {
  const enemyConfig = config.enemy;
  const heroMaxHp = Math.max(1, config.heroMaxHp ?? config.heroHp ?? DEFAULT_HERO_HP);
  const heroHp = Math.min(heroMaxHp, Math.max(1, config.heroHp ?? heroMaxHp));
  const maxAnger = Math.max(0, config.maxAnger ?? DEFAULT_MAX_ANGER);
  const anger = Math.min(maxAnger, Math.max(0, config.anger ?? DEFAULT_ANGER));
  const enemyHp = Math.max(1, Math.floor(enemyConfig.hp));
  const state: BrawlState = {
    config,
    round: 1,
    heroHp,
    heroMaxHp,
    anger,
    maxAnger,
    enemy: {
      id: enemyConfig.id,
      name: enemyConfig.name,
      hp: enemyHp,
      maxHp: enemyHp,
      sprite: enemyConfig.sprite,
      intents: enemyConfig.intents,
      traits: enemyConfig.traits,
    },
    heroSkipNext: false,
    heroVisual: 'passive',
    enemyVisual: 'passive',
    items: readInventory(config, ctx),
    log: [
      `Ты вступаешь в драку. Оружие: ${config.weapon.title} (урон ${config.weapon.damage}, защита ${config.weapon.defense}).`,
      `${enemyConfig.name}: ${enemyHp} сил.`,
    ],
  };
  return withRoundStart(state, pickIntent(enemyConfig.intents, ctx?.rng));
}

function performCheck(
  ctx: PluginContext | undefined,
  label: string,
  coins: number,
  need: number,
): { check: BrawlCheck; line: string } {
  const n = Math.max(1, Math.floor(coins));
  const h = Math.max(1, Math.floor(need));
  const rng = ctx?.rng ?? Math.random;
  const faces: string[] = [];
  for (let i = 0; i < n; i += 1) {
    faces.push(rng() < 0.5 ? 'орёл' : 'решка');
  }
  const heads = faces.filter((face) => face === 'орёл').length;
  const success = heads >= h;
  const chance = coinChance(n, h);
  const check: BrawlCheck = { label, coins: n, heads, need: h, success, chance };
  const line = `${label}: ${faces.join(' + ')} (${heads}/${n} орёл) — ${success ? 'успех' : 'провал'} (шанс ${percent(chance)}).`;
  return { check, line };
}

function appendCheck(state: BrawlState, ctx: PluginContext | undefined, label: string, coins: number, need: number) {
  const result = performCheck(ctx, label, coins, need);
  return {
    success: result.check.success,
    check: result.check,
    log: [...state.log, result.line],
  };
}

function enemyTrait(state: BrawlState): BrawlTraits {
  return state.enemy.traits ?? {};
}

function ragedDamage(state: BrawlState, baseDamage: number): number {
  const rage = enemyTrait(state).rage;
  if (!rage) return baseDamage;
  return state.enemy.hp <= rage.threshold ? baseDamage + rage.damageBonus : baseDamage;
}

function fighterLine(label: string, damage: number): string {
  return `${label} — ${damage} урона.`;
}

export const brawlPlugin: MechanicPlugin<BrawlState, BrawlConfig> = {
  manifest: {
    id: 'brawl',
    version: '1.0.0',
    stateVersion: 1,
    apiVersion: '0.1',
    kind: 'mechanic',
    presentation: 'brawl',
    capabilities: ['assets', 'audio'],
  },

  validate(config) {
    const errors: string[] = [];
    if (!config || typeof config !== 'object') return ['config must be an object'];
    if (!config.enemy || typeof config.enemy !== 'object') errors.push('enemy is required');
    else {
      if (!config.enemy.id) errors.push('enemy.id is required');
      if (!config.enemy.name) errors.push('enemy.name is required');
      if (!Number.isFinite(config.enemy.hp) || config.enemy.hp < 1) errors.push('enemy.hp must be >= 1');
      if (!Array.isArray(config.enemy.intents) || config.enemy.intents.length === 0) {
        errors.push('enemy.intents must contain at least one intent');
      } else {
        for (const [index, intent] of config.enemy.intents.entries()) {
          if (!intent.id) errors.push(`enemy.intents[${index}].id is required`);
          if (!intent.title) errors.push(`enemy.intents[${index}].title is required`);
          if (intent.damage !== undefined && (!Number.isFinite(intent.damage) || intent.damage < 0)) {
            errors.push(`enemy.intents[${index}].damage must be >= 0`);
          }
          if (intent.coins !== undefined && (!Number.isFinite(intent.coins) || intent.coins < 1)) {
            errors.push(`enemy.intents[${index}].coins must be >= 1`);
          }
          if (intent.need !== undefined && (!Number.isFinite(intent.need) || intent.need < 1)) {
            errors.push(`enemy.intents[${index}].need must be >= 1`);
          }
        }
      }
    }
    if (!config.weapon || typeof config.weapon !== 'object') errors.push('weapon is required');
    else {
      if (!config.weapon.id) errors.push('weapon.id is required');
      if (!config.weapon.title) errors.push('weapon.title is required');
      if (!Number.isFinite(config.weapon.damage) || config.weapon.damage < 0) errors.push('weapon.damage must be >= 0');
      if (!Number.isFinite(config.weapon.defense) || config.weapon.defense < 0) errors.push('weapon.defense must be >= 0');
    }
    if (!config.winScene) errors.push('winScene is required');
    if (!config.loseScene) errors.push('loseScene is required');
    if (config.itemIds !== undefined) {
      if (!Array.isArray(config.itemIds) || config.itemIds.length === 0) {
        errors.push('itemIds must be a non-empty array');
      } else {
        for (const item of config.itemIds) {
          if (!['smoke_grenade', 'sleep_grenade', 'invisible_belt', 'medkit'].includes(item)) {
            errors.push(`unknown item: ${String(item)}`);
          }
        }
      }
    }
    if (config.grenadeOutcomes !== undefined) {
      if (!config.grenadeOutcomes || typeof config.grenadeOutcomes !== 'object') {
        errors.push('grenadeOutcomes must be an object');
      } else {
        for (const id of ['smoke_grenade', 'sleep_grenade'] as const) {
          const outcome = config.grenadeOutcomes[id];
          if (!outcome) continue;
          if (!['win', 'lose', 'fail', 'stun', 'scene'].includes(outcome.result)) {
            errors.push(`grenadeOutcomes.${id}.result is invalid`);
          }
          if (outcome.result === 'scene' && !outcome.scene) {
            errors.push(`grenadeOutcomes.${id}.scene is required for result "scene"`);
          }
        }
      }
    }
    for (const key of ['heroHp', 'heroMaxHp', 'anger', 'maxAnger'] as const) {
      if (config[key] !== undefined && (!Number.isFinite(config[key]) || config[key] < 0)) {
        errors.push(`${key} must be >= 0`);
      }
    }
    return errors;
  },

  createState(config, ctx) {
    return createInitialState(config, ctx);
  },

  view(state): CoreViewModel {
    const layout = buildLayout(state);
    return {
      presentation: 'brawl',
      title: 'ДРАКА',
      body: [{
        type: 'activity',
        presentation: 'brawl',
        layout,
      }],
    };
  },

  reduce(state, event, ctx): PluginResult<BrawlState> {
    if (state.done) {
      return { state, effects: [], status: 'completed', outcome: { result: state.done } };
    }
    if (state.heroSkipNext && event.type !== 'skip') {
      return { state, effects: [], status: 'active' };
    }
    if (!state.heroSkipNext && event.type === 'skip') {
      return { state, effects: [], status: 'active' };
    }

    let heroHp = state.heroHp;
    let enemyHp = state.enemy.hp;
    let anger = state.anger;
    let heroSkipNext = state.heroSkipNext;
    let items = { ...state.items };
    let log = [...state.log];
    let lastCheck: BrawlCheck | undefined;
    let enemyVisual: BrawlVisual = 'passive';
    const heroVisual: BrawlVisual =
      event.type === 'hit' || event.type === 'trick' || event.type === 'item:smoke' || event.type === 'item:sleep'
        ? 'attack'
        : event.type === 'block'
          ? 'block'
          : 'passive';
    const effects: CoreEffect[] = [];

    const finish = (
      result: 'win' | 'lose' | 'scene',
      finalMessage?: string,
      sceneOverride?: string,
    ): PluginResult<BrawlState> => {
      const finalLog = [
        ...log,
        finalMessage ?? (result === 'win'
          ? `${state.enemy.name} повержен!`
          : result === 'lose'
            ? 'Ты не удержался на ногах...'
            : 'Бой окончен.'),
      ];
      const next: BrawlState = {
        ...state,
        heroHp,
        anger,
        enemy: { ...state.enemy, hp: Math.max(0, enemyHp) },
        heroSkipNext,
        heroVisual: result === 'lose' ? 'death' : heroVisual,
        enemyVisual: result === 'win' ? 'death' : enemyVisual,
        items,
        log: finalLog,
        lastCheck,
        done: result,
      };
      const scene = sceneOverride ?? (result === 'win' ? state.config.winScene : result === 'lose' ? state.config.loseScene : undefined);
      return {
        state: next,
        effects: [...effects, ...(scene ? [{ type: 'goto' as const, scene }] : [])],
        status: 'completed',
        outcome: { result, ...(sceneOverride ? { scene: sceneOverride } : {}) },
      };
    };

    const dealPlayerDamage = (raw: number): number => {
      const armor = Math.max(0, enemyTrait(state).armor ?? 0);
      return Math.max(0, raw - armor);
    };

    const makeNextRound = (): PluginResult<BrawlState> => {
      const base: BrawlState = {
        ...state,
        round: state.round + 1,
        heroHp,
        anger,
        enemy: { ...state.enemy, hp: Math.max(0, enemyHp) },
        heroSkipNext,
        heroVisual,
        enemyVisual,
        items,
        log,
        lastCheck,
        done: undefined,
      };
      return {
        state: withRoundStart({ ...base, intent: undefined }, pickIntent(state.enemy.intents, ctx?.rng)),
        effects,
        status: 'active',
      };
    };

    const applyEnemyTurn = (
      options: { blocked: boolean; blockAmount: number } = { blocked: false, blockAmount: 0 },
    ): 'ok' | 'dead' => {
      const intent = state.intent;
      if (!intent) return 'ok';
      enemyVisual = 'attack';
      if (intent.kind === 'stun') {
        let success = true;
        let check: BrawlCheck | undefined;
        if (intent.coins && intent.need) {
          const result = appendCheck({ ...state, log }, ctx, `${state.enemy.name}: ${intent.title}`, intent.coins, intent.need);
          log = result.log;
          lastCheck = result.check;
          success = result.success;
          check = result.check;
        }
        if (success) {
          heroSkipNext = true;
          log.push(`${state.enemy.name} применяет «${intent.title}»${check ? ` (проверка пройдена)` : ''}: ты пропускаешь следующий ход.`);
        } else {
          log.push(`${state.enemy.name} пытается применить «${intent.title}», но безуспешно.`);
        }
        return 'ok';
      }

      const baseDamage = intent.damage ?? 0;
      const rawDamage = ragedDamage({ ...state, enemy: { ...state.enemy, hp: enemyHp } }, baseDamage);
      const damage = Math.max(0, rawDamage - (options.blocked ? options.blockAmount : 0));
      if (intent.kind === 'grab') {
        if (damage > 0) {
          heroHp = Math.max(0, heroHp - damage);
          heroSkipNext = true;
          log.push(`${state.enemy.name} хватает тебя: ${damage} урона, следующий ход пропущен.`);
          return heroHp <= 0 ? 'dead' : 'ok';
        }
        log.push(`${state.enemy.name} пытается схватить тебя, но ты вырываешься.`);
        return 'ok';
      }
      if (damage > 0) {
        heroHp = Math.max(0, heroHp - damage);
        log.push(fighterLine(`${state.enemy.name} применяет «${intent.title}»`, damage));
        return heroHp <= 0 ? 'dead' : 'ok';
      }
      log.push(`${state.enemy.name} применяет «${intent.title}», но ты закрываешься.`);
      return 'ok';
    };

    if (event.type === 'skip') {
      heroSkipNext = false;
      log.push('Ты пропускаешь ход.');
      if (applyEnemyTurn() === 'dead') return finish('lose');
      return makeNextRound();
    }

    if (event.type === 'hit') {
      const damage = dealPlayerDamage(state.config.weapon.damage);
      enemyHp = Math.max(0, enemyHp - damage);
      log.push(fighterLine(`Ты бьёшь (${state.config.weapon.title})`, damage));
      if (enemyHp <= 0) return finish('win');
      if (applyEnemyTurn() === 'dead') return finish('lose');
      return makeNextRound();
    }

    if (event.type === 'block') {
      log.push(`Ты закрываешься (защита ${1 + state.config.weapon.defense}).`);
      if (applyEnemyTurn({ blocked: true, blockAmount: 1 + state.config.weapon.defense }) === 'dead') {
        return finish('lose');
      }
      return makeNextRound();
    }

    if (event.type === 'dodge' || event.type === 'dodge-boost') {
      const boost = event.type === 'dodge-boost';
      if (boost && anger <= 0) return { state, effects: [], status: 'active' };
      if (boost) anger -= 1;
      const penalty = Math.max(0, enemyTrait(state).dodgePenalty ?? 0);
      const coins = Math.max(1, 1 - penalty + (boost ? 1 : 0));
      const result = appendCheck({ ...state, log }, ctx, boost ? 'Уклонение с наглостью' : 'Уклонение', coins, 1);
      log = result.log;
      lastCheck = result.check;
      if (!result.success) {
        if (applyEnemyTurn() === 'dead') return finish('lose');
        return makeNextRound();
      }
      log.push('Ты уклоняешься от намерения врага.');
      const counter = Math.max(0, enemyTrait(state).counterOnDodge ?? 0);
      if (counter > 0) {
        enemyVisual = 'attack';
        heroHp = Math.max(0, heroHp - counter);
        log.push(`${state.enemy.name} контратакует: ${counter} урона.`);
        if (heroHp <= 0) return finish('lose');
      }
      return makeNextRound();
    }

    if (event.type === 'trick') {
      if (anger <= 0) return { state, effects: [], status: 'active' };
      anger -= 1;
      const result = appendCheck({ ...state, log }, ctx, 'Схитрить', 1, 1);
      log = result.log;
      lastCheck = result.check;
      log.push(`Ты срываешь намерение врага${result.success ? ' и наносишь 1 урон.' : '.'}`);
      if (result.success) {
        enemyHp = Math.max(0, enemyHp - dealPlayerDamage(TRICK_DAMAGE));
        log.push(fighterLine('Хитрость', dealPlayerDamage(TRICK_DAMAGE)));
      }
      if (enemyHp <= 0) return finish('win');
      return makeNextRound();
    }

    if (event.type === 'item:smoke' || event.type === 'item:sleep') {
      const smoke = event.type === 'item:smoke';
      const itemId: BrawlGrenadeId = smoke ? 'smoke_grenade' : 'sleep_grenade';
      if (state.config.allowItems !== true || !itemAllowed(state.config, itemId)) {
        return { state, effects: [], status: 'active' };
      }
      if (smoke) {
        if (items.smoke <= 0) return { state, effects: [], status: 'active' };
        items = { ...items, smoke: items.smoke - 1 };
      } else {
        if (items.sleep <= 0) return { state, effects: [], status: 'active' };
        items = { ...items, sleep: items.sleep - 1 };
      }
      effects.push({ type: 'add_item', id: itemId, count: -1 });
      log.push(smoke ? 'Ты бросаешь дымовую гранату.' : 'Ты бросаешь сонную гранату.');
      const outcome = resolveGrenadeOutcome(state, itemId);
      if (outcome.result === 'win') {
        return finish('win', outcome.message ?? 'Граната решает исход боя.');
      }
      if (outcome.result === 'lose') {
        return finish('lose', outcome.message ?? 'Граната оборачивается против тебя...');
      }
      if (outcome.result === 'scene' && outcome.scene) {
        return finish('scene', outcome.message ?? 'Ты используешь гранату и уходишь из боя.', outcome.scene);
      }
      if (outcome.result === 'fail' || outcome.result === 'scene') {
        log.push(outcome.message ?? 'Граната не даёт эффекта.');
        if (applyEnemyTurn() === 'dead') return finish('lose');
        return makeNextRound();
      }
      log.push(outcome.message ?? 'Дымовая граната срывает намерение врага.');
      return makeNextRound();
    }

    if (event.type === 'item:belt') {
      if (state.config.allowItems !== true || !itemAllowed(state.config, 'invisible_belt') || items.belt <= 0) {
        return { state, effects: [], status: 'active' };
      }
      items = { ...items, belt: items.belt - 1 };
      effects.push({ type: 'set_counter', id: 'belt_charges', value: items.belt });
      log.push('Ты исчезаешь в поясе-невидимке и срываешь намерение врага.');
      return makeNextRound();
    }

    if (event.type === 'item:medkit') {
      if (state.config.allowItems !== true || !itemAllowed(state.config, 'medkit') || items.medkit <= 0) {
        return { state, effects: [], status: 'active' };
      }
      items = { ...items, medkit: items.medkit - 1 };
      effects.push({ type: 'add_item', id: 'medkit', count: -1 });
      const healed = Math.min(MEDKIT_HEAL, state.heroMaxHp - heroHp);
      heroHp = Math.min(state.heroMaxHp, heroHp + MEDKIT_HEAL);
      log.push(`Ты перевязываешься: +${healed} сил.`);
      if (applyEnemyTurn() === 'dead') return finish('lose');
      return makeNextRound();
    }

    return { state, effects: [], status: 'active' };
  },
};

function buildActions(state: BrawlState): CoreActivityAction[] {
  const actions: Array<Omit<CoreActivityAction, 'shortcut'>> = [];
  if (state.done) return [];
  if (state.heroSkipNext) {
    return [{ id: 'skip', label: 'ПРОПУСТИТЬ ХОД', action: 'skip', shortcut: 'A', tone: 'secondary' }];
  }
  const weapon = state.config.weapon;
  const dodgeCoins = Math.max(1, 1 - Math.max(0, state.enemy.traits?.dodgePenalty ?? 0));
  actions.push({
    id: 'hit',
    label: `УДАРИТЬ · ${weapon.title} (${weapon.damage})`,
    action: 'hit',
    tone: 'primary',
  });
  actions.push({
    id: 'block',
    label: `ЗАКРЫТЬСЯ (${1 + weapon.defense})`,
    action: 'block',
  });
  actions.push({
    id: 'dodge',
    label: `УКЛОНИТЬСЯ · ${dodgeCoins} мон. · ${percent(coinChance(dodgeCoins, 1))}`,
    action: 'dodge',
  });
  if (state.anger > 0) {
    actions.push({
      id: 'dodge-boost',
      label: `УКЛОНИТЬСЯ + НАГЛОСТЬ · ${dodgeCoins + 1} мон. · ${percent(coinChance(dodgeCoins + 1, 1))}`,
      action: 'dodge-boost',
    });
    actions.push({
      id: 'trick',
      label: `СХИТРИТЬ · 1 мон. · ${percent(coinChance(1, 1))}`,
      action: 'trick',
    });
  }
  if (state.config.allowItems === true) {
    if (state.items.smoke > 0 && itemAllowed(state.config, 'smoke_grenade')) {
      actions.push({
        id: 'item-smoke',
        label: `ДЫМОВАЯ ×${state.items.smoke}`,
        action: 'item:smoke',
      });
    }
    if (state.items.sleep > 0 && itemAllowed(state.config, 'sleep_grenade')) {
      actions.push({
        id: 'item-sleep',
        label: `СОННАЯ ×${state.items.sleep}`,
        action: 'item:sleep',
      });
    }
    if (state.items.belt > 0 && itemAllowed(state.config, 'invisible_belt')) {
      actions.push({
        id: 'item-belt',
        label: `ПОЯС ×${state.items.belt}`,
        action: 'item:belt',
      });
    }
    if (state.items.medkit > 0 && itemAllowed(state.config, 'medkit')) {
      actions.push({
        id: 'item-medkit',
        label: `АПТЕЧКА ×${state.items.medkit}`,
        action: 'item:medkit',
      });
    }
  }
  return actions.map((action, index) => ({
    ...action,
    shortcut: String.fromCharCode(65 + index),
  }));
}

function buildLayout(state: BrawlState): CoreActivityLayout {
  const intent = state.intent;
  const action = buildActions(state);
  return {
    status: [
      { label: 'РАУНД', value: state.round },
      { label: 'СИЛЫ', value: state.heroHp, max: state.heroMaxHp, tone: state.heroHp <= 2 ? 'danger' : 'normal' },
      {
        label: state.enemy.name.toUpperCase(),
        value: Math.max(0, state.enemy.hp),
        max: state.enemy.maxHp,
        tone: state.enemy.hp <= 2 ? 'danger' : 'normal',
      },
      { label: 'НАГЛОСТЬ', value: state.anger, max: state.maxAnger },
      {
        label: `НАМЕРЕНИЕ: ${intent ? intent.title.toUpperCase() : 'ПРОПУСК ХОДА'}`,
        value: intent ? intent.damage ?? 0 : 0,
      },
    ],
    log: state.log,
    stage: {
      kind: 'brawl',
      title: state.enemy.name,
      detail: intent ? `${intent.title}${intent.damage !== undefined ? ` (${intent.damage})` : ''}` : 'Пропускает ход',
      asset: state.enemy.sprite,
      state: state.enemyVisual,
      loop: state.enemyVisual === 'passive',
      fps: 8,
      animationKey: state.round,
      glyph: '⚔',
      label: state.enemy.name,
      secondary: {
        asset: state.config.playerSprite ?? DEFAULT_PLAYER_SPRITE,
        state: state.heroVisual,
        loop: state.heroVisual === 'passive',
        animationKey: state.round,
        label: 'НОВОБРАНЕЦ',
      },
    },
    actions: action,
    ...(state.lastCheck
      ? {
          chance: {
            label: `ДОСП: ${state.lastCheck.label} (${state.lastCheck.heads}/${state.lastCheck.coins})`,
            chance: state.lastCheck.chance,
            result: state.lastCheck.success ? 'success' as const : 'failure' as const,
          },
        }
      : {}),
  };
}

export type { PluginEvent };
