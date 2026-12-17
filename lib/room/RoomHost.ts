'use client';

import { createPeerHost, type PeerConnectionHandle, type PeerRuntimeConfig } from '@/lib/net/peer';
import type { RoomCallbacks } from './types';

export type RoomHostConfig = {
  code: string;
  peer?: PeerRuntimeConfig;
};

/** Комната движка: пока использует одного гостя, но не знает конкретную игру. */
export class RoomHost {
  private readonly handle: PeerConnectionHandle;

  constructor(config: RoomHostConfig, callbacks: RoomCallbacks) {
    this.handle = createPeerHost(config.code, {
      onReady: callbacks.onReady,
      onConnected: callbacks.onConnected,
      onMessage: callbacks.onMessage,
      onClose: callbacks.onClose,
      onError: callbacks.onError,
    }, config.peer);
  }

  send(message: unknown): void {
    this.handle.send(JSON.stringify(message));
  }

  close(): void {
    this.handle.close();
  }
}
