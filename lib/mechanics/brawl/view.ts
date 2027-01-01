import type { BrawlState } from './types';
import type { CoreActivityAction, CoreActivityLayout, CoreViewModel, CoreViewNode } from '../../core/view';
import {
  abilityById,
  availableItemIds,
  coinChance,
  debuffTitle,
  itemDefinitions,
  itemNeedsTarget,
  itemShortTitle,
  percent,
} from './config';
import {
  currentParticipant,
  getText,
  isPlayerControlled,
  livingParticipants,
  participantById,
  statusTitles,
} from './state';
import { formatText } from './text';

function buildActions(state: BrawlState): CoreActivityAction[] {
  if (state.finish || state.done || state.pause) return [];
  const actor = currentParticipant(state);
  if (!actor || !isPlayerControlled(actor) || actor.hp <= 0) return [];
  const text = getText(state.config);
  const targets = livingParticipants(state, 'enemies');
  const actions: CoreActivityAction[] = [];

  for (const abilityId of actor.abilities) {
    const ability = abilityById(state.config, abilityId);
    if (!ability) continue;
    const area = ability.area === true;
    const coins = ability.coins ?? 3;
    const need = ability.need ?? Math.min(2, coins);
    const chance = area ? 50 : percent(coinChance(coins, need));
    const detail = area
      ? formatText(
          text,
          ability.debuff ? 'abilityDetailAreaDebuff' : 'abilityDetailArea',
          {
            damage: ability.damage,
            ...(ability.debuff ? { debuff: debuffTitle(state.config, ability.debuff) } : {}),
          },
        )
      : formatText(
          text,
          ability.debuff ? 'abilityDetailDebuff' : 'abilityDetail',
          {
            damage: ability.damage,
            chance,
            ...(ability.debuff ? { debuff: debuffTitle(state.config, ability.debuff) } : {}),
          },
        );
    if (area) {
      actions.push({
        id: `ability-${abilityId}-all`,
        label: formatText(text, 'abilityActionArea', { ability: ability.title, damage: ability.damage }),
        action: `ability|${abilityId}`,
        tone: 'primary',
        detail,
        ...(targets.length > 1
          ? {
              targetId: '__all__',
              targetName: formatText(text, 'allTargets'),
            }
          : {}),
      });
      continue;
    }
    for (const target of targets) {
      actions.push({
        id: `ability-${abilityId}-${target.id}`,
        label: targets.length === 1
          ? formatText(text, 'abilityAction', { ability: ability.title, damage: ability.damage })
          : formatText(text, 'abilityTarget', { ability: ability.title, damage: ability.damage, target: target.name }),
        action: `ability|${abilityId}|${target.id}`,
        tone: 'primary',
        detail,
        targetId: target.id,
        targetName: target.name,
        targetHp: target.hp,
        targetMaxHp: target.maxHp,
      });
    }
  }

  if (state.config.allowItems === true && !state.itemUsed) {
    const allowed = new Set(availableItemIds(state.config));
    for (const item of itemDefinitions(state.config)) {
      const count = state.items[item.id] ?? 0;
      const charges = item.chargesPerBattle !== undefined
        ? (state.itemCharges?.[item.id] ?? item.chargesPerBattle)
        : count;
      const availableCount = Math.min(count, charges);
      if (availableCount <= 0 || !allowed.has(item.id)) continue;
      if (item.kind === 'heal' && actor.hp >= actor.maxHp) continue;
      const countForLabel = availableCount;
      const needsTarget = itemNeedsTarget(state.config, item);
      if (needsTarget) {
        for (const target of targets) {
          actions.push({
            id: `item-${item.id}-${target.id}`,
            label: `${formatText(text, 'itemAction', { item: itemShortTitle(item), count: countForLabel })}${targets.length > 1 ? ` → ${target.name}` : ''}`,
            action: `item|${item.id}|${target.id}`,
            tone: 'secondary',
            targetId: target.id,
            targetName: target.name,
            targetHp: target.hp,
            targetMaxHp: target.maxHp,
          });
        }
      } else {
        actions.push({
          id: `item-${item.id}`,
          label: formatText(text, 'itemAction', { item: itemShortTitle(item), count: countForLabel }),
          action: `item|${item.id}`,
          tone: 'secondary',
        });
      }
    }
  }

  return actions.map((action, index) => ({
    ...action,
    shortcut: String.fromCharCode(65 + index),
  }));
}

function buildLayout(state: BrawlState): CoreActivityLayout {
  const text = getText(state.config);
  const actor = currentParticipant(state);
  const lastActor = participantById(state, state.lastActorId);
  const lastTarget = participantById(state, state.lastTargetId);
  const enemies = livingParticipants(state, 'enemies');
  const party = livingParticipants(state, 'party');
  // Слева всегда игрок, справа — противник.
  const primary = lastActor?.side === 'party'
    ? lastActor
    : lastTarget?.side === 'party'
      ? lastTarget
      : party[0] ?? state.participants.find((participant) => participant.side === 'party');
  const secondary = lastTarget?.side === 'enemies'
    ? lastTarget
    : lastActor?.side === 'enemies'
      ? lastActor
      : enemies[0] ?? state.participants.find((participant) => participant.side === 'enemies');
  const idleFps = state.config.idleFps ?? 1.5;
  const attackFps = state.config.actionFps ?? 1.5;
  const reactionFps = state.config.reactionFps ?? attackFps;
  const deathFps = state.config.animationFps ?? 8;
  const crossfadeFor = (visual: BrawlState['participants'][number]['visual']) => (
    visual === 'passive' ? 140 : visual === 'attack' ? 60 : visual === 'death' ? 40 : 70
  );
  const fpsFor = (visual: BrawlState['participants'][number]['visual']) => (
    visual === 'passive'
      ? idleFps
      : visual === 'death'
        ? deathFps
        : visual === 'block' || visual === 'hurt'
          ? reactionFps
          : attackFps
  );

  const actionFields = (participant: BrawlState['participants'][number] | undefined) => {
    if (!participant) return {};
    if (state.pause === 'bleed' && actor?.id === participant.id) {
      return { actionSound: 'bleed' };
    }
    const actionPack = state.config.characters?.[participant.characterId]?.actionPack
      ?? state.config.actionPack;
    if (!actionPack) return {};
    if (state.pause === 'item' && state.itemAnimation?.actorId === participant.id) {
      return {
        actionAsset: actionPack,
        actionState: state.itemAnimation.animation,
        actionSound: state.itemAnimation.animation,
        actionFps: attackFps,
      };
    }
    const pending = state.pending;
    if (pending && pending.actorId === participant.id && pending.animation && participant.visual === 'attack') {
      return {
        actionAsset: actionPack,
        actionState: pending.animation,
        actionSound: pending.sound ?? pending.animation,
        actionFps: attackFps,
      };
    }
    return {};
  };

  const status: CoreActivityLayout['status'] = [
    { label: text.round, value: state.round },
    {
      label: `${text.turn}: ${actor?.name ?? '—'}`,
      value: Math.min(state.order.length, state.turnIndex + 1),
      max: Math.max(1, state.order.length),
    },
    ...state.participants.map((participant) => {
      const titles = statusTitles(participant.statuses, text, state.config.debuffs);
      const isActor = actor?.id === participant.id && !state.finish;
      return {
        label: `${isActor ? '▶ ' : ''}${participant.name}${titles.length > 0 ? ` [${titles.join(', ')}]` : ''}`,
        value: Math.max(0, participant.hp),
        max: participant.maxHp,
        tone: participant.hp <= 0
          ? 'muted' as const
          : participant.hp <= 1
            ? 'danger' as const
            : 'normal' as const,
      };
    }),
  ];

  return {
    status,
    log: state.log,
    stage: {
      kind: 'brawl',
      ...(state.config.background ? { background: state.config.background } : {}),
      title: primary?.name ?? text.title,
      detail: actor ? formatText(text, 'turnStart', { actor: actor.name }) : text.title,
      asset: primary?.sprite,
      state: primary?.visual ?? 'passive',
      loop: (primary?.visual ?? 'passive') === 'passive',
      fps: fpsFor(primary?.visual ?? 'passive'),
      animationKey: primary && primary.hp <= 0 ? `dead-${primary.id}` : state.actionSeq,
      mirror: false,
      crossfadeMs: crossfadeFor(primary?.visual ?? 'passive'),
      glyph: '⚔',
      label: primary?.name,
      ...(secondary?.sprite
        ? {
            secondary: {
              asset: secondary.sprite,
              state: secondary.visual,
              loop: secondary.visual === 'passive',
              fps: fpsFor(secondary.visual),
              animationKey: secondary.hp <= 0 ? `dead-${secondary.id}` : state.actionSeq,
              mirror: true,
              crossfadeMs: crossfadeFor(secondary.visual),
              label: secondary.name,
            },
          }
        : {}),
      team: {
        party: state.participants.filter((participant) => participant.side === 'party').map((participant) => ({
          asset: participant.sprite,
          state: participant.visual,
          loop: participant.visual === 'passive',
          fps: fpsFor(participant.visual),
          animationKey: participant.hp <= 0 ? `dead-${participant.id}` : state.actionSeq,
          label: participant.name,
          hp: Math.max(0, participant.hp),
          maxHp: participant.maxHp,
          mirror: false,
          crossfadeMs: crossfadeFor(participant.visual),
          desync: participant.visual === 'passive',
          loopPauseMs: participant.visual === 'passive' ? 700 : 0,
          ...actionFields(participant),
        })),
        enemies: state.participants.filter((participant) => participant.side === 'enemies').map((participant) => ({
          asset: participant.sprite,
          state: participant.visual,
          loop: participant.visual === 'passive',
          fps: fpsFor(participant.visual),
          animationKey: participant.hp <= 0 ? `dead-${participant.id}` : state.actionSeq,
          label: participant.name,
          hp: Math.max(0, participant.hp),
          maxHp: participant.maxHp,
          mirror: true,
          crossfadeMs: crossfadeFor(participant.visual),
          desync: participant.visual === 'passive',
          loopPauseMs: participant.visual === 'passive' ? 700 : 0,
          ...actionFields(participant),
        })),
      },
    },
    actions: buildActions(state),
    ...(state.pause === 'roll' && state.lastCheck && state.lastCheck.faces.length > 0
      ? {
          dice: {
            faces: state.lastCheck.faces.map((face) => (face === text.headsWord ? 1 : 2)),
            total: state.lastCheck.heads,
            formula: `${state.lastCheck.coins}d2`,
            label: state.lastCheck.label,
            actor: lastActor?.side === 'enemies'
              ? 'enemy' as const
              : lastActor && isPlayerControlled(lastActor)
                ? 'player' as const
                : 'ally' as const,
            name: lastActor?.name,
          },
        }
      : {}),
    ...(state.lastCheck
      ? {
          chance: {
            label: formatText(text, 'chanceLabel', {
              label: state.lastCheck.label,
              chance: percent(state.lastCheck.chance),
            }),
            chance: state.lastCheck.chance,
            result: state.lastCheck.success ? 'success' as const : 'failure' as const,
          },
        }
      : {}),
  };
}

export function buildViewModel(state: BrawlState): CoreViewModel {
  const text = getText(state.config);
  const body: CoreViewNode[] = [{ type: 'activity', presentation: 'brawl', layout: buildLayout(state) }];
  const actionDelayMs = Math.max(0, state.config.actionDelayMs ?? 2600);
  const impactDelayMs = Math.round(actionDelayMs * Math.min(1, Math.max(0, state.config.impactRatio ?? 0.7)));
  if (state.finish) {
    body.push({
      type: 'auto',
      action: 'finish',
      delayMs: Math.max(0, state.config.finishDelayMs ?? 0),
    });
  } else if (state.pause === 'bleed') {
    body.push({
      type: 'auto',
      action: 'bleed:done',
      delayMs: actionDelayMs,
    });
  } else if (state.pause === 'item') {
    body.push({
      type: 'auto',
      action: 'item:done',
      delayMs: Math.max(0, state.config.itemDelayMs ?? 2000),
    });
  } else if (state.pause === 'roll') {
    body.push({
      type: 'auto',
      action: 'roll:done',
      delayMs: Math.max(0, state.config.rollDelayMs ?? 2000),
    });
  } else if (state.pause === 'attack') {
    body.push({
      type: 'auto',
      action: 'impact',
      delayMs: impactDelayMs,
    });
  } else if (state.pause === 'action') {
    body.push({
      type: 'auto',
      action: 'continue',
      delayMs: actionDelayMs,
    });
  }
  return {
    presentation: 'brawl',
    title: text.title,
    body,
  };
}
