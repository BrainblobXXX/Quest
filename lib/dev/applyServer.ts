import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import { parsePackageYaml } from '@/lib/registry/package';
import type { DevStoryPatch } from '@/lib/dev/patch';

export type ApplyResult = {
  ok: boolean;
  changes: number;
  scenes: string[];
  backup?: string;
  error?: string;
  warnings?: string[];
};

/**
 * Перенести dev.story.json в story.yaml.
 * Вызывается только из dev-API или CLI; браузер напрямую файлы не трогает.
 */
export function applyDevPatchToYaml(
  gamesRoot: string,
  game: string,
  options: { dryRun?: boolean; force?: boolean } = {},
): ApplyResult {
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(game)) return { ok: false, changes: 0, scenes: [], error: 'E_BAD_GAME' };
  const dir = join(gamesRoot, game);
  const storyPath = join(dir, 'story.yaml');
  const patchPath = join(dir, 'dev.story.json');
  if (!existsSync(storyPath)) return { ok: false, changes: 0, scenes: [], error: 'E_NO_STORY' };
  if (!existsSync(patchPath)) return { ok: false, changes: 0, scenes: [], error: 'E_NO_PATCH' };

  const source = readFileSync(storyPath, 'utf8');
  let patch: DevStoryPatch;
  try {
    patch = JSON.parse(readFileSync(patchPath, 'utf8')) as DevStoryPatch;
  } catch {
    return { ok: false, changes: 0, scenes: [], error: 'E_BAD_PATCH' };
  }

  const hash = createHash('sha256').update(source).digest('hex');
  if (patch.baseHash && patch.baseHash !== hash && !options.force) {
    return { ok: false, changes: 0, scenes: [], error: 'BASE_HASH_MISMATCH' };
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
      set(['scenes', sceneId, 'dialogue', 'lines'], scenePatch.dialogue.linesFull);
      for (const [index, line] of Object.entries(scenePatch.dialogue.lines ?? {})) {
        const base = ['scenes', sceneId, 'dialogue', 'lines', Number(index)];
        set([...base, 'text'], line.text);
        set([...base, 'actor'], line.actor);
        set([...base, 'emotion'], line.emotion);
        set([...base, 'choices'], line.choices);
      }
    }
  }

  if (changes === 0) return { ok: true, changes: 0, scenes: sceneIds };

  let next: string;
  try {
    next = doc.toString({ lineWidth: 0 });
  } catch (error) {
    return {
      ok: false,
      changes,
      scenes: sceneIds,
      error: `E_YAML_SERIALIZE: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
  const validation = parsePackageYaml(readFileSync(join(dir, 'game.yaml'), 'utf8'), next);
  if (!validation.ok) {
    return { ok: false, changes, scenes: sceneIds, error: `E_INVALID_YAML: ${validation.errors.slice(0, 4).join(' | ')}` };
  }

  if (options.dryRun) return { ok: true, changes, scenes: sceneIds };

  const backup = `${storyPath}.bak.${new Date().toISOString().replace(/[:.]/g, '-')}`;
  writeFileSync(backup, source, 'utf8');
  const tmp = `${storyPath}.tmp`;
  writeFileSync(tmp, next, 'utf8');
  renameSync(tmp, storyPath);
  rmSync(patchPath, { force: true });
  return { ok: true, changes, scenes: sceneIds, backup };
}
