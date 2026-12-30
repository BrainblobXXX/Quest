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
  activityPhase?: string,
): SelectedSoundtrack {
  if (!soundtrack) return {};
  const zone = soundtrack.zones?.find((item) => {
    const matchesScene = Boolean(item.scenes?.includes(sceneId));
    const matchesActivity = activityTypes.some((type) => Boolean(type && item.activities?.includes(type)));
    if (!matchesScene && !matchesActivity) return false;
    if (item.phases?.length) return Boolean(activityPhase && item.phases.includes(activityPhase));
    return true;
  });
  return {
    zone,
    src: zone?.src ?? soundtrack.default,
    tracks: zone?.tracks ?? (zone ? undefined : soundtrack.defaultTracks),
  };
}
