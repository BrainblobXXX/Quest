'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { RybalkaCompetitionView } from '@/components/rybalka/RybalkaCompetitionView';
import { type CoreState, type CoreStory } from '@/lib/core';
import { duelCompetitionPlugin, rybalkaFishingPlugin, type DuelCompetitionState, type DuelCompetitionViewState } from '@/lib/books/rybalka/plugins';
import { createGenericRegistry } from '@/lib/mechanics';
import { CoreRoomGuest, CoreRoomHost } from '@/lib/room/CoreRoomAdapter';
import { audio } from '@/lib/audio';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { PeerRuntimeConfig } from '@/lib/net/peer';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from({ length: 8 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
const registry = createGenericRegistry([rybalkaFishingPlugin, duelCompetitionPlugin]);

type View = 'menu' | 'host' | 'join' | 'game';

function viewStateFromCore(state: CoreState | null): DuelCompetitionViewState | null {
  const activity = state?.activity;
  if (!activity || activity.pluginId !== 'duel-competition') return null;
  const model = duelCompetitionPlugin.view?.(activity.state as DuelCompetitionState);
  const node = model?.body.find((item) => item.type === 'activity');
  return node?.type === 'activity' && node.state
    ? node.state as DuelCompetitionViewState
    : null;
}

export function RybalkaNetworkScreen({ core, onExit }: { core: LoadedCoreGame; onExit: () => void }) {
  const base = `${core.assetBase}assets/`;
  const menuBackground = { backgroundImage: `url(${base}game/rybalka-menu-bg.webp)`, backgroundSize: 'cover', backgroundPosition: 'center top' };
  const [view, setView] = useState<View>('menu');
  const [code, setCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [role, setRole] = useState<'host' | 'guest' | null>(null);
  const [state, setState] = useState<CoreState | null>(null);
  const [peerConfig, setPeerConfig] = useState<PeerRuntimeConfig | undefined>();
  const [peerConfigReady, setPeerConfigReady] = useState(false);
  const hostRef = useRef<CoreRoomHost | null>(null);
  const guestRef = useRef<CoreRoomGuest | null>(null);
  const closingRef = useRef(false);
  const hostStartedRef = useRef(false);

  const story = useMemo<CoreStory>(() => ({
    ...core.story,
    id: 'rybalka-competition-pvp',
    title: 'РЫБАЦКОЕ СОРЕВНОВАНИЕ',
    start: 'competition',
    scenes: {
      competition: {
        id: 'competition',
        title: 'РЫБАЦКОЕ СОРЕВНОВАНИЕ',
        text: '',
        music: 'assets/sounds/music/fishing1.mp3',
        activity: {
          type: 'duel-competition',
          id: 'competition',
          autoStart: true,
          config: { contest: 'rybalka', mode: 'pvp', targetScore: 3 },
        },
      },
    },
    stats: {},
    items: {},
    effects: {},
    map: undefined,
    hiddenCounters: [],
    initial: { counters: {} },
  }), [core]);

  useEffect(() => {
    let alive = true;
    fetch('/api/peer-config', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((config: PeerRuntimeConfig | null) => {
        if (alive && config?.host) setPeerConfig(config);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setPeerConfigReady(true);
      });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (view !== 'game') audio.playMusic(`${base}sounds/music/fishing1.mp3`, 0.8, true);
  }, [view, base]);

  useEffect(() => () => {
    closingRef.current = true;
    hostRef.current?.close();
    guestRef.current?.close();
    hostRef.current = null;
    guestRef.current = null;
  }, []);

  const closeConnections = () => {
    closingRef.current = true;
    hostRef.current?.close();
    guestRef.current?.close();
    hostRef.current = null;
    guestRef.current = null;
    hostStartedRef.current = false;
  };

  const returnToMenu = () => {
    closeConnections();
    closingRef.current = false;
    setState(null);
    setError('');
    setStatus('');
    setView('menu');
  };

  const startHost = () => {
    if (!peerConfigReady) return;
    closeConnections();
    closingRef.current = false;
    hostStartedRef.current = false;
    setError('');
    setState(null);
    const nextCode = makeCode();
    setCode(nextCode);
    setRole('host');
    setStatus('ОЖИДАЕМ ВТОРОГО ИГРОКА…');
    setView('host');
    hostRef.current = new CoreRoomHost({
      code: nextCode,
      story,
      registry,
      startScene: 'competition',
      peer: peerConfig,
      onConnected: () => {
        if (closingRef.current) return;
        setStatus('ПРОВЕРКА ГОСТЯ…');
      },
      onHandshake: () => {
        if (closingRef.current) return;
        setStatus('ГОСТЬ ПОДКЛЮЧИЛСЯ');
        if (!hostStartedRef.current) {
          hostStartedRef.current = true;
          hostRef.current?.start();
        }
      },
      onState: (nextState) => {
        setState(nextState);
        setView('game');
      },
      onError: (codeError) => setError(`ОШИБКА: ${codeError}`),
      onClose: () => {
        if (closingRef.current) return;
        setError('ГОСТЬ ОТКЛЮЧИЛСЯ');
        setStatus('ГОСТЬ ОТКЛЮЧИЛСЯ');
        setView('host');
      },
    });
  };

  const connectGuest = () => {
    if (!peerConfigReady) return;
    const roomCode = joinCode.trim().toUpperCase();
    if (!roomCode) { setError('ВВЕДИТЕ КОД.'); return; }
    closeConnections();
    closingRef.current = false;
    setError('');
    setState(null);
    setRole('guest');
    setStatus('ПОДКЛЮЧЕНИЕ…');
    setView('game');

    guestRef.current = new CoreRoomGuest({
      code: roomCode,
      gameId: story.id,
      gameVersion: story.revision,
      peer: peerConfig,
      onConnected: () => {
        if (closingRef.current) return;
        setStatus('ПОДКЛЮЧЕНО');
      },
      onState: (nextState) => {
        if (closingRef.current) return;
        setState(nextState);
        setView('game');
      },
      onError: (codeError) => {
        setError(codeError === 'ROOM_NOT_FOUND' ? 'КОМНАТА НЕ НАЙДЕНА.' : `ОШИБКА: ${codeError}`);
      },
      onClose: () => {
        if (closingRef.current) return;
        setError('ХОЗЯИН ОТКЛЮЧИЛСЯ');
      },
    });
  };

  const handleAction = (action: string, payload?: unknown) => {
    if (role === 'host') hostRef.current?.event({ type: action, payload });
    else guestRef.current?.event({ type: action, payload });
  };

  if (view === 'game') {
    const viewState = viewStateFromCore(state);
    if (viewState && role) {
      return (
        <RybalkaCompetitionView
          state={viewState}
          localSide={role}
          onAction={handleAction}
          onExit={returnToMenu}
          assetBase={core.assetBase}
        />
      );
    }
    return (
      <div className="duel-screen duel-select duel-menu">
        <header className="duel-header">
          <div>
            <div className="duel-kicker">РЫБАЦКОЕ СОРЕВНОВАНИЕ · СЕТЬ</div>
            <h1>ПОДКЛЮЧЕНИЕ</h1>
          </div>
        </header>
        <div className="duel-menu-body" style={menuBackground}>
          <div className="duel-kicker">{role === 'guest' ? 'ВВЕДИТЕ КОД СЕРВЕРА' : 'КОД ДЛЯ ВТОРОГО ИГРОКА'}</div>
          {role === 'host' && <div className="duel-server-code">{code}</div>}
          {role === 'guest' && (
            <>
              <input
                className="duel-input"
                autoFocus
                maxLength={8}
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                onKeyDown={(event) => { if (event.key === 'Enter') connectGuest(); }}
              />
              <button type="button" className="duel-button is-green" onClick={connectGuest}>ВВЕСТИ</button>
            </>
          )}
          <p className="duel-waiting">{status}</p>
          {role === 'host' && <p className="duel-hint">ОЖИДАЕМ ВТОРОГО ИГРОКА…</p>}
          {error && <p className="duel-error">{error}</p>}
          <button type="button" className="duel-button is-ghost" onClick={returnToMenu}>НАЗАД</button>
        </div>
      </div>
    );
  }

  if (view === 'host') {
    return (
      <div className="duel-screen duel-select duel-menu">
        <header className="duel-header">
          <div><div className="duel-kicker">РЫБАЦКОЕ СОРЕВНОВАНИЕ · СЕТЬ</div><h1>ПОДКЛЮЧЕНИЕ</h1></div>
        </header>
        <div className="duel-menu-body" style={menuBackground}>
          <div className="duel-kicker">КОД ДЛЯ ВТОРОГО ИГРОКА</div>
          <div className="duel-server-code">{code}</div>
          <p className="duel-waiting">{status || 'ОЖИДАЕМ ВТОРОГО ИГРОКА…'}</p>
          {error && <p className="duel-error">{error}</p>}
          <button type="button" className="duel-button is-ghost" onClick={returnToMenu}>НАЗАД</button>
        </div>
      </div>
    );
  }

  if (view === 'join') {
    return (
      <div className="duel-screen duel-select duel-menu">
        <header className="duel-header">
          <div><div className="duel-kicker">РЫБАЦКОЕ СОРЕВНОВАНИЕ · СЕТЬ</div><h1>ВВЕСТИ КОД СЕРВЕРА</h1></div>
        </header>
        <div className="duel-menu-body" style={menuBackground}>
          <div className="duel-kicker">КОД СЕРВЕРА</div>
          <input
            className="duel-input"
            autoFocus
            maxLength={8}
            value={joinCode}
            onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            onKeyDown={(event) => { if (event.key === 'Enter') connectGuest(); }}
          />
          <button type="button" className="duel-button is-green" onClick={connectGuest}>ВВЕСТИ</button>
          {error && <p className="duel-error">{error}</p>}
          <button type="button" className="duel-button is-ghost" onClick={returnToMenu}>НАЗАД</button>
        </div>
      </div>
    );
  }

  return (
    <div className="duel-screen duel-select duel-menu">
      <header className="duel-header">
        <div><div className="duel-kicker">РЫБАЦКОЕ СОРЕВНОВАНИЕ · СЕТЬ</div><h1>СЕТЕВАЯ ИГРА</h1></div>
      </header>
      <div className="duel-menu-body" style={menuBackground}>
        <img className="duel-logo" src={`${base}game/rybalka-logo.webp`} alt="Рыбалка" />
        {!peerConfigReady ? (
          <p className="duel-waiting">ЗАГРУЗКА СЕТЕВОЙ КОНФИГУРАЦИИ…</p>
        ) : (
          <div className="duel-menu-options">
            <button type="button" className="duel-menu-item is-selected" onClick={startHost}><span>1.</span> СОЗДАТЬ СЕРВЕР</button>
            <button type="button" className="duel-menu-item" onClick={() => { setError(''); setJoinCode(''); setView('join'); }}><span>2.</span> ВВЕСТИ КОД СЕРВЕРА</button>
            <button type="button" className="duel-menu-item" onClick={onExit}><span>3.</span> НАЗАД</button>
          </div>
        )}
        {error && <p className="duel-error">{error}</p>}
      </div>
    </div>
  );
}
