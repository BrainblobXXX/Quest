'use client';

import { useEffect } from 'react';

function isChunkLoadError(error: Error): boolean {
  return /Failed to load chunk|Loading chunk|ChunkLoadError/i.test(error.message);
}

function hardReload(): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('_reload', String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const chunkError = isChunkLoadError(error);

  // Ошибка старого чанка после обновления сборки лечится перезагрузкой,
  // а не сбросом сохранения. Пробуем один раз автоматически, чтобы
  // пользователь не оставался на этом экране.
  useEffect(() => {
    if (!chunkError) return;
    try {
      const key = 'quest:chunk-reload-once';
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, '1');
    } catch {
      return;
    }
    hardReload();
  }, [chunkError]);

  const clearAndReload = () => {
    try {
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith('quest:')) window.localStorage.removeItem(key);
      }
    } catch {
      // хранилище может быть недоступно — всё равно перезагружаем
    }
    hardReload();
  };

  return (
    <html lang="ru">
      <body style={{ margin: 0, background: '#1c0e02', color: '#ffb000', fontFamily: 'monospace' }}>
        <main style={{ maxWidth: 760, margin: '12vh auto', padding: 24 }}>
          <h1 style={{ fontSize: 22, letterSpacing: 1 }}>
            {chunkError ? 'ОШИБКА ЗАГРУЗКИ ИНТЕРФЕЙСА' : 'ОШИБКА ЗАПУСКА'}
          </h1>
          {chunkError ? (
            <p style={{ lineHeight: 1.6 }}>
              Не удалось загрузить файлы интерфейса. Это не повреждённое сохранение:
              сервер обновил сборку, либо браузер держит старую версию страницы.
              Нажмите «Попробовать снова» — страница перезагрузится с актуальными файлами.
            </p>
          ) : (
            <p style={{ lineHeight: 1.6 }}>
              Игра не смогла открыть сохранение или сцену. Можно попробовать снова или начать с чистого сохранения.
            </p>
          )}
          <p style={{ opacity: .65, fontSize: 12, whiteSpace: 'pre-wrap' }}>
            {error.message}
            {error.digest ? `\nкод: ${error.digest}` : ''}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => (chunkError ? hardReload() : reset())} style={{ padding: '8px 14px', background: 'transparent', color: '#ffb000', border: '1px solid #ffb000', font: 'inherit', cursor: 'pointer' }}>
              ПОПРОБОВАТЬ СНОВА
            </button>
            <button type="button" onClick={clearAndReload} style={{ padding: '8px 14px', background: 'transparent', color: '#ffb000', border: '1px solid #ffb000', font: 'inherit', cursor: 'pointer' }}>
              ОЧИСТИТЬ СОХРАНЕНИЕ И НАЧАТЬ
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
