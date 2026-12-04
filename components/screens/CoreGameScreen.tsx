'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  choices,
  currentScene,
  createBuiltinRegistry,
  createSession,
  dispatch,
  type CoreSession,
  type CoreViewModel,
} from '@/lib/core';
import type { LoadedCoreGame } from '@/lib/games-core';
import { clearCoreSession, loadCoreSession, saveCoreSession } from '@/lib/coreStorage';
import { audio } from '@/lib/audio';
import { MusicEffect } from '@/components/platform/MusicEffect';
import { CoreView } from '@/components/platform/CoreView';
import { HeaderIcon } from '@/components/platform/HeaderIcon';
import { instructionForCore } from '@/lib/coreInstructions';
import { SceneProps } from '@/components/screens/SceneProp';
import { CoreItemChanges, type CoreItemChange } from '@/components/platform/CoreItemChanges';
import { VitalHud } from '@/components/platform/VitalHud';
import { CoreInitialRoll } from '@/components/platform/CoreInitialRoll';
import { SceneImage } from '@/components/platform/SceneImage';
import { preloadSprite } from '@/components/platform/SpriteView';
import { SceneRoll } from '@/components/platform/SceneRoll';
import { DialogueSceneView } from '@/components/platform/DialogueSceneView';
import { DeathEffect } from '@/components/platform/DeathEffect';

function activityState(session: CoreSession): Record<string, unknown> | undefined {
  return session.state.activity?.state as Record<string, unknown> | undefined;
}

const registry = createBuiltinRegistry();

function formatClock(minutes: number): string {
  const safe = Math.max(0, Math.floor(minutes));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

function assetUrl(base: string, path: string): string {
  return /^(https?:|data:|\/)/.test(path) ? path : `${base}${path.replace(/^\//, '')}`;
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

function startingRolls(story: LoadedCoreGame['story']) {
  return Object.entries(story.stats ?? {})
    .filter(([, stat]) => Boolean(stat.roll))
    .map(([id, stat]) => ({
      id,
      title: stat.title ?? id,
      base: stat.initial ?? 0,
      formula: stat.roll ?? '2d6',
    }));
}
function renderSceneText(
  text: string,
  options: readonly { id: string; letter?: string }[],
  onChoose: (id: string) => void,
  counters?: Readonly<Record<string, number>>,
): ReactNode[] {
  const resolved = counters
    ? text.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_, id: string) => String(counters[id] ?? 0))
    : text;
  const re = /\[([А-ЯЁA-Z])\]/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let index = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(resolved))) {
    if (match.index > last) nodes.push(resolved.slice(last, match.index));
    const letter = match[1];
    const choice = options.find((item) => item.letter === letter);
    nodes.push(choice ? (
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
  if (last < resolved.length) nodes.push(resolved.slice(last));
  return nodes;
}

export default function CoreGameScreen({
  core,
  onExit,
}: {
  core: LoadedCoreGame;
  onExit: () => void;
}) {
  const [hitFlash, setHitFlash] = useState(false);
  const [healFlash, setHealFlash] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [itemChanges, setItemChanges] = useState<CoreItemChange[]>([]);
  const [sceneTransition, setSceneTransition] = useState(false);
  const [dialogueDeathStarted, setDialogueDeathStarted] = useState(false);
  const prevItems = useRef<Record<string, number> | null>(null);
  const prevStamina = useRef<number | null>(null);
  const prevSceneId = useRef<string | null>(null);
  const prevActivityPlugin = useRef<string | null>(null);
  const [initial] = useState(() => {
    const saved = loadCoreSession(core.story, registry);
    const next = saved ?? createSession(core.story, undefined, registry);
    const atStart = !saved || (saved.state.scene === core.story.start && saved.state.visited.length <= 1);
    const needsRoll = atStart && !saved?.state.initialRollDone;
    const rolls = needsRoll ? startingRolls(core.story) : [];
    return { session: next, rolls };
  });
  const [session, setSession] = useState<CoreSession>(initial.session);
  const [initialRolls, setInitialRolls] = useState(initial.rolls);
  const initialRoll = initialRolls[0];

  useEffect(() => {
    if (initialRoll) audio.stopMusic();
  }, [initialRoll]);

  useEffect(() => () => {
    audio.stopMusic();
  }, []);

  const scene = currentScene(session);

  useEffect(() => {
    setDialogueDeathStarted(false);
  }, [scene.id]);

  useEffect(() => {
    const current = session.state.activity?.pluginId ?? null;
    const previous = prevActivityPlugin.current;
    prevActivityPlugin.current = current;
    if (previous !== 'zombie-prebattle' || current !== 'zombie-combat') return;
    setSceneTransition(true);
    const timer = window.setTimeout(() => setSceneTransition(false), 340);
    return () => window.clearTimeout(timer);
  }, [session.state.activity?.pluginId]);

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
    const ref = scene.activity;
    if (!ref?.autoStart || session.state.activity) return;
    setSession((current) => dispatch(current, { type: 'activity.start' }));
  }, [scene.id, scene.activity, session.state.activity]);
  const instruction = instructionForCore(core.story);
  const vitalEntries = Object.entries(core.story.stats ?? {}).filter(([id, stat]) => stat.vital || stat.hud || id === 'stamina');
  const vitalIds = new Set(vitalEntries.map(([id]) => id));
  const activeEffects = Object.entries(core.story.effects ?? {}).filter(([id]) => session.state.flags[`effect_${id}`] === true);

  useEffect(() => {
    if (!initialRolls.length) saveCoreSession(session);
  }, [session, initialRolls.length]);

  useEffect(() => {
    // Прогреваем спрайты противников до первого боя.
    const assets = new Set<string>();
    for (const scene of Object.values(core.story.scenes)) {
      const asset = (scene.activity?.config as { enemyAsset?: string } | undefined)?.enemyAsset;
      if (asset) assets.add(asset);
    }
    for (const asset of assets) void preloadSprite(asset, core.assetBase);
  }, [core.assetBase, core.story.scenes]);

  useEffect(() => {
    // Прогреваем иконки предметов заранее: иначе «НАШЁЛ» может показать
    // пустой квадрат, пока PNG ещё скачивается.
    for (const item of Object.values(core.story.items ?? {})) {
      if (!item.icon) continue;
      const image = new Image();
      image.src = assetUrl(core.assetBase, item.icon);
    }
  }, [core.assetBase, core.story.items]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [session.state.scene]);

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
    const stamina = session.state.player.counters.stamina;
    if (prevStamina.current !== null && stamina < prevStamina.current) {
      setHitFlash(true);
      const timer = window.setTimeout(() => setHitFlash(false), 700);
      prevStamina.current = stamina;
      return () => window.clearTimeout(timer);
    }
    if (prevStamina.current !== null && stamina > prevStamina.current) {
      setHealFlash(true);
      const timer = window.setTimeout(() => setHealFlash(false), 700);
      prevStamina.current = stamina;
      return () => window.clearTimeout(timer);
    }
    prevStamina.current = stamina;
  }, [session.state.player.counters.stamina]);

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
  const fishingTime = core.story.id === 'rybalka'
    ? (session.state.player.counters.fishingTime ?? 240)
    : undefined;
  const plugin = activity ? registry.get(activity.pluginId) : undefined;
  const view = useMemo(
    () => (plugin?.view && activity ? plugin.view(activity.state) : null),
    [plugin, activity],
  );
  const scrollRef = useRef<HTMLDivElement>(null);
  const shopScrollRef = useRef<HTMLDivElement>(null);
  const inventory = Object.entries(session.state.player.items)
    .filter(([, item]) => item.count > 0)
    .map(([id, item]) => ({
      id,
      count: item.count,
      title: core.story.items?.[id]?.title ?? id.toUpperCase(),
      icon: core.story.items?.[id]?.icon,
    }));
  const hasResolution = Boolean(view?.body.some((node) => node.type === 'resolution'));

  useEffect(() => {
    if (activity?.pluginId !== 'zombie-prebattle') return;
    const container = scrollRef.current;
    if (!container) return;
    const reveal = () => { container.scrollTop = container.scrollHeight; };
    const frame = window.requestAnimationFrame(reveal);
    const timers = [120, 350, 700, 1200, 1800].map((delay) => window.setTimeout(reveal, delay));
    return () => {
      window.cancelAnimationFrame(frame);
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [activity?.id, activity?.pluginId, activity?.state]);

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
      const modalOpen = Boolean(document.querySelector('.rules-modal'));
      const lightboxOpen = Boolean(document.querySelector('.lightbox'));
      if (modalOpen || lightboxOpen || rulesOpen || zoom) {
        if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          event.stopPropagation();
          setRulesOpen(false);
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

      const root = document.querySelector('.core-lamp-screen');
      if (!root) return;
      const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>(
        '.stop-chance button:not(:disabled), .choices button:not(:disabled), .combat-choices button:not(:disabled), .core-view-button:not(:disabled)',
      )).filter((button) => button.offsetParent !== null);
      if (!buttons.length) return;

      const active = document.activeElement;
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
        buttons[next].focus({ preventScroll: true });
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
  }, [rulesOpen, zoom, inventoryOpen]);

  const sendActivity = useCallback((action: string) => {
    setSession((current) => dispatch(current, { type: 'activity.event', event: { type: action } }));
  }, []);

  const restartGame = () => {
    prevItems.current = null;
    setItemChanges([]);
    setInitialRolls(startingRolls(core.story));
    setSession(createSession(core.story, undefined, registry));
  };

  const exitAfterEnding = () => {
    // Завершённое прохождение не должно восстанавливаться в библиотеке.
    clearCoreSession(core.story.id);
    onExit();
  };

  useEffect(() => {
    if (!scene.dialogue || itemChanges.length === 0) return;
    const timer = window.setTimeout(() => setItemChanges([]), 2400);
    return () => window.clearTimeout(timer);
  }, [scene.dialogue, itemChanges]);

  useEffect(() => {
    if (scene.id !== 'shop' || itemChanges.length === 0) return;
    audio.sfx(assetUrl(core.assetBase, 'assets/sounds/sfx/cash-register.mp3'), 0.6);
  }, [core.assetBase, itemChanges, scene.id]);

  const isFishingShop = scene.id === 'shop' && core.story.id === 'rybalka';
  const fishingShopChoices = isFishingShop ? optionsWithLetters : [];
  const dialogueShop = optionsWithLetters.filter((choice) => choice.id.startsWith('shop-'));
  const dialogueOther = optionsWithLetters.filter((choice) => !choice.id.startsWith('shop-') && !isFishingShop);
  const money = session.state.player.items.money?.count ?? 0;
  const dialogueChoices = scene.dialogue ? (
    session.state.status !== 'active' ? (
      <div className="core-dialogue-choices">
        <div className="choices core-dialogue-regular">
          <button type="button" className="choice" onClick={restartGame}>
            1. НАЧАТЬ ЗАНОВО
          </button>
          <button type="button" className="choice" onClick={exitAfterEnding}>
            2. В БИБЛИОТЕКУ
          </button>
        </div>
      </div>
    ) : (
    <div className="core-dialogue-choices">
      {isFishingShop && fishingShopChoices.length > 0 && (
        <div className="shop-panel core-dialogue-shop">
          <div className="shop-title">ЛАВКА · У ВАС {money} ₽</div>
          <div className="shop-scroll-bar">
            <button
              type="button"
              className="shop-scroll-btn"
              aria-label="Прокрутить товары вверх"
              onClick={() => shopScrollRef.current?.scrollBy({ top: -180, behavior: 'smooth' })}
            >▲</button>
            <span>ТОВАРЫ</span>
            <button
              type="button"
              className="shop-scroll-btn"
              aria-label="Прокрутить товары вниз"
              onClick={() => shopScrollRef.current?.scrollBy({ top: 180, behavior: 'smooth' })}
            >▼</button>
          </div>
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
                      <img className="shop-offer-icon" src={assetUrl(core.assetBase, icon)} alt="" draggable={false} />
                    ) : (
                      <span className="shop-offer-icon shop-offer-placeholder" aria-hidden="true" />
                    )}
                    <span>{index + 1}. {choice.label.toUpperCase()}</span>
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
                      <img className="shop-offer-icon" src={assetUrl(core.assetBase, icon)} alt="" draggable={false} />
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
              {index + 1}. {choice.label}
            </button>
          ))}
        </div>
      )}
      {!isFishingShop && dialogueShop.length === 0 && dialogueOther.length === 0 && !scene.roll && (
        <div className="choices core-dialogue-regular">
          <button type="button" className="choice" onClick={() => setSession((current) => dispatch(current, { type: 'advance' }))}>
            1. {scene.ending ? 'ЗАВЕРШИТЬ' : 'ДАЛЕЕ'}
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
    <div className={`core-lamp-screen${hitFlash ? ' is-hit' : ''}${healFlash ? ' is-healed' : ''}`}>
      {scene.deathEffect && (!scene.dialogue || dialogueDeathStarted) && (
        <DeathEffect key={`${scene.id}-death`} kind={scene.deathEffect} />
      )}
      <div className={`core-scene-transition${sceneTransition ? ' is-active' : ''}`} aria-hidden="true" />
      {hitFlash && <div className="combat-hit-flash is-hit core-hit-flash" aria-hidden="true" />}
      {healFlash && <div className="combat-heal-flash is-hit core-hit-flash" aria-hidden="true" />}
      <MusicEffect
        src={scene.music ? assetUrl(core.assetBase, scene.music) : undefined}
        {...(scene.musicTracks?.length ? { tracks: scene.musicTracks.map((track) => assetUrl(core.assetBase, track)) } : {})}
      />
      <div className="title-line core-lamp-title">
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
              value={session.state.player.counters[id] ?? 0}
              max={stat.max}
              icon={stat.icon}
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
            .filter(([id]) => core.story.stats?.[id]?.show !== false)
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
        <button
          type="button"
          className={`inventory-toggle${inventoryOpen ? ' is-open' : ''}`}
          onClick={() => setInventoryOpen((value) => !value)}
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
                {item.icon && <img className="core-lamp-item-icon" src={assetUrl(core.assetBase, item.icon)} alt="" draggable={false} />}
                {item.title.toUpperCase()}
              </span>
              <span className="count">{item.count}</span>
            </div>
          ))}
        </div>
      )}

      <div className="scene-scroll core-lamp-scroll" ref={scrollRef}>
        {scene.dialogue ? (
          <DialogueSceneView
            key={scene.id}
            dialogue={scene.dialogue}
            assetBase={core.assetBase}
            choices={dialogueChoices}
            items={<CoreItemChanges key={itemChanges.map((change) => `${change.id}:${change.delta}`).join('|')} changes={itemChanges} assetBase={core.assetBase} foundLabel={scene.id === 'shop' ? 'КУПИЛ' : 'НАШЁЛ'} />}
            onEffects={(effects) => setSession((current) => dispatch(current, { type: 'effects', effects }))}
            onFinished={() => setDialogueDeathStarted(true)}
            counters={session.state.player.counters}
            state={session.state}
            footer={scene.roll ? (
              <div className="choices core-dialogue-roll">
                <SceneRoll
                  formula={scene.roll.formula}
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
                src={assetUrl(core.assetBase, scene.image)}
                alt={scene.title}
                onZoom={() => setZoom(true)}
              />
            )}
            <div className="scene-text">
              {scene.speaker && <div className="core-lamp-speaker">{scene.speaker.toUpperCase()}</div>}
              <p>{renderSceneText(scene.text, optionsWithLetters, choose, session.state.player.counters)}</p>
            </div>
          </>
        )}
        {(() => {
          const props = scene.props?.length
            ? scene.props
            : scene.prop
              ? [{ id: 'prop', image: scene.prop.image, alt: scene.prop.alt }]
              : [];
          const opened = new Set(session.state.openedProps?.[scene.id] ?? []);
          return props.length > 0 ? (
            <SceneProps
              items={props.map((prop) => ({
                ...prop,
                image: assetUrl(core.assetBase, prop.image),
                opened: prop.opened ? assetUrl(core.assetBase, prop.opened) : undefined,
                isOpen: opened.has(prop.id),
              }))}
            />
          ) : null;
        })()}
        {!scene.dialogue && <CoreItemChanges changes={itemChanges} assetBase={core.assetBase} foundLabel={scene.id === 'shop' ? 'КУПИЛ' : 'НАШЁЛ'} />}

        {!scene.dialogue && (activity && view ? (
          <CoreView model={view as CoreViewModel} onAction={sendActivity} assetBase={core.assetBase} />
        ) : activity ? (
          <div className="core-lamp-note">Активность {activity.pluginId}</div>
        ) : scene.activity ? (
          <div className="choices">
            <button
              type="button"
              className="choice"
              onClick={() => setSession((current) => dispatch(current, { type: 'activity.start' }))}
            >
              A. {scene.activity.type === 'zombie-combat' ? 'НАЧАТЬ БОЙ' : scene.activity.type.includes('fishing') ? 'НАЧАТЬ РЫБАЛКУ' : 'НАЧАТЬ'}
            </button>
          </div>
        ) : scene.roll ? (
          <div className="choices">
            <SceneRoll
              formula={scene.roll.formula}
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
                {index + 1}. {choice.label}
              </button>
            ))}
          </div>
        ) : session.state.status === 'active' && scene.ending ? (
          <div className="choices">
            <button type="button" className="choice" onClick={() => setSession((current) => dispatch(current, { type: 'advance' }))}>
              1. ЗАВЕРШИТЬ
            </button>
          </div>
        ) : session.state.status === 'active' ? (
          <div className="choices">
            <button type="button" className="choice" onClick={() => setSession((current) => dispatch(current, { type: 'advance' }))}>
              1. ДАЛЕЕ
            </button>
            {skipPrologueTarget && skipPrologueTarget !== scene.id && (
              <button
                type="button"
                className="choice"
                onClick={() => setSession((current) => dispatch(current, { type: 'goto', scene: skipPrologueTarget }))}
              >
                2. ПРОПУСТИТЬ ПРОЛОГ
              </button>
            )}
          </div>
        ) : (
          <div className="choices">
            <button type="button" className="choice" onClick={restartGame}>
              1. НАЧАТЬ ЗАНОВО
            </button>
            <button type="button" className="choice" onClick={exitAfterEnding}>
              2. В БИБЛИОТЕКУ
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
          <img src={assetUrl(core.assetBase, scene.image)} alt={scene.title} />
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
    </div>
  );
}
