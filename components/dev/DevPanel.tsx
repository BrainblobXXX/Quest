'use client';

import { useMemo } from 'react';
import type { CoreChoice, CoreDialogueReply, CoreScene, CoreStory } from '@/lib/core';
import type { DevStoryPatch } from '@/lib/dev/patch';
import { setDialogueLine, setDialogueLines, setSceneChoices, setSceneImage, setSceneText } from '@/lib/dev/patch';
import { buildStoryGraph } from '@/lib/dev/storyGraph';

export type DevAsset = { path: string; size: number; type: 'image' | 'audio' };

type Props = {
  gameId: string;
  story: CoreStory;
  scene: CoreScene;
  patch: DevStoryPatch;
  assets: DevAsset[];
  saveState: 'saved' | 'dirty' | 'saving' | 'error';
  applying: boolean;
  onPatch: (patch: DevStoryPatch) => void;
  onJump: (sceneId: string) => void;
  onOpenGraph: () => void;
  onApply: () => void;
  onReset: () => void;
  onClose: () => void;
};

function imageAssets(assets: DevAsset[]) {
  return assets.filter((asset) => asset.type === 'image');
}

function edgeCondition(condition: unknown) {
  try {
    return JSON.stringify(condition);
  } catch {
    return 'условие';
  }
}

function edgeLabel(kind: string, label?: string, condition?: string) {
  const base = label || kind;
  return condition ? `${base} · ${condition.slice(0, 80)}` : base;
}

export default function DevPanel({
  gameId,
  story,
  scene,
  patch,
  assets,
  saveState,
  applying,
  onPatch,
  onJump,
  onOpenGraph,
  onApply,
  onReset,
  onClose,
}: Props) {
  const images = useMemo(() => imageAssets(assets), [assets]);
  const graph = useMemo(() => buildStoryGraph(story), [story]);
  const incoming = graph.incoming.get(scene.id) ?? [];
  const outgoing = graph.outgoing.get(scene.id) ?? [];
  const cast = scene.dialogue?.cast ?? {};
  const dialogueLines = scene.dialogue?.lines ?? [];
  const actors = Object.entries(cast).map(([id, member]) => ({ id, name: member.name || id }));
  const scenePatch = patch.scenes[scene.id] ?? {};
  const sceneChoices = scenePatch.choices !== undefined ? scenePatch.choices ?? [] : scene.choices ?? [];
  const updateChoice = (index: number, changes: Partial<CoreChoice>) => {
    const next = sceneChoices.map((choice, choiceIndex) => choiceIndex === index ? { ...choice, ...changes } : choice);
    onPatch(setSceneChoices(patch, scene.id, next));
  };
  const updateLineChoices = (lineIndex: number, replies: CoreDialogueReply[]) => {
    onPatch(setDialogueLine(patch, scene.id, lineIndex, { choices: replies }));
  };
  const updateLineReply = (lineIndex: number, replyIndex: number, changes: Partial<CoreDialogueReply>) => {
    const line = dialogueLines[lineIndex];
    const replies = line?.choices ?? [];
    updateLineChoices(lineIndex, replies.map((reply, index) => index === replyIndex ? { ...reply, ...changes } : reply));
  };
  const addLineReply = (lineIndex: number) => {
    const line = dialogueLines[lineIndex];
    const replies = line?.choices ?? [];
    let attempt = replies.length + 1;
    let id = `reply-${lineIndex + 1}-${attempt}`;
    while (replies.some((reply) => reply.id === id)) {
      attempt += 1;
      id = `reply-${lineIndex + 1}-${attempt}`;
    }
    updateLineChoices(lineIndex, [...replies, { id, label: 'Новый вариант', text: 'Реплика игрока' }]);
  };
  const sceneText = scenePatch.text ?? scene.text;
  const sceneImage = scenePatch.image !== undefined ? scenePatch.image ?? '' : scene.image ?? '';
  const dialogueBackground = scenePatch.dialogue?.background !== undefined
    ? scenePatch.dialogue.background ?? ''
    : scene.dialogue?.background ?? '';

  const assetSelect = (value: string, onChange: (value: string | null) => void, label: string) => (
    <label className="dev-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value || null)}>
        <option value="">— не задано —</option>
        {value && !images.some((asset) => asset.path === value) && <option value={value}>{value} (текущий)</option>}
        {images.map((asset) => <option key={asset.path} value={asset.path}>{asset.path}</option>)}
      </select>
    </label>
  );

  return (
    <div className="dev-backdrop" role="dialog" aria-modal="true" aria-label="Режим разработчика">
      <aside className="dev-panel" onClick={(event) => event.stopPropagation()}>
        <header className="dev-header">
          <div>
            <div className="dev-kicker">DEV MODE · {gameId}</div>
            <h2>{scene.title || scene.id}</h2>
            <code>{scene.id}</code>
          </div>
          <div className="dev-header-actions">
            <span className={`dev-save-state is-${saveState}`}>
              {saveState === 'saved' ? 'СОХРАНЕНО' : saveState === 'saving' ? 'СОХРАНЕНИЕ…' : saveState === 'error' ? 'ОШИБКА' : 'ЕСТЬ ИЗМЕНЕНИЯ'}
            </span>
            <button type="button" className="dev-small" onClick={onClose}>ЗАКРЫТЬ</button>
          </div>
        </header>

        <div className="dev-scroll">
          <section className="dev-section">
            <h3>ТЕКСТ СЦЕНЫ</h3>
            <textarea
              className="dev-textarea"
              value={sceneText}
              onChange={(event) => onPatch(setSceneText(patch, scene.id, event.target.value))}
              rows={Math.max(6, Math.min(20, Math.ceil(sceneText.length / 70)))}
            />
            <div className="dev-hint">{sceneText.length} символов · полный текст, без печатной анимации</div>
          </section>

          <section className="dev-section">
            <h3>АССЕТЫ</h3>
            {assetSelect(sceneImage, (value) => onPatch(setSceneImage(patch, scene.id, value)), 'Иллюстрация сцены')}
            {scene.dialogue && assetSelect(
              dialogueBackground,
              (value) => {
                const current = patch.scenes[scene.id] ?? {};
                onPatch({
                  ...patch,
                  scenes: {
                    ...patch.scenes,
                    [scene.id]: {
                      ...current,
                      dialogue: { ...current.dialogue, background: value },
                    },
                  },
                });
              },
              'Фон диалога',
            )}
            <div className="dev-assets-count">В библиотеке: {images.length} изображений</div>
          </section>

          {scene.dialogue && (
            <section className="dev-section">
              <h3>ДИАЛОГ · {dialogueLines.length} РЕПЛИК</h3>
              {dialogueLines.map((line, index) => {
                const actor = line.actor ?? '';
                const portraits = actor ? cast[actor]?.portraits ?? {} : {};
                const emotions = Object.keys(portraits);
                return (
                  <div className="dev-line" key={`${scene.id}-${index}`}>
                    <div className="dev-line-top">
                      <b>#{index + 1}</b>
                      <span>{line.speaker || 'РАССКАЗ'}</span>
                      <button
                        type="button"
                        className="dev-small dev-line-delete"
                        onClick={() => onPatch(setDialogueLines(patch, scene.id, dialogueLines.filter((_, lineIndex) => lineIndex !== index)))}
                      >
                        УДАЛИТЬ
                      </button>
                    </div>
                    <div className="dev-line-controls">
                      <label className="dev-field">
                        <span>Говорит</span>
                        <select
                          value={actor}
                          onChange={(event) => {
                            const nextActor = event.target.value || null;
                            const nextEmotion = nextActor ? Object.keys(cast[nextActor]?.portraits ?? {})[0] : null;
                            onPatch(setDialogueLine(patch, scene.id, index, { actor: nextActor, emotion: nextEmotion }));
                          }}
                        >
                          <option value="">РАССКАЗ</option>
                          {actors.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                          {actor && !actors.some((item) => item.id === actor) && <option value={actor}>{actor} (нет в cast)</option>}
                        </select>
                      </label>
                      <label className="dev-field">
                        <span>Эмоция</span>
                        <select
                          value={line.emotion ?? ''}
                          disabled={!actor || emotions.length === 0}
                          onChange={(event) => onPatch(setDialogueLine(patch, scene.id, index, { emotion: event.target.value || null }))}
                        >
                          <option value="">—</option>
                          {emotions.map((emotion) => <option key={emotion} value={emotion}>{emotion}</option>)}
                          {line.emotion && !emotions.includes(line.emotion) && <option value={line.emotion}>{line.emotion} (нет в portraits)</option>}
                        </select>
                      </label>
                    </div>
                    <textarea
                      className="dev-textarea dev-line-text"
                      value={line.text}
                      onChange={(event) => onPatch(setDialogueLine(patch, scene.id, index, { text: event.target.value }))}
                      rows={Math.max(2, Math.min(8, Math.ceil(line.text.length / 55)))}
                    />
                    <div className="dev-line-choices">
                      <div className="dev-subhead">ОТВЕТЫ ИГРОКА · {(line.choices ?? []).length}</div>
                      {(line.choices ?? []).map((reply, replyIndex) => (
                        <div className="dev-reply" key={`${scene.id}-${index}-reply-${reply.id}-${replyIndex}`}>
                          <div className="dev-line-top">
                            <b>#{index + 1}.{replyIndex + 1}</b>
                            <span>{reply.id}</span>
                            <button
                              type="button"
                              className="dev-small dev-line-delete"
                              onClick={() => updateLineChoices(index, (line.choices ?? []).filter((_, itemIndex) => itemIndex !== replyIndex))}
                            >
                              УДАЛИТЬ
                            </button>
                          </div>
                          <label className="dev-field">
                            <span>Текст варианта</span>
                            <input
                              className="dev-input"
                              value={reply.label}
                              onChange={(event) => updateLineReply(index, replyIndex, { label: event.target.value })}
                            />
                          </label>
                          <label className="dev-field">
                            <span>Реплика игрока</span>
                            <textarea
                              className="dev-textarea dev-line-text"
                              value={reply.text}
                              onChange={(event) => updateLineReply(index, replyIndex, { text: event.target.value })}
                              rows={Math.max(2, Math.min(6, Math.ceil(reply.text.length / 55)))}
                            />
                          </label>
                          {reply.response !== undefined && (
                            <label className="dev-field">
                              <span>Ответ собеседника</span>
                              <textarea
                                className="dev-textarea dev-line-text"
                                value={Array.isArray(reply.response) ? reply.response.join('\n') : reply.response}
                                onChange={(event) => {
                                  const value = event.target.value;
                                  updateLineReply(index, replyIndex, {
                                    response: Array.isArray(reply.response) ? value.split('\n') : value,
                                  });
                                }}
                                rows={Math.max(2, Math.min(6, Math.ceil((Array.isArray(reply.response) ? reply.response.join(' ') : reply.response).length / 55)))}
                              />
                            </label>
                          )}
                        </div>
                      ))}
                      <button type="button" className="dev-action dev-reply-add" onClick={() => addLineReply(index)}>
                        + ДОБАВИТЬ ВАРИАНТ ОТВЕТА
                      </button>
                    </div>
                  </div>
                );
              })}
              <button
                type="button"
                className="dev-action"
                onClick={() => onPatch(setDialogueLines(patch, scene.id, [...dialogueLines, { speaker: 'РАССКАЗ', text: '' }]))}
              >
                + ДОБАВИТЬ РЕПЛИКУ
              </button>
            </section>
          )}

          <section className="dev-section">
            <h3>{scene.dialogue ? 'ПЕРЕХОДЫ ПОСЛЕ ДИАЛОГА' : 'ВАРИАНТЫ ОТВЕТА'} · {sceneChoices.length}</h3>
            {sceneChoices.length === 0 ? (
              <div className="dev-hint">У этой сцены нет вариантов выбора. Переход идёт по next или activity.</div>
            ) : sceneChoices.map((choice, index) => (
              <div className="dev-choice" key={`${scene.id}-choice-${choice.id}-${index}`}>
                <div className="dev-choice-row">
                  <label className="dev-field">
                    <span>Буква</span>
                    <input
                      className="dev-input"
                      value={choice.letter ?? ''}
                      maxLength={2}
                      onChange={(event) => updateChoice(index, { letter: event.target.value })}
                    />
                  </label>
                  <label className="dev-field">
                    <span>Текст варианта</span>
                    <input
                      className="dev-input"
                      value={choice.label}
                      onChange={(event) => updateChoice(index, { label: event.target.value })}
                    />
                  </label>
                </div>
                <label className="dev-field">
                  <span>Переход</span>
                  <select
                    value={choice.to ?? ''}
                    onChange={(event) => updateChoice(index, { to: event.target.value || undefined })}
                  >
                    <option value="">— через effects —</option>
                    {choice.to && !story.scenes[choice.to] && <option value={choice.to}>{choice.to} (нет сцены)</option>}
                    {Object.keys(story.scenes).map((id) => <option key={id} value={id}>{id} · {story.scenes[id].title || id}</option>)}
                  </select>
                </label>
                {choice.if && <div className="dev-hint">Условие: {edgeCondition(choice.if)}</div>}
                {choice.effects?.some((effect) => effect.type === 'goto') && (
                  <div className="dev-hint">Есть эффект goto: {choice.effects.filter((effect) => effect.type === 'goto').map((effect) => effect.scene).join(', ')}</div>
                )}
              </div>
            ))}
          </section>

          <section className="dev-section">
            <h3>ПЕРЕХОДЫ</h3>
            <div className="dev-nav-row">
              <label className="dev-field">
                <span>Предыдущая</span>
                <select
                  defaultValue=""
                  onChange={(event) => {
                    const edge = incoming[Number(event.target.value)];
                    if (edge) onJump(edge.from);
                  }}
                >
                  <option value="" disabled>Выбрать входящую сцену</option>
                  {incoming.map((edge, index) => <option key={`${edge.from}-${index}`} value={index}>{edge.from} · {edgeLabel(edge.kind, edge.label, edge.conditionLabel)}</option>)}
                </select>
              </label>
              <label className="dev-field">
                <span>Следующая</span>
                <select
                  defaultValue=""
                  onChange={(event) => {
                    const edge = outgoing[Number(event.target.value)];
                    if (edge) onJump(edge.to);
                  }}
                >
                  <option value="" disabled>Выбрать исходящую сцену</option>
                  {outgoing.map((edge, index) => <option key={`${edge.to}-${index}`} value={index}>{edge.to} · {edgeLabel(edge.kind, edge.label, edge.conditionLabel)}</option>)}
                </select>
              </label>
            </div>
            <button type="button" className="dev-action" onClick={onOpenGraph}>КАРТА СЮЖЕТА</button>
          </section>

          <section className="dev-section dev-danger">
            <h3>СЛУЖЕБНОЕ</h3>
            <button type="button" className="dev-action" onClick={onApply} disabled={applying || Object.keys(patch.scenes).length === 0}>
              {applying ? 'ПРИМЕНЕНИЕ…' : 'ПРИМЕНИТЬ В STORY.YAML'}
            </button>
            <div className="dev-hint">
              Сначала проверка и backup. Правки лежат в dev.story.json; story.yaml меняется только после подтверждения.
            </div>
            <button type="button" className="dev-small" onClick={onReset} disabled={applying}>СБРОСИТЬ ВСЕ ПРАВКИ</button>
          </section>
        </div>
      </aside>
    </div>
  );
}
