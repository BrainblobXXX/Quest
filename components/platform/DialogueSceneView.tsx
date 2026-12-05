'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { evaluateCondition, type CoreDialogue, type CoreDialogueLine, type CoreState } from '@/lib/core';

function resolveAsset(path: string | undefined, assetBase: string): string | undefined {
  if (!path) return undefined;
  return /^(?:https?:|data:|\/)/.test(path) ? path : `${assetBase}${path.replace(/^\//, '')}`;
}

function lineSpeaker(line: CoreDialogueLine, cast: CoreDialogue['cast']): string {
  if (line.speaker) return line.speaker;
  if (line.actor) return cast?.[line.actor]?.name ?? line.actor;
  return 'РАССКАЗ';
}

export function DialogueSceneView({
  dialogue,
  assetBase = '',
  choices,
  items,
  onEffects,
  footer,
  onFinished,
  counters,
  state,
  className,
}: {
  dialogue: CoreDialogue;
  assetBase?: string;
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
}) {
  const [lineIndex, setLineIndex] = useState(0);
  const [charCount, setCharCount] = useState(0);
  const [finished, setFinished] = useState(false);
  const [resolvedReplies, setResolvedReplies] = useState<Record<number, string>>({});
  const [replyReaction, setReplyReaction] = useState<{ actor?: string; emotion?: string } | null>(null);
  const [replyReveal, setReplyReveal] = useState<{ lineIndex: number; text: string; charCount: number } | null>(null);
  const logRef = useRef<HTMLDivElement | null>(null);
  const choicesRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const typingRef = useRef(false);
  const finishedRef = useRef(false);
  const textRef = useRef('');
  const replyRevealRef = useRef<typeof replyReveal>(null);
  const advanceRef = useRef<() => void>(() => {});
  const onEffectsRef = useRef(onEffects);
  onEffectsRef.current = onEffects;
  const appliedEffectsRef = useRef(new Set<number>());
  const finishedNotified = useRef(false);

  const [initialState] = useState(() => state);
  const lines = dialogue.lines.filter((item) => !item.if || !initialState || evaluateCondition(initialState, item.if));
  const line = lines[lineIndex];
  const interpolate = (value: string) => counters
    ? value.replace(/\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g, (_, id: string) => String(counters[id] ?? 0))
    : value;
  const text = interpolate(line?.text ?? '');
  const availableReplies = (line?.choices ?? []).filter((reply) => !reply.if || !state || evaluateCondition(state, reply.if));
  const hasReplies = availableReplies.length > 0;
  const lineTyping = charCount < text.length;
  const typing = lineTyping || Boolean(replyReveal);
  const lastLine = lineIndex >= lines.length - 1;
  typingRef.current = typing;
  finishedRef.current = finished;
  textRef.current = text;

  useEffect(() => {
    setLineIndex(0);
    setCharCount(0);
    setFinished(false);
    setResolvedReplies({});
    setReplyReaction(null);
    setReplyReveal(null);
    appliedEffectsRef.current = new Set();
    finishedNotified.current = false;
  }, [dialogue]);

  useEffect(() => {
    setCharCount(0);
  }, [lineIndex]);

  useEffect(() => {
    if (!line?.effects?.length || appliedEffectsRef.current.has(lineIndex)) return;
    appliedEffectsRef.current.add(lineIndex);
    onEffectsRef.current?.(line.effects);
  }, [line, lineIndex]);

  useEffect(() => {
    if (!replyReveal) return;
    if (replyReveal.charCount >= replyReveal.text.length) {
      const timer = window.setTimeout(() => {
        setResolvedReplies((current) => ({ ...current, [replyReveal.lineIndex]: replyReveal.text }));
        setCharCount(0);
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
    if (!text || charCount >= text.length) return;
    const timer = window.setTimeout(() => {
      setCharCount((value) => Math.min(value + 1, text.length));
    }, 24);
    return () => window.clearTimeout(timer);
  }, [charCount, text]);

  useEffect(() => {
    if (!hasReplies) return;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector<HTMLButtonElement>('.core-dialogue-replies .choice')?.focus({ preventScroll: true });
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
      choicesRef.current?.querySelector<HTMLButtonElement>('.choice')?.focus({ preventScroll: true });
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
          replyButtons[next].focus({ preventScroll: true });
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
        } else if (typingRef.current) setCharCount(textRef.current.length);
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
      const buttons = Array.from(choicesRef.current?.querySelectorAll<HTMLButtonElement>('.choice') ?? []);
      if (!buttons.length) return;

      if (event.key === 'ArrowDown' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        event.preventDefault();
        event.stopImmediatePropagation();
        const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
        const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next = current < 0
          ? (forward ? 0 : buttons.length - 1)
          : (current + (forward ? 1 : -1) + buttons.length) % buttons.length;
        buttons[next].focus({ preventScroll: true });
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
          image: resolveAsset(member.portraits[replyReaction.emotion], assetBase),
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
        image: resolveAsset(member?.portraits?.[emotion] ?? member?.portraits?.neutral, assetBase),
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
        image: resolveAsset(member.portraits?.neutral, assetBase),
      };
    }
    return null;
  }, [assetBase, dialogue.cast, lineIndex, lines, replyReaction]);

  const advance = () => {
    if (replyRevealRef.current) {
      setReplyReveal((current) => current ? { ...current, charCount: current.text.length } : current);
      return;
    }
    if (lineTyping) {
      setCharCount(text.length);
      return;
    }
    if (hasReplies) return;
    if (!lastLine) {
      // Сбрасываем счётчик до отрисовки новой строки, иначе на кадр
      // показывается текст следующей реплики с длиной предыдущей.
      setCharCount(0);
      setLineIndex((value) => value + 1);
      return;
    }
    if (!finished) setFinished(true);
  };

  advanceRef.current = advance;

  const speaker = line ? lineSpeaker(line, dialogue.cast) : 'РАССКАЗ';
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
        style={stageBackground ? { backgroundImage: `url(${resolveAsset(stageBackground, assetBase)})` } : undefined}
        aria-hidden="true"
      />
      <div className="core-dialogue-character" aria-hidden={!portrait}>
        {portrait?.image ? (
          <img src={portrait.image} alt={portrait.name} draggable={false} />
        ) : null}
        {portrait && <span className="core-dialogue-name">{portrait.name.toUpperCase()}</span>}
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
                  <img src={resolveAsset(image, assetBase)} alt={object.name} draggable={false} />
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
          <span>{speaker.toUpperCase()}</span>
          <span className="core-dialogue-progress">{Math.min(lineIndex + 1, lines.length)} / {lines.length}</span>
        </div>
        <div className="core-dialogue-log" ref={logRef} aria-live="polite">
          {lines.slice(0, lineIndex).map((item, index) => {
            const itemSpeaker = lineSpeaker(item, dialogue.cast);
            const previousSpeaker = index > 0 ? lineSpeaker(lines[index - 1], dialogue.cast) : null;
            const showName = itemSpeaker !== speaker && itemSpeaker !== previousSpeaker;
            return (
              <div className="core-dialogue-entry" key={`${item.actor ?? item.speaker ?? 'narrator'}-${index}`}>
                {showName && <span className="core-dialogue-entry-name">{itemSpeaker.toUpperCase()}</span>}
                <p>{interpolate(resolvedReplies[index] ?? item.text)}</p>
              </div>
            );
          })}
          {line && (
            <div className="core-dialogue-entry is-current">
              <p>
                {text.slice(0, charCount)}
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
                      ? reply.random[Math.min(reply.random.length - 1, Math.floor(Math.random() * reply.random.length))]
                      : undefined;
                    const effects = [...(reply.effects ?? []), ...(variant?.effects ?? [])];
                    if (effects.length) onEffectsRef.current?.(effects);
                    const responseSource = variant?.response ?? reply.response;
                    const response = Array.isArray(responseSource)
                      ? responseSource[Math.min(responseSource.length - 1, Math.floor(Math.random() * responseSource.length))]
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
