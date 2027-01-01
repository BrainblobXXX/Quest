import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { genericPlugins } from '../lib/mechanics';
import { allPlugins, bookPlugins, pluginsForBook } from '../lib/registry/plugins';

const bookMechanics = [
  'steel-rat-arena',
  'arcade-mini-battle',
  'zombie-combat',
  'zombie-attrition',
  'duel-competition',
  'rybalka-fishing',
  'taphophobia',
];

test('generic mechanics contain no book plugins', () => {
  const ids = new Set(genericPlugins.map((plugin) => plugin.manifest.id));
  for (const id of bookMechanics) assert.equal(ids.has(id), false, `${id} must not be a generic mechanic`);
});

test('composition root registers book mechanics separately from core', () => {
  const ids = new Set(allPlugins.map((plugin) => plugin.manifest.id));
  const bookIds = new Set(bookPlugins.map((plugin) => plugin.manifest.id));
  for (const id of bookMechanics) {
    assert.equal(ids.has(id), true, `${id} must be in the composition root`);
    assert.equal(bookIds.has(id), true, `${id} must be marked as a book plugin`);
  }
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory()
      ? sourceFiles(path)
      : path.endsWith('.ts') || path.endsWith('.tsx') ? [path] : [];
  });
}

test('lib/core source does not import book layers or book mechanics', () => {
  const forbidden = /from ['"](?:@\/lib\/books|\.\.\/(?:.*\/)?(?:books|zombie|rybalka|taphophobia|steelRat))/;
  const offenders = sourceFiles('lib/core')
    .filter((file) => forbidden.test(readFileSync(file, 'utf8')))
    .map((file) => file.replaceAll('\\', '/'));
  assert.deepEqual(offenders, []);
});


test('lib/core source does not import generic mechanics', () => {
  const forbidden = /from ['"](?:@\/lib\/mechanics|\.\.\/mechanics|\.\.\/\.\.\/mechanics)/;
  const offenders = sourceFiles('lib/core')
    .filter((file) => forbidden.test(readFileSync(file, 'utf8')))
    .map((file) => file.replaceAll('\\', '/'));
  assert.deepEqual(offenders, []);
});

test('GenericActivityView no longer imports book mechanics or their presentation checks', () => {
  const source = readFileSync('components/platform/GenericActivityView.tsx', 'utf8');
  assert.doesNotMatch(source, /from ['"][^'"]*(?:Taphophobia|BrawlLog|BrawlComic)/);
  assert.doesNotMatch(source, /node\.presentation === ['"](?:brawl|taphophobia)['"]/);
});


test('book catalog contains only generic mechanics plus that book plugins', () => {
  const steelRatIds = new Set(pluginsForBook('steel-rat').map((plugin) => plugin.manifest.id));
  assert.equal(steelRatIds.has('brawl'), true);
  assert.equal(steelRatIds.has('steel-rat-arena'), true);
  assert.equal(steelRatIds.has('taphophobia'), false);
  const taphophobiaIds = new Set(pluginsForBook('taphophobia').map((plugin) => plugin.manifest.id));
  assert.equal(taphophobiaIds.has('taphophobia'), true);
  assert.equal(taphophobiaIds.has('steel-rat-arena'), false);
});

test('client screens import generic mechanics, not the full composition root', () => {
  const coreScreen = readFileSync('components/screens/CoreGameScreen.tsx', 'utf8');
  const duelNet = readFileSync('components/duel/DuelNetworkScreen.tsx', 'utf8');
  assert.doesNotMatch(coreScreen, /@\/lib\/registry\/plugins/);
  assert.doesNotMatch(duelNet, /@\/lib\/registry\/plugins/);
  assert.match(coreScreen, /from '@\/lib\/mechanics'/);
});


test('book adapters have a single lazy loader registry', () => {
  assert.equal(existsSync('lib/books/adapters.ts'), false);
  const loader = readFileSync('lib/books/loadAdapter.ts', 'utf8');
  assert.match(loader, /BOOK_ADAPTER_LOADERS/);
  assert.doesNotMatch(loader, /^import .* from '\.\/(duel|rybalka|zombie|steelRat|taphophobia)'/m);
});

test('book-specific presentation profiles are loaded dynamically', () => {
  const registry = readFileSync('components/platform/activityRegistry.tsx', 'utf8');
  assert.match(registry, /next\/dynamic/);
  assert.doesNotMatch(registry, /from '@\/components\/(?:taphophobia|mechanics|steelrat|tir|rybalka|zombie)\//);
  assert.equal(existsSync('components/platform/TaphophobiaPhone.tsx'), false);
});


test('generic layers contain no book story ids or book activity literals', () => {
  const files = [
    ...sourceFiles('lib/core'),
    ...sourceFiles('lib/mechanics'),
    'lib/coreInstructions.ts',
    ...sourceFiles('components/platform').filter((file) => !file.endsWith('activityRegistry.tsx')),
    'components/screens/CoreGameScreen.tsx',
    'components/screens/WeaponIcon.tsx',
    ...sourceFiles('components/mechanics'),
  ];
  const forbidden = /['"](?:zombie-blood|rybalka|taphophobia|steel-rat|duel-fight|zombie-combat|zombie-attrition|arcade-mini-battle|duel-competition|rybalka-fishing|steel-rat-arena)['"]/;
  const offenders = files
    .filter((file) => forbidden.test(readFileSync(file, 'utf8')))
    .map((file) => file.replaceAll('\\', '/'));
  assert.deepEqual(offenders, []);
});
