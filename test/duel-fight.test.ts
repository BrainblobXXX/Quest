import assert from 'node:assert/strict';
import test from 'node:test';
import {
  botAction,
  chooseCharacter,
  createDuel,
  effectForZone,
  effectsFromRound,
  forfeit,
  rematch,
  resolveRound,
  setReady,
  startDuel,
  validateAction,
  NO_EFFECT,
} from '../lib/duel/rules';
import type { DuelAction } from '../lib/duel/types';

function active() {
  let state = createDuel('m1', 'ХОЗЯИН', 'ГОСТЬ');
  state = chooseCharacter(state, 'host', 'gopnic');
  state = chooseCharacter(state, 'guest', 'bimbo');
  state = setReady(state, 'host');
  state = setReady(state, 'guest');
  return startDuel(state);
}

test('duel starts with three HP and empty effects', () => {
  const state = active();
  assert.equal(state.status, 'active');
  assert.equal(state.host.hp, 3);
  assert.equal(state.guest.hp, 3);
  assert.deepEqual(state.host.effects, NO_EFFECT);
});

test('round resolves attacks, defenses and next-round effects', () => {
  const state = active();
  const host: DuelAction = { attackZone: 'head', defenseZones: ['torso', 'legs'] };
  const guest: DuelAction = { attackZone: 'torso', defenseZones: ['torso', 'legs'] };
  const { state: next, result } = resolveRound(state, host, guest, () => 0);
  assert.equal(result.firstPlayer, 'host');
  assert.equal(result.coin, true);
  assert.equal(next.guest.hp, 2);
  assert.equal(next.host.hp, 3);
  assert.equal(result.strikes[0].attackZone, 'head');
  assert.equal(result.strikes[0].damage, 1);
  assert.equal(result.strikes[1].blocked, true);
  assert.equal(next.guest.effects.initiative, 'second');
  assert.equal(next.guest.effects.defenseLimit, 2);
  assert.deepEqual(next.host.effects, NO_EFFECT);
});

test('arms effect allows attack but only one defense', () => {
  const effect = effectForZone('arms');
  assert.equal(effect.defenseLimit, 1);
  assert.equal(effect.initiative, null);
  assert.equal(validateAction(effect, { attackZone: 'torso', defenseZones: ['head'] }), null);
  assert.notEqual(validateAction(effect, { attackZone: 'torso', defenseZones: ['head', 'legs'] }), null);
  const action = botAction(effect, () => 0.5);
  assert.ok(action.attackZone);
  assert.equal(action.defenseZones.length, 1);
});

test('head effect forces the player to attack second without a coin flip', () => {
  let state = active();
  state = { ...state, host: { ...state.host, effects: effectForZone('head') } };
  const { result } = resolveRound(
    state,
    { attackZone: 'torso', defenseZones: ['head', 'legs'] },
    { attackZone: 'head', defenseZones: ['torso', 'legs'] },
    () => 0,
  );
  assert.equal(result.firstPlayer, 'guest');
  assert.equal(result.coin, false);
  assert.equal(result.strikes[0].attacker, 'guest');
});

test('groin effect forces the player to attack first without a coin flip', () => {
  let state = active();
  state = { ...state, host: { ...state.host, effects: effectForZone('groin') } };
  const { result } = resolveRound(
    state,
    { attackZone: 'torso', defenseZones: ['head', 'legs'] },
    { attackZone: 'head', defenseZones: ['torso', 'legs'] },
    () => 0.99,
  );
  assert.equal(result.firstPlayer, 'host');
  assert.equal(result.coin, false);
  assert.equal(result.strikes[0].attacker, 'host');
});

test('torso has no effect', () => {
  const effect = effectForZone('torso');
  assert.equal(effect.defenseLimit, 2);
  assert.equal(effect.initiative, null);
});

test('knockout finishes the duel and rematch restores HP', () => {
  let state = active();
  state = { ...state, guest: { ...state.guest, hp: 1 } };
  const { state: finished } = resolveRound(
    state,
    { attackZone: 'head', defenseZones: ['torso', 'legs'] },
    { attackZone: 'head', defenseZones: ['torso', 'legs'] },
    () => 0,
  );
  assert.equal(finished.status, 'finished');
  assert.equal(finished.winner, 'host');
  assert.equal(finished.finishReason, 'ko');
  const restarted = rematch(finished);
  assert.equal(restarted.status, 'active');
  assert.equal(restarted.host.hp, 3);
  assert.equal(restarted.guest.hp, 3);
  assert.equal(restarted.lastRound, null);
});

test('forfeit gives victory to the other side', () => {
  const state = active();
  const finished = forfeit(state, 'host');
  assert.equal(finished.winner, 'guest');
  assert.equal(finished.finishReason, 'forfeit');
});

test('effectsFromRound ignores blocked attacks', () => {
  const state = active();
  const { result } = resolveRound(
    state,
    { attackZone: 'head', defenseZones: ['torso', 'legs'] },
    { attackZone: 'torso', defenseZones: ['torso', 'legs'] },
    () => 0,
  );
  assert.deepEqual(effectsFromRound(result, 'host'), NO_EFFECT);
  assert.deepEqual(effectsFromRound(result, 'guest'), effectForZone('head'));
});
