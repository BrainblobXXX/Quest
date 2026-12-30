'use client';

import { useMemo } from 'react';
import type { CoreSoundtrack } from '@/lib/core';
import { selectSoundtrack } from '@/lib/core/soundtrack';
import { MusicEffect } from './MusicEffect';

/**
 * Зонный саундтрек: трек выбирается по сцене или типу activity,
 * а не по «настроению» каждой сцены.
 */
export function SoundtrackMusic({
  soundtrack,
  sceneId,
  activityType,
  pluginId,
  activityPhase,
  assetBase,
  assetVersion,
  immediate = false,
}: {
  soundtrack?: CoreSoundtrack;
  sceneId: string;
  activityType?: string;
  pluginId?: string;
  activityPhase?: string;
  assetBase: string;
  assetVersion: string;
  immediate?: boolean;
}) {
  const music = useMemo(() => {
    const selected = selectSoundtrack(soundtrack, sceneId, [activityType, pluginId], activityPhase);
    const url = (path: string) => {
      const raw = /^(https?:|data:|\/)/.test(path) ? path : `${assetBase}${path.replace(/^\//, '')}`;
      if (/^(https?:|data:)/.test(raw) || /[?&]v=/.test(raw)) return raw;
      return `${raw}${raw.includes('?') ? '&' : '?'}v=${encodeURIComponent(assetVersion)}`;
    };
    if (selected.tracks?.length) {
      const urls = selected.tracks.map(url);
      return urls.length > 1 ? { tracks: urls } : { src: urls[0] };
    }
    if (selected.src) return { src: url(selected.src) };
    return {};
  }, [soundtrack, sceneId, activityType, pluginId, activityPhase, assetBase, assetVersion]);

  return <MusicEffect src={music.src} tracks={music.tracks} immediate={immediate} />;
}
