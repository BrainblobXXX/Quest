'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FIGHTER_CHARACTERS,
  FIGHTER_LABELS,
  FIGHTER_WIN_PORTRAITS,
  GAME_MAX_HP,
  GAME_ZONE_LABELS,
  GAME_ZONES,
  fighterActionDuration,
} from '@/lib/duel/config';
import type { BattleScript, DuelArenaState, DuelAction, DuelRoundResult, DuelState, DuelZone, FighterCharacter } from '@/lib/core/plugins/duel-arena/types';
import { audio } from '@/lib/audio';
import { DuelFighterSprite } from '@/components/duel/DuelFighterSprite';
import { DuelBodyTarget } from '@/components/duel/DuelBodyTarget';

type Props = {
  state: DuelArenaState | import('@/lib/core/plugins/duel-arena/types').DuelArenaViewState;
  onAction: (action: string, payload?: unknown) => void;
  assetBase: string;
  onExit?: () => void;
  localSlot?: 'host' | 'guest';
};

type LogLine = { id: string; text: string; tone: 'normal' | 'red' | 'green' | 'amber' | 'commentator'; visible?: number };

function HpBar({ value, max, mine }: { value: number; max: number; mine: boolean }) {
  return (
    <div className={`duel-hp ${mine ? 'is-mine' : 'is-foe'}`}>
      <span className="duel-hp-cells">
        {Array.from({ length: max }, (_, index) => <i key={index} className={index < value ? 'is-on' : ''} />)}
      </span>
    </div>
  );
}

export function DuelArenaView({ state, onAction, assetBase, onExit, localSlot = 'host' }: Props) {
  const duel = state.duel;
  const [stage, setStage] = useState<'attack' | 'defense'>('attack');
  const [attack, setAttack] = useState<DuelZone | null>(null);
  const [defenses, setDefenses] = useState<DuelZone[]>([]);
  const [log, setLog] = useState<LogLine[]>([]);
  const [shownHp, setShownHp] = useState({ host: duel.host.hp, guest: duel.guest.hp });
  const [sprite, setSprite] = useState<{ host: 'idle' | 'attack' | 'block' | 'hurt' | 'die'; guest: 'idle' | 'attack' | 'block' | 'hurt' | 'die'; key: string }>({ host: 'idle', guest: 'idle', key: 'initial' });
  const [submitting, setSubmitting] = useState(false);
  const [resolving, setResolving] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [fightBanner, setFightBanner] = useState(false);
  const [coin, setCoin] = useState<'flipping' | 'host' | 'guest' | null>(null);
  const [keyboardZone, setKeyboardZone] = useState<DuelZone>('head');
  const [rulesOpen, setRulesOpen] = useState(false);
  const token = useRef(0);
  const timers = useRef<number[]>([]);
  const animatedRound = useRef<string>('');
  const logRef = useRef<HTMLDivElement | null>(null);
  const hostCharacter = duel.host.character!;
  const guestCharacter = duel.guest.character!;
  const localCharacter = localSlot === 'host' ? hostCharacter : guestCharacter;
  const opponentCharacter = localSlot === 'host' ? guestCharacter : hostCharacter;
  const myEffect = localSlot === 'host' ? duel.host.effects : duel.guest.effects;
  const defenseLimit = myEffect.defenseLimit;
  const needAttack = attack === null;
  const needDefenses = defenses.length < defenseLimit;
  const attackDisabled = submitting || resolving;
  const defenseDisabled = submitting || resolving || !attack;
  const canSubmit = !submitting && !resolving && attack !== null && defenses.length === defenseLimit && duel.status === 'active';
  const targetCharacter = stage === 'attack' ? opponentCharacter : localCharacter;

  const pushLog = useCallback((line: LogLine) => setLog((current) => [...current.slice(-60), line]), []);

  const reset = useCallback(() => {
    setAttack(null);
    setDefenses([]);
    setStage('attack');
    setSubmitting(false);
    setResolving(false);
    setCoin(null);
    setShownHp({ host: duel.host.hp, guest: duel.guest.hp });
    setSprite({ host: 'idle', guest: 'idle', key: `round-${duel.round}-${Date.now()}` });
    const intro = state.introLog.map((text, index) => ({ id: `intro-${index}`, text, tone: 'amber' as const }));
    setLog([...intro, { id: `round-${duel.round}`, text: `РАУНД ${duel.round}. ВЫБИРАЙ.`, tone: 'amber' }]);
  }, [duel.host.hp, duel.guest.hp, duel.round, state.introLog]);

  useEffect(() => {
    if (state.phase === 'select') reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, duel.round]);

  useEffect(() => {
    if (state.phase === 'select') {
      setShownHp({ host: duel.host.hp, guest: duel.guest.hp });
      return;
    }
    if (state.phase !== 'battle' && state.phase !== 'finished') return;
    const round = state.lastRound;
    if (!round || !state.lastScript) return;
    const key = `${round.round}:${state.phase}:${round.endHp.host}:${round.endHp.guest}`;
    if (animatedRound.current === key) return;
    animatedRound.current = key;
    const script = state.lastScript as BattleScript;
    const myToken = ++token.current;
    void runBattle(myToken, round, script);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.lastRound, state.lastScript]);

  const wait = (ms: number) => new Promise<void>((resolve) => {
    const timer = window.setTimeout(resolve, ms);
    timers.current.push(timer);
  });

  const typeLine = async (line: Omit<LogLine, 'visible'>, myToken: number): Promise<boolean> => {
    const id = `${line.id}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    setLog((current) => [...current.slice(-60), { ...line, id, visible: 0 }]);
    for (let count = 0; count < line.text.length;) {
      if (myToken !== token.current) return false;
      count = Math.min(line.text.length, count + 2);
      setLog((current) => current.map((item) => (item.id === id ? { ...item, visible: count } : item)));
      const previous = line.text[count - 1] ?? '';
      await wait(/^[.!?…]$/.test(previous) ? 35 : /^[,;]$/.test(previous) ? 16 : 13);
    }
    if (myToken !== token.current) return false;
    setLog((current) => current.map((item) => (item.id === id ? { ...item, visible: undefined } : item)));
    return true;
  };

  const runBattle = async (myToken: number, result: DuelRoundResult, script: BattleScript) => {
    const hostName = duel.host.name;
    const guestName = duel.guest.name;
    const firstName = result.firstPlayer === 'host' ? hostName : result.firstPlayer === 'guest' ? guestName : 'НИКТО';
    setSubmitting(true);
    setResolving(true);
    setShownHp(result.startHp);
    if (result.coin) {
      setCoin('flipping');
      await wait(300);
      if (!(await typeLine({ id: `coin-start-${result.round}`, text: 'БРОСОК МОНЕТКИ…', tone: 'amber' }, myToken))) return;
      await wait(620);
      if (myToken !== token.current) return;
      setCoin(result.firstPlayer);
      await typeLine({ id: `coin-result-${result.round}`, text: `МОНЕТКА: ПЕРВЫМ БЬЁТ ${firstName}.`, tone: 'amber' }, myToken);
    } else if (result.firstPlayer) {
      setCoin(null);
      await typeLine({ id: `forced-order-${result.round}`, text: `БЕЗ БРОСКА: ПЕРВЫМ БЬЁТ ${firstName}.`, tone: 'amber' }, myToken);
    }
    if (script.roundStart && !(await typeLine({ id: `round-${result.round}-start-comment`, text: script.roundStart, tone: 'commentator' }, myToken))) return;
    if (result.strikes.length === 0) await typeLine({ id: `no-strikes-${result.round}`, text: 'ОБА ИГРОКА ЗАЩИЩАЮТСЯ. УДАРОВ НЕТ.', tone: 'amber' }, myToken);
    for (const [index, strike] of result.strikes.entries()) {
      if (myToken !== token.current) return;
      const attackerName = strike.attacker === 'host' ? hostName : guestName;
      const defenderName = strike.defender === 'host' ? hostName : guestName;
      const attackerCharacter = (strike.attacker === 'host' ? hostCharacter : guestCharacter) as FighterCharacter;
      const defenderCharacter = (strike.defender === 'host' ? hostCharacter : guestCharacter) as FighterCharacter;
      const defenderHp = strike.hpAfter[strike.defender];
      const defenderAction = strike.damage > 0 ? (defenderHp === 0 ? 'die' : 'hurt') : 'block';
      setSprite({ host: strike.attacker === 'host' ? 'attack' : 'idle', guest: strike.attacker === 'guest' ? 'attack' : 'idle', key: `${result.round}-a-${index}-${Date.now()}` });
      const attackTyping = typeLine({ id: `strike-${result.round}-${index}`, text: `${attackerName} БЬЁТ В ${GAME_ZONE_LABELS[strike.attackZone]}.`, tone: 'normal' }, myToken);
      await wait(fighterActionDuration(attackerCharacter, 'attack'));
      if (!(await attackTyping)) return;
      if (script.attackComments[index] && !(await typeLine({ id: `comment-${result.round}-${index}`, text: script.attackComments[index]!, tone: 'commentator' }, myToken))) return;
      setSprite({ host: strike.defender === 'host' ? defenderAction : 'idle', guest: strike.defender === 'guest' ? defenderAction : 'idle', key: `${result.round}-d-${index}-${Date.now()}` });
      setShownHp({ host: strike.hpAfter.host, guest: strike.hpAfter.guest });
      if (strike.damage > 0) audio.sfx(`${assetBase}sfx/punch.mp3`, 0.75); else audio.sfx(`${assetBase}sfx/block.mp3`, 0.75);
      const resultTyping = typeLine({ id: `result-${result.round}-${index}`, text: strike.damage > 0 ? `${defenderName} ПОЛУЧАЕТ ${strike.damage} УРОНА. ОСТАЛОСЬ: ${defenderHp}.` : 'БЛОК. УРОНА НЕТ.', tone: strike.damage > 0 ? 'red' : 'green' }, myToken);
      await wait(fighterActionDuration(defenderCharacter, defenderAction));
      if (!(await resultTyping)) return;
      if (script.reactionComments[index] && !(await typeLine({ id: `reaction-${result.round}-${index}`, text: script.reactionComments[index]!, tone: 'commentator' }, myToken))) return;
    }
    if (!(await typeLine({ id: `round-done-${result.round}`, text: 'РАУНД ЗАВЕРШЁН.', tone: 'amber' }, myToken))) return;
    if (duel.status === 'finished') {
      if (script.finish) await typeLine({ id: `finish-${result.round}`, text: script.finish, tone: 'commentator' }, myToken);
      setResolving(false);
      setSubmitting(false);
      setCoin(null);
      setShowResult(true);
      return;
    }
    setResolving(false);
    setSubmitting(false);
    setCoin(null);
    onAction('battle-done');
  };

  const submit = () => {
    if (!canSubmit) return;
    const action: DuelAction = { attackZone: attack, defenseZones: defenses };
    setSubmitting(true);
    setResolving(true);
    setAttack(null);
    setDefenses([]);
    onAction('action', action);
  };

  const selectAttack = (zone: DuelZone) => {
    if (attackDisabled) return;
    setAttack(zone);
    audio.sfx(`${assetBase}sfx/choose.mp3`, 0.75);
    setStage('defense');
  };

  const selectDefense = (zone: DuelZone) => {
    if (defenseDisabled) return;
    setDefenses((current) => {
      if (current.includes(zone)) return current.filter((item) => item !== zone);
      if (current.length >= defenseLimit) return current;
      return [...current, zone];
    });
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (rulesOpen) { if (event.key === 'Escape') setRulesOpen(false); return; }
      if (submitting || resolving || showResult) return;
      const index = GAME_ZONES.indexOf(keyboardZone);
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); setKeyboardZone(GAME_ZONES[(index - 1 + GAME_ZONES.length) % GAME_ZONES.length]); }
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); setKeyboardZone(GAME_ZONES[(index + 1) % GAME_ZONES.length]); }
      if (event.key === 'Backspace') { event.preventDefault(); setDefenses((current) => current.slice(0, -1)); }
      if (event.key === 'Enter') {
        event.preventDefault();
        if (stage === 'attack') selectAttack(keyboardZone);
        else if (defenses.includes(keyboardZone)) setDefenses((current) => current.filter((z) => z !== keyboardZone));
        else if (defenses.length < defenseLimit) selectDefense(keyboardZone);
        if (stage === 'defense' && defenses.length + (defenses.includes(keyboardZone) ? 0 : 1) >= defenseLimit) {
          // submit is handled by the button; keep keyboard simple
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keyboardZone, stage, defenses, defenseLimit, submitting, resolving, showResult, rulesOpen]);

  const winnerCharacter = duel.winner ? (duel.winner === 'host' ? hostCharacter : guestCharacter) : null;
  const banner = state.background;

  return (
    <div className="duel-screen duel-core-battle">
      <header className="duel-header">
        <div>
          <div className="duel-kicker">ФАЙТИНГ НА РАЙОНЕ · БОЙ</div>
          <h1>АРЕНА · РАУНД {duel.round}</h1>
          <div className="duel-subtitle">БОЙ ДО {duel.guest.maxHp ?? GAME_MAX_HP} ПОПАДАНИЙ</div>
          {myEffect.zone && <div className="duel-debuff-line">ДЕБАФ: {myEffect.defenseLimit === 1 ? 'ОДНА ЗАЩИТА' : myEffect.initiative === 'first' ? 'АТАКУЕШЬ ПЕРВЫМ' : 'АТАКУЕШЬ ВТОРЫМ'}</div>}
        </div>
        <div className="duel-header-actions">
          <button type="button" className="duel-button is-ghost is-small" onClick={() => setRulesOpen(true)}>ПРАВИЛА</button>
        </div>
      </header>
      <div className={`duel-arena${resolving ? ' is-battle' : ''}`} style={{ backgroundImage: `url(${assetBase}${banner})` }}>
        <section className="duel-fighter is-left">
          <div className="duel-fighter-stack">
            <div className="duel-fighter-hud">
              <div className="duel-fighter-name">{duel.host.name}</div>
              <HpBar value={shownHp.host} max={duel.host.maxHp ?? GAME_MAX_HP} mine />
            </div>
            <div className="duel-sprite-wrap"><DuelFighterSprite character={hostCharacter} side="left" action={sprite.host} actionKey={sprite.key} nick={duel.host.name} assetBase={assetBase} /></div>
          </div>
        </section>
        <section className="duel-fighter is-right">
          <div className="duel-fighter-stack">
            <div className="duel-fighter-hud">
              <div className="duel-fighter-name">{duel.guest.name}</div>
              <HpBar value={shownHp.guest} max={duel.guest.maxHp ?? GAME_MAX_HP} mine={false} />
            </div>
            <div className="duel-sprite-wrap"><DuelFighterSprite character={guestCharacter} side="right" action={sprite.guest} actionKey={sprite.key} nick={duel.guest.name} assetBase={assetBase} /></div>
          </div>
        </section>
        {fightBanner && <div className="duel-banner" aria-hidden="true"><img src={`${assetBase}game/fight.webp`} alt="" draggable={false} /></div>}
      </div>
      <div className="duel-bottom">
        <div className="duel-target-panel">
          <div className="duel-control-title">{stage === 'attack' ? 'ЦЕЛЬ УДАРА' : 'ЗОНЫ ЗАЩИТЫ'}</div>
          <DuelBodyTarget character={targetCharacter} assetBase={assetBase} attack={stage === 'attack' ? attack : null} defenses={stage === 'defense' ? defenses : []} highlighted={keyboardZone} onSelect={(zone) => (stage === 'attack' ? selectAttack(zone) : selectDefense(zone))} disabled={stage === 'attack' ? attackDisabled : defenseDisabled} />
          <div className="duel-debuff">{stage === 'attack' ? 'ВЫБЕРИ ЗОНУ УДАРА' : `ВЫБЕРИ ${defenseLimit} ${defenseLimit === 1 ? 'ЗАЩИТУ' : 'ЗОНЫ ЗАЩИТЫ'}`}</div>
        </div>
        <div className="duel-fight-panel">
          <div className="duel-stage-row">
            <button type="button" className={`duel-stage${stage === 'attack' ? ' is-attack' : ''}`} onClick={() => setStage('attack')}>1. УДАР {attack ? '✓' : ''}</button>
            <button type="button" className={`duel-stage${stage === 'defense' ? ' is-defense' : ''}`} onClick={() => setStage('defense')} disabled={!attack}>2. ЗАЩИТА · {defenses.length}/{defenseLimit}</button>
          </div>
          {coin && <div className={`duel-coin is-${coin}`} role="status"><span className="duel-coin-disc">{coin === 'host' ? 'И' : coin === 'guest' ? 'Б' : '?'}</span><span>{coin === 'flipping' ? 'МОНЕТКА В ВОЗДУХЕ…' : coin === 'host' ? 'ПЕРВЫМ БЬЁТ ИГРОК' : 'ПЕРВЫМ БЬЁТ ПРОТИВНИК'}</span></div>}
          <div className="duel-log" ref={logRef} aria-label="Лог боя">
            {log.map((line) => <p key={line.id} className={`is-${line.tone}`}>{line.visible === undefined ? line.text : line.text.slice(0, line.visible)}{line.visible !== undefined && <span className="duel-caret">▌</span>}</p>)}
          </div>
          <button type="button" className="duel-button is-red duel-submit" onClick={submit} disabled={!canSubmit}>
            {resolving ? 'РАЗБОР РАУНДА…' : submitting ? 'ХОД ПРИНЯТ…' : 'ОТПРАВИТЬ ХОД'}
          </button>
          <div className="duel-hint">{resolving ? 'РАУНД РАЗЫГРЫВАЕТСЯ…' : needAttack ? 'ШАГ 1. ВЫБЕРИ ЗОНУ УДАРА.' : needDefenses ? `ШАГ 2. ВЫБЕРИ ЕЩЁ ${defenseLimit - defenses.length} ЗАЩИТУ.` : 'ХОД ГОТОВ. НАЖМИ «ОТПРАВИТЬ ХОД».'}</div>
          <div className="duel-keys">← → ↑ ↓ — ЗОНА · ENTER — ВЫБРАТЬ · BACKSPACE — УБРАТЬ ЗАЩИТУ</div>
        </div>
      </div>
      {rulesOpen && <div className="duel-modal" role="dialog" aria-modal="true" onClick={() => setRulesOpen(false)}><div className="duel-modal-box" onClick={(event) => event.stopPropagation()}><div className="duel-modal-head"><b>ПРАВИЛА БОЯ</b><button type="button" className="duel-button is-ghost is-small" onClick={() => setRulesOpen(false)}>ЗАКРЫТЬ</button></div><p>ЦЕЛЬ: снять сопернику все жизни. Каждый раунд выбирай удар и защиты. Голова — атакуешь вторым, пах — первым, руки/ноги — одна защита.</p></div></div>}
      {showResult && (
        <div className="duel-result" role="dialog" aria-modal="true">
          {winnerCharacter && <img className="duel-win-portrait" src={`${assetBase}${FIGHTER_WIN_PORTRAITS[winnerCharacter]}`} alt={FIGHTER_LABELS[winnerCharacter]} draggable={false} />}
          <div className="duel-result-copy">
            <div className="duel-kicker">БОЙ ЗАВЕРШЁН</div>
            <h2>{duel.winner === localSlot ? 'ТЫ ПОБЕДИЛ' : 'ТЫ ПРОИГРАЛ'}</h2>
            <p>{duel.winner ? `${duel[duel.winner].name} ЗАБИРАЕТ ПОБЕДУ.` : 'НИЧЬЯ.'}</p>
            <div className="duel-result-actions">
              <button type="button" className="duel-button is-green" onClick={() => onAction('battle-done')}>{duel.winner === 'host' ? 'ДАЛЬШЕ' : 'ЗАНОВО'}</button>
              {onExit && <button type="button" className="duel-button is-ghost" onClick={onExit}>В БИБЛИОТЕКУ</button>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
