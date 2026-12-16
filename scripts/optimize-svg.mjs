#!/usr/bin/env node
/**
 * Оптимизация всех SVG-ассетов книг.
 *
 * Запуск:
 *   npm run svg:optimize
 */
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { optimize } from 'svgo';

const root = process.cwd();
const games = join(root, 'games');

async function walk(dir) {
  const result = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) result.push(...await walk(path));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.svg')) result.push(path);
  }
  return result;
}

const files = await walk(games);
let before = 0;
let after = 0;

for (const file of files) {
  const source = await readFile(file, 'utf8');
  const result = optimize(source, {
    path: file,
    multipass: true,
    plugins: [
      'preset-default',
      { name: 'removeViewBox', active: false },
      { name: 'removeDimensions', active: true },
    ],
  });
  if (result.data && result.data !== source) {
    await writeFile(file, result.data, 'utf8');
  }
  before += Buffer.byteLength(source);
  after += Buffer.byteLength(result.data);
  console.log(`${relative(root, file)}: ${Buffer.byteLength(source)} → ${Buffer.byteLength(result.data)}`);
}

console.log(`\nSVG: ${(before / 1024).toFixed(1)} KiB → ${(after / 1024).toFixed(1)} KiB`);
