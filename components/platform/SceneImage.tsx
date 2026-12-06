'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';

export function SceneImage({ src, alt, onZoom }: { src: string; alt: string; onZoom: () => void }) {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const retryTimer = useRef<number | null>(null);

  useEffect(() => {
    setStatus('loading');
    setAttempt(0);
    if (retryTimer.current !== null) window.clearTimeout(retryTimer.current);
    return () => { if (retryTimer.current !== null) window.clearTimeout(retryTimer.current); };
  }, [src]);

  const style = { '--asset-src': `url(${JSON.stringify(src)})` } as CSSProperties;
  return (
    <figure className={`scene-image ${status === 'ready' ? 'is-ready' : ''}`} style={style}>
      <button type="button" className="scene-image-zoom" onClick={onZoom} aria-label="Рассмотреть иллюстрацию" title="Рассмотреть иллюстрацию">
        {status === 'error' ? (
          <span className="scene-image-fallback">ИЛЛЮСТРАЦИЯ НЕДОСТУПНА</span>
        ) : (
          <>
            <img
              key={`${src}:${attempt}`}
              src={attempt === 0 ? src : `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}`}
              alt={alt}
              draggable={false}
              loading="eager"
              decoding="async"
              onLoad={() => setStatus('ready')}
              onError={() => {
                if (attempt >= 2) {
                  setStatus('error');
                  return;
                }
                retryTimer.current = window.setTimeout(() => {
                  retryTimer.current = null;
                  setAttempt((value) => value + 1);
                }, 350);
              }}
            />
            {status === 'loading' && <span className="scene-image-loading">ЗАГРУЗКА ИЛЛЮСТРАЦИИ…</span>}
          </>
        )}
      </button>
    </figure>
  );
}
