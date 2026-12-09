'use client';

import type { CoreViewNode } from '@/lib/core';
import { CombatView } from './CombatView';
import { GenericActivityView } from './GenericActivityView';
import { TacticalView } from './TacticalView';

type RendererProps = {
  node: CoreViewNode;
  onAction: (action: string) => void;
  assetBase: string;
};

/**
 * UI-реестр presentation-профилей.
 * Ядро не импортирует конкретные экраны: новый профиль регистрируется здесь,
 * а не добавляется в switch CoreView.
 */
const renderers: Record<string, (props: RendererProps) => React.ReactNode> = {
  combat: ({ node, onAction, assetBase }) =>
    node.type === 'combat' ? <CombatView node={node} onAction={onAction} assetBase={assetBase} /> : null,
  fishing: ({ node, onAction, assetBase }) =>
    node.type === 'activity' ? <GenericActivityView node={node} onAction={onAction} assetBase={assetBase} /> : null,
  generic: ({ node, onAction, assetBase }) =>
    node.type === 'activity' ? <GenericActivityView node={node} onAction={onAction} assetBase={assetBase} /> : null,
  tactical: ({ node, onAction, assetBase }) =>
    node.type === 'tactical' ? <TacticalView node={node} onAction={onAction} assetBase={assetBase} /> : null,
};

export const activityPresentationIds = Object.keys(renderers);

export function ActivityPresentation({ node, onAction, assetBase }: RendererProps) {
  const key = node.type === 'activity' ? node.presentation : node.type === 'combat' || node.type === 'tactical' ? node.type : undefined;
  const renderer = key ? renderers[key] : undefined;
  return renderer ? <>{renderer({ node, onAction, assetBase })}</> : null;
}
