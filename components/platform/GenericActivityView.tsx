'use client';

import { useEffect, useRef, useState } from 'react';
import type { CoreActivityNode } from '@/lib/core';
import { SpriteView } from './SpriteView';
import { BrawlLog } from './BrawlLog';
import { BrawlComicBurst, brawlComicWord, type BrawlComicKind } from './BrawlComicBurst';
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
  const brawlMode = node.presentation === 'brawl';
  const [selectedBrawlTarget, setSelectedBrawlTarget] = useState<string | null>(null);
  const [brawlComicBursts, setBrawlComicBursts] = useState<
    Record<string, { id: number; text: string; kind: BrawlComicKind; sound?: string }>
  >({});
  const previousBrawlVisualsRef = useRef<Map<string, { visual: string; actionState?: string }>>(new Map());
  const brawlComicTimersRef = useRef<Map<string, number>>(new Map());
  const brawlComicIdRef = useRef(0);

  useEffect(() => {
    setSelectedBrawlTarget(null);
  }, [node]);

  useEffect(() => {
    if (!brawlMode) return;
    const team = layout.stage?.team;
    if (!team) return;
    const nextVisuals = new Map<string, { visual: string; actionState?: string }>();
    const entries: Array<{
      key: string;
      visual: string;
      seed: string;
      actionState?: string;
      actionSound?: string;
    }> = [];
    const sides = [
      ['party', team.party ?? []],
      ['enemies', team.enemies ?? []],
    ] as const;
    for (const [side, actors] of sides) {
      actors.forEach((actor, index) => {
        const key = `${side}:${index}:${actor.label ?? ''}`;
        const visual = actor.state ?? 'passive';
        const actionState = actor.actionState;
        nextVisuals.set(key, { visual, actionState });
        entries.push({
          key,
          visual,
          seed: `${key}:${visual}:${actor.animationKey ?? ''}:${actionState ?? ''}`,
          actionState,
          actionSound: actor.actionSound,
        });
      });
    }
    const previous = previousBrawlVisualsRef.current;
    const bursts: Array<{ key: string; id: number; text: string; kind: BrawlComicKind; sound?: string }> = [];
    let targetReaction = false;
    for (const entry of entries) {
      const previousVisual = previous.get(entry.key)?.visual;
      if (!previousVisual || previousVisual === entry.visual) continue;
      if (entry.visual === 'block' || entry.visual === 'hurt') {
        targetReaction = true;
        bursts.push({
          key: entry.key,
          id: brawlComicIdRef.current += 1,
          text: brawlComicWord(entry.visual, entry.seed, entry.actionSound),
          kind: entry.visual,
          ...(entry.actionSound ? { sound: entry.actionSound } : {}),
        });
      } else if (entry.visual === 'death') {
        bursts.push({
          key: entry.key,
          id: brawlComicIdRef.current += 1,
          text: brawlComicWord(entry.visual, entry.seed),
          kind: entry.visual,
        });
      }
      // 'attack' намеренно не показываем в начале удара: окно атаки
      // появляется ниже, когда цель уже получила block/hurt (impact).
    }
    if (targetReaction) {
      // Удар завершился — показываем звук атаки вместе с реакцией цели.
      for (const entry of entries) {
        if (entry.visual !== 'attack') continue;
        const previousVisual = previous.get(entry.key)?.visual;
        if (previousVisual !== 'attack') continue;
        bursts.push({
          key: entry.key,
          id: brawlComicIdRef.current += 1,
          text: brawlComicWord('attack', entry.seed, entry.actionSound),
          kind: 'attack',
          sound: entry.actionSound,
        });
      }
    }
    for (const entry of entries) {
      if (!entry.actionState || entry.visual !== 'passive') continue;
      const previousAction = previous.get(entry.key)?.actionState;
      if (previousAction === entry.actionState) continue;
      bursts.push({
        key: entry.key,
        id: brawlComicIdRef.current += 1,
        text: brawlComicWord('attack', entry.seed, entry.actionSound ?? entry.actionState),
        kind: 'attack',
        sound: entry.actionSound ?? entry.actionState,
      });
    }
    previousBrawlVisualsRef.current = nextVisuals;
    if (bursts.length === 0) return;
    setBrawlComicBursts((current) => {
      const next = { ...current };
      for (const burst of bursts) next[burst.key] = { id: burst.id, text: burst.text, kind: burst.kind, sound: burst.sound };
      return next;
    });
    for (const burst of bursts) {
      const oldTimer = brawlComicTimersRef.current.get(burst.key);
      if (oldTimer !== undefined) window.clearTimeout(oldTimer);
      const timer = window.setTimeout(() => {
        brawlComicTimersRef.current.delete(burst.key);
        setBrawlComicBursts((current) => {
          if (current[burst.key]?.id !== burst.id) return current;
          const next = { ...current };
          delete next[burst.key];
          return next;
        });
      }, 900);
      brawlComicTimersRef.current.set(burst.key, timer);
    }
  }, [brawlMode, layout.stage?.team]);

  useEffect(() => () => {
    for (const timer of brawlComicTimersRef.current.values()) window.clearTimeout(timer);
    brawlComicTimersRef.current.clear();
  }, []);

  const brawlTargets = (() => {
    if (!brawlMode) return [];
    const byId = new Map<string, { id: string; name: string; hp?: number; maxHp?: number }>();
    for (const action of layout.actions) {
      if (!action.targetId || byId.has(action.targetId)) continue;
      byId.set(action.targetId, {
        id: action.targetId,
        name: action.targetName ?? action.targetId,
        hp: action.targetHp,
        maxHp: action.targetMaxHp,
      });
    }
    return [...byId.values()];
  })();
  const autoBrawlTarget = brawlTargets.length <= 1 ? brawlTargets[0]?.id ?? null : null;
  const activeBrawlTarget = brawlTargets.length > 1 && selectedBrawlTarget && brawlTargets.some((target) => target.id === selectedBrawlTarget)
    ? selectedBrawlTarget
    : autoBrawlTarget;
  const brawlTargetStage = brawlMode && brawlTargets.length > 1 && activeBrawlTarget === null;
  const brawlSelectedTarget = activeBrawlTarget
    ? brawlTargets.find((target) => target.id === activeBrawlTarget) ?? null
    : null;
  const displayedActions = brawlMode
    ? brawlTargetStage
      ? []
      : layout.actions
          .filter((action) => !activeBrawlTarget || !action.targetId || action.targetId === activeBrawlTarget)
          .map((action, index) => {
            const targetSuffix = action.targetName ? ` → ${action.targetName}` : '';
            const label = targetSuffix && action.label.endsWith(targetSuffix)
              ? action.label.slice(0, -targetSuffix.length)
              : action.label;
            return { ...action, label, shortcut: String.fromCharCode(65 + index) };
          })
    : layout.actions;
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
          {node.presentation === 'brawl' ? (
            <BrawlLog
              log={layout.log}
              dice={layout.dice}
              actionKey={layout.stage?.animationKey}
              assetBase={assetBase}
              assetVersion={assetVersion}
            />
          ) : (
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
          {layout.chance && !(node.presentation === 'brawl' && layout.dice) && (
            <div className="generic-activity-chance">
              {layout.chance.label} · {Math.round(layout.chance.chance * 100)}%
              {layout.chance.result && ` · ${layout.chance.result === 'success' ? 'УСПЕХ' : 'ПРОВАЛ'}`}
            </div>
          )}
          {layout.stopChance && !breathMode && (
            <StopChanceBar ringMode={layout.stage?.kind === 'bite' || layout.stage?.kind === 'fight'} />
          )}
          {!phoneMode && brawlTargetStage && (
            <div className="brawl-target-stage">
              <div className="brawl-target-hint">1. Кого атакуем?</div>
              <div className="choices combat-choices">
                {brawlTargets.map((target, index) => {
                  const shortcut = String.fromCharCode(65 + index);
                  const hp = target.hp !== undefined && target.maxHp !== undefined
                    ? ` · ♥ ${target.hp}/${target.maxHp}`
                    : '';
                  return (
                    <button
                      key={target.id}
                      type="button"
                      className="choice"
                      data-shortcut={shortcut}
                      onClick={() => setSelectedBrawlTarget(target.id)}
                    >
                      {shortcut}. {target.name}{hp}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {!phoneMode && !brawlTargetStage && (
            <>
              {brawlMode && brawlTargets.length > 1 && brawlSelectedTarget && (
                <div className="brawl-target-bar">
                  <button
                    type="button"
                    className="brawl-target-back"
                    onClick={() => setSelectedBrawlTarget(null)}
                  >
                    ← Другая цель
                  </button>
                  <span>2. Действие · цель: {brawlSelectedTarget.name}</span>
                </div>
              )}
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
            </>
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
            <div className="brawl-team-stage" data-enemies={(layout.stage.team.enemies ?? []).length}>
              <div className="brawl-team-side is-party" data-count={(layout.stage.team.party ?? []).length}>
                {(layout.stage.team.party ?? []).map((actor, index) => {
                  const actorKey = `party:${index}:${actor.label ?? ''}`;
                  const burst = brawlComicBursts[actorKey];
                  return (
                    <div className="brawl-team-fighter" data-visual={actor.state} key={`party-${actor.label ?? index}-${actor.animationKey ?? 'a'}`}>
                      <SpriteView asset={actor.actionAsset ?? actor.asset} frames={actor.frames} state={actor.actionState ?? actor.state ?? 'passive'} fps={actor.actionFps ?? actor.fps ?? 7} assetBase={assetBase} assetVersion={assetVersion} loop={actor.actionState ? false : actor.loop !== false} mirror={actor.mirror === true} crossfadeMs={actor.crossfadeMs ?? 0} desync={actor.desync === true} desyncKey={actorKey} loopPauseMs={actor.loopPauseMs ?? 0} />
                      {burst && <BrawlComicBurst key={burst.id} kind={burst.kind} text={burst.text} sound={burst.sound} />}
                      {actor.label && <div className="attrition-stage-label">{actor.label}</div>}
                      {actor.hp !== undefined && actor.maxHp !== undefined && (
                        <div className="brawl-team-hp" aria-label={`Жизни: ${actor.hp} из ${actor.maxHp}`}>
                          ♥ {actor.hp}/{actor.maxHp}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="brawl-team-side is-enemies" data-count={(layout.stage.team.enemies ?? []).length}>
                {(layout.stage.team.enemies ?? []).map((actor, index) => {
                  const actorKey = `enemies:${index}:${actor.label ?? ''}`;
                  const burst = brawlComicBursts[actorKey];
                  return (
                    <div className="brawl-team-fighter" data-visual={actor.state} key={`enemy-${actor.label ?? index}-${actor.animationKey ?? 'a'}`}>
                      <SpriteView asset={actor.actionAsset ?? actor.asset} frames={actor.frames} state={actor.actionState ?? actor.state ?? 'passive'} fps={actor.actionFps ?? actor.fps ?? 7} assetBase={assetBase} assetVersion={assetVersion} loop={actor.actionState ? false : actor.loop !== false} mirror={actor.mirror === true} crossfadeMs={actor.crossfadeMs ?? 0} desync={actor.desync === true} desyncKey={actorKey} loopPauseMs={actor.loopPauseMs ?? 0} />
                      {burst && <BrawlComicBurst key={burst.id} kind={burst.kind} text={burst.text} sound={burst.sound} />}
                      {actor.label && <div className="attrition-stage-label">{actor.label}</div>}
                      {actor.hp !== undefined && actor.maxHp !== undefined && (
                        <div className="brawl-team-hp" aria-label={`Жизни: ${actor.hp} из ${actor.maxHp}`}>
                          ♥ {actor.hp}/{actor.maxHp}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : layout.stage?.showPrimary !== false && (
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
          )}
          {!layout.stage?.team && layout.stage?.secondary && (
            <div className="attrition-secondary">
              <SpriteView key={`secondary-${layout.stage.secondary.animationKey ?? 'default'}`} asset={layout.stage.secondary.asset} frames={layout.stage.secondary.frames} state={layout.stage.secondary.state ?? 'passive'} fps={layout.stage.secondary.fps ?? 7} assetBase={assetBase} assetVersion={assetVersion} loop={layout.stage.secondary.loop !== false} mirror={layout.stage.secondary.mirror === true} crossfadeMs={layout.stage.secondary.crossfadeMs ?? 0} />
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
