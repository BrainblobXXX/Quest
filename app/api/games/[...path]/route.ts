import { readFile, stat, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { contentType, resolveInGames } from '@/lib/server/games';

/**
 * Отдача файлов пакета как есть: story.md, game.yaml, items.yaml, картинки, музыка.
 *
 * Браузер разбирает story.md и game.yaml сам (lib/parse.ts), поэтому здесь не
 * нужны ни сборка JSON, ни копирование в public/. Для аудио поддержан Range,
 * иначе iOS Safari отказывается проигрывать mp3.
 */
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function fileTreeVersion(dir: string): Promise<string> {
  const hash = createHash('sha1');
  const walk = async (current: string, prefix: string): Promise<void> => {
    const entries = await readdir(current, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const next = join(current, entry.name);
      const relative = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        await walk(next, relative);
      } else if (entry.isFile()) {
        const info = await stat(next);
        hash.update(`${relative}:${info.size}:${Math.floor(info.mtimeMs)}`);
      }
    }
  };
  await walk(dir, '');
  return hash.digest('hex').slice(0, 20);
}

export async function GET(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;

  // Версия ассетов книги: меняется при добавлении/замене файлов и позволяет
  // безопасно отдавать URL с ?v= как immutable.
  if (path.length === 2 && path[1] === '__version') {
    const dir = resolveInGames([path[0]]);
    if (!dir) return new Response('не найдено', { status: 404 });
    try {
      const version = await fileTreeVersion(join(dir, 'assets'));
      return Response.json({ version }, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
      return new Response('не найдено', { status: 404 });
    }
  }

  const file = resolveInGames(path);
  if (!file) return new Response('не найдено', { status: 404 });

  let info;
  try {
    info = await stat(file);
  } catch {
    return new Response('не найдено', { status: 404 });
  }
  if (!info.isFile()) return new Response('не найдено', { status: 404 });

  const type = contentType(file);
  const isText = type.startsWith('text/') || type.startsWith('application/json');
  const etag = `"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
  const lastModified = new Date(info.mtimeMs).toUTCString();
  const headers = new Headers({
    'Content-Type': type,
    'Accept-Ranges': 'bytes',
    'ETag': etag,
    'Last-Modified': lastModified,
    // Тексты меняются постоянно — их не кэшируем. Версионированные
    // бинарные URL можно кэшировать навсегда, а неверсионированные держим
    // недолго, чтобы обновления ассетов не застревали.
    'Cache-Control': isText
      ? 'no-store'
      : new URL(request.url).searchParams.has('v')
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=300, stale-while-revalidate=86400',
  });

  const ifNoneMatch = request.headers.get('if-none-match');
  if (!isText && ifNoneMatch && ifNoneMatch.split(',').some((value) => value.trim() === etag)) {
    return new Response(null, { status: 304, headers });
  }

  const range = request.headers.get('range');
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Number(match[2]) : info.size - 1;
      if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < info.size) {
        const stop = Math.min(end, info.size - 1);
        const buffer = await readFile(file);
        headers.set('Content-Range', `bytes ${start}-${stop}/${info.size}`);
        headers.set('Content-Length', String(stop - start + 1));
        return new Response(buffer.subarray(start, stop + 1), { status: 206, headers });
      }
    }
  }

  const buffer = await readFile(file);
  headers.set('Content-Length', String(buffer.byteLength));
  return new Response(buffer, { status: 200, headers });
}
