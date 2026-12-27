'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { CoreTacticalNode } from '@/lib/core';
import { MageSvg } from '@/components/tactical/art/Mage';
import { TombWall } from '@/components/tactical/art/TombWall';
import { TacticalFloor } from '@/components/tactical/art/TacticalFloor';
import { ZombieCorpse, ZombieSvg } from '@/components/tactical/art/Zombie';

const HEX_SIZE = 34;
const SQRT3 = Math.sqrt(3);
const ISO_Y = 0.72 * 0.9 * 0.9;
const HEX_ROW_STEP = HEX_SIZE * SQRT3 * ISO_Y;
/** Отдельная полоса под стену: гексы начинаются только под ней. */
const WALL_HEIGHT = HEX_SIZE * 2 + HEX_ROW_STEP * 2;
/** Половина свободного места: сетка центрируется между стеной и низом поля. */
const GRID_GAP = WALL_HEIGHT * 0.25;
const HEX_TOP_PAD = WALL_HEIGHT + GRID_GAP;
const HEX_SIDE_PAD = WALL_HEIGHT * 0.25;
const HEX_BOTTOM_PAD = GRID_GAP;
// Задник стены тянется до верхнего края первого ряда гексов.
const SCENE_STRIP_HEIGHT = HEX_TOP_PAD;
const CAST_FRAME_MS = 300;
const SPELL_FLIGHT_MS = 1400;
/** Вертикальное визуальное сжатие поля без изменения сетки. */
const FIELD_VERTICAL_SCALE = 0.5;

const PHASE_TEXT: Record<CoreTacticalNode['phase'], string> = {
  move: 'ВЫБЕРИТЕ ГЕКС ДЛЯ ПЕРЕМЕЩЕНИЯ',
  'select-spell': 'ВЫБЕРИТЕ ЗАКЛИНАНИЕ',
  'select-target': 'ВЫБЕРИТЕ ЦЕЛЬ',
  casting: 'МАГ ЧИТАЕТ ЗАКЛИНАНИЕ',
  'spell-flying': 'ЗАКЛИНАНИЕ ЛЕТИТ К ЦЕЛИ',
};

const ELEMENT_TEXT: Record<string, string> = {
  fire: 'ОГОНЬ',
  water: 'ВОДА',
  air: 'ВОЗДУХ',
  earth: 'ЗЕМЛЯ',
};

function mapMetrics(width: number, height: number) {
  return {
    width: HEX_SIZE * 1.5 * (width - 1) + HEX_SIZE * 2 + HEX_SIDE_PAD * 2,
    height: (HEX_SIZE * SQRT3 * (height - 0.5) + HEX_SIZE * SQRT3) * ISO_Y + HEX_TOP_PAD + HEX_BOTTOM_PAD,
  };
}

function hexCenter(q: number, r: number) {
  // odd-q offset: нечётные колонки сдвинуты на полгекса вниз.
  return {
    x: HEX_SIZE * 1.5 * q + HEX_SIZE + HEX_SIDE_PAD,
    y: (HEX_SIZE * SQRT3 * (r + (q & 1) / 2) + HEX_SIZE * SQRT3 / 2) * ISO_Y + HEX_TOP_PAD,
  };
}

function hexPoints(q: number, r: number): string {
  const center = hexCenter(q, r);
  // Flat-top гекс: именно под такую форму рассчитаны axial-центры выше.
  const points = [
    [HEX_SIZE, 0],
    [HEX_SIZE / 2, HEX_SIZE * SQRT3 / 2],
    [-HEX_SIZE / 2, HEX_SIZE * SQRT3 / 2],
    [-HEX_SIZE, 0],
    [-HEX_SIZE / 2, -HEX_SIZE * SQRT3 / 2],
    [HEX_SIZE / 2, -HEX_SIZE * SQRT3 / 2],
  ];
  return points.map(([x, y]) => `${center.x + x},${center.y + y * ISO_Y}`).join(' ');
}

function assetUrl(base: string, path: string): string {
  if (/^(https?:|data:|\/)/.test(path)) return path;
  return `${base}${path.replace(/^\//, '')}`;
}

function sameHex(a: { q: number; r: number }, b: { q: number; r: number }) {
  return a.q === b.q && a.r === b.r;
}

export function TacticalView({
  node,
  onAction,
  assetBase,
}: {
  node: CoreTacticalNode;
  onAction: (action: string) => void;
  assetBase: string;
}) {
  const metrics = useMemo(() => mapMetrics(node.width, node.height), [node.height, node.width]);
  const [walking, setWalking] = useState(false);
  const [frame, setFrame] = useState(0);
  const [castFrame, setCastFrame] = useState(0);
  const preloadedRef = useRef<string>('');
  const logRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState({ q: node.unit.q, r: node.unit.r });
  const [enemyWalking, setEnemyWalking] = useState(false);
  const [enemyHit, setEnemyHit] = useState(false);
  const enemyPosRef = useRef<string>('');
  const enemyHpRef = useRef<number | null>(null);

  const idleFrames = node.unit.frames?.idle ?? [];
  const walkFrames = node.unit.frames?.walk ?? [];
  const castFrames = node.unit.frames?.cast ?? [];
  const casting = node.phase === 'casting';
  const frames = casting ? castFrames : walking ? walkFrames : idleFrames;
  const activeSpell = node.spells.find((spell) => spell.id === node.activeSpellId)
    ?? node.spells.find((spell) => spell.id === node.selectedSpellId);

  // Прогреваем все кадры заранее: иначе первый каст начинается с пустого кадра.
  useEffect(() => {
    const paths = [
      ...idleFrames,
      ...walkFrames,
      ...castFrames,
      ...node.spells.flatMap((spell) => [spell.icon, spell.projectile].filter(Boolean) as string[]),
      ...(node.background ? [node.background] : []),
    ];
    const key = paths.join('|');
    if (key === preloadedRef.current) return;
    preloadedRef.current = key;
    for (const path of paths) {
      const image = new Image();
      image.src = assetUrl(assetBase, path);
    }
  }, [assetBase, castFrames, idleFrames, node.spells, walkFrames]);

  useEffect(() => {
    setFrame(0);
    setCastFrame(0);
  }, [node.phase]);

  useEffect(() => {
    if (casting) return;
    if (frames.length < 2) return;
    const timer = window.setInterval(
      () => setFrame((value) => (value + 1) % frames.length),
      walking ? 240 : 520,
    );
    return () => window.clearInterval(timer);
  }, [casting, frames.length, walking]);

  useEffect(() => {
    if (!casting || castFrames.length < 2) return;
    const timer = window.setInterval(
      () => setCastFrame((value) => Math.min(value + 1, castFrames.length - 1)),
      CAST_FRAME_MS,
    );
    return () => window.clearInterval(timer);
  }, [casting, castFrames.length]);

  // Каст завершился — только теперь появляется снаряд.
  useEffect(() => {
    if (!casting) return;
    const duration = Math.max(700, (castFrames.length || 1) * CAST_FRAME_MS);
    const timer = window.setTimeout(() => onAction('cast-done'), duration);
    return () => window.clearTimeout(timer);
  }, [casting, castFrames.length, onAction]);

  useEffect(() => {
    if (node.phase !== 'spell-flying') return;
    const timer = window.setTimeout(() => onAction('spell-done'), SPELL_FLIGHT_MS);
    return () => window.clearTimeout(timer);
  }, [node.phase, onAction]);

  const moveTo = (q: number, r: number) => {
    setCursor({ q, r });
    if (node.phase === 'select-target') {
      if (!node.targetable.some((cell) => sameHex(cell, { q, r }))) return;
      onAction(`cast:${q}:${r}`);
      return;
    }
    if (node.phase !== 'move') return;
    if (!node.reachable.some((cell) => sameHex(cell, { q, r }))) return;
    setWalking(true);
    onAction(`move:${q}:${r}`);
    window.setTimeout(() => setWalking(false), 1300);
  };

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [node.log]);

  useEffect(() => {
    const enemy = node.enemy;
    if (!enemy) {
      setEnemyWalking(false);
      setEnemyHit(false);
      enemyPosRef.current = '';
      enemyHpRef.current = null;
      return;
    }
    const previousHp = enemyHpRef.current;
    enemyHpRef.current = enemy.hp;
    if (previousHp !== null && enemy.hp < previousHp) {
      setEnemyHit(true);
      const timer = window.setTimeout(() => setEnemyHit(false), 520);
      return () => window.clearTimeout(timer);
    }
  }, [node.enemy?.hp]);

  useEffect(() => {
    const enemy = node.enemy;
    if (!enemy) {
      setEnemyWalking(false);
      enemyPosRef.current = '';
      return;
    }
    const key = `${enemy.q},${enemy.r}`;
    const previous = enemyPosRef.current;
    enemyPosRef.current = key;
    if (!previous || previous === key) return;
    setEnemyWalking(true);
    const timer = window.setTimeout(() => setEnemyWalking(false), 900);
    return () => window.clearTimeout(timer);
  }, [node.enemy?.q, node.enemy?.r]);

  useEffect(() => {
    setCursor({ q: node.unit.q, r: node.unit.r });
    if (node.phase !== 'move' && node.phase !== 'select-target') return;
    const frame = window.requestAnimationFrame(() => {
      gridRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [node.phase, node.unit.q, node.unit.r]);

  const handleGridKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (node.phase !== 'move' && node.phase !== 'select-target') return;
    const arrows: Record<string, { q: number; r: number }> = {
      ArrowLeft: { q: -1, r: 0 },
      ArrowRight: { q: 1, r: 0 },
      ArrowUp: { q: 0, r: -1 },
      ArrowDown: { q: 0, r: 1 },
    };
    const delta = arrows[event.key];
    if (delta) {
      event.preventDefault();
      event.stopPropagation();
      setCursor((current) => ({
        q: Math.min(node.width - 1, Math.max(0, current.q + delta.q)),
        r: Math.min(node.height - 1, Math.max(0, current.r + delta.r)),
      }));
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      const allowed = node.phase === 'move' ? node.reachable : node.targetable;
      if (allowed.some((cell) => sameHex(cell, cursor))) moveTo(cursor.q, cursor.r);
      return;
    }
    if (event.key === 'Escape' && node.phase === 'select-target') {
      event.preventDefault();
      event.stopPropagation();
      onAction('cancel-cast');
    }
  };

  const unit = hexCenter(node.unit.q, node.unit.r);
  const castTarget = node.castTarget ? hexCenter(node.castTarget.q, node.castTarget.r) : null;
  const currentFrame = currentFramePath(casting ? castFrames : frames, casting ? castFrame : frame);

  return (
    <div className="combat-panel tactical-panel" role="region" aria-label="Тактическая арена">
      <div className="combat-layout combat-layout-with-visual">
        <div className="combat-main">
          <div className="combat-status-line">
            <span>ХОД: {node.turn}</span>
            <span>ШАГИ: {node.movesLeft} / {node.movesPerTurn}</span>
            {node.heroHp !== undefined && (
              <span className="tactical-hero-hp">
                HP: {node.heroHp} / {node.heroMaxHp ?? node.heroHp}
              </span>
            )}
            <span className={`tactical-phase${casting || node.phase === 'spell-flying' ? ' is-busy' : ''}`}>
              {PHASE_TEXT[node.phase]}
            </span>
            {node.shield && (
              <span className="tactical-shield-status">
                ЩИТ: {node.shield.title} · {node.shield.turnsLeft} хода
              </span>
            )}
          </div>
          <div className="combat-log tactical-log" ref={logRef} aria-live="polite">
            {node.log.slice(-10).map((line, index, lines) => (
              <div key={`${line}-${index}`} className={index === lines.length - 1 ? 'combat-log-last' : ''}>
                &gt; {line}
              </div>
            ))}
          </div>
          <div className={`choices combat-choices tactical-actions${node.phase === 'select-spell' ? ' is-spell-select' : ''}`}>
            {node.actions.map((action) => (
              <button
                key={action.id}
                type="button"
                className="choice"
                disabled={action.disabled}
                onClick={() => onAction(action.action ?? action.id)}
              >
                {action.icon && <img className="tactical-action-icon" src={assetUrl(assetBase, action.icon)} alt="" draggable={false} />}
                {action.shortcut ? `${action.shortcut}. ` : ''}{action.label}
              </button>
            ))}
          </div>
        </div>

        <aside className="tactical-stage">
          <div
            className="tactical-map tactical-keyboard"
            ref={gridRef}
            tabIndex={0}
            onKeyDown={handleGridKey}
            style={{ aspectRatio: `${metrics.width} / ${metrics.height * FIELD_VERTICAL_SCALE}` }}
          >
            {node.floorArt === 'tomb-floor' && <TacticalFloor />}
            {node.headerArt === 'tomb-wall' && (
              <div
                className="tactical-wall-header"
                aria-hidden="true"
                style={{ height: `${(SCENE_STRIP_HEIGHT / metrics.height) * 100}%` }}
              >
                <TombWall />
              </div>
            )}
            {node.background && (
              <div
                className="tactical-scene-strip"
                aria-hidden="true"
                style={{
                  height: `${(SCENE_STRIP_HEIGHT / metrics.height) * 100}%`,
                  backgroundImage: `linear-gradient(rgba(3, 5, 3, .28), rgba(3, 5, 3, .55)), url("${assetUrl(assetBase, node.background)}")`,
                }}
              />
            )}
            <svg
              className="tactical-grid"
              viewBox={`0 0 ${metrics.width} ${metrics.height}`}
              preserveAspectRatio="none"
              role="img"
              aria-label={`Гексагональная карта ${node.width} на ${node.height}`}
            >
              <defs>
                <pattern id="tactical-grain" width="5" height="5" patternUnits="userSpaceOnUse">
                  <rect width="5" height="5" fill="transparent" />
                  <rect width="1" height="1" fill="#d2a24e" opacity=".20" />
                  <rect x="2" y="3" width="1" height="1" fill="#050604" opacity=".22" />
                  <rect x="4" y="1" width="1" height="1" fill="#d2a24e" opacity=".12" />
                </pattern>
              </defs>
              {Array.from({ length: node.height }, (_, r) =>
                Array.from({ length: node.width }, (_, q) => {
                  const reachable = node.reachable.some((cell) => sameHex(cell, { q, r }));
                  const targetable = node.targetable.some((cell) => sameHex(cell, { q, r }));
                  const active = sameHex({ q, r }, { q: node.unit.q, r: node.unit.r });
                  const castHere = node.castTarget ? sameHex(node.castTarget, { q, r }) : false;
                  const isCursor = sameHex(cursor, { q, r });
                  return (
                    <polygon
                      key={`${q},${r}`}
                      points={hexPoints(q, r)}
                      className={`tactical-hex${reachable ? ' is-reachable' : ''}${targetable ? ' is-targetable' : ''}${active ? ' is-active' : ''}${castHere ? ' is-cast-target' : ''}${isCursor ? ' is-cursor' : ''}`}
                      onClick={() => moveTo(q, r)}
                    />
                  );
                }),
              )}
              <g className="tactical-grain-layer" pointerEvents="none" aria-hidden="true">
                {Array.from({ length: node.height }, (_, r) =>
                  Array.from({ length: node.width }, (_, q) => (
                    <polygon
                      key={`grain-${q},${r}`}
                      points={hexPoints(q, r)}
                      className="tactical-hex-grain"
                      fill="url(#tactical-grain)"
                    />
                  )),
                )}
              </g>
            </svg>

            {node.corpses?.map((corpse) => (
              <div
                key={`corpse-${corpse.q}-${corpse.r}`}
                className="tactical-corpse"
                style={{
                  left: `${(hexCenter(corpse.q, corpse.r).x / metrics.width) * 100}%`,
                  top: `${(hexCenter(corpse.q, corpse.r).y / metrics.height) * 100}%`,
                  zIndex: Math.round(hexCenter(corpse.q, corpse.r).y) + 2,
                }}
              >
                <ZombieCorpse />
              </div>
            ))}

            {node.enemy && (
              <div
                className={`tactical-enemy${node.enemy.facing === 'left' ? ' is-facing-left' : ''}${enemyHit ? ' is-hit' : ''}`}
                style={{
                  left: `${(hexCenter(node.enemy.q, node.enemy.r).x / metrics.width) * 100}%`,
                  top: `${(hexCenter(node.enemy.q, node.enemy.r).y / metrics.height) * 100}%`,
                  zIndex: Math.round(hexCenter(node.enemy.q, node.enemy.r).y) + 10,
                  pointerEvents: 'none',
                }}
              >
                <span className="tactical-unit-name">
                  {node.enemy.name} {node.enemy.hp}/{node.enemy.maxHp}
                  {node.enemy.element ? ` · ${ELEMENT_TEXT[node.enemy.element] ?? node.enemy.element}` : ''}
                </span>
                <span className="tactical-enemy-sprite">
                  <ZombieSvg state={enemyWalking ? 'walk' : 'idle'} />
                </span>
                <span className="tactical-enemy-hp">
                  <span style={{ width: `${(node.enemy.hp / node.enemy.maxHp) * 100}%` }} />
                </span>
                <span
                  className="tactical-enemy-hitbox"
                  style={{ pointerEvents: node.phase === 'select-target' ? 'auto' : 'none' }}
                  onClick={() => {
                    if (node.phase === 'select-target') onAction(`cast:${node.enemy!.q}:${node.enemy!.r}`);
                  }}
                />
              </div>
            )}

            {[
              ...node.walls,
              ...(node.phase === 'spell-flying' && activeSpell?.visual === 'wall' && activeSpell.projectile && node.castTarget
                ? [{ q: node.castTarget.q, r: node.castTarget.r, asset: activeSpell.projectile }]
                : []),
            ].map((wall) => (
              <img
                key={`wall-${wall.q}-${wall.r}`}
                className="tactical-wall"
                src={assetUrl(assetBase, wall.asset ?? 'assets/vector/stonewall.svg')}
                alt=""
                draggable={false}
                style={{
                  left: `${(hexCenter(wall.q, wall.r).x / metrics.width) * 100}%`,
                  top: `${(hexCenter(wall.q, wall.r).y / metrics.height) * 100}%`,
                  zIndex: Math.round(hexCenter(wall.q, wall.r).y) + 10,
                }}
              />
            ))}

            {node.phase === 'spell-flying' && activeSpell?.visual !== 'wall' && activeSpell?.projectile && castTarget && (
              <img
                className="tactical-spell"
                src={assetUrl(assetBase, activeSpell.projectile)}
                alt=""
                draggable={false}
                style={{
                  '--spell-start-x': `${(unit.x / metrics.width) * 100}%`,
                  '--spell-start-y': `calc(${(unit.y / metrics.height) * 100}% - max(1.96cqw, 13.5px))`,
                  '--spell-end-x': `${(castTarget.x / metrics.width) * 100}%`,
                  '--spell-end-y': `calc(${(castTarget.y / metrics.height) * 100}% - max(1.96cqw, 13.5px))`,
                  zIndex: 10000,
                } as React.CSSProperties}
              />
            )}

            <div
              className={`tactical-unit${node.unit.art ? ' is-vector' : ''}${walking ? ' is-walking' : ''}${casting ? ' is-casting' : ''}${node.unit.facing === 'left' ? ' is-facing-left' : ''}`}
              style={{
                left: `${(unit.x / metrics.width) * 100}%`,
                top: `${(unit.y / metrics.height) * 100}%`,
                zIndex: Math.round(unit.y) + 10,
              }}
            >
              <span className="tactical-unit-sprite">
                {node.unit.art === 'mage' ? (
                  <MageSvg state={casting ? 'cast' : walking ? 'walk' : 'idle'} />
                ) : currentFrame ? (
                  <img src={assetUrl(assetBase, currentFrame)} alt="" draggable={false} />
                ) : (
                  <div className="tactical-unit-placeholder">М</div>
                )}
              </span>
              <span className="tactical-unit-name">{node.unit.name}</span>
            </div>

            {node.shield?.asset && (
              <img
                className="tactical-shield"
                src={assetUrl(assetBase, node.shield.asset)}
                alt=""
                draggable={false}
                style={{
                  left: `${(unit.x / metrics.width) * 100}%`,
                  top: `${(unit.y / metrics.height) * 100}%`,
                  zIndex: Math.round(unit.y) + 11,
                }}
              />
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function currentFramePath(frames: readonly string[], frame: number): string | undefined {
  if (frames.length === 0) return undefined;
  return frames[Math.max(0, Math.min(frame, frames.length - 1))];
}
