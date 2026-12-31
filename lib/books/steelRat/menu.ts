import type { BookSelect } from '../types';

export const DEFAULT_ARCADE_SCENE = 'brawl_thug';

export const STEEL_RAT_ARCADE_ROSTER: BookSelect['roster'] = [
  {
    value: 'brawl_thug',
    label: 'ПОМОЧЬ БЕТСИ',
    portrait: 'enemies/arbutnot/passive_1.webp',
  },
  {
    value: 'brawl_betsy',
    label: 'ПОМОЧЬ ГРОМИЛЕ',
    portrait: 'enemies/betsy/passive_1.webp',
  },
  {
    value: 'brawl_tavern',
    label: 'ДРАКА В ТАВЕРНЕ',
    portrait: 'enemies/bruiser/passive_1.webp',
  },
  {
    value: 'brawl_sly',
    label: 'РАБОТОРГОВЕЦ СЛЮЙ',
    portrait: 'enemies/sly/passive_1.webp',
  },
  {
    value: 'brawl_harry',
    label: 'ВОЛОСАТЫЙ ГАРРИ',
    portrait: 'enemies/harry/passive_1.webp',
  },
  {
    value: 'brawl_giant',
    label: 'ГИГАНТ',
    portrait: 'enemies/giant/passive_1.webp',
  },
  {
    value: 'brawl_guards_missing',
    label: 'ДВА ОХРАННИКА',
    portrait: 'enemies/guard/passive_1.webp',
  },
  {
    value: 'brawl_brutes',
    label: 'ДВА ГРОМИЛЫ',
    portrait: 'enemies/grunt/passive_1.webp',
  },
  {
    value: 'brawl_brutes_four',
    label: 'ЧЕТЫРЕ ГРОМИЛЫ',
    portrait: 'enemies/grunt/passive_1.webp',
  },
  {
    value: 'brawl_guard',
    label: 'СТРАЖНИК',
    portrait: 'enemies/guard/passive_1.webp',
  },
  {
    value: 'brawl_robot',
    label: 'РОБОТ-СТРАЖНИК',
    portrait: 'enemies/robot/passive_1.webp',
  },
  {
    value: '58',
    label: 'АРЕНА · СЕТЬ И ТРЕЗУБЕЦ',
    portrait: 'enemies/grunt/passive_1.webp',
  },
  {
    value: '144',
    label: 'АРЕНА · ЩИТ И МЕЧ',
    portrait: 'enemies/grunt/passive_1.webp',
  },
  {
    value: '331',
    label: 'АРЕНА · ЛЕВ',
    portrait: 'enemies/lion/passive_1.webp',
  },
  {
    value: '112',
    label: 'АРЕНА · ВОЛК',
    portrait: 'enemies/wolf/passive_1.webp',
  },
];

export const steelRatArcadeSelect: BookSelect = {
  title: 'ВЫБЕРИ БОЙ',
  hint: 'АРКАДА · СТАЛЬНАЯ КРЫСА',
  roster: STEEL_RAT_ARCADE_ROSTER,
};
