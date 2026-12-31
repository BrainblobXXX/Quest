import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { createSession, dispatch } from '../lib/core';
import { parsePackageYaml } from '../lib/registry/package';

const root = resolve(process.cwd(), 'games/zombie-blood');
const parsed = parsePackageYaml(
  readFileSync(resolve(root, 'game.yaml'), 'utf8'),
  readFileSync(resolve(root, 'story.yaml'), 'utf8'),
);

test('bleeding §106 gives exactly three rooms before death', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  let session = createSession(parsed.package.story, 1);
  session = dispatch(session, { type: 'goto', scene: '106' });
  session = dispatch(session, { type: 'choose', choiceId: 'choice-1' });
  assert.equal(session.state.scene, '25');
  assert.equal(session.state.player.counters.bleed_rooms, 2);
  assert.ok(session.state.log.some((line) => line.includes('осталось 2 комнаты')));

  session = dispatch(session, { type: 'goto', scene: '301' });
  assert.equal(session.state.scene, '301');
  assert.equal(session.state.player.counters.bleed_rooms, 1);
  assert.ok(session.state.log.some((line) => line.includes('осталась 1 комната')));

  session = dispatch(session, { type: 'goto', scene: '160' });
  assert.equal(session.state.scene, '218_death');
  assert.equal(session.state.status, 'lost');
  assert.equal(session.state.player.counters.bleed_rooms, 0);
});

test('medkit found during bleeding is consumed automatically and stops the timer', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  let session = createSession(parsed.package.story, 2);
  session = dispatch(session, { type: 'goto', scene: '106' });
  session = dispatch(session, { type: 'choose', choiceId: 'choice-1' });
  assert.equal(session.state.player.counters.bleed_rooms, 2);

  session = dispatch(session, { type: 'effects', effects: [{ type: 'add_item', id: 'medkit', count: 1 }] });
  session = dispatch(session, { type: 'goto', scene: '301' });

  assert.equal(session.state.scene, '301');
  assert.equal(session.state.status, 'active');
  assert.equal(session.state.player.counters.bleed_rooms, 0);
  assert.equal(session.state.player.items.medkit?.count ?? 0, 0);
  assert.ok(session.state.log.some((line) => line.includes('АПТЕЧКА: кровотечение остановлено')));
});
