'use client';

import { createSession, dispatch, CoreStoryError, type CoreSession, type CoreState, type CoreStory, type PluginRegistry } from '@/lib/core';
import { RoomGuest } from './RoomGuest';
import type { PeerRuntimeConfig } from '@/lib/net/peer';
import { RoomHost } from './RoomHost';

const HEARTBEAT_INTERVAL_MS = 3_000;
const HEARTBEAT_TIMEOUT_MS = 9_000;
const ROOM_PROTOCOL_VERSION = 1;

export type RoomTransport = {
  send(message: unknown): void;
  close(): void;
};

export type RoomTransportFactory = (
  config: { code: string; peer?: PeerRuntimeConfig; prefix?: string },
  callbacks: {
    onConnected: () => void;
    onMessage: (raw: string) => void;
    onClose: () => void;
    onError: (code: string) => void;
  },
) => RoomTransport;

export type CoreRoomHostOptions = {
  code: string;
  story: CoreStory;
  registry: PluginRegistry;
  startScene: string;
  flags?: Record<string, string>;
  peer?: PeerRuntimeConfig;
  /** Инъекция транспорта для тестов; по умолчанию — PeerJS RoomHost. */
  transportFactory?: RoomTransportFactory;
  onConnected: () => void;
  /** Гость прислал корректный hello (protocolVersion/gameId/gameVersion). */
  onHandshake?: () => void;
  onState: (state: CoreState) => void;
  onLobby?: (message: Record<string, unknown>) => void;
  onError: (code: string) => void;
  onClose: () => void;
};

/** Проверка минимальной целостности входящего CoreState на госте. */
export function isValidCoreState(value: unknown): value is CoreState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Record<string, unknown>;
  if (typeof state.version !== 'number' || typeof state.storyId !== 'string' || typeof state.scene !== 'string') return false;
  if (typeof state.status !== 'string') return false;
  if (!Array.isArray(state.party) || !Array.isArray(state.visited) || !Array.isArray(state.clues) || !Array.isArray(state.log)) return false;
  if (!state.world || typeof state.world !== 'object' || !state.flags || typeof state.flags !== 'object') return false;
  if (!state.pluginState || typeof state.pluginState !== 'object') return false;
  const player = state.player as Record<string, unknown> | undefined;
  if (!player || typeof player !== 'object') return false;
  if (typeof player.id !== 'string' || typeof player.name !== 'string') return false;
  if (!player.counters || typeof player.counters !== 'object') return false;
  if (!player.items || typeof player.items !== 'object') return false;
  if (!Array.isArray(player.tags)) return false;
  return true;
}

/** Хост-адаптер: единственный авторитетный CoreSession. */
export class CoreRoomHost {
  private readonly room: RoomTransport;
  private session: CoreSession | null = null;
  /** Auth привязан к текущему соединению: сбрасывается при реконнекте/закрытии. */
  private authenticated = false;
  /** Токен первого гостя: переподключение без него отклоняется. */
  private guestToken: string | null = null;
  private closeNotified = false;
  private heartbeatTimer: number | null = null;
  private lastSeen = 0;

  constructor(private readonly options: CoreRoomHostOptions) {
    const callbacks = {
      onConnected: () => {
        // Новое соединение всегда требует нового hello, даже если это реконнект.
        this.authenticated = false;
        this.closeNotified = false;
        this.startHeartbeat();
        options.onConnected();
      },
      onMessage: (raw: string) => this.handle(raw),
      onError: options.onError,
      onClose: () => this.notifyClosed(),
    };
    const prefix = `quest-${options.story.id}-`;
    this.room = options.transportFactory
      ? options.transportFactory({ code: options.code, peer: options.peer, prefix }, callbacks)
      : new RoomHost({ code: options.code, peer: options.peer, prefix }, callbacks);
  }

  get state(): CoreState | null {
    return this.session?.state ?? null;
  }

  start(flags: Record<string, string> = this.options.flags ?? {}): CoreState | null {
    if (!this.authenticated) {
      this.options.onError('NOT_AUTHENTICATED');
      return null;
    }
    let session = createSession(this.options.story, undefined, this.options.registry);
    const entries = Object.entries(flags);
    if (entries.length) {
      session = dispatch(session, {
        type: 'effects',
        effects: entries.map(([id, value]) => ({ type: 'set_flag' as const, id, value })),
      });
    }
    session = dispatch(session, { type: 'goto', scene: this.options.startScene });
    if (session.state.scene && this.options.story.scenes[session.state.scene]?.activity) {
      session = dispatch(session, { type: 'activity.start' });
    }
    this.session = session;
    this.sendState();
    this.options.onState(session.state);
    return session.state;
  }

  /** Локальное действие хоста, например свой ход в дуэли. */
  event(event: { type: string; payload?: unknown }): void {
    if (!this.session) return;
    try {
      this.session = dispatch(this.session, { type: 'activity.event', event: { ...event, actor: 'host' as const } });
      this.sendState();
      this.options.onState(this.session.state);
    } catch (error) {
      this.options.onError(error instanceof CoreStoryError ? error.code : 'DISPATCH_ERROR');
    }
  }

  sendLobby(message: unknown): void {
    this.room.send(message);
  }

  close(): void {
    this.authenticated = false;
    this.stopHeartbeat();
    this.room.close();
  }

  private notifyClosed(): void {
    if (this.closeNotified) return;
    this.closeNotified = true;
    this.authenticated = false;
    this.stopHeartbeat();
    this.options.onClose();
  }

  private startHeartbeat(): void {
    if (typeof window === 'undefined') return;
    this.stopHeartbeat();
    this.lastSeen = Date.now();
    this.heartbeatTimer = window.setInterval(() => {
      if (Date.now() - this.lastSeen > HEARTBEAT_TIMEOUT_MS) {
        // Таймаут — потеря соединения: сбрасываем auth и закрываем транспорт,
        // чтобы старый гость не мог слать события после обрыва.
        this.notifyClosed();
        this.room.close();
        return;
      }
      this.room.send({ type: 'ping' });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private sendState(): void {
    if (!this.session) return;
    this.room.send({ type: 'state', state: this.session.state });
  }

  private handle(raw: string): void {
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }
    this.lastSeen = Date.now();
    if (message.type === 'ping') {
      this.room.send({ type: 'pong' });
      return;
    }
    if (message.type === 'pong') return;
    if (message.type === 'hello') {
      const protocolOk = message.protocolVersion === ROOM_PROTOCOL_VERSION;
      const gameOk = message.gameId === this.options.story.id;
      const expectedVersion = this.options.story.revision;
      const versionOk = !expectedVersion || message.gameVersion === expectedVersion;
      const clientToken = typeof message.clientToken === 'string' && message.clientToken ? message.clientToken : null;
      const rejoinOk = this.guestToken === null || clientToken === this.guestToken;
      if (!protocolOk || !gameOk || !versionOk || !rejoinOk) {
        this.authenticated = false;
        this.options.onError(rejoinOk ? 'PROTOCOL_MISMATCH' : 'REJOIN_MISMATCH');
        this.close();
        return;
      }
      if (clientToken) this.guestToken = clientToken;
      this.authenticated = true;
      this.options.onHandshake?.();
      if (this.session) this.sendState();
      return;
    }
    if (message.type === 'event' && message.event && typeof message.event === 'object') {
      if (!this.authenticated) {
        this.options.onError('NOT_AUTHENTICATED');
        this.close();
        return;
      }
      if (!this.session) return;
      const incoming = message.event as { type: string; payload?: unknown };
      try {
        // Роль отправителя задаёт хост, а не payload — гость не может ходить за хоста.
        this.session = dispatch(this.session, { type: 'activity.event', event: { type: incoming.type, payload: incoming.payload, actor: 'guest' as const } });
        this.sendState();
        this.options.onState(this.session.state);
      } catch (error) {
        this.options.onError(error instanceof CoreStoryError ? error.code : 'DISPATCH_ERROR');
      }
      return;
    }
    // Lobby-сообщения принимаем только от аутентифицированного гостя.
    if (!this.authenticated) return;
    this.options.onLobby?.(message);
  }
}

export type CoreRoomGuestOptions = {
  code: string;
  gameId: string;
  gameVersion?: string;
  /** Токен переподключения того же гостя (если уже известен). */
  rejoinToken?: string;
  peer?: PeerRuntimeConfig;
  /** Инъекция транспорта для тестов; по умолчанию — PeerJS RoomGuest. */
  transportFactory?: RoomTransportFactory;
  onConnected: () => void;
  onState: (state: CoreState) => void;
  onLobby?: (message: Record<string, unknown>) => void;
  onError: (code: string) => void;
  onClose: () => void;
};

const ROOM_TOKEN_PREFIX = 'quest:room-token:';

function createClientToken(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch {
    // fallback ниже
  }
  return `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function readStoredRoomToken(key: string): string | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(ROOM_TOKEN_PREFIX + key) : null;
  } catch {
    return null;
  }
}

function storeRoomToken(key: string, token: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(ROOM_TOKEN_PREFIX + key, token);
  } catch {
    // приватный режим/квота — токен останется только в памяти экземпляра
  }
}

/** Гость не владеет CoreSession и только отправляет события/получает состояние. */
export class CoreRoomGuest {
  private readonly room: RoomTransport;
  private readonly onClose: () => void;
  private readonly clientToken: string;
  private closeNotified = false;
  private heartbeatTimer: number | null = null;
  private lastSeen = 0;

  constructor(options: CoreRoomGuestOptions) {
    this.onClose = options.onClose;
    const tokenKey = `${options.gameId}:${options.code.toUpperCase()}`;
    this.clientToken = options.rejoinToken ?? readStoredRoomToken(tokenKey) ?? createClientToken();
    storeRoomToken(tokenKey, this.clientToken);
    const callbacks = {
      onConnected: () => {
        this.closeNotified = false;
        this.startHeartbeat();
        options.onConnected();
        this.room.send({
          type: 'hello',
          name: 'ГОСТЬ',
          protocolVersion: ROOM_PROTOCOL_VERSION,
          gameId: options.gameId,
          gameVersion: options.gameVersion,
          clientToken: this.clientToken,
        });
      },
      onMessage: (raw: string) => this.handle(raw, options.onState, options.onLobby, options.onError),
      onError: options.onError,
      onClose: () => this.notifyClosed(),
    };
    const prefix = `quest-${options.gameId}-`;
    this.room = options.transportFactory
      ? options.transportFactory({ code: options.code, peer: options.peer, prefix }, callbacks)
      : new RoomGuest({ code: options.code, peer: options.peer, prefix }, callbacks);
  }

  /** Токен для переподключения этого же гостя. */
  get rejoinToken(): string {
    return this.clientToken;
  }

  event(event: { type: string; payload?: unknown }): void {
    this.room.send({ type: 'event', event });
  }

  sendLobby(message: unknown): void {
    this.room.send(message);
  }

  close(): void {
    this.stopHeartbeat();
    this.room.close();
  }

  private notifyClosed(): void {
    if (this.closeNotified) return;
    this.closeNotified = true;
    this.stopHeartbeat();
    this.onClose();
  }

  private startHeartbeat(): void {
    if (typeof window === 'undefined') return;
    this.stopHeartbeat();
    this.lastSeen = Date.now();
    this.heartbeatTimer = window.setInterval(() => {
      if (Date.now() - this.lastSeen > HEARTBEAT_TIMEOUT_MS) {
        this.notifyClosed();
        this.room.close();
        return;
      }
      this.room.send({ type: 'ping' });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private handle(
    raw: string,
    onState: (state: CoreState) => void,
    onLobby?: (message: Record<string, unknown>) => void,
    onError?: (code: string) => void,
  ): void {
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }
    this.lastSeen = Date.now();
    if (message.type === 'ping') {
      this.room.send({ type: 'pong' });
      return;
    }
    if (message.type === 'pong') return;
    if (message.type === 'state' && message.state) {
      const state = message.state;
      if (!isValidCoreState(state)) {
        onError?.('INVALID_STATE');
        return;
      }
      onState(state);
      return;
    }
    onLobby?.(message);
  }
}
