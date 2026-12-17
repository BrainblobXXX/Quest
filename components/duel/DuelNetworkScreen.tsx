'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createBuiltinRegistry, type CoreState, type CoreViewModel } from '@/lib/core';
import { CoreRoomGuest, CoreRoomHost } from '@/lib/room/CoreRoomAdapter';
import { audio } from '@/lib/audio';
import { duelMenuTrackUrls } from '@/lib/duel/soundtrack';
import { FIGHTER_CHARACTERS, FIGHTER_LABELS, FIGHTER_PORTRAITS } from '@/lib/duel/config';
import { DuelArenaView } from '@/components/platform/DuelArenaView';
import { DuelTeamView } from '@/components/platform/DuelTeamView';
import type { LoadedCoreGame } from '@/lib/games-core';
import type { FighterCharacter } from '@/lib/duel/types';
import type { PeerRuntimeConfig } from '@/lib/net/peer';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
const registry = createBuiltinRegistry();
const asset = (base: string, path: string) => `${base}${path}`;

type View = 'menu' | 'host' | 'join' | 'select' | 'fight' | 'end';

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
  const [state, setState] = useState<CoreState | null>(null);
  const [peerConfig, setPeerConfig] = useState<PeerRuntimeConfig | undefined>();
  const hostRef = useRef<CoreRoomHost | null>(null);
  const guestRef = useRef<CoreRoomGuest | null>(null);
  const hostChar = useRef<FighterCharacter | null>(null);
  const guestChar = useRef<FighterCharacter | null>(null);
  const started = useRef(false);

  const close = () => {
    hostRef.current?.close();
    guestRef.current?.close();
    hostRef.current = null;
    guestRef.current = null;
    onExit();
  };

  const startHost = () => {
    setError('');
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
      onConnected: () => { setStatus('ГОСТЬ ПОДКЛЮЧИЛСЯ'); setView('select'); },
      onState: (nextState) => { setState(nextState); if (nextState.scene === 'network_end') setView('end'); else setView('fight'); },
      onLobby: (message) => {
        if (message.type === 'character' && typeof message.character === 'string') {
          guestChar.current = message.character as FighterCharacter;
          if (hostChar.current) startHostFight();
        }
      },
      onError: (codeError) => setError(`ОШИБКА: ${codeError}`),
      onClose: () => setStatus('ГОСТЬ ОТКЛЮЧИЛСЯ'),
    });
  };

  const startHostFight = () => {
    if (!hostRef.current || !hostChar.current || !guestChar.current || started.current) return;
    started.current = true;
    hostRef.current.start({ networkHostCharacter: hostChar.current, networkGuestCharacter: guestChar.current });
  };

  const connectGuest = () => {
    if (!joinCode.trim()) { setError('ВВЕДИТЕ КОД.'); return; }
    setError('');
    setRole('guest');
    setView('join');
    guestRef.current = new CoreRoomGuest({
      code: joinCode,
      peer: peerConfig,
      onConnected: () => { setStatus('ПОДКЛЮЧЕНО'); setView('select'); },
      onState: (nextState) => { setState(nextState); setView(nextState.scene === 'network_end' ? 'end' : 'fight'); },
      onError: (codeError) => setError(codeError === 'ROOM_NOT_FOUND' ? 'КОМНАТА НЕ НАЙДЕНА.' : `ОШИБКА: ${codeError}`),
      onClose: () => setStatus('ХОСТ ОТКЛЮЧИЛСЯ'),
    });
  };

  const choose = (character: FighterCharacter) => {
    setSelected(character);
    if (role === 'guest') {
      guestChar.current = character;
      guestRef.current?.sendLobby({ type: 'character', character });
      return;
    }
    hostChar.current = character;
    hostRef.current?.sendLobby({ type: 'character', character });
    if (guestChar.current) startHostFight();
  };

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

  if (view === 'fight' && duelNode) {
    if (duelNode.type === 'duel-team') {
      return <DuelTeamView state={duelNode.state} onAction={sendAction} assetBase={base} localSide={role === 'guest' ? 'enemy' : 'player'} onExit={close} />;
    }
    return (
      <DuelArenaView
        state={duelNode.state}
        onAction={sendAction}
        assetBase={base}
        localSlot={role === 'guest' ? 'guest' : 'host'}
        onExit={close}
      />
    );
  }

  if (view === 'end') {
    return (
      <div className="duel-screen duel-menu" style={{ backgroundImage: `url(${asset(base, 'game/character-select-bg.webp')})` }}>
        <div className="duel-menu-body">
          <img className="duel-logo" src={asset(base, 'game/na-rayone.webp')} alt="Файтинг на районе" />
          <h1 className="duel-result-copy">СЕТЕВАЯ ДУЭЛЬ ЗАВЕРШЕНА</h1>
        </div>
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
                <input className="duel-input" autoFocus maxLength={6} value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter') connectGuest(); }} />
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
                <button type="button" key={character} className={`duel-card${selected === character ? ' is-selected' : ''}`} onClick={() => choose(character)}>
                  <img src={asset(base, FIGHTER_PORTRAITS[character])} alt={FIGHTER_LABELS[character]} draggable={false} />
                  <span>{FIGHTER_LABELS[character]}</span>
                </button>
              ))}
            </div>
            <p className="duel-hint">{role === 'host' ? 'ВЫБЕРИ БОЙЦА · ЖДЁМ ВЫБОР ГОСТЯ' : 'ВЫБЕРИ БОЙЦА · ЖДЁМ СТАРТА ХОЗЯИНА'}</p>
            {error && <p className="duel-error">{error}</p>}
          </div>
        )}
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
