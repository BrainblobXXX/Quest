import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * В dev-режиме sidecar должен лежать в исходном games/, а не в копии
 * .next/standalone/games, иначе CLI не увидит правки.
 */
export function devGamesDir(): string | null {
  const explicit = process.env.DEV_GAMES_DIR ?? process.env.GAMES_DIR;
  if (explicit) return resolve(explicit);
  const cwd = resolve(/*turbopackIgnore: true*/ process.cwd());
  if (cwd.endsWith('/.next/standalone') || cwd.endsWith('\\.next\\standalone')) {
    return resolve(cwd, '..', '..', 'games');
  }
  return existsSync(join(cwd, 'games')) ? join(cwd, 'games') : null;
}
