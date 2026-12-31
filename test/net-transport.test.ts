import assert from 'node:assert/strict';
import test from 'node:test';
import { CoreRoomGuest, CoreRoomHost, type RoomTransportFactory } from '../lib/room/CoreRoomAdapter';
import {  type CoreStory } from '../lib/core';
import { createGenericRegistry } from '../lib/mechanics';

type TransportCallbacks = Parameters<RoomTransportFactory>[1];

function makeFakeTransport() {
  const sent: unknown[] = [];
  let callbacks: TransportCallbacks | null = null;
  let closedCount = 0;
  let transportConfig: Parameters<RoomTransportFactory>[0] | null = null;
  const factory: RoomTransportFactory = (config, cb) => {
    callbacks = cb;
    transportConfig = config;
    return {
      send: (message: unknown) => sent.push(message),
      close: () => { closedCount += 1; },
    };
  };
  return {
    factory,
    sent,
    closed: () => closedCount,
    callbacks: () => callbacks!,
    config: () => transportConfig!,
  };
}

const story: CoreStory = {
  format: 'story/1',
  id: 'net-test',
  title: 'Net Test',
  start: 'a',
  revision: 'r1',
  scenes: { a: { id: 'a', title: 'A', text: '' } },
};

function makeHost(fake: ReturnType<typeof makeFakeTransport>, errors: string[], extra: Partial<ConstructorParameters<typeof CoreRoomHost>[0]> = {}) {
  return new CoreRoomHost({
    code: 'ABCD1234',
    story,
    registry: createGenericRegistry(),
    startScene: 'a',
    transportFactory: fake.factory,
    onConnected: () => {},
    onState: () => {},
    onError: (code) => errors.push(code),
    onClose: () => {},
    ...extra,
  });
}

const HELLO = JSON.stringify({ type: 'hello', protocolVersion: 1, gameId: 'net-test', gameVersion: 'r1', clientToken: 'client-1' });

test('NET-4: host rejects protocol/game/version mismatch on hello and closes the connection', () => {
  for (const hello of [
    { type: 'hello', protocolVersion: 999, gameId: 'net-test', gameVersion: 'r1' },
    { type: 'hello', protocolVersion: 1, gameId: 'other-game', gameVersion: 'r1' },
    { type: 'hello', protocolVersion: 1, gameId: 'net-test', gameVersion: 'r2' },
  ]) {
    const errors: string[] = [];
    const fake = makeFakeTransport();
    makeHost(fake, errors);
    fake.callbacks().onMessage(JSON.stringify(hello));
    assert.ok(errors.includes('PROTOCOL_MISMATCH'));
    assert.equal(fake.closed(), 1);
  }
});

test('NET-4: host does not start a session before a valid handshake', () => {
  const errors: string[] = [];
  const fake = makeFakeTransport();
  const host = makeHost(fake, errors);
  assert.equal(host.start(), null);
  assert.ok(errors.includes('NOT_AUTHENTICATED'));
  assert.ok(!fake.sent.some((message) => (message as { type?: string }).type === 'state'));
});

test('NET-4: host accepts valid hello and then starts/sends state', () => {
  const errors: string[] = [];
  const fake = makeFakeTransport();
  let handshakes = 0;
  const host = makeHost(fake, errors, { onHandshake: () => { handshakes += 1; } });
  fake.callbacks().onMessage(HELLO);
  assert.equal(handshakes, 1);
  assert.notEqual(host.start(), null);
  assert.ok(fake.sent.some((message) => (message as { type?: string }).type === 'state'));
});

test('NET-4: host rejects events before hello and closes the connection', () => {
  const errors: string[] = [];
  const fake = makeFakeTransport();
  makeHost(fake, errors);
  fake.callbacks().onMessage(JSON.stringify({ type: 'event', event: { type: 'roll' } }));
  assert.ok(errors.includes('NOT_AUTHENTICATED'));
  assert.equal(fake.closed(), 1);
});

test('NET-4: host ignores events after a failed handshake', () => {
  const errors: string[] = [];
  const fake = makeFakeTransport();
  makeHost(fake, errors);
  fake.callbacks().onMessage(JSON.stringify({ type: 'hello', protocolVersion: 999, gameId: 'net-test', gameVersion: 'r1' }));
  fake.callbacks().onMessage(JSON.stringify({ type: 'event', event: { type: 'roll' } }));
  assert.ok(errors.includes('PROTOCOL_MISMATCH'));
  assert.ok(!fake.sent.some((message) => (message as { type?: string }).type === 'state'));
});

test('NET-4: guest sends hello with gameId, gameVersion and protocolVersion', () => {
  const fake = makeFakeTransport();
  new CoreRoomGuest({
    code: 'ABCD1234',
    gameId: 'net-test',
    gameVersion: 'r1',
    transportFactory: fake.factory,
    onConnected: () => {},
    onState: () => {},
    onError: () => {},
    onClose: () => {},
  });
  fake.callbacks().onConnected();
  const hello = fake.sent.find((message) => (message as { type?: string }).type === 'hello') as
    | { gameId?: string; gameVersion?: string; protocolVersion?: number }
    | undefined;
  assert.equal(hello?.gameId, 'net-test');
  assert.equal(hello?.gameVersion, 'r1');
  assert.equal(hello?.protocolVersion, 1);
});

test('NET-5: guest rejects invalid incoming state', () => {
  const errors: string[] = [];
  const fake = makeFakeTransport();
  new CoreRoomGuest({
    code: 'ABCD1234',
    gameId: 'net-test',
    transportFactory: fake.factory,
    onConnected: () => {},
    onState: () => {},
    onError: (code) => errors.push(code),
    onClose: () => {},
  });
  fake.callbacks().onMessage(JSON.stringify({ type: 'state', state: { version: 'x' } }));
  fake.callbacks().onMessage(JSON.stringify({
    type: 'state',
    state: {
      version: 2, storyId: 'net-test', scene: 'a', status: 'active',
      party: [], visited: [], clues: [], log: [], world: {}, flags: {}, pluginState: {},
      player: { id: 'p', name: 'P', counters: 'bad', items: {}, tags: [] },
    },
  }));
  assert.equal(errors.filter((code) => code === 'INVALID_STATE').length, 2);
});

test('NET: host and guest use the same per-game room prefix', () => {
  const hostFake = makeFakeTransport();
  const guestFake = makeFakeTransport();
  makeHost(hostFake, []);
  new CoreRoomGuest({
    code: 'ABCD1234',
    gameId: 'net-test',
    transportFactory: guestFake.factory,
    onConnected: () => {},
    onState: () => {},
    onError: () => {},
    onClose: () => {},
  });
  assert.equal(hostFake.config().prefix, guestFake.config().prefix);
  assert.match(hostFake.config().prefix ?? '', /net-test/);
});

test('NET: auth resets on close and a reconnected guest must send hello again', () => {
  const errors: string[] = [];
  const fake = makeFakeTransport();
  let closedCalls = 0;
  const host = makeHost(fake, errors, { onClose: () => { closedCalls += 1; } });
  fake.callbacks().onConnected();
  fake.callbacks().onMessage(HELLO);
  assert.notEqual(host.start(), null);

  fake.callbacks().onClose();
  fake.callbacks().onConnected();
  const sentBefore = fake.sent.length;
  fake.callbacks().onMessage(JSON.stringify({ type: 'event', event: { type: 'roll' } }));
  assert.ok(errors.includes('NOT_AUTHENTICATED'));
  assert.equal(fake.closed(), 1);
  assert.equal(closedCalls, 1);
  assert.ok(!fake.sent.slice(sentBefore).some((message) => (message as { type?: string }).type === 'state'));
});

test('NET: reconnected guest with the same token is accepted after hello', () => {
  const errors: string[] = [];
  const fake = makeFakeTransport();
  const host = makeHost(fake, errors);
  fake.callbacks().onConnected();
  fake.callbacks().onMessage(HELLO);
  assert.notEqual(host.start(), null);

  fake.callbacks().onClose();
  fake.callbacks().onConnected();
  const sentBefore = fake.sent.length;
  fake.callbacks().onMessage(HELLO);
  assert.ok(!errors.includes('NOT_AUTHENTICATED'));
  assert.ok(fake.sent.slice(sentBefore).some((message) => (message as { type?: string }).type === 'state'));
});

test('NET: reconnect with a different token is rejected', () => {
  const errors: string[] = [];
  const fake = makeFakeTransport();
  makeHost(fake, errors);
  fake.callbacks().onConnected();
  fake.callbacks().onMessage(HELLO);

  fake.callbacks().onClose();
  fake.callbacks().onConnected();
  fake.callbacks().onMessage(JSON.stringify({ type: 'hello', protocolVersion: 1, gameId: 'net-test', gameVersion: 'r1', clientToken: 'other' }));
  assert.ok(errors.includes('REJOIN_MISMATCH'));
  assert.equal(fake.closed(), 1);
});

test('NET: guest hello carries clientToken and rejoinToken persists', () => {
  const fake = makeFakeTransport();
  const guest = new CoreRoomGuest({
    code: 'ABCD1234',
    gameId: 'net-test',
    transportFactory: fake.factory,
    onConnected: () => {},
    onState: () => {},
    onError: () => {},
    onClose: () => {},
  });
  fake.callbacks().onConnected();
  const hello = fake.sent.find((message) => (message as { type?: string }).type === 'hello') as { clientToken?: string } | undefined;
  assert.ok(typeof hello?.clientToken === 'string' && hello.clientToken.length > 0);
  assert.equal(hello?.clientToken, guest.rejoinToken);

  const fake2 = makeFakeTransport();
  const guest2 = new CoreRoomGuest({
    code: 'ABCD1234',
    gameId: 'net-test',
    rejoinToken: 'token-x',
    transportFactory: fake2.factory,
    onConnected: () => {},
    onState: () => {},
    onError: () => {},
    onClose: () => {},
  });
  fake2.callbacks().onConnected();
  const hello2 = fake2.sent.find((message) => (message as { type?: string }).type === 'hello') as { clientToken?: string } | undefined;
  assert.equal(hello2?.clientToken, 'token-x');
  assert.equal(guest2.rejoinToken, 'token-x');
});

test('NET: heartbeat timeout resets auth and closes the transport', () => {
  const globalWithWindow = globalThis as unknown as { window?: unknown };
  const realWindow = globalWithWindow.window;
  const realDateNow = Date.now;
  const interval: { cb: (() => void) | null } = { cb: null };
  let now = 1_000_000;
  Date.now = () => now;
  globalWithWindow.window = {
    setInterval: (callback: () => void) => { interval.cb = callback; return 1; },
    clearInterval: () => {},
  };
  try {
    const errors: string[] = [];
    const fake = makeFakeTransport();
    let closedCalls = 0;
    const host = makeHost(fake, errors, { onClose: () => { closedCalls += 1; } });
    fake.callbacks().onConnected();
    fake.callbacks().onMessage(HELLO);
    assert.notEqual(host.start(), null);
    assert.ok(interval.cb, 'heartbeat должен быть запланирован');
    now += 10_000;
    interval.cb!();
    assert.equal(fake.closed(), 1);
    assert.equal(closedCalls, 1);

    fake.callbacks().onConnected();
    fake.callbacks().onMessage(JSON.stringify({ type: 'event', event: { type: 'roll' } }));
    assert.ok(errors.includes('NOT_AUTHENTICATED'));
  } finally {
    Date.now = realDateNow;
    if (realWindow === undefined) delete globalWithWindow.window;
    else globalWithWindow.window = realWindow;
  }
});
