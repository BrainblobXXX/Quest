export const DUEL_MENU_TRACKS = [
  'audio/Dixy.mp3',
  'audio/Kotiki.mp3',
  'audio/Ogurets.mp3',
] as const;

export const DUEL_FIGHT_MUSIC = 'sfx/fight_music.mp3';

export function duelMenuTrackUrls(assetBase: string): string[] {
  return DUEL_MENU_TRACKS.map((track) => `${assetBase}${track}`);
}
