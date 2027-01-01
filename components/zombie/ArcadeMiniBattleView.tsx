'use client';

import { focusAndReveal } from '@/lib/focusAndReveal';
import { useEffect, useRef, useState } from 'react';
import { CoreView } from '@/components/platform/CoreView';
import { VitalHud } from '@/components/platform/VitalHud';
import {
  ZOMBIE_ARCADE_AMMO_PRICES,
  ZOMBIE_ARCADE_GRENADE_PRICE,
  ZOMBIE_ARCADE_MAX_STAMINA,
  ZOMBIE_ARCADE_MAX_MEDKITS,
  ZOMBIE_ARCADE_MAX_GRENADES,
  ZOMBIE_ARCADE_MEDKIT_PRICE,
  ZOMBIE_ARCADE_TOTAL_WAVES,
  ZOMBIE_ARCADE_WEAPON_PRICES,
  type ZombieArcadeWeapon,
} from '@/lib/zombieArcade';
import type { ArcadeMiniBattleViewState } from '@/lib/books/zombie/plugins';
import { ZOMBIE_DIFFICULTY_TITLES } from '@/lib/zombieDifficulty';

const AMMO_ITEMS = [
  { id: 'ammo', title: 'Коробки патронов', icon: 'assets/items/ammo.webp' },
  { id: 'shotgun_ammo', title: 'Коробки дробовых патронов', icon: 'assets/items/shotgun_ammo.webp' },
] as const;

export function ArcadeMiniBattleView({
  state,
  onAction,
  onExit,
  assetBase,
}: {
  state: ArcadeMiniBattleViewState;
  onAction: (action: string, payload?: unknown) => void;
  onExit?: () => void;
  assetBase: string;
}) {
  const arcadeRef = useRef<HTMLDivElement>(null);
  const battleLogRef = useRef(0);
  const hitTimerRef = useRef<number | null>(null);
  const healTimerRef = useRef<number | null>(null);
  const healStartTimerRef = useRef<number | null>(null);
  const [hitFlash, setHitFlash] = useState(false);
  const [healFlash, setHealFlash] = useState(false);

  useEffect(() => {
    if (state.phase !== 'battle' || !state.battle) {
      battleLogRef.current = 0;
      setHitFlash(false);
      setHealFlash(false);
      return;
    }
    const log = state.battle.log ?? [];
    const previousLength = battleLogRef.current;
    battleLogRef.current = log.length;
    // Первый лог нового боя — не событие урона/лечения.
    if (previousLength === 0 || previousLength > log.length) return;
    const fresh = log.slice(previousLength);
    const hasDamage = fresh.some((line) => line.startsWith('ОТВЕТ:'));
    const hasHeal = fresh.some((line) => line.startsWith('АПТЕЧКА:'));

    if (hasDamage) {
      setHitFlash(true);
      if (hitTimerRef.current !== null) window.clearTimeout(hitTimerRef.current);
      hitTimerRef.current = window.setTimeout(() => {
        hitTimerRef.current = null;
        setHitFlash(false);
      }, 500);
    }
    if (hasHeal) {
      const showHeal = () => {
        setHealFlash(true);
        if (healTimerRef.current !== null) window.clearTimeout(healTimerRef.current);
        healTimerRef.current = window.setTimeout(() => {
          healTimerRef.current = null;
          setHealFlash(false);
        }, 500);
      };
      if (hasDamage) {
        // Если урон и автоаптечка пришли одним событием, сначала показываем удар.
        if (healStartTimerRef.current !== null) window.clearTimeout(healStartTimerRef.current);
        healStartTimerRef.current = window.setTimeout(() => {
          healStartTimerRef.current = null;
          showHeal();
        }, 500);
      } else {
        showHeal();
      }
    }
  }, [state.phase, state.battle]);

  useEffect(() => () => {
    if (hitTimerRef.current !== null) window.clearTimeout(hitTimerRef.current);
    if (healTimerRef.current !== null) window.clearTimeout(healTimerRef.current);
    if (healStartTimerRef.current !== null) window.clearTimeout(healStartTimerRef.current);
  }, []);

  // Фокус на первой доступной кнопке меню/магазина/финала.
  useEffect(() => {
    const root = arcadeRef.current;
    if (!root || state.phase === 'battle') return;
    const selector = state.phase === 'intro'
      ? '.zombie-arcade-intro button:not(:disabled)'
      : state.phase === 'shop'
        ? '.zombie-arcade-shop button:not(:disabled)'
        : '.zombie-arcade-end button:not(:disabled)';
    const frame = window.requestAnimationFrame(() => {
      focusAndReveal(root.querySelector<HTMLButtonElement>(selector));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [state.phase]);

  // Стрелки + Enter для всех кнопок аркады, включая магазин и бой.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
      const isArrow = event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowRight';
      if (!isArrow && event.key !== 'Enter') return;
      const root = arcadeRef.current;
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

  const shopWeapons = state.weaponDefs.filter((weapon) => weapon.id !== 'fists' && ZOMBIE_ARCADE_WEAPON_PRICES[weapon.id]);
  const ammoItems = AMMO_ITEMS.map((item) => ({
    ...item,
    price: ZOMBIE_ARCADE_AMMO_PRICES[item.id],
    count: state.ammo[item.id] ?? 0,
  }));

  const buyWeapon = (weapon: ZombieArcadeWeapon) => onAction('buy-weapon', { id: weapon.id });
  const buyAmmo = (id: string) => onAction('buy-ammo', { id });
  const buyMedkit = () => onAction('buy-medkit');
  const buyGrenade = () => onAction('buy-grenade');

  const content = state.phase === 'intro' ? (
    <div className="zombie-arcade-intro">
      <div className="battle-kicker">КРОВЬ ЗОМБИ · ВЫЖИВАНИЕ ВОЛНАМИ · {ZOMBIE_DIFFICULTY_TITLES[state.difficulty]}</div>
      <h2>ПОДВАЛ</h2>
      <p>Ты оказался в подвале вместе с Борисом и Грегором — теми, кто в истории содержит лавку. В боях они не участвуют: ты сражаешься один, а они держат лавку.</p>
      <p>Каждый раунд вы отражаете атаку за атакой. Каждая волна случайна, но становится всё тяжелее: в первой волне половина базового отряда, во второй — базовые 3–8 противников, а дальше количество умножается на 1.5 за каждую следующую волну. В первых двух волнах — только крысы или собаки, начиная с третьей — собаки, обычные зомби и зомби с оружием.</p>
      <p>Волн восемь. Девятая — Зомби-Конг. Десятая — Юрр. За обыск вы получаете от 15 до 25 долларов в базе, сумма тоже умножается на 1.5 за каждую волну. Между волнами можно купить оружие, аптечки, гранаты и патроны у Бориса и Грегора.</p>
      <p>Ограничения: аптечек — не больше {ZOMBIE_ARCADE_MAX_MEDKITS}, гранат — не больше {ZOMBIE_ARCADE_MAX_GRENADES}.</p>
      <p>Оружие расходует одну коробку патронов за бой. Без патронов им нельзя пользоваться.</p>
      <div className="zombie-arcade-phone">Враги: крысы или собаки в первых двух волнах; с третьей — собаки, зомби без оружия и зомби с оружием.</div>
      <div className="zombie-arcade-buttons">
        <button type="button" className="duel-button is-green" onClick={() => onAction('start')}>НАЧАТЬ ВЫЖИВАНИЕ</button>
        <button type="button" className="duel-button is-ghost" onClick={onExit}>НАЗАД</button>
      </div>
      <div className="zombie-arcade-phone">СТРЕЛКИ — ВЫБОР · ENTER — ПОДТВЕРДИТЬ</div>
    </div>
  ) : state.phase === 'battle' ? (
    <div className="battle-room">
      {state.battleView ? (
        <CoreView
          key={`${state.waveNumber}-${state.battle ? 'battle' : 'none'}`}
          model={state.battleView}
          onAction={(action, payload) => onAction('battle', { type: action, payload })}
          assetBase={assetBase}
        />
      ) : (
        <div className="battle-error">БОЕВАЯ АКТИВНОСТЬ НЕ ЗАПУСТИЛАСЬ</div>
      )}
    </div>
  ) : state.phase === 'shop' ? (
    <div className="zombie-arcade-shop">
      <div className="battle-kicker">ВОЛНА {state.waveNumber} ПРОЙДЕНА · ОБЫСК: +${state.lastLoot}</div>
      <h2>ЛАВКА БОРИСА И ГРЕГОРА</h2>
      <div className="zombie-arcade-stats">
        <span>ДЕНЬГИ: ${state.money}</span>
        <VitalHud title="Выносливость" value={state.stamina} max={ZOMBIE_ARCADE_MAX_STAMINA} />
        <span>АПТЕЧКИ: {state.medkits} / {ZOMBIE_ARCADE_MAX_MEDKITS}</span>
        <span>ГРАНАТЫ: {state.grenades ?? 0} / {ZOMBIE_ARCADE_MAX_GRENADES}</span>
        <span>ПАТРОНЫ: {state.ammo.ammo ?? 0} / {state.ammo.shotgun_ammo ?? 0}</span>
      </div>
      <div className="zombie-arcade-grid">
        {shopWeapons.map((weapon) => {
          const price = ZOMBIE_ARCADE_WEAPON_PRICES[weapon.id];
          const owned = state.weapons.includes(weapon.id);
          return (
            <button
              key={weapon.id}
              type="button"
              className={`zombie-arcade-offer${owned ? ' is-owned' : ''}`}
              disabled={owned || state.money < price}
              onClick={() => buyWeapon(weapon)}
            >
              {weapon.icon && <img src={`${assetBase}${weapon.icon}`} alt="" />}
              <span><b>{weapon.title}</b><small>{weapon.damage}{weapon.ammo ? ' · нужны патроны' : ''}</small></span>
              <em>{owned ? 'КУПЛЕНО' : `$${price}`}</em>
            </button>
          );
        })}
        {ammoItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className="zombie-arcade-offer"
            disabled={state.money < item.price}
            onClick={() => buyAmmo(item.id)}
          >
            <img src={`${assetBase}${item.icon}`} alt="" />
            <span><b>{item.title}</b><small>в наличии: {item.count}</small></span>
            <em>${item.price}</em>
          </button>
        ))}
        <button
          type="button"
          className="zombie-arcade-offer"
          disabled={state.money < ZOMBIE_ARCADE_MEDKIT_PRICE || state.medkits >= ZOMBIE_ARCADE_MAX_MEDKITS}
          onClick={buyMedkit}
        >
          <img src={`${assetBase}assets/items/medkit.webp`} alt="" />
          <span><b>Аптечка</b><small>в наличии: {state.medkits} / {ZOMBIE_ARCADE_MAX_MEDKITS}</small></span>
          <em>{state.medkits >= ZOMBIE_ARCADE_MAX_MEDKITS ? 'МАКС' : `$${ZOMBIE_ARCADE_MEDKIT_PRICE}`}</em>
        </button>
        <button
          type="button"
          className="zombie-arcade-offer"
          disabled={state.money < ZOMBIE_ARCADE_GRENADE_PRICE || (state.grenades ?? 0) >= ZOMBIE_ARCADE_MAX_GRENADES}
          onClick={buyGrenade}
        >
          <img src={`${assetBase}assets/items/grenade.webp`} alt="" />
          <span><b>Гранаты</b><small>в наличии: {state.grenades ?? 0} / {ZOMBIE_ARCADE_MAX_GRENADES}</small></span>
          <em>{(state.grenades ?? 0) >= ZOMBIE_ARCADE_MAX_GRENADES ? 'МАКС' : `$${ZOMBIE_ARCADE_GRENADE_PRICE}`}</em>
        </button>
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
      <div className="battle-kicker">ВЫЖИВАНИЕ · ВОЛНА {state.waveNumber} / {ZOMBIE_ARCADE_TOTAL_WAVES}</div>
      <h2>{state.phase === 'victory' ? 'ВЫЖИВАНИЕ ПРОЙДЕНО' : 'ПОРАЖЕНИЕ'}</h2>
      <p>{state.phase === 'victory' ? 'Ты пережил Конга и Юрра. Борис и Грегор выбираются из подвала живыми.' : 'Подвал остался за зомби. В следующий раз повезёт больше.'}</p>
      <div className="zombie-arcade-buttons">
        <button type="button" className="duel-button is-green" onClick={() => onAction('restart')}>СЫГРАТЬ ЕЩЁ</button>
        <button type="button" className="duel-button is-ghost" onClick={onExit}>В МЕНЮ</button>
      </div>
      <div className="zombie-arcade-phone">СТРЕЛКИ — ВЫБОР · ENTER — ПОДТВЕРДИТЬ</div>
    </div>
  );

  return (
    <div ref={arcadeRef} className={`battle-screen zombie-arcade${hitFlash ? ' is-hit' : ''}${healFlash ? ' is-healed' : ''}`}>
      {hitFlash && <div className="combat-hit-flash is-hit core-hit-flash" aria-hidden="true" />}
      {healFlash && <div className="combat-heal-flash is-hit core-hit-flash" aria-hidden="true" />}
      <div className="battle-topbar">
        <span className="battle-title">
          {state.phase === 'intro' ? 'КРОВЬ ЗОМБИ · ВЫЖИВАНИЕ' : `ВЫЖИВАНИЕ · ВОЛНА ${state.waveNumber} / ${ZOMBIE_ARCADE_TOTAL_WAVES}`}
        </span>
        <div className="battle-top-right">
          {state.phase === 'battle' && state.wave && (
            <span className="battle-progress">{state.wave.enemy.name} × {state.wave.count}</span>
          )}
          <span className="battle-progress">СЛОЖНОСТЬ: {ZOMBIE_DIFFICULTY_TITLES[state.difficulty]}</span>
          <span className="zombie-arcade-vital">
            <VitalHud title="Выносливость" value={state.stamina} max={ZOMBIE_ARCADE_MAX_STAMINA} />
          </span>
          <span className="battle-progress">ДЕНЬГИ ${state.money}</span>
        </div>
      </div>
      {content}
    </div>
  );
}
