import { readdir, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { devGamesDir } from '@/lib/dev/serverPaths';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const DEV = process.env.DEV_MODE === '1';
const IMAGE = /\.(png|jpe?g|webp|gif|svg)$/i;
const AUDIO = /\.(mp3|ogg|wav|m4a)$/i;

async function walk(dir: string, root: string): Promise<{ path: string; size: number; type: 'image' | 'audio' }[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const out: { path: string; size: number; type: 'image' | 'audio' }[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...await walk(full, root));
    } else if (IMAGE.test(entry.name) || AUDIO.test(entry.name)) {
      const info = await stat(full);
      out.push({
        path: relative(root, full).split('\\').join('/'),
        size: info.size,
        type: IMAGE.test(entry.name) ? 'image' : 'audio',
      });
    }
  }
  return out;
}

export async function GET(request: Request) {
  if (!DEV) return Response.json({ error: 'not found' }, { status: 404 });
  const raw = new URL(request.url).searchParams.get('game');
  if (!raw || !/^[a-z0-9][a-z0-9-]*$/i.test(raw)) {
    return Response.json({ error: 'E_BAD_GAME' }, { status: 400 });
  }
  const root = devGamesDir();
  if (!root) return Response.json({ error: 'E_NO_GAMES' }, { status: 500 });
  const game = join(root, raw);
  if (!game.startsWith(root + '/')) return Response.json({ error: 'E_BAD_GAME' }, { status: 400 });
  try {
    const assets = await walk(game, game);
    return Response.json(
      { game: raw, assets: assets.sort((a, b) => a.path.localeCompare(b.path)) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return Response.json({ game: raw, assets: [] });
  }
}
