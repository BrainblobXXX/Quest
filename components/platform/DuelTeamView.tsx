'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { FIGHTER_GENDER, FIGHTER_LABELS, FIGHTER_WIN_PORTRAITS, GAME_MAX_HP, GAME_ZONE_LABELS, GAME_ZONES, fighterActionDuration } from '@/lib/duel/config';
import type { DuelAction, DuelZone } from '@/lib/duel/types';
import type { DuelTeamViewState, TeamBattleEvent, TeamSide, TeamUnit } from '@/lib/core/plugins/duel-team/types';
import { DuelFighterSprite } from '@/components/duel/DuelFighterSprite';
import { audio } from '@/lib/audio';
import { DUEL_FIGHT_MUSIC } from '@/lib/duel/soundtrack';

type Props = {
  state: DuelTeamViewState;
  onAction: (action: string, payload?: unknown) => void;
  assetBase: string;
  onExit?: () => void;
  localSide?: TeamSide;
};

type SpriteState = 'idle' | 'attack' | 'block' | 'hurt' | 'die';

/** В бою показываем имя выбранного бойца, а не техническую подпись из сцены. */
function battleUnitName(unit: TeamUnit): string {
  const technical = new Set(['ИГРОК', 'ГЕРОИНЯ', 'ГОСТЬ', 'БОТ']);
  if (technical.has(unit.name.toUpperCase())) {
    return FIGHTER_LABELS[unit.character] ?? unit.name;
  }
  return unit.name;
}

function Hp({ unit }: { unit: TeamUnit }) {
  return (
    <div className="duel-team-hp">
      {Array.from({ length: unit.maxHp ?? GAME_MAX_HP }, (_, i) => <i key={i} className={i < unit.hp ? 'is-on' : ''} />)}
    </div>
  );
}

function DuelName({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const available = el.parentElement?.clientWidth ?? 0;
    const natural = el.scrollWidth;
    setScale(available > 0 && natural > available ? available / natural : 1);
  }, [name]);

  return (
    <strong className="duel-team-name">
      <span ref={ref} style={{ transform: `scaleX(${scale})` }}>{name}</span>
    </strong>
  );
}

function UnitCard({ unit, assetBase, sprite, actionKey, selected, onClick, enemy = false, className = '', style }: { unit: TeamUnit; assetBase: string; sprite: SpriteState; actionKey: string; selected?: boolean; onClick?: () => void; enemy?: boolean; className?: string; style?: CSSProperties }) {
  return (
    <button type="button" data-unit-id={unit.id} className={`duel-team-unit${selected ? ' is-selected' : ''}${unit.alive ? '' : ' is-dead'}${enemy ? ' is-enemy' : ''}${className}`} style={style} onClick={onClick} disabled={!onClick}>
      <div className="duel-team-caption" style={{ width: ((unit.maxHp ?? GAME_MAX_HP) * 12 + Math.max(0, (unit.maxHp ?? GAME_MAX_HP) - 1) * 2) }}>
        <DuelName name={battleUnitName(unit)} />
        <Hp unit={unit} />
      </div>
      <div className="duel-team-sprite">
        <DuelFighterSprite character={unit.character} side={unit.side === 'player' ? 'left' : 'right'} action={sprite} actionKey={actionKey} nick={battleUnitName(unit)} assetBase={assetBase} />
      </div>
    </button>
  );
}

export function DuelTeamView({ state, onAction, assetBase, onExit, localSide = 'player' }: Props) {
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [actions, setActions] = useState<Record<string, DuelAction>>({});
  const [step, setStep] = useState(0);
  const [displayUnits, setDisplayUnits] = useState(state.units);
  const [shownEvents, setShownEvents] = useState<TeamBattleEvent[]>([]);
  const [sprites, setSprites] = useState<Record<string, SpriteState>>({});
  const [animating, setAnimating] = useState(false);
  const [animationDone, setAnimationDone] = useState(false);
  const [coin, setCoin] = useState<{ flipping: boolean; text: string; side: TeamSide } | null>(null);
  const [clash, setClash] = useState<{ attackerId: string; defenderId: string } | null>(null);
  const [cardTransforms, setCardTransforms] = useState<Record<string, string>>({});
  const runId = useRef(0);
  const clashRef = useRef<{ attackerId: string; defenderId: string } | null>(null);

  useEffect(() => {
    if (state.phase === 'targets' || state.phase === 'zones') {
      setTargets({});
      setActions({});
      setStep(0);
      setDisplayUnits(state.units);
      setShownEvents([]);
      setSprites({});
      setAnimationDone(false);
      setCoin(null);
      setClash(null);
      clashRef.current = null;
    }
  }, [state.phase, state.round, state.units]);

  useEffect(() => {
    if (!clash) {
      setCardTransforms({});
      return;
    }
    const arena = document.querySelector<HTMLElement>('.duel-team-arena');
    const board = arena?.querySelector<HTMLElement>('.duel-team-board');
    if (!arena || !board) return;
    const boardRect = board.getBoundingClientRect();
    const a = state.units[clash.attackerId];
    const b = state.units[clash.defenderId];
    if (!a || !b) return;
    const leftId = a.side === 'player' ? a.id : b.id;
    const rightId = a.side === 'player' ? b.id : a.id;
    const leftCard = board.querySelector<HTMLElement>(`[data-unit-id="${leftId}"]`);
    const rightCard = board.querySelector<HTMLElement>(`[data-unit-id="${rightId}"]`);
    if (!leftCard || !rightCard) return;
    const leftSprite = leftCard.querySelector<HTMLElement>('.fighter-frame-current');
    const rightSprite = rightCard.querySelector<HTMLElement>('.fighter-frame-current');
    // offsetLeft/offsetWidth считаем от layout-позиции, а не от текущего
    // getBoundingClientRect: иначе CSS-translate при 2×2 (is-ally-second)
    // попадает в замер и бойцы уезжают мимо центра.
    const leftLayoutCenter = boardRect.left + leftCard.offsetLeft + leftCard.offsetWidth / 2;
    const rightLayoutCenter = boardRect.left + rightCard.offsetLeft + rightCard.offsetWidth / 2;
    const centerX = boardRect.left + boardRect.width / 2;
    const gap = 12;
    const leftHalf = (leftSprite?.offsetWidth || leftCard.offsetWidth) / 2;
    const rightHalf = (rightSprite?.offsetWidth || rightCard.offsetWidth) / 2;
    const leftTarget = centerX - gap / 2 - leftHalf;
    const rightTarget = centerX + gap / 2 + rightHalf;
    setCardTransforms({
      [leftId]: `translateX(${leftTarget - leftLayoutCenter}px)`,
      [rightId]: `translateX(${rightTarget - rightLayoutCenter}px)`,
    });
  }, [clash, state.units]);

  useEffect(() => {
    if (state.phase !== 'battle' || !state.battle) return;
    const battle = state.battle;
    const id = ++runId.current;
    const start = battle.startUnits ?? state.units;
    setDisplayUnits(start);
    setShownEvents([]);
    setSprites({});
    setAnimating(true);
    setAnimationDone(false);
    const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
    const run = async () => {
      clashRef.current = null;
      setClash(null);
      for (let eventIndex = 0; eventIndex < battle.events.length; eventIndex += 1) {
        const event = battle.events[eventIndex];
        if (id !== runId.current) return;
        if (event.kind === 'initiative') {
          const firstUnit = state.units[event.firstId];
          const first = firstUnit ? battleUnitName(firstUnit) : 'БОЕЦ';
          if (event.coin) {
            setCoin({ flipping: true, text: 'БРОСОК МОНЕТКИ…', side: event.firstSide });
            await wait(850);
            if (id !== runId.current) return;
            setCoin({ flipping: false, text: `МОНЕТКА: ПЕРВЫМ БЬЁТ ${first}`, side: event.firstSide });
            setShownEvents((current) => [...current, event]);
            await wait(1100);
            if (id !== runId.current) return;
          } else {
            setCoin({ flipping: false, text: `БЕЗ БРОСКА: ПЕРВЫМ БЬЁТ ${first}`, side: event.firstSide });
            setShownEvents((current) => [...current, event]);
            await wait(1100);
            if (id !== runId.current) return;
          }
          setCoin(null);
          continue;
        }
        if (event.kind === 'attack' || event.kind === 'counter') {
          const pair = { attackerId: event.attackerId, defenderId: event.defenderId };
          const previous = clashRef.current;
          const samePair = previous && (
            (previous.attackerId === pair.attackerId && previous.defenderId === pair.defenderId)
            || (previous.attackerId === pair.defenderId && previous.defenderId === pair.attackerId)
          );
          if (!samePair) {
            if (previous) {
              clashRef.current = null;
              setClash(null);
              await wait(320);
              if (id !== runId.current) return;
            }
            clashRef.current = pair;
            setClash(pair);
            await wait(320);
            if (id !== runId.current) return;
          }
          const attacker = state.units[event.attackerId];
          const defender = state.units[event.defenderId];
          const defenderAction = event.blocked ? 'block' : (event.hpAfter[event.defenderId] === 0 ? 'die' : 'hurt');
          setSprites((current) => ({ ...current, [event.attackerId]: 'attack' }));
          await wait(1000);
          if (id !== runId.current) return;
          setSprites((current) => ({ ...current, [event.defenderId]: defenderAction }));
          setDisplayUnits((current) => {
            const next = { ...current };
            for (const [unitId, hp] of Object.entries(event.hpAfter)) {
              if (next[unitId]) next[unitId] = { ...next[unitId], hp, alive: hp > 0 };
            }
            return next;
          });
          setShownEvents((current) => [...current, event]);
          await wait(defenderAction === 'die' ? fighterActionDuration(defender.character, 'die') + 300 : 1000);
          if (id !== runId.current) return;
          setSprites((current) => ({ ...current, [event.attackerId]: 'idle', [event.defenderId]: defenderAction === 'die' ? 'die' : 'idle' }));
          await wait(500);
          if (id !== runId.current) return;
          const next = battle.events[eventIndex + 1];
          const nextPair = next && (next.kind === 'attack' || next.kind === 'counter')
            ? ((next.attackerId === pair.attackerId && next.defenderId === pair.defenderId) || (next.attackerId === pair.defenderId && next.defenderId === pair.attackerId))
            : next?.kind === 'death';
          if (!nextPair) {
            clashRef.current = null;
            setClash(null);
            await wait(320);
            if (id !== runId.current) return;
          }
          void attacker;
        } else if (event.kind === 'death') {
          const unitId = event.unitId;
          // Анимация смерти уже запущена предшествующим attack/counter-событием;
          // здесь только фиксируем строку лога, не перезапуская die.
          setDisplayUnits((current) => ({ ...current, [unitId]: { ...current[unitId], hp: 0, alive: false } }));
          setShownEvents((current) => [...current, event]);
          await wait(600);
          if (id !== runId.current) return;
          const nextAfterDeath = battle.events[eventIndex + 1];
          if (!nextAfterDeath || nextAfterDeath.kind === 'initiative') {
            clashRef.current = null;
            setClash(null);
            await wait(320);
          }
        }
      }
      if (id === runId.current) {
        setAnimating(false);
        setAnimationDone(true);
        setSprites({});
        clashRef.current = null;
        setClash(null);
      }
    };
    void run();
    return () => { runId.current += 1; };
  }, [state.phase, state.battle, state.units]);

  useEffect(() => {
    audio.playMusic(`${assetBase}${DUEL_FIGHT_MUSIC}`, 0.8, true);
  }, [assetBase]);

  // Управление выбором действий с клавиатуры: стрелки — навигация, Enter — подтверждение.
  useEffect(() => {
    const battleResult = (state.phase === 'battle' || state.phase === 'finished') && animationDone;
    if (state.phase !== 'targets' && state.phase !== 'zones' && !battleResult) return;
    const panel = document.querySelector<HTMLElement>('.duel-team-panel');
    const first = panel?.querySelector<HTMLButtonElement>('button:not(:disabled)');
    first?.focus({ preventScroll: true });
  }, [state.phase, state.round, step, animationDone]);

  useEffect(() => {
    const battleResult = (state.phase === 'battle' || state.phase === 'finished') && animationDone;
    if (state.phase !== 'targets' && state.phase !== 'zones' && !battleResult) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const panel = document.querySelector<HTMLElement>('.duel-team-panel');
      if (!panel) return;
      const buttons = Array.from(panel.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
      if (buttons.length === 0) return;
      const active = document.activeElement;
      if (event.key === 'Enter') {
        if (active instanceof HTMLButtonElement && panel.contains(active)) {
          event.preventDefault();
          active.click();
        }
        return;
      }
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const current = active instanceof HTMLButtonElement ? buttons.indexOf(active) : -1;
      const backwards = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
      const next = current < 0 ? 0 : (current + (backwards ? -1 : 1) + buttons.length) % buttons.length;
      buttons[next]?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.phase, animationDone]);

  const localUnits = Object.values(state.units).filter((unit) => unit.side === localSide && unit.alive);
  const activeUnit = localUnits[Math.min(step, Math.max(0, localUnits.length - 1))];
  const activeTargetReady = Boolean(activeUnit && targets[activeUnit.id]);
  const isOneVsOne = Object.values(state.units).filter((unit) => unit.side === 'player').length <= 1;
  const allUnitsRaw = state.mode === 'pvp' || state.phase === 'battle' ? Object.values(displayUnits) : Object.values(state.units);
  const allUnits = isOneVsOne ? allUnitsRaw : [...allUnitsRaw.filter((unit) => unit.side === 'player').reverse(), ...allUnitsRaw.filter((unit) => unit.side === 'enemy')];
  const renderUnit = (unit: TeamUnit, extraClass = '') => {
    const sprite = sprites[unit.id] ?? (unit.alive ? 'idle' : 'die');
    return <UnitCard key={unit.id} unit={unit} assetBase={assetBase} sprite={sprite} actionKey={sprite === 'die' ? `dead-${unit.id}` : `${state.round}-${unit.id}-${sprite}`} enemy={unit.side !== localSide} className={`${clash && (unit.id === clash.attackerId || unit.id === clash.defenderId) ? ' is-clashing' : ''}${activeUnit && (state.phase === 'targets' || state.phase === 'zones') && unit.id === activeUnit.id ? ' is-active-turn' : ''}${extraClass}`} style={{ transform: cardTransforms[unit.id] }} />;
  };
  const protections = new Set(Object.values(state.protection));
  const defenseLimit = (unit: TeamUnit) => unit.effects.defenseLimit + (protections.has(unit.id) ? 1 : 0);
  const activeActionReady = Boolean(activeUnit && actions[activeUnit.id]?.attackZone && actions[activeUnit.id].defenseZones.length === defenseLimit(activeUnit));

  const setTarget = (actorId: string, targetId: string) => setTargets((current) => ({ ...current, [actorId]: targetId }));
  const setAttack = (actorId: string, zone: DuelZone) => setActions((current) => ({ ...current, [actorId]: { attackZone: zone, defenseZones: current[actorId]?.defenseZones ?? [] } }));
  const toggleDefense = (actorId: string, zone: DuelZone) => setActions((current) => {
    const unit = state.units[actorId];
    const limit = defenseLimit(unit);
    const old = current[actorId]?.defenseZones ?? [];
    if (old.includes(zone)) return { ...current, [actorId]: { ...current[actorId], attackZone: current[actorId]?.attackZone ?? null, defenseZones: old.filter((z) => z !== zone) } };
    if (old.length >= limit) return current;
    return { ...current, [actorId]: { ...current[actorId], attackZone: current[actorId]?.attackZone ?? null, defenseZones: [...old, zone] } };
  });
  const actionsReady = localUnits.every((unit) => actions[unit.id]?.attackZone && actions[unit.id].defenseZones.length === defenseLimit(unit));
  const targetsReady = localUnits.every((unit) => targets[unit.id]);
  const result = state.battle;
  const winner = result?.winnerSide;
  const localWon = winner === localSide;
  const localSideUnits = Object.values(state.units).filter((unit) => unit.side === localSide);
  const winnerHeroine = localWon
    ? localSideUnits.find((unit) => FIGHTER_GENDER[unit.character] === 'Ж') ?? localSideUnits[0]
    : null;
  const winnerPortrait = winnerHeroine ? `${assetBase}${FIGHTER_WIN_PORTRAITS[winnerHeroine.character]}` : null;
  const enemyCount = Object.values(state.units).filter((unit) => unit.side === 'enemy').length;
  const arenaSizeClass = enemyCount <= 1 ? 'is-enemies-1' : enemyCount === 2 ? 'is-enemies-2' : 'is-enemies-3';

  return (
    <div className={`duel-team-view ${arenaSizeClass}`}>
      <header className="duel-team-head">
        <div>
          <div className="duel-kicker">ФАЙТИНГ НА РАЙОНЕ · {isOneVsOne ? '1 НА 1' : '2 НА 2'}</div>
          <h2>АРЕНА · РАУНД {state.round}</h2>
          <div className="duel-team-phase">{state.phase === 'targets' ? 'ФАЗА 0 · ЦЕЛИ' : state.phase === 'zones' ? 'ФАЗА 1 · УДАРЫ' : 'ФАЗА 2 · БОЙ'}</div>
          {state.introLog.length > 0 && state.phase === 'targets' && <div className="duel-team-intro">{state.introLog.join(' ')}</div>}
        </div>
      </header>

      <div className="duel-team-arena">
        <div className="duel-team-arena-bg" style={{ backgroundImage: `url(${assetBase}${state.background})` }} />
        <div className={`duel-team-board${isOneVsOne ? ' is-1v1' : ''}`}>
          {allUnits.map((unit, index) => renderUnit(unit, !isOneVsOne ? [' is-ally-first', ' is-ally-second', ' is-enemy-first', ' is-enemy-second'][index] ?? '' : ''))}
        </div>
      </div>

      {state.phase === 'targets' && activeUnit && (
        <div className="duel-team-panel">
          <div className="duel-team-turn"><span>ШАГ {step + 1}/{localUnits.length}</span><strong>{battleUnitName(activeUnit)} ВЫБИРАЕТ ЦЕЛЬ</strong></div>
          <div className="duel-team-row">
            <div className="duel-team-targets">
              {Object.values(state.units).filter((target) => target.alive && target.id !== activeUnit.id).map((target) => (
                <button type="button" key={target.id} className={`duel-button is-ghost is-small${targets[activeUnit.id] === target.id ? ' is-selected' : ''}`} onClick={() => setTarget(activeUnit.id, target.id)}>
                  {target.side === activeUnit.side ? `ЗАЩИТА: ${battleUnitName(target)}` : `АТАКА: ${battleUnitName(target)}`}
                </button>
              ))}
            </div>
          </div>
          {step < localUnits.length - 1 ? (
            <button type="button" className="duel-button is-green" disabled={!activeTargetReady} onClick={() => setStep(step + 1)}>ДАЛЕЕ</button>
          ) : (
            <button type="button" className="duel-button is-green" disabled={!targetsReady} onClick={() => onAction('targets', targets)}>К ФАЗЕ 1</button>
          )}
        </div>
      )}

      {state.phase === 'zones' && activeUnit && (() => {
        const action = actions[activeUnit.id];
        const limit = defenseLimit(activeUnit);
        const target = state.targets[activeUnit.id] ? state.units[state.targets[activeUnit.id]] : null;
        return (
          <div className="duel-team-panel">
            <div className="duel-team-turn"><span>ШАГ {step + 1}/{localUnits.length}</span><strong>{battleUnitName(activeUnit)} · {target ? (target.side === activeUnit.side ? 'ЗАЩИЩАЕТ' : 'АТАКУЕТ') : ''} · ЗАЩИТ: {limit}</strong></div>
            <div className="duel-team-row">
              <div className="duel-team-zones">
                <span>УДАР:</span>
                {GAME_ZONES.map((zone) => <button type="button" key={zone} className={`duel-button is-small${action?.attackZone === zone ? ' is-red' : ' is-ghost'}`} onClick={() => setAttack(activeUnit.id, zone)}>{GAME_ZONE_LABELS[zone]}</button>)}
              </div>
              <div className="duel-team-zones">
                <span>ЗАЩИТА:</span>
                {GAME_ZONES.map((zone) => <button type="button" key={zone} className={`duel-button is-small${action?.defenseZones.includes(zone) ? ' is-green' : ' is-ghost'}`} onClick={() => toggleDefense(activeUnit.id, zone)}>{GAME_ZONE_LABELS[zone]}</button>)}
              </div>
            </div>
            {step < localUnits.length - 1 ? (
              <button type="button" className="duel-button is-green" disabled={!activeActionReady} onClick={() => setStep(step + 1)}>ДАЛЕЕ</button>
            ) : (
              <button type="button" className="duel-button is-green" disabled={!actionsReady} onClick={() => onAction('zones', state.mode === 'pvp' ? { side: localSide, actions } : actions)}>В БОЙ</button>
            )}
          </div>
        );
      })()}

      {(state.phase === 'battle' || state.phase === 'finished') && (
        <div className="duel-team-panel">
          {coin && <div className={`duel-team-coin${coin.flipping ? ' is-flipping' : ''}`} role="status"><span className="duel-team-coin-disc">{coin.flipping ? '?' : coin.side === 'player' ? 'И' : 'Б'}</span><span>{coin.text}</span></div>}
          <div className="duel-team-log">
            {shownEvents.length === 0 ? <p>РАУНД РАЗЫГРЫВАЕТСЯ…</p> : shownEvents.map((event, index) => (
              <p key={index}>
                {event.kind === 'initiative' && (event.coin ? `МОНЕТКА: ПЕРВЫМ БЬЁТ ${state.units[event.firstId] ? battleUnitName(state.units[event.firstId]!) : 'БОЕЦ'}` : `БЕЗ БРОСКА: ПЕРВЫМ БЬЁТ ${state.units[event.firstId] ? battleUnitName(state.units[event.firstId]!) : 'БОЕЦ'}`)}
                {event.kind === 'attack' && `${state.units[event.attackerId] ? battleUnitName(state.units[event.attackerId]!) : 'БОЕЦ'} БЬЁТ ${state.units[event.defenderId] ? battleUnitName(state.units[event.defenderId]!) : 'БОЕЦ'} В ${GAME_ZONE_LABELS[event.zone]}: ${event.blocked ? 'БЛОК' : `−${event.damage}`}${event.mutual ? ' (ВЗАИМНАЯ АТАКА)' : ''}`}
                {event.kind === 'counter' && `КОНТРАТАКА ${state.units[event.attackerId] ? battleUnitName(state.units[event.attackerId]!) : 'БОЕЦ'} → ${state.units[event.defenderId] ? battleUnitName(state.units[event.defenderId]!) : 'БОЕЦ'}: ${event.blocked ? 'БЛОК' : `−${event.damage}`}`}
                {event.kind === 'death' && `${state.units[event.unitId] ? battleUnitName(state.units[event.unitId]!) : 'БОЕЦ'} ВЫБЫВАЕТ.`}
              </p>
            ))}
          </div>
          {winner && animationDone && typeof document !== 'undefined' && createPortal(
            <div className="duel-team-result-overlay">
              {winnerPortrait && <img className="duel-team-win-portrait" src={winnerPortrait} alt={winnerHeroine ? FIGHTER_LABELS[winnerHeroine.character] : 'ПОБЕДА'} draggable={false} />}
              <div className="duel-team-result-copy">
                <h2>{localWon ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}</h2>
                <div className="duel-result-actions">
                  <button type="button" className="duel-button is-green" onClick={() => onAction('battle-done')}>{localWon ? 'ДАЛЬШЕ' : 'ЗАНОВО'}</button>
                  {onExit && !localWon && <button type="button" className="duel-button is-ghost" onClick={onExit}>В БИБЛИОТЕКУ</button>}
                </div>
              </div>
            </div>,
            document.querySelector<HTMLElement>('.core-lamp-screen, .duel-screen') ?? document.body,
          )}
          {!winner && animationDone && <button type="button" className="duel-button is-green" onClick={() => onAction('battle-done')}>СЛЕДУЮЩИЙ РАУНД</button>}
          {animating && <div className="duel-team-intro">БОЙ ИДЁТ…</div>}
        </div>
      )}
    </div>
  );
}
