import type { BrawlState } from './types';
import type { CoreActivityAction, CoreActivityLayout, CoreViewModel, CoreViewNode } from '../../view';
import {
  abilityById,
  availableItemIds,
  itemDefinitions,
  itemNeedsTarget,
  itemShortTitle,
  percent,
} from './config';
import {
  currentParticipant,
  getText,
  livingParticipants,
  participantById,
  statusTitles,
} from './state';
import { formatText } from './text';

function buildActions(state: BrawlState): CoreActivityAction[] {
  if (state.finish || state.done || state.pause) return [];
  const actor = currentParticipant(state);
  if (!actor || actor.side !== 'party' || actor.hp <= 0) return [];
  const text = getText(state.config);
  const targets = livingParticipants(state, 'enemies');
  const actions: CoreActivityAction[] = [];

  for (const abilityId of actor.abilities) {
    const ability = abilityById(state.config, abilityId);
    if (!ability) continue;
    for (const target of targets) {
      actions.push({
        id: `ability-${abilityId}-${target.id}`,
        label: targets.length === 1
          ? formatText(text, 'abilityAction', { ability: ability.title, damage: ability.damage })
          : formatText(text, 'abilityTarget', { ability: ability.title, damage: ability.damage, target: target.name }),
        action: `ability|${abilityId}|${target.id}`,
        tone: 'primary',
      });
    }
  }

  if (state.config.allowItems === true && !state.itemUsed) {
    const allowed = new Set(availableItemIds(state.config));
    for (const item of itemDefinitions(state.config)) {
      const count = state.items[item.id] ?? 0;
      if (count <= 0 || !allowed.has(item.id)) continue;
      const needsTarget = itemNeedsTarget(state.config, item);
      if (needsTarget) {
        for (const target of targets) {
          actions.push({
            id: `item-${item.id}-${target.id}`,
            label: `${formatText(text, 'itemAction', { item: itemShortTitle(item), count })}${targets.length > 1 ? ` → ${target.name}` : ''}`,
            action: `item|${item.id}|${target.id}`,
            tone: 'secondary',
          });
        }
      } else {
        actions.push({
          id: `item-${item.id}`,
          label: formatText(text, 'itemAction', { item: itemShortTitle(item), count }),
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
  const deathFps = state.config.animationFps ?? 8;
  const fpsFor = (visual: BrawlState['participants'][number]['visual']) => (
    visual === 'passive' ? idleFps : visual === 'death' ? deathFps : attackFps
  );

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
      title: primary?.name ?? text.title,
      detail: actor ? formatText(text, 'turnStart', { actor: actor.name }) : text.title,
      asset: primary?.sprite,
      state: primary?.visual ?? 'passive',
      loop: (primary?.visual ?? 'passive') === 'passive',
      fps: fpsFor(primary?.visual ?? 'passive'),
      animationKey: state.actionSeq,
      mirror: false,
      glyph: '⚔',
      label: primary?.name,
      ...(secondary?.sprite
        ? {
            secondary: {
              asset: secondary.sprite,
              state: secondary.visual,
              loop: secondary.visual === 'passive',
              fps: fpsFor(secondary.visual),
              animationKey: state.actionSeq,
              mirror: true,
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
          animationKey: state.actionSeq,
          label: participant.name,
          mirror: false,
        })),
        enemies: state.participants.filter((participant) => participant.side === 'enemies').map((participant) => ({
          asset: participant.sprite,
          state: participant.visual,
          loop: participant.visual === 'passive',
          fps: fpsFor(participant.visual),
          animationKey: state.actionSeq,
          label: participant.name,
          mirror: true,
        })),
      },
    },
    actions: buildActions(state),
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
  if (state.finish) {
    body.push({
      type: 'auto',
      action: 'finish',
      delayMs: Math.max(0, state.config.finishDelayMs ?? 0),
    });
  } else if (state.pause === 'action') {
    body.push({
      type: 'auto',
      action: 'continue',
      delayMs: Math.max(0, state.config.actionDelayMs ?? 2900),
    });
  }
  return {
    presentation: 'brawl',
    title: text.title,
    body,
  };
}
