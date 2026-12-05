'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const clearAndReload = () => {
    try {
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith('quest:')) window.localStorage.removeItem(key);
      }
    } catch {
      // хранилище может быть недоступно — всё равно перезагружаем
    }
    window.location.href = '/';
  };

  return (
    <html lang="ru">
      <body style={{ margin: 0, background: '#1c0e02', color: '#ffb000', fontFamily: 'monospace' }}>
        <main style={{ maxWidth: 760, margin: '12vh auto', padding: 24 }}>
          <h1 style={{ fontSize: 22, letterSpacing: 1 }}>ОШИБКА ЗАПУСКА</h1>
          <p style={{ lineHeight: 1.6 }}>
            Игра не смогла открыть сохранение или сцену. Можно попробовать снова или начать с чистого сохранения.
          </p>
          <p style={{ opacity: .65, fontSize: 12, whiteSpace: 'pre-wrap' }}>
            {error.message}
            {error.digest ? `\nкод: ${error.digest}` : ''}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" onClick={() => reset()} style={{ padding: '8px 14px', background: 'transparent', color: '#ffb000', border: '1px solid #ffb000', font: 'inherit', cursor: 'pointer' }}>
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
