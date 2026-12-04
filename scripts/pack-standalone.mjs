#!/usr/bin/env node
/**
 * Упаковывает готовый standalone-билд для хостинга, который не должен
 * запускать `next build` (например, из-за лимита памяти).
 *
 * Использование:
 *   npm run build
 *   npm run pack:standalone
 *
 * Получившийся архив распаковывается на сервере и запускается:
 *   node server.js
 */
import { existsSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const root = process.cwd();
const standalone = join(root, '.next', 'standalone');
const releaseDir = join(root, '.release');
const archive = join(releaseDir, 'quest-166-standalone.tar.gz');

if (!existsSync(join(standalone, 'server.js'))) {
  console.error('Нет .next/standalone/server.js. Сначала выполните: npm run build');
  process.exit(1);
}

mkdirSync(releaseDir, { recursive: true });
const result = spawnSync('tar', ['-czf', archive, '-C', standalone, '.'], { stdio: 'inherit' });
if (result.status !== 0) process.exit(result.status ?? 1);
console.log(`Готово: ${archive}`);
console.log('На сервере: tar -xzf quest-166-standalone.tar.gz && node server.js');
