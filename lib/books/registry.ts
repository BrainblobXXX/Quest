import { FIGHTER_CHARACTERS, FIGHTER_LABELS, FIGHTER_PORTRAITS } from '@/lib/duel/config';
import { steelRatArcadeSelect } from './steelRat/menu';
import type { BookConfig } from './types';

const STORY_HEROINES = ['alt_girl', 'bimbo', 'normie'] as const;

const duelRoster = (characters: readonly string[]) => characters.map((value) => ({
  value,
  label: FIGHTER_LABELS[value as keyof typeof FIGHTER_LABELS],
  portrait: FIGHTER_PORTRAITS[value as keyof typeof FIGHTER_PORTRAITS],
}));

/** Единственный реестр оболочек книг. Веток по id в общем коде быть не должно. */
export const BOOKS: Record<string, BookConfig> = {
  'duel-fight': {
    id: 'duel-fight',
    title: 'ФАЙТИНГ НА РАЙОНЕ',
    kicker: 'ФАЙТИНГ НА РАЙОНЕ · RELEASE',
    singleLabel: 'ОДИНОЧНАЯ ИГРА',
    singleModes: [
      {
        id: 'story',
        label: 'РЕЖИМ ИСТОРИИ',
        kind: 'story',
        select: { title: 'ВЫБЕРИ ГЕРОИНЮ', hint: 'ИСТОРИЯ · ТРИ СУДЬБЫ', roster: duelRoster(STORY_HEROINES) },
      },
      {
        id: 'bot',
        label: 'БИТВА С БОТОМ',
        kind: 'bot-battle',
        startScene: 'bot_battle',
        select: { title: 'ВЫБЕРИ БОЙЦА', hint: 'ТРЕНИРОВОЧНЫЙ БОЙ ПРОТИВ БОТА', roster: duelRoster(FIGHTER_CHARACTERS) },
      },
    ],
    network: { present: true, screen: 'duel' },
    networkLabel: 'ИГРА ПО СЕТИ',
    options: [
      { id: 'difficulty', kind: 'select', label: 'СЛОЖНОСТЬ', values: ['easy', 'normal', 'hard'] },
    ],
    logo: 'game/na-rayone.webp',
    menuBackground: 'game/character-select-bg.webp',
  },

  rybalka: {
    id: 'rybalka',
    title: 'РЫБАЛКА',
    kicker: 'РЫБАЛКА · RELEASE',
    singleLabel: 'ОДИНОЧНАЯ ИГРА',
    singleModes: [
      { id: 'story', label: 'РЕЖИМ ИСТОРИИ', kind: 'story' },
      { id: 'competition', label: 'СОРЕВНОВАНИЕ С БОТОМ', kind: 'competition', storyId: 'rybalka-competition', startScene: 'competition' },
    ],
    network: { present: true, screen: 'rybalka' },
    networkLabel: 'СЕТЕВАЯ ИГРА',
    options: [
      { id: 'fishingHint', kind: 'toggle', label: 'ВЫВОДИТЬ ПОДСКАЗКУ В МИНИ ИГРЕ' },
    ],
    logo: 'game/rybalka-logo.webp',
    menuBackground: 'game/rybalka-menu-bg.webp',
    menuClassName: 'rybalka-menu',
  },

  'zombie-blood': {
    id: 'zombie-blood',
    title: 'КРОВЬ ЗОМБИ',
    kicker: 'КРОВЬ ЗОМБИ · RELEASE',
    singleLabel: 'ОДИНОЧНАЯ ИГРА',
    singleModes: [
      { id: 'story', label: 'РЕЖИМ ИСТОРИИ', kind: 'story' },
      { id: 'arcade', label: 'АРКАДА', kind: 'arcade', storyId: 'zombie-arcade', startScene: 'arcade' },
    ],
    network: { present: false },
    options: [
      { id: 'difficulty', kind: 'select', label: 'СЛОЖНОСТЬ', values: ['easy', 'normal', 'hard'] },
      { id: 'consumeAmmo', kind: 'toggle', label: 'РАСХОДОВАТЬ ПАТРОНЫ' },
      { id: 'autoMedkit', kind: 'toggle', label: 'АВТОМЕДИТАЦИЯ' },
    ],
    logo: 'game/zombie-logo.webp',
    menuBackground: 'game/zombie-menu-bg.webp',
  },

  'steel-rat': {
    id: 'steel-rat',
    title: 'СТАЛЬНАЯ КРЫСА',
    kicker: 'СТАЛЬНАЯ КРЫСА',
    singleLabel: 'ОДИНОЧНАЯ ИГРА',
    singleModes: [
      { id: 'story', label: 'НАЧАТЬ ИСТОРИЮ', savedLabel: 'ИСТОРИЯ', kind: 'story' },
      {
        id: 'arcade',
        label: 'АРКАДА',
        kind: 'menu',
        items: [
          {
            id: 'arena-menu',
            label: 'БОИ НА АРЕНЕ',
            kind: 'menu',
            items: [
              {
                id: 'arena',
                label: 'АРЕНА СЕЙДИ-САДИСТИК',
                kind: 'arcade',
                storyId: 'steel-rat-arena',
                startScene: 'arena',
              },
              {
                id: 'quick',
                label: 'БЫСТРЫЙ БОЙ',
                kind: 'arcade',
                storyId: 'steel-rat-arcade',
                startScene: 'brawl_thug',
                select: steelRatArcadeSelect,
              },
            ],
          },
          {
            id: 'tir-menu',
            label: 'ТИР',
            kind: 'menu',
            items: [
              {
                id: 'tir-robin',
                label: 'СОСТЯЗАНИЕ С РОББИНОМ ГУТОМ',
                kind: 'arcade',
                storyId: 'steel-rat-tir-robin',
                startScene: 'tir_robin',
              },
              {
                id: 'tir-green-belly',
                label: 'ОХОТА НА ЗЕЛЁНОГО ПУПКА',
                kind: 'arcade',
                storyId: 'steel-rat-tir-green-belly',
                startScene: 'tir_green_belly',
              },
            ],
          },
        ],
      },
    ],
    network: { present: false },
    options: [],
    logo: 'game/steelrat-logo.webp',
    menuBackground: 'game/steelrat-menu-bg.webp',
    menuBackgroundPosition: 'center center',
    menuClassName: 'steelrat-menu',
  },

  taphophobia: {
    id: 'taphophobia',
    title: 'ТАФОФОБИЯ',
    kicker: 'ТАФОФОБИЯ',
    singleLabel: 'ОДИНОЧНАЯ ИГРА',
    singleModes: [{ id: 'story', label: 'НАЧАТЬ ИСТОРИЮ', savedLabel: 'ИСТОРИЯ', kind: 'story' }],
    network: { present: false },
    options: [],
    authorsScene: 'authors',
  },
};
