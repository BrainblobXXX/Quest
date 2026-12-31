'use client';

import { useEffect, useState } from 'react';
import { SpriteView } from '@/components/platform/SpriteView';
import { FishingChanceProvider, FishingRing, StopChanceBar } from '@/components/platform/StopChanceBar';
import type {
  DuelCompetitionOutcome,
  DuelCompetitionRoundResult,
  DuelCompetitionSide,
  DuelCompetitionViewState,
} from '@/lib/books/rybalka/plugins';

const BITE_FRAMES = ['assets/fishing/bobber-2.webp', 'assets/fishing/bobber-3.webp', 'assets/fishing/bubbles.webp'];
const CATCH_FRAMES = ['assets/fishing/fight-1.webp'];
const IDLE_FRAMES = ['assets/fishing/cast-1.webp'];
const CAST_FRAMES = ['assets/fishing/cast-1.webp', 'assets/fishing/cast-2.webp', 'assets/fishing/cast-3.webp', 'assets/fishing/cast-4.webp'];
const MAX_FATIGUE = 10;
const MAX_INTOXICATION = 10;

function resultText(result: DuelCompetitionRoundResult, local: DuelCompetitionSide, pvp: boolean): string {
  const mePoint = local === 'host' ? result.hostPoint : result.guestPoint;
  if (mePoint) return 'ОЧКО ВАМ';
  const opponentPoint = local === 'host' ? result.guestPoint : result.hostPoint;
  if (opponentPoint) return pvp ? 'ОЧКО СОПЕРНИКУ' : 'ОЧКО БОТУ';
  return 'НИЧЬЯ';
}

function outcomeText(outcome: DuelCompetitionOutcome): string {
  if (!outcome.bite) return 'БЕЗ ПОКЛЁВКИ';
  return outcome.caught ? 'ПОЙМАЛ РЫБУ' : 'СХОД';
}

export function RybalkaCompetitionView({
  state,
  localSide = 'host',
  onAction,
  onExit,
  assetBase,
}: {
  state: DuelCompetitionViewState;
  localSide?: DuelCompetitionSide;
  onAction: (action: string, payload?: unknown) => void;
  onExit?: () => void;
  assetBase: string;
}) {
  const [actionIndex, setActionIndex] = useState(0);
  const [resultIndex, setResultIndex] = useState(0);

  const pvp = state.mode === 'pvp';
  const local = localSide;
  const opponent: DuelCompetitionSide = local === 'host' ? 'guest' : 'host';
  const opponentLabel = pvp ? 'СОПЕРНИК' : 'БОТ';
  const me = state[local];
  const rival = state[opponent];
  const contest = state.contestState;

  const meStage = local === 'host' ? contest.hostStage : contest.guestStage;
  const rivalStage = opponent === 'host' ? contest.hostStage : contest.guestStage;
  const meOutcome = me.outcome;
  const botPlan = pvp ? undefined : contest.guestPlan;
  const rivalOutcome = rival.outcome ?? (!pvp && rivalStage === 'done' ? botPlan : undefined);
  const meFatigue = local === 'host' ? contest.fatigue : contest.guestFatigue;
  const meIntoxication = local === 'host' ? contest.intoxication : contest.guestIntoxication;
  const meBiteChance = local === 'host' ? state.hostBiteChance : state.guestBiteChance;
  const meCatchChance = local === 'host' ? state.hostCatchChance : state.guestCatchChance;
  const rivalBiteChance = opponent === 'host' ? state.hostBiteChance : state.guestBiteChance;
  const rivalCatchChance = opponent === 'host' ? state.hostCatchChance : state.guestCatchChance;
  const meRingSpeed = local === 'host' ? state.hostRingSpeed : state.guestRingSpeed;

  const isResult = state.phase === 'round-end' || state.phase === 'finished';
  const isChance = state.phase === 'round' && (meStage === 'bite' || meStage === 'catch');
  const canCast = state.phase === 'ready' || (pvp && state.phase === 'round' && (meStage === 'ready' || meStage === 'idle') && !meOutcome);
  const meWaitingForRival = state.phase === 'round' && Boolean(meOutcome) && (pvp ? !rivalOutcome : rivalStage !== 'done');
  const rivalWaiting = state.phase === 'round' && !meOutcome && (pvp ? Boolean(rivalOutcome) : rivalStage === 'done');

  useEffect(() => {
    if (state.phase === 'ready') setActionIndex(0);
    if (isResult) setResultIndex(0);
  }, [state.phase, isResult]);

  // Бот идёт по тем же стадиям; таймеры ставит презентация, переходы — core-плагин.
  useEffect(() => {
    if (pvp || state.phase !== 'round') return;
    if (rivalStage === 'idle' || rivalStage === 'done') return;
    const timing = contest.guestTiming;
    const delay = rivalStage === 'casting'
      ? 1600
      : rivalStage === 'bite'
        ? (timing?.bite ?? 5) * 1000
        : rivalStage === 'catch'
          ? (timing?.catch ?? 5) * 1000
          : 0;
    if (delay <= 0) return;
    const timer = window.setTimeout(() => onAction('guest-advance'), delay);
    return () => window.clearTimeout(timer);
  }, [pvp, state.phase, rivalStage, contest.guestTiming?.bite, contest.guestTiming?.catch, onAction]);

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
          onAction('start-round', { side: local });
        } else {
          onAction('drink-beer', { side: local });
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
          if (resultIndex === 0) onAction('restart', { side: local });
          else onExit?.();
        } else {
          onAction('next-round', { side: local });
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [actionIndex, isChance, isResult, local, onAction, onExit, resultIndex, state.phase, state.winner]);

  const handleChanceAction = (payload: string) => {
    const position = Number(payload.slice(payload.lastIndexOf(':') + 1));
    onAction('stop-chance', { position, side: local });
  };

  const genericStatus = (outcome: DuelCompetitionOutcome | undefined, stage: string, waiting: boolean): string => {
    if (outcome) return `${outcomeText(outcome)}${waiting ? ' · ЖДЁТ СОПЕРНИКА' : ''}`;
    if (stage === 'ready' || stage === 'idle') return 'ГОТОВ';
    if (stage === 'bite') return 'ЖДЁТ ПОКЛЁВКИ';
    if (stage === 'catch') return 'ВЫВАЖИВАНИЕ';
    if (stage === 'waiting') return 'ЖДЁТ СОПЕРНИКА';
    return '';
  };

  const meStatus = genericStatus(meOutcome, meStage, meWaitingForRival);
  const rivalStatus = pvp
    ? genericStatus(rivalOutcome, rivalStage, rivalWaiting)
    : !botPlan || rivalStage === 'idle'
      ? 'ГОТОВ'
      : rivalStage === 'casting' ? 'ЗАБРАСЫВАЕТ'
        : rivalStage === 'bite' ? 'ПОКЛЁВКА'
          : rivalStage === 'catch' ? 'ВЫВАЖИВАНИЕ'
            : rivalStage === 'done'
              ? `${outcomeText(rivalOutcome ?? { bite: false, caught: false })}${rivalWaiting ? ' · ЖДЁТ СОПЕРНИКА' : ''}`
              : '';

  const meFrames = meStage === 'bite'
    ? BITE_FRAMES
    : meStage === 'catch'
      ? CATCH_FRAMES
      : meOutcome?.caught ? CATCH_FRAMES : IDLE_FRAMES;
  const rivalFrames = pvp
    ? rivalStage === 'bite'
      ? BITE_FRAMES
      : rivalStage === 'catch'
        ? CATCH_FRAMES
        : rivalOutcome?.caught ? CATCH_FRAMES : IDLE_FRAMES
    : rivalStage === 'casting'
      ? CAST_FRAMES
      : rivalStage === 'bite'
        ? BITE_FRAMES
        : rivalStage === 'catch'
          ? CATCH_FRAMES
          : rivalStage === 'done' && botPlan?.caught ? CATCH_FRAMES : IDLE_FRAMES;

  const meVisualStage = meStage === 'catch' ? 'fight' : meStage === 'bite' ? 'bite' : 'idle';
  const rivalVisualStage = rivalStage === 'catch' ? 'fight' : rivalStage === 'bite' ? 'bite' : !pvp && rivalStage === 'casting' ? 'cast' : 'idle';

  const resultMeOutcome = state.roundResult
    ? (local === 'host' ? state.roundResult.hostOutcome : state.roundResult.guestOutcome)
    : undefined;
  const resultRivalOutcome = state.roundResult
    ? (local === 'host' ? state.roundResult.guestOutcome : state.roundResult.hostOutcome)
    : undefined;
  const logLabel = (who: 'host' | 'guest' | 'system'): string => {
    if (who === 'system') return '';
    if (who === local) return 'ВЫ: ';
    return pvp ? 'СОПЕРНИК: ' : who === 'host' ? 'ВЫ: ' : 'БОТ: ';
  };
  const logClass = (who: 'host' | 'guest' | 'system'): string => {
    if (who === 'system') return 'system';
    return who === local ? 'player' : 'bot';
  };

  const content = (
    <div className="duel-screen rybalka-duel">
      <header className="duel-header">
        <div>
          <div className="duel-kicker">РЫБАЦКОЕ СОРЕВНОВАНИЕ · ДО {state.targetScore} ОЧКОВ</div>
          <h1>АРЕНА · РАУНД {state.round}</h1>
          <div className="duel-subtitle">{pvp ? 'ВЫ ПРОТИВ ИГРОКА' : 'ВЫ ПРОТИВ БОТА'} · ОДИН ЗАБРОС НА РАУНД</div>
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
              <div className="rybalka-duel-fighter-score">{me.score}</div>
              <div className="rybalka-duel-fighter-status">{meStatus}</div>
              <div className="rybalka-duel-fighter-chance">
                поклёвка {Math.round(meBiteChance * 100)}% · вылов {Math.round(meCatchChance * 100)}%
              </div>
            </div>
            <div className="duel-sprite-wrap">
              <div className={`fishing-visual generic-activity-stage stage-${meVisualStage}`}>
                <div className="generic-stage-primary">
                  {isChance ? (
                    <SpriteView
                      key={`player-${meStage}`}
                      frames={meFrames}
                      fps={meStage === 'bite' ? 4 : 1}
                      loop={meStage === 'bite'}
                      animate
                      sound={meStage === 'catch' ? 'assets/sounds/sfx/pull.mp3' : undefined}
                      assetBase={assetBase}
                    >
                      <FishingRing variant={meStage === 'bite' ? 'bobber' : 'line'} />
                    </SpriteView>
                  ) : (
                    <SpriteView
                      key={`player-${meOutcome?.caught ? 'caught' : 'idle'}`}
                      frames={meFrames}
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
              <div className="duel-fighter-name">{opponentLabel}</div>
              <div className="rybalka-duel-fighter-score">{rival.score}</div>
              <div className="rybalka-duel-fighter-status">{rivalStatus}</div>
              <div className="rybalka-duel-fighter-chance">
                поклёвка {Math.round(rivalBiteChance * 100)}% · вылов {Math.round(rivalCatchChance * 100)}%
              </div>
            </div>
            <div className="duel-sprite-wrap">
              <div className={`fishing-visual generic-activity-stage stage-${rivalVisualStage}`}>
                <div className="generic-stage-primary">
                  <SpriteView
                    key={`rival-${rivalStage}-${rivalOutcome?.caught ? 'caught' : 'idle'}`}
                    frames={rivalFrames}
                    fps={rivalStage === 'casting' ? 2.5 : rivalStage === 'bite' ? 4 : 1}
                    loop={rivalStage === 'bite'}
                    animate={rivalStage === 'casting' || rivalStage === 'bite' || rivalStage === 'catch'}
                    sound={rivalStage === 'casting' ? 'assets/sounds/sfx/cast.mp3' : rivalStage === 'catch' ? 'assets/sounds/sfx/pull.mp3' : undefined}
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
            {isResult ? 'ИТОГ' : state.phase === 'ready' ? 'УПРАВЛЕНИЕ' : isChance || canCast ? 'ВАШ ХОД' : 'ОЖИДАНИЕ'}
          </div>
          {isResult && state.roundResult ? (
            <div className="rybalka-duel-round-result">
              <div className="duel-kicker">РАУНД {state.roundResult.round} · СИНХРОНИЗАЦИЯ</div>
              <h2>{state.winner === local ? 'ПОБЕДА' : state.winner ? 'ПОРАЖЕНИЕ' : resultText(state.roundResult, local, pvp)}</h2>
              <p>ВЫ: {resultMeOutcome ? (resultMeOutcome.bite ? (resultMeOutcome.caught ? 'поймали рыбу' : 'сход') : 'без поклёвки') : '—'}</p>
              <p>{opponentLabel}: {resultRivalOutcome ? (resultRivalOutcome.bite ? (resultRivalOutcome.caught ? 'поймал рыбу' : 'сход') : 'без поклёвки') : '—'}</p>
              <div className="rybalka-duel-buttons">
                {state.winner ? (
                  <>
                    <button
                      type="button"
                      className={`duel-button is-green${resultIndex === 0 ? ' is-keyboard-selected' : ''}`}
                      onMouseEnter={() => setResultIndex(0)}
                      onClick={() => onAction('restart', { side: local })}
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
                    onClick={() => onAction('next-round', { side: local })}
                  >
                    СЛЕДУЮЩИЙ РАУНД
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="rybalka-duel-control-stats">
                <span>УСТАЛОСТЬ: {meFatigue} / {MAX_FATIGUE}</span>
                <span>ОПЬЯНЕНИЕ: {meIntoxication} / {MAX_INTOXICATION}</span>
              </div>

              {canCast && (
                <>
                  <div className="rybalka-duel-control-chance">
                    ШАНС ВЫ: поклёвка {Math.round(meBiteChance * 100)}% · вылов {Math.round(meCatchChance * 100)}%
                  </div>
                  <div className="rybalka-duel-actions">
                    <button
                      type="button"
                      className={`duel-button is-green${actionIndex === 0 ? ' is-keyboard-selected' : ''}`}
                      onMouseEnter={() => setActionIndex(0)}
                      onClick={() => onAction('start-round', { side: local })}
                    >
                      1. ЗАБРОСИТЬ УДОЧКУ
                    </button>
                    <button
                      type="button"
                      className={`duel-button is-ghost${actionIndex === 1 ? ' is-keyboard-selected' : ''}`}
                      onMouseEnter={() => setActionIndex(1)}
                      onClick={() => onAction('drink-beer', { side: local })}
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

              {meStage === 'waiting' && state.phase === 'round' && (
                <div className="duel-hint">ВЫ ЗАВЕРШИЛИ РАУНД. ЖДЁТЕ {pvp ? 'СОПЕРНИКА' : 'БОТА'}.</div>
              )}
            </>
          )}
          {(canCast || isChance || isResult) && (
            <div className="duel-keys">
              {isChance ? 'ENTER — ОСТАНОВИТЬ' : 'СТРЕЛКИ — ВЫБОР · ENTER — ПОДТВЕРДИТЬ'}
            </div>
          )}
        </div>

        <div className="duel-fight-panel">
          <div className="duel-control-title">ЛОГ РАУНДА</div>
          <div className="duel-log rybalka-duel-log" aria-live="polite">
            {state.log.slice(-12).map((entry, index) => (
              <p key={`${entry.who}-${entry.text}-${index}`} className={`is-${logClass(entry.who)}`}>
                {logLabel(entry.who)}{entry.text}
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  if (isChance) {
    const chance = meStage === 'bite' ? meBiteChance : meCatchChance;
    return (
      <FishingChanceProvider
        action={meStage === 'bite' ? 'bite' : 'catch'}
        chance={chance}
        label={meStage === 'bite' ? 'ПОДСЕЧКА' : 'ВЫВАЖИВАНИЕ'}
        speed={meRingSpeed}
        unstable={meIntoxication >= MAX_INTOXICATION}
        fatigued={meFatigue >= MAX_FATIGUE}
        intoxication={meIntoxication}
        maxIntoxication={MAX_INTOXICATION}
        fatigue={meFatigue}
        maxFatigue={MAX_FATIGUE}
        onAction={handleChanceAction}
      >
        {content}
      </FishingChanceProvider>
    );
  }

  return content;
}
