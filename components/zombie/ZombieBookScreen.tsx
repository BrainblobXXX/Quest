'use client';

import { useEffect, useMemo, useState } from 'react';
import CoreGameScreen from '@/components/screens/CoreGameScreen';
import { audio } from '@/lib/audio';
import { clearCoreSession } from '@/lib/coreStorage';
import type { LoadedCoreGame } from '@/lib/games-core';
import {
  ZOMBIE_DIFFICULTY_CHANGE_EVENT,
  ZOMBIE_DIFFICULTY_ITEMS,
  ZOMBIE_DIFFICULTY_STAMINA,
  ZOMBIE_DIFFICULTY_TITLES,
  loadZombieDifficulty,
  saveZombieDifficulty,
  zombieStartingStamina,
} from '@/lib/zombieDifficulty';
import {
  ZOMBIE_STORY_AMMO_CHANGE_EVENT,
  loadZombieStoryConsumeAmmo,
  saveZombieStoryConsumeAmmo,
  withZombieStoryAmmoOption,
} from '@/lib/zombieStoryAmmo';
import {
  ZOMBIE_STORY_AUTO_MEDKIT_CHANGE_EVENT,
  loadZombieStoryAutoMedkit,
  saveZombieStoryAutoMedkit,
  withZombieStoryAutoMedkitOption,
} from '@/lib/zombieStoryAutoMedkit';

type BookScreen = 'menu' | 'single' | 'story-save' | 'network' | 'network-host' | 'network-join' | 'arcade' | 'options' | 'game';

const MAIN_ITEMS = ['ОДИНОЧНАЯ ИГРА', 'СЕТЕВАЯ ИГРА'];
const SINGLE_ITEMS = ['РЕЖИМ ИСТОРИИ', 'АРКАДА', 'ОПЦИИ', 'НАЗАД'];
const STORY_SAVE_ITEMS = ['ПРОДОЛЖИТЬ', 'НАЧАТЬ ЗАНОВО', 'НАЗАД'];
const NETWORK_ITEMS = ['СОЗДАТЬ СЕРВЕР', 'ВВЕСТИ КОД СЕРВЕРА', 'НАЗАД'];
const ARCADE_STORY_ID = 'zombie-arcade';

function hasCoreSave(storyId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(`quest:core:${storyId}`));
  } catch {
    return false;
  }
}

export function ZombieBookScreen({ core, onExit }: { core: LoadedCoreGame; onExit: () => void }) {
  const contentBase = `${core.assetBase}assets/`;
  const [screen, setScreen] = useState<BookScreen>('menu');
  const [mainIndex, setMainIndex] = useState(0);
  const [singleIndex, setSingleIndex] = useState(0);
  const [storySaveIndex, setStorySaveIndex] = useState(0);
  const [networkIndex, setNetworkIndex] = useState(0);
  const [optionsIndex, setOptionsIndex] = useState(0);
  const [difficulty, setDifficulty] = useState(() => loadZombieDifficulty());
  const [consumeAmmo, setConsumeAmmo] = useState(() => loadZombieStoryConsumeAmmo());
  const [autoMedkit, setAutoMedkit] = useState(() => loadZombieStoryAutoMedkit());
  const [start, setStart] = useState<{ key: number; resume: boolean } | null>(null);
  const [networkCode, setNetworkCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [networkError, setNetworkError] = useState('');

  const arcadeCore = useMemo<LoadedCoreGame>(() => ({
    ...core,
    story: {
      ...core.story,
      id: ARCADE_STORY_ID,
      title: 'АРКАДА · КРОВЬ ЗОМБИ',
      start: 'arcade',
      scenes: {
        arcade: {
          id: 'arcade',
          title: 'АРКАДА · КРОВЬ ЗОМБИ',
          text: '',
          activity: {
            type: 'arcade-mini-battle',
            id: 'arcade',
            autoStart: true,
            config: { contest: 'zombie-blood', difficulty },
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
  }), [core, difficulty]);

  const storyCore = useMemo<LoadedCoreGame>(() => {
    const story = withZombieStoryAutoMedkitOption(withZombieStoryAmmoOption(core.story, consumeAmmo), autoMedkit);
    const stamina = story.stats?.stamina;
    if (!stamina) return { ...core, story };
    return {
      ...core,
      story: {
        ...story,
        stats: {
          ...story.stats,
          stamina: { ...stamina, initial: zombieStartingStamina(difficulty) },
        },
      },
    };
  }, [core, difficulty, consumeAmmo, autoMedkit]);

  // Меню «Крови зомби» тоже использует тему книги, а не только CoreGameScreen.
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
    const onDifficultyChange = () => setDifficulty(loadZombieDifficulty());
    const onAmmoChange = () => setConsumeAmmo(loadZombieStoryConsumeAmmo());
    const onAutoMedkitChange = () => setAutoMedkit(loadZombieStoryAutoMedkit());
    window.addEventListener(ZOMBIE_DIFFICULTY_CHANGE_EVENT, onDifficultyChange);
    window.addEventListener(ZOMBIE_STORY_AMMO_CHANGE_EVENT, onAmmoChange);
    window.addEventListener(ZOMBIE_STORY_AUTO_MEDKIT_CHANGE_EVENT, onAutoMedkitChange);
    window.addEventListener('storage', onDifficultyChange);
    window.addEventListener('storage', onAmmoChange);
    window.addEventListener('storage', onAutoMedkitChange);
    return () => {
      window.removeEventListener(ZOMBIE_DIFFICULTY_CHANGE_EVENT, onDifficultyChange);
      window.removeEventListener(ZOMBIE_STORY_AMMO_CHANGE_EVENT, onAmmoChange);
      window.removeEventListener(ZOMBIE_STORY_AUTO_MEDKIT_CHANGE_EVENT, onAutoMedkitChange);
      window.removeEventListener('storage', onDifficultyChange);
      window.removeEventListener('storage', onAmmoChange);
      window.removeEventListener('storage', onAutoMedkitChange);
    };
  }, []);

  const difficultyChoices = ZOMBIE_DIFFICULTY_ITEMS.map((item) =>
    `${ZOMBIE_DIFFICULTY_TITLES[item]} — ${ZOMBIE_DIFFICULTY_STAMINA[item]} ЖИЗНЕЙ${item === difficulty ? ' · ВЫБРАНО' : ''}`);
  const optionsItems = [
    ...difficultyChoices,
    `РАСХОД ПАТРОНОВ В ИСТОРИИ — ${consumeAmmo ? 'ВКЛЮЧЕН' : 'ВЫКЛЮЧЕН'}`,
    `АВТОЛЕЧЕНИЕ ПРИ 0 ЗДОРОВЬЯ — ${autoMedkit ? 'ВКЛЮЧЕНО' : 'ВЫКЛЮЧЕНО'}`,
    'НАЗАД',
  ];

  useEffect(() => {
    if (screen === 'game' || screen === 'arcade') return;
    audio.playMusic(`${core.assetBase}music/zombieblood-tense.mp3`, 0.8, true);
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
    if (index === 0) {
      chooseStory();
      return;
    }
    if (index === 1) {
      clearCoreSession(ARCADE_STORY_ID);
      setScreen('arcade');
      return;
    }
    if (index === 2) {
      setOptionsIndex(Math.max(0, ZOMBIE_DIFFICULTY_ITEMS.indexOf(difficulty)));
      setScreen('options');
      return;
    }
    setScreen('menu');
  };

  const chooseOption = (index: number) => {
    const next = ZOMBIE_DIFFICULTY_ITEMS[index];
    if (next) {
      if (next !== difficulty) {
        // Сложность — часть нового забега аркады. Старый сейв иначе
        // продолжит игру с прежней сложностью и прежним запасом жизней.
        clearCoreSession(ARCADE_STORY_ID);
      }
      setOptionsIndex(index);
      setDifficulty(next);
      saveZombieDifficulty(next);
      return;
    }
    if (index === ZOMBIE_DIFFICULTY_ITEMS.length) {
      const nextAmmo = !consumeAmmo;
      setOptionsIndex(index);
      setConsumeAmmo(nextAmmo);
      saveZombieStoryConsumeAmmo(nextAmmo);
      return;
    }
    if (index === ZOMBIE_DIFFICULTY_ITEMS.length + 1) {
      const nextAutoMedkit = !autoMedkit;
      setOptionsIndex(index);
      setAutoMedkit(nextAutoMedkit);
      saveZombieStoryAutoMedkit(nextAutoMedkit);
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
    if (screen === 'game' || screen === 'arcade' || screen === 'network-host' || screen === 'network-join') return;
    const items = screen === 'menu' ? MAIN_ITEMS : screen === 'single' ? SINGLE_ITEMS : screen === 'story-save' ? STORY_SAVE_ITEMS : screen === 'options' ? optionsItems : NETWORK_ITEMS;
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
        else if (screen === 'options' || screen === 'story-save') setScreen('single');
        else setScreen('menu');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, mainIndex, singleIndex, storySaveIndex, networkIndex, optionsIndex, difficulty, consumeAmmo, autoMedkit, optionsItems, onExit]);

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

  if (screen === 'game') {
    return (
      <CoreGameScreen
        key={`zombie:${start?.key ?? 0}`}
        core={storyCore}
        onExit={onExit}
        onRestart={() => {
          clearCoreSession(core.story.id);
          setStart({ key: Date.now(), resume: false });
        }}
      />
    );
  }

  if (screen === 'arcade') {
    return <CoreGameScreen key="zombie-arcade" core={arcadeCore} saveProgress={false} onExit={() => setScreen('single')} />;
  }

  const items = screen === 'network' ? NETWORK_ITEMS : screen === 'network-host' || screen === 'network-join' ? [] : screen === 'menu' ? MAIN_ITEMS : screen === 'single' ? SINGLE_ITEMS : screen === 'options' ? optionsItems : STORY_SAVE_ITEMS;
  const index = screen === 'network' ? networkIndex : screen === 'menu' ? mainIndex : screen === 'single' ? singleIndex : screen === 'options' ? optionsIndex : storySaveIndex;
  const setIndex = screen === 'network' ? setNetworkIndex : screen === 'menu' ? setMainIndex : screen === 'single' ? setSingleIndex : screen === 'options' ? setOptionsIndex : setStorySaveIndex;
  const choose = screen === 'network' ? chooseNetwork : screen === 'menu' ? chooseMain : screen === 'single' ? chooseSingle : screen === 'options' ? chooseOption : chooseStorySave;

  return (
    <div className="duel-screen duel-select duel-menu">
      <header className="duel-header">
        <div>
          <div className="duel-kicker">КРОВЬ ЗОМБИ · RELEASE</div>
          <h1>
            {screen === 'menu' ? 'ГЛАВНОЕ МЕНЮ'
              : screen === 'single' ? 'ОДИНОЧНАЯ ИГРА'
                : screen === 'story-save' ? 'РЕЖИМ ИСТОРИИ'
                  : screen === 'network' ? 'СЕТЕВАЯ ИГРА'
                    : screen === 'network-host' ? 'СОЗДАТЬ СЕРВЕР'
                      : screen === 'options' ? 'ОПЦИИ'
                        : screen === 'network-join' ? 'ВВЕСТИ КОД СЕРВЕРА'
                        : 'КРОВЬ ЗОМБИ'}
          </h1>
        </div>
      </header>
      <div className="duel-menu-body" style={{ backgroundImage: `url(${contentBase}game/zombie-menu-bg.webp?v=${encodeURIComponent(core.assetVersion)})`, backgroundSize: 'cover', backgroundPosition: 'center top' }}>
        <img className="duel-logo" src={`${contentBase}game/zombie-logo.webp?v=${encodeURIComponent(core.assetVersion)}`} alt="Кровь зомби" />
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
                  autoFocus={screen === 'options' && optionIndex === optionsIndex}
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
