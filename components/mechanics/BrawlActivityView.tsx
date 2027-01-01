'use client';

import { useEffect, useRef, useState } from 'react';
import type { CoreActivityNode } from '@/lib/core';
import { SpriteView } from '@/components/platform/SpriteView';
import { BrawlLog } from '@/components/platform/BrawlLog';
import { BrawlComicBurst, brawlComicWord, type BrawlComicKind } from '@/components/platform/BrawlComicBurst';
import { GenericActivityView } from '@/components/platform/GenericActivityView';

type Props = {
  node: CoreActivityNode;
  onAction: (action: string) => void;
  assetBase: string;
  assetVersion?: string;
};

export function BrawlActivityView({ node, onAction, assetBase, assetVersion }: Props) {
  const { layout } = node;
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
    const team = layout.stage?.team;
    if (!team) return;
    const nextVisuals = new Map<string, { visual: string; actionState?: string }>();
    const entries: Array<{ key: string; visual: string; seed: string; actionState?: string; actionSound?: string }> = [];
    const sides = [['party', team.party ?? []], ['enemies', team.enemies ?? []]] as const;
    for (const [side, actors] of sides) {
      actors.forEach((actor, index) => {
        const key = `${side}:${index}:${actor.label ?? ''}`;
        const visual = actor.state ?? 'passive';
        const actionState = actor.actionState;
        nextVisuals.set(key, { visual, actionState });
        entries.push({ key, visual, seed: `${key}:${visual}:${actor.animationKey ?? ''}:${actionState ?? ''}`, actionState, actionSound: actor.actionSound });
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
        bursts.push({ key: entry.key, id: brawlComicIdRef.current += 1, text: brawlComicWord(entry.visual, entry.seed, entry.actionSound), kind: entry.visual, ...(entry.actionSound ? { sound: entry.actionSound } : {}) });
      } else if (entry.visual === 'death') {
        bursts.push({ key: entry.key, id: brawlComicIdRef.current += 1, text: brawlComicWord(entry.visual, entry.seed), kind: entry.visual });
      }
    }
    if (targetReaction) {
      for (const entry of entries) {
        if (entry.visual !== 'attack') continue;
        if (previous.get(entry.key)?.visual !== 'attack') continue;
        bursts.push({ key: entry.key, id: brawlComicIdRef.current += 1, text: brawlComicWord('attack', entry.seed, entry.actionSound), kind: 'attack', sound: entry.actionSound });
      }
    }
    for (const entry of entries) {
      if (!entry.actionState || entry.visual !== 'passive') continue;
      if (previous.get(entry.key)?.actionState === entry.actionState) continue;
      bursts.push({ key: entry.key, id: brawlComicIdRef.current += 1, text: brawlComicWord('attack', entry.seed, entry.actionSound ?? entry.actionState), kind: 'attack', sound: entry.actionSound ?? entry.actionState });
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
  }, [layout.stage?.team]);

  useEffect(() => () => {
    for (const timer of brawlComicTimersRef.current.values()) window.clearTimeout(timer);
    brawlComicTimersRef.current.clear();
  }, []);

  const brawlTargets = (() => {
    const byId = new Map<string, { id: string; name: string; hp?: number; maxHp?: number }>();
    for (const action of layout.actions) {
      if (!action.targetId || byId.has(action.targetId)) continue;
      byId.set(action.targetId, { id: action.targetId, name: action.targetName ?? action.targetId, hp: action.targetHp, maxHp: action.targetMaxHp });
    }
    return [...byId.values()];
  })();
  const autoBrawlTarget = brawlTargets.length <= 1 ? brawlTargets[0]?.id ?? null : null;
  const activeBrawlTarget = brawlTargets.length > 1 && selectedBrawlTarget && brawlTargets.some((target) => target.id === selectedBrawlTarget)
    ? selectedBrawlTarget
    : autoBrawlTarget;
  const brawlTargetStage = brawlTargets.length > 1 && activeBrawlTarget === null;
  const brawlSelectedTarget = activeBrawlTarget ? brawlTargets.find((target) => target.id === activeBrawlTarget) ?? null : null;
  const displayedActions = brawlTargetStage
    ? []
    : layout.actions
        .filter((action) => !activeBrawlTarget || !action.targetId || action.targetId === activeBrawlTarget)
        .map((action, index) => {
          const targetSuffix = action.targetName ? ` → ${action.targetName}` : '';
          const label = targetSuffix && action.label.endsWith(targetSuffix) ? action.label.slice(0, -targetSuffix.length) : action.label;
          return { ...action, label, shortcut: String.fromCharCode(65 + index) };
        });

  const beforeActions = brawlTargetStage ? (
    <div className="brawl-target-stage">
      <div className="brawl-target-hint">1. Кого атакуем?</div>
      <div className="choices combat-choices">
        {brawlTargets.map((target, index) => {
          const shortcut = String.fromCharCode(65 + index);
          const hp = target.hp !== undefined && target.maxHp !== undefined ? ` · ♥ ${target.hp}/${target.maxHp}` : '';
          return (
            <button key={target.id} type="button" className="choice" data-shortcut={shortcut} onClick={() => setSelectedBrawlTarget(target.id)}>
              {shortcut}. {target.name}{hp}
            </button>
          );
        })}
      </div>
    </div>
  ) : brawlTargets.length > 1 && brawlSelectedTarget ? (
    <div className="brawl-target-bar">
      <button type="button" className="brawl-target-back" onClick={() => setSelectedBrawlTarget(null)}>← Другая цель</button>
      <span>2. Действие · цель: {brawlSelectedTarget.name}</span>
    </div>
  ) : undefined;

  const team = layout.stage?.team;
  const teamBackground = layout.stage?.background;
  const teamStage = team && ((team.party?.length ?? 0) + (team.enemies?.length ?? 0) > 0) ? (
    <div
      className="brawl-team-stage"
      data-enemies={(team.enemies ?? []).length}
      style={teamBackground ? { backgroundImage: `url(${assetBase}${teamBackground})` } : undefined}
    >
      {([['party', team.party ?? []], ['enemies', team.enemies ?? []]] as const).map(([side, actors]) => (
        <div key={side} className={`brawl-team-side ${side === 'party' ? 'is-party' : 'is-enemies'}`} data-count={actors.length}>
          {actors.map((actor, index) => {
            const actorKey = `${side}:${index}:${actor.label ?? ''}`;
            const burst = brawlComicBursts[actorKey];
            return (
              <div className="brawl-team-fighter" data-visual={actor.state} key={`${side}-${actor.label ?? index}-${actor.animationKey ?? 'a'}`}>
                <SpriteView asset={actor.actionAsset ?? actor.asset} frames={actor.frames} state={actor.actionState ?? actor.state ?? 'passive'} fps={actor.actionFps ?? actor.fps ?? 7} assetBase={assetBase} assetVersion={assetVersion} loop={actor.actionState ? false : actor.loop !== false} mirror={actor.mirror === true} crossfadeMs={actor.crossfadeMs ?? 0} desync={actor.desync === true} desyncKey={actorKey} loopPauseMs={actor.loopPauseMs ?? 0} />
                {burst && <BrawlComicBurst key={burst.id} kind={burst.kind} text={burst.text} sound={burst.sound} />}
                {actor.label && <div className="attrition-stage-label">{actor.label}</div>}
                {actor.hp !== undefined && actor.maxHp !== undefined && (
                  <div className="brawl-team-hp" aria-label={`Жизни: ${actor.hp} из ${actor.maxHp}`}>♥ {actor.hp}/{actor.maxHp}</div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  ) : undefined;

  return (
    <GenericActivityView
      node={node}
      onAction={onAction}
      assetBase={assetBase}
      assetVersion={assetVersion}
      actions={displayedActions}
      beforeActions={beforeActions}
      log={<BrawlLog log={layout.log} dice={layout.dice} actionKey={layout.stage?.animationKey} assetBase={assetBase} assetVersion={assetVersion} />}
      stage={teamStage}
      hideChance={Boolean(layout.dice)}
    />
  );
}
