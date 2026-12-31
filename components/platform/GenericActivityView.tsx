'use client';

import type { ReactNode } from 'react';
import type { CoreActivityAction, CoreActivityNode } from '@/lib/core';
import { SpriteView } from './SpriteView';
import { DiceView } from './DiceView';
import { FishingChanceProvider, FishingRing, StopChanceBar } from './StopChanceBar';

type Props = {
  node: CoreActivityNode;
  onAction: (action: string) => void;
  assetBase: string;
  assetVersion?: string;
  /** Переопределение списка действий (например, двухэтапный выбор цели brawl). */
  actions?: readonly CoreActivityAction[];
  /** Блок перед списком действий. */
  beforeActions?: ReactNode;
  /** Свой лог (BrawlLog и т. п.); иначе стандартный текстовый лог. */
  log?: ReactNode;
  /** Своя сцена; иначе generic-сцена из layout.stage. */
  stage?: ReactNode;
  /** Скрыть строку chance (например, если brawl показывает кубик). */
  hideChance?: boolean;
};

export function GenericActivityView({
  node,
  onAction,
  assetBase,
  assetVersion,
  actions,
  beforeActions,
  log,
  stage,
  hideChance = false,
}: Props) {
  const { layout } = node;
  const displayedActions = actions ?? layout.actions;

  const content = (
    <div className={`combat-panel combat-with-visual generic-activity-panel${layout.stopChance ? ' has-stop-chance' : ''}`} role="region" aria-label={layout.stage?.title ?? 'Activity'}>
      <div className="combat-layout combat-layout-with-visual">
        <div className="combat-main">
          <div className="combat-status-line">
            {layout.status.map((status) => (
              <span key={status.label} className={status.tone === 'danger' ? 'low' : undefined}>
                {status.label}: {status.value}{status.max !== undefined ? ` / ${status.max}` : ''}
              </span>
            ))}
          </div>
          {log ?? (
            <div className="combat-log" aria-live="polite">
              {layout.log.slice(-12).map((line, index, lines) => (
                <div key={`${line}-${index}`} className={index === lines.length - 1 ? 'combat-log-last' : ''}>
                  &gt; {line}
                </div>
              ))}
              {layout.dice && (
                <DiceView
                  actor={layout.dice.actor ?? 'player'}
                  name={layout.dice.name}
                  faces={layout.dice.faces}
                  total={layout.dice.total}
                  formula={layout.dice.formula}
                  label={layout.dice.label}
                />
              )}
            </div>
          )}
          {!hideChance && layout.chance && (
            <div className="generic-activity-chance">
              {layout.chance.label} · {Math.round(layout.chance.chance * 100)}%
              {layout.chance.result && ` · ${layout.chance.result === 'success' ? 'УСПЕХ' : 'ПРОВАЛ'}`}
            </div>
          )}
          {layout.stopChance && (
            <StopChanceBar ringMode={layout.stage?.kind === 'bite' || layout.stage?.kind === 'fight'} />
          )}
          {beforeActions}
          <div className="choices combat-choices">
            {displayedActions.map((action) => (
              <button
                key={action.id}
                type="button"
                className="choice"
                disabled={action.disabled}
                data-shortcut={action.shortcut}
                onClick={() => onAction(action.action ?? action.id)}
              >
                <span className="choice-main">{action.shortcut ? `${action.shortcut}. ` : ''}{action.label}</span>
                {action.detail && <span className="choice-detail">{action.detail}</span>}
              </button>
            ))}
          </div>
        </div>
        <aside className={`fishing-visual generic-activity-stage stage-${layout.stage?.kind ?? 'idle'}`}>
          {stage ?? (layout.stage?.showPrimary !== false && (
            <div className="generic-stage-primary">
              {layout.stage?.frames?.length ? (
                <SpriteView key={`stage-frames-${layout.stage.animationKey ?? 'default'}`} frames={layout.stage.frames} fps={layout.stage.fps ?? 10} assetBase={assetBase} assetVersion={assetVersion} loop={layout.stage.loop !== false} animate={layout.stage.animate !== false} durationMs={layout.stage.durationMs} sound={layout.stage.sound} crossfadeMs={layout.stage.crossfadeMs ?? 0}>
                  {layout.stopChance && (layout.stage.kind === 'bite' || layout.stage.kind === 'fight') && (
                    <FishingRing variant={layout.stage.kind === 'fight' ? 'line' : 'bobber'} />
                  )}
                </SpriteView>
              ) : layout.stage?.asset ? (
                <SpriteView key={`stage-${layout.stage.animationKey ?? 'default'}`} asset={layout.stage.asset} state={layout.stage.state ?? 'passive'} fps={layout.stage.fps ?? 7} assetBase={assetBase} assetVersion={assetVersion} loop={layout.stage.loop !== false} durationMs={layout.stage.durationMs} mirror={layout.stage.mirror === true} crossfadeMs={layout.stage.crossfadeMs ?? 0} />
              ) : (
                <div className="fishing-stage">
                  <div className="fishing-glyph" aria-hidden="true">{layout.stage?.glyph ?? '⌁'}</div>
                  <div className="fishing-title">{layout.stage?.title ?? 'СЦЕНА'}</div>
                  {layout.stage?.detail && <div className="fishing-detail">{layout.stage.detail}</div>}
                </div>
              )}
              {layout.stage?.label && (
                <div className="attrition-stage-label">{layout.stage.label}{layout.stage.count !== undefined ? ` · ${layout.stage.count}` : ''}</div>
              )}
            </div>
          ))}
          {!stage && layout.stage?.secondary && (
            <div className="attrition-secondary">
              <SpriteView key={`secondary-${layout.stage.secondary.animationKey ?? 'default'}`} asset={layout.stage.secondary.asset} frames={layout.stage.secondary.frames} state={layout.stage.secondary.state ?? 'passive'} fps={layout.stage.secondary.fps ?? 7} assetBase={assetBase} assetVersion={assetVersion} loop={layout.stage.secondary.loop !== false} mirror={layout.stage.secondary.mirror === true} crossfadeMs={layout.stage.secondary.crossfadeMs ?? 0} />
              {layout.stage.secondary.label && <div className="attrition-stage-label">{layout.stage.secondary.label}{layout.stage.secondary.count !== undefined ? ` · ${layout.stage.secondary.count}` : ''}</div>}
            </div>
          )}
        </aside>
      </div>
    </div>
  );

  return layout.stopChance ? (
    <FishingChanceProvider
      action={layout.stopChance.action}
      chance={layout.stopChance.chance}
      label={layout.stopChance.label}
      hint={layout.stopChance.hint}
      speed={layout.stopChance.speed}
      unstable={layout.stopChance.unstable}
      fatigued={layout.stopChance.fatigued}
      intoxication={layout.stopChance.intoxication}
      maxIntoxication={layout.stopChance.maxIntoxication}
      fatigue={layout.stopChance.fatigue}
      maxFatigue={layout.stopChance.maxFatigue}
      onAction={onAction}
    >
      {content}
    </FishingChanceProvider>
  ) : content;
}
