'use client';

import type { CoreMap } from '@/lib/core';

export function MapView({
  map,
  currentScene,
  visitedScenes = [],
  assetBase = '',
  onTravel,
}: {
  map?: CoreMap;
  currentScene: string;
  /** Сцены, которые игрок уже посетил; карта открывается постепенно. */
  visitedScenes?: readonly string[];
  assetBase?: string;
  onTravel?: (scene: string) => void;
}) {
  if (!map) {
    return <div className="core-map-empty">Карта не описана в story.yaml.</div>;
  }
  const visited = new Set(visitedScenes);
  const visibleLocations = map.locations.filter((location) =>
    !location.scene || visited.has(location.scene) || location.scene === currentScene);
  const byId = new Map(visibleLocations.map((location) => [location.id, location]));
  const connections = (map.connections ?? []).filter((edge) => byId.has(edge.from) && byId.has(edge.to));
  return (
    <section className="core-map" aria-label={map.title ?? 'Карта'}>
      <div
        className="core-map-canvas"
        style={map.background ? { backgroundImage: `url(${/^(?:https?:|data:|\/)/.test(map.background) ? map.background : `${assetBase}${map.background.replace(/^\//, '')}`})` } : undefined}
      >
        <div className="core-map-grid" aria-hidden="true" />
        {connections.length > 0 && (
          <svg className="core-map-edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {connections.map((edge) => {
              const from = byId.get(edge.from)!;
              const to = byId.get(edge.to)!;
              return (
                <line
                  key={`${edge.from}-${edge.to}`}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>
        )}
        {visibleLocations.map((location) => {
          const current = location.scene === currentScene;
          const canTravel = Boolean(location.scene && onTravel);
          return (
            <button
              type="button"
              key={location.id}
              className={`core-map-node${current ? ' is-current' : ''}${canTravel ? ' is-travelable' : ''}`}
              style={{ left: `${location.x}%`, top: `${location.y}%` }}
              onClick={() => canTravel && location.scene && onTravel?.(location.scene)}
              disabled={!canTravel}
              title={location.detail}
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
