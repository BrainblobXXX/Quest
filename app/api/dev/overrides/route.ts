import { createHash } from 'node:crypto';
import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { devGamesDir } from '@/lib/dev/serverPaths';
import type { DevStoryPatch } from '@/lib/dev/patch';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const DEV = process.env.DEV_MODE === '1';

function notFound() {
  return Response.json({ error: 'not found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}

function gameDir(id: string | null): string | null {
  if (!DEV || !id || !/^[a-z0-9][a-z0-9-]*$/i.test(id)) return null;
  const root = devGamesDir();
  if (!root) return null;
  const dir = join(root, id);
  if (!dir.startsWith(root + '/')) return null;
  return dir;
}

async function storyHash(dir: string): Promise<string | undefined> {
  try {
    return createHash('sha256').update(await readFile(join(dir, 'story.yaml'))).digest('hex');
  } catch {
    return undefined;
  }
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('game');
  const dir = gameDir(id);
  if (!dir || !id) return notFound();
  try {
    const raw = await readFile(join(dir, 'dev.story.json'), 'utf8');
    return Response.json(JSON.parse(raw), { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json(
      { game: id, baseHash: await storyHash(dir), scenes: {} },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function PUT(request: Request) {
  if (!DEV) return notFound();
  const body = (await request.json().catch(() => null)) as { game?: unknown; patch?: unknown } | null;
  const id = typeof body?.game === 'string' ? body.game : null;
  const dir = gameDir(id);
  if (!dir || !id || !body?.patch || typeof body.patch !== 'object') {
    return Response.json({ error: 'E_BAD_REQUEST' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const patch = body.patch as DevStoryPatch;
  if (!patch.scenes || typeof patch.scenes !== 'object') {
    return Response.json({ error: 'E_BAD_PATCH' }, { status: 400, headers: { 'Cache-Control': 'no-store' } });
  }
  const next: DevStoryPatch = {
    ...patch,
    game: id,
    baseHash: await storyHash(dir),
    createdAt: typeof patch.createdAt === 'string' ? patch.createdAt : new Date().toISOString(),
  };
  const target = join(dir, 'dev.story.json');
  const temp = `${target}.tmp`;
  try {
    await writeFile(temp, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
    await rename(temp, target);
    return Response.json(next, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    await rm(temp, { force: true }).catch(() => {});
    return Response.json(
      { error: error instanceof Error ? error.message : 'E_WRITE' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get('game');
  const dir = gameDir(id);
  if (!dir || !id) return notFound();
  await rm(join(dir, 'dev.story.json'), { force: true });
  await rm(join(dir, 'dev.story.json.tmp'), { force: true });
  return Response.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
}
