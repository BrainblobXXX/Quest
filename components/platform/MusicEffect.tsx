'use client';

import { useEffect } from 'react';
import { audio } from '@/lib/audio';

/**
 * Музыка сцены через общий аудиодвижок.
 * playMusic сам решает: не перезапускать тот же трек, выдержать паузу,
 * учесть настройки громкости/выключения и сделать кроссфейд.
 */
export function MusicEffect({ src, tracks }: { src?: string; tracks?: readonly string[] }) {
  useEffect(() => {
    if (!src || typeof window === 'undefined') return;
    if (tracks && tracks.length > 1) audio.playMusicPlaylist(tracks, 1.2);
    else audio.playMusic(src, 1.2);
  }, [src, tracks]);
  return null;
}
