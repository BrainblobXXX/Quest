'use client';

import { useEffect, useRef } from 'react';
import { CoreView } from '@/components/platform/CoreView';
import { VitalHud } from '@/components/platform/VitalHud';
import { focusAndReveal } from '@/lib/focusAndReveal';
import type { SteelRatArenaViewState } from '@/lib/books/steelRat/arena/types';
import type { SteelRatArenaShopOffer } from '@/lib/books/steelRat/arena/data';

function offerDisabled(offer: SteelRatArenaShopOffer, state: SteelRatArenaViewState): boolean {
  if (state.money < offer.price) return true;
  if (offer.kind === 'item') {
    const id = offer.id as keyof typeof state.inventory;
    return state.inventory[id] >= (offer.max ?? 3);
  }
  if (offer.kind === 'weapon') return state.weapons.includes(offer.id as (typeof state.weapons)[number]);
  if (offer.kind === 'armor') return state.armor;
  if (offer.kind === 'upgrade') return state.hpBonus >= (offer.max ?? 3);
  if (offer.kind === 'heal') return state.hp >= state.maxHp;
  return false;
}

function offerStatus(offer: SteelRatArenaShopOffer, state: SteelRatArenaViewState): string {
  if (offer.kind === 'item') {
    const id = offer.id as keyof typeof state.inventory;
    return `${state.inventory[id]} / ${offer.max ?? 3}`;
  }
  if (offer.kind === 'weapon') return state.weapons.includes(offer.id as (typeof state.weapons)[number]) ? 'КУПЛЕНО' : `$${offer.price}`;
  if (offer.kind === 'armor') return state.armor ? 'КУПЛЕНО' : `$${offer.price}`;
  if (offer.kind === 'upgrade') return `${state.hpBonus} / ${offer.max ?? 3}`;
  if (offer.kind === 'heal') return state.hp >= state.maxHp ? 'HP ПОЛНО' : `$${offer.price}`;
  return `$${offer.price}`;
}

export function SteelRatArenaView({
  state,
  onAction,
  onExit,
  assetBase,
}: {
  state: SteelRatArenaViewState;
  onAction: (action: string, payload?: unknown) => void;
  onExit?: () => void;
  assetBase: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (state.phase === 'battle') return;
    const root = rootRef.current;
    if (!root) return;
    const selector = state.phase === 'intro'
      ? '.zombie-arcade-intro button:not(:disabled)'
      : state.phase === 'shop'
        ? '.zombie-arcade-shop button:not(:disabled)'
        : '.zombie-arcade-end button:not(:disabled)';
    const frame = window.requestAnimationFrame(() => focusAndReveal(root.querySelector<HTMLButtonElement>(selector)));
    return () => window.cancelAnimationFrame(frame);
  }, [state.phase]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      const isArrow = event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowRight';
      if (!isArrow && event.key !== 'Enter') return;
      const root = rootRef.current;
      if (!root) return;
      const selector = state.phase === 'battle'
        ? '.battle-room button:not(:disabled)'
        : state.phase === 'intro'
          ? '.zombie-arcade-intro button:not(:disabled)'
          : state.phase === 'shop'
            ? '.zombie-arcade-shop button:not(:disabled)'
            : '.zombie-arcade-end button:not(:disabled)';
      const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>(selector)).filter((button) => button.offsetParent !== null);
      if (buttons.length === 0) return;
      const active = document.activeElement;
      const current = active instanceof HTMLButtonElement ? buttons.indexOf(active) : -1;
      if (event.key === 'Enter') {
        if (current >= 0) {
          event.preventDefault();
          buttons[current].click();
        }
        return;
      }
      event.preventDefault();
      const delta = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
      const next = current < 0
        ? (delta > 0 ? 0 : buttons.length - 1)
        : (current + delta + buttons.length) % buttons.length;
      focusAndReveal(buttons[next]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state.phase]);

  const intro = state.phase === 'intro';
  const battle = state.phase === 'battle';
  const shop = state.phase === 'shop';
  const victory = state.phase === 'victory';

  const content = intro ? (
    <div className="zombie-arcade-intro">
      <div className="battle-kicker">СТАЛЬНАЯ КРЫСА · АРЕНА СЕЙДИ-САДИСТИК</div>
      <h2>АРЕНА СЕЙДИ-САДИСТИК</h2>
      <p>Ты выходишь на арену Сейди-Садистик, чтобы пройти десять волн и выжить. В лавке между волнами можно купить оружие, гранаты, аптечки, броню и закалку.</p>
      <p>Боссы ждут на 5-й, 8-й и 10-й волнах: Верзила, Волосатый Гарри и Гигант. После каждой победы — лавка и награда. После десятой волны арена будет покорена.</p>
      <p>Стартовый набор: Новобранец, перочинный нож и одна аптечка. Деньги: ${state.money}.</p>
      <p>В бою доступны купленные гранаты, аптечки, пояс-невидимка и оружие. HP переносится между волнами.</p>
      <div className="zombie-arcade-buttons">
        <button type="button" className="duel-button is-green" onClick={() => onAction('start')}>НАЧАТЬ ВЫЖИВАНИЕ</button>
        <button type="button" className="duel-button is-ghost" onClick={onExit}>НАЗАД</button>
      </div>
      <div className="zombie-arcade-phone">СТРЕЛКИ — ВЫБОР · ENTER — ПОДТВЕРДИТЬ</div>
    </div>
  ) : battle ? (
    <div className="battle-room">
      {state.battleView ? (
        <CoreView
          key={`${state.waveNumber}-${state.battleView ? 'battle' : 'none'}`}
          model={state.battleView}
          onAction={(action, payload) => onAction('battle', { type: action, payload })}
          assetBase={assetBase}
        />
      ) : (
        <div className="battle-error">БОЕВАЯ АКТИВНОСТЬ НЕ ЗАПУСТИЛАСЬ</div>
      )}
    </div>
  ) : shop ? (
    <div className="zombie-arcade-shop">
      <div className="battle-kicker">ВОЛНА {state.waveNumber} ПРОЙДЕНА · ОБЫСК: +${state.lastLoot}</div>
      <h2>ЛАВКА СЕЙДИ-САДИСТИК</h2>
      <div className="zombie-arcade-stats">
        <span>ДЕНЬГИ: ${state.money}</span>
        <VitalHud title="HP" value={state.hp} max={state.maxHp} />
        <span>АПТЕЧКИ: {state.inventory.medkit} / 3</span>
        <span>ДЫМ: {state.inventory.smoke} / 3</span>
        <span>СОН: {state.inventory.sleep} / 3</span>
        <span>ПОЯС: {state.inventory.belt} / 3</span>
      </div>
      <div className="zombie-arcade-grid">
        {state.offers.map((offer) => {
          const disabled = offerDisabled(offer, state);
          const owned = offer.kind === 'weapon' && state.weapons.includes(offer.id as (typeof state.weapons)[number]);
          return (
            <button
              key={offer.id}
              type="button"
              className={`zombie-arcade-offer${owned ? ' is-owned' : ''}`}
              disabled={disabled}
              onClick={() => onAction('buy', { id: offer.id })}
            >
              {offer.icon && <img src={`${assetBase}${offer.icon}`} alt="" />}
              <span>
                <b>{offer.title}</b>
                <small>{offer.description}</small>
              </span>
              <em>{offerStatus(offer, state)}</em>
            </button>
          );
        })}
      </div>
      {state.log.length > 0 && <div className="zombie-arcade-log">{state.log.slice(-5).map((line, index) => <p key={`${line}-${index}`}>{line}</p>)}</div>}
      <div className="zombie-arcade-buttons">
        <button type="button" className="duel-button is-green" onClick={() => onAction('next-wave')}>НАЧАТЬ ВОЛНУ {state.waveNumber + 1}</button>
        <button type="button" className="duel-button is-ghost" onClick={onExit}>В МЕНЮ</button>
      </div>
      <div className="zombie-arcade-phone">СТРЕЛКИ — ВЫБОР · ENTER — ПОДТВЕРДИТЬ</div>
    </div>
  ) : (
    <div className="zombie-arcade-end">
      <div className="battle-kicker">АРЕНА СЕЙДИ-САДИСТИК · ВОЛНА {state.waveNumber} / {state.totalWaves}</div>
      <h2>{victory ? 'АРЕНА ПОКОРЕНА' : 'ПОРАЖЕНИЕ'}</h2>
      <p>{victory ? 'Ты прошёл десять волн и одолел Гиганта. Сейди-Садистик вынуждена признать: Новобранец оказался крепким орешком.' : 'Арена взяла своё. В следующий раз выбери оружие умнее и не жалей монет на броню.'}</p>
      <div className="zombie-arcade-buttons">
        <button type="button" className="duel-button is-green" onClick={() => onAction('restart')}>СЫГРАТЬ ЕЩЁ</button>
        <button type="button" className="duel-button is-ghost" onClick={onExit}>В МЕНЮ</button>
      </div>
      <div className="zombie-arcade-phone">СТРЕЛКИ — ВЫБОР · ENTER — ПОДТВЕРДИТЬ</div>
    </div>
  );

  return (
    <div ref={rootRef} className="battle-screen zombie-arcade steel-rat-arena">
      <div className="battle-topbar">
        <span className="battle-title">
          {intro ? 'АРЕНА СЕЙДИ-САДИСТИК' : `АРЕНА · ВОЛНА ${state.waveNumber} / ${state.totalWaves}`}
        </span>
        <div className="battle-top-right">
          <span className="battle-progress">{state.waveTitle}</span>
          <span className="zombie-arcade-vital">
            <VitalHud title="HP" value={state.hp} max={state.maxHp} />
          </span>
          <span className="battle-progress">МОНЕТЫ ${state.money}</span>
        </div>
      </div>
      {content}
    </div>
  );
}
