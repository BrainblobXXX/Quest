import type { DuelZone, FighterCharacter } from './types';

export const GAME_MAX_HP = 3;

export const GAME_ZONES: readonly DuelZone[] = ['head', 'torso', 'arms', 'groin', 'legs'];

export const GAME_ZONE_LABELS: Record<DuelZone, string> = {
  head: 'ГОЛОВА',
  torso: 'ТОРС',
  arms: 'РУКИ',
  groin: 'ПАХ',
  legs: 'НОГИ',
};

export const FIGHTER_CHARACTERS: readonly FighterCharacter[] = [
  'gopnic',
  'zahar',
  'alco',
  'bomz',
  'bimbo',
  'alt_girl',
  'normie',
];

export const FIGHTER_LABELS: Record<FighterCharacter, string> = {
  gopnic: 'ГОПНИК',
  zahar: 'ЗАХАР',
  alco: 'АЛКАШ',
  bomz: 'БОМЖ',
  bimbo: 'БИМБО',
  alt_girl: 'АЛЬТУШКА',
  normie: 'НОРМИС',
};

export const FIGHTER_GENDER: Record<FighterCharacter, 'М' | 'Ж'> = {
  gopnic: 'М',
  zahar: 'М',
  alco: 'М',
  bomz: 'М',
  bimbo: 'Ж',
  alt_girl: 'Ж',
  normie: 'Ж',
};

export const FIGHTER_PORTRAITS: Record<FighterCharacter, string> = {
  gopnic: 'game/portraits/P_Gopnic_Chose.webp',
  zahar: 'game/portraits/P_Zahar_Chose.webp',
  alco: 'game/portraits/P_alco_Chose.webp',
  bomz: 'game/portraits/P_bomz_Chose.webp',
  bimbo: 'game/portraits/P_bimbo_Chose.webp',
  alt_girl: 'game/portraits/P_alt_Chose.webp',
  normie: 'game/portraits/P_normie_Chose.webp',
};

export const FIGHTER_WIN_PORTRAITS: Record<FighterCharacter, string> = {
  gopnic: 'game/portraits/P_Gopnic_Win.webp',
  zahar: 'game/portraits/P_Zahar_Win.webp',
  alco: 'game/portraits/P_Alco_Win.webp',
  bomz: 'game/portraits/P_bomz_Win.webp',
  bimbo: 'game/portraits/P_bimbo_Win.webp',
  alt_girl: 'game/portraits/P_alt_Win.webp',
  normie: 'game/portraits/P_normie_Win.webp',
};

export const FIGHTER_DISPLAY_SCALE: Record<FighterCharacter, number> = {
  gopnic: 0.85,
  zahar: 1,
  alco: 0.95,
  bomz: 1,
  bimbo: 0.9,
  alt_girl: 0.9,
  normie: 0.9,
};

export type FighterAction = 'idle' | 'attack' | 'block' | 'hurt' | 'die';

export const FIGHTER_FRAME_MS: Record<FighterAction, number> = {
  idle: 540,
  attack: 270,
  block: 260,
  hurt: 300,
  die: 504,
};

export const FIGHTER_FRAMES: Record<FighterCharacter, Record<FighterAction, number>> = {
  gopnic: { idle: 5, attack: 5, block: 3, hurt: 5, die: 4 },
  zahar: { idle: 5, attack: 6, block: 3, hurt: 5, die: 4 },
  alco: { idle: 5, attack: 5, block: 3, hurt: 5, die: 3 },
  bomz: { idle: 5, attack: 5, block: 4, hurt: 5, die: 4 },
  bimbo: { idle: 5, attack: 5, block: 3, hurt: 5, die: 4 },
  alt_girl: { idle: 5, attack: 7, block: 4, hurt: 5, die: 4 },
  normie: { idle: 5, attack: 4, block: 3, hurt: 5, die: 4 },
};

export const FIGHTER_ASSET_VERSION = '1';

export const ARENA_BACKGROUNDS = [
  'game/arena-background.webp',
  'game/arena-background-2.webp',
  'game/arena-background-3.webp',
];

export function isFighterCharacter(value: string | null | undefined): value is FighterCharacter {
  return Boolean(value) && (FIGHTER_CHARACTERS as readonly string[]).includes(value as string);
}

export function fighterFrameSrc(character: FighterCharacter, action: FighterAction, frame: number): string {
  return `game/characters/${character}/${action}${frame}.webp`;
}

export function fighterActionDuration(character: FighterCharacter, action: FighterAction): number {
  return FIGHTER_FRAMES[character][action] * FIGHTER_FRAME_MS[action];
}

export function fighterSilhouette(gender: 'М' | 'Ж'): string {
  return gender === 'Ж' ? 'game/silhouettes/girl.webp' : 'game/silhouettes/boy.webp';
}
