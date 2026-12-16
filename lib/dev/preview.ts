import { enterScene } from '@/lib/core';
import type { CoreSession, CoreState } from '@/lib/core';

/** Поставить сцену на начало, не меняя накопленные counters/items. */
export function replaySceneInSession(session: CoreSession, sceneId: string): CoreSession {
  const state: CoreState = {
    ...session.state,
    scene: sceneId,
    activity: undefined,
    activityQueue: undefined,
    sceneLogStart: session.state.log.length,
    status: 'active',
  };
  return {
    ...session,
    state: enterScene(session.story, state, sceneId, session.rng),
  };
}

/** Снимок состояния для выхода из dev-режима. */
export function cloneState(state: CoreState): CoreState {
  return JSON.parse(JSON.stringify(state)) as CoreState;
}
