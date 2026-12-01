'use client';

import type { CoreMap } from '@/lib/core';

export function MapView({
  map,
  currentScene,
  assetBase = '',
  onTravel,
}: {
  map?: CoreMap;
  currentScene: string;
  assetBase?: string;
  onTravel: (scene: string) => void;
}) {
  if (!map) {
    return <div className="core-map-empty">Карта не описана в story.yaml.</div>;
  }
  return (
    <section className="core-map" aria-label={map.title ?? 'Карта'}>
      <div
        className="core-map-canvas"
        style={map.background ? { backgroundImage: `url(${/^(?:https?:|data:|\/)/.test(map.background) ? map.background : `${assetBase}${map.background.replace(/^\//, '')}`})` } : undefined}
      >
        <div className="core-map-grid" aria-hidden="true" />
        {map.locations.map((location) => {
          const current = location.scene === currentScene;
          return (
            <button
              type="button"
              key={location.id}
              className={`core-map-node${current ? ' is-current' : ''}`}
              style={{ left: `${location.x}%`, top: `${location.y}%` }}
              onClick={() => location.scene && onTravel(location.scene)}
              disabled={!location.scene}
            >
              <span>{location.label}</span>
              {location.detail && <small>{location.detail}</small>}
            </button>
          );
        })}
      </div>
      {map.title && <div className="core-map-title">{map.title}</div>}
    </section>
  );
}
