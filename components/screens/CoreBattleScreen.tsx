'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  createBuiltinRegistry,
  createSession,
  dispatch,
  type CoreEffect,
  type CoreSession,
  type CoreViewModel,
} from '@/lib/core';
import type { LoadedCoreGame } from '@/lib/games-core';
import { CoreView } from '@/components/platform/CoreView';
import { MusicEffect } from '@/components/platform/MusicEffect';
import { VitalHud } from '@/components/platform/VitalHud';

type BattlePhase = 'select' | 'scenes' | 'effects' | 'battle' | 'result';
type Outcome = 'victory' | 'defeat';

type EnemyOption = {
  id: string;
  label: string;
  detail: string;
  scenes: string[];
};

type EffectOption = {
  scene: string;
  kind: 'browning' | 'grenade';
  optional: boolean;
  formula: string;
  enemy: string;
  count: number;
};

const registry = createBuiltinRegistry();

function enemyKind(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('конг')) return 'kong';
  if (lower.includes('юрр')) return 'yurr';
  if (lower.includes('собак')) return 'dogs';
  if (lower.includes('крыс')) return 'rats';
  if (lower.includes('с оружием') || lower.includes('топор')) return 'armed';
  if (lower.includes('зомби')) return 'zombie';
  return lower;
}

function sceneActivity(scene: Record<string, unknown>): Record<string, unknown> | undefined {
  return scene.activity as Record<string, unknown> | undefined;
}

function activityConfig(scene: Record<string, unknown>): Record<string, unknown> {
  const activity = sceneActivity(scene);
  return (activity?.config ?? {}) as Record<string, unknown>;
}

function enemyName(scene: Record<string, unknown>): string {
  const enemy = activityConfig(scene).enemy as { name?: string } | undefined;
  return enemy?.name ?? '';
}

function enemyCount(scene: Record<string, unknown>): number {
  const enemy = activityConfig(scene).enemy as { count?: number } | undefined;
  return Math.max(1, Number(enemy?.count ?? 1));
}

function enemyOptions(core: LoadedCoreGame): EnemyOption[] {
  const groups = new Map<string, { label: string; scenes: string[] }>();
  for (const [id, raw] of Object.entries(core.story.scenes)) {
    const scene = raw as unknown as Record<string, unknown>;
    const activity = sceneActivity(scene);
    if (activity?.type !== 'zombie-combat') continue;
    if ((activity.config as Record<string, unknown> | undefined)?.prebattleOnly === true) continue;
    const name = enemyName(scene) || 'ПРОТИВНИК';
    const kind = enemyKind(name);
    const group = groups.get(kind) ?? { label: name.toUpperCase(), scenes: [] };
    group.scenes.push(id);
    groups.set(kind, group);
  }
  return [...groups.entries()]
    .map(([id, group]) => ({
      id,
      label: group.label,
      detail: `${group.scenes.length} боевых сцен`,
      scenes: group.scenes.sort((a, b) => Number(a) - Number(b)),
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'ru'));
}

function effectOptions(core: LoadedCoreGame): EffectOption[] {
  return Object.entries(core.story.scenes)
    .flatMap(([sceneId, raw]) => {
      const scene = raw as unknown as Record<string, unknown>;
      const activity = sceneActivity(scene);
      if (!activity) return [];
      const preActions = (activity.preActions ?? []) as Array<Record<string, unknown>>;
      const pre = preActions.find((item) => {
        const preConfig = item.config as Record<string, unknown> | undefined;
        return item.type === 'zombie-combat' && preConfig?.prebattleOnly === true;
      });
      const activityConfig = activity.config as Record<string, unknown> | undefined;
      const config = ((pre?.config as Record<string, unknown> | undefined)?.prebattle
        ?? (activity.type === 'zombie-combat' && activityConfig?.prebattleOnly === true ? activityConfig.prebattle : undefined)) as Record<string, unknown> | undefined;
      if (!config) return [];
      const kind = config.preDamageKind;
      if (kind !== 'browning' && kind !== 'grenade') return [];
      return [{
        scene: sceneId,
        kind,
        optional: config.preDamageOptional === true,
        formula: String(config.preDamage ?? '—'),
        enemy: String(config.enemyName ?? 'Противник'),
        count: Math.max(1, Number(config.enemyCount ?? 1)),
      } satisfies EffectOption];
    })
    .sort((a, b) => Number(a.scene) - Number(b.scene));
}


function battleEffects(core: LoadedCoreGame): CoreEffect[] {
  const effects: CoreEffect[] = [
    { type: 'set_counter', id: 'stamina', value: Number(core.story.stats?.stamina?.max ?? 32) },
    { type: 'set_counter', id: 'zombiesKilled', value: 0 },
  ];
  for (const [id, item] of Object.entries(core.story.items ?? {})) {
    if (item.damage) effects.push({ type: 'add_item', id, count: 1 });
  }
  for (const id of ['ammo', 'shotgun_ammo']) {
    if (core.story.items?.[id]) effects.push({ type: 'set_item', id, count: 99 });
  }
  if (core.story.items?.medkit) effects.push({ type: 'add_item', id: 'medkit', count: 1 });
  if (core.story.items?.grenade) effects.push({ type: 'add_item', id: 'grenade', count: 1 });
  return effects;
}

export default function CoreBattleScreen({
  core,
  onExit,
}: {
  core: LoadedCoreGame;
  onExit: () => void;
}) {
  const options = useMemo(() => enemyOptions(core), [core]);
  const effects = useMemo(() => effectOptions(core), [core]);
  const [phase, setPhase] = useState<BattlePhase>('select');
  const [session, setSession] = useState<CoreSession | null>(null);
  const [selectedScene, setSelectedScene] = useState<string | null>(null);
  const [pendingEnemy, setPendingEnemy] = useState<EnemyOption | null>(null);
  const [selectedLabel, setSelectedLabel] = useState('');
  const [outcome, setOutcome] = useState<Outcome>('victory');
  const [lastVictory, setLastVictory] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const startScene = (sceneId: string, label: string) => {
    let next = createSession(core.story, Date.now(), registry);
    next = dispatch(next, { type: 'effects', effects: battleEffects(core) });
    next = dispatch(next, { type: 'goto', scene: sceneId });
    next = dispatch(next, { type: 'activity.start' });
    setSession(next);
    setSelectedScene(sceneId);
    setSelectedLabel(label);
    setLastVictory(false);
    setAttempt((value) => value + 1);
    setPhase('battle');
  };

  const chooseEnemy = (option: EnemyOption) => {
    setPendingEnemy(option);
    setPhase('scenes');
  };

  const sceneTitle = (id: string): string => {
    const title = core.story.scenes[id]?.title ?? `Параграф ${id}`;
    const count = enemyCount(core.story.scenes[id] as unknown as Record<string, unknown>);
    const activity = sceneActivity(core.story.scenes[id] as unknown as Record<string, unknown>);
    const hasPrebattle = Boolean(
      (activity?.preActions as Array<Record<string, unknown>> | undefined)?.some((pre) => pre.type === 'zombie-combat' && (pre.config as Record<string, unknown> | undefined)?.prebattleOnly) ||
      (activity?.type === 'zombie-combat' && (activity?.config as Record<string, unknown> | undefined)?.prebattleOnly),
    );
    return `§${id} · ${title} · ${count}${hasPrebattle ? ' · ПРЕДБОЙ' : ''}`;
  };

  const chooseEffect = (option: EffectOption) => {
    startScene(option.scene, `${option.enemy.toUpperCase()} · ${option.kind === 'browning' ? 'БРАУНИНГ' : 'ГРАНАТА'}`);
  };

  const sendAction = (action: string) => {
    setSession((current) => current ? dispatch(current, { type: 'activity.event', event: { type: action } }) : current);
  };

  useEffect(() => {
    if (phase !== 'battle' || !session || session.state.activity) return;
    const lost = session.state.status !== 'active' || session.state.scene === '__death';
    setOutcome(lost ? 'defeat' : 'victory');
    setLastVictory(!lost);
    setPhase('result');
  }, [phase, session]);

  const activity = session?.state.activity;
  const plugin = activity ? registry.get(activity.pluginId) : undefined;
  const view = useMemo(
    () => (plugin?.view && activity ? plugin.view(activity.state) : null) as CoreViewModel | null,
    [activity, plugin],
  );
  const scene = session ? core.story.scenes[session.state.scene] : undefined;
  const combatState = activity?.state as { stamina?: number; maxStamina?: number } | undefined;

  return (
    <div className="battle-screen core-battle-screen">
      <MusicEffect
        src={scene?.music ? `${core.assetBase}${scene.music.replace(/^\//, '')}` : undefined}
        tracks={scene?.musicTracks?.map((track) => `${core.assetBase}${track.replace(/^\//, '')}`)}
      />
      <div className="battle-topbar">
        <span className="battle-title">БОЕВОЙ РЕЖИМ · {core.title.toUpperCase()}</span>
        <div className="battle-top-right">
          {combatState?.stamina !== undefined && (
            <span className="battle-vital">
              <VitalHud
                title="Выносливость"
                value={combatState.stamina}
                max={combatState.maxStamina}
                icon="heart"
              />
            </span>
          )}
        </div>
      </div>

      {phase === 'select' && (
        <div className="battle-select">
          <div className="battle-kicker">{lastVictory ? 'ПРОТИВНИК ПОБЕЖДЁН' : 'ПЕРЕД БОЕМ'}</div>
          <h2 className="battle-select-title">ВЫБЕРИ ПРОТИВНИКА</h2>
          <div className="choices battle-select-choices">
            {options.map((option, index) => (
              <button
                key={option.id}
                type="button"
                className={`choice${index === 0 ? ' selected' : ''}`}
                disabled={option.scenes.length === 0}
                onClick={() => chooseEnemy(option)}
                title={option.detail}
              >
                {index + 1}. {option.label} · {option.scenes.length}
              </button>
            ))}
          </div>
          {effects.length > 0 && (
            <button type="button" className="battle-effects-toggle" onClick={() => setPhase('effects')}>
              ЭФФЕКТЫ ПРЕДБОЯ · {effects.length}
            </button>
          )}
          <div className="battle-select-note">
            Выносливость {core.story.stats?.stamina?.max ?? 32}. Все оружие и боеприпасы доступны.
          </div>
        </div>
      )}

      {phase === 'scenes' && pendingEnemy && (
        <div className="battle-select battle-effects-select">
          <div className="battle-kicker">ТОЧНАЯ СЦЕНА</div>
          <h2 className="battle-select-title">{pendingEnemy.label}</h2>
          <div className="choices battle-effect-choices">
            {pendingEnemy.scenes.map((sceneId, index) => (
              <button
                key={sceneId}
                type="button"
                className={`choice${index === 0 ? ' selected' : ''}`}
                onClick={() => startScene(sceneId, `${pendingEnemy.label} · §${sceneId}`)}
              >
                {sceneTitle(sceneId)}
              </button>
            ))}
          </div>
          <button type="button" className="battle-effects-back" onClick={() => setPhase('select')}>
            НАЗАД К ВЫБОРУ ПРОТИВНИКА
          </button>
        </div>
      )}

      {phase === 'effects' && (
        <div className="battle-select battle-effects-select">
          <div className="battle-kicker">ОТЛАДКА ПРЕДБОЕВЫХ ЭФФЕКТОВ</div>
          <h2 className="battle-select-title">ВЫБЕРИ СЦЕНУ</h2>
          <div className="choices battle-effect-choices">
            {effects.map((option, index) => (
              <button
                key={option.scene}
                type="button"
                className={`choice${index === 0 ? ' selected' : ''}`}
                onClick={() => chooseEffect(option)}
              >
                {index + 1}. §{option.scene} · {option.kind === 'browning' ? 'БРАУНИНГ' : 'ГРАНАТА'}
                {option.optional ? ' · ВЫБОР' : ' · АВТО'} · {option.formula} · {option.enemy} × {option.count}
              </button>
            ))}
          </div>
          <button type="button" className="battle-effects-back" onClick={() => setPhase('select')}>
            НАЗАД К ВЫБОРУ ПРОТИВНИКА
          </button>
          <div className="battle-select-note">
            Предбоевая сцена запускается режимом prebattle плагина `zombie-combat`.
          </div>
        </div>
      )}

      {phase === 'battle' && activity && view && (
        <div className="battle-room core-battle-room">
          <div className="battle-room-head">
            <span>{selectedLabel || 'БОЙ'}</span>
            <span>{(activity.config as Record<string, unknown> | undefined)?.prebattleOnly ? 'ПЕРЕД БОЕМ' : 'СРАЖЕНИЕ'}</span>
          </div>
          {scene?.image && (
            <figure className="battle-room-image">
              <img src={`${core.assetBase}${scene.image.replace(/^\//, '')}`} alt="" draggable={false} />
            </figure>
          )}
          <CoreView key={`${selectedScene}:${attempt}`} model={view} onAction={sendAction} assetBase={core.assetBase} />
        </div>
      )}

      {phase === 'battle' && (!activity || !view) && (
        <div className="battle-error">БОЕВАЯ АКТИВНОСТЬ НЕ ЗАПУСТИЛАСЬ</div>
      )}

      {phase === 'result' && (
        <div className="battle-select">
          <div className="battle-kicker">ИТОГ БОЯ</div>
          <h2 className={`battle-select-title ${outcome === 'victory' ? 'battle-victory' : 'battle-defeat'}`}>
            {outcome === 'victory' ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}
          </h2>
          <div className="battle-select-note">{selectedLabel}</div>
          <div className="choices">
            <button type="button" className="choice" onClick={() => selectedScene && startScene(selectedScene, selectedLabel)}>
              1. ПОВТОРИТЬ БОЙ
            </button>
            <button type="button" className="choice" onClick={() => { setSession(null); setPhase('select'); }}>
              2. ВЫБРАТЬ ДРУГОГО ПРОТИВНИКА
            </button>
            <button type="button" className="choice" onClick={onExit}>3. ВЫЙТИ</button>
          </div>
        </div>
      )}
    </div>
  );
}
