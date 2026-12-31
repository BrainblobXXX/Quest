import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parsePackageYaml } from '../lib/registry/package';

/**
 * Принимает либо путь к пакету (`games/<id>`), либо голый id пакета (`<id>`).
 * В последнем случае резолвится в `games/<id>`.
 */
function resolvePackageDir(raw?: string): string {
  if (!raw) {
    if (existsSync(resolve('examples/core-demo', 'game.yaml'))) return resolve('examples/core-demo');
    throw new Error('Usage: tsx scripts/core-validate.ts <game-id | games/<id>>');
  }
  const direct = resolve(raw);
  if (existsSync(resolve(direct, 'game.yaml'))) return direct;
  const fromGames = resolve('games', raw);
  if (existsSync(resolve(fromGames, 'game.yaml'))) return fromGames;
  throw new Error(`Package not found: ${raw} (tried ${direct} and ${fromGames})`);
}

const dir = resolvePackageDir(process.argv[2]);
const result = parsePackageYaml(
  readFileSync(resolve(dir, 'game.yaml'), 'utf8'),
  readFileSync(resolve(dir, 'story.yaml'), 'utf8'),
);

if (!result.ok) {
  console.error(`FAIL: ${result.errors.join('\n')}`);
  process.exit(1);
}
const story = result.package.story;
const missing: string[] = [];
const check = (path: string | undefined, label: string) => {
  if (!path || /^(https?:|data:|\/)/.test(path)) return;
  if (!existsSync(resolve(dir, path))) missing.push(`${label}: ${path}`);
};
for (const [id, path] of Object.entries(story.assets ?? {})) check(path, `assets.${id}`);
for (const item of Object.values(story.items ?? {})) check(item.icon, `item.icon ${item.title ?? ''}`);
if (story.soundtrack) {
  check(story.soundtrack.default, 'soundtrack.default');
  for (const [index, track] of (story.soundtrack.defaultTracks ?? []).entries()) check(track, `soundtrack.defaultTracks[${index}]`);
  for (const [zoneIndex, zone] of (story.soundtrack.zones ?? []).entries()) {
    const label = zone.id ? `soundtrack.zone ${zone.id}` : `soundtrack.zones[${zoneIndex}]`;
    check(zone.src, `${label}.src`);
    for (const [index, track] of (zone.tracks ?? []).entries()) check(track, `${label}.tracks[${index}]`);
    for (const sceneId of zone.scenes ?? []) {
      if (!story.scenes[sceneId]) missing.push(`${label}: unknown scene ${sceneId}`);
    }
  }
}
for (const scene of Object.values(story.scenes)) {
  check(scene.image, `scene ${scene.id}.image`);
  check(scene.prop?.image, `scene ${scene.id}.prop`);
}
if (missing.length) {
  console.error(`FAIL: missing assets\n${missing.join('\n')}`);
  process.exit(1);
}
console.log(`OK: ${result.package.manifest.id}, scenes=${Object.keys(story.scenes).length}`);
