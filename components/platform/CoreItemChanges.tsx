'use client';

import type { CSSProperties } from 'react';

export type CoreItemChange = {
  id: string;
  title: string;
  icon?: string;
  delta: number;
};

export function CoreItemChanges({
  changes,
  assetBase,
  foundLabel = 'НАШЁЛ',
}: {
  changes: readonly CoreItemChange[];
  assetBase: string;
  foundLabel?: string;
}) {
  if (!changes.length) return null;
  const found = changes.filter((change) => change.delta > 0);
  const lost = changes.filter((change) => change.delta < 0);
  const row = (label: string, items: readonly CoreItemChange[], kind: 'found' | 'lost') => (
    <div className="item-change-row">
      <span className={`item-change-kind ${kind}`}>{label}</span>
      <div className="item-change-list">
        {items.map((change) => (
          <div className="item-change" key={change.id} title={`${change.title}${Math.abs(change.delta) > 1 ? ` ×${Math.abs(change.delta)}` : ''}`}>
            {change.icon ? (() => {
              const src = `${assetBase}${change.icon.replace(/^\//, '')}`;
              const style = { '--asset-src': `url(${JSON.stringify(src)})` } as CSSProperties;
              return (
                <span className="item-change-art" style={style}>
                  <img className="item-change-icon" src={src} alt="" draggable={false} loading="eager" decoding="async" />
                </span>
              );
            })() : (
              <span className="item-change-icon item-change-placeholder" aria-hidden="true" />
            )}
            <span className="item-change-name">{change.title}</span>
            {Math.abs(change.delta) > 1 && <span className="item-change-count">×{Math.abs(change.delta)}</span>}
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <section className="scene-item-changes" aria-label="Изменения предметов" aria-live="polite">
      {found.length > 0 && row(foundLabel, found, 'found')}
      {lost.length > 0 && row('ПОТЕРЯЛ', lost, 'lost')}
    </section>
  );
}
