'use client';

import { focusAndReveal } from '@/lib/focusAndReveal';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { createPortal } from 'react-dom';
import {
  choices,
  currentScene,
  createSession,
  dispatch,
  enterScene,
  type CoreSession,
  type CoreState,
  type CoreStory,
  type CoreViewModel,
} from '@/lib/core';
import { DEV_MODE } from '@/lib/dev/config';
import { createGenericRegistry } from '@/lib/mechanics';
import { applyDevPatch, emptyPatch, type DevStoryPatch } from '@/lib/dev/patch';
import { cloneState } from '@/lib/dev/preview';
import type { DevAsset } from '@/components/dev/DevPanel';
import type { LoadedCoreGame } from '@/lib/games-core';
import { clearCoreSession, loadCoreSession, saveCoreSession } from '@/lib/coreStorage';
import { audio } from '@/lib/audio';
import { SoundtrackMusic } from '@/components/platform/SoundtrackMusic';
import { HeartbeatSound } from '@/components/platform/HeartbeatSound';
import { CoreView } from '@/components/platform/CoreView';
import { HeaderIcon } from '@/components/platform/HeaderIcon';
import { instructionForCore, type CoreInstruction } from '@/lib/coreInstructions';
import { startingRolls } from '@/lib/initialRolls';
import { useTypewriter } from '@/lib/useTypewriter';
import { useBookTheme } from '@/lib/useBookTheme';
import { useWakeLock } from '@/lib/useWakeLock';
import { SceneProps } from '@/components/screens/SceneProp';
import { CoreItemChanges, type CoreItemChange } from '@/components/platform/CoreItemChanges';
import { VitalHud } from '@/components/platform/VitalHud';
import { CoreInitialRoll } from '@/components/platform/CoreInitialRoll';
import { SceneImage } from '@/components/platform/SceneImage';
import { preloadSprite } from '@/components/platform/SpriteView';
import { SceneRoll } from '@/components/platform/SceneRoll';
import { MapView } from '@/components/platform/MapView';
import { DialogueSceneView } from '@/components/platform/DialogueSceneView';
import { DeathEffect } from '@/components/platform/DeathEffect';
import { StateEffect } from '@/components/platform/StateEffect';
import { FIGHTER_WIN_PORTRAITS } from '@/lib/duel/config';
import { DUEL_FIGHT_MUSIC, duelMenuTrackUrls } from '@/lib/duel/soundtrack';
import type { FighterCharacter } from '@/lib/duel/types';

const DevPanel = dynamic(() => import('@/components/dev/DevPanel'), { ssr: false });
const StoryGraphModal = dynamic(() => import('@/components/dev/StoryGraphModal'), { ssr: false });

function formatClock(minutes: number): string {
  const safe = Math.max(0, Math.floor(minutes));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

function joinAssetUrl(base: string, path: string): string {
  if (/^(https?:|data:|\/)/.test(path)) return path;
  const clean = path.replace(/^\//, '');
  // Единое соглашение: base — корень пакета. Если книга передала base с
  // /assets/, а путь уже начинается с assets/ — не дублируем префикс.
  if (/\/assets\/$/.test(base) && clean.startsWith('assets/')) return `${base}${clean.slice('assets/'.length)}`;
  return `${base}${clean}`;
}

function assetUrl(base: string, path: string, version?: string): string {
  const url = joinAssetUrl(base, path);
  if (!version || /^(https?:|data:)/.test(url) || /[?&]v=/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(version)}`;
}

function deathSoundFile(kind: string): string | undefined {
  return kind === 'gunshot'
    ? 'assets/sounds/weapons/pistol.mp3'
    : kind === 'infection' || kind === 'poison' || kind === 'bleed'
      ? 'assets/sounds/effects/infection.mp3'
      : kind === 'explosion'
        ? 'assets/sounds/effects/explosion.mp3'
        : kind === 'fall'
          ? 'assets/sounds/effects/fall.mp3'
          : kind === 'beast'
            ? 'assets/sounds/enemies/dog.mp3'
            : kind === 'vehicle'
              ? 'assets/sounds/effects/head_bunp.mp3'
              : undefined;
}

function stateSoundFile(kind: string): string | undefined {
  return kind === 'gas'
    ? 'assets/sounds/effects/gas.mp3'
    : kind === 'knockout' || kind === 'stun'
      ? 'assets/sounds/effects/head_bunp.mp3'
      : undefined;
}

function deathSoundUrl(base: string, version: string, kind: string): string | undefined {
  const file = deathSoundFile(kind);
  return file ? assetUrl(base, file, version) : undefined;
}

function stateSoundUrl(base: string, version: string, kind: string): string | undefined {
  const file = stateSoundFile(kind);
  return file ? assetUrl(base, file, version) : undefined;
}

const LETTERS = 'АБВГДЕЖЗИКЛМНОПРСТУФХЦЧШЩЭЮЯ';
function letterAt(index: number): string {
  return LETTERS[index] ?? String(index + 1);
}

function CoreEffectIcon({ icon }: { icon?: string }) {
  if (icon === 'concussion') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M12 3a6 6 0 0 0-6 6v1.2c0 1.4.5 2.7 1.4 3.7l1.1 1.1v3h7v-3l1.1-1.1A5.8 5.8 0 0 0 18 10.2V9a6 6 0 0 0-6-6Z" />
        <path d="M8.5 10h7M9 13h6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <path d="M9.5 3.8 8 7.5M14.5 3.8 16 7.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  return <span aria-hidden="true">✦</span>;
}

function renderSceneText(
  text: string,
  options: readonly { id: string; letter?: string }[],
  onChoose: (id: string) => void,
  counters?: Readonly<Record<string, number>>,
  visibleChars?: number,
  interactive = true,
): ReactNode[] {
  const resolved = counters
    ? text.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_, id: string) => String(counters[id] ?? 0))
    : text;
  const visible = visibleChars === undefined ? resolved : resolved.slice(0, Math.max(0, visibleChars));
  const re = /\[([А-ЯЁA-Z])\]/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let index = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(visible))) {
    if (match.index > last) nodes.push(visible.slice(last, match.index));
    const letter = match[1];
    const choice = options.find((item) => item.letter === letter);
    nodes.push(choice && interactive ? (
      <button
        key={`ref-${index}`}
        type="button"
        className="choice-ref"
        data-variant={letter}
        onClick={() => onChoose(choice.id)}
      >
        [{letter}]
      </button>
    ) : (
      <span key={`ref-${index}`} className="choice-ref muted" data-variant={letter}>[{letter}]</span>
    ));
    index += 1;
    last = re.lastIndex;
  }
  if (last < visible.length) nodes.push(visible.slice(last));
  return nodes;
}

export default function CoreGameScreen({
  core,
  onExit,
  onRestart,
  saveProgress = true,
  runOptions,
  resume = true,
  initialAuthors = false,
  endingExitLabel = 'В БИБЛИОТЕКУ',
  instruction: instructionProp,
}: {
  core: LoadedCoreGame;
  onExit: () => void;
  onRestart?: () => void;
  /** Отключить автосохранение и загрузку для тренировочных/сетевых режимов. */
  saveProgress?: boolean;
  /** Загружать существующий сейв при старте; false — начать новую игру. */
  resume?: boolean;
  /** Run-параметры новой игры (сложность/опции) — пишутся в сейв. */
  runOptions?: Record<string, string>;
  /** Открыть экран «Об авторах» (запуск из BookShell). */
  initialAuthors?: boolean;
  /** Подпись кнопки выхода после финала (аркада возвращает в меню выборов). */
  endingExitLabel?: string;
  /** Книжные правила; если не заданы — общая инструкция. */
  instruction?: CoreInstruction;
}) {
  const registry = useMemo(() => createGenericRegistry(core.runtimePlugins), [core.runtimePlugins]);
  const assetVersion = core.assetVersion ?? core.story.revision ?? core.id;
  const bookTheme = core.theme ?? core.story.theme ?? core.id;
  const [hitFlash, setHitFlash] = useState(false);
  const [healFlash, setHealFlash] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [codesOpen, setCodesOpen] = useState(false);
  const [codeNotice, setCodeNotice] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [devActive, setDevActive] = useState(false);
  const [devPatch, setDevPatch] = useState<DevStoryPatch>(() => emptyPatch(core.id));
  const [devStory, setDevStory] = useState<CoreStory>(core.story);
  const [devGraphOpen, setDevGraphOpen] = useState(false);
  const [devAssets, setDevAssets] = useState<DevAsset[]>([]);
  const [devSaveState, setDevSaveState] = useState<'saved' | 'dirty' | 'saving' | 'error'>('saved');
  const [devApplying, setDevApplying] = useState(false);
  const [sceneReplayKey, setSceneReplayKey] = useState(0);
  const devSnapshotRef = useRef<CoreState | null>(null);
  const devSaveTimerRef = useRef<number | null>(null);
  const [dialogueProgress, setDialogueProgress] = useState<{ text: string; done: boolean }>({ text: '', done: false });
  const [zoom, setZoom] = useState(false);
  const [saveWarning, setSaveWarning] = useState(false);
  const [itemChanges, setItemChanges] = useState<CoreItemChange[]>([]);
  const [sceneTransition, setSceneTransition] = useState(false);
  const [dialogueDeathStarted, setDialogueDeathStarted] = useState(false);
  const prevItems = useRef<Record<string, number> | null>(null);
  const sceneItemSnapshotRef = useRef<Record<string, number>>({});
  const sceneItemSnapshotIdRef = useRef<string | null>(null);
  const prevStamina = useRef<number | null>(null);
  const prevSceneId = useRef<string | null>(null);
  const hitSceneRef = useRef<string | null>(null);
  const sceneEntryPendingRef = useRef(false);
  const damageFlashKeyRef = useRef<string | null>(null);
  const hitFlashTimerRef = useRef<number | null>(null);
  const healFlashTimerRef = useRef<number | null>(null);
  const prevBrawlHpRef = useRef<number | null>(null);
  const prevBrawlVisualRef = useRef<string | null>(null);
  const brawlHurtSeenRef = useRef(false);
  const brawlFlashKeyRef = useRef<string>('');
  const [initial] = useState(() => {
    if (initialAuthors) {
      const next = createSession(core.story, undefined, registry);
      return { session: next, rolls: [], hasSave: false };
    }
    const saved = saveProgress && resume ? loadCoreSession(core.story, registry) : null;
    const next = saved ?? createSession(core.story, undefined, registry);
    if (!saved && runOptions) {
      next.state.runOptions = { ...runOptions };
    }
    const atStart = !saved || (saved.state.scene === core.story.start && saved.state.visited.length <= 1);
    const needsRoll = atStart && !saved?.state.initialRollDone;
    const rolls = needsRoll ? startingRolls(core.story) : [];
    return { session: next, rolls, hasSave: Boolean(saved) };
  });
  const authorsMode = Boolean(initialAuthors);
  const [session, setSession] = useState<CoreSession>(initial.session);
  const [initialRolls, setInitialRolls] = useState(initial.rolls);
  const initialRoll = initialRolls[0];
  const hudSceneRef = useRef<string | null>(null);
  const lastCountersRef = useRef<Record<string, number>>(session.state.player.counters);
  const sceneStartCountersRef = useRef<Record<string, number>>({ ...session.state.player.counters });

  useEffect(() => {
    if (initialRoll) audio.stopMusic();
  }, [initialRoll]);

  // Тема книги: data-атрибут и CSS применяются до первой отрисовки,
  // чтобы при открытии и перезапуске не мигало стандартное оформление.
  useBookTheme(core, core.story.theme);

  useEffect(() => {
    if (!DEV_MODE) return;
    let cancelled = false;
    fetch(`/api/dev/overrides?game=${encodeURIComponent(core.id)}`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((patch: DevStoryPatch | null) => {
        if (cancelled || !patch) return;
        setDevPatch(patch);
        setDevStory(applyDevPatch(core.story, patch));
      })
      .catch(() => {});
    fetch(`/api/dev/assets?game=${encodeURIComponent(core.id)}`, { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((data: { assets?: DevAsset[] } | null) => {
        if (!cancelled && data?.assets) setDevAssets(data.assets);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [core.id, core.story]);

  useEffect(() => {
    if (!DEV_MODE) return;
    setSession((current) => current.story === devStory ? current : { ...current, story: devStory });
  }, [devStory]);

  useEffect(() => () => {
    audio.stopMusic();
  }, []);

  const scene = currentScene(session);
  const duelStoryEnding = Boolean(core.features?.duelStory) && scene.id.startsWith('chapter_8_') && session.state.status !== 'active';
  const heroineFlag = String(session.state.flags.heroine ?? 'alt_girl');
  const endingHeroine: FighterCharacter = heroineFlag === 'bimbo' ? 'bimbo' : heroineFlag === 'normie' ? 'normie' : 'alt_girl';

  const isDuelStory = Boolean(core.features?.duelStory);
  const sceneActivityPlugin = scene.activity ? registry.get(scene.activity.type) : undefined;
  const activeActivityPlugin = session.state.activity ? registry.get(session.state.activity.pluginId) : undefined;
  const isCompetition = sceneActivityPlugin?.manifest.ui?.competition === true || activeActivityPlugin?.manifest.ui?.competition === true;
  const isDuelBattle = isDuelStory && scene.activity?.type === 'duel-team';
  useEffect(() => {
    if (!isDuelStory) return;
    if (isDuelBattle) {
      audio.playMusic(`${core.assetBase}${DUEL_FIGHT_MUSIC}`, 0.8, true);
    } else {
      audio.playMusicPlaylist(duelMenuTrackUrls(core.assetBase), 1.2);
    }
  }, [isDuelStory, isDuelBattle, core.assetBase]);


  const persistDevPatch = useCallback((patch: DevStoryPatch) => {
    if (!DEV_MODE) return;
    if (Object.keys(patch.scenes).length === 0) {
      setDevSaveState('saved');
      return;
    }
    setDevSaveState('saving');
    fetch('/api/dev/overrides', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ game: core.id, patch }),
    })
      .then((response) => { if (!response.ok) throw new Error('save failed'); return response.json(); })
      .then((saved: DevStoryPatch) => { setDevPatch(saved); setDevSaveState('saved'); })
      .catch(() => setDevSaveState('error'));
  }, [core.id]);

  const updateDevPatch = useCallback((next: DevStoryPatch) => {
    setDevPatch(next);
    setDevStory(applyDevPatch(core.story, next));
    setDevSaveState('dirty');
    if (devSaveTimerRef.current) window.clearTimeout(devSaveTimerRef.current);
    devSaveTimerRef.current = window.setTimeout(() => persistDevPatch(next), 550);
  }, [core.story, persistDevPatch]);

  const openDev = useCallback(() => {
    devSnapshotRef.current = cloneState(session.state);
    setDevActive(true);
    setInventoryOpen(false);
  }, [session.state]);

  const closeDev = useCallback(() => {
    if (devSaveTimerRef.current) window.clearTimeout(devSaveTimerRef.current);
    persistDevPatch(devPatch);
    setDevActive(false);
    setDevGraphOpen(false);
    const base = devSnapshotRef.current ?? cloneState(session.state);
    const sceneId = session.state.scene;
    const log = base.log.slice(0, base.sceneLogStart ?? base.log.length);
    const restored: CoreState = {
      ...base,
      scene: sceneId,
      activity: undefined,
      activityQueue: undefined,
      status: 'active',
      log,
      sceneLogStart: log.length,
    };
    // Возврат из dev-режима не должен повторно выдавать награды текущей сцены.
    const nextState = enterScene(devStory, restored, sceneId, session.rng, { skipOnEnter: true });
    setSession((current) => ({ ...current, story: devStory, state: nextState }));
    setSceneReplayKey((value) => value + 1);
    setDialogueProgress({ text: '', done: false });
    devSnapshotRef.current = null;
  }, [devPatch, devStory, persistDevPatch, session.rng, session.state]);

  const jumpDev = useCallback((sceneId: string) => {
    const log = session.state.log;
    // Повторный прыжок в уже посещённую сцену не должен заново выдавать
    // её onEnter-награды (иначе предметы множатся при каждом переходе).
    const skipOnEnter = session.state.visited.includes(sceneId);
    const nextState = enterScene(devStory, {
      ...session.state,
      scene: sceneId,
      activity: undefined,
      activityQueue: undefined,
      status: 'active',
      sceneLogStart: log.length,
    }, sceneId, session.rng, { skipOnEnter });
    setSession((current) => ({ ...current, story: devStory, state: nextState }));
    setDevGraphOpen(false);
    setSceneReplayKey((value) => value + 1);
    setDialogueProgress({ text: '', done: false });
  }, [devStory, session.rng, session.state]);

  const resetDev = useCallback(() => {
    if (!window.confirm('Сбросить все dev-правки для этой книги?')) return;
    fetch(`/api/dev/overrides?game=${encodeURIComponent(core.id)}`, { method: 'DELETE' })
      .catch(() => {});
    const empty = emptyPatch(core.id);
    setDevPatch(empty);
    setDevStory(core.story);
    setSession((current) => ({ ...current, story: core.story }));
    setDevSaveState('saved');
  }, [core.id, core.story]);

  const applyDevToBook = useCallback(async () => {
    if (!DEV_MODE || devApplying) return;
    if (devSaveTimerRef.current) {
      window.clearTimeout(devSaveTimerRef.current);
      devSaveTimerRef.current = null;
    }
    setDevApplying(true);
    try {
      const save = await fetch('/api/dev/overrides', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: core.id, patch: devPatch }),
      });
      if (!save.ok) throw new Error('Не удалось сохранить sidecar.');
      const preview = await fetch('/api/dev/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: core.id, dryRun: true }),
      }).then((response) => response.json());
      if (!preview.ok) throw new Error(preview.error || 'Проверка не прошла.');
      if (!preview.changes) {
        setDevApplying(false);
        window.alert('Нет изменений для переноса.');
        return;
      }
      if (!window.confirm(`Применить ${preview.changes} изменений в story.yaml? Будет создан backup.`)) {
        setDevApplying(false);
        return;
      }
      const result = await fetch('/api/dev/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: core.id, dryRun: false }),
      }).then((response) => response.json());
      if (!result.ok) throw new Error(result.error || 'Запись не удалась.');
      setDevPatch(emptyPatch(core.id));
      setDevSaveState('saved');
      setDevApplying(false);
      window.alert('Правки применены в story.yaml. Перезагрузите страницу, чтобы увидеть книгу с диска.');
    } catch (error) {
      setDevApplying(false);
      window.alert(error instanceof Error ? error.message : 'Ошибка применения.');
    }
  }, [core.id, devApplying, devPatch]);
  if (sceneItemSnapshotIdRef.current !== scene.id) {
    const currentItems: Record<string, number> = {};
    for (const [id, item] of Object.entries(session.state.player.items)) {
      if (item.count > 0) currentItems[id] = item.count;
    }
    sceneItemSnapshotRef.current = prevItems.current ? { ...prevItems.current } : currentItems;
    sceneItemSnapshotIdRef.current = scene.id;
  }
  const map = core.story.map;
  const mapActive = Boolean(map?.activeScenes?.includes(scene.id));
  const instruction = instructionProp ?? instructionForCore(core.story);
  const statVisible = ([, stat]: [string, { hiddenUntilItem?: string; hiddenUntilVisited?: readonly string[]; hiddenAfterVisited?: readonly string[] }]) => {
    if (stat.hiddenUntilItem && (session.state.player.items[stat.hiddenUntilItem]?.count ?? 0) <= 0) return false;
    if (stat.hiddenUntilVisited?.length && !stat.hiddenUntilVisited.some((sceneId) => session.state.visited.includes(sceneId))) return false;
    if (stat.hiddenAfterVisited?.length && stat.hiddenAfterVisited.some((sceneId) => session.state.visited.includes(sceneId))) return false;
    return true;
  };
  const vitalEntries = Object.entries(core.story.stats ?? {}).filter(([id, stat]) =>
    (stat.vital || stat.hud || id === 'stamina') && statVisible([id, stat]));
  const vitalIds = new Set(vitalEntries.map(([id]) => id));
  const activeEffects = Object.entries(core.story.effects ?? {}).filter(([id]) => session.state.flags[`effect_${id}`] === true);
  const resolvedStoryText = useMemo(
    () => (scene.dialogue
      ? ''
      : scene.text.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_, id: string) => String(session.state.player.counters[id] ?? 0))),
    [scene.dialogue, scene.text, session.state.player.counters],
  );
  const storyTypewriter = useTypewriter(resolvedStoryText, {
    enabled: !scene.dialogue && !initialRoll,
    speedMs: 24,
    charsPerTick: 1,
    resetKey: `${scene.id}:${sceneReplayKey}`,
  });
  const storyTyping = !scene.dialogue && !storyTypewriter.done;
  useWakeLock(storyTyping);
  const storyTypingRef = useRef(storyTyping);
  const storySkipRef = useRef(storyTypewriter.skip);
  const tacticalActivityRef = useRef(false);
  tacticalActivityRef.current = session.state.activity?.pluginId === 'tactical';
  storyTypingRef.current = storyTyping;
  const skipStoryText = useCallback(() => {
    storyTypewriter.skip();
    // В тактике не уводим скролл к карте: интерфейс должен остаться сверху.
    if (tacticalActivityRef.current) return;
    // После пропуска текста курсор исчезает, поэтому доводим сцену до низа,
    // чтобы был виден весь абзац и появившиеся варианты действий.
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const container = scrollRef.current;
        if (container) container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      });
    });
  }, [storyTypewriter.skip]);
  storySkipRef.current = skipStoryText;

  if (hudSceneRef.current !== scene.id) {
    sceneStartCountersRef.current = { ...lastCountersRef.current };
    hudSceneRef.current = scene.id;
  }
  lastCountersRef.current = session.state.player.counters;

  const normalizedStoryText = useMemo(
    () => resolvedStoryText.toLocaleLowerCase('ru').replace(/ё/g, 'е'),
    [resolvedStoryText],
  );
  const storyVisibleText = normalizedStoryText.slice(0, storyTypewriter.count);
  const textMentions = (title: string) => {
    const normalized = title.toLocaleLowerCase('ru').replace(/ё/g, 'е');
    const stem = normalized.slice(0, Math.min(7, Math.max(4, normalized.length - 2)));
    return normalizedStoryText.includes(stem);
  };
  const textReaches = (title: string) => {
    if (!storyTyping) return true;
    if (!textMentions(title)) return false;
    const normalized = title.toLocaleLowerCase('ru').replace(/ё/g, 'е');
    const stem = normalized.slice(0, Math.min(7, Math.max(4, normalized.length - 2)));
    const at = normalizedStoryText.indexOf(stem);
    return at >= 0 && storyVisibleText.length >= at + stem.length;
  };
  const displayedCounters = { ...session.state.player.counters };
  const preEffectCounters = { ...sceneStartCountersRef.current };
  for (const effect of scene.onEnter ?? []) {
    if (effect.type === 'add_counter' && effect.id && !effect.if) {
      preEffectCounters[effect.id] = (session.state.player.counters[effect.id] ?? 0) - effect.delta;
    }
  }
  for (const [id, stat] of vitalEntries) {
    // Если показатель в тексте не упоминается, его изменение уже произошло
    // до сцены — показываем новое значение и эффект сразу.
    if (textMentions(stat.title ?? id) && !textReaches(stat.title ?? id)) {
      displayedCounters[id] = preEffectCounters[id] ?? displayedCounters[id] ?? 0;
    }
  }

  const triggerHitFlash = () => {
    setHitFlash(true);
    if (hitFlashTimerRef.current !== null) window.clearTimeout(hitFlashTimerRef.current);
    hitFlashTimerRef.current = window.setTimeout(() => {
      hitFlashTimerRef.current = null;
      setHitFlash(false);
    }, 700);
  };

  const triggerHealFlash = () => {
    setHealFlash(true);
    if (healFlashTimerRef.current !== null) window.clearTimeout(healFlashTimerRef.current);
    healFlashTimerRef.current = window.setTimeout(() => {
      healFlashTimerRef.current = null;
      setHealFlash(false);
    }, 700);
  };

  useEffect(() => {
    if (!storyTyping) return;
    const frame = window.requestAnimationFrame(() => {
      const caret = storyCaretRef.current;
      const container = scrollRef.current;
      if (!caret || !container) return;
      const caretRect = caret.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const bottomLimit = containerRect.bottom - 28;
      const topLimit = containerRect.top + 12;
      if (caretRect.bottom > bottomLimit) {
        container.scrollTop += caretRect.bottom - bottomLimit;
      } else if (caretRect.top < topLimit) {
        container.scrollTop -= topLimit - caretRect.top;
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [storyTypewriter.count, storyTyping]);

  useEffect(() => {
    if (scene.dialogue || !storyTypewriter.done) return;
    // В тактике интерфейс должен оставаться сверху: не уводим скролл
    // к карте, иначе на телефоне пропадают статус, лог и выбор действий.
    if (session.state.activity?.pluginId === 'tactical') return;
    let frame = 0;
    let timer = 0;
    const revealChoices = () => {
      const container = scrollRef.current;
      if (!container) return;
      if (container.scrollHeight <= container.clientHeight) return;
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    };
    frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(revealChoices);
    });
    // Кнопки вариантов появляются после последнего тика; даём layout время.
    timer = window.setTimeout(revealChoices, 120);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [scene.dialogue, scene.id, session.state.activity?.pluginId, storyTypewriter.done]);

  useEffect(() => {
    setDialogueDeathStarted(false);
  }, [scene.id]);

  useEffect(() => {
    if (prevSceneId.current === null) {
      prevSceneId.current = scene.id;
      return;
    }
    if (prevSceneId.current === scene.id) return;
    prevSceneId.current = scene.id;
    // В диалогах смена сцены должна быть мгновенной: шторка там мешает.
    if (scene.dialogue) {
      setSceneTransition(false);
      return;
    }
    setSceneTransition(true);
    const timer = window.setTimeout(() => setSceneTransition(false), 340);
    return () => window.clearTimeout(timer);
  }, [scene.id, scene.dialogue]);





  useEffect(() => {
    if (authorsMode) return;
    const ref = scene.activity;
    if (!ref?.autoStart || session.state.activity) return;
    // В dev StrictMode эффект может сработать дважды до коммита состояния.
    // Проверяем activity и внутри updater'а, чтобы старт был идемпотентным.
    setSession((current) => (
      current.state.activity
        ? current
        : dispatch(current, { type: 'activity.start' })
    ));
  }, [scene.id, scene.activity, session.state.activity, authorsMode]);
  useEffect(() => {
    if (authorsMode) return;
    if (saveProgress && !initialRolls.length) {
      // Переполненное хранилище: показываем предупреждение, а не молчим.
      setSaveWarning(!saveCoreSession(session));
    }
  }, [session, initialRolls.length, saveProgress, authorsMode]);

  useEffect(() => {
    // Прогреваем только те звуки эффектов, которые реально встречаются в книге,
    // чтобы не тянуть отсутствующие файлы (404) и не тратить трафик.
    const files = new Set<string>();
    for (const scene of Object.values(core.story.scenes)) {
      const deathFile = scene.deathEffect ? deathSoundFile(scene.deathEffect) : undefined;
      if (deathFile) files.add(deathFile);
      const stateFile = scene.stateEffect ? stateSoundFile(scene.stateEffect) : undefined;
      if (stateFile) files.add(stateFile);
    }
    for (const file of files) {
      const clip = new Audio(assetUrl(core.assetBase, file, assetVersion));
      clip.preload = 'auto';
      clip.load();
    }
  }, [assetVersion, core.assetBase, core.story.scenes]);

  useEffect(() => {
    // Прогреваем спрайты противников до первого боя.
    const assets = new Set<string>();
    for (const scene of Object.values(core.story.scenes)) {
      const config = scene.activity?.config as
        | { enemyAsset?: string; enemy?: { sprite?: string }; playerSprite?: string }
        | undefined;
      if (config?.enemyAsset) assets.add(config.enemyAsset);
      if (config?.enemy?.sprite) assets.add(config.enemy.sprite);
      if (scene.activity?.type === 'brawl') {
        assets.add(config?.playerSprite ?? 'assets/enemies/player/player.json');
      }
    }
    for (const asset of assets) void preloadSprite(asset, core.assetBase);
  }, [core.assetBase, core.story.scenes]);

  useEffect(() => {
    // Прогреваем иконки предметов заранее: иначе «НАШЁЛ» может показать
    // пустой квадрат, пока PNG ещё скачивается.
    for (const item of Object.values(core.story.items ?? {})) {
      if (!item.icon) continue;
      const image = new Image();
      image.src = assetUrl(core.assetBase, item.icon, assetVersion);
    }
  }, [core.assetBase, core.story.items]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    setDialogueProgress({ text: '', done: false });
    // Не показываем в новой сцене карточки предметов из предыдущей.
    setItemChanges([]);
  }, [session.state.scene, sceneReplayKey]);

  useEffect(() => {
    if (session.state.activity?.pluginId !== 'tactical') return;
    scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [session.state.activity?.pluginId]);

  useEffect(() => {
    const current: Record<string, number> = {};
    for (const [id, item] of Object.entries(session.state.player.items)) {
      if (item.count > 0) current[id] = item.count;
    }
    const previous = prevItems.current;
    prevItems.current = current;
    if (!previous) {
      setItemChanges([]);
      return;
    }
    const changes: CoreItemChange[] = [];
    const ids = new Set([...Object.keys(previous), ...Object.keys(current)]);
    for (const id of ids) {
      const delta = (current[id] ?? 0) - (previous[id] ?? 0);
      if (delta === 0) continue;
      changes.push({
        id,
        delta,
        title: core.story.items?.[id]?.title ?? id.toUpperCase(),
        ...(core.story.items?.[id]?.icon ? { icon: core.story.items[id].icon } : {}),
      });
    }
    setItemChanges(changes);
  }, [session.state.player.items, session.state.scene, core.story.items]);

  useEffect(() => {
    const stamina = displayedCounters.stamina;
    // На входе в сцену typewriter ещё может отдавать done от предыдущей сцены.
    // Запоминаем стартовое значение и ждём первого тика новой сцены, иначе
    // глитч урона срабатывает до упоминания Выносливости.
    if (hitSceneRef.current !== scene.id) {
      hitSceneRef.current = scene.id;
      const staminaTitle = vitalEntries.find(([id]) => id === 'stamina')?.[1].title ?? 'stamina';
      const mentioned = textMentions(staminaTitle);
      sceneEntryPendingRef.current = !scene.dialogue && mentioned;
      if (sceneEntryPendingRef.current) {
        prevStamina.current = stamina;
        return;
      }
      // Показатель не упомянут — урон уже случился, даём глитч на входе.
    }
    if (sceneEntryPendingRef.current) {
      prevStamina.current = stamina;
      if (storyTyping || scene.dialogue) sceneEntryPendingRef.current = false;
      return;
    }
    if (prevStamina.current !== null && stamina < prevStamina.current) {
      triggerHitFlash();
      prevStamina.current = stamina;
      return;
    }
    if (prevStamina.current !== null && stamina > prevStamina.current) {
      triggerHealFlash();
      prevStamina.current = stamina;
      return;
    }
    prevStamina.current = stamina;
  }, [displayedCounters.stamina, scene.id, scene.dialogue, storyTyping]);

  const brawlActivity = session.state.activity;
  const brawlPlayer = (() => {
    if (!brawlActivity || brawlActivity.pluginId !== 'brawl') return undefined;
    const state = brawlActivity.state as {
      participants?: Array<{ side?: string; characterId?: string; hp?: number; visual?: string }>;
    } | undefined;
    return state?.participants?.find(
      (participant) => participant.side === 'party'
        && (participant.characterId === 'player' || participant.characterId === 'player_armour'),
    );
  })();
  const brawlPlayerHp = brawlPlayer?.hp;
  const brawlPlayerVisual = brawlPlayer?.visual;
  const brawlFlashKey = `${scene.id}:${brawlActivity?.pluginId ?? ''}`;

  useEffect(() => {
    if (brawlFlashKey !== brawlFlashKeyRef.current) {
      brawlFlashKeyRef.current = brawlFlashKey;
      prevBrawlHpRef.current = brawlPlayerHp ?? null;
      prevBrawlVisualRef.current = brawlPlayerVisual ?? null;
      brawlHurtSeenRef.current = false;
      return;
    }
    if (brawlPlayerHp === undefined) {
      prevBrawlHpRef.current = null;
      prevBrawlVisualRef.current = null;
      brawlHurtSeenRef.current = false;
      return;
    }
    const previousHp = prevBrawlHpRef.current;
    const previousVisual = prevBrawlVisualRef.current;
    prevBrawlHpRef.current = brawlPlayerHp;
    prevBrawlVisualRef.current = brawlPlayerVisual ?? null;

    // Урон-глитч запускается в момент появления hurt-плашки (impact),
    // а не позже, когда HP уже списан после фазы action.
    if (brawlPlayerVisual === 'hurt' && previousVisual !== 'hurt') {
      triggerHitFlash();
      brawlHurtSeenRef.current = true;
    }
    if (previousHp === null || previousHp === brawlPlayerHp) return;
    if (brawlPlayerHp < previousHp) {
      if (brawlHurtSeenRef.current) {
        brawlHurtSeenRef.current = false;
      } else {
        triggerHitFlash();
      }
    } else {
      brawlHurtSeenRef.current = false;
      triggerHealFlash();
    }
  }, [brawlFlashKey, brawlPlayerHp, brawlPlayerVisual]);

  const onEnterStaminaDelta = (scene.onEnter ?? []).reduce((sum, effect) =>
    effect.type === 'add_counter' && effect.id === 'stamina' && !effect.if ? sum + effect.delta : sum, 0);
  const staminaTitle = vitalEntries.find(([id]) => id === 'stamina')?.[1].title ?? 'stamina';
  const staminaMentioned = textMentions(staminaTitle);

  useEffect(() => {
    if (scene.dialogue || onEnterStaminaDelta >= 0) return;
    const visible = !staminaMentioned || (storyTyping && textReaches(staminaTitle));
    if (!visible) return;
    const key = `${scene.id}:${onEnterStaminaDelta}`;
    if (damageFlashKeyRef.current === key) return;
    damageFlashKeyRef.current = key;
    triggerHitFlash();
  }, [onEnterStaminaDelta, scene.dialogue, scene.id, staminaMentioned, staminaTitle, storyTypewriter.count, storyTyping]);

  const options = choices(session);
  const sceneChoices = scene.choices ?? [];
  const optionsWithLetters = options.map((choice) => {
    const choiceIndex = sceneChoices.findIndex((item) => item.id === choice.id);
    const explicit = (choice as { letter?: string }).letter;
    const letter = explicit ?? (choice.id.startsWith('shop-') ? undefined : (choiceIndex >= 0 ? letterAt(choiceIndex) : undefined));
    return { ...choice, letter };
  });
  const skipPrologueTarget = useMemo(() => {
    if (scene.id !== 'prolog') return null;
    let current = scene;
    const seen = new Set<string>();
    while (current.next && current.title?.toUpperCase().startsWith('ПРОЛОГ') && !seen.has(current.id)) {
      seen.add(current.id);
      const next = core.story.scenes[current.next];
      if (!next) break;
      current = next;
    }
    return current.id;
  }, [core.story, scene]);

  const activity = session.state.activity;
  const fishingTime = core.features?.fishing
    ? (session.state.player.counters.fishingTime ?? 240)
    : undefined;
  const plugin = activity ? registry.get(activity.pluginId) : undefined;
  const view = useMemo(
    () => (plugin?.view && activity ? plugin.view(activity.state) : null),
    [plugin, activity],
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const storyCaretRef = useRef<HTMLSpanElement | null>(null);
  const shopScrollRef = useRef<HTMLDivElement>(null);
  const sceneAddedItemIds = new Set(
    (scene.onEnter ?? []).flatMap((effect) => {
      if (effect.type === 'add_item' || effect.type === 'set_item') {
        return effect.count > 0 ? [effect.id] : [];
      }
      return [];
    }),
  );
  const itemAliases: Record<string, readonly string[]> = {
    smoke_grenade: ['дымов', 'гранат'],
    sleep_grenade: ['сонн', 'лимонк', 'гранат'],
    nose_filter: ['фильтр'],
    knife: ['нож'],
    medkit: ['аптечк'],
    matter_transmitter: ['передатчик'],
    invisible_belt: ['пояс', 'ремень'],
    ruby: ['рубин'],
    sword: ['меч'],
    bow: ['лук'],
    staff: ['посох'],
    chainmail: ['кольчуг'],
    helmet: ['шлем'],
    morning_star: ['палиц', 'утренн'],
    feather: ['перо'],
  };
  const itemMentioned = (id: string, title: string) => {
    const text = (scene.dialogue ? dialogueProgress.text : storyVisibleText)
      .toLocaleLowerCase('ru').replace(/ё/g, 'е');
    if (scene.dialogue && dialogueProgress.done) return true;
    const terms = itemAliases[id] ?? [];
    if (terms.some((term) => text.includes(term))) return true;
    const normalized = title.toLocaleLowerCase('ru').replace(/ё/g, 'е');
    const stem = normalized.slice(0, Math.min(7, Math.max(4, normalized.length - 2)));
    return text.includes(stem);
  };
  const inventory = [
    ...Object.entries(session.state.player.items)
      .filter(([, item]) => item.count > 0)
      .filter(([id]) => !sceneAddedItemIds.has(id) || itemMentioned(id, core.story.items?.[id]?.title ?? id.toUpperCase()))
      .map(([id, item]) => {
        const snapshotCount = sceneItemSnapshotRef.current[id] ?? 0;
        const count = !itemMentioned(id, core.story.items?.[id]?.title ?? id.toUpperCase()) && snapshotCount > item.count
          ? snapshotCount
          : item.count;
        return {
          id,
          count,
          title: core.story.items?.[id]?.title ?? id.toUpperCase(),
          icon: core.story.items?.[id]?.icon,
        };
      }),
    ...Object.entries(sceneItemSnapshotRef.current)
      .filter(([id, count]) => count > 0 && (session.state.player.items[id]?.count ?? 0) <= 0)
      .filter(([id]) => !itemMentioned(id, core.story.items?.[id]?.title ?? id.toUpperCase()))
      .map(([id, count]) => ({
        id: `removed-${id}`,
        count,
        title: core.story.items?.[id]?.title ?? id.toUpperCase(),
        icon: core.story.items?.[id]?.icon,
      })),
  ];
  const storyCodes = core.story.codes ?? {};
  const knownCodes = (session.state.knownCodes ?? [])
    .map((id) => ({ id, ...storyCodes[id] }))
    .filter((code) => code.title);
  const hasStoryCodes = Object.keys(storyCodes).length > 0;

  const useKnownCode = (codeId: string) => {
    const next = dispatch(session, { type: 'code.use', code: codeId });
    setSession(next);
    const last = next.events.at(-1);
    if (last?.type === 'code.unavailable') {
      setCodeNotice('ЗДЕСЬ ЭТО НЕ РАБОТАЕТ');
    } else {
      setCodeNotice(null);
      if (next.state.scene !== session.state.scene) setCodesOpen(false);
    }
  };

  const visibleDialogueItemChanges = itemChanges.filter((change) =>
    !scene.dialogue
    || (!sceneAddedItemIds.has(change.id) && change.delta >= 0)
    || itemMentioned(change.id, change.title));
  const visibleSceneItemChanges = scene.dialogue
    ? visibleDialogueItemChanges
    : itemChanges.filter((change) => !sceneAddedItemIds.has(change.id) || itemMentioned(change.id, change.title));
  const hasResolution = Boolean(view?.body.some((node) => node.type === 'resolution'));

  useEffect(() => {
    if (!activity) return;
    const container = scrollRef.current;
    const target = container?.querySelector('.combat-panel, .fishing-panel, .core-view') as HTMLElement | null;
    if (!container || !target) return;
    const top = target.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop - 8;
    container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }, [activity?.id, activity?.pluginId]);

  useEffect(() => {
    if (!activity) return;
    const container = scrollRef.current;
    if (!container) return;
    const frame = window.requestAnimationFrame(() => {
      const panel = container.querySelector('.combat-panel, .core-view') as HTMLElement | null;
      if (!panel) return;
      const panelRect = panel.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const overflow = panelRect.bottom - (containerRect.bottom - 12);
      if (overflow > 0) {
        container.scrollBy({ top: overflow + 12, behavior: 'smooth' });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activity, activity?.state]);

  useEffect(() => {
    if (!activity || itemChanges.length === 0) return;
    const container = scrollRef.current;
    if (!container) return;
    const reveal = () => { container.scrollTop = container.scrollHeight; };
    const frame = window.requestAnimationFrame(reveal);
    const timer = window.setTimeout(reveal, 220);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [activity, activity?.state, itemChanges]);

  useEffect(() => {
    if (!hasResolution) return;
    let frame = 0;
    const reveal = () => {
      const container = scrollRef.current;
      const target = container?.querySelector('.resolution-wheel, .resolution-sprite') as HTMLElement | null;
      if (!container || !target) return;
      const top = target.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop - 12;
      container.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    };
    frame = window.requestAnimationFrame(reveal);
    // Скин может сначала показать loading, а колесо-fallback появиться после fetch.
    const first = window.setTimeout(reveal, 250);
    const second = window.setTimeout(reveal, 700);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(first);
      window.clearTimeout(second);
    };
  }, [hasResolution, activity?.id]);

  const choose = (choiceId: string) => {
    setSession((current) => dispatch(current, { type: 'choose', choiceId }));
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;

      if (document.querySelector('.settings-overlay')) return;
      // Проверяем фактические слои, а не только state: клавиша может прийти
      // до коммита React после открытия модалки.
      const modalOpen = Boolean(document.querySelector('.rules-modal, .map-modal'));
      const lightboxOpen = Boolean(document.querySelector('.lightbox'));
      if (modalOpen || lightboxOpen || rulesOpen || mapOpen || zoom) {
        if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          setRulesOpen(false);
          setMapOpen(false);
          setZoom(false);
        }
        return;
      }
      if (document.querySelector('.core-lamp-inventory-panel') || inventoryOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          setInventoryOpen(false);
        }
        return;
      }
      if (event.key === 'Escape') {
        // Escape закрывает слои. Выход в библиотеку оставляем кнопке,
        // чтобы запоздавшее событие не выбивало игрока из книги.
        return;
      }

      // В диалоговом View клавиши обрабатывает сам DialogueSceneView.
      if (document.querySelector('.core-dialogue-stage')) return;

      if (storyTypingRef.current && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        event.stopPropagation();
        storySkipRef.current();
        return;
      }

      const root = document.querySelector('.core-lamp-screen');
      if (!root) return;
      const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>(
        '.stop-chance button:not(:disabled), .choices button:not(:disabled), .combat-choices button:not(:disabled), .breath-action-button:not(:disabled), .core-view-button:not(:disabled)',
      )).filter((button) => button.offsetParent !== null);

      const active = document.activeElement;
      const tacticalKeyboard = active instanceof HTMLElement && Boolean(active.closest('.tactical-keyboard'));
      if (tacticalKeyboard && (
        event.key === 'Enter' || event.key === ' ' || event.key === 'Escape'
        || event.key === 'ArrowDown' || event.key === 'ArrowUp'
        || event.key === 'ArrowRight' || event.key === 'ArrowLeft'
      )) {
        // Эти клавиши обрабатывает сама тактическая карта.
        return;
      }
      if (!buttons.length) return;

      if (event.key === 'Enter' || event.key === ' ') {
        if (active instanceof HTMLButtonElement) return; // обычный клик по фокусу
        event.preventDefault();
        buttons[0].click();
        return;
      }

      if (event.key === 'PageDown' || event.key === 'PageUp') {
        const container = root.querySelector<HTMLElement>('.core-lamp-scroll');
        if (container) {
          event.preventDefault();
          const delta = Math.max(240, container.clientHeight * 0.8) * (event.key === 'PageDown' ? 1 : -1);
          container.scrollBy({ top: delta, behavior: 'smooth' });
        }
        return;
      }

      if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        const current = active instanceof HTMLButtonElement ? buttons.indexOf(active) : -1;
        const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
        const step = forward ? 1 : -1;
        const next = current < 0
          ? (step === 1 ? 0 : buttons.length - 1)
          : (current + step + buttons.length) % buttons.length;
        focusAndReveal(buttons[next]);
        return;
      }

      if (/^[1-9]$/.test(event.key)) {
        const button = buttons[Number(event.key) - 1];
        if (button) {
          event.preventDefault();
          button.click();
        }
        return;
      }

      if (/^[A-Za-zА-Яа-я]$/.test(event.key)) {
        const letter = event.key.toUpperCase();
        const button = buttons.find((item) => item.textContent?.trim().toUpperCase().startsWith(`${letter}.`));
        if (button) {
          event.preventDefault();
          button.click();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rulesOpen, mapOpen, zoom, inventoryOpen]);

  const sendActivity = useCallback((action: string, payload?: unknown) => {
    setSession((current) => dispatch(current, { type: 'activity.event', event: { type: action, ...(payload !== undefined ? { payload } : {}) } }));
  }, []);

  const restartGame = () => {
    if (onRestart) {
      onRestart();
      return;
    }
    prevItems.current = null;
    setItemChanges([]);
    setInitialRolls(startingRolls(core.story));
    setSession(createSession(core.story, undefined, registry));
  };

  const returnFromAuthors = () => {
    // Экран «Об авторах» открывается из BookShell (initialAuthors): выходим в меню оболочки.
    onExit();
  };

  const exitAfterEnding = () => {
    // Завершённое прохождение не должно восстанавливаться в библиотеке.
    if (saveProgress) clearCoreSession(core.story.id);
    onExit();
  };

  useEffect(() => {
    // В диалоге карточки добавленных предметов должны дожить до конца реплик:
    // иначе onEnter-набор (например, в главе 42) исчезает через 2.4 секунды,
    // ещё до того, как текст успеет назвать предметы.
    if (!scene.dialogue || itemChanges.length === 0 || !dialogueProgress.done) return;
    const timer = window.setTimeout(() => setItemChanges([]), 2400);
    return () => window.clearTimeout(timer);
  }, [scene.dialogue, itemChanges, dialogueProgress.done]);

  useEffect(() => {
    if (scene.id !== 'shop' || itemChanges.length === 0) return;
    audio.sfx(assetUrl(core.assetBase, 'assets/sounds/sfx/cash-register.mp3', assetVersion), 0.6);
  }, [core.assetBase, itemChanges, scene.id]);

  const isFishingShop = scene.id === 'shop' && Boolean(core.features?.fishing);
  const fishingShopChoices = isFishingShop ? optionsWithLetters : [];
  const dialogueShop = optionsWithLetters.filter((choice) => choice.id.startsWith('shop-'));
  const dialogueOther = optionsWithLetters.filter((choice) => !choice.id.startsWith('shop-') && !isFishingShop);
  const isShopScene = scene.id === 'shop'
    || Boolean(scene.dialogue && scene.choices?.some((choice) => choice.id.startsWith('shop-')));
  const shopCompact = isShopScene && !isFishingShop && dialogueShop.length <= 3;
  // В «Рыбалке» деньги — счётчик, в «Крови зомби» — предмет.
  const money = isFishingShop
    ? (session.state.player.counters.money ?? 0)
    : (session.state.player.items.money?.count ?? 0);
  const dialogueChoices = scene.dialogue ? (
    session.state.status !== 'active' ? (
      <div className="core-dialogue-choices">
        <div className="choices core-dialogue-regular">
          <button type="button" className="choice" onClick={restartGame}>
            <span className="choice-number">1.</span> НАЧАТЬ ЗАНОВО
          </button>
          <button type="button" className="choice" onClick={exitAfterEnding}>
            <span className="choice-number">2.</span> {endingExitLabel}
          </button>
        </div>
      </div>
    ) : (
    <div className="core-dialogue-choices">
      {isFishingShop && fishingShopChoices.length > 0 && (
        <div className="shop-panel core-dialogue-shop">
          <div className="shop-title">ЛАВКА · У ВАС {money} ₽</div>
          <div
            ref={shopScrollRef}
            className="shop-trade-scroll"
            tabIndex={0}
            onKeyDown={(event) => {
              const delta = event.key === 'ArrowDown' || event.key === 'PageDown'
                ? (event.key === 'PageDown' ? 240 : 64)
                : event.key === 'ArrowUp' || event.key === 'PageUp'
                  ? (event.key === 'PageUp' ? -240 : -64)
                  : 0;
              if (!delta) return;
              event.preventDefault();
              event.stopPropagation();
              shopScrollRef.current?.scrollBy({ top: delta, behavior: 'smooth' });
            }}
          >
          <div className="choices shop-choices">
            {fishingShopChoices.map((choice, index) => {
              const trade = choice.id.match(/^(buy|sell)-(.+?)(?:-a-?\d+)?$/);
              const itemId = trade?.[2];
              const icon = itemId ? core.story.items?.[itemId]?.icon : undefined;
              const kind = trade?.[1];
              return (
                <button
                  key={choice.id}
                  type="button"
                  className={`choice shop-trade ${kind === 'buy' ? 'shop-buy-choice' : kind === 'sell' ? 'shop-sell-choice' : 'shop-travel-choice'}`}
                  onClick={() => choose(choice.id)}
                >
                  <span className="shop-offer">
                    {icon ? (
                      <img className="shop-offer-icon" src={assetUrl(core.assetBase, icon, assetVersion)} alt="" draggable={false} />
                    ) : (
                      <span className="shop-offer-icon shop-offer-placeholder" aria-hidden="true" />
                    )}
                    <span><span className="choice-number">{index + 1}.</span> {choice.label.toUpperCase()}</span>
                  </span>
                </button>
              );
            })}
          </div>
          </div>
        </div>
      )}
      {dialogueShop.length > 0 && (
        <div className="shop-panel core-dialogue-shop">
          <div className="shop-title">ЛАВКА БОРИСА · У ВАС {money} долларов</div>
          <div className="choices shop-choices">
            {dialogueShop.map((choice) => {
              const itemId = choice.id.replace(/^shop-\d+-/, '');
              const icon = core.story.items?.[itemId]?.icon;
              return (
                <button
                  key={choice.id}
                  type="button"
                  className="choice"
                  onClick={() => choose(choice.id)}
                >
                  <span className="shop-offer">
                    {icon ? (
                      <img className="shop-offer-icon" src={assetUrl(core.assetBase, icon, assetVersion)} alt="" draggable={false} />
                    ) : (
                      <span className="shop-offer-icon shop-offer-placeholder" aria-hidden="true" />
                    )}
                    <span>{choice.label.replace(/^Купить:\s*/i, '').toUpperCase()}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {dialogueOther.length > 0 && (
        <div className="choices core-dialogue-regular">
          {dialogueOther.map((choice, index) => (
            <button
              key={choice.id}
              type="button"
              className="choice"
              {...(choice.letter ? { 'data-variant': choice.letter } : {})}
              onClick={() => choose(choice.id)}
            >
              <span className="choice-number">{index + 1}.</span> {choice.label}
            </button>
          ))}
        </div>
      )}
      {!isFishingShop && dialogueShop.length === 0 && dialogueOther.length === 0 && !scene.roll && (
        <div className="choices core-dialogue-regular">
          <button type="button" className="choice" onClick={() => setSession((current) => dispatch(current, { type: 'advance' }))}>
            <span className="choice-number">1.</span> {scene.ending === 'lost' ? 'ПОРАЖЕНИЕ' : scene.ending ? 'ЗАВЕРШИТЬ' : 'ДАЛЕЕ'}
          </button>
        </div>
      )}
    </div>
    )
  ) : null;

  if (initialRoll) {
    return (
      <CoreInitialRoll
        key={initialRoll.id}
        title={initialRoll.title}
        base={initialRoll.base}
        formula={initialRoll.formula}
        max={initialRoll.max}
        onDone={(value) => {
          setSession((current) => ({
            ...current,
            state: {
              ...current.state,
              initialRollDone: initialRolls.length === 1 ? true : current.state.initialRollDone,
              initialCounters: { ...(current.state.initialCounters ?? {}), [initialRoll.id]: value },
              player: {
                ...current.state.player,
                counters: { ...current.state.player.counters, [initialRoll.id]: value },
              },
            },
          }));
          setInitialRolls((current) => current.slice(1));
        }}
      />
    );
  }

  return (
    <div
      className={`core-lamp-screen${hitFlash ? ' is-hit' : ''}${healFlash ? ' is-healed' : ''}${isCompetition ? ' is-competition' : ''}${authorsMode ? ' is-authors' : ''}`}
      data-book-theme={bookTheme}
      data-book-id={core.id}
    >
      {scene.deathEffect && (!scene.dialogue || dialogueDeathStarted) && (
        <DeathEffect key={`${scene.id}-death`} kind={scene.deathEffect} soundSrc={deathSoundUrl(core.assetBase, assetVersion, scene.deathEffect)} />
      )}
      {scene.stateEffect && (
        <StateEffect key={`${scene.id}-state`} kind={scene.stateEffect} soundSrc={stateSoundUrl(core.assetBase, assetVersion, scene.stateEffect)} />
      )}
      <div className={`core-scene-transition${sceneTransition ? ' is-active' : ''}`} aria-hidden="true" />
      {hitFlash && <div className="combat-hit-flash is-hit core-hit-flash" aria-hidden="true" />}
      {healFlash && <div className="combat-heal-flash is-hit core-hit-flash" aria-hidden="true" />}
      {saveWarning && (
        <div className="core-save-warning" role="status">
          СОХРАНЕНИЕ НЕ УДАЛОСЬ · ХРАНИЛИЩЕ ПЕРЕПОЛНЕНО
        </div>
      )}
      <SoundtrackMusic
        soundtrack={core.story.soundtrack}
        sceneId={scene.id}
        activityType={scene.activity?.type}
        pluginId={session.state.activity?.pluginId}
        activityPhase={typeof (session.state.activity?.state as { phase?: unknown } | undefined)?.phase === 'string' ? (session.state.activity?.state as { phase?: string }).phase : undefined}
        assetBase={core.assetBase}
        assetVersion={assetVersion}
        immediate={Boolean(core.story.soundtrack)}
      />
      <HeartbeatSound
        active={Boolean(scene.heartbeat)}
        accelerate={Boolean(scene.heartbeatAccelerate)}
        flatline={Boolean(scene.flatline)}
      />
      <div className="title-line core-lamp-title">
        {authorsMode && (
          <button type="button" className="tapho-authors-back" onClick={returnFromAuthors}>
            ← В МЕНЮ
          </button>
        )}
        <button
          type="button"
          className={`rules-btn${rulesOpen ? ' on' : ''}`}
          onClick={() => setRulesOpen((value) => !value)}
          aria-label="Открыть инструкцию к книге"
          title="Инструкция"
        >
          <HeaderIcon kind="rules" />
        </button>
        <span className="title-text">{scene.title.toUpperCase()}</span>
        <span className="core-lamp-hud">
          {vitalEntries.map(([id, stat]) => (
            <VitalHud
              key={id}
              title={stat.title ?? id}
              value={displayedCounters[id] ?? 0}
              max={stat.max}
              icon={stat.icon}
              glyph={stat.glyph}
            />
          ))}
          {fishingTime !== undefined && (
            <span className="core-lamp-clock" title={`Время рыбалки: ${formatClock(fishingTime)}`}>
              <svg className="vital-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3.5 2" />
              </svg>
              <b>{formatClock(fishingTime)}</b>
            </span>
          )}
          {activeEffects.length > 0 && (
            <span className="core-effect-chips">
              {activeEffects.map(([id, effect]) => (
                <span key={id} className="core-effect-chip" title={`${effect.title}${effect.description ? `: ${effect.description}` : ''}`}>
                  <span className="core-effect-icon"><CoreEffectIcon icon={effect.icon} /></span>
                  <b>{effect.value !== undefined ? effect.value : effect.title.toUpperCase()}</b>
                </span>
              ))}
            </span>
          )}
          {Object.entries(session.state.player.counters)
            .filter(([id]) => !core.story.hiddenCounters?.includes(id) && !vitalIds.has(id) && !id.startsWith('pre-'))
            .filter(([id]) => {
              const stat = core.story.stats?.[id];
              return stat?.show !== false && statVisible([id, stat ?? {}]);
            })
            .map(([id, value]) => {
              const stat = core.story.stats?.[id];
              return (
                <span key={id}>
                  {(stat?.title ?? id).toUpperCase()} {value}
                  {stat?.max !== undefined ? <small> / {stat.max}</small> : null}
                </span>
              );
            })}
        </span>
        {mapActive && (
          <button
            type="button"
            className={`map-toggle${mapOpen ? ' is-open' : ''}`}
            onClick={() => { setMapOpen((value) => !value); setInventoryOpen(false); }}
            aria-label="Открыть карту лабиринта"
            title="Карта"
          >
            КАРТА
          </button>
        )}
        {DEV_MODE && (
          <button
            type="button"
            className={`dev-toggle${devActive ? ' is-active' : ''}`}
            onClick={() => (devActive ? closeDev() : openDev())}
            aria-pressed={devActive}
            aria-label="Режим разработчика"
            title="Режим разработчика"
          >
            DEV
          </button>
        )}
        {hasStoryCodes && (
          <button
            type="button"
            className={`inventory-toggle${codesOpen ? ' is-open' : ''}`}
            onClick={() => { setCodesOpen((value) => !value); setInventoryOpen(false); }}
            aria-expanded={codesOpen}
            aria-label="Коды"
            title="Коды"
          >
            КОДЫ
          </button>
        )}
        <button
          type="button"
          className={`inventory-toggle${inventoryOpen ? ' is-open' : ''}`}
          onClick={() => { setInventoryOpen((value) => !value); setCodesOpen(false); }}
          aria-expanded={inventoryOpen}
          aria-label="Инвентарь"
          title="Инвентарь"
        >
          <span className="inv-inline">ИНВЕНТАРЬ</span>
          <HeaderIcon kind="inventory" />
        </button>      </div>

      {inventoryOpen && (
        <div className="inventory-panel core-lamp-inventory-panel" aria-label="Инвентарь">
          {inventory.length === 0 ? (
            <div className="inventory-empty">ПУСТО</div>
          ) : inventory.map((item) => (
            <div className="inventory-row core-lamp-inventory-row" key={item.id}>
              <span>
                {item.icon && <img className="core-lamp-item-icon" src={assetUrl(core.assetBase, item.icon, assetVersion)} alt="" draggable={false} />}
                {item.title.toUpperCase()}
              </span>
              <span className="count">{item.count}</span>
            </div>
          ))}
        </div>
      )}

      {codesOpen && (
        <div className="inventory-panel core-lamp-inventory-panel" aria-label="Коды">
          {knownCodes.length === 0 ? (
            <div className="inventory-empty">КОДОВ НЕТ</div>
          ) : knownCodes.map((code) => (
            <button
              type="button"
              className="inventory-row core-lamp-inventory-row"
              key={code.id}
              onClick={() => useKnownCode(code.id)}
            >
              <span>{code.title.toUpperCase()}</span>
              <span className="count">{code.offset > 0 ? `+${code.offset}` : code.offset}</span>
            </button>
          ))}
          {codeNotice && <div className="inventory-empty">{codeNotice}</div>}
        </div>
      )}

      <div className="scene-scroll core-lamp-scroll" ref={scrollRef}>
        {duelStoryEnding && typeof document !== 'undefined' && createPortal(
          <div className="duel-team-result-overlay">
            <img className="duel-team-win-portrait" src={assetUrl(core.assetBase, FIGHTER_WIN_PORTRAITS[endingHeroine], assetVersion)} alt={endingHeroine} draggable={false} />
            <div className="duel-team-result-copy">
              <div className="duel-kicker">ИСТОРИЯ ЗАВЕРШЕНА</div>
              <h2>ПОБЕДА</h2>
              <p>Ты прошла этот вечер до конца.</p>
              <div className="duel-result-actions">
                <button type="button" className="duel-button is-green" onClick={() => restartGame()}>НАЧАТЬ ЗАНОВО</button>
                <button type="button" className="duel-button is-ghost" onClick={exitAfterEnding}>{endingExitLabel}</button>
              </div>
            </div>
          </div>,
          document.querySelector<HTMLElement>('.core-lamp-screen') ?? document.body,
        )}
        {scene.dialogue ? (
          <DialogueSceneView
            key={`${scene.id}:${sceneReplayKey}`}
            dialogue={scene.dialogue}
            assetBase={core.assetBase}
            assetVersion={assetVersion}
            choices={dialogueChoices}
            items={<CoreItemChanges key={visibleDialogueItemChanges.map((change) => `${change.id}:${change.delta}`).join('|')} changes={visibleDialogueItemChanges} assetBase={core.assetBase} foundLabel={scene.id === 'shop' ? 'КУПИЛ' : 'НАШЁЛ'} />}
            onEffects={(effects) => setSession((current) => dispatch(current, { type: 'effects', effects }))}
            onFinished={() => setDialogueDeathStarted(true)}
            onChooseLetter={(letter) => {
              const option = optionsWithLetters.find((choice) => choice.letter === letter);
              if (option) choose(option.id);
            }}
            onTextProgress={(text, done) => setDialogueProgress({ text, done })}
            initialLine={session.state.dialogueCursor?.scene === scene.id ? session.state.dialogueCursor.line : undefined}
            initialResolved={session.state.dialogueCursor?.scene === scene.id ? session.state.dialogueCursor.resolved : undefined}
            onCursorChange={(cursor) => setSession((current) => dispatch(current, { type: 'dialogue.cursor', scene: scene.id, line: cursor.line, resolved: cursor.resolved }))}
            rng={() => session.rng()}
            counters={session.state.player.counters}
            state={session.state}
            className={scene.id === 'shop' ? 'is-shop' : shopCompact ? 'is-shop-compact' : undefined}
            footer={scene.roll ? (
              <div className="choices core-dialogue-roll">
                <SceneRoll
                  key={scene.id}
                  formula={scene.roll.formula}
                  modifier={scene.roll.stat ? session.state.player.counters[scene.roll.stat] ?? 0 : 0}
                  assetBase={core.assetBase}
                  onRoll={(faces, total) => setSession((current) => dispatch(current, { type: 'roll', faces, total }))}
                  label={`1. БРОСИТЬ ${scene.roll.formula.toUpperCase()}`}
                />
              </div>
            ) : undefined}
          />
        ) : (
          <>
            {scene.image && (
              <SceneImage
                src={assetUrl(core.assetBase, scene.image, assetVersion)}
                alt={scene.title}
                onZoom={() => setZoom(true)}
              />
            )}
            <div
              className={`scene-text${storyTyping ? ' is-typing' : ''}`}
              onClick={storyTyping ? skipStoryText : undefined}
              role={storyTyping ? 'button' : undefined}
              tabIndex={storyTyping ? 0 : undefined}
            >
              {scene.speaker && <div className="core-lamp-speaker">{scene.speaker.toUpperCase()}</div>}
              <p>
                {renderSceneText(
                  scene.text,
                  optionsWithLetters,
                  choose,
                  session.state.player.counters,
                  storyTyping ? storyTypewriter.count : undefined,
                  !storyTyping,
                )}
                {storyTyping && <span ref={storyCaretRef} className="story-caret" aria-hidden="true" />}
              </p>
            </div>
          </>
        )}
        {(() => {
          const allProps = scene.props?.length
            ? scene.props
            : scene.prop
              ? [{ id: 'prop', image: scene.prop.image, alt: scene.prop.alt }]
              : [];
          const normalize = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е');
          const fullText = normalize(resolvedStoryText);
          const visibleText = fullText.slice(0, storyTypewriter.count);
          const isPropRevealed = (prop: { id?: string; label?: string; alt?: string }) => {
            const isDoor = Boolean(prop.id?.startsWith('door-'));
            // Для мебели открытое состояние наследуется; двери показываем только
            // в том состоянии, которое описано в текущей сцене.
            if (!isDoor && prop.id && prop.id !== 'prop' && Object.values(session.state.openedProps ?? {}).some((ids) => ids.includes(prop.id!))) {
              return true;
            }
            if (!storyTyping) return true;
            const names = [prop.label, prop.alt]
              .filter((value): value is string => Boolean(value))
              .map(normalize)
              .sort((a, b) => b.length - a.length);
            for (const name of names) {
              const phraseAt = fullText.indexOf(name);
              if (phraseAt >= 0) return visibleText.length >= phraseAt + name.length;
              const tokens = name.split(/[^a-zа-я0-9]+/).filter((token) => token.length >= 4).sort((a, b) => b.length - a.length);
              for (const token of tokens) {
                // «дверь» должна находить «двери», «дверью», «дверца».
                const stem = token.slice(0, Math.max(4, token.length - 1));
                const tokenAt = fullText.indexOf(stem);
                if (tokenAt >= 0) return visibleText.length >= tokenAt + stem.length;
              }
            }
            return false;
          };
          const props = allProps.filter(isPropRevealed);
          // Пропс мог быть открыт в предыдущей сцене; картинка open должна
          // переживать переход, как и сам факт наследования.
          const opened = new Set(Object.values(session.state.openedProps ?? {}).flat());
          return props.length > 0 ? (
            <SceneProps
              items={props.map((prop) => ({
                ...prop,
                image: assetUrl(core.assetBase, prop.image, assetVersion),
                opened: prop.opened ? assetUrl(core.assetBase, prop.opened, assetVersion) : undefined,
                isOpen: opened.has(prop.id),
              }))}
            />
          ) : null;
        })()}
        {!scene.dialogue && <CoreItemChanges changes={visibleSceneItemChanges} assetBase={core.assetBase} foundLabel={scene.id === 'shop' ? 'КУПИЛ' : plugin?.manifest.ui?.foundLabel ?? 'НАШЁЛ'} />}

        {!scene.dialogue && (storyTyping ? (
          <div className="choices story-typing-hint">
            <button type="button" className="choice" onClick={skipStoryText}>
              ▸ ПОКАЗАТЬ ТЕКСТ
            </button>
          </div>
        ) : activity && view ? (
          <CoreView model={view as CoreViewModel} onAction={sendActivity} assetBase={core.assetBase} assetVersion={assetVersion} onExit={onExit} />
        ) : activity ? (
          <div className="core-lamp-note">Активность {activity.pluginId}</div>
        ) : scene.activity ? (
          <div className="choices">
            <button
              type="button"
              className="choice"
              onClick={() => setSession((current) => dispatch(current, { type: 'activity.start' }))}
            >
              A. {sceneActivityPlugin?.manifest.ui?.startLabel ?? 'НАЧАТЬ'}
            </button>
          </div>
        ) : scene.roll ? (
          <div className="choices">
            <SceneRoll
              key={scene.id}
              formula={scene.roll.formula}
              modifier={scene.roll.stat ? session.state.player.counters[scene.roll.stat] ?? 0 : 0}
              assetBase={core.assetBase}
              onRoll={(faces, total) => setSession((current) => dispatch(current, { type: 'roll', faces, total }))}
              label={`1. БРОСИТЬ ${scene.roll.formula.toUpperCase()}`}
            />
          </div>
        ) : options.length > 0 ? (
          <div className="choices">
            {optionsWithLetters.map((choice, index) => (
              <button
                key={choice.id}
                type="button"
                className="choice"
                {...(choice.letter ? { 'data-variant': choice.letter } : {})}
                onClick={() => choose(choice.id)}
              >
                <span className="choice-number">{index + 1}.</span> {choice.label}
              </button>
            ))}
          </div>
        ) : session.state.status === 'active' && scene.ending ? (
          <div className="choices">
            <button type="button" className="choice" onClick={() => setSession((current) => dispatch(current, { type: 'advance' }))}>
              <span className="choice-number">1.</span> {scene.ending === 'lost' ? 'ПОРАЖЕНИЕ' : 'ЗАВЕРШИТЬ'}
            </button>
          </div>
        ) : session.state.status === 'active' ? (
          <div className="choices">
            <button type="button" className="choice" onClick={() => setSession((current) => dispatch(current, { type: 'advance' }))}>
              <span className="choice-number">1.</span> ДАЛЕЕ
            </button>
            {skipPrologueTarget && skipPrologueTarget !== scene.id && (
              <button
                type="button"
                className="choice"
                onClick={() => setSession((current) => dispatch(current, { type: 'goto', scene: skipPrologueTarget }))}
              >
                <span className="choice-number">2.</span> ПРОПУСТИТЬ ПРОЛОГ
              </button>
            )}
          </div>
        ) : (
          <div className="choices">
            <button type="button" className="choice" onClick={restartGame}>
              <span className="choice-number">1.</span> НАЧАТЬ ЗАНОВО
            </button>
            <button type="button" className="choice" onClick={exitAfterEnding}>
              <span className="choice-number">2.</span> {endingExitLabel}
            </button>
          </div>
        ))}

        {!activity && !scene.dialogue && (() => {
          const visible = session.state.log.slice(session.state.sceneLogStart ?? 0);
          return visible.length > 0 ? (
            <div className="core-lamp-log">
              {visible.slice(-5).map((line, index) => <div key={`${line}-${index}`}>{line}</div>)}
            </div>
          ) : null;
        })()}
      </div>

      {zoom && scene.image && typeof document !== 'undefined' && createPortal(
        <div className="lightbox" role="dialog" aria-modal="true" aria-label={scene.title} onClick={() => setZoom(false)}>
          <img src={assetUrl(core.assetBase, scene.image, assetVersion)} alt={scene.title} />
          <div className="lightbox-caption">{scene.title} · нажмите, чтобы закрыть</div>
        </div>,
        document.body,
      )}

      {rulesOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="rules-modal"
          role="dialog"
          aria-modal="true"
          aria-label={instruction.title}
          onClick={() => setRulesOpen(false)}
        >
          <div className="rules-dialog" onClick={(event) => event.stopPropagation()}>
            <div className="rules-head">
              <span>{instruction.title.toUpperCase()}</span>
              <button type="button" className="rules-close" onClick={() => setRulesOpen(false)} aria-label="Закрыть инструкцию">
                ЗАКРЫТЬ
              </button>
            </div>
            <div className="rules-body">{instruction.text}</div>
          </div>
        </div>,
        document.body,
      )}

      {mapOpen && mapActive && typeof document !== 'undefined' && createPortal(
        <div className="map-modal" role="dialog" aria-modal="true" aria-label={map?.title ?? 'Карта'} onClick={() => setMapOpen(false)}>
          <div className="map-dialog" onClick={(event) => event.stopPropagation()}>
            <div className="rules-head">
              <span>{(map?.title ?? 'КАРТА').toUpperCase()}</span>
              <button type="button" className="rules-close" onClick={() => setMapOpen(false)} aria-label="Закрыть карту">
                ЗАКРЫТЬ
              </button>
            </div>
            <MapView map={map} currentScene={scene.id} visitedScenes={session.state.visited} assetBase={core.assetBase} />
          </div>
        </div>,
        document.body,
      )}

      {DEV_MODE && devActive && typeof document !== 'undefined' && createPortal(
        <DevPanel
          gameId={core.id}
          story={devStory}
          scene={scene}
          patch={devPatch}
          assets={devAssets}
          saveState={devSaveState}
          applying={devApplying}
          onPatch={updateDevPatch}
          onJump={jumpDev}
          onOpenGraph={() => setDevGraphOpen(true)}
          onApply={applyDevToBook}
          onReset={resetDev}
          onClose={closeDev}
        />,
        document.body,
      )}

      {DEV_MODE && devGraphOpen && typeof document !== 'undefined' && createPortal(
        <StoryGraphModal
          story={devStory}
          currentScene={scene.id}
          onJump={jumpDev}
          onClose={() => setDevGraphOpen(false)}
        />,
        document.body,
      )}
    </div>
  );
}
