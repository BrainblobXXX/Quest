'use client';

import { createSession, dispatch, type CoreSession, type CoreState, type CoreStory, type PluginRegistry } from '@/lib/core';
import { RoomGuest } from './RoomGuest';
import type { PeerRuntimeConfig } from '@/lib/net/peer';
import { RoomHost } from './RoomHost';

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

  constructor(private readonly options: CoreRoomHostOptions) {
    this.room = new RoomHost({ code: options.code, peer: options.peer }, {
      onConnected: options.onConnected,
      onMessage: (raw) => this.handle(raw),
      onError: options.onError,
      onClose: options.onClose,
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
    this.room.close();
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
  onError: (code: string) => void;
  onClose: () => void;
};

/** Гость не владеет CoreSession и только отправляет события/получает состояние. */
export class CoreRoomGuest {
  private readonly room: RoomGuest;

  constructor(options: CoreRoomGuestOptions) {
    this.room = new RoomGuest({ code: options.code, peer: options.peer }, {
      onConnected: () => {
        options.onConnected();
        this.room.send({ type: 'hello', name: 'ГОСТЬ' });
      },
      onMessage: (raw) => this.handle(raw, options.onState),
      onError: options.onError,
      onClose: options.onClose,
    });
  }

  event(event: { type: string; payload?: unknown }): void {
    this.room.send({ type: 'event', event });
  }

  sendLobby(message: unknown): void {
    this.room.send(message);
  }

  close(): void {
    this.room.close();
  }

  private handle(raw: string, onState: (state: CoreState) => void): void {
    let message: Record<string, unknown>;
    try {
      message = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }
    if (message.type === 'state' && message.state) onState(message.state as CoreState);
  }
}
