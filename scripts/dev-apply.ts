import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseDocument } from 'yaml';
import { parsePackageYaml } from '../lib/registry/package';
import type { DevStoryPatch } from '../lib/dev/patch';

const args = process.argv.slice(2);
const value = (name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const game = value('--game');
const dryRun = args.includes('--dry-run');
const yes = args.includes('--yes');
const force = args.includes('--force');
if (!game || !/^[a-z0-9][a-z0-9-]*$/i.test(game)) {
  console.error('Укажите игру: npm run dev:apply -- --game <id> [--dry-run] [--yes]');
  process.exit(1);
}

const root = resolve(process.cwd(), 'games');
const dir = join(root, game);
const storyPath = join(dir, 'story.yaml');
const patchPath = join(dir, 'dev.story.json');
if (!existsSync(storyPath) || !existsSync(patchPath)) {
  console.error(`Не найдены story.yaml или dev.story.json в ${dir}`);
  process.exit(1);
}

const source = readFileSync(storyPath, 'utf8');
const patch = JSON.parse(readFileSync(patchPath, 'utf8')) as DevStoryPatch;
const hash = createHash('sha256').update(source).digest('hex');
if (patch.baseHash && patch.baseHash !== hash && !force) {
  console.error('BASE_HASH_MISMATCH: story.yaml изменился после начала dev-сессии. Используйте --force после проверки diff.');
  process.exit(2);
}

const doc = parseDocument(source);
let changes = 0;
const sceneIds = Object.keys(patch.scenes ?? {});
const set = (path: (string | number)[], value: unknown) => {
  if (value === undefined) return;
  if (value === null) doc.deleteIn(path);
  else doc.setIn(path, value);
  changes += 1;
};

for (const [sceneId, scenePatch] of Object.entries(patch.scenes ?? {})) {
  set(['scenes', sceneId, 'text'], scenePatch.text);
  set(['scenes', sceneId, 'image'], scenePatch.image);
  set(['scenes', sceneId, 'prop'], scenePatch.prop);
  set(['scenes', sceneId, 'props'], scenePatch.props);
  set(['scenes', sceneId, 'choices'], scenePatch.choices);
  if (scenePatch.dialogue) {
    set(['scenes', sceneId, 'dialogue', 'background'], scenePatch.dialogue.background);
    for (const [index, line] of Object.entries(scenePatch.dialogue.lines ?? {})) {
      const base = ['scenes', sceneId, 'dialogue', 'lines', Number(index)];
      set([...base, 'text'], line.text);
      set([...base, 'actor'], line.actor);
      set([...base, 'emotion'], line.emotion);
    }
  }
}

if (changes === 0) {
  console.log('Нечего применять.');
  process.exit(0);
}

const next = doc.toString({ lineWidth: 0 });
const validation = parsePackageYaml(readFileSync(join(dir, 'game.yaml'), 'utf8'), next);
if (!validation.ok) {
  console.error('FAIL: результат не проходит валидацию:\n' + validation.errors.join('\n'));
  process.exit(3);
}

const testPath = join(dir, `story.yaml.dev-${process.pid}`);
writeFileSync(testPath, next, 'utf8');
try {
  const diff = execFileSync('diff', ['-u', storyPath, testPath], { encoding: 'utf8' });
  if (diff.trim()) console.log(diff);
} catch (error) {
  const output = (error as { stdout?: string }).stdout;
  if (output) console.log(output);
}
rmSync(testPath, { force: true });
console.log(`Сцен в патче: ${sceneIds.length}, изменений полей: ${changes}`);
if (dryRun) {
  console.log(`DRY RUN: ${storyPath} не изменён.`);
  process.exit(0);
}
if (!yes) {
  console.error('Для записи добавьте --yes (или сначала --dry-run).');
  process.exit(4);
}

const backup = `${storyPath}.bak.${new Date().toISOString().replace(/[:.]/g, '-')}`;
writeFileSync(backup, source, 'utf8');
const tmp = `${storyPath}.tmp`;
writeFileSync(tmp, next, 'utf8');
renameSync(tmp, storyPath);
console.log(`OK: записано ${storyPath}`);
console.log(`Backup: ${backup}`);
console.log(`Проверьте diff и запустите тесты. Sidecar: ${patchPath}`);
