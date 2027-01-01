import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { LoadedCoreGame } from '../lib/games-core';
import type { BookAdapter, PreparedGame } from '../lib/books/adapter';
import type { BookConfig } from '../lib/books/types';
import type { CoreStory } from '../lib/core';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/',
  pretendToBeVisual: true,
});
const win = dom.window;
Object.assign(globalThis, {
  window: win,
  document: win.document,
  localStorage: win.localStorage,
  HTMLElement: win.HTMLElement,
  Element: win.Element,
  Node: win.Node,
  Event: win.Event,
  MouseEvent: win.MouseEvent,
  KeyboardEvent: win.KeyboardEvent,
  Image: win.Image,
  getComputedStyle: win.getComputedStyle.bind(win),
  requestAnimationFrame: win.requestAnimationFrame.bind(win),
  cancelAnimationFrame: win.cancelAnimationFrame.bind(win),
});
Object.defineProperty(globalThis, 'navigator', { value: win.navigator, configurable: true });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let BookShell: typeof import('../components/platform/BookShell').BookShell;

before(async () => {
  ({ BookShell } = await import('../components/platform/BookShell'));
});

after(() => {
  dom.window.close();
});

function story(): CoreStory {
  return {
    format: 'story/1',
    id: 'book-core',
    title: 'Book',
    start: 'a',
    scenes: { a: { id: 'a', title: 'A', text: '' } },
  };
}

function core(storyValue = story()): LoadedCoreGame {
  return { id: 'book-core', title: 'Book', story: storyValue, assetBase: '/assets/', assetVersion: '1' };
}

function config(overrides: Partial<BookConfig> = {}): BookConfig {
  return {
    id: 'book',
    title: 'BOOK',
    kicker: 'BOOK',
    singleLabel: 'ОДИНОЧНАЯ ИГРА',
    singleModes: [{ id: 'arcade', label: 'АРКАДА', kind: 'arcade', storyId: 'x', startScene: 'x' }],
    network: { present: false },
    options: [],
    ...overrides,
  };
}

function adapter(prepared: PreparedGame, calls: { count: number } = { count: 0 }): BookAdapter {
  return {
    prepareGame: () => {
      calls.count += 1;
      return prepared;
    },
    optionValue: () => false,
    optionChoiceLabel: () => '',
    setOptionValue: () => {},
    subscribeOptions: () => () => {},
  };
}

async function click(container: HTMLElement, text: string) {
  const button = [...container.querySelectorAll('button')].find((item) => item.textContent?.includes(text));
  assert.ok(button, `button "${text}" not found`);
  await act(async () => {
    button.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  });
}

async function mount(element: React.ReactElement) {
  const container = win.document.createElement('div');
  win.document.body.appendChild(container);
  let root: Root | null = null;
  await act(async () => {
    root = createRoot(container);
    root.render(element);
  });
  return {
    container,
    unmount: async () => {
      await act(async () => root?.unmount());
      container.remove();
    },
  };
}

test('BookShell shows prepared-game validation error without clearing the save', async () => {
  const invalidStory = { ...story(), scenes: { a: { id: 'a', title: 'A', text: '', activity: { type: 'no-such-plugin', autoStart: true, config: {} } } } };
  const prepared: PreparedGame = { game: core(invalidStory), saveProgress: false, clearSave: true };
  win.localStorage.setItem('quest:core:book-core', '{"old":true}');
  const calls = { count: 0 };
  const mounted = await mount(createElement(BookShell, {
    core: core(),
    config: config(),
    adapter: adapter(prepared, calls),
    onExit: () => {},
    renderGame: () => createElement('div', { 'data-testid': 'game' }, 'GAME'),
  }));
  await click(mounted.container, 'ОДИНОЧНАЯ ИГРА');
  await click(mounted.container, 'АРКАДА');
  assert.match(mounted.container.textContent ?? '', /ОШИБКА ПОДГОТОВКИ РЕЖИМА/);
  assert.equal(win.localStorage.getItem('quest:core:book-core'), '{"old":true}');
  assert.equal(calls.count, 1);
  await mounted.unmount();
});

test('BookShell clears clearSave after validation and only then mounts the game', async () => {
  const prepared: PreparedGame = {
    game: { ...core(), story: { ...story(), id: 'prepared-game' } },
    saveProgress: false,
    clearSave: true,
  };
  win.localStorage.setItem('quest:core:prepared-game', '{"old":true}');
  const calls = { count: 0 };
  let exits = 0;
  const mounted = await mount(createElement(BookShell, {
    core: core(),
    config: config(),
    adapter: adapter(prepared, calls),
    onExit: () => {},
    renderGame: (props) => createElement('button', {
      'data-testid': 'game',
      onClick: () => { exits += 1; props.onExit(); },
    }, 'GAME'),
  }));
  await click(mounted.container, 'ОДИНОЧНАЯ ИГРА');
  await click(mounted.container, 'АРКАДА');
  assert.equal(win.localStorage.getItem('quest:core:prepared-game'), null);
  assert.match(mounted.container.textContent ?? '', /GAME/);
  assert.equal(calls.count, 1);
  await click(mounted.container, 'GAME');
  assert.equal(exits, 1);
  // standalone возвращает в уровень меню, а не в главное меню
  assert.match(mounted.container.textContent ?? '', /ОДИНОЧНАЯ ИГРА/);
  await mounted.unmount();
});

test('BookShell keeps nested menu stack when returning from standalone mode', async () => {
  const nestedConfig = config({
    singleLabel: 'ОДИНОЧНАЯ ИГРА',
    singleModes: [{
      id: 'arcade-menu',
      label: 'АРКАДА',
      kind: 'menu',
      items: [{ id: 'arcade', label: 'БОЙ', kind: 'arcade', storyId: 'x', startScene: 'x' }],
    }],
  });
  const prepared: PreparedGame = { game: core(), saveProgress: false };
  const mounted = await mount(createElement(BookShell, {
    core: core(),
    config: nestedConfig,
    adapter: adapter(prepared),
    onExit: () => {},
    renderGame: (props) => createElement('button', { 'data-testid': 'game', onClick: props.onExit }, 'GAME'),
  }));
  await click(mounted.container, 'ОДИНОЧНАЯ ИГРА');
  await click(mounted.container, 'АРКАДА');
  await click(mounted.container, 'БОЙ');
  await click(mounted.container, 'GAME');
  assert.match(mounted.container.textContent ?? '', /АРКАДА/);
  await mounted.unmount();
});


test('BookShell launches a validated zombie arcade mode', async () => {
  const { parsePackageYaml } = await import('../lib/registry/package');
  const { BOOKS } = await import('../lib/books/registry');
  const { zombieBookAdapter } = await import('../lib/books/zombie');
  const parsed = parsePackageYaml(
    readFileSync('games/zombie-blood/game.yaml', 'utf8'),
    readFileSync('games/zombie-blood/story.yaml', 'utf8'),
  );
  assert.equal(parsed.ok, true, parsed.errors.join('; '));
  if (!parsed.ok) return;
  const parsedCore: LoadedCoreGame = {
    id: parsed.package.manifest.id,
    title: parsed.package.manifest.title,
    story: parsed.package.story,
    assetBase: '/api/games/zombie-blood/',
    assetVersion: '1',
  };
  const mounted = await mount(createElement(BookShell, {
    core: parsedCore,
    config: BOOKS['zombie-blood'],
    adapter: zombieBookAdapter,
    onExit: () => {},
    renderGame: () => createElement('div', { 'data-testid': 'game' }, 'ZOMBIE_ARCADE'),
  }));
  await click(mounted.container, 'ОДИНОЧНАЯ ИГРА');
  await click(mounted.container, 'АРКАДА');
  assert.doesNotMatch(mounted.container.textContent ?? '', /ОШИБКА ПОДГОТОВКИ РЕЖИМА/);
  assert.match(mounted.container.textContent ?? '', /ZOMBIE_ARCADE/);
  await mounted.unmount();
});


test('BookShell hides network entry when peer config has no host', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => ({ ok: true, json: async () => ({ host: null }) })) as unknown as typeof fetch;
  try {
    const prepared: PreparedGame = { game: core(), saveProgress: true };
    const mounted = await mount(createElement(BookShell, {
      core: core(),
      config: config({
        network: { present: true, screen: 'duel' },
        networkLabel: 'ИГРА ПО СЕТИ',
      }),
      adapter: adapter(prepared),
      onExit: () => {},
      renderGame: () => createElement('div', null, 'GAME'),
    }));
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    assert.doesNotMatch(mounted.container.textContent ?? '', /ИГРА ПО СЕТИ/);
    await mounted.unmount();
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('Taphophobia menu requires confirmation before deleting a save', async () => {
  const { default: TaphophobiaMenu } = await import('../components/screens/TaphophobiaMenu');
  let started = 0;
  const mounted = await mount(createElement(TaphophobiaMenu, {
    assetBase: '/api/games/taphophobia/',
    assetVersion: '1',
    hasSave: true,
    onContinue: () => {},
    onStartNew: () => { started += 1; },
    onAuthors: () => {},
  }));
  await click(mounted.container, 'НАЧАТЬ ЗАНОВО');
  assert.equal(started, 0);
  assert.ok(mounted.container.querySelector('.confirm-overlay'));
  await click(mounted.container, 'ОТМЕНА');
  assert.equal(started, 0);
  assert.equal(mounted.container.querySelector('.confirm-overlay'), null);

  await click(mounted.container, 'НАЧАТЬ ЗАНОВО');
  const overlay = mounted.container.querySelector('.confirm-overlay');
  assert.ok(overlay);
  const confirm = [...overlay.querySelectorAll('button')].find((item) => item.textContent?.includes('НАЧАТЬ ЗАНОВО'));
  assert.ok(confirm);
  await act(async () => {
    confirm.dispatchEvent(new win.MouseEvent('click', { bubbles: true }));
  });
  assert.equal(started, 1);
  await mounted.unmount();
});
