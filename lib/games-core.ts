import { parse as parseYaml } from 'yaml';
import { parsePackageYaml } from './core/package';
import type { CoreStory } from './core';

export type LoadedCoreGame = {
  id: string;
  title: string;
  story: CoreStory;
  assetBase: string;
  /** Идентификатор темы книги из game.yaml (если задан). */
  theme?: string;
  /** URL пакетного theme.css, если он есть у книги. */
  themeCss?: string;
  /** Версия assets/ для cache-busting (?v=). */
  assetVersion: string;
};

/** Загрузить пакет нового формата. null — если game.yaml нет или это старый формат. */
export async function loadCoreGame(id: string): Promise<LoadedCoreGame | null> {
  const dir = `/api/games/${encodeURIComponent(id)}`;
  const gameResponse = await fetch(`${dir}/game.yaml`, { cache: 'no-store' });
  if (!gameResponse.ok) return null;
  const gameText = await gameResponse.text();

  let raw: Record<string, unknown>;
  try {
    raw = (parseYaml(gameText) ?? {}) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (raw.format !== 'game/1') return null;

  const storyResponse = await fetch(`${dir}/story.yaml`, { cache: 'no-store' });
  if (!storyResponse.ok) throw new Error(`story.yaml не найден для ${id}`);
  const parsed = parsePackageYaml(gameText, await storyResponse.text());
  if (!parsed.ok) throw new Error(`E_CORE_PACKAGE: ${parsed.errors.join('; ')}`);

  let assetVersion = parsed.package.story.revision ?? id;
  try {
    const versionResponse = await fetch(`${dir}/__version`, { cache: 'no-store' });
    if (versionResponse.ok) {
      const payload = await versionResponse.json() as { version?: unknown };
      if (typeof payload.version === 'string' && payload.version) assetVersion = payload.version;
    }
  } catch {
    // версия не критична: без неё ассеты просто кэшируются на 5 минут
  }

  const theme = parsed.package.manifest.theme;
  let themeCss: string | undefined;
  if (theme) {
    // Тема книги лежит рядом с game.yaml. Если файла нет — просто
    // используем data-book-theme без дополнительных стилей.
    try {
      const themeResponse = await fetch(`${dir}/theme.css`, { cache: 'no-store' });
      if (themeResponse.ok) themeCss = `${dir}/theme.css`;
    } catch {
      // отсутствие theme.css не мешает открыть книгу
    }
  }

  return {
    id,
    title: parsed.package.manifest.title,
    story: parsed.package.story,
    assetBase: `${dir}/`,
    ...(theme ? { theme } : {}),
    ...(themeCss ? { themeCss } : {}),
    assetVersion,
  };
}
