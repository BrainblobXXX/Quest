'use client';

import Peer, { type DataConnection, type PeerOptions } from 'peerjs';

export const PEER_ROOM_PREFIX = 'fight-na-rayone-';

export type PeerRuntimeConfig = {
  host?: string;
  port?: number;
  path?: string;
  secure?: boolean;
  key?: string;
  iceServers?: RTCIceServer[];
};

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
function peerOptions(config?: PeerRuntimeConfig): PeerOptions {
  const options: PeerOptions = { debug: 0 };
  if (config?.host) options.host = config.host;
  if (config?.port !== undefined) options.port = config.port;
  if (config?.path) options.path = config.path;
  if (config?.secure !== undefined) options.secure = config.secure;
  if (config?.key) options.key = config.key;
  if (config?.iceServers?.length) options.config = { ...(options.config ?? {}), iceServers: config.iceServers };
  return options;
}

export function createPeerHost(
  code: string,
  callbacks: PeerConnectionCallbacks,
  config?: PeerRuntimeConfig,
  prefix: string = PEER_ROOM_PREFIX,
): PeerConnectionHandle {
  // Не падаем молча в публичный PeerJS: без собственного сервера сеть недоступна.
  if (!config?.host) {
    queueMicrotask(() => callbacks.onError?.('PEER_CONFIG_MISSING'));
    return { send() {}, close() {} };
  }
  const peer = new Peer(`${prefix}${code.toUpperCase()}`, peerOptions(config));
  let connection: DataConnection | null = null;
  let opened = false;
  const pending: string[] = [];
  const flush = () => {
    while (pending.length && connection?.open) {
      const item = pending.shift()!;
      try { connection.send(item); } catch { /* connection may close mid-send */ }
    }
  };

  const attach = (incoming: DataConnection) => {
    // Не даём третьему игроку «перехватить» живую сессию: пока существующее
    // соединение открыто, новое входящее отклоняем. Переподключение допустимо
    // только когда старое соединение уже закрыто/потеряно.
    if (connection && connection.open) {
      try { incoming.close(); } catch { /* already closed */ }
      return;
    }
    if (connection && connection !== incoming) {
      const stale = connection;
      connection = null;
      opened = false;
      try { stale.close(); } catch { /* already closed */ }
    }
    connection = incoming;
    opened = false;
    const connected = () => {
      if (opened) return;
      opened = true;
      callbacks.onConnected?.();
      flush();
    };
    if (incoming.open) connected();
    incoming.on('open', connected);
    incoming.on('data', (data) => callbacks.onMessage?.(typeof data === 'string' ? data : JSON.stringify(data)));
    incoming.on('close', () => {
      if (connection !== incoming) return;
      connection = null;
      opened = false;
      callbacks.onClose?.();
    });
    incoming.on('error', () => callbacks.onError?.('PEER_CONNECTION_ERROR'));
  };

  peer.on('open', () => callbacks.onReady?.());
  peer.on('connection', attach);
  peer.on('error', (error) => callbacks.onError?.(error.type === 'unavailable-id' ? 'ROOM_IN_USE' : (error.type ?? 'PEER_ERROR')));
  peer.on('disconnected', () => {
    if (peer.destroyed) return;
    window.setTimeout(() => {
      if (!peer.destroyed) {
        try { peer.reconnect(); } catch { /* signaling server may be down */ }
      }
    }, 1200);
  });

  return {
    send(message) {
      if (connection?.open) connection.send(message);
      else if (pending.length < 64) pending.push(message);
    },
    close() {
      connection?.close();
      peer.destroy();
    },
  };
}

/** Гость подключается к хосту по коду комнаты. */
export function connectPeerGuest(
  code: string,
  callbacks: PeerConnectionCallbacks,
  config?: PeerRuntimeConfig,
  prefix: string = PEER_ROOM_PREFIX,
): PeerConnectionHandle {
  // Не падаем молча в публичный PeerJS: без собственного сервера сеть недоступна.
  if (!config?.host) {
    queueMicrotask(() => callbacks.onError?.('PEER_CONFIG_MISSING'));
    return { send() {}, close() {} };
  }
  const peer = new Peer(peerOptions(config));
  let connection: DataConnection | null = null;
  const pending: string[] = [];
  const flush = () => {
    while (pending.length && connection?.open) {
      const item = pending.shift()!;
      try { connection.send(item); } catch { /* connection may close mid-send */ }
    }
  };

  peer.on('open', () => {
    const target = `${prefix}${code.toUpperCase()}`;
    connection = peer.connect(target, { reliable: true });
    connection.on('open', () => {
      callbacks.onConnected?.();
      flush();
    });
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
      else if (pending.length < 64) pending.push(message);
    },
    close() {
      connection?.close();
      peer.destroy();
    },
  };
}
