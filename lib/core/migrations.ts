import type { CoreActivityState, CoreState } from './types';

export const CORE_STATE_VERSION = 2;

type AnyState = Record<string, unknown>;

function object(value: unknown): AnyState {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as AnyState : {};
}

function actor(value: unknown, id = 'player', name = 'ИГРОК'): CoreState['player'] {
  const source = object(value);
  const counters = object(source.counters);
  const items = object(source.items);
  return {
    id: typeof source.id === 'string' ? source.id : id,
    name: typeof source.name === 'string' ? source.name : name,
    counters: Object.fromEntries(
      Object.entries(counters).filter(([, value]) => typeof value === 'number'),
    ) as Record<string, number>,
    items: Object.fromEntries(
      Object.entries(items).map(([key, value]) => {
        const item = object(value);
        return [key, {
          count: typeof item.count === 'number' ? item.count : 1,
          ...(typeof item.equipped === 'boolean' ? { equipped: item.equipped } : {}),
          ...(typeof item.charges === 'number' ? { charges: item.charges } : {}),
        }];
      }),
    ),
    tags: Array.isArray(source.tags) ? source.tags.filter((value): value is string => typeof value === 'string') : [],
  };
}

function activity(value: unknown): CoreActivityState | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const source = value as AnyState;
  if (typeof source.pluginId !== 'string') return undefined;
  const status = source.status;
  return {
    id: typeof source.id === 'string' ? source.id : 'activity',
    pluginId: source.pluginId,
    config: object(source.config) as Record<string, unknown>,
    state: source.state,
    status: status === 'active' || status === 'completed' || status === 'cancelled' ? status : 'cancelled',
    ...(typeof source.pluginVersion === 'string' ? { pluginVersion: source.pluginVersion } : {}),
    ...(typeof source.stateVersion === 'number' ? { stateVersion: source.stateVersion } : {}),
    ...(typeof source.logStart === 'number' ? { logStart: source.logStart } : {}),
    ...(source.sandbox !== undefined ? { sandbox: source.sandbox as CoreActivityState['sandbox'] } : {}),
  };
}

/** Миграция старого/частичного состояния в текущую версию. */
export function migrateState(raw: unknown): CoreState {
  const source = object(raw);
  const version = typeof source.version === 'number' ? source.version : 0;
  if (version > CORE_STATE_VERSION) {
    throw new Error(`E_STATE_VERSION_FUTURE:${version}`);
  }

  // Текущая версия состояния уже в нужной форме: возвращаем как есть, чтобы
  // не реконструировать activity и не терять logStart/stateVersion/sandbox.
  if (version === CORE_STATE_VERSION) {
    return source as unknown as CoreState;
  }

  const player = actor(source.player, 'player', typeof source.playerName === 'string' ? source.playerName : 'ИГРОК');
  return {
    version: CORE_STATE_VERSION,
    storyId: typeof source.storyId === 'string' ? source.storyId : '',
    scene: typeof source.scene === 'string' ? source.scene : '',
    player,
    party: Array.isArray(source.party)
      ? source.party.map((member, index) => actor(member, `party-${index}`, 'СПУТНИК'))
      : [],
    world: Object.fromEntries(
      Object.entries(object(source.world)).filter(([, value]) => typeof value === 'number'),
    ) as Record<string, number>,
    flags: object(source.flags) as CoreState['flags'],
    clues: Array.isArray(source.clues) ? source.clues.filter((value): value is string => typeof value === 'string') : [],
    quests: object(source.quests) as CoreState['quests'],
    time: {
      day: typeof object(source.time).day === 'number' ? object(source.time).day as number : 1,
      turn: typeof object(source.time).turn === 'number' ? object(source.time).turn as number : 1,
      ...(typeof object(source.time).seconds === 'number' ? { seconds: object(source.time).seconds as number } : {}),
    },
    visited: Array.isArray(source.visited) ? source.visited.filter((value): value is string => typeof value === 'string') : [],
    status: source.status === 'won' || source.status === 'lost' ? source.status : 'active',
    log: Array.isArray(source.log) ? source.log.filter((value): value is string => typeof value === 'string') : [],
    ...(typeof source.sceneLogStart === 'number' ? { sceneLogStart: source.sceneLogStart } : {}),
    ...(source.initialRollDone === true ? { initialRollDone: true } : {}),
    ...(object(source.initialCounters) && Object.keys(object(source.initialCounters)).length
      ? {
          initialCounters: Object.fromEntries(
            Object.entries(object(source.initialCounters)).filter(([, value]) => typeof value === 'number'),
          ) as Record<string, number>,
        }
      : {}),
    ...(object(source.openedProps) && Object.keys(object(source.openedProps)).length
      ? {
          openedProps: Object.fromEntries(
            Object.entries(object(source.openedProps))
              .filter(([, value]) => Array.isArray(value))
              .map(([key, value]) => [key, (value as unknown[]).filter((item): item is string => typeof item === 'string')]),
          ),
        }
      : {}),
    ...(object(source.encounters) ? { encounters: object(source.encounters) as CoreState['encounters'] } : {}),
    pluginState: object(source.pluginState) as Record<string, unknown>,
    ...(Array.isArray(source.activityQueue) ? { activityQueue: source.activityQueue as CoreState['activityQueue'] } : {}),
    ...(activity(source.activity) ? { activity: activity(source.activity) } : {}),
  };
}
