import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parsePackageYaml } from '../lib/registry/package';
import { createSession, choices, dispatch, currentScene } from '../lib/core/session';

const dir = resolve(process.argv[2] ?? 'examples/core-demo');
const parsed = parsePackageYaml(
  readFileSync(resolve(dir, 'game.yaml'), 'utf8'),
  readFileSync(resolve(dir, 'story.yaml'), 'utf8'),
);
if (!parsed.ok) {
  console.error(parsed.errors.join('\n'));
  process.exit(1);
}

let session = createSession(parsed.package.story, 1);
for (let step = 0; step < 20 && session.state.status === 'active'; step += 1) {
  const scene = currentScene(session);
  const options = choices(session);
  console.log(`${step}: [${scene.id}] ${scene.title} — ${options.map((choice) => choice.label).join(' | ') || 'advance'}`);
  if (options.length > 0) {
    session = dispatch(session, { type: 'choose', choiceId: options[0].id });
  } else if (scene.ending) {
    session = dispatch(session, { type: 'advance' });
  } else {
    session = dispatch(session, { type: 'advance' });
  }
}
console.log(`status=${session.state.status}, scene=${session.state.scene}, visited=${session.state.visited.join('>')}`);
