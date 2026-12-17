export type RoomRole = 'host' | 'player' | 'spectator';

export type RoomParticipant = {
  id: string;
  name: string;
  role: RoomRole;
  ready: boolean;
};

export type RoomCallbacks = {
  onReady?: () => void;
  onConnected?: () => void;
  onMessage?: (raw: string) => void;
  onClose?: () => void;
  onError?: (code: string) => void;
};

export type RoomAdaptersState = {
  protocolVersion: number;
  gameId: string;
  gameVersion: string;
};

/**
 * Игровой адаптер — мост между комнатой и правилами конкретной игры.
 * Сетевой слой не знает состояние игры и типы команд.
 */
export type RoomAdapter<State, Command, Event> = {
  createInitialState(participants: readonly RoomParticipant[]): State;
  validateCommand(state: State, actor: RoomParticipant, command: Command): string | null;
  applyCommand(state: State, command: Command): { state: State; events: Event[] };
  snapshot(state: State): unknown;
  restore(snapshot: unknown): State;
};
