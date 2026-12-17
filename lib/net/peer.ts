'use client';

import Peer, { type DataConnection } from 'peerjs';

export const PEER_ROOM_PREFIX = 'fight-na-rayone-';

type MessageHandler = (message: string) => void;

export type PeerConnectionCallbacks = {
  onReady?: () => void;
  onConnected?: () => void;
  onMessage?: MessageHandler;
  onClose?: () => void;
  onError?: (code: string) => void;
};

export type PeerConnectionHandle = {
  send: (message: string) => void;
  close: () => void;
};

/** Хост PeerJS-комнаты. ID комнаты = префикс + код, который вводит гость. */
export function createPeerHost(code: string, callbacks: PeerConnectionCallbacks): PeerConnectionHandle {
  const peer = new Peer(`${PEER_ROOM_PREFIX}${code.toUpperCase()}`, { debug: 0 });
  let connection: DataConnection | null = null;
  let opened = false;

  const attach = (incoming: DataConnection) => {
    if (connection) {
      incoming.close();
      return;
    }
    connection = incoming;
    const connected = () => {
      if (opened) return;
      opened = true;
      callbacks.onConnected?.();
    };
    if (incoming.open) connected();
    incoming.on('open', connected);
    incoming.on('data', (data) => callbacks.onMessage?.(typeof data === 'string' ? data : JSON.stringify(data)));
    incoming.on('close', () => callbacks.onClose?.());
    incoming.on('error', () => callbacks.onError?.('PEER_CONNECTION_ERROR'));
  };

  peer.on('open', () => callbacks.onReady?.());
  peer.on('connection', attach);
  peer.on('error', (error) => callbacks.onError?.(error.type ?? 'PEER_ERROR'));

  return {
    send(message) {
      if (connection?.open) connection.send(message);
    },
    close() {
      connection?.close();
      peer.destroy();
    },
  };
}

/** Гость подключается к хосту по коду комнаты. */
export function connectPeerGuest(code: string, callbacks: PeerConnectionCallbacks): PeerConnectionHandle {
  const peer = new Peer({ debug: 0 });
  let connection: DataConnection | null = null;

  peer.on('open', () => {
    const target = `${PEER_ROOM_PREFIX}${code.toUpperCase()}`;
    connection = peer.connect(target, { reliable: true });
    connection.on('open', () => callbacks.onConnected?.());
    connection.on('data', (data) => callbacks.onMessage?.(typeof data === 'string' ? data : JSON.stringify(data)));
    connection.on('close', () => callbacks.onClose?.());
    connection.on('error', () => callbacks.onError?.('PEER_CONNECTION_ERROR'));
  });
  peer.on('error', (error) => {
    const type = error.type ?? 'PEER_ERROR';
    callbacks.onError?.(type === 'peer-unavailable' ? 'ROOM_NOT_FOUND' : type);
  });

  return {
    send(message) {
      if (connection?.open) connection.send(message);
    },
    close() {
      connection?.close();
      peer.destroy();
    },
  };
}
