'use client';

import type { CoreViewNode } from '@/lib/core';
import { CombatView } from './CombatView';
import { GenericActivityView } from './GenericActivityView';
import { TacticalView } from './TacticalView';
import { RybalkaCompetitionView } from '@/components/rybalka/RybalkaCompetitionView';
import { ArcadeMiniBattleView } from '@/components/zombie/ArcadeMiniBattleView';
import { BrawlActivityView } from '@/components/mechanics/BrawlActivityView';
import { TaphophobiaActivityView } from '@/components/taphophobia/TaphophobiaActivityView';
import { SteelRatArenaView } from '@/components/steelrat/SteelRatArenaView';
import { TirView } from '@/components/tir/TirView';
import type { TirViewState } from '@/lib/mechanics/tir/types';
import type { ArcadeMiniBattleViewState } from '@/lib/books/zombie/plugins';
import type { DuelCompetitionViewState } from '@/lib/books/rybalka/plugins';
import type { SteelRatArenaViewState } from '@/lib/books/steelRat/arena/types';

type RendererProps = {
  node: CoreViewNode;
  onAction: (action: string, payload?: unknown) => void;
  assetBase: string;
  assetVersion?: string;
  onExit?: () => void;
};

/**
 * UI-реестр presentation-профилей.
 * Ядро не импортирует конкретные экраны: новый профиль регистрируется здесь,
 * а не добавляется в switch CoreView.
 */
const renderers: Record<string, (props: RendererProps) => React.ReactNode> = {
  combat: ({ node, onAction, assetBase }) =>
    node.type === 'combat' ? <CombatView node={node} onAction={onAction} assetBase={assetBase} /> : null,
  fishing: ({ node, onAction, assetBase, assetVersion }) =>
    node.type === 'activity' ? <GenericActivityView node={node} onAction={onAction} assetBase={assetBase} assetVersion={assetVersion} /> : null,
  taphophobia: ({ node, onAction, assetBase, assetVersion }) =>
    node.type === 'activity' ? <TaphophobiaActivityView node={node} onAction={onAction} assetBase={assetBase} assetVersion={assetVersion} /> : null,
  brawl: ({ node, onAction, assetBase, assetVersion }) =>
    node.type === 'activity' ? <BrawlActivityView node={node} onAction={onAction} assetBase={assetBase} assetVersion={assetVersion} /> : null,
  'rybalka-competition': ({ node, onAction, assetBase, onExit }) =>
    node.type === 'activity' && node.state
      ? <RybalkaCompetitionView state={node.state as DuelCompetitionViewState} onAction={onAction} assetBase={assetBase} onExit={onExit} />
      : null,
  'zombie-arcade': ({ node, onAction, assetBase, onExit }) =>
    node.type === 'activity' && node.state
      ? <ArcadeMiniBattleView state={node.state as ArcadeMiniBattleViewState} onAction={onAction} assetBase={assetBase} onExit={onExit} />
      : null,
  'steel-rat-arena': ({ node, onAction, assetBase, onExit }) =>
    node.type === 'activity' && node.state
      ? <SteelRatArenaView state={node.state as SteelRatArenaViewState} onAction={onAction} assetBase={assetBase} onExit={onExit} />
      : null,
  tir: ({ node, onAction, assetBase }) =>
    node.type === 'activity' && node.state
      ? <TirView state={node.state as TirViewState} onAction={onAction} assetBase={assetBase} />
      : null,
  generic: ({ node, onAction, assetBase, assetVersion }) =>
    node.type === 'activity' ? <GenericActivityView node={node} onAction={onAction} assetBase={assetBase} assetVersion={assetVersion} /> : null,
  tactical: ({ node, onAction, assetBase }) =>
    node.type === 'tactical' ? <TacticalView node={node} onAction={onAction} assetBase={assetBase} /> : null,
};

export const activityPresentationIds = Object.keys(renderers);

export function ActivityPresentation({ node, onAction, assetBase, assetVersion, onExit }: RendererProps) {
  const key = node.type === 'activity' ? node.presentation : node.type === 'combat' || node.type === 'tactical' ? node.type : undefined;
  const renderer = key ? renderers[key] : undefined;
  if (renderer) return <>{renderer({ node, onAction, assetBase, assetVersion, onExit })}</>;
  // Activity-плагину не обязательно регистрировать свой renderer:
  // неизвестный presentation получает общий GenericActivityView.
  if (node.type === 'activity') {
    return <GenericActivityView node={node} onAction={onAction} assetBase={assetBase} assetVersion={assetVersion} />;
  }
  return null;
}
