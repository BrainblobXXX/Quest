import { parse as parseYaml } from 'yaml';
import {
  assemblePackage as assembleCorePackage,
  parsePackageYaml as parseCorePackageYaml,
  type CorePackageResult,
} from '@/lib/core/package';
import { genericPlugins } from '@/lib/mechanics';
import { pluginsForBook } from './plugins';

type YamlObject = { id?: unknown };

function bookIdFrom(value: unknown): string | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const id = (value as YamlObject).id;
  return typeof id === 'string' && id ? id : undefined;
}

function catalogForBook(bookId: string | undefined) {
  return bookId ? pluginsForBook(bookId) : genericPlugins;
}

function bookIdFromYaml(gameYaml: string): string | undefined {
  try {
    return bookIdFrom(parseYaml(gameYaml));
  } catch {
    return undefined;
  }
}

/** Package-валидация с каталогом конкретной книги (по id из game.yaml). */
export function parsePackageYaml(gameYaml: string, storyYaml: string): CorePackageResult {
  return parseCorePackageYaml(gameYaml, storyYaml, catalogForBook(bookIdFromYaml(gameYaml)));
}

export function assemblePackage(rawManifest: unknown, rawStory: unknown): CorePackageResult {
  return assembleCorePackage(rawManifest, rawStory, catalogForBook(bookIdFrom(rawManifest)));
}
