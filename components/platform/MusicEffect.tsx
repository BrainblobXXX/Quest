'use client';

import { useEffect } from 'react';
import { audio } from '@/lib/audio';

/**
 * Музыка сцены через общий аудиодвижок.
 * playMusic сам решает: не перезапускать тот же трек, выдержать паузу,
 * учесть настройки громкости/выключения и сделать кроссфейд.
 */
export function MusicEffect({
  src,
  tracks,
  immediate = false,
}: {
  src?: string;
  tracks?: readonly string[];
  /** Не ждать минимальный интервал удержания трека (для сюжетных переходов). */
  immediate?: boolean;
}) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (tracks && tracks.length > 1) audio.playMusicPlaylist(tracks, 1.2);
    else if (src) audio.playMusic(src, 1.2, immediate);
  }, [src, tracks, immediate]);
  return null;
}
