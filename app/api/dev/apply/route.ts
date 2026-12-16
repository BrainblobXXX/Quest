import { devGamesDir } from '@/lib/dev/serverPaths';
import { applyDevPatchToYaml } from '@/lib/dev/applyServer';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const DEV = process.env.DEV_MODE === '1';

export async function POST(request: Request) {
  if (!DEV) return Response.json({ error: 'not found' }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { game?: unknown; dryRun?: unknown; force?: unknown } | null;
  const game = typeof body?.game === 'string' ? body.game : '';
  const root = devGamesDir();
  if (!root) return Response.json({ error: 'E_NO_GAMES_DIR' }, { status: 500 });
  const result = applyDevPatchToYaml(root, game, {
    dryRun: Boolean(body?.dryRun),
    force: Boolean(body?.force),
  });
  if (!result.ok) {
    const status = result.error === 'BASE_HASH_MISMATCH' ? 409 : result.error?.startsWith('E_INVALID_YAML') ? 422 : 400;
    return Response.json(result, { status });
  }
  return Response.json(result, { headers: { 'Cache-Control': 'no-store' } });
}
