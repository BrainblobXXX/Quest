'use client';

import { createSession, dispatch, type CoreSession, type CoreState, type CoreStory, type PluginRegistry } from '@/lib/core';
import { RoomGuest } from './RoomGuest';
import type { PeerRuntimeConfig } from '@/lib/net/peer';
import { RoomHost } from './RoomHost';

const HEARTBEAT_INTERVAL_MS = 3_000;
const HEARTBEAT_TIMEOUT_MS = 9_000;

export type CoreRoomHostOptions = {
  code: string;
  story: CoreStory;
  registry: PluginRegistry;
  startScene: string;
  flags?: Record<string, string>;
  peer?: PeerRuntimeConfig;
  onConnected: () => void;
  onState: (state: CoreState) => void;
  onLobby?: (message: Record<string, unknown>) => void;
  onError: (code: string) => void;
  onClose: () => void;
};

/** Хост-адаптер: единственный авторитетный CoreSession. */
export class CoreRoomHost {
  private readonly room: RoomHost;
  private session: CoreSession | null = null;
  private heartbeatTimer: number | null = null;
  private lastSeen = 0;

  constructor(private readonly options: CoreRoomHostOptions) {
    this.room = new RoomHost({ code: options.code, peer: options.peer }, {
      onConnected: () => {
        this.startHeartbeat();
        options.onConnected();
      },
      onMessage: (raw) => this.handle(raw),
      onError: options.onError,
      onClose: () => {
        this.stopHeartbeat();
        options.onClose();
      },
    });
  }

  get state(): CoreState | null {
    return this.session?.state ?? null;
  }

  start(flags: Record<string, string> = this.options.flags ?? {}): CoreState {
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
    this.session = dispatch(this.session, { type: 'activity.event', event });
    this.sendState();
    this.options.onState(this.session.state);
  }

  sendLobby(message: unknown): void {
    this.room.send(message);
  }

  close(): void {
    this.stopHeartbeat();
    this.room.close();
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.lastSeen = Date.now();
    this.heartbeatTimer = window.setInterval(() => {
      if (Date.now() - this.lastSeen > HEARTBEAT_TIMEOUT_MS) {
        this.stopHeartbeat();
        this.options.onClose();
        return;
      }
      this.room.send({ type: 'ping' });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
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
      if (this.session) this.sendState();
      return;
    }
    if (message.type === 'event' && this.session && message.event && typeof message.event === 'object') {
      this.session = dispatch(this.session, { type: 'activity.event', event: message.event as { type: string; payload?: unknown } });
      this.sendState();
      this.options.onState(this.session.state);
      return;
    }
    this.options.onLobby?.(message);
  }
}

export type CoreRoomGuestOptions = {
  code: string;
  peer?: PeerRuntimeConfig;
  onConnected: () => void;
  onState: (state: CoreState) => void;
  onLobby?: (message: Record<string, unknown>) => void;
  onError: (code: string) => void;
  onClose: () => void;
};

/** Гость не владеет CoreSession и только отправляет события/получает состояние. */
export class CoreRoomGuest {
  private readonly room: RoomGuest;
  private readonly onClose: () => void;
  private heartbeatTimer: number | null = null;
  private lastSeen = 0;

  constructor(options: CoreRoomGuestOptions) {
    this.onClose = options.onClose;
    this.room = new RoomGuest({ code: options.code, peer: options.peer }, {
      onConnected: () => {
        this.startHeartbeat();
        options.onConnected();
        this.room.send({ type: 'hello', name: 'ГОСТЬ' });
      },
      onMessage: (raw) => this.handle(raw, options.onState, options.onLobby),
      onError: options.onError,
      onClose: () => {
        this.stopHeartbeat();
        options.onClose();
      },
    });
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

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.lastSeen = Date.now();
    this.heartbeatTimer = window.setInterval(() => {
      if (Date.now() - this.lastSeen > HEARTBEAT_TIMEOUT_MS) {
        this.stopHeartbeat();
        this.onClose();
        return;
      }
      this.room.send({ type: 'ping' });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private handle(raw: string, onState: (state: CoreState) => void, onLobby?: (message: Record<string, unknown>) => void): void {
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
      onState(message.state as CoreState);
      return;
    }
    onLobby?.(message);
  }
}
