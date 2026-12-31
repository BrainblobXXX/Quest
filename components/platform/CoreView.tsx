'use client';

import { useState } from 'react';
import type { CoreResolutionNode, CoreViewNode, CoreViewModel } from '@/lib/core';
import { ResolutionView } from './ResolutionView';
import { SpriteView } from './SpriteView';
import { DiceView } from './DiceView';
import { SoundEffect } from './SoundEffect';
import { ActivityPresentation } from './activityRegistry';
import { AutoAction } from './AutoAction';
import { DuelArenaView } from './DuelArenaView';
import type { DuelArenaViewState } from '@/lib/mechanics/duel-arena/types';
import type { DuelTeamViewState } from '@/lib/mechanics/duel-team/types';
import { DuelTeamView } from './DuelTeamView';

export function CoreView({
  model,
  onAction,
  assetBase = '',
  assetVersion,
  onExit,
}: {
  model: CoreViewModel;
  onAction: (action: string, payload?: unknown) => void;
  assetBase?: string;
  assetVersion?: string;
  onExit?: () => void;
}) {
  const combat = model.body.some((node) => node.type === 'activity' || node.type === 'combat' || node.type === 'tactical' || node.type === 'duel-arena' || node.type === 'duel-team');
  const resolutionIndex = model.body.findIndex((node) => node.type === 'resolution');
  const resolution = resolutionIndex >= 0
    ? (model.body[resolutionIndex] as CoreResolutionNode)
    : null;
  const [resolvedId, setResolvedId] = useState<string | null>(null);
  const done = !resolution || resolvedId === resolution.id;
  const body = resolution && !done ? model.body.slice(0, resolutionIndex + 1) : model.body;

  return (
    <section className={`core-view${combat ? ' core-view-combat' : ''}`} aria-label={model.title ?? 'Мини-игра'}>
      {model.title && !combat && <h3>{model.title}</h3>}
      <div className="core-view-body">
        {body.map((node, index) => {
          if (node.type === 'resolution') {
            return done
              ? <ResolutionSummary key={`${node.id}-done`} node={node} />
              : <ResolutionView
                  key={node.id}
                  node={node}
                  assetBase={assetBase}
                  onDone={() => setResolvedId(node.id)}
                />;
          }
          return <CoreNode node={node} key={`${node.type}-${'id' in node && node.id ? node.id : index}`} onAction={onAction} assetBase={assetBase} assetVersion={assetVersion} onExit={onExit} />;
        })}
      </div>
    </section>
  );
}

function ResolutionSummary({ node }: { node: CoreResolutionNode }) {
  return (
    <div className={`resolution-summary ${node.result}`}>
      <span>{node.label}</span>
      <strong>{node.result === 'success' ? 'УСПЕХ' : 'ПРОВАЛ'}</strong>
    </div>
  );
}

function CoreNode({
  node,
  onAction,
  assetBase = '',
  assetVersion,
  onExit,
}: {
  node: CoreViewNode;
  onAction: (action: string, payload?: unknown) => void;
  assetBase?: string;
  assetVersion?: string;
  onExit?: () => void;
}) {
  switch (node.type) {
    case 'text':
      return <p className={`core-view-text ${node.tone ?? 'normal'}`}>{node.text}</p>;
    case 'meter':
      return (
        <label className="core-view-meter">
          <span>{node.label}: {node.value}/{node.max}</span>
          <progress value={node.value} max={node.max} />
        </label>
      );
    case 'button':
      return (
        <button
          type="button"
          className="core-view-button"
          onClick={() => onAction(node.action)}
          disabled={node.disabled}
        >
          {node.icon && (
            <img
              className="core-view-button-icon"
              src={/^(https?:|data:|\/)/.test(node.icon) ? node.icon : `${assetBase}${node.icon.replace(/^\//, '')}`}
              alt=""
              draggable={false}
            />
          )}
          {node.label}
        </button>
      );
    case 'sprite':
      return <SpriteView asset={node.asset} frames={node.frames} state={node.state} label={node.label} fps={node.fps} assetBase={assetBase} assetVersion={assetVersion} />;
    case 'auto':
      return <AutoAction action={node.action} delayMs={node.delayMs} onAction={onAction} />;
    case 'activity':
    case 'combat':
    case 'tactical':
      return <ActivityPresentation node={node} onAction={onAction} assetBase={assetBase} assetVersion={assetVersion} onExit={onExit} />;
    case 'sound':
      return <SoundEffect src={/^(https?:|data:|\/)/.test(node.src) ? node.src : `${assetBase}${node.src.replace(/^\//, '')}`} volume={node.volume} delayMs={node.delayMs} />;
    case 'dice':
      return <DiceView faces={node.faces} total={node.total} label={node.label} />;
    case 'versus':
      return (
        <div className="core-versus">
          {node.title && <div className="core-versus-title">{node.title}</div>}
          <div className="core-versus-arena">
            <div className="core-versus-side">
              <strong>{node.left.label}</strong>
              <span>{node.left.value} / {node.left.max}</span>
              {node.left.detail && <small>{node.left.detail}</small>}
            </div>
            <div className="core-versus-mark">VS</div>
            <div className="core-versus-side is-enemy">
              <strong>{node.right.label}</strong>
              <span>{node.right.value} / {node.right.max}</span>
              {node.right.detail && <small>{node.right.detail}</small>}
            </div>
          </div>
        </div>
      );
    case 'duel-arena':
      return <DuelArenaView state={node.state as DuelArenaViewState} onAction={onAction} assetBase={assetBase} onExit={onExit} />;
    case 'duel-team':
      return <DuelTeamView state={node.state as DuelTeamViewState} onAction={onAction} assetBase={assetBase} onExit={onExit} />;
    case 'column':
      return <div className="core-view-column">{node.children.map((child, index) => <CoreNode node={child} key={index} onAction={onAction} assetBase={assetBase} onExit={onExit} />)}</div>;
    case 'row':
      return <div className="core-view-row">{node.children.map((child, index) => <CoreNode node={child} key={index} onAction={onAction} assetBase={assetBase} onExit={onExit} />)}</div>;
    case 'resolution':
      return null;
  }
}
