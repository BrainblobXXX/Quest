import { createRng } from '../rng';
import type { CoreEvent, CoreStory } from './types';
import { migrateState } from './migrations';
import type { CoreSession } from './session';
import type { PluginRegistry } from './plugin-registry';
import { CoreStoryError } from './story';

export const CORE_SAVE_VERSION = 2;

export type CoreSave = {
  format: 'core-save/1';
  version: number;
  storyId: string;
  storyRevision?: string;
  state: unknown;
  seed?: number;
  events?: CoreEvent[];
};

/** Кольцевой буфер событий — не даём сейву расти без границ. */
const MAX_SAVE_EVENTS = 200;

export function createSave(session: CoreSession): CoreSave {
  return {
    format: 'core-save/1',
    version: CORE_SAVE_VERSION,
    storyId: session.story.id,
    ...(session.story.revision ? { storyRevision: session.story.revision } : {}),
    state: session.state,
    ...(session.seed === undefined ? {} : { seed: session.seed }),
    events: session.events.slice(-MAX_SAVE_EVENTS),
  };
}

export function restoreSession(story: CoreStory, save: CoreSave, registry?: PluginRegistry): CoreSession {
  if (save.format !== 'core-save/1') {
    throw new CoreStoryError('E_SAVE_FORMAT', `unsupported save format: ${save.format}`);
  }
  if (save.storyId !== story.id) {
    throw new CoreStoryError('E_SAVE_STORY', `save belongs to ${save.storyId}, not ${story.id}`);
  }
  if (save.storyRevision && story.revision && save.storyRevision !== story.revision) {
    throw new CoreStoryError(
      'E_SAVE_REVISION',
      `save revision ${save.storyRevision} does not match story revision ${story.revision}`,
    );
  }
  if (save.version > CORE_SAVE_VERSION) {
    throw new CoreStoryError(
      'E_SAVE_VERSION_FUTURE',
      `save version ${save.version} is newer than supported version ${CORE_SAVE_VERSION}`,
    );
  }
  let state = migrateState(save.state);
  if (state.scene && !story.scenes[state.scene]) {
    throw new CoreStoryError('E_SAVE_SCENE', `scene ${state.scene} is missing`);
  }
  if (state.activity && registry) {
    const plugin =
      registry.get(state.activity.pluginId, state.activity.pluginVersion)
      ?? registry.get(state.activity.pluginId);
    if (!plugin) {
      // Плагин удалён/недоступен: не оставляем мягкий лок, а возвращаем игрока
      // к сцене истории, отбрасывая неразрешимую activity.
      state = { ...state, activity: undefined, activityQueue: undefined };
    } else {
      const currentStateVersion = state.activity.stateVersion ?? 0;
      const targetStateVersion = plugin.manifest.stateVersion ?? 1;
      const versionChanged =
        state.activity.pluginVersion !== plugin.manifest.version ||
        currentStateVersion < targetStateVersion;
      if (plugin.migrate && versionChanged) {
        state = {
          ...state,
          activity: {
            ...state.activity,
            state: plugin.migrate(state.activity.state, String(state.activity.stateVersion ?? 0)),
            pluginVersion: plugin.manifest.version,
            stateVersion: targetStateVersion,
          },
        };
      }
    }
  }
  return {
    story,
    state,
    ...(save.seed === undefined ? {} : { seed: save.seed }),
    rng: createRng(save.seed),
    events: save.events ?? [],
    ...(registry ? { registry } : {}),
  };
}
