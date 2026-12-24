'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { CoreStory } from '@/lib/core';
import { buildStoryGraph, type StoryEdge } from '@/lib/dev/storyGraph';

type Props = {
  story: CoreStory;
  currentScene: string;
  onJump: (sceneId: string) => void;
  onClose: () => void;
};

type LayoutNode = { id: string; title: string; x: number; y: number; level: number; unreachable: boolean };

const NODE_W = 164;
const NODE_H = 34;
const X_GAP = 215;
const Y_GAP = 46;

export default function StoryGraphModal({ story, currentScene, onJump, onClose }: Props) {
  const graph = useMemo(() => buildStoryGraph(story), [story]);
  const [pending, setPending] = useState<string | null>(null);
  const [showUnreachable, setShowUnreachable] = useState(false);
  const [query, setQuery] = useState('');
  const [focusId, setFocusId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const compact = (value: string) => value.toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, '').trim();
  const queryCompact = compact(query);
  const matches = useMemo(() => {
    if (!queryCompact) return [];
    const numeric = /^\d+$/.test(queryCompact);
    const numberPattern = numeric ? new RegExp(`(^|\\D)${queryCompact}($|\\D)`) : null;
    return graph.nodes.filter((id) => {
      const title = compact(story.scenes[id]?.title ?? '');
      if (numberPattern) return numberPattern.test(title);
      return title.includes(queryCompact) || compact(id).includes(queryCompact);
    });
  }, [graph.nodes, queryCompact, story.scenes]);
  const matchSet = useMemo(() => new Set(matches), [matches]);

  const layout = useMemo(() => {
    const outgoing = graph.outgoing;
    const levels = new Map<string, number>();
    const queue: string[] = [];
    if (story.start && story.scenes[story.start]) {
      levels.set(story.start, 0);
      queue.push(story.start);
    }
    while (queue.length > 0 && levels.size < 2000) {
      const id = queue.shift()!;
      const level = levels.get(id) ?? 0;
      for (const edge of outgoing.get(id) ?? []) {
        if (levels.has(edge.to)) continue;
        levels.set(edge.to, level + 1);
        queue.push(edge.to);
      }
    }
    let maxLevel = 0;
    const reachable = new Set(levels.keys());
    for (const level of levels.values()) maxLevel = Math.max(maxLevel, level);
    const fallbackLevel = maxLevel + 1;
    for (const id of graph.nodes) {
      if (!levels.has(id)) levels.set(id, fallbackLevel);
    }

    const nodeIds = graph.nodes.filter((id) => showUnreachable || reachable.has(id) || id === currentScene || matchSet.has(id));
    const byLevel = new Map<number, string[]>();
    for (const id of nodeIds) {
      const level = levels.get(id) ?? fallbackLevel;
      const list = byLevel.get(level) ?? [];
      list.push(id);
      byLevel.set(level, list);
    }

    const nodes: LayoutNode[] = [];
    for (const [level, ids] of [...byLevel.entries()].sort((a, b) => a[0] - b[0])) {
      ids.sort((a, b) => {
        if (a === currentScene) return -1;
        if (b === currentScene) return 1;
        return a.localeCompare(b, undefined, { numeric: true });
      });
      if (level === fallbackLevel) {
        // Недостижимые сцены — в отдельную сетку, а не бесконечную колонку.
        ids.forEach((id, index) => {
          const col = Math.floor(index / 16);
          const row = index % 16;
          nodes.push({
            id,
            title: story.scenes[id]?.title || id,
            x: 40 + (level + col) * X_GAP,
            y: 40 + row * Y_GAP,
            level,
            unreachable: !reachable.has(id),
          });
        });
        continue;
      }
      ids.forEach((id, index) => {
        nodes.push({
          id,
          title: story.scenes[id]?.title || id,
          x: 40 + level * X_GAP,
          y: 40 + index * Y_GAP,
          level,
          unreachable: false,
        });
      });
    }

    const positions = new Map(nodes.map((node) => [node.id, node]));
    const maxX = Math.max(1200, ...nodes.map((node) => node.x + NODE_W + 80));
    const maxY = Math.max(640, ...nodes.map((node) => node.y + NODE_H + 80));
    return {
      nodes,
      positions,
      width: maxX,
      height: maxY,
      fallbackLevel,
      unreachableCount: graph.nodes.length - reachable.size,
      hiddenCount: graph.nodes.length - nodes.length,
    };
  }, [graph, story, currentScene, showUnreachable, matchSet]);

  const visibleEdges = useMemo(
    () => graph.edges.filter((edge) => layout.positions.has(edge.from) && layout.positions.has(edge.to)),
    [graph.edges, layout.positions],
  );

  useEffect(() => {
    if (!focusId) return;
    const target = layout.positions.get(focusId);
    if (!target) {
      if (!showUnreachable) setShowUnreachable(true);
      return;
    }
    const container = scrollRef.current;
    if (container) {
      container.scrollTo({
        left: Math.max(0, target.x + NODE_W / 2 - container.clientWidth / 2),
        top: Math.max(0, target.y + NODE_H / 2 - container.clientHeight / 2),
        behavior: 'smooth',
      });
    }
    setFocusId(null);
  }, [focusId, layout.positions, showUnreachable]);

  const nodeById = (id: string) => layout.positions.get(id);
  const edgePath = (edge: StoryEdge) => {
    const from = nodeById(edge.from);
    const to = nodeById(edge.to);
    if (!from || !to) return '';
    const x1 = from.x + NODE_W;
    const y1 = from.y + NODE_H / 2;
    const x2 = to.x;
    const y2 = to.y + NODE_H / 2;
    const mid = (x1 + x2) / 2;
    return `M${x1},${y1} C${mid},${y1} ${mid},${y2} ${x2},${y2}`;
  };

  return (
    <div className="dev-backdrop" role="dialog" aria-modal="true" aria-label="Карта сюжета">
      <div className="dev-graph-modal" onClick={(event) => event.stopPropagation()}>
        <header className="dev-header">
          <div>
            <div className="dev-kicker">КАРТА СЮЖЕТА</div>
            <h2>
              {layout.nodes.length} сцен · {visibleEdges.length} связей
              {!showUnreachable && layout.hiddenCount > 0 ? ` · скрыто ${layout.hiddenCount}` : ''}
            </h2>
          </div>
          <button type="button" className="dev-small" onClick={onClose}>ЗАКРЫТЬ</button>
        </header>

        <div className="dev-graph-search">
          <input
            className="dev-input dev-graph-search-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              const first = matches[0];
              if (first) {
                setFocusId(first);
                setPending(first);
              }
            }}
            placeholder="Поиск главы по номеру или id сцены…"
            aria-label="Поиск главы по номеру"
          />
          {query.trim() && (
            <span className="dev-graph-search-count">
              {matches.length > 0 ? `Найдено: ${matches.length}` : 'Ничего не найдено'}
            </span>
          )}
          {matches.length > 0 && (
            <div className="dev-graph-search-results">
              {matches.slice(0, 10).map((id) => (
                <button
                  key={id}
                  type="button"
                  className="dev-small dev-graph-result"
                  onClick={() => {
                    setFocusId(id);
                    setPending(id);
                  }}
                >
                  {story.scenes[id]?.title || id} · {id}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="dev-graph-legend">
          <span><i className="dot current" /> текущая</span>
          <span><i className="dot unreachable" /> вне основного графа</span>
          <span>Клик по сцене → подтверждение перехода</span>
          <button type="button" className="dev-small dev-graph-toggle" onClick={() => setShowUnreachable((value) => !value)}>
            {showUnreachable ? 'СКРЫТЬ ВНЕ ГРАФА' : `ПОКАЗАТЬ ВНЕ ГРАФА (${layout.unreachableCount})`}
          </button>
        </div>

        <div className="dev-graph-scroll" ref={scrollRef}>
          <svg className="dev-graph" width={layout.width} height={layout.height} viewBox={`0 0 ${layout.width} ${layout.height}`}>
            <defs>
              <marker id="dev-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto">
                <path d="M0 0L8 4L0 8Z" fill="#8e6a36" />
              </marker>
            </defs>
            {visibleEdges.map((edge, index) => (
              <path
                key={`edge-${index}`}
                d={edgePath(edge)}
                className={`dev-edge is-${edge.kind}`}
                markerEnd="url(#dev-arrow)"
              />
            ))}
            {layout.nodes.map((node) => (
              <g
                key={node.id}
                className={`dev-node${node.id === currentScene ? ' is-current' : ''}${node.unreachable ? ' is-unreachable' : ''}${matchSet.has(node.id) ? ' is-match' : ''}`}
                transform={`translate(${node.x} ${node.y})`}
                onClick={() => setPending(node.id)}
              >
                <rect width={NODE_W} height={NODE_H} rx="3" />
                <text x="10" y="14" className="dev-node-id">{node.id}</text>
                <text x="10" y="27" className="dev-node-title">{node.title.length > 25 ? `${node.title.slice(0, 24)}…` : node.title}</text>
              </g>
            ))}
          </svg>
        </div>

        {pending && (
          <div className="dev-confirm">
            <div className="dev-confirm-box">
              <h3>Перейти в «{story.scenes[pending]?.title || pending}»?</h3>
              <code>{pending}</code>
              <div className="dev-confirm-actions">
                <button type="button" className="dev-action" onClick={() => { onJump(pending); setPending(null); }}>ОК</button>
                <button type="button" className="dev-small" onClick={() => setPending(null)}>ОТМЕНА</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
