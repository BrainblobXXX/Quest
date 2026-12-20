import type { CoreSoundtrack, CoreSoundtrackZone } from './types';

export type SelectedSoundtrack = {
  zone?: CoreSoundtrackZone;
  src?: string;
  tracks?: readonly string[];
};

/** Первая зона, подходящая сцене или её activity; иначе общий саундтрек. */
export function selectSoundtrack(
  soundtrack: CoreSoundtrack | undefined,
  sceneId: string,
  activityTypes: readonly (string | undefined)[] = [],
): SelectedSoundtrack {
  if (!soundtrack) return {};
  const zone = soundtrack.zones?.find((item) =>
    Boolean(item.scenes?.includes(sceneId))
    || activityTypes.some((type) => Boolean(type && item.activities?.includes(type))),
  );
  return {
    zone,
    src: zone?.src ?? soundtrack.default,
    tracks: zone?.tracks ?? (zone ? undefined : soundtrack.defaultTracks),
  };
}
