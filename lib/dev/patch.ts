import type { CoreChoice, CoreDialogueLine, CoreDialogueReply, CoreScene, CoreSceneProp, CoreStory } from '@/lib/core';

export type DevLinePatch = {
  text?: string;
  actor?: string | null;
  emotion?: string | null;
  /** Варианты ответа игрока внутри этой реплики. */
  choices?: CoreDialogueReply[] | null;
};

export type DevScenePatch = {
  text?: string;
  /** undefined — не менять; null — очистить. */
  image?: string | null;
  prop?: CoreSceneProp | null;
  props?: CoreSceneProp[] | null;
  choices?: CoreChoice[] | null;
  dialogue?: {
    background?: string | null;
    lines?: Record<string, DevLinePatch>;
    /** Полный список реплик: нужен для добавления/удаления строк. */
    linesFull?: CoreDialogueLine[];
  };
};

export type DevStoryPatch = {
  game: string;
  baseHash?: string;
  createdAt?: string;
  scenes: Record<string, DevScenePatch>;
};

export function emptyPatch(game: string): DevStoryPatch {
  return { game, scenes: {} };
}

function cloneScene(scene: CoreScene): CoreScene {
  return {
    ...scene,
    ...(scene.dialogue
      ? {
          dialogue: {
            ...scene.dialogue,
            ...(scene.dialogue.lines ? { lines: scene.dialogue.lines.map((line) => ({ ...line, ...(line.choices ? { choices: line.choices.map((reply) => ({ ...reply })) } : {}) })) } : {}),
            ...(scene.dialogue.cast ? { cast: { ...scene.dialogue.cast } } : {}),
          },
        }
      : {}),
    ...(scene.props ? { props: scene.props.map((prop) => ({ ...prop })) } : {}),
    ...(scene.choices ? { choices: scene.choices.map((choice) => ({ ...choice })) } : {}),
  };
}

/** Применить dev-патч к книге, не мутируя исходный объект. */
export function applyDevPatch(story: CoreStory, patch: DevStoryPatch | null | undefined): CoreStory {
  if (!patch || Object.keys(patch.scenes).length === 0) return story;

  const scenes = { ...story.scenes };
  for (const [sceneId, scenePatch] of Object.entries(patch.scenes)) {
    const original = story.scenes[sceneId];
    if (!original) continue;
    const scene = cloneScene(original);

    if (scenePatch.text !== undefined) scene.text = scenePatch.text;
    if (scenePatch.image !== undefined) {
      if (scenePatch.image === null) delete scene.image;
      else scene.image = scenePatch.image;
    }
    if (scenePatch.prop !== undefined) {
      if (scenePatch.prop === null) delete scene.prop;
      else scene.prop = scenePatch.prop;
    }
    if (scenePatch.props !== undefined) {
      if (scenePatch.props === null) delete scene.props;
      else scene.props = scenePatch.props;
    }
    if (scenePatch.choices !== undefined) {
      if (scenePatch.choices === null) delete scene.choices;
      else scene.choices = scenePatch.choices.map((choice) => ({ ...choice }));
    }

    if (scene.dialogue && scenePatch.dialogue) {
      if (scenePatch.dialogue.background !== undefined) {
        if (scenePatch.dialogue.background === null) delete scene.dialogue.background;
        else scene.dialogue.background = scenePatch.dialogue.background;
      }
      if (scenePatch.dialogue.linesFull !== undefined) {
        scene.dialogue.lines = scenePatch.dialogue.linesFull.map((line) => ({ ...line, ...(line.choices ? { choices: line.choices.map((reply) => ({ ...reply })) } : {}) }));
      }
      for (const [indexKey, linePatch] of Object.entries(scenePatch.dialogue.lines ?? {})) {
        const index = Number(indexKey);
        const line = scene.dialogue.lines[index];
        if (!line) continue;
        if (linePatch.text !== undefined) line.text = linePatch.text;
        if (linePatch.actor !== undefined) {
          if (linePatch.actor === null) {
            delete line.actor;
            delete line.emotion;
          } else {
            line.actor = linePatch.actor;
            if (linePatch.emotion) line.emotion = linePatch.emotion;
            else {
              const portraits = scene.dialogue.cast?.[linePatch.actor]?.portraits;
              line.emotion = portraits ? Object.keys(portraits)[0] : line.emotion;
            }
          }
        } else if (linePatch.emotion !== undefined) {
          if (linePatch.emotion === null) delete line.emotion;
          else line.emotion = linePatch.emotion;
        }
        if (linePatch.choices !== undefined) {
          if (linePatch.choices === null) delete line.choices;
          else line.choices = linePatch.choices.map((reply) => ({ ...reply }));
        }
      }
    }

    scenes[sceneId] = scene;
  }

  return { ...story, scenes };
}

export function setSceneText(patch: DevStoryPatch, sceneId: string, text: string): DevStoryPatch {
  return {
    ...patch,
    scenes: {
      ...patch.scenes,
      [sceneId]: { ...patch.scenes[sceneId], text },
    },
  };
}

export function setSceneImage(patch: DevStoryPatch, sceneId: string, image: string | null): DevStoryPatch {
  return {
    ...patch,
    scenes: {
      ...patch.scenes,
      [sceneId]: { ...patch.scenes[sceneId], image },
    },
  };
}

export function setDialogueLine(
  patch: DevStoryPatch,
  sceneId: string,
  index: number,
  line: DevLinePatch,
): DevStoryPatch {
  const scene = patch.scenes[sceneId] ?? {};
  const dialogue = scene.dialogue ?? {};
  const lines = { ...(dialogue.lines ?? {}), [String(index)]: { ...(dialogue.lines?.[String(index)] ?? {}), ...line } };
  return {
    ...patch,
    scenes: {
      ...patch.scenes,
      [sceneId]: { ...scene, dialogue: { ...dialogue, lines } },
    },
  };
}

export function setSceneChoices(patch: DevStoryPatch, sceneId: string, choices: CoreChoice[]): DevStoryPatch {
  return {
    ...patch,
    scenes: {
      ...patch.scenes,
      [sceneId]: { ...patch.scenes[sceneId], choices },
    },
  };
}


/** Заменить весь список реплик (добавление/удаление). */
export function setDialogueLines(
  patch: DevStoryPatch,
  sceneId: string,
  lines: readonly CoreDialogueLine[],
): DevStoryPatch {
  const scene = patch.scenes[sceneId] ?? {};
  const dialogue = scene.dialogue ?? {};
  return {
    ...patch,
    scenes: {
      ...patch.scenes,
      [sceneId]: {
        ...scene,
        dialogue: {
          ...dialogue,
          linesFull: lines.map((line) => ({ ...line, ...(line.choices ? { choices: line.choices.map((reply) => ({ ...reply })) } : {}) })),
          lines: {},
        },
      },
    },
  };
}
