import assert from 'node:assert/strict';
import test from 'node:test';
import type { CoreScene, CoreStory } from '../lib/core';
import { applyDevPatch, setDialogueLine, setDialogueLines, setSceneChoices, setSceneImage, setSceneText, emptyPatch } from '../lib/dev/patch';
import { buildStoryGraph, outgoingEdges } from '../lib/dev/storyGraph';

function scene(id: string, extra: Partial<CoreScene> = {}): CoreScene {
  return { id, title: id, text: `text ${id}`, ...extra } as CoreScene;
}

function story(): CoreStory {
  return {
    id: 'test',
    title: 'Test',
    start: 'a',
    revision: 'r1',
    scenes: {
      a: scene('a', {
        next: 'b',
        choices: [
          { id: 'go', label: 'Идти', to: 'c' },
        ],
        dialogue: {
          lines: [
            { speaker: 'Герой', text: 'Привет', actor: 'hero', emotion: 'idle' },
            { speaker: 'Рассказ', text: 'Тишина' },
          ],
          cast: {
            hero: { name: 'Герой', portraits: { idle: 'hero/idle.webp', angry: 'hero/angry.webp' } },
          },
        },
      }),
      b: scene('b'),
      c: scene('c'),
    },
  } as unknown as CoreStory;
}

test('dev patch changes text, image and dialogue without mutating the source', () => {
  const source = story();
  let patch = emptyPatch('test');
  patch = setSceneText(patch, 'a', 'Новый текст');
  patch = setSceneImage(patch, 'a', 'assets/new.webp');
  patch = setDialogueLine(patch, 'a', 0, { text: 'Йо', actor: 'hero', emotion: 'angry' });

  const merged = applyDevPatch(source, patch);
  assert.equal(merged.scenes.a.text, 'Новый текст');
  assert.equal(merged.scenes.a.image, 'assets/new.webp');
  assert.equal(merged.scenes.a.dialogue?.lines[0].text, 'Йо');
  assert.equal(merged.scenes.a.dialogue?.lines[0].emotion, 'angry');
  assert.equal(source.scenes.a.text, 'text a');
  assert.equal(source.scenes.a.dialogue?.lines[0].text, 'Привет');
});

test('dev patch can edit player choices without mutating the source', () => {
  const source = story();
  const choices = (source.scenes.a.choices ?? []).map((choice) => ({ ...choice, label: 'Новый вариант' }));
  const merged = applyDevPatch(source, setSceneChoices(emptyPatch('test'), 'a', choices));
  assert.equal(merged.scenes.a.choices?.[0].label, 'Новый вариант');
  assert.equal(source.scenes.a.choices?.[0].label, 'Идти');
});

test('dev patch can edit player reply variants inside a dialogue line', () => {
  const source = story();
  source.scenes.a.dialogue!.lines[0].choices = [
    { id: 'q1', label: 'А. Страх', text: 'Мне страшно.', response: 'Ответ услышан.' },
  ];
  let patch = setDialogueLine(emptyPatch('test'), 'a', 0, {
    choices: [
      { id: 'q1', label: 'А. Сильный страх', text: 'Мне очень страшно.', response: 'Понятно.' },
      { id: 'q2', label: 'Б. Спокойствие', text: 'Я спокоен.' },
    ],
  });
  let merged = applyDevPatch(source, patch);
  assert.equal(merged.scenes.a.dialogue?.lines[0].choices?.length, 2);
  assert.equal(merged.scenes.a.dialogue?.lines[0].choices?.[0].label, 'А. Сильный страх');
  assert.equal(merged.scenes.a.dialogue?.lines[0].choices?.[0].text, 'Мне очень страшно.');
  assert.equal(source.scenes.a.dialogue?.lines[0].choices?.length, 1);
  patch = setDialogueLine(patch, 'a', 0, { choices: null });
  merged = applyDevPatch(source, patch);
  assert.equal(merged.scenes.a.dialogue?.lines[0].choices, undefined);
});

test('dev patch can make a dialogue line narrator again', () => {
  const source = story();
  let patch = setDialogueLine(emptyPatch('test'), 'a', 0, { actor: null, emotion: null });
  const merged = applyDevPatch(source, patch);
  assert.equal(merged.scenes.a.dialogue?.lines[0].actor, undefined);
  assert.equal(merged.scenes.a.dialogue?.lines[0].emotion, undefined);
});

test('story graph includes mini-game success and failure outcomes', () => {
  const source = story();
  source.scenes.a = scene('a', {
    activity: { type: 'taphophobia', config: { success: 'b', failure: 'c' } },
  });
  const outgoing = outgoingEdges(source.scenes.a);
  assert.ok(outgoing.some((edge) => edge.to === 'b' && edge.label === 'мини-игра: успех'));
  assert.ok(outgoing.some((edge) => edge.to === 'c' && edge.label === 'мини-игра: провал'));
});

test('story graph includes brawl win and loss scenes', () => {
  const source = story();
  source.scenes.a = scene('a', {
    activity: { type: 'brawl', config: { winScene: 'b', loseScene: 'c' } },
  });
  const outgoing = outgoingEdges(source.scenes.a);
  assert.ok(outgoing.some((edge) => edge.to === 'b' && edge.label === 'мини-игра: победа'));
  assert.ok(outgoing.some((edge) => edge.to === 'c' && edge.label === 'мини-игра: поражение'));
});

test('story graph includes next, choices and incoming edges', () => {
  const source = story();
  const outgoing = outgoingEdges(source.scenes.a);
  assert.ok(outgoing.some((edge) => edge.to === 'b' && edge.kind === 'next'));
  assert.ok(outgoing.some((edge) => edge.to === 'c' && edge.kind === 'choice'));
  const graph = buildStoryGraph(source);
  assert.deepEqual(graph.incoming.get('b')?.map((edge) => edge.from), ['a']);
  assert.deepEqual(graph.incoming.get('c')?.map((edge) => edge.from), ['a']);
});

test('story graph includes conditional next routes', () => {
  const source = story();
  source.scenes.a = scene('a', {
    nextRoutes: [
      { target: 'b', if: { flag: { id: 'hasKey', equals: true } } },
      { target: 'c' },
    ],
  });
  const outgoing = outgoingEdges(source.scenes.a);
  assert.ok(outgoing.some((edge) => edge.to === 'b' && edge.kind === 'nextRoute' && edge.condition));
  assert.ok(outgoing.some((edge) => edge.to === 'c' && edge.kind === 'nextRoute'));
});

test('a patch for a missing scene is ignored', () => {
  const source = story();
  const patch = { game: 'test', scenes: { missing: { text: 'x' } } };
  const merged = applyDevPatch(source, patch);
  assert.equal(merged.scenes.missing, undefined);
  assert.equal(merged.scenes.a, source.scenes.a);
});


test('dev patch can add and remove dialogue lines', () => {
  const source = story();
  const lines = source.scenes.a.dialogue?.lines ?? [];
  let patch = setDialogueLines(emptyPatch('test'), 'a', [...lines, { speaker: 'РАССКАЗ', text: 'Новая реплика' }]);
  let merged = applyDevPatch(source, patch);
  assert.equal(merged.scenes.a.dialogue?.lines.length, 3);
  assert.equal(merged.scenes.a.dialogue?.lines[2].text, 'Новая реплика');
  patch = setDialogueLines(patch, 'a', merged.scenes.a.dialogue?.lines.slice(0, 1) ?? []);
  merged = applyDevPatch(source, patch);
  assert.equal(merged.scenes.a.dialogue?.lines.length, 1);
  assert.equal(merged.scenes.a.dialogue?.lines[0].text, 'Привет');
});
