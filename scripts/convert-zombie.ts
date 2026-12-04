import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { parseQuest2 } from '../lib/quest2';
import type { Choice, CombatDef, Game, Scene, SceneEffect } from '../lib/types';

const root = resolve('games/zombie-blood');
const raw = parseYaml(readFileSync(resolve(root, 'quest2.yaml'), 'utf8')) as Record<string, unknown>;
const { game } = parseQuest2('zombie-blood', raw);
const weaponIcons = (JSON.parse(readFileSync(resolve(root, 'assets/weapons/weapons.json'), 'utf8')) as { items?: Record<string, string> }).items ?? {};
const itemIcons = (JSON.parse(readFileSync(resolve(root, 'assets/items/items.json'), 'utf8')) as { items?: Record<string, string> }).items ?? {};

type Condition = Record<string, unknown>;
type Effect = Record<string, unknown>;

function cleanCondition(text: string): string {
  let value = text.trim();
  while (value.startsWith('(') && value.endsWith(')')) value = value.slice(1, -1).trim();
  return value;
}

function condition(text?: string): Condition | undefined {
  if (!text) return undefined;
  const value = cleanCondition(text);
  if (!value) return undefined;
  const splitTop = (input: string, op: RegExp): string[] => {
    const parts: string[] = [];
    let depth = 0;
    let last = 0;
    for (let i = 0; i < input.length; i += 1) {
      if (input[i] === '(') depth += 1;
      else if (input[i] === ')') depth -= 1;
      else if (depth === 0) {
        const rest = input.slice(i);
        const match = op.exec(rest);
        if (match?.index === 0) {
          parts.push(input.slice(last, i));
          last = i + match[0].length;
          i += match[0].length - 1;
        }
      }
    }
    if (last > 0) parts.push(input.slice(last));
    return parts;
  };
  const allParts = splitTop(value, /^\s+and\s+/i);
  if (allParts.length > 1) {
    return { all: allParts.map((part) => condition(part) ?? { always: true }) };
  }
  const anyParts = splitTop(value, /^\s+or\s+/i);
  if (anyParts.length > 1) {
    return { any: anyParts.map((part) => condition(part) ?? { always: true }) };
  }
  const not = /^not\s*\((.+)\)$/i.exec(value);
  if (not) return { not: condition(not[1]) ?? { always: true } };
  const item = /^has_item\s+([A-Za-z0-9_-]+)(?:\s+(\d+))?$/i.exec(value);
  if (item) return { item: { id: item[1], ...(item[2] ? { min: Number(item[2]) } : {}) } };
  const stat = /^stat\s+([A-Za-z0-9_-]+)\s*(>=|<=|=|>|<)\s*(-?\d+)$/i.exec(value);
  if (stat) return { counter: { id: stat[1], op: stat[2], value: Number(stat[3]) } };
  const flag = /^flag\s+([A-Za-z0-9_-]+)$/i.exec(value);
  if (flag) return { flag: { id: flag[1] } };
  return undefined;
}

function effectsFromOld(effects: SceneEffect[] | undefined, scene: string): Effect[] {
  const out: Effect[] = [];
  for (const [effectIndex, effect] of (effects ?? []).entries()) {
    const startLength = out.length;
    const cond = condition(effect.if);
    const withIf = <T extends Effect>(value: T): T => cond ? { ...value, if: cond } : value;
    const counts = (value: string | string[] | Record<string, number> | undefined) => {
      if (!value) return [];
      if (typeof value === 'string') return [[value, 1] as const];
      if (Array.isArray(value)) return value.map((id) => [id, 1] as const);
      return Object.entries(value);
    };
    if (effect.take) for (const [id, count] of counts(effect.take)) out.push(withIf({ type: 'add_item', id, count }));
    if (effect.use) out.push(withIf({ type: 'add_item', id: effect.use, count: -(effect.useCount ?? 1) }));
    if (effect.drop) out.push(withIf({ type: 'add_item', id: effect.drop, count: -(effect.dropCount ?? 1) }));
    if (effect.set) for (const id of (Array.isArray(effect.set) ? effect.set : [effect.set])) out.push({ type: 'set_flag', id, value: true });
    if (effect.stat) for (const [id, delta] of Object.entries(effect.stat)) out.push({ type: 'add_counter', id, delta });
    if (effect.statRoll) for (const [id, formula] of Object.entries(effect.statRoll)) out.push({ type: 'roll_counter', id, formula });
    if (effect.dropBestWeapon) out.push({ type: 'drop_best_weapon' });
    if (effect.goto) out.push(withIf({ type: 'goto', scene: effect.goto }));
    if (effect.applyEffect) out.push(withIf({ type: 'set_flag', id: `effect_${effect.applyEffect}`, value: true }));
    if (effect.once) {
      const flagId = `once_${scene}_${effectIndex}`;
      const notFlag: Condition = { not: { flag: { id: flagId } } };
      for (let i = startLength; i < out.length; i += 1) {
        const item = out[i] as Effect & { if?: Condition };
        item.if = item.if ? { all: [notFlag, item.if] } : notFlag;
      }
      out.push({ type: 'set_flag', id: flagId, value: true });
    }
  }
  return out;
}

function choiceEffects(choice: Choice): Effect[] {
  const out: Effect[] = [];
  const counts = (value: string | string[] | Record<string, number> | undefined) => {
    if (!value) return [];
    if (typeof value === 'string') return [[value, 1] as const];
    if (Array.isArray(value)) return value.map((id) => [id, 1] as const);
    return Object.entries(value);
  };
  for (const [id, count] of counts(choice.take)) out.push({ type: 'add_item', id, count });
  if (choice.use) out.push({ type: 'add_item', id: choice.use, count: -(choice.useCount ?? 1) });
  if (choice.drop) out.push({ type: 'add_item', id: choice.drop, count: -(choice.dropCount ?? 1) });
  if (choice.set) for (const id of (Array.isArray(choice.set) ? choice.set : [choice.set])) out.push({ type: 'set_flag', id, value: true });
  if (choice.stat) for (const [id, delta] of Object.entries(choice.stat)) out.push({ type: 'add_counter', id, delta });
  return out;
}

function weaponConfig(game: Game): { id: string; title: string; damage: string; icon?: string; ammo?: string }[] {
  const byId = new Map<string, { id: string; title: string; damage: string; icon?: string; ammo?: string }>();
  byId.set('fists', { id: 'fists', title: 'Кулаки', damage: '1d6-3', icon: 'assets/weapons/bare_hands.png' });
  for (const [id, item] of Object.entries(game.items ?? {})) {
    if (!item.damage || byId.has(id) || id === 'grenade') continue;
    byId.set(id, {
      id,
      title: item.title || id,
      damage: String(item.damage),
      ...(weaponIcons[id] ? { icon: `assets/weapons/${weaponIcons[id]}` } : {}),
      ...(item.ammo ? { ammo: item.ammo } : {}),
    });
  }
  const damageScore = (formula: string): number => {
    const match = /^\s*(\d+)d(\d+)\s*([+-]\s*\d+)?/i.exec(formula);
    if (!match) return 0;
    const dice = Number(match[1]);
    const sides = Number(match[2]);
    const modifier = Number((match[3] ?? '0').replace(/\s+/g, ''));
    return dice * (sides + 1) / 2 + modifier;
  };
  return [...byId.values()].sort((a, b) => damageScore(a.damage) - damageScore(b.damage));
}

function enemyAsset(name: string): string {
  if (/крыс/i.test(name)) return 'assets/rats/rats.json';
  if (/собак|собак/i.test(name)) return 'assets/dogs/dogs.json';
  if (/конг/i.test(name)) return 'assets/zombie-kong/zombie-kong.json';
  if (/юрр/i.test(name)) return 'assets/yurr/yurr.json';
  if (/топор|с оружием|вооруж/i.test(name)) return 'assets/zombie-axe/zombie-axe.json';
  return 'assets/zombies/zombies.json';
}

function prebattleFrames(kind?: string): string[] {
  if (kind === 'grenade') {
    return [
      ...[1, 2, 3, 4, 5].map((n) => `assets/effects/grenade/throw/grenade-0${n}.png`),
      ...[1, 2, 3, 4, 5].map((n) => `assets/effects/grenade/explosion/explosion-0${n}.png`),
    ];
  }
  if (kind === 'browning') {
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `assets/effects/browning/machinegun-${String(n).padStart(2, '0')}.png`);
  }
  return [];
}

function combatActivity(def: CombatDef, key: string) {
  const hasPre = Boolean(def.preDamage || def.preStamina);
  const enemyCounter = `pre-${key}-enemies`;
  return {
    type: 'zombie-combat',
    ...(hasPre ? {
      preActions: [{
        type: 'zombie-prebattle',
        config: {
          enemyName: def.enemy.name,
          enemyAsset: enemyAsset(def.enemy.name),
          enemyCount: def.enemy.count ?? 1,
          enemyCounter,
          staminaCounter: 'stamina',
          initialStamina: 20,
          ...(def.preDamage ? { preDamage: def.preDamage } : {}),
          ...(def.preDamageKind ? { preDamageKind: def.preDamageKind } : {}),
          ...(def.preDamageItem ? { preDamageItem: def.preDamageItem } : {}),
          ...(def.preDamageOptional ? { preDamageOptional: true } : {}),
          ...(prebattleFrames(def.preDamageKind).length ? { preDamageFrames: prebattleFrames(def.preDamageKind) } : {}),
          ...(def.preStamina ? { preStamina: def.preStamina } : {}),
        },
      }],
    } : {}),
    config: {
      enemy: {
        name: def.enemy.name,
        count: def.enemy.count ?? 1,
        attack: def.enemy.attack,
        health: def.enemy.health,
        ...(def.enemy.armor !== undefined ? { armor: def.enemy.armor } : {}),
        ...(def.enemy.boss ? { boss: true } : {}),
      },
      win: def.win,
      lose: def.lose ?? '__death',
      weapons: weaponConfig(game),
      ...(def.restrictions?.allowedWeapons ? { allowedWeapons: def.restrictions.allowedWeapons } : {}),
      maxStamina: 32,
      initialStamina: 20,
      ...(def.enemy.attackRoll ? { enemyAttackRoll: def.enemy.attackRoll } : {}),
      enemyAsset: enemyAsset(def.enemy.name),
      ...(key === '17' || def.encounter === 'zombie-horde-17' ? { encounterId: 'zombie-horde-17' } : {}),
      ...(hasPre ? { enemyCountCounter: enemyCounter } : {}),
      ...(def.threshold !== undefined ? { threshold: def.threshold } : {}),
      ...(def.allies?.length ? { allies: def.allies.map((ally) => {
        const weapon = ally.weapon ? game.items?.[ally.weapon] : undefined;
        return {
          ...(ally.id ? { id: ally.id } : {}),
          name: ally.name,
          damage: ally.damage,
          ...(ally.weapon ? { weapon: ally.weapon } : {}),
          ...(weapon?.title ? { weaponTitle: weapon.title } : {}),
          ...(ally.weapon && weaponIcons[ally.weapon] ? { weaponIcon: `assets/weapons/${weaponIcons[ally.weapon]}` } : {}),
        };
      }) } : {}),
      ...(def.bonusDamage ? { bonusDamage: def.bonusDamage } : {}),
      damageModifierFlag: 'effect_concussion',
      damageModifier: -4,
    },
  };
}


/** Недостающие одиночные prop-иллюстрации, найденные при аудите глав. */
const scenePropOverrides: Record<string, { image: string; alt?: string }> = {
  '141': { image: 'assets/furniture/mattresses/mattress-floor.png', alt: 'Старый матрас, лежащий на полу' },
  '202': { image: 'assets/furniture/mattresses/mattress-standing.png', alt: 'Грязный старый матрас, прислонённый к стене' },
  '36': { image: 'assets/furniture/bags/drawstring-bag-open.png', alt: 'Открытый мешочек' },
  '127': { image: 'assets/furniture/closets/mirrored-cabinet-open.png', alt: 'Шкафчик в ванной' },
  '175': { image: 'assets/furniture/closets/mirrored-cabinet-open.png', alt: 'Шкафчик в ванной' },
  '225': { image: 'assets/furniture/containers/grey-bin-closed.png', alt: 'Большой контейнер для мусора' },
  '280': { image: 'assets/furniture/containers/wooden-crate-open.png', alt: 'Ящики с пулеметными лентами' },
  '397': { image: 'assets/furniture/containers/yellow-bin-open.png', alt: 'Открытый жёлтый мусорный бак' },
  '56': { image: 'assets/furniture/safes/safe-closed.png', alt: 'Сейф под лестницей' },
  '86': { image: 'assets/furniture/safes/safe-closed.png', alt: 'Сейф в библиотеке' },
  '93': { image: 'assets/furniture/bags/drawstring-bag-closed.png', alt: 'Чёрный холщовый мешок' },
  '111': { image: 'assets/furniture/safes/safe-open.png', alt: 'Открытый сейф' },
  '137': { image: 'assets/furniture/tables/desk-a.png', alt: 'Письменный стол' },
  '170': { image: 'assets/furniture/bags/sack-closed.png', alt: 'Пластиковый мешок с углём' },
  '181': { image: 'assets/furniture/safes/safe-open.png', alt: 'Открытый сейф' },
  '183': { image: 'assets/furniture/containers/wicker-basket-closed.png', alt: 'Плетёная корзина' },
  '223': { image: 'assets/furniture/tables/desk-a.png', alt: 'Резной стол красного дерева' },
  '246': { image: 'assets/furniture/containers/cardboard-box-open.png', alt: 'Картонные коробки' },
  '300': { image: 'assets/furniture/bags/backpack-closed.png', alt: 'Сумка' },
  '313': { image: 'assets/furniture/closets/mirrored-cabinet-closed.png', alt: 'Шкафчик в ванной' },
  '315': { image: 'assets/furniture/bags/backpack-closed.png', alt: 'Сумка' },
  '362': { image: 'assets/furniture/safes/safe-closed.png', alt: 'Сейф в стене' },
  '395': { image: 'assets/furniture/bags/backpack-closed.png', alt: 'Сумка' },
};


/** Сцены с несколькими объектами мебели и выбором, какой из них открыть. */
const scenePropSets: Record<string, {
  props: Array<{ id: string; image: string; opened?: string; alt?: string; label?: string }>;
  openProps?: Record<string, string>;
}> = {
  '16': {
    props: [
      { id: 'metal-box', image: 'assets/furniture/containers/metal-box-open.png', alt: 'Открытый металлический ящик', label: 'Металлический ящик' },
    ],
  },
  '34': {
    props: [
      { id: 'cardboard-boxes', image: 'assets/furniture/containers/cardboard-box-open.png', alt: 'Открытые картонные коробки', label: 'Картонные коробки' },
      { id: 'danger-box', image: 'assets/furniture/containers/warning-box-closed.png', alt: 'Чёрная металлическая коробка с надписью «Опасно»', label: 'Коробка «Опасно»' },
    ],
  },
  '76': {
    props: [
      { id: 'mirror-cabinet', image: 'assets/furniture/closets/mirrored-cabinet-open.png', alt: 'Открытый зеркальный шкаф', label: 'Зеркальный шкаф' },
    ],
  },
  '145': {
    props: [
      { id: 'red-chest', image: 'assets/furniture/chests/locked-chest-closed.png', alt: 'Маленький красный металлический сундучок', label: 'Сундучок' },
    ],
  },
  '170': {
    props: [
      { id: 'plastic-bag', image: 'assets/furniture/bags/sack-open.png', alt: 'Открытый пластиковый мешок', label: 'Мешок' },
    ],
  },
  '196': {
    props: [
      { id: 'chest', image: 'assets/furniture/chests/locked-chest-open.png', alt: 'Взорванный сундук', label: 'Сундук' },
    ],
  },
  '208': {
    props: [
      { id: 'suitcases', image: 'assets/furniture/bags/suitcase-plaid-open.png', alt: 'Открытые чемоданы', label: 'Чемоданы' },
    ],
  },
  '213': {
    props: [
      { id: 'chest', image: 'assets/furniture/chests/locked-chest-open.png', alt: 'Открытый сундук', label: 'Сундук' },
    ],
  },
  '222': {
    props: [
      { id: 'mirror-cabinet', image: 'assets/furniture/closets/mirrored-cabinet-open.png', alt: 'Открытый зеркальный шкафчик', label: 'Зеркальный шкафчик' },
    ],
  },
  '261': {
    props: [
      { id: 'suitcase', image: 'assets/furniture/bags/suitcase-brown-open.png', alt: 'Открытый чемодан', label: 'Чемодан' },
    ],
  },
  '281': {
    props: [
      { id: 'suitcases', image: 'assets/furniture/bags/suitcase-plaid-closed.png', alt: 'Стопка клетчатых чемоданов', label: 'Чемоданы' },
    ],
  },
  '297': {
    props: [
      { id: 'boxes', image: 'assets/furniture/containers/cardboard-box-open.png', alt: 'Открытые картонные коробки', label: 'Коробки' },
      { id: 'safe', image: 'assets/furniture/safes/safe-closed.png', alt: 'Небольшой сейф в стене', label: 'Сейф' },
    ],
  },
  '302': {
    props: [
      { id: 'basket', image: 'assets/furniture/containers/wicker-basket-open.png', alt: 'Открытая плетёная корзина', label: 'Корзина' },
    ],
  },
  '317': {
    props: [
      { id: 'metal-box', image: 'assets/furniture/containers/metal-box-closed.png', opened: 'assets/furniture/containers/metal-box-open.png', alt: 'Маленькая железная коробка под плитой', label: 'Железная коробка' },
    ],
    openProps: { 'choice-0': 'metal-box' },
  },
  '334': {
    props: [
      { id: 'cello-case', image: 'assets/furniture/bags/instrument-case-closed.png', opened: 'assets/furniture/bags/instrument-case-open.png', alt: 'Футляр для виолончели', label: 'Футляр' },
      { id: 'coffer', image: 'assets/furniture/chests/locked-chest-closed.png', opened: 'assets/furniture/chests/locked-chest-open.png', alt: 'Транспортный кофр', label: 'Кофр' },
    ],
    openProps: { 'choice-0': 'cello-case', 'choice-1': 'coffer' },
  },
  '336': {
    props: [
      { id: 'suitcases', image: 'assets/furniture/bags/suitcase-old-open.png', alt: 'Открытые старые чемоданы', label: 'Чемоданы' },
    ],
  },
  '2': {
    props: [
      { id: 'suitcase', image: 'assets/furniture/bags/suitcase-old-closed.png', alt: 'Старый чемодан', label: 'Чемодан' },
    ],
  },
  '6': {
    props: [
      { id: 'trash-bin', image: 'assets/furniture/containers/yellow-bin-closed.png', opened: 'assets/furniture/containers/yellow-bin-open.png', alt: 'Жёлтый мусорный бак с кровавыми отпечатками', label: 'Мусорный бак' },
    ],
    openProps: { 'choice-0': 'trash-bin' },
  },
  '127': {
    props: [],
  },
  '175': {
    props: [],
  },
  '225': {
    props: [],
  },
  '315': {
    props: [],
  },
  '362': {
    props: [],
  },
  '112': {
    props: [],
  },
  '133': {
    props: [
      { id: 'oak-chest', image: 'assets/furniture/chests/locked-chest-closed.png', alt: 'Дубовый сундук с замком', label: 'Сундук' },
    ],
  },
  '162': {
    props: [
      { id: 'oak-chest', image: 'assets/furniture/chests/locked-chest-open.png', alt: 'Взломанный дубовый сундук с замком', label: 'Сундук' },
    ],
  },
  '84': {
    props: [
      { id: 'plastic-box', image: 'assets/furniture/containers/blue-bin-open.png', alt: 'Открытая пластиковая коробка для хранения', label: 'Пластиковая коробка' },
    ],
  },
  '388': {
    props: [
      { id: 'danger-box', image: 'assets/furniture/containers/warning-box-closed.png', alt: 'Чёрный металлический ящик с надписью «Опасно»', label: 'Ящик «Опасно»' },
    ],
  },
  '231': {
    props: [
      { id: 'suitcase', image: 'assets/furniture/bags/suitcase-old-closed.png', alt: 'Старый чемодан', label: 'Чемодан' },
    ],
  },
  '41': {
    props: [
      { id: 'bookshelf', image: 'assets/furniture/shelves/bookshelf.png', alt: 'Книжный шкаф с потайным ходом', label: 'Книжный шкаф' },
    ],
  },
  '89': {
    props: [],
  },
  '139': {
    props: [
      { id: 'bookshelf', image: 'assets/furniture/shelves/bookshelf.png', alt: 'Полки с сотнями книг', label: 'Книжные полки' },
    ],
  },
  '288': {
    props: [
      { id: 'bookshelf', image: 'assets/furniture/shelves/old-bookshelf.png', alt: 'Старые книжные шкафы', label: 'Книжные шкафы' },
    ],
  },
  '347': {
    props: [
      { id: 'shelf', image: 'assets/furniture/shelves/wood-shelf.png', alt: 'Полки с настольными играми', label: 'Полки' },
    ],
  },
  '391': {
    props: [],
  },
  '95': {
    props: [
      { id: 'oak-chest', image: 'assets/furniture/chests/locked-chest-closed.png', alt: 'Большой дубовый сундук с замком', label: 'Сундук' },
    ],
  },
  '276': {
    props: [
      { id: 'oak-chest', image: 'assets/furniture/chests/locked-chest-closed.png', alt: 'Большой дубовый сундук с замком', label: 'Сундук' },
    ],
  },
  '105': {
    props: [
      { id: 'cello-case', image: 'assets/furniture/bags/instrument-case-open.png', alt: 'Открытый футляр для виолончели', label: 'Футляр' },
      { id: 'coffer', image: 'assets/furniture/chests/locked-chest-closed.png', opened: 'assets/furniture/chests/locked-chest-open.png', alt: 'Транспортный кофр', label: 'Кофр' },
    ],
    openProps: { 'choice-0': 'coffer' },
  },
  '178': {
    props: [
      { id: 'metal-box', image: 'assets/furniture/containers/metal-box-open.png', alt: 'Открытая железная коробка', label: 'Железная коробка' },
    ],
  },
  '193': {
    props: [
      { id: 'desk', image: 'assets/furniture/tables/desk-a.png', alt: 'Закрытый письменный стол', label: 'Письменный стол' },
    ],
  },
  '291': {
    props: [
      { id: 'bag', image: 'assets/furniture/bags/messenger-bag-open.png', alt: 'Открытая сумка', label: 'Сумка' },
    ],
  },
  '300': {
    props: [
      { id: 'bag', image: 'assets/furniture/bags/messenger-bag-closed.png', alt: 'Сумка', label: 'Сумка' },
    ],
  },
  '378': {
    props: [
      { id: 'bag', image: 'assets/furniture/bags/messenger-bag-closed.png', alt: 'Старая чёрная сумка', label: 'Сумка' },
    ],
  },
  '395': {
    props: [
      { id: 'bag', image: 'assets/furniture/bags/messenger-bag-closed.png', alt: 'Сумка', label: 'Сумка' },
    ],
  },
  '246': {
    props: [
      { id: 'boxes', image: 'assets/furniture/containers/cardboard-box-closed.png', alt: 'Закрытые картонные коробки', label: 'Картонные коробки' },
    ],
  },
  '251': {
    props: [
      { id: 'glass-cabinets', image: 'assets/furniture/shelves/old-shelf.png', alt: 'Лабораторные шкафы', label: 'Шкафы' },
    ],
  },
  '283': {
    props: [
      { id: 'wardrobe', image: 'assets/furniture/closets/wardrobe-closed.png', alt: 'Шкаф', label: 'Шкаф' },
      { id: 'shelf', image: 'assets/furniture/shelves/old-shelf.png', alt: 'Стеллаж с инструментами', label: 'Полки' },
    ],
  },
  '238': {
    props: [
      { id: 'office-desk', image: 'assets/furniture/tables/desk-a.png', alt: 'Огромный ореховый письменный стол', label: 'Письменный стол' },
    ],
  },
  '20': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-a.png', alt: 'Изодранная одежда зомби', label: 'Одежда' },
    ],
  },
  '29': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-a.png', alt: 'Потрёпанная одежда зомби', label: 'Одежда' },
    ],
  },
  '56': {
    props: [
      { id: 'safe', image: 'assets/furniture/safes/safe-closed.png', alt: 'Сейф под лестницей', label: 'Сейф' },
    ],
  },
  '118': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-b.png', alt: 'Потрёпанная одежда Бориса', label: 'Карманы Бориса' },
    ],
  },
  '142': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-a.png', alt: 'Потрёпанная одежда зомби', label: 'Одежда' },
    ],
  },
  '149': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-b.png', alt: 'Потрёпанная одежда Бориса', label: 'Карманы Бориса' },
    ],
  },
  '169': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-a.png', alt: 'Потрёпанная одежда зомби', label: 'Одежда' },
    ],
  },
  '232': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/white-shirt.png', alt: 'Окровавленная рубашка', label: 'Карман рубашки' },
    ],
  },
  '263': {
    props: [
      { id: 'locker', image: 'assets/furniture/closets/locker-open.png', alt: 'Открытый шкафчик', label: 'Шкафчик' },
      { id: 'wallet', image: 'assets/furniture/bags/wallet-brown-open.png', alt: 'Кожаный бумажник', label: 'Бумажник' },
    ],
  },
  '268': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/denim-shorts.png', alt: 'Изодранная одежда зомби', label: 'Одежда' },
    ],
  },
  '349': {
    props: [
      { id: 'wallet', image: 'assets/furniture/bags/wallet-old-open.png', alt: 'Пустой бумажник с водительским удостоверением', label: 'Бумажник' },
    ],
  },
  '365': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-b.png', alt: 'Одежда зомби', label: 'Карман одежды' },
    ],
  },
  '384': {
    props: [
      { id: 'clothes', image: 'assets/furniture/clothing/ragged-clothes-a.png', alt: 'Потрёпанная одежда зомби', label: 'Карманы' },
    ],
  },
  '226': {
    props: [
      { id: 'oak-chest', image: 'assets/furniture/chests/locked-chest-closed.png', alt: 'Старинный дубовый сундук с замком', label: 'Сундук' },
    ],
  },
  '272': {
    props: [
      { id: 'coffer', image: 'assets/furniture/chests/locked-chest-open.png', alt: 'Открытый транспортный кофр', label: 'Кофр' },
      { id: 'cello-case', image: 'assets/furniture/bags/instrument-case-closed.png', opened: 'assets/furniture/bags/instrument-case-open.png', alt: 'Футляр для виолончели', label: 'Футляр' },
    ],
    openProps: { 'choice-0': 'cello-case' },
  },
};

const DIALOGUE_CAST = {
  boris: {
    name: 'БОРИС',
    portraits: {
      neutral: 'assets/dialogue/boris/neutral.png',
      'light-smile': 'assets/dialogue/boris/light-smile.png',
      smile: 'assets/dialogue/boris/smile.png',
      skeptical: 'assets/dialogue/boris/skeptical.png',
      stern: 'assets/dialogue/boris/stern.png',
      angry: 'assets/dialogue/boris/angry.png',
      downcast: 'assets/dialogue/boris/downcast.png',
      rage: 'assets/dialogue/boris/rage.png',
      pleading: 'assets/dialogue/boris/pleading.png',
      'death-sad': 'assets/dialogue/boris/death-sad.png',
      'death-pleading': 'assets/dialogue/boris/death-pleading.png',
      'death-downcast': 'assets/dialogue/boris/death-downcast.png',
    },
  },
  gregor: {
    name: 'ГРЕГОР',
    portraits: {
      neutral: 'assets/dialogue/gregor/neutral.png',
      smile: 'assets/dialogue/gregor/neutral.png',
      skeptical: 'assets/dialogue/gregor/skeptical.png',
      stern: 'assets/dialogue/gregor/stern.png',
      angry: 'assets/dialogue/gregor/angry.png',
      sad: 'assets/dialogue/gregor/sad.png',
      downcast: 'assets/dialogue/gregor/downcast.png',
      rage: 'assets/dialogue/gregor/rage.png',
      pleading: 'assets/dialogue/gregor/sad.png',
    },
  },
};

const AMY_CAST = {
  name: 'ЭМИ',
  portraits: {
    neutral: 'assets/dialogue/amy/neutral.png',
    sad: 'assets/dialogue/amy/sad.png',
    sad2: 'assets/dialogue/amy/sad2.png',
    worried: 'assets/dialogue/amy/worried.png',
    scared: 'assets/dialogue/amy/scared.png',
    angry: 'assets/dialogue/amy/angry.png',
    rage: 'assets/dialogue/amy/rage.png',
    smile: 'assets/dialogue/amy/smile.png',
    happy: 'assets/dialogue/amy/happy.png',
    crying: 'assets/dialogue/amy/crying.png',
    pleading: 'assets/dialogue/amy/pleading.png',
    skeptical: 'assets/dialogue/amy/skeptical.png',
  },
};

const OTTO_CAST = {
  name: 'ОТТО',
  portraits: {
    neutral: 'assets/dialogue/otto/neutral.png',
    sad: 'assets/dialogue/otto/sad.png',
    downcast: 'assets/dialogue/otto/downcast.png',
    concerned: 'assets/dialogue/otto/concerned.png',
    stern: 'assets/dialogue/otto/stern.png',
    angry: 'assets/dialogue/otto/angry.png',
    rage: 'assets/dialogue/otto/rage.png',
    smug: 'assets/dialogue/otto/smug.png',
    grin: 'assets/dialogue/otto/grin.png',
    laugh: 'assets/dialogue/otto/laugh.png',
    shocked: 'assets/dialogue/otto/shocked.png',
    afraid: 'assets/dialogue/otto/afraid.png',
  },
};

const ROZNIK_CAST = {
  name: 'РОЗНИК',
  portraits: {
    neutral: 'assets/dialogue/roznik/neutral.png',
    cold: 'assets/dialogue/roznik/cold.png',
    smirk: 'assets/dialogue/roznik/smirk.png',
    laugh: 'assets/dialogue/roznik/laugh.png',
  },
};

const SCIENTIST_CAST = {
  name: 'УЧЁНЫЙ',
  portraits: {
    neutral: 'assets/dialogue/scientist/neutral.png',
    smirk: 'assets/dialogue/scientist/smirk.png',
  },
};


/** Диалоговые сцены первой встречи с Борисом и Грегором. */
const sceneDialogues: Record<string, unknown> = {
  '51': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'gregor', emotion: 'neutral', speaker: 'РАССКАЗ', text: 'Вы называете свое имя и рассказываете им, как вас похитили.' },
      { actor: 'boris', emotion: 'neutral', text: '— Расскажите это кому-нибудь, кому не все равно. — Борис пожимает плечами; его явно не трогают ваши страдания.' },
      { actor: 'boris', emotion: 'skeptical', text: '— Послушай, мы можем вам помочь. У нас есть вещи, которые вам нужны и которые мы могли бы продать вам. Но только за определенную цену. И эта цена — доллары. Бери или уходи.' },
      { actor: 'gregor', emotion: 'skeptical', text: '— Не тяни, Борис. У нас не весь день. — Грегор кивает на дверь.' },
    ],
  },
  '131': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'boris', emotion: 'light-smile', text: '— Хорошее решение. — Борис ухмыляется. — Вы, наверное, хотите знать, что происходит в этом замке! Я скажу вам это за 10 долларов.' },
      { actor: 'gregor', emotion: 'stern', text: '— Деньги вперёд. И без фокусов.' },
    ],
  },
  '229': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'boris', emotion: 'neutral', text: '— Гингрич Юрр — безумный мегаломаньяк, одержимый идеей мирового господства. В своем извращенном уме он считает, что единственный способ сделать это — возглавить армию зомби и завоевать человечество.' },
      { actor: 'boris', emotion: 'neutral', text: '— Юрр презирает всех людей, терпит только своих ученых и нескольких слуг, да и то по необходимости. Ученые годами экспериментировали в его подземной лаборатории, разрабатывая мутаген. Они обнаружили, что могут превращать физически слабых людей в безмозглых зомби, вводя им зараженную кровь.' },
      { actor: 'boris', emotion: 'stern', text: '— За последний год приспешники Юрра похитили сотни жертв. Их держали взаперти и морили голодом, пока они не ослабели настолько, чтобы стать материалом для армии зомби. Зомби содержатся под землей в полутьме, в огромных подвалах. Некоторым иногда позволяют побродить по замку для развлечения Юрра.' },
      { actor: 'boris', emotion: 'stern', text: '— Неудивительно, что мы хотим убраться отсюда до наступления этого дня. — Борис хмурится. — Мы заработали здесь приличные деньги, но нам не разрешают уехать. Мы с Грегором надеемся подкупить одного из ученых, чтобы он вытащил нас из этой дыры. Это будет настоящий Армагеддон, когда Юрр выпустит своих зомби наружу.' },
      { actor: 'gregor', emotion: 'sad', text: '— Нам самим отсюда не выбраться. — Грегор мрачно кивает.' },
      { actor: 'boris', emotion: 'angry', text: '— Но, может быть, вы хотите остановить его? Это трудная задача, но не невозможная. Вам придется убить его зомби. Каждого из них. Вы должны убить их всех. Если не убьете всех, мы все обречены. И вы тоже.' },
      { speaker: 'РАССКАЗ', text: 'Невероятные слова Бориса эхом звенят у вас в голове. То, что он рассказал о Юрре, кажется безумием, но, может быть, это правда? Может быть, это зомби толкали вас во дворе, когда вы приехали? Нашли ли вы, по иронии судьбы, мифологических существ, которых так долго искали? Или они вот-вот найдут вас?' },
      { speaker: 'ВЫ', text: 'Вы улыбаетесь Борису и говорите ему, что вам нечего терять и что сделаете это — или умрете, пытаясь.' },
      { actor: 'boris', emotion: 'neutral', text: '— Один совет, прежде чем начнете убивать зомби, незнакомец. — Борис смотрит на ваши запястья. — Смотрите, чтобы на открытые раны не попала кровь зомби, иначе вы тоже заразитесь. Вирус зомби очень заразен.' },
    ],
  },
  '329': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'boris', emotion: 'neutral', text: '— На данный момент у нас не так много запасов, но вы можете воспользоваться тем, что есть. Извините, но мне придется обвинить вас в краже. Если какой-нибудь предмет пропадет и Юрр узнает об этом, нас тут же превратят в зомби.' },
      { actor: 'boris', emotion: 'light-smile', text: '— Здесь все стоит доллар. У нас есть резиновые перчатки, мизинчиковые батарейки, ножовки, отвертки, карандаши, стальные шкивы, увеличительные стекла, магниты, шнурки, рыболовные крючки, солнцезащитные очки, точилки для ножей, клей, упаковочная лента и ножницы. Немного смешанный набор, но вот все, что у нас есть. Что бы вы хотели купить?' },
      { actor: 'gregor', emotion: 'skeptical', text: '— Всё по доллару. Выбирайте, но не задерживайтесь.' },
      { speaker: 'РАССКАЗ', text: 'Купите, что хотите, и заплатите 1 доллар за каждый предмет.' },
    ],
  },
  '284': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'boris', emotion: 'stern', text: '— Я бы на вашем месте этого не делал. — Борис смотрит на вас, когда вы делаете шаг ему навстречу. — Уверяю вас, я вполне способен постоять за себя.' },
      { actor: 'gregor', emotion: 'stern', text: '— Не советую проверять терпение Бориса. — Грегор делает шаг вперёд.' },
    ],
  },
  '28': {
    background: 'assets/dialogue/back.png',
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'boris', emotion: 'smile', text: '— У нас нет провизии на продажу, но мы с Грегором рады поделиться своими скудными запасами. — Борис протягивает вам плитку шоколада и бутылку воды.' },
      { actor: 'gregor', emotion: 'neutral', text: '— Ешьте быстрее. У нас мало времени.' },
      { speaker: 'РАССКАЗ', text: 'Вы съедаете шоколад и глотаете воду. Восстановите 3 очка Выносливости. Вы благодарите этих людей за помощь, прощаетесь и идете к двери в дальней стене.', effects: [{ type: 'add_counter', id: 'stamina', delta: 3 }] },
      { actor: 'boris', emotion: 'angry', text: '— Убейте их всех. Вы должны убить их всех! — звучит вам вслед голос Бориса.' },
    ],
  },
};

const dialogueChoiceLabels: Record<string, Record<string, string>> = {
  '51': { 'choice-0': 'Купить что-нибудь', 'choice-1': 'Направиться к дальней двери', 'choice-2': 'Сразиться с мужчинами' },
  '131': { 'choice-0': 'Заплатить 10 долларов за информацию', 'choice-1': 'Не платить и уйти', 'choice-2': 'Сразиться с мужчинами' },
  '229': { 'choice-0': 'Спросить о полезных вещах', 'choice-1': 'Попрощаться и уйти' },
  '329': { 'choice-0': 'Спросить о провизии', 'choice-1': 'Попрощаться и уйти' },
  '284': { 'choice-0': 'Напасть на Бориса', 'choice-1': 'Отступить к двери' },
};

Object.assign(sceneDialogues, {
  '370': {
    cast: { boris: DIALOGUE_CAST.boris },
    lines: [
      { speaker: 'РАССКАЗ', text: 'Когда вы шагаете к нему со сжатыми кулаками, Борис пожимает плечами, снова выглядя почти скучающим.' },
      { actor: 'boris', emotion: 'light-smile', text: '— До свидания!' },
      { speaker: 'РАССКАЗ', text: 'Он тянет за рычаг, и каменная плита уходит у вас из-под ног.' },
    ],
  },
  '138': {
    background: 'assets/dialogue/backgrounds/lab.png',
    cast: { roznik: ROZNIK_CAST },
    objects: [{ id: 'roznick_badge', name: 'БЕЙДЖИК' }],
    lines: [
      { actor: 'roznik', emotion: 'neutral', text: '— Хорошо. Пришло время Юрру рассчитаться со мной.' },
      { actor: 'roznik', emotion: 'cold', text: '— Поскольку вы здесь новичок, можете начать с промывки всего оборудования в лаборатории. Лаборатория — первая железная дверь справа. Но не открывайте дверь в задней части лаборатории.' },
      { actor: 'roznik', emotion: 'smirk', text: '— Она ведёт в комнату, которую мы называем комнатой с плитой. Именно там мы превращаем людей в зомби, и они никогда не кажутся слишком довольными. Забавно это. Так что будьте осторожны — не входите.' },
      { actor: 'roznik', emotion: 'laugh', text: 'Розник разражается хохотом и уходит по коридору вместе со своими коллегами-учёными.' },
    ],
  },
  '27': {
    background: 'assets/dialogue/backgrounds/corridor.png',
    cast: { roznik: ROZNIK_CAST },
    lines: [
      { actor: 'roznik', emotion: 'smirk', speaker: 'РАССКАЗ', text: 'Учёный бросается на вас, но вы успеваете отпрыгнуть в сторону. Шприц мелькает в воздухе, едва не задевая вашу шею.' },
      { speaker: 'РАССКАЗ', text: 'Вы стреляете в потолок и кричите, чтобы он бросил шприц на пол и раздавил его ногами. Он повинуется, хотя и неохотно.' },
      { actor: 'roznik', emotion: 'cold', text: '— Хорошо, хорошо! — цедит он сквозь зубы, отступая.' },
      { speaker: 'РАССКАЗ', text: 'Вы указываете стволом, чтобы учёные шли к первой открытой камере. Когда они входят, вы запираете дверь и забираете ключ.' },
      { actor: 'roznik', emotion: 'smirk', text: '— Когда мы выберемся, мы превратим тебя в зомби! — кричит Розник из-за решётки.' },
      { speaker: 'РАССКАЗ', text: 'Вы машете им на прощание, обещая, что скоро в замке не останется ни одного зомби, и проходите обратно через распашные двери к двери в правой стене.' },
    ],
  },
  '364': {
    background: 'assets/dialogue/backgrounds/corridor.png',
    cast: { roznik: ROZNIK_CAST },
    objects: [{ id: 'roznick_badge', name: 'БЕЙДЖИК' }],
    lines: [
      { actor: 'roznik', emotion: 'cold', speaker: 'РАССКАЗ', text: 'Учёные застигнуты врасплох, когда вы наставляете на них оружие. Они немедленно поднимают руки, чтобы сдаться.' },
      { speaker: 'РАССКАЗ', text: 'Вы говорите им следовать мимо лифта и войти в первую камеру за ним.' },
      { actor: 'roznik', emotion: 'neutral', text: '— Хорошо. Только не стреляйте.' },
      { actor: 'roznik', emotion: 'cold', speaker: 'РАССКАЗ', text: 'Когда вы проходите мимо лифта, Розник будто случайно роняет планшет. Он наклоняется за ним — и резко выпрямляется, пытаясь всадить вам в шею шприц с заражённой кровью.' },
    ],
  },
  '346': {
    background: 'assets/dialogue/back.png',
    cast: { roznik: ROZNIK_CAST },
    objects: [{ id: 'roznick_badge', name: 'БЕЙДЖИК' }],
    lines: [
      { actor: 'roznik', emotion: 'cold', text: '— Ну, тогда я предлагаю вам вернуться к Юрру, забрать у него деньги и только тогда вернуться сюда.' },
    ],
  },
  '19': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'scared', speaker: 'РАССКАЗ', text: 'Гигантский зверь падает, заставляя вздрогнуть деревянный пол. Эми испуганно смотрит на дверь.' },
      { actor: 'amy', emotion: 'scared', text: '— Нам нужно бежать из замка прямо сейчас. Юрр взбесится, когда узнает, что мы уничтожили его любимого зомби.' },
      { speaker: 'ВЫ', text: 'Вы отвечаете, что поможете ей убежать.' },
      { actor: 'amy', emotion: 'pleading', text: '— А как насчет тебя?' },
      { speaker: 'ВЫ', text: 'Вы говорите, что не можете покинуть замок, пока все зомби не будут убиты.' },
      { actor: 'amy', emotion: 'angry', text: '— Но это же безумие! Тебе придется спуститься в подвал, потому что там большинство из них прячутся в своих вонючих комнатах. Ты же не хочешь туда вернуться?' },
      { speaker: 'РАССКАЗ', text: 'Кивнув головой в знак согласия, вы выходите из кабинета в коридор.' },
    ],
  },
  '68': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'sad', speaker: 'РАССКАЗ', text: 'Вы достаете из кармана и отдаете Эми золотой медальон и цепочку.' },
      { actor: 'amy', emotion: 'happy', text: '— Мой медальон! Где вы его нашли?' },
      { speaker: 'ВЫ', text: '— Тебе лучше этого не знать! — отвечаете вы, ухмыляясь.' },
      { actor: 'amy', emotion: 'happy', text: '— Спасибо. Спасибо. Спасибо.' },
      { speaker: 'РАССКАЗ', text: 'Вы говорите Эми, что ей пора идти, и предлагаете идти вдоль опушки леса, стараясь, чтобы никто ее не увидел. Вы машете рукой на прощание, говоря, что скоро увидитесь.' },
      { speaker: 'РАССКАЗ', text: 'Вернувшись в замок, вы замечаете телескоп, установленный на столе впереди.' },
    ],
  },
  '72': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'scared', text: 'Эми наводит на вас пистолет, отступает и кричит: «Ты один из них, не так ли? Ты один из них!»' },
    ],
  },
  '100': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'sad', speaker: 'РАССКАЗ', text: 'Вы лезете в карман и отдаете Эми золотой медальон и цепочку.' },
      { actor: 'amy', emotion: 'happy', text: '— Мой медальон! Где вы его нашли?' },
      { speaker: 'ВЫ', text: '— Тебе лучше этого не знать! — отвечаете вы.' },
      { actor: 'amy', emotion: 'happy', text: '— Спасибо. Спасибо. Спасибо.' },
      { speaker: 'РАССКАЗ', text: 'Вы прибавляете шагу и спешите дальше, надеясь добраться до деревни до того, как стемнеет.' },
    ],
  },
  '161': {
    cast: { amy: AMY_CAST },
    lines: [
      { speaker: 'РАССКАЗ', text: 'Вы слышите скрежет: часть стены в задней части комнаты скользит назад, оставляя зазор.' },
      { actor: 'amy', emotion: 'happy', text: '— Да! — кричит Эми, возбужденно хлопая в ладоши.' },
      { actor: 'amy', emotion: 'pleading', text: 'Эми умоляет вас не оставаться в замке и бежать вместе с ней.' },
      { speaker: 'ВЫ', text: 'Вы отвечаете, что должны остановить Юрра, прежде чем он выпустит своих зомби на свободу, и что скоро ее догоните.' },
      { actor: 'amy', emotion: 'crying', speaker: 'РАССКАЗ', text: 'Эми смотрит в землю, по ее щеке катится одинокая слеза.' },
    ],
  },
  '193': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'sad', speaker: 'РАССКАЗ', text: 'Страх и тоска на лице Эми медленно исчезают. Она с облегчением выдыхает и говорит, что все еще не может поверить, что вы здесь, чтобы помочь ей сбежать.' },
      { actor: 'amy', emotion: 'worried', text: '— Гингрича Юрра надо остановить! Единственный способ — убить всех его зомби.' },
      { speaker: 'РАССКАЗ', text: 'Вы рассказываете ей о Борисе и обещаете вытащить ее из замка живой — и все еще человеком.' },
      { actor: 'amy', emotion: 'smile', text: '— Нужно спешить. Сегодняшняя заваруха наверняка спровоцирует Юрра превратить себя в зомби и натравить свою армию на мир.' },
      { speaker: 'РАССКАЗ', text: 'Вы оглядываете комнату: это офис Юрра. На дальней стене — полки с папками и книгами, в середине дверь, перед ней письменный стол и кресло.' },
    ],
  },
  '264': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'skeptical', text: '— Это очень просто. Юрр ездит на «Остине Хили».' },
      { actor: 'amy', emotion: 'worried', speaker: 'РАССКАЗ', text: 'Как только вы вводите эти слова, экран немедленно темнеет, а затем появляется ряд значков на рабочем столе. Эми напряженно смотрит на экран.' },
      { actor: 'amy', emotion: 'sad', text: '— Здесь нет подключения к интернету. Как досадно.' },
      { actor: 'amy', emotion: 'smile', text: 'Но есть один документ, который выглядит весьма любопытно. Он озаглавлен «Аварийный выход».' },
    ],
  },
  '287': {
    cast: { amy: AMY_CAST },
    lines: [
      { speaker: 'РАССКАЗ', text: 'Вы хватаете Эми за руку и бежите под прикрытие леса. Автоматные очереди остаются позади. После десяти минут бега вы садитесь на ствол упавшего дерева.' },
      { actor: 'amy', emotion: 'worried', text: '— И что теперь? — спрашивает Эми, тяжело дыша.' },
    ],
  },
  '333': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'skeptical', speaker: 'РАССКАЗ', text: 'Эми пристально смотрит на вас, когда вы называете общее число убитых зомби.' },
      { speaker: 'ВЫ', text: 'Вы заявляете, что убили их всех.' },
      { actor: 'amy', emotion: 'smile', text: '— Очень на это надеюсь. Но если нет, то Мелис будет первой деревней, в которую придут зомби, и они нападут ночью. Если я проснусь завтра утром, я буду знать, что ты убил их всех!' },
    ],
  },
  '372': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'sad', speaker: 'РАССКАЗ', text: 'Вы достаете из кармана и отдаете Эми золотой медальон и цепочку.' },
      { actor: 'amy', emotion: 'happy', text: '— Мой медальон! Где вы его нашли?' },
      { speaker: 'ВЫ', text: '— Тебе лучше этого не знать! — отвечаете вы, ухмыляясь.' },
      { actor: 'amy', emotion: 'happy', text: '— Спасибо. Спасибо. Спасибо.' },
      { speaker: 'РАССКАЗ', text: 'Эми уходит, а вы закрываете потайную дверь и выбираетесь из кладовой.' },
    ],
  },
  '400': {
    cast: { amy: AMY_CAST },
    lines: [
      { speaker: 'РАССКАЗ', text: 'Вы приходите в деревню Мелис и сообщаете полиции о событиях в замке Горай. Полицейские недоверчиво слушают, но соглашаются отправиться в замок утром.' },
      { speaker: 'РАССКАЗ', text: 'В гостинице вы встречаетесь с Эми за ужином. Вы оба не голодны и говорите только о Гингриче Юрре.' },
      { actor: 'amy', emotion: 'worried', text: '— Так ты думаешь, что убил всех зомби?' },
      { speaker: 'ВЫ', text: 'Вы отвечаете, что очень на это надеетесь, и начинаете подсчитывать убитых.' },
    ],
  },
  '59': {
    cast: { otto: OTTO_CAST },
    lines: [
      { speaker: 'РАССКАЗ', text: 'Вы кричите во весь голос в течение нескольких минут, но никто не приходит. Наконец слышится звук отодвигаемого засова.' },
      { actor: 'otto', emotion: 'angry', speaker: 'РАССКАЗ', text: 'Отто входит в камеру с очень сердитым видом. На шее у него повязана грязная, испачканная едой тряпка. Вы прервали его трапезу, и он раздражен тем, что это сделал всего лишь какой-то пленник.' },
      { actor: 'otto', emotion: 'rage', speaker: 'РАССКАЗ', text: 'Не говоря ни слова, он подходит к вам и пинает по уже поврежденным ребрам так сильно, как только может. Раздается тошнотворный звук, когда одно из них трескается.' },
      { speaker: 'РАССКАЗ', text: 'Вы теряете 3 очка Выносливости. Боль слишком сильна, чтобы пытаться сбежать. Отто отводит душу и уходит, чтобы закончить свою трапезу.', effects: [{ type: 'add_counter', id: 'stamina', delta: -3 }] },
    ],
  },
  '73': {
    cast: { otto: OTTO_CAST },
    lines: [
      { actor: 'otto', emotion: 'afraid', speaker: 'РАССКАЗ', text: 'Когда вы поворачиваетесь, чтобы уйти, Отто умоляет вас отпустить его.' },
      { speaker: 'ВЫ', text: 'Вместо этого вы снимаете его ключ с цепочки и бросаете в угол комнаты, говоря, что надеетесь: кто-нибудь скоро принесет ему хорошую миску тушеного мяса.' },
      { actor: 'otto', emotion: 'sad', speaker: 'РАССКАЗ', text: 'Вы прощаетесь с ним и идете к стальной двери. Выглянув в коридор, освещенный мерцающими лампочками, вы чувствуете зло повсюду и надеетесь побыстрее найти оружие.' },
    ],
  },
  '21': {
    cast: { otto: OTTO_CAST },
    lines: [
      { actor: 'otto', emotion: 'concerned', speaker: 'РАССКАЗ', text: 'Вы предоставляете Отто выбор: либо он расскажет о Гингриче Юрре, либо получит очень сильный пинок под ребра. Он быстро соглашается рассказать все, что знает.' },
      { actor: 'otto', emotion: 'sad', speaker: 'РАССКАЗ', text: 'Отто утверждает, что никогда не встречался с Юрром. Его привезли в замок двое мужчин, завербовавших его в родном городе под обещание работы тюремного сторожа. Плата была слишком хорошей, чтобы отказаться. Это было два года назад.' },
      { actor: 'otto', emotion: 'downcast', speaker: 'РАССКАЗ', text: 'В итоге он сам стал здесь пленником: ему не позволено покидать тюремные помещения, он может только присматривать за новыми заключенными. Только горстка людей когда-либо разговаривала с ним.' },
      { actor: 'otto', emotion: 'afraid', speaker: 'РАССКАЗ', text: 'Отто знает, что Гингрич Юрр — ужасный человек. От старика, который приносил ему еду, он узнал, что Юрр замышляет нечто невыразимо ужасное, связанное с пленниками. Но что именно — он не знает.' },
      { actor: 'otto', emotion: 'downcast', speaker: 'РАССКАЗ', text: 'Отто замолкает, тупо уставившись в пол. Нельзя терять время — вы должны бежать.' },
    ],
  },
  '345': {
    cast: { otto: OTTO_CAST },
    lines: [
      { actor: 'otto', emotion: 'angry', speaker: 'РАССКАЗ', text: 'Реакция Отто замедленна, и ваше быстрое движение застает его врасплох. Вы ухитряетесь обхватить его ногами за живот и повалить на землю.' },
      { speaker: 'РАССКАЗ', text: 'Он пытается высвободиться, но вы цепляетесь за него и обматываете одну из своих цепей вокруг его шеи. Вы держите его и сильнее затягиваете цепь, пока он не теряет сознание.' },
      { speaker: 'РАССКАЗ', text: 'Он падает на вас сверху, и вы едва успеваете дотянуться до его пояса. Ваши пальцы нащупывают ключ на тонкой цепочке. Ключ подходит, замок открывается, и вы защелкиваете второй наручник на запястье лежащего без сознания бандита.' },
      { speaker: 'РАССКАЗ', text: 'Обыск его карманов не дает ничего, кроме фотографии полной женщины средних лет. Вы растираете поврежденные запястья и думаете, что делать дальше.' },
      { actor: 'otto', emotion: 'concerned', speaker: 'РАССКАЗ', text: 'Отто начинает стонать, когда к нему возвращается сознание.' },
    ],
  },
  '194': {
    cast: { otto: OTTO_CAST },
    lines: [
      { actor: 'otto', emotion: 'smug', speaker: 'РАССКАЗ', text: 'Проходит много часов, прежде чем снова слышится звук отодвигающегося засова. Отто пьян и, как обычно, собирается поставить миску с холодным рагу вне вашей досягаемости, а потом дать вам пинок.' },
      { speaker: 'ВЫ', text: '', choices: [
        { id: 'frogs', label: 'Сказать, что он пахнет хуже, чем мешок мертвых лягушек', text: '— Ты пахнешь хуже, чем мешок мертвых лягушек.' },
        { id: 'barn', label: 'Спросить, в каком хлеву его мамаша его родила', text: '— В каком хлеву тебя родила мамаша?' },
        { id: 'rectum', label: 'Пожелать ему сдохнуть от выпадения прямой кишки', text: '— Надеюсь, ты сдохнешь от выпадения прямой кишки.' },
      ] },
      { actor: 'otto', emotion: 'rage', speaker: 'РАССКАЗ', text: 'Это приводит его в слепую ярость. Отто отводит ногу назад для удара. Вы хватаетесь за цепи и выбрасываете ноги вверх, чтобы застать толстого тюремщика врасплох.' },
    ],
  },
  '299': {
    background: 'assets/dialogue/backgrounds/lab.png',
    cast: { otto: OTTO_CAST, scientist: SCIENTIST_CAST },
    lines: [
      { actor: 'otto', emotion: 'rage', speaker: 'РАССКАЗ', background: 'assets/dialogue/backgrounds/cell.png', text: 'Скованный кандалами и ослабевший от голода, вы не можете поднять ноги достаточно высоко. Отто легко парирует ваш удар.' },
      { actor: 'otto', emotion: 'rage', text: '— Ты заплатишь за это, — говорит он глубоким хриплым голосом, в гневе опрокидывая вашу миску с едой.' },
      { speaker: 'РАССКАЗ', text: 'Все еще разъяренный, он несколько раз со злостью пинает вас под ребра. Боль ужасная, и вы теряете сознание.' },
      { actor: 'scientist', emotion: 'neutral', speaker: 'РАССКАЗ', background: 'assets/dialogue/backgrounds/lab.png', text: 'Когда вы приходите в себя, то находитесь в большой комнате без окон, освещенной неоновыми лампами. Вы прикованы к каменной плите, вокруг визжат зомби. Высокий худой человек в очках и длинном белом лабораторном халате впрыскивает вам в шею кровь зомби.' },
      { actor: 'scientist', emotion: 'smirk', text: 'Учёный хихикает и говорит, что вы вот-вот станете новобранцем в армии зомби Гингрича Юрра. Ваше приключение закончилось.' },
    ],
  },
});

Object.assign(sceneDialogues, {
  '215': {
    cast: DIALOGUE_CAST,
    lines: [
      { actor: 'boris', emotion: 'death-sad', speaker: 'РАССКАЗ', text: 'Вы мгновение осматриваете бойню в коридоре, прежде чем встать на колени, чтобы помочь Борису. Он лежит лицом вниз и стонет от боли. Вы переворачиваете его и видите, как у него из уголка рта сочится кровь.' },
      { actor: 'boris', emotion: 'death-pleading', text: '— Незнакомец, теперь все зависит от тебя, — медленно шепчет он, кашляя и сплевывая кровь. — Отто мертв. Грегор мертв. Восстание зомби началось. Вы должны остановить Гингрича Юрра. Вы должны убить его зомби. Ты должен убить их всех!' },
      { actor: 'boris', emotion: 'death-downcast', speaker: 'РАССКАЗ', text: 'Борис медленно выдыхает и закрывает глаза. Он ослабляет хватку и падает на спину, его голова склоняется набок. Похоже, вы ему уже ничем не поможете.' },
      { speaker: 'РАССКАЗ', text: 'Вы встаете и медленно идете по коридору, пробираясь сквозь груду трупов.' },
    ],
  },
});

Object.assign(sceneDialogues, {
  '238': {
    cast: { amy: AMY_CAST },
    objects: [
      { id: 'laptop', name: 'НОУТБУК' },
      { id: 'phone', name: 'ТЕЛЕФОН' },
    ],
    lines: [
      { speaker: 'РАССКАЗ', text: 'Вы входите в шикарный кабинет, в центре которого стоит огромный ореховый письменный стол и черное кожаное кресло с высокой спинкой. На столе установлен портативный компьютер и телефон.' },
      { speaker: 'РАССКАЗ', text: 'Здесь есть библиотека, занимающая одну из стен, и подробные рисунки мифологических существ, покрывающие все остальное пространство.' },
      { speaker: 'РАССКАЗ', text: 'Можно попробовать позвонить по телефону или включить ноутбук.' },
    ],
  },
  '296': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'neutral', speaker: 'РАССКАЗ', text: 'Вы обыскиваете ящики письменного стола. В верхнем находите ручки, бумагу, линейку, калькулятор, степлер, дырокол и зарядное устройство для телефона.' },
      { actor: 'amy', emotion: 'skeptical', speaker: 'РАССКАЗ', text: 'В следующем ящике — открытки с замком. На одной написано: «Счастливого 30-летия Загор», и подпись Юрра. Вы спрашиваете Эми, кто такой Загор, но она лишь озадаченно качает головой.' },
      { actor: 'amy', emotion: 'neutral', speaker: 'РАССКАЗ', text: 'В нижнем ящике — блокнот «Важная информация». Вы читаете две записи: «Имя пользователя — Белый Кролик» и «Розник должен получить 100 долларов за кровь».' },
      { actor: 'amy', emotion: 'worried', text: '— Профессор Розник — главный учёный Юрра. Он очень опасный человек.' },
      { actor: 'amy', emotion: 'skeptical', speaker: 'РАССКАЗ', text: 'Вы вырываете страницы и спрашиваете Эми, куда ведёт задняя дверь.' },
      { actor: 'amy', emotion: 'neutral', text: '— Это личный кабинет Гингрича Юрра.' },
      { speaker: 'РАССКАЗ', text: 'Вы не ждёте приглашения, чтобы открыть дверь.' },
    ],
  },
  '77': {
    cast: { amy: AMY_CAST },
    objects: [
      { id: 'laptop', name: 'НОУТБУК' },
      { id: 'phone', name: 'ТЕЛЕФОН' },
    ],
    lines: [
      { speaker: 'РАССКАЗ', objectImages: { laptop: 'assets/dialogue/objects/laptop-document.png' }, text: 'Документ открывается. В нем описаны детали аварийного выхода, который Юрр построил, чтобы сбежать из замка, если полиция прибудет сюда до того, как он сможет выпустить свою армию зомби наружу.' },
      { speaker: 'РАССКАЗ', objectImages: { laptop: 'assets/dialogue/objects/laptop-schema.png' }, text: 'Вы узнаете, что в задней части кладовой в южном крыле есть электронная панель. Она открывает потайную дверь, если набрать кодовый номер «161».' },
      { actor: 'amy', emotion: 'happy', text: '— Ну же, пошли в кладовую! Я знаю, где это, — возбужденно говорит Эми.' },
      { speaker: 'РАССКАЗ', text: 'Если еще не делали этого, можете попробовать позвонить по телефону.' },
    ],
  },
  '201': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'worried', speaker: 'РАССКАЗ', text: 'Ноутбук издает знакомые звуки запуска программы, прежде чем предложить вам ввести имя пользователя. Эми стоит рядом и следит за экраном.' },
      { actor: 'amy', emotion: 'skeptical', objectImages: { laptop: 'assets/dialogue/objects/laptop-username.png' }, text: '— Если знаешь имя пользователя Юрра, можно попробовать ввести его.' },
    ],
  },
  '358': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'skeptical', speaker: 'РАССКАЗ', text: 'Эми вопросительно смотрит на вас: какое имя пользователя вы введете?' },
    ],
  },
  '328': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'worried', speaker: 'РАССКАЗ', text: 'Имя пользователя указано правильно, но теперь вас просят ввести пароль. Эми хмурится, пытаясь вспомнить подсказку.' },
      { actor: 'amy', emotion: 'skeptical', text: 'Вы обсуждаете с Эми возможные варианты и соглашаетесь, что пароль должен быть связан с любимой игрушкой Юрра — его автомобилем.' },
      { actor: 'amy', emotion: 'smile', speaker: 'РАССКАЗ', text: 'Эми улыбается: есть два варианта — прозвище машины «моя кошка» или марка и модель автомобиля.' },
    ],
  },
  '166': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'sad', speaker: 'РАССКАЗ', text: 'Как только вы вводите имя, экран сразу же гаснет, и ноутбук выключается. Вы с разочарованием захлопываете его.' },
      { actor: 'amy', emotion: 'worried', text: 'Эми пытается успокоить вас, говоря, что не воспользоваться сейчас ноутбуком — еще не конец света.' },
    ],
  },
  '60': {
    cast: { amy: AMY_CAST },
    lines: [
      { actor: 'amy', emotion: 'sad', speaker: 'РАССКАЗ', text: 'Экран немедленно гаснет, и ноутбук выключается. Вы в отчаянии захлопываете его.' },
      { actor: 'amy', emotion: 'worried', text: 'Эми пытается успокоить вас, говоря, что использование ноутбука сейчас не важно.' },
    ],
  },
  '323': {
    cast: { amy: AMY_CAST },
    objects: [
      { id: 'phone', name: 'ТЕЛЕФОН' },
      { id: 'laptop', name: 'НОУТБУК' },
    ],
    lines: [
      { speaker: 'РАССКАЗ', text: 'Вы поднимаете трубку и пытаетесь позвонить, но телефонная линия не подключена к внешнему миру. Все, что вы можете сделать, — звонить по дополнительным номерам внутри замка.' },
      { speaker: 'РАССКАЗ', text: 'Можно набрать добавочный номер Юрра или включить ноутбук.' },
    ],
  },
  '121': {
    cast: { amy: AMY_CAST },
    objects: [
      { id: 'phone', name: 'ТЕЛЕФОН' },
    ],
    lines: [
      { speaker: 'РАССКАЗ', objectImages: { phone: 'assets/dialogue/objects/phone-ringing.png' }, text: 'Телефон звонит всего один раз, прежде чем кто-то берет трубку. Вы не слышите ничего, кроме медленного тяжелого дыхания.' },
      { speaker: 'ЮРР', hidePortrait: true, text: '— Кто сказал, что такой ничтожный паразит и червяк, как ты, может использовать мой кабинет? Ты и твоя тупая подруга блондинка вот-вот умрете. Я пошлю кого-нибудь передать привет. Надо убить их всех! Надо убить их всех!' },
      { actor: 'amy', emotion: 'rage', speaker: 'РАССКАЗ', text: 'Связь обрывается. Вы говорите Эми, что сказал Юрр, и она кричит, что вам нужно немедленно покинуть кабинет.' },
    ],
  },
});

// Фоновые иллюстрации диалогов: кабинет, камера, коридор, лаборатория.
const DIALOGUE_BACKGROUNDS: Record<string, string> = {};
for (const id of ['19', '60', '72', '77', '121', '166', '201', '238', '264', '323', '328', '358']) {
  DIALOGUE_BACKGROUNDS[id] = 'assets/dialogue/backgrounds/cabinet.png';
}
for (const id of ['21', '59', '73', '194', '345']) {
  DIALOGUE_BACKGROUNDS[id] = 'assets/dialogue/backgrounds/cell.png';
}
DIALOGUE_BACKGROUNDS['161'] = 'assets/dialogue/back.png';
DIALOGUE_BACKGROUNDS['370'] = 'assets/dialogue/back.png';
for (const id of ['193', '296']) {
  DIALOGUE_BACKGROUNDS[id] = 'assets/dialogue/backgrounds/office-outer.jpg';
}
for (const id of ['68', '100', '287', '372']) {
  DIALOGUE_BACKGROUNDS[id] = 'assets/dialogue/backgrounds/forest-road.jpg';
}
for (const id of ['333', '400']) {
  DIALOGUE_BACKGROUNDS[id] = 'assets/dialogue/backgrounds/village-inn.jpg';
}
for (const id of ['215', '346']) {
  DIALOGUE_BACKGROUNDS[id] = 'assets/dialogue/backgrounds/corridor.png';
}
for (const id of ['138', '299']) {
  DIALOGUE_BACKGROUNDS[id] = 'assets/dialogue/backgrounds/lab.png';
}
for (const [id, background] of Object.entries(DIALOGUE_BACKGROUNDS)) {
  const entry = sceneDialogues[id] as { background?: string } | undefined;
  if (entry) entry.background = background;
}

// Объекты для сцен с ноутбуком.
for (const id of ['201', '264', '328', '358', '166', '60']) {
  const entry = sceneDialogues[id] as { objects?: unknown } | undefined;
  if (entry) entry.objects = [{ id: 'laptop', name: 'НОУТБУК' }];
}

const DIALOGUE_OBJECT_IMAGES: Record<string, Record<string, string>> = {
  '60': { laptop: 'assets/dialogue/objects/laptop-off.png' },
  '166': { laptop: 'assets/dialogue/objects/laptop-off.png' },
  '201': { laptop: 'assets/dialogue/objects/laptop-boot.png' },
  '238': { laptop: 'assets/dialogue/objects/laptop-off.png', phone: 'assets/dialogue/objects/phone-idle.png' },
  '264': { laptop: 'assets/dialogue/objects/laptop-desktop.png' },
  '323': { laptop: 'assets/dialogue/objects/laptop-off.png', phone: 'assets/dialogue/objects/phone-no-line.png' },
  '328': { laptop: 'assets/dialogue/objects/laptop-password.png' },
  '358': { laptop: 'assets/dialogue/objects/laptop-username.png' },
  '77': { laptop: 'assets/dialogue/objects/laptop-document.png', phone: 'assets/dialogue/objects/phone-idle.png' },
  '121': { phone: 'assets/dialogue/objects/phone-connected.png' },
};
for (const [id, images] of Object.entries(DIALOGUE_OBJECT_IMAGES)) {
  const entry = sceneDialogues[id] as { objects?: Array<{ id: string; name: string; image?: string }> } | undefined;
  if (!entry?.objects) continue;
  for (const object of entry.objects) {
    if (images[object.id]) object.image = images[object.id];
  }
}

Object.assign(dialogueChoiceLabels, {
  '238': { 'choice-0': 'Позвонить по телефону', 'choice-1': 'Включить ноутбук' },
  '77': { 'choice-0': 'Позвонить по телефону', 'choice-1': 'Не звонить' },
  '201': { 'choice-0': 'Ввести имя пользователя', 'choice-1': 'Не вводить имя' },
  '358': { 'choice-0': 'Ввести «Белый лебедь»', 'choice-1': 'Ввести «Белый Кролик»' },
  '328': { 'choice-0': 'Ввести «моя кошка»', 'choice-1': 'Ввести марку и модель' },
  '323': { 'choice-0': 'Набрать добавочный 121', 'choice-1': 'Включить ноутбук' },

  '73': { 'choice-0': 'Пройти к открытой двери', 'choice-1': 'Повернуть налево по коридору' },
  '345': { 'choice-0': 'Допросить Отто', 'choice-1': 'Немедленно покинуть камеру' },
  '19': { 'choice-0': 'Пойти налево', 'choice-1': 'Пойти направо' },
  '72': { 'choice-0': 'Сказать, что пошутили', 'choice-1': 'Приказать опустить пистолет' },
  '161': { 'choice-0': 'Отдать медальон', 'choice-1': 'Оставить медальон' },
  '193': { 'choice-0': 'Заглянуть в ящики стола', 'choice-1': 'Открыть дверь в офисе' },
  '264': { 'choice-0': 'Открыть документ «Аварийный выход»', 'choice-1': 'Позвонить по телефону' },
  '346': { 'choice-0': 'Наставить оружие', 'choice-1': 'Проскочить мимо' },
  '287': { 'choice-0': 'Идти вместе предупредить власти', 'choice-1': 'Отправить Эми одну, вернуться в замок' },
  '194': { 'choice-0': 'Ударить в голову', 'choice-1': 'Ударить в корпус' },
});

function convertScene(key: string, scene: Scene): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: key,
    title: scene.title,
    text: scene.text,
  };
  if (scene.image) out.image = scene.image;
  if (scene.mood && game.moods?.[scene.mood]) {
    const tracks = game.moods[scene.mood];
    const list = Array.isArray(tracks) ? tracks : tracks ? [tracks] : [];
    if (list[0]) out.music = list[0];
    if (list.length > 1) out.musicTracks = list;
  }
  if (scene.prop?.image) out.prop = { image: scene.prop.image, ...(scene.prop.alt ? { alt: scene.prop.alt } : {}) };
  if (!out.prop && scenePropOverrides[key]) out.prop = scenePropOverrides[key];
  const propSet = scenePropSets[key];
  if (propSet) {
    delete out.prop;
    out.props = propSet.props;
  }
  if (sceneDialogues[key]) {
    out.view = 'dialogue';
    out.dialogue = sceneDialogues[key];
  }
  if (scene.ending) out.ending = true;
  const onEnter = effectsFromOld(scene.onEnter, key);
  if (onEnter.length) out.onEnter = onEnter;
  const entryRoll = onEnter.find((effect) => effect.type === 'roll_counter' && typeof effect.id === 'string' && typeof effect.formula === 'string');
  if (entryRoll && typeof scene.next === 'string' && !out.roll) {
    out.onEnter = onEnter.filter((effect) => effect !== entryRoll);
    const formula = String(entryRoll.formula);
    out.roll = {
      formula: formula.replace(/^-/, ''),
      counter: { id: String(entryRoll.id), mode: formula.startsWith('-') ? 'subtract' : 'add' },
      outcomes: [{ to: scene.next }],
    };
  }

  if (scene.attrition) {
    out.activity = {
      type: 'zombie-attrition',
      config: {
        formula: scene.attrition.formula,
        count: 27,
        encounterId: 'zombie-horde-17',
        ...(scene.attrition.consume ? { consume: scene.attrition.consume } : {}),
        ...(scene.attrition.next ? { next: scene.attrition.next } : {}),
        ...(scene.attrition.empty ? { empty: scene.attrition.empty } : {}),
        ...(scene.attrition.animation ? { animation: scene.attrition.animation } : {}),
        ...(scene.attrition.choices?.length ? {
          choices: scene.attrition.choices.map((choice) => ({ label: choice.label, to: choice.goto })),
        } : {}),
      },
    };
  }
  const combat = game.combat?.[key];
  if (combat) out.activity = combatActivity(combat, key);
  else {
    const check = game.checks?.[key];
    if (check) {
      out.activity = {
        type: 'check',
        config: {
          formula: '2d6',
          stat: check.stat ?? 'stamina',
          difficulty: check.difficulty ?? 0,
          success: check.success,
          failure: check.failure,
        },
      };
    }
  }

  const attritionChoices = scene.attrition?.choices ?? [];
  const choices = [...(scene.choices ?? []), ...attritionChoices].map((choice, index) => {
    const mapped: Record<string, unknown> = {
      id: `choice-${index}`,
      label: choice.label,
      ...(choice.letter ? { letter: choice.letter } : {}),
      to: choice.goto,
    };
    const cond = condition(choice.if);
    if (cond) mapped.if = cond;
    const effects = choiceEffects(choice);
    if (effects.length) mapped.effects = effects;
    return mapped;
  });

  // Магазин: покупка остаётся в той же сцене, уход — обычные choices.
  if (scene.shop?.length) {
    const currency = scene.shopCurrencyItem ?? 'money';
    for (const [index, offer] of scene.shop.entries()) {
      const title = game.items?.[offer.item]?.title ?? offer.item;
      const price = offer.price;
      const bought = `shop_bought_${index}_${offer.item}`;
      choices.unshift({
        id: `shop-${index}-${offer.item}`,
        label: `Купить: ${title} — ${price} ${scene.shopCurrency ?? '$'}`,
        to: key,
        if: { all: [{ item: { id: currency, min: price } }, { not: { flag: { id: bought } } }] },
        effects: [
          { type: 'add_item', id: currency, count: -price },
          { type: 'add_item', id: offer.item, count: 1 },
          { type: 'set_flag', id: bought, value: true },
        ],
      });
    }
  }
  if (choices.length) out.choices = choices;
  const labelOverrides = dialogueChoiceLabels[key];
  if (labelOverrides && Array.isArray(out.choices)) {
    for (const choice of out.choices as Array<Record<string, unknown>>) {
      const label = labelOverrides[String(choice.id)];
      if (label) choice.label = label;
    }
  }
  if (propSet?.openProps) {
    for (const choice of choices) {
      const propId = propSet.openProps[String(choice.id)];
      if (propId) (choice as Record<string, unknown>).openProp = propId;
    }
  }

  const next = scene.next;
  if (typeof next === 'string') out.next = next;
  else if (next && typeof next === 'object') {
    out.roll = {
      formula: next.roll,
      outcomes: next.outcomes.map((outcome) => ({
        ...(outcome.min !== undefined ? { min: outcome.min } : {}),
        ...(outcome.max !== undefined ? { max: outcome.max } : {}),
        to: outcome.goto,
      })),
    };
  }
  // Attrition: сохраняем хотя бы переходы, даже если сам бросок урона
  // пока не реализован отдельной activity.
  if (scene.attrition?.next && !out.next && !out.roll) out.next = scene.attrition.next;
  if (key === '400') {
    delete out.next;
    out.nextRoute = {
      counter: 'zombiesKilled',
      min: 333,
      item: 'note333',
      target: '333',
      fallback: '165',
    };
  }
  return out;
}

const scenes: Record<string, unknown> = {};
/** Служебная инструкция и осиротевший §335 в книгу не входят. */
const EXCLUDED_SCENES = new Set(['rules', '335']);
for (const [key, scene] of Object.entries(game.scenes)) {
  if (EXCLUDED_SCENES.has(key)) continue;
  const converted = convertScene(key, scene);
  if (scene.attrition?.choices?.length && converted.activity && Array.isArray(converted.choices)) {
    const preId = `${key}-prebattle`;
    const choiceId = `${key}-choice`;
    const activity = converted.activity as { config: Record<string, unknown> };
    const choices = converted.choices as Array<Record<string, unknown>>;
    const firstTarget = scene.attrition.choices[0]?.goto ?? scene.attrition.next;
    if (key === '200' && choices[0]) {
      // §200: первый гранатный эффект срабатывает сразу при входе.
      // После него показываем выбор: вторая граната или другое оружие.
      choices[0].to = preId;
      delete choices[0].effects;
      const mainConfig: Record<string, unknown> = { ...activity.config, next: choiceId, autoStart: true };
      delete mainConfig.choices;
      converted.activity = { ...activity, config: mainConfig, autoStart: true };
      converted.choices = [];
      scenes[choiceId] = {
        id: choiceId,
        title: scene.title,
        text: scene.text,
        choices,
      };
      if (firstTarget) {
        const preConfig: Record<string, unknown> = { ...activity.config, next: firstTarget };
        delete preConfig.choices;
        scenes[preId] = {
          id: preId,
          title: scene.title,
          text: '',
          activity: { ...activity, config: preConfig, autoStart: true },
        };
      }
    } else {
      delete converted.activity;
      if (firstTarget && choices[0]) {
        choices[0].to = preId;
        delete choices[0].effects;
        const preConfig: Record<string, unknown> = { ...activity.config, next: firstTarget };
        delete preConfig.choices;
        scenes[preId] = {
          id: preId,
          title: scene.title,
          text: '',
          activity: { ...activity, config: preConfig, autoStart: true },
        };
      }
    }
  }
  scenes[key] = converted;
}
// §280: Browning срабатывает при входе, затем выбор зависит от числа выживших.
const scene280 = scenes['280'] as Record<string, unknown> | undefined;
if (scene280) {
  const choiceScene: Record<string, unknown> = {
    ...scene280,
    id: '280-choice',
    text: 'Очередь Браунинга стихает. Вы проверяете, сколько зомби осталось внизу.',
    choices: [
      {
        id: 'choice-0',
        label: 'Все зомби уничтожены',
        letter: 'А',
        to: '182',
        if: { counter: { id: 'pre-280-enemies', op: '<=', value: 0 } },
      },
      {
        id: 'choice-1',
        label: 'Зомби выжили',
        letter: 'Б',
        to: '256',
        if: { counter: { id: 'pre-280-enemies', op: '>', value: 0 } },
      },
    ],
    prop: undefined,
    props: undefined,
  };
  scenes['280-choice'] = choiceScene;
  // Иллюстрация и ящик остаются в сцене выбора, чтобы не выталкивать
  // Browning-анимацию prebattle за пределы экрана.
  scene280.image = undefined;
  scene280.prop = undefined;
  scene280.props = undefined;
  scene280.choices = undefined;
  scene280.activity = {
    type: 'zombie-prebattle',
    autoStart: true,
    config: {
      enemyName: 'Зомби без оружия',
      enemyAsset: 'assets/zombies/zombies.json',
      enemyCount: 24,
      enemyCounter: 'pre-280-enemies',
      preDamage: '2d6+15',
      preDamageKind: 'browning',
      preDamageFrames: prebattleFrames('browning'),
      autoStartEffect: true,
      nextScene: '280-choice',
    },
  };
}

// §360: первый залп Browning, затем выбор по числу выживших.
const scene360 = scenes['360'] as Record<string, unknown> | undefined;
if (scene360) {
  scenes['360-choice'] = {
    ...scene360,
    id: '360-choice',
    text: 'Очередь Браунинга стихает. Вы смотрите на лестницу: сколько зомби ещё поднимается?',
    choices: [
      {
        id: 'choice-0',
        label: 'Все зомби уничтожены',
        letter: 'А',
        to: '110',
        if: { counter: { id: 'pre-360-enemies', op: '<=', value: 0 } },
      },
      {
        id: 'choice-1',
        label: 'Зомби выжили',
        letter: 'Б',
        to: '325',
        if: { counter: { id: 'pre-360-enemies', op: '>', value: 0 } },
      },
    ],
    prop: undefined,
    props: undefined,
  };
  scene360.choices = undefined;
  scene360.activity = {
    type: 'zombie-prebattle',
    autoStart: true,
    config: {
      enemyName: 'Зомби без оружия',
      enemyAsset: 'assets/zombies/zombies.json',
      enemyCount: 27,
      enemyCounter: 'pre-360-enemies',
      preDamage: '2d6+15',
      preDamageKind: 'browning',
      preDamageFrames: prebattleFrames('browning'),
      autoStartEffect: true,
      nextScene: '360-choice',
    },
  };
}

// §325: продолжение после Browning, отдельный prebattle не нужен.
const scene325 = scenes['325'] as { activity?: { preActions?: unknown; config?: Record<string, unknown> } } | undefined;
if (scene325?.activity) {
  delete scene325.activity.preActions;
  const config = scene325.activity.config ?? {};
  config.enemyCountCounter = 'pre-360-enemies';
  config.staminaPenaltyCounter = 'pre-360-enemies';
  scene325.activity.config = config;
}

// §182: первый залп Browning, затем выбор по числу выживших.
const scene182 = scenes['182'] as Record<string, unknown> | undefined;
if (scene182) {
  scenes['182-choice'] = {
    ...scene182,
    id: '182-choice',
    text: 'Очередь Браунинга стихает. Вы смотрите вниз: сколько зомби ещё поднимается по лестнице?',
    choices: [
      {
        id: 'choice-0',
        label: 'Все зомби уничтожены',
        letter: 'А',
        to: '168',
        if: { counter: { id: 'pre-182-enemies', op: '<=', value: 0 } },
      },
      {
        id: 'choice-1',
        label: 'Зомби выжили',
        letter: 'Б',
        to: '22',
        if: { counter: { id: 'pre-182-enemies', op: '>', value: 0 } },
      },
    ],
    prop: undefined,
    props: undefined,
  };
  scene182.choices = undefined;
  scene182.activity = {
    type: 'zombie-prebattle',
    autoStart: true,
    config: {
      enemyName: 'Зомби без оружия',
      enemyAsset: 'assets/zombies/zombies.json',
      enemyCount: 26,
      enemyCounter: 'pre-182-enemies',
      preDamage: '2d6+15',
      preDamageKind: 'browning',
      preDamageFrames: prebattleFrames('browning'),
      autoStartEffect: true,
      nextScene: '182-choice',
    },
  };
}

// §22: продолжение после Browning, отдельный prebattle не нужен.
const scene22 = scenes['22'] as { activity?: { preActions?: unknown; config?: Record<string, unknown> }; onEnter?: unknown[] } | undefined;
if (scene22?.activity) {
  delete scene22.activity.preActions;
  const config = scene22.activity.config ?? {};
  config.enemyCountCounter = 'pre-182-enemies';
  delete config.staminaPenaltyCounter;
  scene22.activity.config = config;
  scene22.onEnter = [
    ...((scene22.onEnter as unknown[]) ?? []),
    { type: 'subtract_counter', id: 'stamina', source: 'pre-182-enemies' },
  ];
}

// §256: продолжение боя после Browning. Отдельный prebattle здесь лишний:
// берём остаток зомби из §280 и снимаем Выносливость на это же число.
const scene256 = scenes['256'] as { activity?: { preActions?: unknown; config?: Record<string, unknown> } } | undefined;
if (scene256?.activity) {
  delete scene256.activity.preActions;
  const config = scene256.activity.config ?? {};
  config.enemyCountCounter = 'pre-280-enemies';
  config.staminaPenaltyCounter = 'pre-280-enemies';
  scene256.activity.config = config;
}

// Prop убираем только там, где в тексте нет взаимодействия с предметом
// и нет выбора, который его открывает.
const DECORATIVE_ONLY_PROP_SCENES = new Set(['46', '238', '283', '395']);
for (const id of DECORATIVE_ONLY_PROP_SCENES) {
  const scene = scenes[id] as Record<string, unknown> | undefined;
  if (!scene) continue;
  delete scene.prop;
  delete scene.props;
}

// Процедурные glitch-анимации смертей.
const DEATH_EFFECTS: Record<string, string[]> = {
  infection: ['10', '67', '101', '104', '128', '165', '243', '266', '299', '353', '374', '392'],
  gunshot: ['134', '154', '174', '205', '211', '219', '254', '289'],
  explosion: ['196', '228', '241', '286', '292', '307', '383'],
  fall: ['65', '87', '163', '216', '315', '389'],
  vehicle: ['11', '390'],
  beast: ['39', '186'],
  poison: ['376'],
  bleed: ['218_death', '__death'],
};
for (const [kind, ids] of Object.entries(DEATH_EFFECTS)) {
  for (const id of ids) {
    const scene = scenes[id] as Record<string, unknown> | undefined;
    if (scene) scene.deathEffect = kind;
  }
}

// Общий могильный крест для недиалоговых смертельных концовок.
// §299 остаётся на фоне лаборатории, без prop.
for (const [id, scene] of Object.entries(scenes) as Array<[string, Record<string, unknown>]>) {
  if (scene.ending !== true || id === '225' || scene.dialogue) continue;
  scene.props = [{ id: 'grave', image: 'assets/furniture/grave.png', alt: 'Могильный крест' }];
  delete scene.prop;
}

// §152 → §78: тот же ящик. Используем открытый вариант,
// окрашенный в тон закрытого ящика из §152.
const scene78 = scenes['78'] as { prop?: unknown; props?: unknown } | undefined;
if (scene78) {
  delete scene78.props;
  scene78.prop = {
    image: 'assets/furniture/containers/wooden-crate-open-weathered.png',
    alt: 'Открытый деревянный ящик',
  };
}

// §224: после прыжка с балкона сумка потеряна. Остаются только пистолет,
// §224: после прыжка с балкона сумка потеряна. Остаются только пистолет,
// §224: после прыжка с балкона сумка потеряна. Остаются только пистолет,
// патроны, одна аптечка, деньги и мелкие записки/ключи.
const scene224 = scenes['224'] as { onEnter?: unknown[] } | undefined;
if (scene224) {
  scene224.onEnter = [
    ...((scene224.onEnter as unknown[]) ?? []),
    {
      type: 'keep_items',
      ids: [
        'pistol',
        'ammo',
        'medkit',
        'money',
        'note_paper',
        'note121',
        'code161',
        'note333',
        'gold_locket',
        'brass_key',
        'keyring',
        'number9_key',
        'number111_key',
        'car_keys',
      ],
      max: { medkit: 1 },
    },
  ];
}

const attritionCombat = scenes['17'] as { activity?: { autoStart?: boolean } } | undefined;
if (attritionCombat?.activity) attritionCombat.activity.autoStart = true;
scenes.__death = {
  id: '__death',
  title: 'Смерть',
  text: 'Ваше приключение закончилось.',
  ending: true,
  deathEffect: 'bleed',
  props: [{ id: 'grave', image: 'assets/furniture/grave.png', alt: 'Могильный крест' }],
};

const initialCounters = {
  ...Object.fromEntries(Object.entries(game.stats ?? {}).map(([id, def]) => [id, def.initial ?? 0])),
  zombiesKilled: 0,
};
const initialItems = { ...(game.startItems ?? {}) };
const story = {
  format: 'story/1',
  hiddenCounters: ['zombiesKilled'],
  effects: Object.fromEntries(
    Object.entries(game.effects ?? {}).map(([id, effect]) => [
      id,
      {
        title: effect.title,
        ...(effect.description ? { description: effect.description } : {}),
        ...(effect.icon ? { icon: effect.icon } : {}),
        ...(effect.modifiers?.player_damage !== undefined ? { value: effect.modifiers.player_damage } : {}),
      },
    ]),
  ),
  items: Object.fromEntries(
    Object.entries(game.items ?? {}).map(([id, item]) => [
      id,
      {
        title: item.title,
        ...(item.description ? { description: item.description } : {}),
        ...(item.damage ? { damage: String(item.damage) } : {}),
        ...(item.ammo ? { ammo: item.ammo } : {}),
        ...(itemIcons[id]
          ? { icon: itemIcons[id] }
          : weaponIcons[id]
            ? { icon: `assets/weapons/${weaponIcons[id]}` }
            : {}),
      },
    ]),
  ),
  encounters: {
    'zombie-horde-17': { name: 'Зомби без оружия', count: 27, max: 27 },
  },
  stats: Object.fromEntries(
    Object.entries(game.stats ?? {}).map(([id, stat]) => [
      id,
      {
        ...(stat.title ? { title: stat.title } : {}),
        ...(stat.initial !== undefined ? { initial: stat.initial } : {}),
        ...(stat.max !== undefined ? { max: stat.max } : {}),
        ...(stat.roll ? { roll: stat.roll } : {}),
        ...(stat.vital ? { vital: true } : {}),
        ...(stat.show !== undefined ? { show: stat.show } : {}),
      },
    ]),
  ),
  scenes,
};
const manifest = {
  format: 'game/1',
  id: 'zombie-blood',
  title: game.title,
  author: game.author ?? 'Ян Ливингстон',
  entry: game.start,
  presentation: 'classic',
  initial: {
    playerName: 'Выживший',
    counters: initialCounters,
    items: initialItems,
  },
};

mkdirSync(root, { recursive: true });
writeFileSync(resolve(root, 'game.yaml'), stringifyYaml(manifest), 'utf8');
writeFileSync(resolve(root, 'story.yaml'), stringifyYaml(story), 'utf8');
console.log(`converted: scenes=${Object.keys(scenes).length}, combats=${Object.keys(game.combat ?? {}).length}, rolls=${Object.values(game.scenes).filter((s) => s.next && typeof s.next !== 'string').length}`);
