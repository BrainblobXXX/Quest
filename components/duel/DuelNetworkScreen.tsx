'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { type CoreState, type CoreViewModel } from '@/lib/core';
import { createGenericRegistry } from '@/lib/mechanics';
import { CoreRoomGuest, CoreRoomHost } from '@/lib/room/CoreRoomAdapter';
import { audio } from '@/lib/audio';
import { duelMenuTrackUrls } from '@/lib/duel/soundtrack';
import { FIGHTER_CHARACTERS, FIGHTER_LABELS, FIGHTER_PORTRAITS, isFighterCharacter } from '@/lib/duel/config';
import { DuelArenaView } from '@/components/platform/DuelArenaView';
import type { DuelArenaViewState } from '@/lib/mechanics/duel-arena/types';
import type { DuelTeamViewState } from '@/lib/mechanics/duel-team/types';
import { DuelTeamView } from '@/components/platform/DuelTeamView';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { FighterCharacter } from '@/lib/duel/types';
import type { PeerRuntimeConfig } from '@/lib/net/peer';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from({ length: 8 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
const registry = createGenericRegistry();
const asset = (base: string, path: string) => `${base}${path}`;

type View = 'menu' | 'host' | 'join' | 'select' | 'fight' | 'end';

const HOST_WAIT_TIMEOUT_MS = 30_000;
const GUEST_RECONNECT_ATTEMPTS = 5;
const GUEST_RECONNECT_DELAY_MS = 1_500;

export function DuelNetworkScreen({ core, onExit }: { core: LoadedCoreGame; onExit: () => void }) {
  const base = `${core.assetBase}assets/`;

  const [view, setView] = useState<View>('menu');
  useEffect(() => {
    if (view === 'fight') return;
    audio.playMusicPlaylist(duelMenuTrackUrls(base), 1.2);
  }, [view, base]);
  useEffect(() => {
    fetch('/api/peer-config', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((config: PeerRuntimeConfig | null) => {
        if (config?.host) setPeerConfig(config);
      })
      .catch(() => {});
  }, []);
  const [code, setCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  const [role, setRole] = useState<'host' | 'guest' | null>(null);
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<FighterCharacter>('gopnic');
  const [confirmed, setConfirmed] = useState(false);
  const [opponentConfirmed, setOpponentConfirmed] = useState(false);
  const [state, setState] = useState<CoreState | null>(null);
  const [peerConfig, setPeerConfig] = useState<PeerRuntimeConfig | undefined>();
  const [reconnectMode, setReconnectMode] = useState<'host' | 'guest' | null>(null);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [reconnectFailed, setReconnectFailed] = useState(false);
  const [hostWaiting, setHostWaiting] = useState(false);
  const hostRef = useRef<CoreRoomHost | null>(null);
  const guestRef = useRef<CoreRoomGuest | null>(null);
  const hostChar = useRef<FighterCharacter | null>(null);
  const guestChar = useRef<FighterCharacter | null>(null);
  const started = useRef(false);
  const closingRef = useRef(false);
  const stateRef = useRef<CoreState | null>(null);
  const reconnectToken = useRef(0);
  const reconnectAttempts = useRef(0);
  const reconnectTimer = useRef<number | null>(null);
  const hostWaitTimer = useRef<number | null>(null);
  const guestCodeRef = useRef('');
  const guestReconnecting = useRef(false);

  const clearReconnectTimer = () => {
    if (reconnectTimer.current !== null) {
      window.clearTimeout(reconnectTimer.current);
      reconnectTimer.current = null;
    }
  };

  const clearHostWaitTimer = () => {
    if (hostWaitTimer.current !== null) {
      window.clearTimeout(hostWaitTimer.current);
      hostWaitTimer.current = null;
    }
  };

  const close = () => {
    closingRef.current = true;
    clearReconnectTimer();
    clearHostWaitTimer();
    guestReconnecting.current = false;
    reconnectToken.current += 1;
    hostRef.current?.close();
    guestRef.current?.close();
    hostRef.current = null;
    guestRef.current = null;
    onExit();
  };

  const startHostWaitTimer = (showBanner = true) => {
    clearHostWaitTimer();
    if (showBanner) {
      setHostWaiting(true);
      setReconnectMode('host');
    }
    hostWaitTimer.current = window.setTimeout(() => {
      hostWaitTimer.current = null;
      if (closingRef.current) return;
      setHostWaiting(false);
      setReconnectFailed(true);
      setReconnectMode('host');
      setStatus('ГОСТЬ НЕ ПЕРЕПОДКЛЮЧИЛСЯ');
    }, HOST_WAIT_TIMEOUT_MS);
  };

  const startHost = () => {
    closingRef.current = false;
    setError('');
    setConfirmed(false);
    setOpponentConfirmed(false);
    setState(null);
    stateRef.current = null;
    hostChar.current = null;
    guestChar.current = null;
    started.current = false;
    setReconnectMode(null);
    setReconnectFailed(false);
    setHostWaiting(false);
    const next = makeCode();
    setCode(next);
    setRole('host');
    setView('host');
    hostRef.current = new CoreRoomHost({
      code: next,
      story: core.story,
      registry,
      startScene: 'network_duel',
      peer: peerConfig,
      onConnected: () => {
        clearHostWaitTimer();
        setHostWaiting(false);
        setReconnectFailed(false);
        setReconnectMode(null);
        setStatus('ГОСТЬ ПОДКЛЮЧИЛСЯ');
        if (!stateRef.current) setView('select');
      },
      onState: (nextState) => {
        stateRef.current = nextState;
        setState(nextState);
        clearHostWaitTimer();
        setHostWaiting(false);
        setReconnectFailed(false);
        setReconnectMode(null);
        if (nextState.scene === 'network_end') setView('end'); else setView('fight');
      },
      onLobby: (message) => {
        if (message.type === 'character' && isFighterCharacter(message.character as string | null | undefined)) {
          guestChar.current = message.character as FighterCharacter;
          setOpponentConfirmed(true);
          if (hostChar.current) startHostFight();
        }
      },
      onError: (codeError) => setError(`ОШИБКА: ${codeError}`),
      onClose: () => {
        if (closingRef.current) return;
        if (stateRef.current?.scene === 'network_end') return;
        setStatus('ГОСТЬ ОТКЛЮЧИЛСЯ · ЖДЁМ ПЕРЕПОДКЛЮЧЕНИЯ…');
        startHostWaitTimer(true);
      },
    });
    startHostWaitTimer(false);
  };

  const startHostFight = () => {
    if (!hostRef.current || !hostChar.current || !guestChar.current || started.current) return;
    started.current = true;
    const state = hostRef.current.start({ networkHostCharacter: hostChar.current, networkGuestCharacter: guestChar.current });
    if (!state) started.current = false;
  };

  function scheduleGuestAttempt() {
    if (!guestReconnecting.current || closingRef.current) return;
    if (reconnectTimer.current !== null) return;
    if (reconnectAttempts.current >= GUEST_RECONNECT_ATTEMPTS) {
      guestReconnecting.current = false;
      setReconnectFailed(true);
      setStatus('НЕ УДАЛОСЬ ПЕРЕПОДКЛЮЧИТЬСЯ');
      return;
    }
    reconnectTimer.current = window.setTimeout(() => {
      reconnectTimer.current = null;
      if (!guestReconnecting.current || closingRef.current) return;
      reconnectAttempts.current += 1;
      setReconnectAttempt(reconnectAttempts.current);
      setStatus(`ПЕРЕПОДКЛЮЧЕНИЕ… ПОПЫТКА ${reconnectAttempts.current}/${GUEST_RECONNECT_ATTEMPTS}`);
      startGuestAttempt(guestCodeRef.current);
    }, GUEST_RECONNECT_DELAY_MS);
  }

  function beginGuestReconnect() {
    if (closingRef.current || guestReconnecting.current) return;
    guestReconnecting.current = true;
    reconnectAttempts.current = 0;
    setReconnectAttempt(0);
    setReconnectFailed(false);
    setReconnectMode('guest');
    setStatus('СВЯЗЬ С ХОСТОМ ПОТЕРЯНА');
    scheduleGuestAttempt();
  }

  function startGuestAttempt(roomCode: string) {
    const token = ++reconnectToken.current;
    const rejoinToken = guestCodeRef.current === roomCode ? guestRef.current?.rejoinToken : undefined;
    guestRef.current?.close();
    guestRef.current = new CoreRoomGuest({
      code: roomCode,
      gameId: core.story.id,
      gameVersion: core.story.revision,
      rejoinToken,
      peer: peerConfig,
      onConnected: () => {
        if (token !== reconnectToken.current || closingRef.current) return;
        setStatus('ПОДКЛЮЧЕНО');
        if (!guestReconnecting.current) {
          setView('select');
          return;
        }
        if (!stateRef.current) {
          guestReconnecting.current = false;
          setReconnectMode(null);
          setReconnectAttempt(0);
          setReconnectFailed(false);
          setConfirmed(false);
          setOpponentConfirmed(false);
          setView('select');
        }
      },
      onState: (nextState) => {
        if (token !== reconnectToken.current || closingRef.current) return;
        stateRef.current = nextState;
        setState(nextState);
        setView(nextState.scene === 'network_end' ? 'end' : 'fight');
        if (guestReconnecting.current) {
          guestReconnecting.current = false;
          setReconnectMode(null);
          setReconnectAttempt(0);
          setReconnectFailed(false);
          setStatus('ПОДКЛЮЧЕНИЕ ВОССТАНОВЛЕНО');
        }
      },
      onLobby: (message) => {
        if (token !== reconnectToken.current || closingRef.current) return;
        if (message.type === 'character' && isFighterCharacter(message.character as string | null | undefined)) setOpponentConfirmed(true);
      },
      onError: (codeError) => {
        if (token !== reconnectToken.current || closingRef.current) return;
        if (guestReconnecting.current) {
          scheduleGuestAttempt();
          return;
        }
        setError(codeError === 'ROOM_NOT_FOUND' ? 'КОМНАТА НЕ НАЙДЕНА.' : `ОШИБКА: ${codeError}`);
      },
      onClose: () => {
        if (token !== reconnectToken.current || closingRef.current) return;
        if (stateRef.current?.scene === 'network_end') return;
        if (guestReconnecting.current) {
          scheduleGuestAttempt();
          return;
        }
        beginGuestReconnect();
      },
    });
  }

  const connectGuest = () => {
    if (!joinCode.trim()) { setError('ВВЕДИТЕ КОД.'); return; }
    closingRef.current = false;
    setError('');
    setConfirmed(false);
    setOpponentConfirmed(false);
    setReconnectMode(null);
    setReconnectFailed(false);
    setReconnectAttempt(0);
    guestReconnecting.current = false;
    reconnectAttempts.current = 0;
    guestCodeRef.current = joinCode.trim().toUpperCase();
    setRole('guest');
    setView('join');
    startGuestAttempt(guestCodeRef.current);
  };

  const retryGuestReconnect = () => {
    if (closingRef.current || !guestCodeRef.current) return;
    setReconnectFailed(false);
    setReconnectAttempt(0);
    reconnectAttempts.current = 0;
    guestReconnecting.current = true;
    setReconnectMode('guest');
    setStatus('ПЕРЕПОДКЛЮЧЕНИЕ…');
    scheduleGuestAttempt();
  };

  const choose = (character: FighterCharacter) => {
    if (confirmed) return;
    setSelected(character);
    setConfirmed(true);
    if (role === 'guest') {
      guestChar.current = character;
      guestRef.current?.sendLobby({ type: 'character', character });
      return;
    }
    hostChar.current = character;
    hostRef.current?.sendLobby({ type: 'character', character });
    if (guestChar.current) startHostFight();
  };

  useEffect(() => {
    if (view !== 'select') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || confirmed) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp' || event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        event.preventDefault();
        setSelected((current) => {
          const currentIndex = FIGHTER_CHARACTERS.indexOf(current);
          const backwards = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
          const next = (currentIndex + (backwards ? -1 : 1) + FIGHTER_CHARACTERS.length) % FIGHTER_CHARACTERS.length;
          return FIGHTER_CHARACTERS[next];
        });
        return;
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        choose(selected);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view, selected, confirmed, role]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => () => {
    closingRef.current = true;
    if (reconnectTimer.current !== null) window.clearTimeout(reconnectTimer.current);
    if (hostWaitTimer.current !== null) window.clearTimeout(hostWaitTimer.current);
    hostRef.current?.close();
    guestRef.current?.close();
  }, []);

  const duelNode = useMemo(() => {
    const activity = state?.activity;
    if (!activity) return null;
    const plugin = registry.get(activity.pluginId);
    const model = plugin?.view?.(activity.state) as CoreViewModel | undefined;
    const node = model?.body.find((item) => item.type === 'duel-arena' || item.type === 'duel-team');
    return node && (node.type === 'duel-arena' || node.type === 'duel-team') ? node : null;
  }, [state]);

  const sendAction = (action: string, payload?: unknown) => {
    if (action === 'zones') {
      const event = { type: 'zones', payload };
      if (role === 'host') hostRef.current?.event(event);
      else guestRef.current?.event(event);
      return;
    }
    if (action === 'action') {
      const event = { type: 'action', payload: { slot: role === 'guest' ? 'guest' : 'host', action: payload } };
      if (role === 'host') hostRef.current?.event(event);
      else guestRef.current?.event(event);
      return;
    }
    if (action === 'battle-done' && role === 'host') hostRef.current?.event({ type: 'battle-done' });
  };

  const networkOverlay = reconnectMode || hostWaiting ? (
    <div className={`duel-network-overlay${reconnectFailed ? ' is-modal' : ''}`}>
      <div className="duel-network-dialog" role={reconnectFailed ? 'dialog' : 'status'} aria-modal={reconnectFailed ? true : undefined}>
        {reconnectFailed ? (
          <>
            <div className="duel-kicker">СВЯЗЬ ПОТЕРЯНА</div>
            <h2>{reconnectMode === 'host' ? 'ГОСТЬ НЕ ПЕРЕПОДКЛЮЧИЛСЯ' : 'НЕ УДАЛОСЬ ПЕРЕПОДКЛЮЧИТЬСЯ'}</h2>
            <p>{reconnectMode === 'host' ? 'Гость не вернулся в комнату.' : 'Хост не отвечает.'}</p>
            <div className="duel-result-actions">
              {reconnectMode === 'host' ? (
                <button type="button" className="duel-button is-green" onClick={() => { setReconnectFailed(false); startHostWaitTimer(true); }}>ПРОДОЛЖИТЬ ОЖИДАНИЕ</button>
              ) : (
                <button type="button" className="duel-button is-green" onClick={retryGuestReconnect}>ПОВТОРИТЬ</button>
              )}
              <button type="button" className="duel-button is-ghost" onClick={close}>ВЫЙТИ В МЕНЮ</button>
            </div>
          </>
        ) : (
          <>
            <div className="duel-kicker">{reconnectMode === 'host' ? 'ГОСТЬ ОТКЛЮЧИЛСЯ' : 'СВЯЗЬ С ХОСТОМ ПОТЕРЯНА'}</div>
            <h2>{reconnectMode === 'host' ? 'ЖДЁМ ПЕРЕПОДКЛЮЧЕНИЯ ГОСТЯ…' : `ПЕРЕПОДКЛЮЧЕНИЕ… ${reconnectAttempt}/${GUEST_RECONNECT_ATTEMPTS}`}</h2>
            <p>{reconnectMode === 'host' ? 'КОМНАТА ОСТАЁТСЯ ОТКРЫТОЙ.' : 'ПРОБУЕМ ВОССТАНОВИТЬ СОЕДИНЕНИЕ.'}</p>
          </>
        )}
      </div>
    </div>
  ) : null;

  if (view === 'fight' && duelNode) {
    const fightView = duelNode.type === 'duel-team' ? (
      <DuelTeamView state={duelNode.state as DuelTeamViewState} onAction={sendAction} assetBase={base} localSide={role === 'guest' ? 'enemy' : 'player'} onExit={close} />
    ) : (
      <DuelArenaView
        state={duelNode.state as DuelArenaViewState}
        onAction={sendAction}
        assetBase={base}
        localSlot={role === 'guest' ? 'guest' : 'host'}
        onExit={close}
      />
    );
    return <>{fightView}{networkOverlay}</>;
  }

  if (view === 'end') {
    return (
      <div className="duel-screen duel-menu" style={{ backgroundImage: `url(${asset(base, 'game/character-select-bg.webp')})` }}>
        <div className="duel-menu-body">
          <img className="duel-logo" src={asset(base, 'game/na-rayone.webp')} alt="Файтинг на районе" />
          <h1 className="duel-result-copy">СЕТЕВАЯ ДУЭЛЬ ЗАВЕРШЕНА</h1>
        </div>
        {networkOverlay}
      </div>
    );
  }

  if (view === 'select' || view === 'host' || view === 'join') {
    const inSelect = view === 'select';
    return (
      <div className="duel-screen duel-select" style={{ backgroundImage: `url(${asset(base, 'game/character-select-bg.webp')})` }}>
        <header className="duel-header">
          <div>
            <div className="duel-kicker">ФАЙТИНГ НА РАЙОНЕ · СЕТЬ</div>
            <h1>{inSelect ? 'ВЫБЕРИ БОЙЦА' : 'ПОДКЛЮЧЕНИЕ'}</h1>
            <div className="duel-hint duel-hint-left">{status || (role === 'host' ? 'ОЖИДАЕМ ВТОРОГО ИГРОКА…' : 'ПОДКЛЮЧЕНИЕ…')}</div>
          </div>
        </header>
        {!inSelect ? (
          <div className="duel-menu-body">
            {role === 'host' ? (
              <>
                <div className="duel-kicker">КОД ДЛЯ ВТОРОГО ИГРОКА</div>
                <div className="duel-server-code">{code}</div>
                <p className="duel-waiting">ОЖИДАЕМ ВТОРОГО ИГРОКА…</p>
              </>
            ) : (
              <>
                <div className="duel-kicker">ВВЕДИТЕ КОД СЕРВЕРА</div>
                <input className="duel-input" autoFocus maxLength={8} value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') connectGuest(); }} />
                <button type="button" className="duel-button is-green" onClick={connectGuest}>ВВЕСТИ</button>
              </>
            )}
            {error && <p className="duel-error">{error}</p>}
          </div>
        ) : (
          <div className="duel-select-body">
            <img className="duel-logo" src={asset(base, 'game/na-rayone.webp')} alt="Файтинг на районе" />
            <div className="duel-roster">
              {FIGHTER_CHARACTERS.map((character) => (
                <button
                  type="button"
                  key={character}
                  className={`duel-card${selected === character ? ' is-selected' : ''}`}
                  onMouseEnter={() => { if (!confirmed) setSelected(character); }}
                  onClick={() => choose(character)}
                >
                  <img src={asset(base, FIGHTER_PORTRAITS[character])} alt={FIGHTER_LABELS[character]} draggable={false} />
                  <span>{FIGHTER_LABELS[character]}</span>
                </button>
              ))}
            </div>
            {confirmed && !opponentConfirmed ? (
              <p className="duel-waiting">ЖДЁМ ПОДТВЕРЖДЕНИЯ {role === 'host' ? 'ГОСТЯ' : 'ХОЗЯИНА'}…</p>
            ) : (
              <p className="duel-hint">ВЫБЕРИ БОЙЦА · ← → ВЫБОР · ENTER ПОДТВЕРДИТЬ</p>
            )}
            {error && <p className="duel-error">{error}</p>}
          </div>
        )}
        {networkOverlay}
      </div>
    );
  }

  return (
    <div className="duel-screen duel-select duel-menu" style={{ backgroundImage: `url(${asset(base, 'game/character-select-bg.webp')})` }}>
      <header className="duel-header">
        <div><div className="duel-kicker">ФАЙТИНГ НА РАЙОНЕ · СЕТЬ</div><h1>ИГРА ПО СЕТИ</h1></div>
      </header>
      <div className="duel-menu-body">
        <img className="duel-logo" src={asset(base, 'game/na-rayone.webp')} alt="Файтинг на районе" />
        <div className="duel-menu-options">
          <button type="button" className="duel-menu-item is-selected" onClick={startHost}><span>1.</span> ЗАПУСТИТЬ СЕРВЕР</button>
          <button type="button" className="duel-menu-item" onClick={() => { setView('join'); setRole('guest'); setError(''); }}><span>2.</span> ВВЕСТИ КОД СЕРВЕРА</button>
          <button type="button" className="duel-menu-item" onClick={onExit}><span>3.</span> НАЗАД</button>
        </div>
        {error && <p className="duel-error">{error}</p>}
      </div>
    </div>
  );
}
