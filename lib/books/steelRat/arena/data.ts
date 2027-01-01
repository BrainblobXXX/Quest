/** Данные аркады «Арена Сейди-Садистик» (Steel Rat). */

/** Единый задник арены для всех волн. */
export const STEEL_RAT_ARENA_BACKGROUND = 'assets/game/steelrat-menu-bg.webp';

export type SteelRatArenaWaveDef = {
  wave: number;
  title: string;
  enemies: readonly string[];
  boss?: boolean;
  /** Переопределение HP противников только для этой аркады. */
  hp?: Readonly<Record<string, number>>;
};

export type SteelRatArenaShopKind = 'item' | 'weapon' | 'armor' | 'upgrade' | 'heal';

export type SteelRatArenaShopOffer = {
  id: string;
  kind: SteelRatArenaShopKind;
  title: string;
  description: string;
  price: number;
  icon?: string;
  max?: number;
};

export const STEEL_RAT_ARENA_TOTAL_WAVES = 10;

export const STEEL_RAT_ARENA_WAVES: readonly SteelRatArenaWaveDef[] = [
  { wave: 1, title: 'Засада Бетси', enemies: ['betsy'], hp: { betsy: 4 } },
  { wave: 2, title: 'Работорговец', enemies: ['sly'], hp: { sly: 4 } },
  { wave: 3, title: 'Стража', enemies: ['guard'], hp: { guard: 5 } },
  { wave: 4, title: 'Громила', enemies: ['grunt'], hp: { grunt: 6 } },
  {
    wave: 5,
    title: 'Босс: Верзила',
    enemies: ['arena-brute'],
    boss: true,
    hp: { 'arena-brute': 12 },
  },
  { wave: 6, title: 'Патруль', enemies: ['guard', 'sly'], hp: { guard: 4, sly: 3 } },
  { wave: 7, title: 'Лесная засада', enemies: ['grunt', 'wolf'], hp: { grunt: 5, wolf: 4 } },
  {
    wave: 8,
    title: 'Босс: Волосатый Гарри',
    enemies: ['harry'],
    boss: true,
    hp: { harry: 12 },
  },
  { wave: 9, title: 'Железный патруль', enemies: ['robot', 'betsy'], hp: { robot: 5, betsy: 3 } },
  {
    wave: 10,
    title: 'Босс: Гигант',
    enemies: ['giant'],
    boss: true,
    hp: { giant: 20 },
  },
];

export const STEEL_RAT_ARENA_SHOP: readonly SteelRatArenaShopOffer[] = [
  {
    id: 'medkit',
    kind: 'item',
    title: 'Походная аптечка',
    description: 'Полностью восстанавливает HP в бою. Не расходуется.', 
    price: 25,
    icon: 'assets/items/medkit.webp',
    max: 3,
  },
  {
    id: 'smoke',
    kind: 'item',
    title: 'Дымовая граната',
    description: 'Оглушает выбранного противника.',
    price: 20,
    icon: 'assets/items/smoke_grenade.webp',
    max: 3,
  },
  {
    id: 'sleep',
    kind: 'item',
    title: 'Сонная граната',
    description: 'Оглушает выбранного противника.',
    price: 25,
    icon: 'assets/items/sleep_grenade.webp',
    max: 3,
  },
  {
    id: 'belt',
    kind: 'item',
    title: 'Пояс-невидимка',
    description: 'Один заряд: следующий удар по тебе блокируется.',
    price: 30,
    icon: 'assets/items/invisible_belt.webp',
    max: 3,
  },
  {
    id: 'sword',
    kind: 'weapon',
    title: 'Меч',
    description: 'Удар мечом: 2 урона, кровотечение.',
    price: 50,
    icon: 'assets/weapons/sword.webp',
  },
  {
    id: 'morning_star',
    kind: 'weapon',
    title: '«Утренняя звезда»',
    description: 'Удар палицей: 2 урона, оглушение.',
    price: 60,
    icon: 'assets/items/morning_star.webp',
  },
  {
    id: 'staff',
    kind: 'weapon',
    title: 'Посох',
    description: 'Удар посохом по всем противникам, уязвимость.',
    price: 55,
    icon: 'assets/items/staff.webp',
  },
  {
    id: 'armor',
    kind: 'armor',
    title: 'Кольчуга и шлем',
    description: 'Броня Новобранца: +3 к максимальному HP.',
    price: 70,
    icon: 'assets/items/chainmail.webp',
  },
  {
    id: 'hp',
    kind: 'upgrade',
    title: 'Закалка',
    description: '+1 к максимальному HP (до 3 раз).',
    price: 35,
    icon: 'assets/items/helmet.webp',
    max: 3,
  },
  {
    id: 'heal',
    kind: 'heal',
    title: 'Передышка',
    description: 'Полностью восстанавливает HP перед следующей волной.',
    price: 15,
    icon: 'assets/items/medkit.webp',
  },
];

export const STEEL_RAT_ARENA_START_MONEY = 20;
export const STEEL_RAT_ARENA_START_HP = 4;
export const STEEL_RAT_ARENA_MAX_HP_BONUS = 3;

export function steelRatArenaWave(wave: number): SteelRatArenaWaveDef {
  return STEEL_RAT_ARENA_WAVES.find((item) => item.wave === wave) ?? STEEL_RAT_ARENA_WAVES[0];
}

export function steelRatArenaMaxHp(input: { armor: boolean; hpBonus: number }): number {
  return (input.armor ? 7 : 4) + Math.max(0, Math.min(STEEL_RAT_ARENA_MAX_HP_BONUS, input.hpBonus));
}

export function steelRatArenaWaveLoot(wave: number, boss = false): number {
  return 15 + wave * 5 + (boss ? 20 : 0);
}

export const STEEL_RAT_ARENA_START_WEAPONS = ['knife'] as const;
