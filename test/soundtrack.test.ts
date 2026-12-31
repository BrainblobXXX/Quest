import test from 'node:test';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { parsePackageYaml } from '../lib/registry/package';
import { selectSoundtrack } from '../lib/core/soundtrack';

function load(id: string) {
  const parsed = parsePackageYaml(
    readFileSync(`games/${id}/game.yaml`, 'utf8'),
    readFileSync(`games/${id}/story.yaml`, 'utf8'),
  );
  assert.equal(parsed.ok, true, `${id}: ${parsed.errors?.join('; ')}`);
  if (!parsed.ok) throw new Error(`invalid package ${id}`);
  return parsed.package;
}

test('soundtrack zones: bar, battle and story select their own tracks', () => {
  const tapho = load('taphophobia');
  assert.equal(selectSoundtrack(tapho.story.soundtrack, 'p91').src, 'assets/sounds/music/bar-friends.mp3');
  assert.equal(selectSoundtrack(tapho.story.soundtrack, 'prologue').src, 'assets/sounds/music/ulybka-pokoynika.mp3');
  assert.equal(selectSoundtrack(tapho.story.soundtrack, 'p138').src, 'assets/sounds/music/ulybka-pokoynika.mp3');
  assert.equal(selectSoundtrack(tapho.story.soundtrack, 'p213').src, 'assets/sounds/music/ulybka-pokoynika.mp3');
  assert.equal(selectSoundtrack(tapho.story.soundtrack, 'p101').src, 'assets/sounds/music/taphophobia.mp3');
  assert.ok(Object.values(tapho.story.scenes).every((scene) => !('music' in scene) && !('musicTracks' in scene)));

  const zombie = load('zombie-blood');
  assert.equal(selectSoundtrack(zombie.story.soundtrack, '1').src, 'music/zombieblood-calm.mp3');
  assert.equal(selectSoundtrack(zombie.story.soundtrack, '1', ['zombie-combat']).src, 'music/zombieblood-danger.mp3');
  assert.equal(selectSoundtrack(zombie.story.soundtrack, 'arcade', ['arcade-mini-battle']).src, 'music/zombieblood-danger.mp3');

  const steel = load('steel-rat');
  assert.equal(selectSoundtrack(steel.story.soundtrack, 'prolog').tracks?.length, 3);
  assert.equal(
    selectSoundtrack(steel.story.soundtrack, 'brawl_tavern', ['brawl']).src,
    'assets/sounds/music/steelrat-spy-funk.mp3',
  );
  assert.ok(fs.existsSync('games/steel-rat/assets/sounds/music/steelrat-intro.mp3'));
  assert.ok(fs.existsSync('games/steel-rat/assets/sounds/music/steelrat-spy-funk.mp3'));
  assert.equal(
    selectSoundtrack(steel.story.soundtrack, 'arena', ['steel-rat-arena'], 'battle').src,
    'assets/sounds/music/steelrat-spy-funk.mp3',
  );
  assert.equal(
    selectSoundtrack(steel.story.soundtrack, 'arena', ['steel-rat-arena'], 'shop').src,
    'assets/sounds/music/steelrat-calm.mp3',
  );
  assert.equal(
    selectSoundtrack(steel.story.soundtrack, 'arena', ['steel-rat-arena'], 'intro').src,
    'assets/sounds/music/steelrat-calm.mp3',
  );
});
