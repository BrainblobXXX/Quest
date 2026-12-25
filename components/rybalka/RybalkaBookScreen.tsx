'use client';

import { useEffect, useMemo, useState } from 'react';
import CoreGameScreen from '@/components/screens/CoreGameScreen';
import { RybalkaNetworkScreen } from '@/components/rybalka/RybalkaNetworkScreen';
import { audio } from '@/lib/audio';
import { clearCoreSession } from '@/lib/coreStorage';
import { FISHING_HINT_CHANGE_EVENT, loadFishingHint, saveFishingHint } from '@/lib/fishingSettings';
import type { LoadedCoreGame } from '@/lib/games-core';

type BookScreen = 'menu' | 'single' | 'story-save' | 'network' | 'network-host' | 'network-join' | 'competition' | 'options' | 'game';

const MAIN_ITEMS = ['ОДИНОЧНАЯ ИГРА', 'СЕТЕВАЯ ИГРА'];
const SINGLE_ITEMS = ['РЕЖИМ ИСТОРИИ', 'СОРЕВНОВАНИЕ С БОТОМ', 'ОПЦИИ', 'НАЗАД'];
const COMPETITION_STORY_ID = 'rybalka-competition';
const STORY_SAVE_ITEMS = ['ПРОДОЛЖИТЬ', 'НАЧАТЬ ЗАНОВО', 'НАЗАД'];
const NETWORK_ITEMS = ['СОЗДАТЬ СЕРВЕР', 'ВВЕСТИ КОД СЕРВЕРА', 'НАЗАД'];

function hasCoreSave(storyId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(`quest:core:${storyId}`));
  } catch {
    return false;
  }
}

export function RybalkaBookScreen({ core, onExit }: { core: LoadedCoreGame; onExit: () => void }) {
  const contentBase = `${core.assetBase}assets/`;
  const [screen, setScreen] = useState<BookScreen>('menu');
  const [mainIndex, setMainIndex] = useState(0);
  const [singleIndex, setSingleIndex] = useState(0);
  const [storySaveIndex, setStorySaveIndex] = useState(0);
  const [networkIndex, setNetworkIndex] = useState(0);
  const [start, setStart] = useState<{ key: number; resume: boolean } | null>(null);
  const [networkCode, setNetworkCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [networkError, setNetworkError] = useState('');
  const [optionsIndex, setOptionsIndex] = useState(0);
  const [fishingHint, setFishingHint] = useState(() => loadFishingHint());

  useEffect(() => {
    const onHintChange = () => setFishingHint(loadFishingHint());
    window.addEventListener(FISHING_HINT_CHANGE_EVENT, onHintChange);
    window.addEventListener('storage', onHintChange);
    return () => {
      window.removeEventListener(FISHING_HINT_CHANGE_EVENT, onHintChange);
      window.removeEventListener('storage', onHintChange);
    };
  }, []);

  const competitionCore = useMemo<LoadedCoreGame>(() => ({
    ...core,
    story: {
      ...core.story,
      id: COMPETITION_STORY_ID,
      title: 'СОРЕВНОВАНИЕ С БОТОМ',
      start: 'competition',
      scenes: {
        competition: {
          id: 'competition',
          title: 'СОРЕВНОВАНИЕ С БОТОМ',
          text: '',
          music: 'assets/sounds/music/fishing1.mp3',
          activity: {
            type: 'duel-competition',
            id: 'competition',
            autoStart: true,
            config: { contest: 'rybalka', targetScore: 3 },
          },
        },
      },
      stats: {},
      items: {},
      effects: {},
      map: undefined,
      hiddenCounters: [],
      initial: { counters: {} },
    },
  }), [core]);

  // Меню и сетевая часть «Рыбалки» тоже используют тему книги.
  useEffect(() => {
    const theme = core.theme ?? core.story.theme ?? core.id;
    const previousTheme = document.body.dataset.bookTheme;
    document.body.dataset.bookTheme = theme;
    let style: HTMLStyleElement | undefined;
    if (core.themeCssText) {
      style = document.createElement('style');
      style.dataset.bookTheme = theme;
      style.textContent = core.themeCssText;
      document.head.appendChild(style);
    }
    return () => {
      style?.remove();
      if (previousTheme) document.body.dataset.bookTheme = previousTheme;
      else delete document.body.dataset.bookTheme;
    };
  }, [core.id, core.story.theme, core.theme, core.themeCssText]);

  useEffect(() => {
    if (screen === 'game' || screen === 'competition' || screen === 'network') return;
    audio.playMusic(`${contentBase}sounds/music/fishing1.mp3`, 0.8, true);
  }, [screen, contentBase]);

  const chooseStory = () => {
    if (hasCoreSave(core.story.id)) {
      setStorySaveIndex(0);
      setScreen('story-save');
      return;
    }
    clearCoreSession(core.story.id);
    setStart({ key: Date.now(), resume: false });
    setScreen('game');
  };

  const chooseMain = (index: number) => {
    if (index === 0) {
      setSingleIndex(0);
      setScreen('single');
      return;
    }
    setNetworkIndex(0);
    setScreen('network');
  };

  const chooseSingle = (index: number) => {
    if (index === 0) chooseStory();
    else if (index === 1) {
      clearCoreSession(COMPETITION_STORY_ID);
      setScreen('competition');
    } else if (index === 2) {
      setOptionsIndex(0);
      setScreen('options');
    } else {
      setScreen('menu');
    }
  };

  const chooseOption = (index: number) => {
    if (index === 0) {
      const next = !fishingHint;
      setFishingHint(next);
      saveFishingHint(next);
      return;
    }
    setScreen('single');
  };

  const chooseStorySave = (index: number) => {
    if (index === 0) {
      setStart({ key: Date.now(), resume: true });
      setScreen('game');
      return;
    }
    if (index === 1) {
      clearCoreSession(core.story.id);
      setStart({ key: Date.now(), resume: false });
      setScreen('game');
      return;
    }
    setScreen('single');
  };

  const chooseNetwork = (index: number) => {
    setNetworkError('');
    if (index === 2) {
      setScreen('menu');
      return;
    }
    if (index === 0) {
      const code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
      setNetworkCode(code);
      setScreen('network-host');
      return;
    }
    setJoinCode('');
    setScreen('network-join');
  };

  useEffect(() => {
    if (screen === 'game' || screen === 'competition' || screen === 'network' || screen === 'network-host' || screen === 'network-join') return;
    const optionItems = [`ВЫВОДИТЬ ПОДСКАЗКУ В МИНИ ИГРЕ: ${fishingHint ? 'ДА' : 'НЕТ'}`, 'НАЗАД'];
    const items = screen === 'menu' ? MAIN_ITEMS : screen === 'single' ? SINGLE_ITEMS : screen === 'story-save' ? STORY_SAVE_ITEMS : screen === 'options' ? optionItems : NETWORK_ITEMS;
    const index = screen === 'menu' ? mainIndex : screen === 'single' ? singleIndex : screen === 'story-save' ? storySaveIndex : screen === 'options' ? optionsIndex : networkIndex;
    const setIndex = screen === 'menu' ? setMainIndex : screen === 'single' ? setSingleIndex : screen === 'story-save' ? setStorySaveIndex : screen === 'options' ? setOptionsIndex : setNetworkIndex;
    const choose = screen === 'menu' ? chooseMain : screen === 'single' ? chooseSingle : screen === 'story-save' ? chooseStorySave : screen === 'options' ? chooseOption : chooseNetwork;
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
        else setScreen(screen === 'story-save' ? 'single' : 'menu');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, mainIndex, singleIndex, storySaveIndex, networkIndex, optionsIndex, fishingHint, onExit]);

  useEffect(() => {
    if (screen !== 'network-host' && screen !== 'network-join') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setScreen('network');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen]);

  if (screen === 'network') {
    return <RybalkaNetworkScreen core={core} onExit={() => setScreen('menu')} />;
  }

  if (screen === 'competition') {
    return <CoreGameScreen key="rybalka-competition" core={competitionCore} onExit={() => setScreen('single')} />;
  }

  if (screen === 'game') {
    return (
      <CoreGameScreen
        key={`rybalka:${start?.key ?? 0}`}
        core={core}
        onExit={onExit}
        onRestart={() => {
          clearCoreSession(core.story.id);
          setStart({ key: Date.now(), resume: false });
        }}
      />
    );
  }

  const optionsItems = [`ВЫВОДИТЬ ПОДСКАЗКУ В МИНИ ИГРЕ: ${fishingHint ? 'ДА' : 'НЕТ'}`, 'НАЗАД'];
  const items = screen === 'network-host' || screen === 'network-join' ? [] : screen === 'menu' ? MAIN_ITEMS : screen === 'single' ? SINGLE_ITEMS : screen === 'options' ? optionsItems : STORY_SAVE_ITEMS;
  const index = screen === 'menu' ? mainIndex : screen === 'single' ? singleIndex : screen === 'options' ? optionsIndex : storySaveIndex;
  const setIndex = screen === 'menu' ? setMainIndex : screen === 'single' ? setSingleIndex : screen === 'options' ? setOptionsIndex : setStorySaveIndex;
  const choose = screen === 'menu' ? chooseMain : screen === 'single' ? chooseSingle : screen === 'options' ? chooseOption : chooseStorySave;

  return (
    <div className="duel-screen duel-select duel-menu rybalka-menu">
      <header className="duel-header">
        <div>
          <div className="duel-kicker">РЫБАЛКА · RELEASE</div>
          <h1>
            {screen === 'menu' ? 'ГЛАВНОЕ МЕНЮ'
              : screen === 'single' ? 'ОДИНОЧНАЯ ИГРА'
                : screen === 'story-save' ? 'РЕЖИМ ИСТОРИИ'
                  : screen === 'network-host' ? 'СОЗДАТЬ СЕРВЕР'
                      : screen === 'options' ? 'ОПЦИИ'
                        : screen === 'network-join' ? 'ВВЕСТИ КОД СЕРВЕРА'
                        : 'РЫБАЛКА'}
          </h1>
        </div>
      </header>
      <div
        className="duel-menu-body"
        style={{
          backgroundImage: `url(${contentBase}game/rybalka-menu-bg.webp?v=${encodeURIComponent(core.assetVersion)})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center top',
        }}
      >
        <img
          className="duel-logo"
          src={`${contentBase}game/rybalka-logo.webp?v=${encodeURIComponent(core.assetVersion)}`}
          alt="Рыбалка"
        />
        {screen === 'network-host' ? (
          <>
            <div className="duel-kicker">КОД ДЛЯ ВТОРОГО ИГРОКА</div>
            <div className="duel-server-code">{networkCode}</div>
            <p className="duel-waiting">СЕТЕВАЯ ИГРА ДЛЯ ЭТОЙ КНИГИ ПОКА НЕ РЕАЛИЗОВАНА</p>
            <button type="button" className="duel-button is-ghost" onClick={() => setScreen('network')}>НАЗАД</button>
          </>
        ) : screen === 'network-join' ? (
          <>
            <div className="duel-kicker">ВВЕДИТЕ КОД СЕРВЕРА</div>
            <input
              className="duel-input"
              autoFocus
              maxLength={6}
              value={joinCode}
              onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  setNetworkError('СЕТЕВАЯ ИГРА ДЛЯ ЭТОЙ КНИГИ ПОКА НЕ РЕАЛИЗОВАНА');
                }
              }}
            />
            <button
              type="button"
              className="duel-button is-green"
              onClick={() => setNetworkError('СЕТЕВАЯ ИГРА ДЛЯ ЭТОЙ КНИГИ ПОКА НЕ РЕАЛИЗОВАНА')}
            >
              ВВЕСТИ
            </button>
            {networkError && <p className="duel-error">{networkError}</p>}
            <button type="button" className="duel-button is-ghost" onClick={() => setScreen('network')}>НАЗАД</button>
          </>
        ) : (
          <>
            <div className="duel-menu-options">
              {items.map((label, optionIndex) => (
                <button
                  key={label}
                  type="button"
                  className={`duel-menu-item${optionIndex === index ? ' is-selected' : ''}`}
                  autoFocus={screen === 'options' && optionIndex === 0}
                  onMouseEnter={screen === 'options' ? undefined : () => setIndex(optionIndex)}
                  onClick={() => choose(optionIndex)}
                >
                  <span>{optionIndex + 1}.</span> {label}
                </button>
              ))}
            </div>
            <div className="duel-hint">↑ ↓ ВЫБОР · ENTER ПОДТВЕРДИТЬ · ESC НАЗАД</div>
          </>
        )}
      </div>
    </div>
  );
}
