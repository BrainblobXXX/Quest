'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import CoreGameScreen from '@/components/screens/CoreGameScreen';
import { audio } from '@/lib/audio';
import { clearCoreSession, hasCoreSave } from '@/lib/coreStorage';
import { useBookTheme } from '@/lib/useBookTheme';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { BookAdapter, PreparedGame } from '@/lib/books/adapter';
import type { CoreInstruction } from '@/lib/coreInstructions';
import { planStoryFreshStart, planStoryRestart, selectionClearsStorySave } from '@/lib/books/flow';
import { validatePreparedGame } from '@/lib/books/prepared';
import { isPreparedGameReady, shouldClearPreparedSave } from '@/lib/books/startFlow';
import type { BookConfig, BookOptionDef, BookSelect } from '@/lib/books/types';
import { activeMenu, findSingleMode, popNestedMenu, pushNestedMenu, type MenuFrame, type MenuStack } from '@/lib/books/menu';

export type BookShellGameProps = {
  prepared: PreparedGame;
  onExit: () => void;
  onRestart?: () => void;
  isStandalone: boolean;
  saveProgress: boolean;
  resume: boolean;
  runOptions?: Record<string, string>;
  endingExitLabel?: string;
  instruction?: CoreInstruction;
};

type ShellScreen = 'menu' | 'single' | 'story-save' | 'options' | 'select' | 'network' | 'game' | 'authors';

type StartState = { modeId: string; resume: boolean; key: number; selection?: string; selectionFlags?: Record<string, string> };

const BACK = 'НАЗАД';
const OPTIONS_LABEL = 'ОПЦИИ';
const STORY_SAVE_ITEMS = ['ПРОДОЛЖИТЬ', 'НАЧАТЬ ЗАНОВО', BACK];

type OptionItem = { key: string; label: string; choose: () => void };

function buildOptionItems(options: readonly BookOptionDef[], adapter: BookAdapter): OptionItem[] {
  const items: OptionItem[] = [];
  for (const option of options) {
    if (option.kind === 'select') {
      for (const value of option.values) {
        items.push({
          key: `${option.id}:${value}`,
          label: adapter.optionChoiceLabel(option, value),
          choose: () => adapter.setOptionValue(option, value),
        });
      }
    } else {
      const current = Boolean(adapter.optionValue(option));
      items.push({
        key: option.id,
        label: adapter.optionChoiceLabel(option, current),
        choose: () => adapter.setOptionValue(option, !current),
      });
    }
  }
  return items;
}

export function BookShell({
  core,
  config,
  adapter,
  onExit,
  renderGame,
}: {
  core: LoadedCoreGame;
  config: BookConfig;
  adapter: BookAdapter;
  onExit: () => void;
  /** Тестовый seam: замена CoreGameScreen без потери BookShell flow. */
  renderGame?: (props: BookShellGameProps) => ReactNode;
}) {
  const contentBase = `${core.assetBase}assets/`;
  const [screen, setScreen] = useState<ShellScreen>('menu');
  const [menuIndex, setMenuIndex] = useState(0);
  const [singleIndex, setSingleIndex] = useState(0);
  const [menuStack, setMenuStack] = useState<MenuStack>([]);
  const [saveIndex, setSaveIndex] = useState(0);
  const [optionsIndex, setOptionsIndex] = useState(0);
  const [selectMode, setSelectMode] = useState<{ modeId: string; select: BookSelect } | null>(null);
  const [selectIndex, setSelectIndex] = useState(0);
  const [start, setStart] = useState<StartState | null>(null);
  const [saveClearedKey, setSaveClearedKey] = useState<number | null>(null);

  const preparedGame = useMemo(() => {
    if (screen !== 'game' || !start) return null;
    return adapter.prepareGame(core, start.modeId, start.resume, start.selection, start.selectionFlags);
  }, [adapter, core, screen, start]);
  const preparedErrors = useMemo(
    () => (preparedGame ? validatePreparedGame(preparedGame) : []),
    [preparedGame],
  );
  const [networkAvailable, setNetworkAvailable] = useState(false);

  useEffect(() => {
    if (!config.network.present) return;
    let alive = true;
    fetch('/api/peer-config', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((configValue: { host?: unknown } | null) => {
        if (alive) setNetworkAvailable(Boolean(configValue?.host));
      })
      .catch(() => { if (alive) setNetworkAvailable(false); });
    return () => { alive = false; };
  }, [config.network.present]);

  const networkPresent = config.network.present && networkAvailable;

  useEffect(() => {
    if (screen !== 'game' || !preparedGame) return;
    if (!shouldClearPreparedSave(preparedGame, preparedErrors, saveClearedKey, start?.key ?? null)) return;
    clearCoreSession(preparedGame.game.story.id);
    setSaveClearedKey(start?.key ?? null);
  }, [screen, preparedGame, preparedErrors, start, saveClearedKey]);

  const menuItems = useMemo(() => {
    const items: string[] = [config.singleLabel];
    if (networkPresent && config.networkLabel) items.push(config.networkLabel);
    return items;
  }, [config, networkPresent]);

  const currentMenu: MenuFrame = activeMenu(menuStack, config.singleModes);
  const singleItems = useMemo(() => {
    const hasSave = hasCoreSave(core.story.id);
    const items = currentMenu.items.map((mode) => (
      mode.kind === 'story' && hasSave
        ? (mode.savedLabel ?? mode.label)
        : mode.label
    ));
    if (menuStack.length === 0 && config.options.length) items.push(OPTIONS_LABEL);
    items.push(BACK);
    return items;
  }, [currentMenu, config.options.length, core.story.id, menuStack.length]);

  const optionItems = buildOptionItems(config.options, adapter);

  useBookTheme(core, core.story.theme, screen !== 'game' && screen !== 'authors');

  // Перерисовка при внешнем изменении опций (события/другая вкладка).
  const [, forceRender] = useState(0);
  useEffect(() => adapter.subscribeOptions(() => forceRender((n) => n + 1)), [adapter]);

  // Прогрев ассетов книги.
  useEffect(() => {
    adapter.preload?.(core);
  }, [adapter, core]);

  // Музыка меню.
  const menuMusic = adapter.menuMusic?.(core);
  useEffect(() => {
    if (screen === 'game' || screen === 'network' || screen === 'authors') return;
    if (Array.isArray(menuMusic)) audio.playMusicPlaylist(menuMusic as string[], 1.2);
    else if (menuMusic) audio.playMusic(menuMusic as string, 0.8, true);
  }, [screen, menuMusic]);

  const startGame = useCallback((modeId: string, resume: boolean, selection?: string, selectionFlags?: Record<string, string>) => {
    setStart({ modeId, resume, key: Date.now(), selection, selectionFlags });
    setScreen('game');
  }, []);

  // Сюжетный режим (у книги он один; у duel к нему привязан выбор героини).
  const storyMode = config.singleModes.find((mode) => mode.kind === 'story');
  const storyModeId = storyMode?.id ?? 'story';

  const startStoryFresh = useCallback(() => {
    if (planStoryFreshStart(Boolean(storyMode?.select)) === 'select' && storyMode?.select) {
      // Сейв не удаляем до подтверждения выбора: «НАЗАД» с выбора не должен
      // терять существующее прохождение.
      setSelectMode({ modeId: storyMode.id, select: storyMode.select });
      setSelectIndex(0);
      setScreen('select');
      return;
    }
    clearCoreSession(core.story.id);
    startGame(storyModeId, false);
  }, [core.story.id, startGame, storyMode, storyModeId]);

  const startSelection = useCallback((modeId: string, value: string) => {
    const resolved = adapter.resolveSelection?.(modeId, value);
    if (selectionClearsStorySave(modeId, storyModeId, storyMode?.kind)) clearCoreSession(core.story.id);
    startGame(modeId, false, value, resolved?.flags);
  }, [adapter, core.story.id, startGame, storyMode, storyModeId]);

  const beginStory = useCallback(() => {
    if (hasCoreSave(core.story.id)) {
      setSaveIndex(0);
      setScreen('story-save');
      return;
    }
    startStoryFresh();
  }, [core.story.id, startStoryFresh]);

  const chooseSingle = useCallback((index: number) => {
    const mode = currentMenu.items[index];
    if (mode) {
      if (mode.kind === 'menu') {
        setMenuStack((current) => pushNestedMenu(current, mode));
        setSingleIndex(0);
        return;
      }
      if (mode.kind === 'story') {
        // Сначала save-меню (если есть сейв), затем выбор героини для новой игры.
        beginStory();
      } else if ('select' in mode && mode.select) {
        setSelectMode({ modeId: mode.id, select: mode.select }); setSelectIndex(0); setScreen('select');
      } else {
        startGame(mode.id, false);
      }
      return;
    }
    const offset = currentMenu.items.length;
    if (menuStack.length === 0 && config.options.length > 0 && index === offset) {
      setOptionsIndex(0);
      setScreen('options');
      return;
    }
    if (menuStack.length > 0) {
      setMenuStack((current) => popNestedMenu(current));
      setSingleIndex(0);
    } else {
      setScreen('menu');
    }
  }, [currentMenu, config.options.length, menuStack.length, beginStory, startGame]);

  const chooseSave = useCallback((index: number) => {
    if (index === 0) {
      startGame(storyModeId, true);
      return;
    }
    if (index === 1) {
      startStoryFresh();
      return;
    }
    setScreen('single');
  }, [storyModeId, startStoryFresh, startGame]);

  // Клавиатура меню.
  const items = screen === 'menu' ? menuItems : screen === 'single' ? singleItems : screen === 'options' ? [...optionItems.map((item) => item.label), BACK] : STORY_SAVE_ITEMS;
  const index = screen === 'menu' ? menuIndex : screen === 'single' ? singleIndex : screen === 'options' ? optionsIndex : saveIndex;
  const setIndex = screen === 'menu' ? setMenuIndex : screen === 'single' ? setSingleIndex : screen === 'options' ? setOptionsIndex : setSaveIndex;
  const choose = screen === 'menu'
    ? (i: number) => {
        if (i === 0) { setSingleIndex(0); setScreen('single'); }
        else if (networkPresent) setScreen('network');
      }
    : screen === 'single'
      ? chooseSingle
      : screen === 'options'
        ? (i: number) => { const item = optionItems[i]; if (item) item.choose(); else setScreen('single'); }
        : chooseSave;

  useEffect(() => {
    if (screen === 'game' || screen === 'network' || screen === 'select' || screen === 'authors') return;
    if (screen === 'menu' && adapter.customMenu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^[1-9]$/.test(event.key)) {
        event.preventDefault();
        const next = Number(event.key) - 1;
        if (next < items.length) choose(next);
        return;
      }
      if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        event.preventDefault();
        setIndex((index - 1 + items.length) % items.length);
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
        event.preventDefault();
        setIndex((index + 1) % items.length);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        choose(index);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        if (screen === 'menu') onExit();
        else if (screen === 'single' && menuStack.length > 0) {
          setMenuStack((current) => popNestedMenu(current));
          setSingleIndex(0);
        } else setScreen(screen === 'options' || screen === 'story-save' ? 'single' : 'menu');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, index, items.length, choose, onExit, menuStack.length]);

  // Клавиатура экрана выбора персонажа.
  useEffect(() => {
    if (screen !== 'select' || !selectMode?.select) return;
    const roster = selectMode.select.roster;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (/^[1-9]$/.test(event.key)) {
        event.preventDefault();
        const next = Number(event.key) - 1;
        if (next < roster.length) {
          const value = roster[next].value;
          startSelection(selectMode.modeId, value);
        }
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        setSelectIndex((selectIndex - 1 + roster.length) % roster.length);
      } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        setSelectIndex((selectIndex + 1) % roster.length);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        const value = roster[selectIndex]?.value;
        if (value) {
          startSelection(selectMode.modeId, value);
        }
      } else if (event.key === 'Escape') {
        event.preventDefault();
        setScreen('single');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, selectMode, selectIndex, startSelection]);

  if (screen === 'network' && networkPresent && adapter.networkScreen) {
    return adapter.networkScreen(core, () => setScreen('menu'));
  }

  if (screen === 'select' && selectMode?.select) {
    const roster = selectMode.select.roster;
    const confirmSelect = (i: number) => {
      const value = roster[i]?.value;
      if (!value) return;
      startSelection(selectMode.modeId, value);
    };
    return (
      <div
        className="duel-screen duel-select"
        style={config.menuBackground ? { backgroundImage: `url(${contentBase}${config.menuBackground}?v=${encodeURIComponent(core.assetVersion)})` } : undefined}
      >
        <header className="duel-header">
          <div>
            <div className="duel-kicker">{config.kicker}</div>
            <h1>{selectMode.select.title}</h1>
            <div className="duel-hint duel-hint-left">{selectMode.select.hint}</div>
          </div>
          <button type="button" className="duel-button is-ghost" onClick={() => setScreen('single')}>← НАЗАД</button>
        </header>
        <div className="duel-select-body">
          {config.logo && <img className="duel-logo" src={`${contentBase}${config.logo}?v=${encodeURIComponent(core.assetVersion)}`} alt={config.title} />}
          <div className="duel-roster">
            {roster.map((character, cardIndex) => (
              <button
                type="button"
                key={character.value}
                className={`duel-card${cardIndex === selectIndex ? ' is-selected' : ''}`}
                onMouseEnter={() => setSelectIndex(cardIndex)}
                onClick={() => confirmSelect(cardIndex)}
              >
                <img src={`${contentBase}${character.portrait}?v=${encodeURIComponent(core.assetVersion)}`} alt={character.label} draggable={false} />
                <span>{character.label}</span>
              </button>
            ))}
          </div>
          <div className="duel-hint">1–{roster.length} ВЫБОР · ← → НАВИГАЦИЯ · ENTER ПОДТВЕРДИТЬ</div>
          <button type="button" className="duel-button is-green duel-start" onClick={() => confirmSelect(selectIndex)}>
            ПОДТВЕРДИТЬ: {roster[selectIndex]?.label}
          </button>
        </div>
      </div>
    );
  }

  if (screen === 'game' && start && preparedGame) {
    const mode = findSingleMode(config.singleModes, start.modeId);
    const prepared = preparedGame;
    const isStandalone = mode && mode.kind !== 'story';
    const restartGame = () => {
      // После «ПРОДОЛЖИТЬ» выбранная героиня неизвестна (её нет в start):
      // возвращаем на выбор, не удаляя сейв до подтверждения.
      if (planStoryRestart(Boolean(storyMode?.select), start).kind === 'go-to-selection' && storyMode?.select) {
        setStart(null);
        setSelectMode({ modeId: storyMode.id, select: storyMode.select });
        setSelectIndex(0);
        setScreen('select');
        return;
      }
      clearCoreSession(prepared.game.story.id);
      // Сохраняем выбранного персонажа/флаги при рестарте.
      setStart((current) => current ? { ...current, resume: false, key: Date.now() } : null);
    };
    const gameOnExit = isStandalone
      ? () => { setStart(null); setSingleIndex(0); setScreen('single'); }
      : onExit;
    if (preparedErrors.length > 0) {
      return (
        <div className="duel-menu">
          <div className="duel-header">
            <div>
              <div className="duel-kicker">{config.kicker}</div>
              <h1>ОШИБКА ПОДГОТОВКИ РЕЖИМА</h1>
            </div>
            <button type="button" className="duel-button is-ghost" onClick={gameOnExit}>← НАЗАД</button>
          </div>
          <div className="duel-error" role="alert">{preparedErrors.join('; ')}</div>
        </div>
      );
    }
    if (!isPreparedGameReady(prepared, saveClearedKey, start.key)) return null;
    const gameProps: BookShellGameProps = {
      prepared,
      onExit: gameOnExit,
      onRestart: isStandalone ? undefined : restartGame,
      isStandalone: Boolean(isStandalone),
      saveProgress: mode?.kind === 'arcade' ? false : prepared.saveProgress,
      resume: mode?.kind === 'arcade' ? false : start.resume,
      runOptions: prepared.runOptions,
      endingExitLabel: mode?.kind === 'arcade' ? 'В МЕНЮ' : undefined,
      instruction: adapter.instruction?.(prepared.game),
    };
    if (renderGame) return <>{renderGame(gameProps)}</>;
    return <CoreGameScreen key={start.key} core={prepared.game} {...{
      onExit: gameProps.onExit,
      onRestart: gameProps.onRestart,
      saveProgress: gameProps.saveProgress,
      resume: gameProps.resume,
      runOptions: gameProps.runOptions,
      endingExitLabel: gameProps.endingExitLabel,
      instruction: gameProps.instruction,
    }} />;
  }

  if (screen === 'authors' && config.authorsScene) {
    const authorsCore = {
      ...core,
      story: { ...core.story, start: config.authorsScene },
    };
    return (
      <CoreGameScreen
        key={`authors:${core.id}`}
        core={authorsCore}
        saveProgress={false}
        instruction={adapter.instruction?.(authorsCore)}
        onExit={() => setScreen('menu')}
        initialAuthors
      />
    );
  }

  if (screen === 'menu' && adapter.customMenu) {
    const assetVersion = core.assetVersion ?? core.story.revision ?? core.id;
    return adapter.customMenu({
      core,
      hasSave: hasCoreSave(core.story.id),
      assetVersion,
      onContinue: () => startGame('story', true),
      onStartNew: () => {
        clearCoreSession(core.story.id);
        startGame('story', false);
      },
      onAuthors: () => setScreen('authors'),
    });
  }

  const title = screen === 'menu' ? 'ГЛАВНОЕ МЕНЮ'
    : screen === 'single' ? (menuStack.length > 0 ? menuStack[menuStack.length - 1].label : 'ОДИНОЧНАЯ ИГРА')
      : screen === 'options' ? 'ОПЦИИ'
        : screen === 'story-save' ? 'РЕЖИМ ИСТОРИИ'
          : config.title;

  return (
    <div className={`duel-screen duel-select duel-menu${config.menuClassName ? ` ${config.menuClassName}` : ''}`}>
      <header className="duel-header">
        <div>
          <div className="duel-kicker">{config.kicker}</div>
          <h1>{title}</h1>
        </div>
      </header>
      <div className="duel-menu-body" style={config.menuBackground ? { backgroundImage: `url(${contentBase}${config.menuBackground}?v=${encodeURIComponent(core.assetVersion)})`, backgroundSize: 'cover', backgroundPosition: config.menuBackgroundPosition ?? 'center top' } : undefined}>
        {config.logo && <img className="duel-logo" src={`${contentBase}${config.logo}?v=${encodeURIComponent(core.assetVersion)}`} alt={config.title} />}
        <div className="duel-menu-options">
          {items.map((label, optionIndex) => (
            <button
              key={label}
              type="button"
              className={`duel-menu-item${optionIndex === index ? ' is-selected' : ''}`}
              autoFocus={screen === 'options' && optionIndex === optionsIndex}
              onMouseEnter={screen === 'options' ? undefined : () => setIndex(optionIndex)}
              onClick={() => choose(optionIndex)}
            >
              <span>{optionIndex + 1}.</span> {label}
            </button>
          ))}
        </div>
        <div className="duel-hint">↑ ↓ ВЫБОР · ENTER ПОДТВЕРДИТЬ · ESC НАЗАД</div>
      </div>
    </div>
  );
}
