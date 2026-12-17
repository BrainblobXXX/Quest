import type { CoreStory } from '@/lib/core';
import { assetUrl } from '@/lib/corePreload';
import { preloadImages } from '@/lib/preload';
import {
  ARENA_BACKGROUNDS,
  FIGHTER_CHARACTERS,
  FIGHTER_FRAMES,
  FIGHTER_PORTRAITS,
  FIGHTER_WIN_PORTRAITS,
  fighterFrameSrc,
  type FighterAction,
} from './config';

const FIGHTER_ACTIONS: readonly FighterAction[] = ['idle', 'attack', 'block', 'hurt', 'die'];

/**
 * Прогрев боевых и сюжетных картинок файтинга.
 *
 * Кадры анимаций нельзя держать в decoded-кэше: их слишком много.
 * retain: false оставляет их только в HTTP-кэше браузера, но к началу
 * боя они уже скачаны и переключаются без пустых кадров.
 */
export async function preloadDuelStoryAssets(
  story: CoreStory,
  assetBase: string,
  assetVersion?: string,
): Promise<void> {
  const urls = new Set<string>();
  const add = (path: string | undefined, versioned = false) => {
    if (!path) return;
    urls.add(`${assetBase}${path.replace(/^\//, '')}`);
    if (versioned) {
      const url = assetUrl(assetBase, path, assetVersion);
      if (url) urls.add(url);
    }
  };

  // Кадры всех персонажей: бой может начаться с любой сцены и с любым выбором.
  for (const character of FIGHTER_CHARACTERS) {
    for (const action of FIGHTER_ACTIONS) {
      for (let frame = 1; frame <= FIGHTER_FRAMES[character][action]; frame += 1) {
        add(fighterFrameSrc(character, action, frame));
      }
    }
  }

  // Портреты выбора/победы и фоны арен.
  for (const character of FIGHTER_CHARACTERS) {
    add(FIGHTER_PORTRAITS[character], true);
    add(FIGHTER_WIN_PORTRAITS[character], true);
  }
  for (const background of ARENA_BACKGROUNDS) add(background, true);

  // Всё, что реально используется сценами: фоны, реплики, портреты cast.
  for (const scene of Object.values(story.scenes)) {
    add(scene.image, true);
    add(scene.background, true);
    add(scene.activity?.config?.background as string | undefined, true);
    const dialogue = scene.dialogue;
    if (dialogue) {
      add(dialogue.background, true);
      for (const member of Object.values(dialogue.cast ?? {})) {
        for (const portrait of Object.values(member.portraits ?? {})) add(portrait, true);
      }
    }
  }

  await preloadImages([...urls], { priority: 'low', retain: false });
}
