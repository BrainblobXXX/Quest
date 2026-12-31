import assert from 'node:assert/strict';
import test from 'node:test';
import { BOOKS } from '../lib/books/registry';
import type { BookSingleMode } from '../lib/books/types';
import { activeMenu, findSingleMode, popNestedMenu, pushNestedMenu } from '../lib/books/menu';

const leafA: BookSingleMode = { id: 'leaf-a', label: 'LEAF A', kind: 'arcade', storyId: 'story-a', startScene: 'start' };
const leafB: BookSingleMode = { id: 'leaf-b', label: 'LEAF B', kind: 'arcade', storyId: 'story-b', startScene: 'start' };
const nested: BookSingleMode = {
  id: 'nested',
  label: 'NESTED',
  kind: 'menu',
  items: [
    { id: 'inner', label: 'INNER', kind: 'menu', items: [leafB] },
    leafA,
  ],
};

test('nested book menus resolve leaf modes recursively', () => {
  assert.equal(findSingleMode([nested], 'leaf-a')?.id, 'leaf-a');
  assert.equal(findSingleMode([nested], 'leaf-b')?.id, 'leaf-b');
  assert.equal(findSingleMode([nested], 'missing'), undefined);
  assert.equal(findSingleMode([nested], 'nested')?.kind, 'menu');
});

test('menu stack pushes and pops levels and keeps the active nested menu', () => {
  let stack = pushNestedMenu([], nested);
  assert.equal(stack.length, 1);
  assert.equal(activeMenu(stack, [nested]).label, 'NESTED');
  const inner = nested.kind === 'menu' ? nested.items.find((item) => item.id === 'inner') : undefined;
  assert.ok(inner);
  stack = pushNestedMenu(stack, inner);
  assert.equal(stack.length, 2);
  assert.equal(activeMenu(stack, [nested]).label, 'INNER');
  assert.equal(pushNestedMenu(stack, leafA), stack, 'leaf mode must not create a menu frame');

  stack = popNestedMenu(stack);
  assert.equal(stack.length, 1);
  assert.equal(activeMenu(stack, [nested]).label, 'NESTED');
  stack = popNestedMenu(stack);
  assert.equal(stack.length, 0);
  assert.equal(activeMenu(stack, [nested]).label, 'ОДИНОЧНАЯ ИГРА');
});

test('Steel Rat menu keeps arena and tir leaf modes reachable after nested navigation', () => {
  const modes = BOOKS['steel-rat']?.singleModes;
  assert.ok(modes);
  assert.equal(findSingleMode(modes, 'arena')?.kind, 'arcade');
  assert.equal(findSingleMode(modes, 'quick')?.kind, 'arcade');
  assert.equal(findSingleMode(modes, 'tir-robin')?.kind, 'arcade');
  assert.equal(findSingleMode(modes, 'tir-green-belly')?.kind, 'arcade');

  const arcade = findSingleMode(modes, 'arcade');
  assert.equal(arcade?.kind, 'menu');
  if (!arcade || arcade.kind !== 'menu') return;
  let stack = pushNestedMenu([], arcade);
  const arenaMenu = arcade.items.find((item) => item.id === 'arena-menu');
  assert.ok(arenaMenu && arenaMenu.kind === 'menu');
  stack = pushNestedMenu(stack, arenaMenu);
  assert.equal(activeMenu(stack, modes).label, 'БОИ НА АРЕНЕ');
  assert.equal(findSingleMode(stack[stack.length - 1].items, 'arena')?.kind, 'arcade');
  assert.equal(findSingleMode(stack[stack.length - 1].items, 'quick')?.kind, 'arcade');
  stack = popNestedMenu(stack);
  assert.equal(activeMenu(stack, modes).label, 'АРКАДА');
  stack = popNestedMenu(stack);
  assert.equal(activeMenu(stack, modes).label, 'ОДИНОЧНАЯ ИГРА');
});
