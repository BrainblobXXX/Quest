'use client';

import type { CoreActivityNode } from '@/lib/core';
import { SpriteView } from './SpriteView';
import { DiceView } from './DiceView';
import { FishingChanceProvider, FishingRing, StopChanceBar } from './StopChanceBar';
import { TaphophobiaBreathRing } from './TaphophobiaBreathRing';
import { TaphophobiaPhone } from './TaphophobiaPhone';
import { TaphophobiaNails } from './TaphophobiaNails';
import { TaphophobiaRoulette } from './TaphophobiaRoulette';
import { TaphophobiaWound } from './TaphophobiaWound';
import { TaphophobiaPick } from './TaphophobiaPick';

export function GenericActivityView({ node, onAction, assetBase, assetVersion }: { node: CoreActivityNode; onAction: (action: string) => void; assetBase: string; assetVersion?: string }) {
  const { layout } = node;
  const breathMode = node.presentation === 'taphophobia' && layout.stage?.kind === 'breath' && Boolean(layout.stopChance);
  const phoneMode = node.presentation === 'taphophobia' && layout.stage?.kind === 'phone' && Boolean(layout.phone);
  const nailsMode = node.presentation === 'taphophobia' && layout.stage?.kind === 'nails' && Boolean(layout.nails);
  const rouletteMode = node.presentation === 'taphophobia' && layout.stage?.kind === 'roulette' && Boolean(layout.roulette);
  const woundMode = node.presentation === 'taphophobia' && layout.stage?.kind === 'wound' && Boolean(layout.wound);
  const pickMode = node.presentation === 'taphophobia' && layout.stage?.kind === 'pick' && Boolean(layout.pick);
  if (breathMode && layout.stopChance) {
    return (
      <TaphophobiaBreathRing
        chance={layout.stopChance.chance}
        hint={layout.stopChance.hint}
        title={layout.stage?.title ?? 'ДЫХАНИЕ'}
        detail={layout.stage?.detail ?? 'Вдох — задержка — выдох'}
        tutorial={Boolean(layout.stopChance.tutorial)}
        status={layout.status}
        log={layout.log}
        assetBase={assetBase}
        assetVersion={assetVersion}
        onAction={onAction}
      />
    );
  }
  if (pickMode && layout.pick) {
    return (
      <TaphophobiaPick
        pick={layout.pick}
        actions={layout.actions}
        assetBase={assetBase}
        assetVersion={assetVersion}
        status={layout.status}
        log={layout.log}
        onAction={onAction}
      />
    );
  }
  if (woundMode && layout.wound) {
    return (
      <TaphophobiaWound
        wound={layout.wound}
        assetBase={assetBase}
        assetVersion={assetVersion}
        status={layout.status}
        log={layout.log}
        onAction={onAction}
      />
    );
  }
  if (rouletteMode && layout.roulette) {
    return (
      <TaphophobiaRoulette
        roulette={layout.roulette}
        assetBase={assetBase}
        assetVersion={assetVersion}
        status={layout.status}
        log={layout.log}
        onAction={onAction}
      />
    );
  }
  if (nailsMode && layout.nails) {
    return (
      <TaphophobiaNails
        nails={layout.nails}
        assetBase={assetBase}
        assetVersion={assetVersion}
        status={layout.status}
        log={layout.log}
        onAction={onAction}
      />
    );
  }
  const content = (
    <div className={`combat-panel combat-with-visual generic-activity-panel${layout.stopChance ? ' has-stop-chance' : ''}${breathMode ? ' is-breath' : ''}`} role="region" aria-label={layout.stage?.title ?? 'Activity'}>
      <div className="combat-layout combat-layout-with-visual">
        <div className="combat-main">
          <div className="combat-status-line">
            {layout.status.map((status) => (
              <span key={status.label} className={status.tone === 'danger' ? 'low' : undefined}>
                {status.label}: {status.value}{status.max !== undefined ? ` / ${status.max}` : ''}
              </span>
            ))}
          </div>
          <div className="combat-log" aria-live="polite">
            {layout.log.slice(-12).map((line, index, lines) => (
              <div key={`${line}-${index}`} className={index === lines.length - 1 ? 'combat-log-last' : ''}>
                &gt; {line}
              </div>
            ))}
            {layout.dice && (
              <DiceView
                actor={layout.dice.actor ?? 'player'}
                faces={layout.dice.faces}
                total={layout.dice.total}
                formula={layout.dice.formula}
                label={layout.dice.label}
              />
            )}
          </div>
          {layout.chance && (
            <div className="generic-activity-chance">
              {layout.chance.label} · {Math.round(layout.chance.chance * 100)}%
              {layout.chance.result && ` · ${layout.chance.result === 'success' ? 'УСПЕХ' : 'ПРОВАЛ'}`}
            </div>
          )}
          {layout.stopChance && !breathMode && (
            <StopChanceBar ringMode={layout.stage?.kind === 'bite' || layout.stage?.kind === 'fight'} />
          )}
          {!phoneMode && (
          <div className="choices combat-choices">
            {layout.actions.map((action) => (
              <button
                key={action.id}
                type="button"
                className="choice"
                disabled={action.disabled}
                data-shortcut={action.shortcut}
                onClick={() => onAction(action.action ?? action.id)}
              >
                {action.shortcut ? `${action.shortcut}. ` : ''}{action.label}
              </button>
            ))}
          </div>
          )}
        </div>
        <aside className={`fishing-visual generic-activity-stage stage-${layout.stage?.kind ?? 'idle'}`}>
          {phoneMode && layout.phone ? (
            <TaphophobiaPhone
              phone={layout.phone}
              actions={layout.actions}
              assetBase={assetBase}
              title={layout.stage?.title ?? 'ТЕЛЕФОН'}
              detail={layout.stage?.detail}
              onAction={onAction}
            />
          ) : breathMode && layout.stopChance ? (
            <TaphophobiaBreathRing
              chance={layout.stopChance.chance}
              hint={layout.stopChance.hint}
              title={layout.stage?.title ?? 'ДЫХАНИЕ'}
              detail={layout.stage?.detail ?? 'Вдох — задержка — выдох'}
              tutorial={Boolean(layout.stopChance.tutorial)}
              assetBase={assetBase}
              onAction={onAction}
            />
          ) : layout.stage?.team && ((layout.stage.team.party?.length ?? 0) + (layout.stage.team.enemies?.length ?? 0) > 0) ? (
            <div className="brawl-team-stage">
              <div className="brawl-team-side is-party">
                {(layout.stage.team.party ?? []).map((actor, index) => (
                  <div className="brawl-team-fighter" key={`party-${actor.label ?? index}-${actor.animationKey ?? 'a'}`}>
                    <SpriteView asset={actor.asset} frames={actor.frames} state={actor.state ?? 'passive'} fps={actor.fps ?? 7} assetBase={assetBase} loop={actor.loop !== false} mirror={actor.mirror === true} />
                    {actor.label && <div className="attrition-stage-label">{actor.label}</div>}
                  </div>
                ))}
              </div>
              <div className="brawl-team-side is-enemies">
                {(layout.stage.team.enemies ?? []).map((actor, index) => (
                  <div className="brawl-team-fighter" key={`enemy-${actor.label ?? index}-${actor.animationKey ?? 'a'}`}>
                    <SpriteView asset={actor.asset} frames={actor.frames} state={actor.state ?? 'passive'} fps={actor.fps ?? 7} assetBase={assetBase} loop={actor.loop !== false} mirror={actor.mirror === true} />
                    {actor.label && <div className="attrition-stage-label">{actor.label}</div>}
                  </div>
                ))}
              </div>
            </div>
          ) : layout.stage?.showPrimary !== false && (
            <div className="generic-stage-primary">
              {layout.stage?.frames?.length ? (
                <SpriteView key={`stage-frames-${layout.stage.animationKey ?? 'default'}`} frames={layout.stage.frames} fps={layout.stage.fps ?? 10} assetBase={assetBase} loop={layout.stage.loop !== false} animate={layout.stage.animate !== false} durationMs={layout.stage.durationMs} sound={layout.stage.sound}>
                  {layout.stopChance && (layout.stage.kind === 'bite' || layout.stage.kind === 'fight') && (
                    <FishingRing variant={layout.stage.kind === 'fight' ? 'line' : 'bobber'} />
                  )}
                </SpriteView>
              ) : layout.stage?.asset ? (
                <SpriteView key={`stage-${layout.stage.animationKey ?? 'default'}`} asset={layout.stage.asset} state={layout.stage.state ?? 'passive'} fps={layout.stage.fps ?? 7} assetBase={assetBase} loop={layout.stage.loop !== false} durationMs={layout.stage.durationMs} mirror={layout.stage.mirror === true} />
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
          )}
          {!layout.stage?.team && layout.stage?.secondary && (
            <div className="attrition-secondary">
              <SpriteView key={`secondary-${layout.stage.secondary.animationKey ?? 'default'}`} asset={layout.stage.secondary.asset} frames={layout.stage.secondary.frames} state={layout.stage.secondary.state ?? 'passive'} fps={layout.stage.secondary.fps ?? 7} assetBase={assetBase} loop={layout.stage.secondary.loop !== false} mirror={layout.stage.secondary.mirror === true} />
              {layout.stage.secondary.label && <div className="attrition-stage-label">{layout.stage.secondary.label}{layout.stage.secondary.count !== undefined ? ` · ${layout.stage.secondary.count}` : ''}</div>}
            </div>
          )}
        </aside>
      </div>
    </div>
  );

  return layout.stopChance && !breathMode ? (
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
