import { parse as parseYaml } from 'yaml';
import { parsePackageYaml } from './registry/package';
import type { CoreStory } from './core';
import type { RegisteredPlugin } from './core/plugin-registry';

export type LoadedCoreGame = {
  id: string;
  title: string;
  story: CoreStory;
  assetBase: string;
  /** Идентификатор темы книги из game.yaml (если задан). */
  theme?: string;
  /** Текст пакетного theme.css, если он есть у книги. */
  themeCssText?: string;
  /** Версия assets/ для cache-busting (?v=). */
  assetVersion: string;
  /** Открывать внутриигровое меню при старте (если нет сейва). */
  menuOnStart?: boolean;
  /** Книго-специфичные фичи отображения (duelStory/fishing/…). */
  features?: Record<string, boolean>;
  /** Дополнительные activity-плагины, поставляемые книгой. */
  runtimePlugins?: readonly RegisteredPlugin[];
  /** Книжные иконки оружия: id оружия → файл в assets/weapons. */
  weaponImages?: Record<string, string>;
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
  let themeCssText: string | undefined;
  if (theme) {
    // Тема книги лежит рядом с game.yaml. Забираем CSS сразу вместе с
    // книгой, чтобы при открытии/перезапуске не было вспышки старого
    // оформления и лишнего сетевого запроса на каждый рендер.
    try {
      const themeResponse = await fetch(`${dir}/theme.css`, { cache: 'no-store' });
      if (themeResponse.ok) {
        const css = await themeResponse.text();
        themeCssText = css.replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g, (match, quote: string, path: string) => {
          if (/^(?:https?:|data:|\/|#)/i.test(path)) return match;
          return `url(${quote}${dir}/${path.replace(/^\//, '')}${quote})`;
        });
      }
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
    ...(themeCssText ? { themeCssText } : {}),
    ...(parsed.package.manifest.menuOnStart ? { menuOnStart: true } : {}),
    ...(parsed.package.manifest.features ? { features: parsed.package.manifest.features } : {}),
    assetVersion,
  };
}
