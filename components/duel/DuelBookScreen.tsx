'use client';

import { useEffect, useMemo, useState } from 'react';
import CoreGameScreen from '@/components/screens/CoreGameScreen';
import { DuelNetworkScreen } from '@/components/duel/DuelNetworkScreen';
import { FIGHTER_CHARACTERS, FIGHTER_LABELS, FIGHTER_PORTRAITS } from '@/lib/duel/config';
import { clearCoreSession } from '@/lib/coreStorage';
import { audio } from '@/lib/audio';
import { preloadDuelStoryAssets } from '@/lib/duel/preload';
import { duelMenuTrackUrls } from '@/lib/duel/soundtrack';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { FighterCharacter } from '@/lib/duel/types';

type BookScreen = 'menu' | 'single' | 'story-save' | 'story-select' | 'bot-select' | 'network' | 'game';
type StoryHeroine = 'alt_girl' | 'bimbo' | 'normie';
const STORY_HEROINES: readonly StoryHeroine[] = ['alt_girl', 'bimbo', 'normie'];
const MAIN_ITEMS = ['ОДИНОЧНАЯ ИГРА', 'ИГРА ПО СЕТИ'];
const SINGLE_ITEMS = ['РЕЖИМ ИСТОРИИ', 'БИТВА С БОТОМ', 'НАЗАД'];
const STORY_SAVE_ITEMS = ['ПРОДОЛЖИТЬ', 'НАЧАТЬ ЗАНОВО', 'НАЗАД'];

function asset(base: string, path: string) {
  return `${base}${path}`;
}

function hasCoreSave(storyId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(`quest:core:${storyId}`));
  } catch {
    return false;
  }
}

export function DuelBookScreen({ core, onExit }: { core: LoadedCoreGame; onExit: () => void }) {
  const [screen, setScreen] = useState<BookScreen>('menu');
  const [mainIndex, setMainIndex] = useState(0);
  const [singleIndex, setSingleIndex] = useState(0);
  const [storySaveIndex, setStorySaveIndex] = useState(0);
  const [heroineIndex, setHeroineIndex] = useState(0);
  const [botIndex, setBotIndex] = useState(0);
  const [start, setStart] = useState<{ scene: string; flags: Record<string, string>; key: number; resume?: boolean } | null>(null);
  const contentBase = `${core.assetBase}assets/`;

  useEffect(() => {
    void preloadDuelStoryAssets(core.story, contentBase, core.assetVersion);
  }, [core.story, core.assetVersion, contentBase]);

  useEffect(() => {
    if (screen === 'game') return;
    audio.playMusicPlaylist(duelMenuTrackUrls(contentBase), 1.2);
  }, [screen, contentBase]);

  const storyCore = useMemo<LoadedCoreGame>(() => {
    if (!start) return core;
    if (start.resume) return { ...core, assetBase: contentBase };
    return {
      ...core,
      assetBase: contentBase,
      story: {
        ...core.story,
        start: start.scene,
        initial: {
          ...core.story.initial,
          flags: { ...(core.story.initial?.flags ?? {}), ...start.flags },
        },
      },
    };
  }, [core, start, contentBase]);

  const begin = (scene: string, flags: Record<string, string>) => {
    clearCoreSession(core.id);
    setStart({ scene, flags, key: Date.now() });
    setScreen('game');
  };

  const chooseMain = (index: number) => {
    if (index === 0) { setSingleIndex(0); setScreen('single'); }
    else if (index === 1) setScreen('network');
  };

  const chooseSingle = (index: number) => {
    if (index === 0) {
      if (hasCoreSave(core.story.id)) {
        setStorySaveIndex(0);
        setScreen('story-save');
      } else {
        setStart(null);
        setHeroineIndex(0);
        setScreen('story-select');
      }
    }
    else if (index === 1) { setBotIndex(0); setScreen('bot-select'); }
    else setScreen('menu');
  };

  const chooseStorySave = (index: number) => {
    if (index === 0) {
      setStart({ scene: 'chapter_1', flags: {}, key: Date.now(), resume: true });
      setScreen('game');
      return;
    }
    if (index === 1) {
      clearCoreSession(core.story.id);
      setStart(null);
      setHeroineIndex(0);
      setScreen('story-select');
      return;
    }
    setScreen('single');
  };

  const chooseHeroine = (index: number) => {
    const heroine = STORY_HEROINES[index];
    if (heroine) begin('chapter_1', { heroine });
  };

  const chooseBot = (index: number) => {
    const character = FIGHTER_CHARACTERS[index];
    if (character) {
      const opponent = FIGHTER_CHARACTERS[Math.floor(Math.random() * FIGHTER_CHARACTERS.length)];
      begin('bot_battle', { botPlayer: character, botOpponent: opponent });
    }
  };

  useEffect(() => {
    if (screen === 'game' || screen === 'network') return;
    const items = screen === 'menu' ? MAIN_ITEMS : screen === 'single' ? SINGLE_ITEMS : screen === 'story-save' ? STORY_SAVE_ITEMS : screen === 'story-select' ? STORY_HEROINES : FIGHTER_CHARACTERS;
    const index = screen === 'menu' ? mainIndex : screen === 'single' ? singleIndex : screen === 'story-save' ? storySaveIndex : screen === 'story-select' ? heroineIndex : botIndex;
    const setIndex = screen === 'menu' ? setMainIndex : screen === 'single' ? setSingleIndex : screen === 'story-save' ? setStorySaveIndex : screen === 'story-select' ? setHeroineIndex : setBotIndex;
    const choose = screen === 'menu' ? chooseMain : screen === 'single' ? chooseSingle : screen === 'story-save' ? chooseStorySave : screen === 'story-select' ? chooseHeroine : chooseBot;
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
        else setScreen(screen === 'single' ? 'menu' : screen === 'story-save' ? 'single' : screen === 'story-select' || screen === 'bot-select' ? 'single' : 'menu');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, mainIndex, singleIndex, storySaveIndex, heroineIndex, botIndex, onExit]);

  if (screen === 'game' && start) {
    const restartToSelect = () => {
      clearCoreSession(core.id);
      const wasBot = start.scene === 'bot_battle';
      setStart(null);
      if (wasBot) {
        setBotIndex(0);
        setScreen('bot-select');
      } else {
        setHeroineIndex(0);
        setScreen('story-select');
      }
    };
    return <CoreGameScreen key={start.key} core={storyCore} onExit={onExit} onRestart={restartToSelect} />;
  }

  if (screen === 'network') {
    return <DuelNetworkScreen core={core} onExit={() => setScreen('menu')} />;
  }

  if (screen === 'story-select' || screen === 'bot-select') {
    const roster: readonly FighterCharacter[] = screen === 'story-select' ? STORY_HEROINES : FIGHTER_CHARACTERS;
    const index = screen === 'story-select' ? heroineIndex : botIndex;
    return (
      <div className="duel-screen duel-select" style={{ backgroundImage: `url(${asset(contentBase, 'game/character-select-bg.webp')})` }}>
        <header className="duel-header">
          <div>
            <div className="duel-kicker">ФАЙТИНГ НА РАЙОНЕ · RELEASE</div>
            <h1>{screen === 'story-select' ? 'ВЫБЕРИ ГЕРОИНЮ' : 'ВЫБЕРИ БОЙЦА'}</h1>
            <div className="duel-hint duel-hint-left">{screen === 'story-select' ? 'ИСТОРИЯ · ТРИ СУДЬБЫ' : 'ТРЕНИРОВОЧНЫЙ БОЙ ПРОТИВ БОТА'}</div>
          </div>
          <button type="button" className="duel-button is-ghost" onClick={() => setScreen('single')}>← НАЗАД</button>
        </header>
        <div className="duel-select-body">
          <img className="duel-logo" src={asset(contentBase, 'game/na-rayone.webp')} alt="Файтинг на районе" />
          <div className={`duel-roster${screen === 'story-select' ? ' is-story' : ''}`}>
            {roster.map((character, cardIndex) => (
              <button
                type="button"
                key={character}
                className={`duel-card${cardIndex === index ? ' is-selected' : ''}`}
                onMouseEnter={() => (screen === 'story-select' ? setHeroineIndex(cardIndex) : setBotIndex(cardIndex))}
                onClick={() => (screen === 'story-select' ? chooseHeroine(cardIndex) : chooseBot(cardIndex))}
              >
                <img src={asset(contentBase, FIGHTER_PORTRAITS[character])} alt={FIGHTER_LABELS[character]} draggable={false} />
                <span>{FIGHTER_LABELS[character]}</span>
              </button>
            ))}
          </div>
          <div className="duel-hint">{screen === 'story-select' ? '1–3 ВЫБОР · ← → НАВИГАЦИЯ · ENTER ПОДТВЕРДИТЬ' : '1–7 ВЫБОР · ← → НАВИГАЦИЯ · ENTER ПОДТВЕРДИТЬ'}</div>
          <button type="button" className="duel-button is-green duel-start" onClick={() => (screen === 'story-select' ? chooseHeroine(index) : chooseBot(index))}>
            ПОДТВЕРДИТЬ: {FIGHTER_LABELS[roster[index]]}
          </button>
        </div>
      </div>
    );
  }

  const items = screen === 'story-save' ? STORY_SAVE_ITEMS : screen === 'menu' ? MAIN_ITEMS : SINGLE_ITEMS;
  const index = screen === 'story-save' ? storySaveIndex : screen === 'menu' ? mainIndex : singleIndex;
  const choose = screen === 'story-save' ? chooseStorySave : screen === 'menu' ? chooseMain : chooseSingle;
  const setIndex = screen === 'story-save' ? setStorySaveIndex : screen === 'menu' ? setMainIndex : setSingleIndex;
  return (
    <div className="duel-screen duel-select duel-menu" style={{ backgroundImage: `url(${asset(contentBase, 'game/character-select-bg.webp')})` }}>
      <header className="duel-header">
        <div>
          <div className="duel-kicker">ФАЙТИНГ НА РАЙОНЕ · RELEASE</div>
          <h1>{screen === 'menu' ? 'ГЛАВНОЕ МЕНЮ' : screen === 'story-save' ? 'РЕЖИМ ИСТОРИИ' : 'ОДИНОЧНАЯ ИГРА'}</h1>
        </div>
        <button type="button" className="duel-button is-ghost" onClick={onExit}>← В БИБЛИОТЕКУ</button>
      </header>
      <div className="duel-menu-body">
        <img className="duel-logo" src={asset(contentBase, 'game/na-rayone.webp')} alt="Файтинг на районе" />
        <div className="duel-menu-options">
          {items.map((label, optionIndex) => (
            <button
              key={label}
              type="button"
              className={`duel-menu-item${optionIndex === index ? ' is-selected' : ''}`}
              onMouseEnter={() => setIndex(optionIndex)}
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
