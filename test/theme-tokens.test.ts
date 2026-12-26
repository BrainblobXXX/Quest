import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const globals = readFileSync('app/globals.css', 'utf8');
const rybalka = readFileSync('games/rybalka/theme.css', 'utf8');

const IMAGE_AND_FISHING_TOKENS = [
  '--scene-image-bg',
  '--scene-image-border',
  '--scene-image-shadow',
  '--scene-image-filter',
  '--dialogue-backdrop-filter',
  '--fishing-stage-bg',
  '--fishing-stage-border',
  '--fishing-glyph-color',
  '--fishing-glyph-shadow',
  '--chance-panel-bg',
  '--chance-panel-border',
  '--chance-head-color',
  '--chance-track-bg',
  '--chance-track-grid',
  '--chance-zone-bg',
  '--chance-marker-bg',
  '--chance-cell-bg',
  '--chance-cue-bg',
  '--chance-cue-color',
  '--chance-odds-color',
  '--resolution-track-bg',
  '--resolution-track-marker',
  '--resolution-sprite-border',
] as const;

test('engine exposes theme tokens with dark defaults for images/dialogue/minigames', () => {
  for (const token of IMAGE_AND_FISHING_TOKENS) {
    assert.ok(globals.includes(`var(${token},`), `globals.css должен использовать ${token} с тёмным fallback`);
  }
});

test('rybalka light theme overrides dark engine tokens', () => {
  for (const token of IMAGE_AND_FISHING_TOKENS) {
    assert.ok(rybalka.includes(`${token}:`), `rybalka theme.css должен задавать ${token}`);
  }
});
