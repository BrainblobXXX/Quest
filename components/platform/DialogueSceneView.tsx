'use client';

import { focusAndReveal } from '@/lib/focusAndReveal';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { evaluateCondition, type CoreDialogue, type CoreDialogueLine, type CoreState } from '@/lib/core';
import { useTypewriter } from '@/lib/useTypewriter';
import { useWakeLock } from '@/lib/useWakeLock';
import { configurePreloadCache, preloadImage, preloadImages } from '@/lib/preload';
import {
  initialDialogueState,
  shouldApplyLineEffects,
  shouldResetDialogueOnChange,
} from '@/lib/dialogueCursor';

function joinAssetUrl(assetBase: string, path: string): string {
  if (/^(?:https?:|data:|\/)/.test(path)) return path;
  const clean = path.replace(/^\//, '');
  if (/\/assets\/$/.test(assetBase) && clean.startsWith('assets/')) return `${assetBase}${clean.slice('assets/'.length)}`;
  return `${assetBase}${clean}`;
}

function resolveAsset(path: string | undefined, assetBase: string, assetVersion?: string): string | undefined {
  if (!path) return undefined;
  const url = joinAssetUrl(assetBase, path);
  if (!assetVersion || /^(?:https?:|data:)/.test(url) || /[?&]v=/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}v=${encodeURIComponent(assetVersion)}`;
}

function renderDialogueText(value: string, onChoose?: (letter: string) => void): ReactNode[] {
  const re = /\[([А-ЯЁA-Z])\]/g;
  const nodes: ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(value))) {
    if (match.index > last) nodes.push(value.slice(last, match.index));
    const letter = match[1];
    nodes.push(onChoose ? (
      <button
        key={`ref-${match.index}`}
        type="button"
        className="choice-ref"
        data-variant={letter}
        onClick={() => onChoose(letter)}
      >
        [{letter}]
      </button>
    ) : (
      <span key={`ref-${match.index}`} className="choice-ref" data-variant={letter}>[{letter}]</span>
    ));
    last = re.lastIndex;
  }
  if (last < value.length) nodes.push(value.slice(last));
  return nodes;
}

function lineSpeaker(line: CoreDialogueLine, cast: CoreDialogue['cast']): string {
  if (line.speaker) return line.speaker;
  if (line.actor) return cast?.[line.actor]?.name ?? line.actor;
  return 'РАССКАЗ';
}

function portraitActorClass(actor?: string): string {
  return actor === 'stasyan' || actor === 'igoryan' || actor === 'gopnik' ? ' is-gopnik' : '';
}

export function DialogueSceneView({
  dialogue,
  assetBase = '',
  assetVersion,
  choices,
  items,
  onEffects,
  footer,
  onFinished,
  counters,
  state,
  className,
  onChooseLetter,
  onTextProgress,
  initialLine,
  initialResolved,
  onCursorChange,
  rng = Math.random,
}: {
  dialogue: CoreDialogue;
  assetBase?: string;
  /** Версия assets/ для cache-busting. */
  assetVersion?: string;
  choices?: ReactNode;
  items?: ReactNode;
  onEffects?: (effects: readonly import('@/lib/core').CoreEffect[]) => void;
  /** Дополнительный блок после завершения диалога: бросок, кнопка и т.п. */
  footer?: ReactNode;
  /** Вызывается один раз после последней реплики. */
  onFinished?: () => void;
  /** Значения для подстановки {{counter}} в репликах. */
  counters?: Readonly<Record<string, number>>;
  /** Состояние игры для условий в репликах и ответах. */
  state?: CoreState;
  className?: string;
  onChooseLetter?: (letter: string) => void;
  /** Видимый текст диалога и признак завершения — для отложенного показа предметов. */
  onTextProgress?: (text: string, done: boolean) => void;
  /** Начальный курсор диалога (восстановление после перезагрузки). */
  initialLine?: number;
  /** Уже выбранные случайные реплики. */
  initialResolved?: Record<number, string>;
  /** Персист курсора/выбранных реплик. */
  onCursorChange?: (cursor: { line: number; resolved: Record<number, string> }) => void;
  /** Сессионный rng для случайных реплик/ответов. */
  rng?: () => number;
}) {
  const [initialCursor] = useState(() => initialDialogueState(initialLine, initialResolved));
  const [lineIndex, setLineIndex] = useState(initialCursor.lineIndex);
  const [finished, setFinished] = useState(false);
  const [remoteGlitchVariant, setRemoteGlitchVariant] = useState<number | null>(null);
  const [resolvedReplies, setResolvedReplies] = useState<Record<number, string>>(initialCursor.resolvedReplies);
  const restoredFromLineRef = useRef(initialLine);
  const [replyReaction, setReplyReaction] = useState<{ actor?: string; emotion?: string } | null>(null);
  const [replyReveal, setReplyReveal] = useState<{ lineIndex: number; text: string; charCount: number } | null>(null);
  const [portraitLayers, setPortraitLayers] = useState<{
    current: { actor: string; name: string; image?: string } | null;
    leaving: { actor: string; name: string; image?: string } | null;
    transitioning: boolean;
  }>({ current: null, leaving: null, transitioning: false });
  const logRef = useRef<HTMLDivElement | null>(null);
  const choicesRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const typingRef = useRef(false);
  const finishedRef = useRef(false);
  const replyRevealRef = useRef<typeof replyReveal>(null);
  const advanceRef = useRef<() => void>(() => {});
  const onEffectsRef = useRef(onEffects);
  onEffectsRef.current = onEffects;
  const onTextProgressRef = useRef(onTextProgress);
  onTextProgressRef.current = onTextProgress;
  const onCursorChangeRef = useRef(onCursorChange);
  onCursorChangeRef.current = onCursorChange;
  const appliedEffectsRef = useRef(new Set<number>());
  const prevDialogueRef = useRef<CoreDialogue | null>(null);
  const finishedNotified = useRef(false);

  const lines = useMemo(
    () => dialogue.lines.filter((item) => !item.if || !state || evaluateCondition(state, item.if)),
    [dialogue.lines, state],
  );
  const line = lines[lineIndex];
  const interpolate = (value: string) => counters
    ? value.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_, id: string) => String(counters[id] ?? 0))
    : value;
  const text = interpolate(line?.text ?? '');
  const lineTypewriter = useTypewriter(text, { speedMs: 24, charsPerTick: 1, resetKey: lineIndex });
  const charCount = lineTypewriter.count;
  const skipLineRef = useRef(lineTypewriter.skip);
  skipLineRef.current = lineTypewriter.skip;
  const availableReplies = (line?.choices ?? []).filter((reply) => !reply.if || !state || evaluateCondition(state, reply.if));
  const hasReplies = availableReplies.length > 0;
  const lineTyping = !lineTypewriter.done;
  const typing = lineTyping || Boolean(replyReveal);
  useWakeLock(typing);
  const lastLine = lineIndex >= lines.length - 1;
  typingRef.current = typing;
  finishedRef.current = finished;

  useEffect(() => {
    // Сбрасываем прогресс только при реальной смене диалога, но не на первом
    // монтировании: иначе восстановленный из сейва курсор теряется.
    if (!shouldResetDialogueOnChange(prevDialogueRef.current, dialogue)) {
      prevDialogueRef.current = dialogue;
      return;
    }
    prevDialogueRef.current = dialogue;
    setLineIndex(0);
    setFinished(false);
    setResolvedReplies({});
    setReplyReaction(null);
    setReplyReveal(null);
    restoredFromLineRef.current = undefined;
    appliedEffectsRef.current = new Set();
    finishedNotified.current = false;
  }, [dialogue]);

  useEffect(() => {
    if (!line?.effects?.length) return;
    // Восстановленные строки 0..restoredFromLine уже применялись до перезагрузки.
    if (!shouldApplyLineEffects(lineIndex, restoredFromLineRef.current, appliedEffectsRef.current)) return;
    appliedEffectsRef.current.add(lineIndex);
    onEffectsRef.current?.(line.effects);
  }, [line, lineIndex]);

  useEffect(() => {
    onCursorChangeRef.current?.({ line: lineIndex, resolved: resolvedReplies });
  }, [lineIndex, resolvedReplies]);

  useEffect(() => {
    if (!replyReveal) return;
    if (replyReveal.charCount >= replyReveal.text.length) {
      const timer = window.setTimeout(() => {
        setResolvedReplies((current) => ({ ...current, [replyReveal.lineIndex]: replyReveal.text }));
        setLineIndex((value) => value + 1);
        setReplyReveal(null);
      }, 220);
      return () => window.clearTimeout(timer);
    }
    const timer = window.setTimeout(() => {
      setReplyReveal((current) => current && current.lineIndex === replyReveal.lineIndex
        ? { ...current, charCount: Math.min(current.charCount + 1, current.text.length) }
        : current);
    }, 24);
    return () => window.clearTimeout(timer);
  }, [replyReveal]);

  useEffect(() => {
    if (!hasReplies) return;
    const frame = window.requestAnimationFrame(() => {
      focusAndReveal(document.querySelector<HTMLButtonElement>('.core-dialogue-replies .choice'));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [lineIndex, hasReplies]);

  useEffect(() => {
    const log = logRef.current;
    if (!log) return;
    log.scrollTop = log.scrollHeight;
  }, [charCount, lineIndex]);


  useEffect(() => {
    if (!finished || finishedNotified.current) return;
    finishedNotified.current = true;
    onFinished?.();
  }, [finished, onFinished]);

  useEffect(() => {
    if (!finished) return;
    const frame = window.requestAnimationFrame(() => {
      const log = logRef.current;
      if (log) log.scrollTop = log.scrollHeight;
      const target = choicesRef.current?.querySelector<HTMLButtonElement>('.choice')
        ?? document.querySelector<HTMLButtonElement>('.core-dialogue-actions .choice');
      focusAndReveal(target);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [finished]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (document.querySelector('.settings-overlay, .rules-modal, .lightbox, .core-lamp-inventory-panel')) return;

      const replyButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.core-dialogue-replies .choice'));
      if (replyButtons.length > 0) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
          event.preventDefault();
          event.stopImmediatePropagation();
          const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
          const current = replyButtons.indexOf(document.activeElement as HTMLButtonElement);
          const next = current < 0
            ? (forward ? 0 : replyButtons.length - 1)
            : (current + (forward ? 1 : -1) + replyButtons.length) % replyButtons.length;
          focusAndReveal(replyButtons[next]);
        } else if (event.key === 'Enter') {
          event.preventDefault();
          event.stopImmediatePropagation();
          const active = document.activeElement instanceof HTMLButtonElement ? document.activeElement : replyButtons[0];
          active.click();
        } else if (event.key === ' ') {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
        return;
      }

      if (event.key === ' ') {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (replyRevealRef.current) {
          setReplyReveal((current) => current ? { ...current, charCount: current.text.length } : current);
        } else if (typingRef.current) skipLineRef.current();
        return;
      }

      if (!finishedRef.current) {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.stopImmediatePropagation();
          advanceRef.current();
        }
        return;
      }
      const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>(
        '.core-dialogue-actions .choice:not(:disabled)',
      )).filter((button) => button.offsetParent !== null);
      if (!buttons.length) return;

      if (event.key === 'ArrowDown' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        event.preventDefault();
        event.stopImmediatePropagation();
        const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = current < 0
          ? (forward ? 0 : buttons.length - 1)
          : (current + (forward ? 1 : -1) + buttons.length) % buttons.length;
        focusAndReveal(buttons[next]);
        return;
      }

      if (event.key === 'Enter') {
        event.preventDefault();
        event.stopImmediatePropagation();
        const active = document.activeElement instanceof HTMLButtonElement ? document.activeElement : buttons[0];
        active.click();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const portrait = useMemo(() => {
    if (lines[lineIndex]?.hidePortrait) return null;
    if (replyReaction?.emotion) {
      const member = replyReaction.actor ? dialogue.cast?.[replyReaction.actor] : Object.values(dialogue.cast ?? {})[0];
      const actor = replyReaction.actor ?? Object.keys(dialogue.cast ?? {})[0] ?? 'seller';
      if (member && member.portraits?.[replyReaction.emotion]) {
        return {
          actor,
          name: member.name,
          image: resolveAsset(member.portraits[replyReaction.emotion], assetBase, assetVersion),
        };
      }
    }
    for (let index = lineIndex; index >= 0; index -= 1) {
      const item = lines[index];
      if (!item?.actor) continue;
      const member = dialogue.cast?.[item.actor];
      const emotion = item.emotion ?? 'neutral';
      return {
        actor: item.actor,
        name: member?.name ?? item.actor,
        image: resolveAsset(member?.portraits?.[emotion] ?? member?.portraits?.neutral, assetBase, assetVersion),
      };
    }
    // Не заглядываем в будущие реплики: иначе первой строке без актёра
    // достаётся эмоция персонажа из следующего абзаца. Показываем
    // нейтральный портрет первого персонажа сцены.
    const firstCast = Object.entries(dialogue.cast ?? {})[0];
    if (firstCast) {
      const [actor, member] = firstCast;
      return {
        actor,
        name: member.name,
        image: resolveAsset(member.portraits?.neutral, assetBase, assetVersion),
      };
    }
    return null;
  }, [assetBase, dialogue.cast, lineIndex, lines, replyReaction]);

  useEffect(() => {
    configurePreloadCache({ version: assetVersion });
    const sources = new Set<string>();
    const add = (value: string | undefined) => {
      const src = resolveAsset(value, assetBase, assetVersion);
      if (src) sources.add(src);
    };
    // Сначала текущая и следующая эмоции, только потом остальная сцена.
    if (portrait?.image) void preloadImage(portrait.image, { priority: 'critical' });
    const next = lines[lineIndex + 1];
    if (next?.actor) {
      const member = dialogue.cast?.[next.actor];
      const nextSrc = resolveAsset(member?.portraits?.[next.emotion ?? 'neutral'] ?? member?.portraits?.neutral, assetBase, assetVersion);
      if (nextSrc) void preloadImage(nextSrc, { priority: 'high' });
    }
    // Фоны намеренно не декодируем в JS: им достаточно HTTP-кэша.
    for (const item of lines) {
      for (const object of dialogue.objects ?? []) add(item.objectImages?.[object.id] ?? object.image);
      if (!item.actor) continue;
      const member = dialogue.cast?.[item.actor];
      add(member?.portraits?.[item.emotion ?? 'neutral'] ?? member?.portraits?.neutral);
      for (const reply of item.choices ?? []) {
        const variants = reply.random?.length ? reply.random : [reply];
        for (const variant of variants) {
          const actor = variant.responseActor ?? reply.responseActor;
          const emotion = variant.responseEmotion ?? reply.responseEmotion;
          if (actor && emotion) add(dialogue.cast?.[actor]?.portraits?.[emotion]);
        }
      }
    }
    void preloadImages([...sources], { priority: 'normal' });
  }, [assetBase, assetVersion, dialogue, lines, lineIndex, portrait?.image]);

  useEffect(() => {
    const next = lines[lineIndex + 1];
    if (!next?.actor) return;
    const member = dialogue.cast?.[next.actor];
    const src = resolveAsset(member?.portraits?.[next.emotion ?? 'neutral'] ?? member?.portraits?.neutral, assetBase, assetVersion);
    if (src) void preloadImage(src, { priority: 'high' });
  }, [assetBase, assetVersion, dialogue.cast, lineIndex, lines]);

  useEffect(() => {
    setPortraitLayers((previous) => {
      if (previous.current?.image === portrait?.image) {
        // Та же эмоция/картинка — никакого crossfade, даже если предыдущий
        // переход ещё не успел завершиться.
        return { ...previous, current: portrait, leaving: null, transitioning: false };
      }
      // Анимируем только реальную смену картинки, не каждую новую реплику.
      return {
        current: portrait,
        leaving: previous.current,
        transitioning: Boolean(previous.current?.image && portrait?.image),
      };
    });
    if (!portrait?.image) return;
    const timer = window.setTimeout(() => {
      setPortraitLayers((previous) => previous.current?.image === portrait.image
        ? { ...previous, leaving: null, transitioning: false }
        : previous);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [portrait]);

  const advance = () => {
    if (replyRevealRef.current) {
      setReplyReveal((current) => current ? { ...current, charCount: current.text.length } : current);
      return;
    }
    if (lineTyping) {
      lineTypewriter.skip();
      return;
    }
    if (hasReplies) return;
    if (!lastLine) {
      setLineIndex((value) => value + 1);
      return;
    }
    if (!finished) setFinished(true);
  };

  advanceRef.current = advance;

  useEffect(() => {
    const completed = lines.slice(0, lineIndex).map((item, index) =>
      interpolate(resolvedReplies[index] ?? item.text)).join(' ');
    const current = text.slice(0, charCount);
    const visible = `${completed} ${current} ${replyReveal?.text.slice(0, replyReveal.charCount) ?? ''}`.trim();
    onTextProgressRef.current?.(visible, finished && !typing);
  }, [lines, lineIndex, text, charCount, resolvedReplies, replyReveal, finished, typing]);

  // Автопродолжение: следующая реплика сама появляется после паузы.
  // Если у текущей реплики есть выбор — ждём игрока.
  // Если выбор будет в следующей реплике — переходим к ней сразу.
  const nextLine = lines[lineIndex + 1];
  const nextHasReplies = Boolean(nextLine?.choices?.some((reply) =>
    !reply.if || !state || evaluateCondition(state, reply.if)));
  useEffect(() => {
    if (!lineTypewriter.done || typing || finished || hasReplies) return;
    // Не обрываем crossfade портрета следующей репликой: ждём, пока
    // переход эмоции завершится, и только потом запускаем паузу чтения.
    if (portraitLayers.transitioning) return;
    // Последняя реплика сразу открывает выбор/лавку/следующую сцену.
    const timer = window.setTimeout(() => advanceRef.current(), !nextLine || nextHasReplies ? 0 : 1000);
    return () => window.clearTimeout(timer);
  }, [lineTypewriter.done, typing, finished, hasReplies, nextHasReplies, nextLine, lineIndex, portraitLayers.transitioning]);

  const isRemotePortrait = (actor?: string) => Boolean((dialogue.remote && actor === 'jim') || (actor && dialogue.cast?.[actor]?.remote));
  const remotePortraitKey = portraitLayers.current?.image && isRemotePortrait(portraitLayers.current.actor)
    ? `${portraitLayers.current.actor ?? ''}:${portraitLayers.current.image}`
    : null;

  // Помехи дальней связи включаются короткими вспышками через случайные
  // промежутки 2–4 секунды; рисунок каждого всплеска выбирается случайно.
  useEffect(() => {
    if (!remotePortraitKey) {
      setRemoteGlitchVariant(null);
      return;
    }
    let cancelled = false;
    const timers: number[] = [];
    const schedule = () => {
      const delay = 2000 + Math.floor(Math.random() * 2001);
      const start = window.setTimeout(() => {
        if (cancelled) return;
        setRemoteGlitchVariant(Math.floor(Math.random() * 4));
        const duration = 280 + Math.floor(Math.random() * 180);
        const end = window.setTimeout(() => {
          if (cancelled) return;
          setRemoteGlitchVariant(null);
          schedule();
        }, duration);
        timers.push(end);
      }, delay);
      timers.push(start);
    };
    schedule();
    return () => {
      cancelled = true;
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [remotePortraitKey]);

  const stageBackground = useMemo(() => {
    for (let index = lineIndex; index >= 0; index -= 1) {
      const background = lines[index]?.background;
      if (background) return background;
    }
    return dialogue.background;
  }, [dialogue.background, lineIndex, lines]);

  const handleDialogueClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (finished) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, .core-dialogue-actions, .core-dialogue-choices, .core-dialogue-replies')) return;
    advance();
  };

  return (
    <section className={`core-dialogue-stage${className ? ` ${className}` : ''}`} aria-label="Диалог">

      <div
        className="core-dialogue-backdrop"
        style={stageBackground ? { backgroundImage: `url(${resolveAsset(stageBackground, assetBase, assetVersion)})` } : undefined}
        aria-hidden="true"
      />
      <div className="core-dialogue-character" aria-hidden={!portrait}>
        <div className="core-dialogue-portraits">
          {portraitLayers.transitioning && portraitLayers.leaving?.image ? (
            <img
              className={`is-leaving${isRemotePortrait(portraitLayers.leaving.actor) ? ' is-remote' : ''}${portraitActorClass(portraitLayers.leaving.actor)}`}
              key={`leaving-${portraitLayers.leaving.actor}-${portraitLayers.leaving.image}`}
              src={portraitLayers.leaving.image}
              alt=""
              draggable={false}
            />
          ) : null}
          {portraitLayers.current?.image ? (
            <img
              className={[portraitLayers.transitioning ? 'is-entering' : '', isRemotePortrait(portraitLayers.current.actor) ? 'is-remote' : '', portraitActorClass(portraitLayers.current.actor)].filter(Boolean).join(' ') || undefined}
              key={`entering-${portraitLayers.current.actor}-${portraitLayers.current.image}`}
              src={portraitLayers.current.image}
              alt={portraitLayers.current.name}
              draggable={false}
              loading="eager"
              fetchPriority="high"
              decoding="async"
            />
          ) : null}
          {portraitLayers.current?.image && isRemotePortrait(portraitLayers.current.actor) ? (
            <img
              className={[
                'core-dialogue-remote-ghost',
                remoteGlitchVariant === null ? '' : 'is-glitching',
                remoteGlitchVariant === null ? '' : `is-variant-${remoteGlitchVariant}`,
              ].filter(Boolean).join(' ')}
              key={`remote-ghost-${portraitLayers.current.actor}-${portraitLayers.current.image}`}
              src={portraitLayers.current.image}
              alt=""
              aria-hidden="true"
              draggable={false}
              loading="eager"
              decoding="async"
            />
          ) : null}
        </div>
      </div>

      {dialogue.objects?.length ? (
        <div className="core-dialogue-objects" aria-label="Объекты в сцене">
          {dialogue.objects.map((object) => {
            let image = object.image;
            for (let index = lineIndex; index >= 0; index -= 1) {
              const override = lines[index]?.objectImages?.[object.id];
              if (override) {
                image = override;
                break;
              }
            }
            return (
            <div className="core-dialogue-object" key={object.id}>
              <div className="core-dialogue-object-slot">
                {image ? (
                  <img src={resolveAsset(image, assetBase, assetVersion)} alt={object.name} draggable={false} />
                ) : null}
              </div>
              <span className="core-dialogue-object-name">{object.name}</span>
            </div>
            );
          })}
        </div>
      ) : null}

      <div className={`core-dialogue-body${finished ? ' is-finished' : ''}`} ref={bodyRef}>
        <div className={`core-dialogue-window${finished ? ' is-finished' : ''}${!finished ? ' is-clickable' : ''}`} onClick={handleDialogueClick}>
        <div className="core-dialogue-head">
          <span className="core-dialogue-progress">{Math.min(lineIndex + 1, lines.length)} / {lines.length}</span>
        </div>
        <div className="core-dialogue-log" ref={logRef} aria-live="polite">
          {lines.slice(0, lineIndex).map((item, index) => {
            const itemSpeaker = lineSpeaker(item, dialogue.cast);
            const previousSpeaker = index > 0 ? lineSpeaker(lines[index - 1], dialogue.cast) : null;
            const showName = itemSpeaker !== previousSpeaker;
            return (
              <div className="core-dialogue-entry" key={`${item.actor ?? item.speaker ?? 'narrator'}-${index}`}>
                {showName && <span className="core-dialogue-entry-name">{itemSpeaker.toUpperCase()}</span>}
                <p>{renderDialogueText(interpolate(resolvedReplies[index] ?? item.text), onChooseLetter)}</p>
              </div>
            );
          })}
          {line && (
            <div className="core-dialogue-entry is-current">
              <p>
                {renderDialogueText(text.slice(0, charCount), onChooseLetter)}
                {lineTyping && <span className="core-dialogue-caret" aria-hidden="true" />}
              </p>
            </div>
          )}
          {replyReveal && (
            <div className="core-dialogue-entry is-current">
              <p>
                {replyReveal.text.slice(0, replyReveal.charCount)}
                {replyReveal.charCount < replyReveal.text.length && <span className="core-dialogue-caret" aria-hidden="true" />}
              </p>
            </div>
          )}
          {hasReplies && !typing && (
            <div className="core-dialogue-replies">
              {availableReplies.map((reply) => (
                <button
                  key={reply.id}
                  type="button"
                  className="choice"
                  onClick={(event) => {
                    event.stopPropagation();
                    const variant = reply.random?.length
                      ? reply.random[Math.min(reply.random.length - 1, Math.floor(rng() * reply.random.length))]
                      : undefined;
                    const effects = [...(reply.effects ?? []), ...(variant?.effects ?? [])];
                    if (effects.length) onEffectsRef.current?.(effects);
                    const responseSource = variant?.response ?? reply.response;
                    const response = Array.isArray(responseSource)
                      ? responseSource[Math.min(responseSource.length - 1, Math.floor(rng() * responseSource.length))]
                      : responseSource;
                    const responseEmotion = variant?.responseEmotion ?? reply.responseEmotion;
                    if (responseEmotion) {
                      setReplyReaction({
                        actor: variant?.responseActor ?? reply.responseActor,
                        emotion: responseEmotion,
                      });
                    }
                    const chosenText = variant?.text ?? reply.text;
                    setReplyReveal({
                      lineIndex,
                      text: response ? `${chosenText}\n\n${response}` : chosenText,
                      charCount: 0,
                    });
                  }}
                >
                  {reply.label}
                </button>
              ))}
            </div>
          )}
        </div>
        {items && <div className="core-dialogue-items">{items}</div>}
        {finished && (
          <div className="core-dialogue-actions">
            <div className="core-dialogue-choices-slot" ref={choicesRef}>{choices}</div>
            {footer}
          </div>
        )}
      </div>
    </div>
    </section>
  );
}
