'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { GameIndexEntry } from '@/lib/types';

const TYPE_LABELS: Record<string, string> = {
  'story-book': 'стори-бук',
  storybook: 'стори-бук',
  'fighting-fantasy': 'фентези-батл',
  'fantasy-battle': 'фентези-батл',
  fantasy: 'фентези',
  rpg: 'рпг',
  hybrid: 'гибрид',
  demo: 'демо',
  'мини-игра': 'мини-игра',
  'мини игра': 'мини-игра',
  'mini-game': 'мини-игра',
};

function typeLabel(type?: string): string {
  if (!type) return '—';
  return TYPE_LABELS[type.toLowerCase()] ?? type;
}

type LibraryCategory = 'release' | 'beta' | 'alpha';

const CATEGORY_ORDER: LibraryCategory[] = ['release', 'beta', 'alpha'];

function categoryOf(status?: string): LibraryCategory {
  const value = (status ?? '').toLowerCase();
  if (value === 'release' || value === 'released' || value === 'complete') return 'release';
  if (value === 'alpha') return 'alpha';
  return 'beta';
}

export function devGroupLabel(games: readonly GameIndexEntry[]): string {
  const hasBeta = games.some((game) => categoryOf(game.status) === 'beta');
  const hasAlpha = games.some((game) => categoryOf(game.status) === 'alpha');
  if (hasBeta && hasAlpha) return 'БЕТА + АЛЬФА';
  if (hasBeta) return 'БЕТА';
  if (hasAlpha) return 'АЛЬФА';
  return 'В РАЗРАБОТКЕ';
}

function statusLabel(status?: string): string {
  if (!status) return '—';
  const normalized = status.toLowerCase();
  if (normalized === 'alpha') return 'АЛЬФА-ТЕСТ';
  if (normalized === 'beta') return 'БЕТА-ТЕСТ';
  if (normalized === 'release' || normalized === 'released') return 'РЕЛИЗ';
  if (normalized === 'complete') return 'ЗАВЕРШЕНА';
  return status.toUpperCase();
}

function genreLabel(genre?: string): string {
  if (!genre) return '—';
  const clean = genre
    .replace(/\s*[·•,/]?\s*книга[\s-]?игра\s*/gi, ' ')
    .replace(/\s*[·•,/]\s*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return clean || '—';
}

function progressLabel(progress?: string): string {
  if (!progress) return '—';
  return /^\d+$/.test(progress)
    ? `ГЛАВА ${progress}`
    : progress === 'prolog' || progress === 'prologue'
      ? 'ПРОЛОГ'
      : progress === 'rules'
        ? 'ПРАВИЛА'
        : progress.toUpperCase();
}

function coverUrl(id: string, cover?: string): string | undefined {
  if (!cover) return undefined;
  if (/^(https?:|data:|\/)/.test(cover)) return cover;
  return `/api/games/${encodeURIComponent(id)}/${cover.replace(/^\//, '')}`;
}

/** Детерминированная «толщина» и высота корешка, чтобы полка не была линейкой. */
function shelfMetrics(game: GameIndexEntry): { width: number; height: number } {
  let hash = 0;
  for (let index = 0; index < game.id.length; index += 1) {
    hash = (hash * 31 + game.id.charCodeAt(index)) | 0;
  }
  const wave = Math.abs(hash) % 20;
  const release = categoryOf(game.status) === 'release';
  return {
    width: 66 + (wave % 14),
    height: (release ? 292 : 270) + wave,
  };
}

export default function Library({
  games,
  saves,
  onStart,
  onReset,
  onReload,
  sourceAt,
}: {
  games: GameIndexEntry[];
  saves: Record<string, string | undefined>;
  onStart: (id: string) => void;
  onReset: (id: string) => void;
  onReload: () => void;
  sourceAt?: string | null;
}) {
  const [confirmReset, setConfirmReset] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const orderedGames = useMemo(
    () =>
      [...games].sort((a, b) => {
        const byCategory = CATEGORY_ORDER.indexOf(categoryOf(a.status)) - CATEGORY_ORDER.indexOf(categoryOf(b.status));
        return byCategory || a.title.localeCompare(b.title, 'ru');
      }),
    [games],
  );

  const items = useMemo(
    () => [...orderedGames.map((g) => `game:${g.id}`), ...(orderedGames.length === 0 ? ['reload'] : [])],
    [orderedGames],
  );

  const shelfRows = useMemo(() => {
    const release = orderedGames.filter((g) => categoryOf(g.status) === 'release');
    const dev = orderedGames.filter((g) => categoryOf(g.status) !== 'release');
    return [
      { key: 'release', label: 'РЕЛИЗ', games: release },
      { key: 'dev', label: devGroupLabel(dev), games: dev },
    ].filter((row) => row.games.length > 0);
  }, [orderedGames]);

  const openGame = openId ? orderedGames.find((game) => game.id === openId) : undefined;
  const openProgress = openGame ? saves[openGame.id] : undefined;
  const openCover = openGame ? coverUrl(openGame.id, openGame.cover) : undefined;

  const closeWindow = () => {
    setOpenId(null);
    setConfirmReset(null);
  };

  const openWindow = (id: string) => {
    setOpenId(id);
    setConfirmReset(null);
    setFocusKey(`game:${id}`);
  };

  useEffect(() => {
    if (focusKey && !items.includes(focusKey)) setFocusKey(null);
  }, [items, focusKey]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (openId) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeWindow();
        }
        return;
      }

      if (/^[1-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const entry = orderedGames[Number(e.key) - 1];
        if (entry) onStart(entry.id);
        return;
      }

      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
        const step = e.key === 'ArrowRight' ? 1 : -1;
        setFocusKey((prev) => {
          const current = prev ? items.indexOf(prev) : -1;
          if (current < 0) return items[step === 1 ? 0 : items.length - 1] ?? null;
          return items[(current + step + items.length) % items.length] ?? null;
        });
        return;
      }

      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        /^(BUTTON|INPUT|TEXTAREA|SELECT|A)$/.test(active.tagName)
      ) {
        return;
      }

      if (e.key === 'Enter' && focusKey) {
        e.preventDefault();
        if (focusKey.startsWith('game:')) onStart(focusKey.slice(5));
        else if (focusKey === 'reload') onReload();
        return;
      }

      if ((e.key === ' ' || e.key === 'Spacebar') && focusKey) {
        e.preventDefault();
        if (focusKey.startsWith('game:')) openWindow(focusKey.slice(5));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [orderedGames, items, focusKey, onStart, onReload, openId]);

  useEffect(() => {
    if (!focusKey) return;
    document
      .querySelector(`[data-menu-key="${CSS.escape(focusKey)}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [focusKey, openId]);

  useEffect(() => {
    const body = document.body;
    const controlPanel = document.querySelector<HTMLElement>('.control-panel');
    if (openId) {
      body.classList.add('library-preview-open');
      if (controlPanel) controlPanel.inert = true;
    } else {
      body.classList.remove('library-preview-open');
      if (controlPanel) controlPanel.inert = false;
    }
    return () => {
      body.classList.remove('library-preview-open');
      if (controlPanel) controlPanel.inert = false;
    };
  }, [openId]);

  return (
    <div className="library-screen library-shelf-screen">
      <div className="library-scroll">
        <div className="library-v2">
          <div className="library-v2-head">
            <div>
              <div className="library-v2-kicker">QUEST-166 · БИБЛИОТЕКА</div>
              <h1 className="screen-heading">КНИЖНАЯ ПОЛКА</h1>
            </div>
            {sourceAt && new Date(sourceAt).getUTCFullYear() > 2000 && (
              <div className="screen-note">
                ИСТОЧНИК: {new Date(sourceAt).toISOString().slice(0, 16).replace('T', ' ')} UTC
              </div>
            )}
          </div>

          {games.length === 0 ? (
            <div className="library-v2-empty error">
              ИГРЫ НЕ НАЙДЕНЫ
              <button className="choice" onClick={onReload}>ОБНОВИТЬ СПИСОК</button>
            </div>
          ) : (
            <div className="library-shelf-stage" role="list" aria-label="Книжная полка">
              <span className="library-shelf-lamp" aria-hidden="true" />
              <div className="library-shelf-rows">
                {shelfRows.map((row) => (
                  <div className="library-shelf-row" key={row.key}>
                    <div className="library-shelf-books">
                      {row.games.map((g, index) => {
                        const key = `game:${g.id}`;
                        const focused = focusKey === key;
                        const metrics = shelfMetrics(g);
                        const style = {
                          '--shelf-w': `${metrics.width}px`,
                          '--shelf-h': `${metrics.height}px`,
                          '--shelf-i': index,
                        } as CSSProperties;
                        return (
                          <button
                            key={g.id}
                            type="button"
                            className={`library-shelf-spine book-theme-${g.id}${focused ? ' is-focused' : ''}`}
                            style={style}
                            data-menu-key={key}
                            role="listitem"
                            aria-label={`${g.title} — ${g.author || 'автор не указан'}, ${statusLabel(g.status)}`}
                            aria-haspopup="dialog"
                            onClick={() => openWindow(g.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                e.stopPropagation();
                                onStart(g.id);
                              } else if (e.key === ' ' || e.key === 'Spacebar') {
                                e.preventDefault();
                                e.stopPropagation();
                                openWindow(g.id);
                              }
                            }}
                          >
                            <span className="library-shelf-title">{g.title}</span>
                            <span className="library-shelf-author">{g.author || '—'}</span>
                          </button>
                        );
                      })}
                      <span className="library-shelf-bookend" aria-hidden="true" />
                    </div>
                    <div className="library-shelf-plank">
                      <span className="library-shelf-plate">{row.label} · {row.games.length}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="library-v2-hint">
            ←→ — ВЫБОР · ENTER — СТАРТ · ПРОБЕЛ — ОКНО · ESC — ЗАКРЫТЬ
          </div>
        </div>
      </div>

      {openGame && (
        <div className="library-info-overlay" onClick={closeWindow}>
          <div
            className={`library-info-window book-theme-${openGame.id}`}
            role="dialog"
            aria-modal="true"
            aria-label={`Информация о книге: ${openGame.title}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="library-info-frame">
              <div className="library-info-cover">
                {openCover ? (
                   
                  <img src={openCover} alt={`Обложка: ${openGame.title}`} draggable={false} />
                ) : (
                  <span className="library-info-monogram" aria-hidden="true">{openGame.title.slice(0, 1)}</span>
                )}
              </div>

              <div className="library-info-content">
                <h2>{openGame.title}</h2>
                <div className="library-info-author">{openGame.author || '—'}</div>
                <div className="library-info-ornament" aria-hidden="true">❦</div>
                <p className="library-info-annotation">{openGame.annotation || 'Аннотация пока не добавлена.'}</p>
                <div className="library-info-chips">
                  <span>{genreLabel(openGame.genre)}</span>
                  <span>{typeLabel(openGame.type)}</span>
                  <span>{statusLabel(openGame.status)}</span>
                  {openProgress && <span>ПРОГРЕСС: {progressLabel(openProgress)}</span>}
                </div>
              </div>
            </div>

            <div className="library-info-actions">
              <button
                type="button"
                className="library-info-play"
                onClick={() => {
                  closeWindow();
                  onStart(openGame.id);
                }}
              >
                ► СТАРТ
              </button>

              {openProgress && (
                confirmReset === openGame.id ? (
                  <span className="library-info-reset-confirm">
                    <button type="button" className="library-info-reset" onClick={() => { onReset(openGame.id); setConfirmReset(null); }}>
                      СБРОСИТЬ? ДА
                    </button>
                    <button type="button" className="library-info-reset" onClick={() => setConfirmReset(null)}>
                      НЕТ
                    </button>
                  </span>
                ) : (
                  <button type="button" className="library-info-reset" onClick={() => setConfirmReset(openGame.id)}>
                    СБРОСИТЬ ПРОГРЕСС
                  </button>
                )
              )}

              <button type="button" className="library-info-close" onClick={closeWindow}>✕ ЗАКРЫТЬ</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
