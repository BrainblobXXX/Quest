'use client';

import { connectPeerGuest, type PeerConnectionHandle, type PeerRuntimeConfig } from '@/lib/net/peer';
import type { RoomCallbacks } from './types';

export type RoomGuestConfig = {
  code: string;
  peer?: PeerRuntimeConfig;
  prefix?: string;
};

/** Гостевая сторона комнаты. */
export class RoomGuest {
  private readonly handle: PeerConnectionHandle;

  constructor(config: RoomGuestConfig, callbacks: RoomCallbacks) {
    this.handle = connectPeerGuest(config.code, {
      onConnected: callbacks.onConnected,
      onMessage: callbacks.onMessage,
      onClose: callbacks.onClose,
      onError: callbacks.onError,
    }, config.peer, config.prefix);
  }

  send(message: unknown): void {
    this.handle.send(JSON.stringify(message));
  }

  close(): void {
    this.handle.close();
  }
}
