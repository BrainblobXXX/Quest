import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  createPluginRegistry,
  createSession,
  dispatch,
} from '../lib/core';
import { zombieCombatPlugin } from '../lib/books/zombie/plugins';
import { parsePackageYaml } from '../lib/registry/package';

const root = resolve(process.cwd(), 'games/zombie-blood');
const parsed = parsePackageYaml(
  readFileSync(resolve(root, 'game.yaml'), 'utf8'),
  readFileSync(resolve(root, 'story.yaml'), 'utf8'),
);

test('all zombie combat scenes start through prebattle and reach combat', () => {
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  const registry = createPluginRegistry([zombieCombatPlugin])
  ;
  const scenes = Object.values(parsed.package.story.scenes).filter(
    (scene) => scene.activity?.type === 'zombie-combat'
      && (scene.activity.config as { prebattleOnly?: boolean } | undefined)?.prebattleOnly !== true,
  );
  assert.ok(scenes.length >= 30);
  for (const scene of scenes) {
    const activity = scene.activity!;
    const config = activity.config as { enemy: { name: string; count: number; health?: number; armor?: number } };
    let session = createSession(parsed.package.story, 1, registry);
    session = dispatch(session, { type: 'goto', scene: scene.id });
    session = {
      ...session,
      state: { ...session.state, player: { ...session.state.player, items: { ...session.state.player.items, grenade: { count: 1 } } } },
    };
    session = dispatch(session, { type: 'activity.start' });
    if (activity.preActions?.length) {
      assert.equal(session.state.activity?.pluginId, 'zombie-combat', scene.id);
      session = dispatch(session, { type: 'activity.event', event: { type: 'use' } });
      for (let step = 0; step < 4 && (session.state.activity?.state as { prebattle?: { phase?: string } } | undefined)?.prebattle; step += 1) {
        const phase = (session.state.activity!.state as { prebattle?: { phase?: string } }).prebattle?.phase;
        if (phase === 'rolling') session = dispatch(session, { type: 'activity.event', event: { type: 'animate' } });
        else if (phase === 'animation') session = dispatch(session, { type: 'activity.event', event: { type: 'resolve' } });
        else if (phase === 'result') session = dispatch(session, { type: 'activity.event', event: { type: 'finish' } });
        else break;
      }
    }
    assert.equal(session.state.activity?.pluginId, 'zombie-combat', scene.id);
    const view = zombieCombatPlugin.view?.(session.state.activity!.state as never);
    const node = view?.body.find((item) => item.type === 'combat');
    assert.ok(node && node.type === 'combat', scene.id);
    assert.equal(node.enemy.name, config.enemy.name, scene.id);
    if (activity.preActions?.length) {
      assert.ok(node.enemy.count <= (config.enemy.count ?? 0), scene.id);
    } else {
      assert.equal(node.enemy.count, config.enemy.count, scene.id);
    }
    if (config.enemy.health !== undefined) {
      assert.equal(node.enemy.health, config.enemy.health, scene.id);
    }
    if (config.enemy.armor !== undefined) {
      assert.equal(node.enemy.armor, config.enemy.armor, scene.id);
    }
    assert.ok(node.enemyAsset, scene.id);
  }
});
