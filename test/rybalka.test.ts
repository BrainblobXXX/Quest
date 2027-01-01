import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  createPluginRegistry,
  createSession,
  dispatch,
  restoreSession,
} from '../lib/core';
import { rybalkaFishingPlugin, type RybalkaFishingState } from '../lib/books/rybalka/plugins';
import { parsePackageYaml } from '../lib/registry/package';
import { fishingChanceCells } from '../lib/mechanics/fishingChance';
import { rybalkaInstruction } from '../lib/books/instructions';

function failingStopPosition(chance: number): number {
  const index = fishingChanceCells(chance).findIndex((success) => !success);
  return index >= 0 ? index : 0;
}

const root = resolve(process.cwd(), 'games/rybalka');
const parsed = parsePackageYaml(
  readFileSync(resolve(root, 'game.yaml'), 'utf8'),
  readFileSync(resolve(root, 'story.yaml'), 'utf8'),
);

test('rybalka package is valid', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.package.story.id, 'rybalka');
  assert.equal(parsed.package.story.scenes.river.activity?.type, 'rybalka-fishing');
  assert.equal(parsed.package.story.theme, 'rybalka');
  assert.equal(existsSync(resolve(root, 'theme.css')), true);
  assert.match(readFileSync(resolve(root, 'theme.css'), 'utf8'), /assets\/game\/rybalka-menu-bg\.webp/);
});

test('rybalka fishing activity progresses bait → cast → chance → fight → catch', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);

  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  // В стартовом инвентаре подсаки больше нет; для теста выдаём её вручную.
  session = dispatch(session, { type: 'effects', effects: [{ type: 'add_item', id: 'net', count: 1 }] });
  session = dispatch(session, { type: 'activity.start' });

  let state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'bait');

  session = dispatch(session, { type: 'activity.event', event: { type: 'bait:worm' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'cast');

  session = dispatch(session, { type: 'activity.event', event: { type: 'cast' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'casting');

  session = dispatch(session, { type: 'activity.event', event: { type: 'cast-complete' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'chance');
  assert.ok(state.pendingChance);
  assert.equal(state.pendingChance?.kind, 'bite');

  // Игрок останавливает шкалу в центре — это успешная подсечка.
  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance:25' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'fight');
  assert.ok(state.fishId);

  // Подсака есть в стартовом инвентаре — гарантированный улов для теста.
  const moneyBeforeCatch = session.state.player.counters.money;
  session = dispatch(session, { type: 'activity.event', event: { type: 'net' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'result');
  assert.equal(state.caught, 1);
  assert.equal(state.fatigue, 1);
  assert.equal(state.netUses, 2);
  assert.equal(state.hasNet, true);
  assert.ok(state.log.some((line) => line.includes('ВЫВАЖИВАНИЕ: УСПЕХ')));
  assert.equal(session.state.player.counters.fatigue, 1);
  assert.equal(session.state.player.counters.money, moneyBeforeCatch);

  session = dispatch(session, { type: 'activity.event', event: { type: 'continue' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'bait');
  assert.ok(Object.values(session.state.player.items).some((item) => item.count > 0));
});

test('fishing chance is decided by the player stop position', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'bait:worm' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast-complete' } });

  const chance = (session.state.activity?.state as RybalkaFishingState).pendingChance;
  assert.ok(chance);
  session = dispatch(session, { type: 'activity.event', event: { type: `stop-chance:${failingStopPosition(chance.chance)}` } });
  const escaping = session.state.activity?.state as RybalkaFishingState;
  assert.equal(escaping.phase, 'escape');
  assert.equal(escaping.animation.kind, 'escape');
  session = dispatch(session, { type: 'activity.event', event: { type: 'escape-done' } });
  const failed = session.state.activity?.state as RybalkaFishingState;
  assert.equal(failed.phase, 'bait');
  assert.equal(failed.fatigue, 1);
  assert.equal(failed.caught, 0);
});

test('after a catch the fishing loop continues instead of ending immediately', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'effects', effects: [{ type: 'add_item', id: 'net', count: 1 }] });
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'bait:worm' } });
  // guarantee a bite, then use the net for a guaranteed catch
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast-complete' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance:25' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'net' } });
  const caught = session.state.activity?.state as RybalkaFishingState;
  assert.equal(caught.phase, 'result');
  assert.equal(caught.caught, 1);
  session = dispatch(session, { type: 'activity.event', event: { type: 'continue' } });
  const continued = session.state.activity?.state as RybalkaFishingState;
  assert.equal(continued.phase, 'bait');
  assert.equal(continued.caught, 1);
  assert.equal(session.state.scene, 'river');
});


test('fishing stages: static rod before cast and fish only after catch', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'bait:worm' } });

  let state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'cast');
  assert.equal(state.animation.kind, 'idle');

  session = dispatch(session, { type: 'activity.event', event: { type: 'cast' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'casting');
  assert.equal(state.animation.kind, 'cast');

  session = dispatch(session, { type: 'activity.event', event: { type: 'cast-complete' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance:25' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'fight');
  assert.equal(state.animation.kind, 'fight');

  session = dispatch(session, { type: 'activity.event', event: { type: 'pull' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'chance');
  assert.equal(state.animation.kind, 'fight');

  session = dispatch(session, { type: 'activity.event', event: { type: 'stop-chance:25' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'result');
  assert.equal(state.animation.kind, 'fish');
  const model = rybalkaFishingPlugin.view?.(state);
  const view = model?.body[0];
  assert.equal(view?.type, 'activity');
  if (view?.type === 'activity') {
    assert.equal(view.layout.stage?.loop, false);
    assert.equal(view.layout.stage?.frames?.length, 3);
  }
});

test('chance scale has one hundred sectors and three green zones', () => {
  const sixty = fishingChanceCells(0.6);
  assert.equal(sixty.length, 100);
  assert.equal(sixty.filter(Boolean).length, 60);
  const seventyFive = fishingChanceCells(0.75);
  assert.equal(seventyFive.length, 100);
  assert.equal(seventyFive.filter(Boolean).length, 75);
  for (const cells of [sixty, seventyFive]) {
    const zones: boolean[] = [];
    for (const cell of cells) {
      if (zones.length === 0 || zones[zones.length - 1] !== cell) zones.push(cell);
    }
    assert.equal(zones.filter(Boolean).length, 3);
    assert.equal(zones.length, 7);
  }
});

test('caught fish can be sold in the shop and leaves the inventory', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'effects', effects: [{ type: 'add_item', id: 'pike', count: 1 }] });
  const before = session.state.player.counters.money;
  assert.ok(session.state.player.items.pike?.count);

  session = dispatch(session, { type: 'choose', choiceId: 'sell-pike' });
  assert.equal(session.state.player.counters.money, before + 200);
  assert.equal(session.state.player.items.pike?.count ?? 0, 0);
  assert.equal(session.state.scene, 'shop');
});

test('beer restores fatigue, raises intoxication and advances time', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  const money = session.state.player.counters.money;
  session = dispatch(session, { type: 'choose', choiceId: 'buy-beer' });
  assert.equal(session.state.player.counters.money, money - 30);
  assert.equal(session.state.player.items.beer?.count, 1);

  session = dispatch(session, { type: 'effects', effects: [
    { type: 'add_counter', id: 'fatigue', delta: 4 },
  ] });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  let state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.beerCount, 1);
  assert.equal(state.fatigue, 4);

  session = dispatch(session, { type: 'activity.event', event: { type: 'drink-beer' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.fatigue, 2);
  assert.equal(state.intoxication, 1);
  assert.equal(state.time, 270);
  assert.equal(state.beerCount, 0);
  assert.equal(session.state.player.items.beer?.count ?? 0, 0);
});

test('lunch and coffee restore stats and advance time differently', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'effects', effects: [
    { type: 'add_item', id: 'lunch', count: 1 },
    { type: 'add_item', id: 'coffee', count: 1 },
    { type: 'set_counter', id: 'fatigue', value: 4 },
    { type: 'set_counter', id: 'intoxication', value: 4 },
  ] });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  let state = session.state.activity?.state as RybalkaFishingState;
  session = dispatch(session, { type: 'activity.event', event: { type: 'eat-lunch' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.fatigue, 2);
  assert.equal(state.intoxication, 2);
  assert.equal(state.time, 285);
  session = dispatch(session, { type: 'activity.event', event: { type: 'drink-coffee' } });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.fatigue, 1);
  assert.equal(state.intoxication, 1);
  assert.equal(state.time, 300);
});

test('fatigue does not block fishing and only narrows the zone', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'effects', effects: [{ type: 'add_counter', id: 'fatigue', delta: 4 }] });
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'bait:worm' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast-complete' } });
  const tiredChance = (session.state.activity?.state as RybalkaFishingState).pendingChance?.chance;
  assert.ok(tiredChance !== undefined);
  assert.ok(tiredChance < 0.75);
  session = dispatch(session, { type: 'activity.event', event: { type: `stop-chance:${failingStopPosition(tiredChance)}` } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'escape-done' } });

  const state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'bait');
  assert.equal(state.fatigue, 5);
  assert.equal(session.state.scene, 'river');

  const model = rybalkaFishingPlugin.view?.(state);
  const node = model?.body[0];
  assert.equal(node?.type, 'activity');
  if (node?.type === 'activity') {
    assert.ok(node.layout.actions.some((action) => action.id === 'bait:worm'));
    assert.ok(!node.layout.actions.some((action) => action.id === 'return-home-empty'));
  }
});

test('intoxication controls marker speed: 99 at zero, 148.5 at five, 198 at ten', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'bait:worm' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast-complete' } });
  let node = rybalkaFishingPlugin.view?.(session.state.activity?.state as RybalkaFishingState)?.body[0];
  assert.equal(node?.type, 'activity');
  if (node?.type === 'activity') assert.equal(node.layout.stopChance?.speed, 99);

  const state = session.state.activity?.state as RybalkaFishingState;
  const tipsy = { ...state, intoxication: 5 };
  node = rybalkaFishingPlugin.view?.(tipsy)?.body[0];
  if (node?.type === 'activity') assert.equal(node.layout.stopChance?.speed, 148.5);
  const drunk = { ...state, intoxication: 10 };
  node = rybalkaFishingPlugin.view?.(drunk)?.body[0];
  if (node?.type === 'activity') assert.equal(node.layout.stopChance?.speed, 198);
});

test('full set of fish unlocks victory ending', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'effects', effects: [
    { type: 'add_item', id: 'crucian', count: 1 },
    { type: 'add_item', id: 'carp', count: 1 },
    { type: 'add_item', id: 'roach', count: 1 },
    { type: 'add_item', id: 'pike', count: 1 },
    { type: 'add_item', id: 'rudd', count: 1 },
  ] });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  const state = session.state.activity?.state as RybalkaFishingState;
  const node = rybalkaFishingPlugin.view?.(state)?.body[0];
  assert.equal(node?.type, 'activity');
  if (node?.type === 'activity') {
    assert.deepEqual(node.layout.actions.map((action) => action.id), ['return-home-full']);
  }
  session = dispatch(session, { type: 'activity.event', event: { type: 'return-home-full' } });
  assert.equal(session.state.scene, 'home-full');
});

test('with no money and no bait the shop remains available', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'effects', effects: [
    { type: 'set_counter', id: 'money', value: 0 },
    { type: 'set_item', id: 'worm', count: 0 },
    { type: 'set_item', id: 'moth', count: 0 },
  ] });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  const state = session.state.activity?.state as RybalkaFishingState;
  const node = rybalkaFishingPlugin.view?.(state)?.body[0];
  assert.equal(node?.type, 'activity');
  if (node?.type === 'activity') {
    assert.ok(node.layout.actions.some((action) => action.id === 'return-shop'));
    assert.ok(!node.layout.actions.some((action) => action.id === 'return-home-empty'));
  }
  session = dispatch(session, { type: 'activity.event', event: { type: 'return-shop' } });
  assert.equal(session.state.scene, 'shop');
});

test('fishing rules mention victory, defeat and consumables', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const instruction = rybalkaInstruction(parsed.package.story);
  assert.equal(instruction.title, 'Правила рыбалки');
  assert.match(instruction.text, /ПОБЕДА/);
  assert.match(instruction.text, /ПОРАЖЕНИЕ/);
  assert.match(instruction.text, /ОПЬЯНЕНИЕ/);
  assert.match(instruction.text, /Сытный обед/);
});

test('fishing time persists after returning to the shop', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'effects', effects: [{ type: 'add_counter', id: 'fatigue', delta: 4 }] });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  session = dispatch(session, { type: 'activity.event', event: { type: 'bait:worm' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast' } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'cast-complete' } });
  const persistChance = (session.state.activity?.state as RybalkaFishingState).pendingChance?.chance ?? 0;
  session = dispatch(session, { type: 'activity.event', event: { type: `stop-chance:${failingStopPosition(persistChance)}` } });
  session = dispatch(session, { type: 'activity.event', event: { type: 'escape-done' } });

  let state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.phase, 'bait');
  assert.equal(state.time, 270);
  assert.equal(session.state.player.counters.fishingTime, 270);
  session = dispatch(session, { type: 'activity.event', event: { type: 'return-shop' } });
  assert.equal(session.state.scene, 'shop');
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  state = session.state.activity?.state as RybalkaFishingState;
  assert.equal(state.time, 300);
});

test('at 22:00 only the home ending remains', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  const state = session.state.activity?.state as RybalkaFishingState;
  const ended = { ...state, time: 1320, phase: 'bait' as const };
  const node = rybalkaFishingPlugin.view?.(ended)?.body[0];
  assert.equal(node?.type, 'activity');
  if (node?.type === 'activity') {
    assert.deepEqual(node.layout.actions.map((action) => action.id), ['return-home-empty']);
  }
});

test('shop is a dialogue scene with the saleswoman and shop backdrop', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const shop = parsed.package.story.scenes.shop;
  assert.equal(shop.dialogue?.background, 'assets/dialogue/backgrounds/fishing-shop.webp');
  assert.equal(shop.dialogue?.cast?.seller?.name, 'ГАЛЯ');
  assert.equal(shop.dialogue?.cast?.seller?.portraits?.smiling, 'assets/dialogue/seller/smiling.webp');
  assert.ok((shop.dialogue?.lines.length ?? 0) > 0);
  assert.ok((shop.choices?.length ?? 0) > 0);
});

test('fish in inventory keeps the shop option even with zero money', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'effects', effects: [
    { type: 'add_item', id: 'carp', count: 1 },
    { type: 'set_counter', id: 'money', value: 0 },
    { type: 'set_counter', id: 'fatigue', value: 5 },
    { type: 'set_item', id: 'worm', count: 0 },
    { type: 'set_item', id: 'moth', count: 0 },
  ] });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  const state = session.state.activity?.state as RybalkaFishingState;
  const node = rybalkaFishingPlugin.view?.(state)?.body[0];
  assert.equal(node?.type, 'activity');
  if (node?.type === 'activity') {
    assert.ok(node.layout.actions.some((action) => action.id === 'return-shop'));
    assert.ok(!node.layout.actions.some((action) => action.id === 'return-home-empty'));
  }
});

test('seller attitude changes buy and sell prices', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const choices = parsed.package.story.scenes.shop.choices ?? [];
  const baseBuy = choices.find((choice) => choice.id === 'buy-net');
  const discountBuy = choices.find((choice) => choice.id === 'buy-net-a10');
  const markupBuy = choices.find((choice) => choice.id === 'buy-net-a-10');
  const discountSell = choices.find((choice) => choice.id === 'sell-carp-a10');
  assert.equal(baseBuy?.label, 'Подсака — 100 ₽');
  assert.ok(discountBuy?.label.includes('50 ₽'));
  assert.ok(discountBuy?.label.includes('скидка 50%'));
  assert.ok(markupBuy?.label.includes('150 ₽'));
  assert.ok(markupBuy?.label.includes('наценка 50%'));
  assert.ok(discountSell?.label.includes('375 ₽'));
  assert.ok(discountSell?.label.includes('надбавка 50%'));
});

test('shop dialogue has dynamic greetings and replies', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const shop = parsed.package.story.scenes.shop;
  assert.ok((shop.dialogue?.lines.length ?? 0) >= 13);
  const first = shop.dialogue?.lines[0];
  assert.ok(first?.if);
  assert.ok((first?.choices?.length ?? 0) >= 5);
  assert.ok(first?.choices?.some((reply) => (reply.random?.length ?? 0) >= 20));
  assert.equal(parsed.package.story.hiddenCounters?.includes('sellerAttitude'), true);
  const compliment = first?.choices?.find((reply) => reply.id === 'reply-compliment');
  const rude = first?.choices?.find((reply) => reply.id === 'reply-rude');
  assert.equal(compliment?.random?.length, 3);
  assert.equal(rude?.random?.length, 3);
  for (const variant of compliment?.random ?? []) {
    assert.ok(variant.responseEmotion === 'smiling' || variant.responseEmotion === 'laugh');
    assert.equal(Array.isArray(variant.response) ? variant.response.length : 0, 3);
  }
  for (const variant of rude?.random ?? []) {
    assert.equal(variant.responseEmotion, 'angry');
    assert.equal(Array.isArray(variant.response) ? variant.response.length : 0, 3);
  }
  assert.ok(first?.choices?.some((reply) => reply.random?.every((variant) => Boolean(variant.responseEmotion))));
});

test('all five fish can be caught with the available baits', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const config = parsed.package.story.scenes.river.activity?.config as Record<string, unknown>;
  const seen = new Set<string>();
  let seed = 123456789;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0x1_0000_0000;
  };
  const ctx = {
    items: { worm: { count: 100 }, moth: { count: 100 }, net: { count: 1 } },
    counters: { fishingTime: 240, fatigue: 0, intoxication: 0 },
    rng,
  } as never;
  for (const bait of ['worm', 'moth']) {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const initial = rybalkaFishingPlugin.createState!(config as never, ctx);
      const chosen = rybalkaFishingPlugin.reduce!(initial, { type: `bait:${bait}` }, ctx).state;
      const afterCast = rybalkaFishingPlugin.reduce!(chosen, { type: 'cast' }, ctx).state;
      if (afterCast.pendingChance?.fishId) seen.add(afterCast.pendingChance.fishId);
    }
  }
  assert.deepEqual([...seen].sort(), ['carp', 'crucian', 'pike', 'roach', 'rudd']);
});

test('drunk no-fish greeting randomly chooses one of three variants', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const shop = parsed.package.story.scenes.shop;
  assert.ok(shop.onEnter?.some((effect) => effect.type === 'random_counter' && effect.id === 'shopGreetingVariant'));
  const texts = (shop.dialogue?.lines ?? [])
    .filter((line) => line.actor === 'seller')
    .map((line) => line.text);
  assert.ok(texts.includes('— Ха, что, «Удочки не берем, из автобуса не выходим»?'));
  assert.ok(texts.includes('— Гляжу, у настоящего рыбака клюет всегда: либо рыба, либо носом в салат.'));
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  const session = createSession(parsed.package.story, 7, registry);
  const shopSession = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  const variant = shopSession.state.player.counters.shopGreetingVariant;
  assert.ok(variant >= 1 && variant <= 3);
});

test('old fishing activity state is migrated on restore', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'choose', choiceId: 'to-river' });
  session = dispatch(session, { type: 'activity.start' });
  const activity = session.state.activity;
  assert.ok(activity);
  const oldSave = {
    format: 'core-save/1' as const,
    version: 2,
    storyId: 'rybalka',
    state: {
      ...session.state,
      activity: {
        ...activity,
        pluginVersion: '0.1.0',
        stateVersion: 0,
        state: { ...activity.state as object, log: undefined, animation: undefined },
      },
    },
  };
  const restored = restoreSession(parsed.package.story, oldSave, registry);
  const state = restored.state.activity?.state as RybalkaFishingState;
  assert.ok(state.log.length > 0);
  assert.equal(state.animation.title, 'УДОЧКА');
});


test('bad seller reaction resets positive discount and worsens negative attitude', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const shop = parsed.package.story.scenes.shop;
  const rude = shop.dialogue?.lines
    .flatMap((line) => line.choices ?? [])
    .find((reply) => reply.id === 'reply-rude');
  const badEffects = rude?.random?.[0]?.effects;
  assert.ok(badEffects && badEffects.length > 0);
  const registry = createPluginRegistry([rybalkaFishingPlugin]);
  let session = createSession(parsed.package.story, 1, registry);
  session = dispatch(session, { type: 'choose', choiceId: 'to-shop' });
  session = dispatch(session, { type: 'effects', effects: [{ type: 'set_counter', id: 'sellerAttitude', value: 5 }] });
  session = dispatch(session, { type: 'effects', effects: badEffects as never });
  assert.equal(session.state.player.counters.sellerAttitude, 0);
  session = dispatch(session, { type: 'effects', effects: [{ type: 'set_counter', id: 'sellerAttitude', value: -2 }] });
  session = dispatch(session, { type: 'effects', effects: badEffects as never });
  assert.equal(session.state.player.counters.sellerAttitude, -3);
});


test('catch and empty route to the matching home endings', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const catchChoices = parsed.package.story.scenes.catch.choices ?? [];
  assert.ok(catchChoices.some((choice) => choice.id === 'catch-home-full' && choice.to === 'home-full'));
  assert.ok(catchChoices.some((choice) => choice.id === 'catch-home' && choice.to === 'home'));
  const emptyChoices = parsed.package.story.scenes.empty.choices ?? [];
  assert.ok(emptyChoices.some((choice) => choice.id === 'empty-home-empty' && choice.to === 'home-empty'));
  assert.ok(emptyChoices.some((choice) => choice.id === 'empty-home' && choice.to === 'home'));
});
