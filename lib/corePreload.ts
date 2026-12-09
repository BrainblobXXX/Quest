import type { CoreScene, CoreStory } from './core';
import { preloadImages } from './preload';

export function assetUrl(base: string, path: string | undefined, version?: string): string | undefined {
  if (!path) return undefined;
  const url = /^(https?:|data:|\/)/.test(path) ? path : `${base}${path.replace(/^\//, '')}`;
  if (!version || /^(https?:|data:)/.test(url) || /[?&]v=/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(version)}`;
}

function sceneSources(scene: CoreScene): string[] {
  const sources = new Set<string>();
  const add = (path: string | undefined) => {
    if (path) sources.add(path);
  };

  if (scene.dialogue) {
    add(scene.dialogue.background);
    for (const line of scene.dialogue.lines) {
      for (const object of scene.dialogue.objects ?? []) {
        add(line.objectImages?.[object.id] ?? object.image);
      }
      if (line.actor) {
        const member = scene.dialogue.cast?.[line.actor];
        add(member?.portraits?.[line.emotion ?? 'neutral'] ?? member?.portraits?.neutral);
      }
      for (const reply of line.choices ?? []) {
        const variants = reply.random?.length ? reply.random : [reply];
        for (const variant of variants) {
          const actor = variant.responseActor ?? reply.responseActor;
          const emotion = variant.responseEmotion ?? reply.responseEmotion;
          if (actor && emotion) add(scene.dialogue.cast?.[actor]?.portraits?.[emotion]);
        }
      }
    }
  } else {
    add(scene.image);
    if (scene.prop) add(scene.prop.image);
    for (const prop of scene.props ?? []) {
      add(prop.image);
      add(prop.opened);
    }
  }

  return [...sources];
}

/**
 * Прогрев первой страницы книги. Возвращает управление после загрузки или
 * мягкого таймаута: экран загрузки не должен зависнуть из-за одного файла.
 */
export async function preloadCoreFirstScene(
  story: CoreStory,
  assetBase: string,
  assetVersion: string,
  sceneId: string,
  timeoutMs = 6000,
): Promise<void> {
  const scene = story.scenes[sceneId];
  if (!scene) return;
  const urls = sceneSources(scene)
    .map((path) => assetUrl(assetBase, path, assetVersion))
    .filter((url): url is string => Boolean(url));
  if (urls.length === 0) return;
  await Promise.race([
    preloadImages(urls, { priority: 'critical' }),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}
