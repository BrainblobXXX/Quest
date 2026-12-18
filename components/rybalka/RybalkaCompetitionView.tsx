'use client';

import { useEffect, useState } from 'react';
import { SpriteView } from '@/components/platform/SpriteView';
import { FishingChanceProvider, FishingRing, StopChanceBar } from '@/components/platform/StopChanceBar';
import type {
  DuelCompetitionOutcome,
  DuelCompetitionRoundResult,
  DuelCompetitionViewState,
  RybalkaCompetitionGuestStage,
} from '@/lib/core';

const BITE_FRAMES = ['assets/fishing/bobber-2.webp', 'assets/fishing/bobber-3.webp', 'assets/fishing/bubbles.webp'];
const CATCH_FRAMES = ['assets/fishing/fight-1.webp'];
const IDLE_FRAMES = ['assets/fishing/cast-1.webp'];
const CAST_FRAMES = ['assets/fishing/cast-1.webp', 'assets/fishing/cast-2.webp', 'assets/fishing/cast-3.webp', 'assets/fishing/cast-4.webp'];
const MAX_FATIGUE = 10;
const MAX_INTOXICATION = 10;

function resultText(result: DuelCompetitionRoundResult): string {
  if (result.hostPoint) return 'ОЧКО ВАМ';
  if (result.guestPoint) return 'ОЧКО БОТУ';
  return 'НИЧЬЯ';
}

function outcomeText(outcome: DuelCompetitionOutcome): string {
  if (!outcome.bite) return 'БЕЗ ПОКЛЁВКИ';
  return outcome.caught ? 'ПОЙМАЛ РЫБУ' : 'СХОД';
}

export function RybalkaCompetitionView({
  state,
  onAction,
  onExit,
  assetBase,
}: {
  state: DuelCompetitionViewState;
  onAction: (action: string, payload?: unknown) => void;
  onExit?: () => void;
  assetBase: string;
}) {
  const [actionIndex, setActionIndex] = useState(0);
  const [resultIndex, setResultIndex] = useState(0);

  const contest = state.contestState;
  const botPlan = contest.guestPlan;
  const botStage = contest.guestStage;
  const playerStage = contest.hostStage;
  const playerOutcome = state.host.outcome;
  const botOutcome = state.guest.outcome ?? (botStage === 'done' ? botPlan : undefined);
  const isResult = state.phase === 'round-end' || state.phase === 'finished';
  const isChance = state.phase === 'round' && (playerStage === 'bite' || playerStage === 'catch');
  const playerWaitingForBot = Boolean(playerOutcome) && botStage !== 'done' && state.phase === 'round';
  const botWaiting = botStage === 'done' && !playerOutcome && state.phase === 'round';

  useEffect(() => {
    if (state.phase === 'ready') setActionIndex(0);
    if (isResult) setResultIndex(0);
  }, [state.phase, isResult]);

  // Бот идёт по тем же стадиям; таймеры ставит презентация, переходы — core-плагин.
  useEffect(() => {
    if (state.phase !== 'round') return;
    if (botStage === 'idle' || botStage === 'done') return;
    const timing = contest.guestTiming;
    const delay = botStage === 'casting'
      ? 1600
      : botStage === 'bite'
        ? (timing?.bite ?? 5) * 1000
        : botStage === 'catch'
          ? (timing?.catch ?? 5) * 1000
          : 0;
    if (delay <= 0) return;
    const timer = window.setTimeout(() => onAction('guest-advance'), delay);
    return () => window.clearTimeout(timer);
  }, [state.phase, botStage, contest.guestTiming?.bite, contest.guestTiming?.catch, onAction]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const isArrow = event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowRight';
      if (!isArrow && event.key !== 'Enter') return;
      if (state.phase === 'ready') {
        event.preventDefault();
        if (isArrow) {
          const delta = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
          setActionIndex((current) => (current + delta + 2) % 2);
        } else if (actionIndex === 0) {
          onAction('start-round');
        } else {
          onAction('drink-beer');
        }
        return;
      }
      if (isChance) {
        if (event.key === 'Enter') {
          event.preventDefault();
          const stopButton = document.querySelector<HTMLButtonElement>('.rybalka-duel-control-panel .stop-chance-button');
          if (stopButton && !stopButton.disabled) stopButton.click();
        }
        return;
      }
      if (isResult) {
        const count = state.winner ? 2 : 1;
        event.preventDefault();
        if (isArrow) {
          const delta = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
          setResultIndex((current) => (current + delta + count) % count);
        } else if (state.winner) {
          if (resultIndex === 0) onAction('restart');
          else onExit?.();
        } else {
          onAction('next-round');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actionIndex, isChance, isResult, onAction, onExit, resultIndex, state.phase, state.winner]);

  const handleChanceAction = (payload: string) => {
    const position = Number(payload.slice(payload.lastIndexOf(':') + 1));
    onAction('stop-chance', { position });
  };

  const playerStatus = playerOutcome
    ? `${outcomeText(playerOutcome)}${playerWaitingForBot ? ' · ЖДЁТ СОПЕРНИКА' : ''}`
    : state.phase === 'ready' ? 'ГОТОВ'
      : playerStage === 'bite' ? 'ЖДЁТ ПОКЛЁВКИ'
        : playerStage === 'catch' ? 'ВЫВАЖИВАНИЕ'
          : playerStage === 'waiting' ? 'ЖДЁТ СОПЕРНИКА' : '';
  const botStatus = !botPlan || botStage === 'idle'
    ? 'ГОТОВ'
    : botStage === 'casting' ? 'ЗАБРАСЫВАЕТ'
      : botStage === 'bite' ? 'ПОКЛЁВКА'
        : botStage === 'catch' ? 'ВЫВАЖИВАНИЕ'
          : botStage === 'done'
            ? `${outcomeText(botOutcome ?? { bite: false, caught: false })}${botWaiting ? ' · ЖДЁТ СОПЕРНИКА' : ''}`
            : '';

  const playerFrames = playerStage === 'bite'
    ? BITE_FRAMES
    : playerStage === 'catch'
      ? CATCH_FRAMES
      : playerOutcome?.caught ? CATCH_FRAMES : IDLE_FRAMES;
  const botFrames = botStage === 'casting'
    ? CAST_FRAMES
    : botStage === 'bite'
      ? BITE_FRAMES
      : botStage === 'catch'
        ? CATCH_FRAMES
        : botStage === 'done' && botPlan?.caught ? CATCH_FRAMES : IDLE_FRAMES;

  const content = (
    <div className="duel-screen rybalka-duel">
      <header className="duel-header">
        <div>
          <div className="duel-kicker">РЫБАЦКОЕ СОРЕВНОВАНИЕ · ДО {state.targetScore} ОЧКОВ</div>
          <h1>АРЕНА · РАУНД {state.round}</h1>
          <div className="duel-subtitle">ВЫ ПРОТИВ БОТА · ОДИН ЗАБРОС НА РАУНД</div>
        </div>
        {onExit && <button type="button" className="duel-button is-ghost" onClick={onExit}>НАЗАД</button>}
      </header>

      <div
        className="duel-arena rybalka-duel-arena"
        style={{ backgroundImage: `url(${assetBase}assets/game/rybalka-menu-bg.webp)` }}
      >
        <section className="duel-fighter is-left">
          <div className="duel-fighter-stack">
            <div className="duel-fighter-hud">
              <div className="duel-fighter-name">ВЫ</div>
              <div className="rybalka-duel-fighter-score">{state.host.score}</div>
              <div className="rybalka-duel-fighter-status">{playerStatus}</div>
              <div className="rybalka-duel-fighter-chance">
                поклёвка {Math.round(state.hostBiteChance * 100)}% · вылов {Math.round(state.hostCatchChance * 100)}%
              </div>
            </div>
            <div className="duel-sprite-wrap">
              <div className={`fishing-visual generic-activity-stage stage-${playerStage === 'catch' ? 'fight' : playerStage === 'bite' ? 'bite' : 'idle'}`}>
                <div className="generic-stage-primary">
                  {isChance ? (
                    <SpriteView
                      key={`player-${playerStage}`}
                      frames={playerFrames}
                      fps={playerStage === 'bite' ? 4 : 1}
                      loop={playerStage === 'bite'}
                      animate
                      sound={playerStage === 'catch' ? 'assets/sounds/sfx/pull.mp3' : undefined}
                      assetBase={assetBase}
                    >
                      <FishingRing variant={playerStage === 'bite' ? 'bobber' : 'line'} />
                    </SpriteView>
                  ) : (
                    <SpriteView
                      key={`player-${playerOutcome?.caught ? 'caught' : 'idle'}`}
                      frames={playerFrames}
                      fps={1}
                      loop={false}
                      animate={false}
                      assetBase={assetBase}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="duel-fighter is-right">
          <div className="duel-fighter-stack">
            <div className="duel-fighter-hud">
              <div className="duel-fighter-name">БОТ</div>
              <div className="rybalka-duel-fighter-score">{state.guest.score}</div>
              <div className="rybalka-duel-fighter-status">{botStatus}</div>
              <div className="rybalka-duel-fighter-chance">
                поклёвка {Math.round(state.guestBiteChance * 100)}% · вылов {Math.round(state.guestCatchChance * 100)}%
              </div>
            </div>
            <div className="duel-sprite-wrap">
              <div className={`fishing-visual generic-activity-stage stage-${botStage === 'catch' ? 'fight' : botStage === 'bite' ? 'bite' : botStage === 'casting' ? 'cast' : 'idle'}`}>
                <div className="generic-stage-primary">
                  <SpriteView
                    key={`bot-${botStage}-${botPlan?.caught ? 'caught' : 'idle'}`}
                    frames={botFrames}
                    fps={botStage === 'casting' ? 2.5 : botStage === 'bite' ? 4 : 1}
                    loop={botStage === 'bite'}
                    animate={botStage === 'casting' || botStage === 'bite' || botStage === 'catch'}
                    sound={botStage === 'casting' ? 'assets/sounds/sfx/cast.mp3' : botStage === 'catch' ? 'assets/sounds/sfx/pull.mp3' : undefined}
                    assetBase={assetBase}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      <div className="duel-bottom rybalka-duel-bottom">
        <div className="duel-target-panel rybalka-duel-control-panel">
          <div className="duel-control-title">
            {isResult ? 'ИТОГ' : state.phase === 'ready' ? 'УПРАВЛЕНИЕ' : isChance ? 'ВАШ ХОД' : 'ОЖИДАНИЕ'}
          </div>
          {isResult && state.roundResult ? (
            <div className="rybalka-duel-round-result">
              <div className="duel-kicker">РАУНД {state.roundResult.round} · СИНХРОНИЗАЦИЯ</div>
              <h2>{state.winner === 'host' ? 'ПОБЕДА' : state.winner === 'guest' ? 'ПОРАЖЕНИЕ' : resultText(state.roundResult)}</h2>
              <p>ВЫ: {state.roundResult.hostOutcome.bite ? (state.roundResult.hostOutcome.caught ? 'поймали рыбу' : 'сход') : 'без поклёвки'}</p>
              <p>БОТ: {state.roundResult.guestOutcome.bite ? (state.roundResult.guestOutcome.caught ? 'поймал рыбу' : 'сход') : 'без поклёвки'}</p>
              <div className="rybalka-duel-buttons">
                {state.winner ? (
                  <>
                    <button
                      type="button"
                      className={`duel-button is-green${resultIndex === 0 ? ' is-keyboard-selected' : ''}`}
                      onMouseEnter={() => setResultIndex(0)}
                      onClick={() => onAction('restart')}
                    >
                      СЫГРАТЬ ЕЩЁ
                    </button>
                    <button
                      type="button"
                      className={`duel-button is-ghost${resultIndex === 1 ? ' is-keyboard-selected' : ''}`}
                      onMouseEnter={() => setResultIndex(1)}
                      onClick={onExit}
                    >
                      В МЕНЮ
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className={`duel-button is-green${resultIndex === 0 ? ' is-keyboard-selected' : ''}`}
                    onMouseEnter={() => setResultIndex(0)}
                    onClick={() => onAction('next-round')}
                  >
                    СЛЕДУЮЩИЙ РАУНД
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="rybalka-duel-control-stats">
                <span>УСТАЛОСТЬ: {contest.fatigue} / {MAX_FATIGUE}</span>
                <span>ОПЬЯНЕНИЕ: {contest.intoxication} / {MAX_INTOXICATION}</span>
              </div>

              {state.phase === 'ready' && (
                <>
                  <div className="rybalka-duel-control-chance">
                    ШАНС ВЫ: поклёвка {Math.round(state.hostBiteChance * 100)}% · вылов {Math.round(state.hostCatchChance * 100)}%
                  </div>
                  <div className="rybalka-duel-actions">
                    <button
                      type="button"
                      className={`duel-button is-green${actionIndex === 0 ? ' is-keyboard-selected' : ''}`}
                      onMouseEnter={() => setActionIndex(0)}
                      onClick={() => onAction('start-round')}
                    >
                      1. ЗАБРОСИТЬ УДОЧКУ
                    </button>
                    <button
                      type="button"
                      className={`duel-button is-ghost${actionIndex === 1 ? ' is-keyboard-selected' : ''}`}
                      onMouseEnter={() => setActionIndex(1)}
                      onClick={() => onAction('drink-beer')}
                    >
                      2. ВЫПИТЬ ПИВО
                    </button>
                  </div>
                  <div className="duel-hint">ВЫБЕРИ ДЕЙСТВИЕ.</div>
                </>
              )}

              {isChance && (
                <>
                  <StopChanceBar ringMode />
                  <div className="duel-hint">ЖМИ «ОСТАНОВИТЬ», КОГДА КОЛЬЦО ВОЙДЁТ В ЗЕЛЁНУЮ ЗОНУ.</div>
                </>
              )}

              {playerStage === 'waiting' && state.phase === 'round' && (
                <div className="duel-hint">ВЫ ЗАВЕРШИЛИ РАУНД. ЖДЁТЕ БОТА.</div>
              )}
            </>
          )}
          {(state.phase === 'ready' || isChance || isResult) && (
            <div className="duel-keys">
              {isChance ? 'ENTER — ОСТАНОВИТЬ' : 'СТРЕЛКИ — ВЫБОР · ENTER — ПОДТВЕРДИТЬ'}
            </div>
          )}
        </div>

        <div className="duel-fight-panel">
          <div className="duel-control-title">ЛОГ РАУНДА</div>
          <div className="duel-log rybalka-duel-log" aria-live="polite">
            {state.log.slice(-12).map((entry, index) => (
              <p key={`${entry.who}-${entry.text}-${index}`} className={`is-${entry.who === 'host' ? 'player' : entry.who === 'guest' ? 'bot' : 'system'}`}>
                {entry.who === 'host' ? 'ВЫ: ' : entry.who === 'guest' ? 'БОТ: ' : ''}{entry.text}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  if (isChance) {
    const chance = playerStage === 'bite' ? state.hostBiteChance : state.hostCatchChance;
    return (
      <FishingChanceProvider
        action={playerStage}
        chance={chance}
        label={playerStage === 'bite' ? 'ПОДСЕЧКА' : 'ВЫВАЖИВАНИЕ'}
        speed={state.ringSpeed}
        unstable={contest.intoxication >= MAX_INTOXICATION}
        fatigued={contest.fatigue >= MAX_FATIGUE}
        intoxication={contest.intoxication}
        maxIntoxication={MAX_INTOXICATION}
        fatigue={contest.fatigue}
        maxFatigue={MAX_FATIGUE}
        onAction={handleChanceAction}
      >
        {content}
      </FishingChanceProvider>
    );
  }

  return content;
}
