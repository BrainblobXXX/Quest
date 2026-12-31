'use client';

import dynamic from 'next/dynamic';
import type { CoreViewNode } from '@/lib/core';
import { CombatView } from './CombatView';
import { GenericActivityView } from './GenericActivityView';
import { TacticalView } from './TacticalView';
const RybalkaCompetitionView = dynamic(() => import('@/components/rybalka/RybalkaCompetitionView').then((m) => m.RybalkaCompetitionView), { ssr: false, loading: () => null });
const ArcadeMiniBattleView = dynamic(() => import('@/components/zombie/ArcadeMiniBattleView').then((m) => m.ArcadeMiniBattleView), { ssr: false, loading: () => null });
const BrawlActivityView = dynamic(() => import('@/components/mechanics/BrawlActivityView').then((m) => m.BrawlActivityView), { ssr: false, loading: () => null });
const TaphophobiaActivityView = dynamic(() => import('@/components/taphophobia/TaphophobiaActivityView').then((m) => m.TaphophobiaActivityView), { ssr: false, loading: () => null });
const SteelRatArenaView = dynamic(() => import('@/components/steelrat/SteelRatArenaView').then((m) => m.SteelRatArenaView), { ssr: false, loading: () => null });
const TirView = dynamic(() => import('@/components/tir/TirView').then((m) => m.TirView), { ssr: false, loading: () => null });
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
