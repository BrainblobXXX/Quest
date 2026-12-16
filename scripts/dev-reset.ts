import { existsSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const index = args.indexOf('--game');
const game = index >= 0 ? args[index + 1] : undefined;
if (!game || !/^[a-z0-9][a-z0-9-]*$/i.test(game)) {
  console.error('Укажите игру: npm run dev:reset -- --game <id>');
  process.exit(1);
}
const file = join(resolve(process.cwd(), 'games'), game, 'dev.story.json');
if (!existsSync(file)) {
  console.log('Sidecar не найден.');
  process.exit(0);
}
rmSync(file);
console.log(`Удалён ${file}`);
