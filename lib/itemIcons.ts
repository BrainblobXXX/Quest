import type { Game } from './types';

/** Иконки предметов «Крови зомби»: пути относительно каталога книги. */
const ZOMBIE_ITEM_ICONS: Record<string, string> = {
  penknife: 'assets/weapons/knife.webp',
  baseball_bat: 'assets/weapons/bat.webp',
  axe: 'assets/weapons/axe.webp',
  sword: 'assets/weapons/sword.webp',
  crowbar: 'assets/weapons/crowbar.webp',
  pistol: 'assets/weapons/pistol.webp',
  sawed_off: 'assets/weapons/sawed_off.webp',
  shotgun: 'assets/weapons/shotgun.webp',
  chainsaw: 'assets/weapons/chainsaw.webp',
  submachine: 'assets/weapons/submachine.webp',
  ammo: 'assets/items/ammo.webp',
  shotgun_ammo: 'assets/items/shotgun_ammo.webp',
  grenade: 'assets/items/grenade.webp',
  medkit: 'assets/items/medkit.webp',
  rubber_gloves: 'assets/items/rubber_gloves.webp',
  lab_coat: 'assets/items/lab_coat.webp',
  short_rope: 'assets/items/short_rope.webp',
  climbing_rope: 'assets/items/climbing_rope.webp',
  pulley: 'assets/items/pulley.webp',
  hacksaw: 'assets/items/hacksaw.webp',
  note_paper: 'assets/items/note_paper.webp',
  note121: 'assets/items/note_paper.webp',
  code161: 'assets/items/note_paper.webp',
  note333: 'assets/items/note_paper.webp',
  brass_key: 'assets/items/brass_key.webp',
  keyring: 'assets/items/keyring.webp',
  number9_key: 'assets/items/brass_key.webp',
  number111_key: 'assets/items/brass_key.webp',
  car_keys: 'assets/items/car_keys.webp',
  money: 'assets/items/money.webp',
};

function publicAsset(game: Game, path: string): string {
  if (/^(https?:)?\//.test(path)) return path;
  return `/api/games/${encodeURIComponent(game.id)}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/** Возвращает URL иконки предмета или null, если ассета ещё нет. */
export function itemIconUrl(game: Game, id: string): string | null {
  const explicit = game.items?.[id]?.icon;
  if (explicit) return publicAsset(game, explicit);
  const path = game.id === 'zombie-blood' ? ZOMBIE_ITEM_ICONS[id] : undefined;
  return path ? publicAsset(game, path) : null;
}
