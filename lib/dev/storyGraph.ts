import type { CoreCondition, CoreScene, CoreStory } from '@/lib/core';

export type StoryEdgeKind = 'next' | 'choice' | 'roll' | 'nextRoute' | 'goto';

export type StoryEdge = {
  from: string;
  to: string;
  kind: StoryEdgeKind;
  label?: string;
  condition?: string;
  conditionLabel?: string;
};

export function conditionLabel(condition: CoreCondition | undefined): string | undefined {
  if (!condition) return undefined;
  try {
    return JSON.stringify(condition);
  } catch {
    return 'условие';
  }
}

export function outgoingEdges(scene: CoreScene): StoryEdge[] {
  const edges: StoryEdge[] = [];
  const add = (to: string | undefined, kind: StoryEdgeKind, label?: string, condition?: CoreCondition) => {
    if (!to) return;
    edges.push({ from: scene.id, to, kind, label, condition: conditionLabel(condition), conditionLabel: conditionLabel(condition) });
  };

  add(scene.next, 'next', 'далее');
  for (const choice of scene.choices ?? []) {
    add(choice.to, 'choice', `${choice.letter ?? ''} ${choice.label ?? ''}`.trim(), choice.if);
    for (const effect of choice.effects ?? []) {
      if (effect.type === 'goto') add(effect.scene, 'choice', `${choice.letter ?? ''} ${choice.label ?? ''}`.trim(), choice.if);
    }
  }
  if (scene.roll) {
    for (const outcome of scene.roll.outcomes) {
      add(outcome.to, 'roll', `${outcome.min}–${outcome.max}`);
    }
  }
  if (scene.nextRoute) {
    add(scene.nextRoute.target, 'nextRoute', 'условие');
    add(scene.nextRoute.fallback, 'nextRoute', 'иначе');
  }
  for (const route of scene.nextRoutes ?? []) {
    add(route.target, 'nextRoute', 'условие', route.if);
  }
  for (const effect of scene.onEnter ?? []) {
    if (effect.type === 'goto') add(effect.scene, 'goto', 'onEnter');
  }
  const activityConfig = scene.activity?.config as {
    success?: string;
    failure?: string;
    winScene?: string;
    loseScene?: string;
    outcomes?: Record<string, { scene?: string }>;
  } | undefined;
  if (activityConfig?.success) add(activityConfig.success, 'goto', 'мини-игра: успех');
  if (activityConfig?.failure) add(activityConfig.failure, 'goto', 'мини-игра: провал');
  if (activityConfig?.winScene) add(activityConfig.winScene, 'goto', 'мини-игра: победа');
  if (activityConfig?.loseScene) add(activityConfig.loseScene, 'goto', 'мини-игра: поражение');
  for (const [id, outcome] of Object.entries(activityConfig?.outcomes ?? {})) {
    if (outcome?.scene) add(outcome.scene, 'goto', `мини-игра: ${id}`);
  }
  return edges;
}

export function buildStoryGraph(story: CoreStory): {
  nodes: string[];
  edges: StoryEdge[];
  incoming: Map<string, StoryEdge[]>;
  outgoing: Map<string, StoryEdge[]>;
} {
  const nodes = Object.keys(story.scenes);
  const edges: StoryEdge[] = [];
  const incoming = new Map<string, StoryEdge[]>();
  const outgoing = new Map<string, StoryEdge[]>();
  for (const scene of Object.values(story.scenes)) {
    const list = outgoingEdges(scene);
    outgoing.set(scene.id, list);
    for (const edge of list) {
      if (!story.scenes[edge.to]) continue;
      edges.push(edge);
      const bucket = incoming.get(edge.to) ?? [];
      bucket.push(edge);
      incoming.set(edge.to, bucket);
    }
  }
  return { nodes, edges, incoming, outgoing };
}
