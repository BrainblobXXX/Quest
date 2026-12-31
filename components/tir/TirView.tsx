'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { clampTirCharge, tirLandingY } from '@/lib/mechanics/tir/model';
import { BrawlComicBurst, brawlComicWord } from '@/components/platform/BrawlComicBurst';
import type { TirViewState } from '@/lib/mechanics/tir/types';

function BowVector() {
  return (
    <svg className="tir-bow-vector" viewBox="0 0 512 512" aria-hidden="true">
      <defs>
        <linearGradient id="tir-wood" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2f2116" />
          <stop offset="0.48" stopColor="#6b4d31" />
          <stop offset="1" stopColor="#342417" />
        </linearGradient>
        <linearGradient id="tir-leather" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1b1410" />
          <stop offset="0.55" stopColor="#382a20" />
          <stop offset="1" stopColor="#110d0a" />
        </linearGradient>
        <linearGradient id="tir-string" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c9c0ad" />
          <stop offset="0.55" stopColor="#8f8878" />
          <stop offset="1" stopColor="#c2b9a3" />
        </linearGradient>
      </defs>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M 240 235 C 193 188 202 105 326 58" stroke="#19120d" strokeWidth="14" />
        <path d="M 240 277 C 202 330 211 416 326 456" stroke="#19120d" strokeWidth="14" />
        <path d="M 240 235 C 193 188 202 105 326 58" stroke="url(#tir-wood)" strokeWidth="8.5" />
        <path d="M 240 277 C 202 330 211 416 326 456" stroke="url(#tir-wood)" strokeWidth="8.5" />
        <path d="M 234 225 C 192 185 202 111 308 70" stroke="#c9b28d" strokeWidth="1.3" opacity="0.26" />
        <path d="M 234 287 C 198 338 208 410 311 446" stroke="#c9b28d" strokeWidth="1.3" opacity="0.2" />
      </g>
      <path d="M 225 236 C 238 231 250 233 260 241 L 263 274 C 250 283 238 284 225 276 Z" fill="url(#tir-leather)" stroke="#120d0a" strokeWidth="2.6" />
      <path d="M 226 251 C 238 255 250 255 261 249" fill="none" stroke="#91795a" strokeWidth="1.2" opacity="0.3" />
      <path d="M 326 58 L 326 456" fill="none" stroke="url(#tir-string)" strokeWidth="2" />
      <circle cx="326" cy="58" r="2.5" fill="#b6a88e" stroke="#2d2219" strokeWidth="1" />
      <circle cx="326" cy="456" r="2.5" fill="#b6a88e" stroke="#2d2219" strokeWidth="1" />
    </svg>
  );
}
function roughRingPath(cx: number, cy: number, r: number, seed: number): string {
  const points = 26;
  const coords: string[] = [];
  for (let index = 0; index < points; index += 1) {
    const angle = (index / points) * Math.PI * 2;
    const jitter = 1 + Math.sin(index * 2.7 + seed * 1.9) * 0.022 + Math.sin(index * 5.3 + seed) * 0.012;
    const x = cx + Math.cos(angle) * r * jitter;
    const y = cy + Math.sin(angle) * r * jitter;
    coords.push(`${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`);
  }
  return `${coords.join(' ')} Z`;
}

function roughCrossPath(cx: number, cy: number, arm: number, seed: number): string {
  const jitter = (index: number) => Math.sin(index * 2.3 + seed * 1.7) * 1.5;
  const horizontal = `M ${cx - arm} ${cy + jitter(1)} L ${cx} ${cy + jitter(2)} L ${cx + arm} ${cy + jitter(3)}`;
  const vertical = `M ${cx + jitter(4)} ${cy - arm} L ${cx + jitter(5)} ${cy} L ${cx + jitter(6)} ${cy + arm}`;
  return `${horizontal} ${vertical}`;
}

function TargetMark({ radius, centerRadius, label, asset, assetBase, seed = 1 }: {
  radius: number;
  centerRadius: number;
  label?: string;
  asset?: string;
  assetBase: string;
  seed?: number;
}) {
  const centerRatio = radius > 0 ? Math.max(0.16, Math.min(0.8, centerRadius / radius)) : 0.3;
  const filterId = `tir-charcoal-${seed}`;
  return (
    <div className="tir-target">
      {asset ? (
        <img className="tir-target-image" src={`${assetBase}${asset}`} alt="" draggable={false} />
      ) : (
        <svg className="tir-target-svg" viewBox="0 0 100 100" aria-hidden="true">
          <defs>
            <filter id={filterId} x="-12%" y="-12%" width="124%" height="124%">
              <feTurbulence type="fractalNoise" baseFrequency="0.16" numOctaves="3" seed={seed + 6} result="noise" />
              <feDisplacementMap in="SourceGraphic" in2="noise" scale="4.2" xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </defs>
          <g filter="url(#tir-charcoal)" fill="none" transform="rotate(-4 50 50)" strokeLinejoin="round" strokeLinecap="round">
            <path d={roughRingPath(50, 50, 45, seed)} stroke="#261a10" strokeWidth="2.5" opacity="0.74" />
            <path
              d={roughRingPath(50, 50, 46 * centerRatio, seed + 2)}
              fill="#9e3427"
              stroke="#4b1510"
              strokeWidth="1.4"
              opacity="0.94"
            />
            <path
              d={roughCrossPath(50, 50, Math.max(8, 46 * centerRatio), seed + 6)}
              stroke="#3b0e0b"
              strokeWidth="2.8"
              opacity="0.95"
            />
          </g>
        </svg>
      )}
      {label && <span className="tir-target-label">{label}</span>}
    </div>
  );
}

function arrowPosition(progress: number, start: { x: number; y: number }, end: { x: number; y: number }) {
  const t = Math.max(0, Math.min(1, progress));
  const cx = (start.x + end.x) / 2;
  const cy = Math.min(start.y, end.y) - 0.2;
  const x = (1 - t) * (1 - t) * start.x + 2 * (1 - t) * t * cx + t * t * end.x;
  const y = (1 - t) * (1 - t) * start.y + 2 * (1 - t) * t * cy + t * t * end.y;
  const dx = 2 * (1 - t) * (cx - start.x) + 2 * t * (end.x - cx);
  const dy = 2 * (1 - t) * (cy - start.y) + 2 * t * (end.y - cy);
  return { x, y, angle: Math.atan2(dy, dx) * (180 / Math.PI) };
}

function arcPreviewPath(start: { x: number; y: number }, end: { x: number; y: number }): string {
  const cx = (start.x + end.x) / 2;
  const cy = Math.min(start.y, end.y) - 0.2;
  return `M ${start.x * 100} ${start.y * 100} Q ${cx * 100} ${cy * 100} ${end.x * 100} ${end.y * 100}`;
}

function tirAimPoint(aim: { x: number; y: number }, charge: number, time: number): { x: number; y: number } {
  const c = clampTirCharge(charge);
  const baseX = aim.x;
  const baseY = 0.95 + (aim.y - 0.95) * c;
  const wobbleX = Math.sin(time / 190 + 0.7) * (0.012 + c * 0.02);
  const wobbleY = c >= 0.95 ? Math.sin(time / 145 + 1.3) * (0.01 + c * 0.012) : 0;
  return {
    x: Math.max(0.02, Math.min(0.98, baseX + wobbleX)),
    y: Math.max(0.05, Math.min(0.95, baseY + wobbleY)),
  };
}

function useIsMobileTir(): boolean {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 900px), (pointer: coarse)');
    const update = () => setMobile(media.matches);
    update();
    media.addEventListener?.('change', update);
    return () => media.removeEventListener?.('change', update);
  }, []);
  return mobile;
}

export function TirView({
  state,
  onAction,
  assetBase,
}: {
  state: TirViewState;
  onAction: (action: string, payload?: unknown) => void;
  assetBase: string;
}) {
  const config = state.config;
  const holdMs = config.holdMs ?? 1100;
  const flightMs = config.flightMs ?? 720;
  const [charge, setCharge] = useState(0);
  const [drawing, setDrawing] = useState(false);
  const [flight, setFlight] = useState(0);
  const [huntProgress, setHuntProgress] = useState(0);
  const [huntRetreat, setHuntRetreat] = useState(0);
  const isMobile = useIsMobileTir();
  const [huntTick, setHuntTick] = useState(0);
  const [wobbleTime, setWobbleTime] = useState(0);
  const huntProgressRef = useRef(0);
  const huntSeqRef = useRef(0);
  const huntReachedRef = useRef(false);
  const [comicBursts, setComicBursts] = useState<Array<{ id: number; side: 'player' | 'opponent'; kind: 'shot' | 'hit' | 'miss'; text: string; x: number; y: number }>>([]);
  const comicIdRef = useRef(0);
  const comicTimersRef = useRef<number[]>([]);
  const lastShotKeyRef = useRef('');
  const [stuckArrows, setStuckArrows] = useState<Array<{ id: number; side: 'player' | 'opponent'; x: number; y: number; angle: number }>>([]);
  const stuckArrowIdRef = useRef(0);
  const aimPointRef = useRef<{ x: number; y: number }>({ x: config.target.x, y: config.target.y });
  const reticleRef = useRef<{ x: number; y: number }>({ x: config.target.x, y: config.target.y });
  const bowOriginRef = useRef<{ x: number; y: number }>({ x: config.target.x, y: config.bow?.y ?? 0.9 });
  const shotOriginRef = useRef<{ x: number; y: number }>({ x: config.target.x, y: config.bow?.y ?? 0.9 });
  const isMobileRef = useRef(false);
  isMobileRef.current = isMobile;
  const stageRef = useRef<HTMLDivElement>(null);
  const aimTargetRef = useRef<{ x: number; y: number }>({ x: config.target.x, y: config.target.y });
  const logRef = useRef<HTMLDivElement>(null);
  const drawStart = useRef<number | null>(null);
  const drawingRef = useRef(false);
  const frame = useRef<number | null>(null);
  const finished = state.phase === 'finished';
  const flying = state.phase === 'flight';
  const lastShot = state.lastShot;
  const hunt = state.hunt;
  const canShoot = state.phase === 'aim' && (state.mode !== 'hunt' || hunt?.phase === 'approach');

  const cancelFrame = useCallback(() => {
    if (frame.current !== null) {
      window.cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  }, []);

  const startDraw = useCallback(() => {
    if (!canShoot || drawingRef.current) return;
    drawingRef.current = true;
    setDrawing(true);
    setCharge(0);
    drawStart.current = performance.now();
    const tick = (now: number) => {
      if (drawStart.current === null) return;
      const value = clampTirCharge((now - drawStart.current) / holdMs);
      setCharge(value);
      setWobbleTime(now);
      if (drawingRef.current) frame.current = window.requestAnimationFrame(tick);
      else frame.current = null;
    };
    frame.current = window.requestAnimationFrame(tick);
  }, [canShoot, drawing, holdMs]);

  const release = useCallback(() => {
    if (!drawingRef.current || !canShoot) return;
    const started = drawStart.current ?? performance.now();
    const value = clampTirCharge((performance.now() - started) / holdMs);
    drawStart.current = null;
    drawingRef.current = false;
    cancelFrame();
    setDrawing(false);
    setCharge(value);
    const aim = reticleRef.current;
    const target = aimTargetRef.current;
    shotOriginRef.current = bowOriginRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    const aspect = rect && rect.height > 0 ? rect.width / rect.height : 1;
    onAction('release', { charge: value, aimX: aim.x, aimY: aim.y, targetX: target.x, targetY: target.y, aspect, mobile: isMobileRef.current });
  }, [canShoot, cancelFrame, drawing, holdMs, onAction]);

  useEffect(() => {
    if (state.mode !== 'duel' || (state.phase === 'aim' && state.round === 1 && state.playerScore === 0 && state.opponentScore === 0)) {
      setStuckArrows([]);
    }
  }, [state.mode, state.opponentScore, state.phase, state.playerScore, state.round]);
  useEffect(() => () => cancelFrame(), [cancelFrame]);
  useEffect(() => () => {
    for (const timer of comicTimersRef.current) window.clearTimeout(timer);
    comicTimersRef.current = [];
  }, []);
  useEffect(() => {
    const node = logRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [state.log.length]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (canShoot) {
        event.preventDefault();
        startDraw();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return;
      event.preventDefault();
      release();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [canShoot, release, startDraw]);

  useEffect(() => {
    if (state.phase !== 'flight') {
      setFlight(0);
      return;
    }
    let raf = 0;
    const started = performance.now();
    const tick = (now: number) => {
      const value = clampTirCharge((now - started) / flightMs);
      setFlight(value);
      if (value < 1) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    const timer = window.setTimeout(() => onAction('shot-finished'), flightMs + 80);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [flightMs, onAction, state.phase, state.round]);

  useEffect(() => {
    if (state.mode !== 'hunt' || !hunt) return;
    if (hunt.phase !== 'approach' || state.phase !== 'aim') return;
    if (huntSeqRef.current !== hunt.sequence) {
      huntSeqRef.current = hunt.sequence;
      huntProgressRef.current = 0;
      huntReachedRef.current = false;
      setHuntProgress(0);
    }
    let raf = 0;
    let stopped = false;
    const started = performance.now();
    const base = huntProgressRef.current;
    const duration = Math.max(1, config.hunt?.approachMs ?? 7000);
    const tick = (now: number) => {
      if (stopped) return;
      const value = Math.min(1, base + (now - started) / duration);
      huntProgressRef.current = value;
      setHuntProgress(value);
      if (value >= 1) {
        if (!huntReachedRef.current) {
          huntReachedRef.current = true;
          onAction('target-reached');
        }
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => {
      stopped = true;
      window.cancelAnimationFrame(raf);
    };
  }, [config.hunt?.approachMs, hunt, onAction, state.mode, state.phase]);

  useEffect(() => {
    if (state.mode !== 'hunt' || hunt?.phase !== 'retreat') return;
    let raf = 0;
    let stopped = false;
    let fired = false;
    const started = performance.now();
    const duration = Math.max(1, config.hunt?.retreatMs ?? 900);
    const tick = (now: number) => {
      if (stopped) return;
      const value = Math.min(1, (now - started) / duration);
      setHuntRetreat(value);
      if (value >= 1) {
        if (!fired) {
          fired = true;
          onAction('hunt-respawn');
        }
        return;
      }
      raf = window.requestAnimationFrame(tick);
    };
    setHuntRetreat(0);
    raf = window.requestAnimationFrame(tick);
    return () => {
      stopped = true;
      window.cancelAnimationFrame(raf);
    };
  }, [config.hunt?.retreatMs, hunt?.phase, hunt?.sequence, onAction, state.mode]);

  useEffect(() => {
    setHuntTick(0);
  }, [hunt?.phase, hunt?.sequence]);

  useEffect(() => {
    if (state.mode !== 'hunt' || !hunt) return;
    const timer = window.setInterval(() => setHuntTick((value) => value + 1), 130);
    return () => window.clearInterval(timer);
  }, [hunt, state.mode, state.phase]);

  const singleDuel = isMobile && state.mode === 'duel';
  const targetScale = isMobile ? (config.target.mobileScale ?? 1) : 1;
  const playerTarget = singleDuel ? { ...config.target, x: 0.5 } : config.target;
  const opponentTarget = config.opponentTarget ?? config.target;
  const huntCfg = config.hunt;
  const huntSide = hunt?.side ?? 'left';
  const huntStartX = hunt?.spawnX ?? (huntSide === 'left' ? (huntCfg?.leftX ?? 0.05) : (huntCfg?.rightX ?? 0.95));
  const huntEndX = huntCfg?.endX ?? 0.5;
  const huntStartY = huntCfg?.startY ?? 0.62;
  const huntEndY = huntCfg?.endY ?? 0.9;
  const huntSpawnY = huntCfg?.spawnY ?? 1.16;
  const huntJumpRatio = Math.max(0.01, Math.min(0.9, huntCfg?.jumpRatio ?? 0.2));
  const huntStartScale = huntCfg?.startScale ?? 0.35;
  const huntEndScale = huntCfg?.endScale ?? 1.15;
  const huntP = hunt
    ? hunt.phase === 'attack' || hunt.phase === 'dead'
      ? 1
      : hunt.phase === 'retreat'
        ? huntProgress * (1 - huntRetreat)
        : huntProgress
    : 0;
  const huntJumpP = Math.min(1, huntP / huntJumpRatio);
  const huntJumpEase = 1 - Math.pow(1 - huntJumpP, 3);
  const huntAfterP = Math.max(0, (huntP - huntJumpRatio) / (1 - huntJumpRatio));
  const huntX = huntP < huntJumpRatio
    ? huntStartX
    : huntStartX + (huntEndX - huntStartX) * huntAfterP;
  const huntY = huntP < huntJumpRatio
    ? huntSpawnY + (huntStartY - huntSpawnY) * huntJumpEase
    : huntStartY + (huntEndY - huntStartY) * huntAfterP;
  const huntScale = huntStartScale + (huntEndScale - huntStartScale) * huntP;
  const huntAnimation = hunt
    ? hunt.phase === 'dead'
      ? 'die'
      : hunt.phase === 'attack'
        ? 'attack'
        : hunt.phase === 'retreat'
          ? (huntRetreat < 0.35 ? 'hurt' : 'runaway')
          : (huntProgress < 0.12 ? 'idle' : 'attack')
    : 'idle';
  const huntFrames = config.target.animations?.[huntAnimation] ?? [];
  const huntFrame = huntFrames.length > 0
    ? huntFrames[huntAnimation === 'die' ? Math.min(huntTick, huntFrames.length - 1) : huntTick % huntFrames.length]
    : undefined;
  const aimTarget = hunt ? { ...playerTarget, x: huntX, y: huntY } : playerTarget;
  aimTargetRef.current = aimTarget;
  const aimAtRender = drawing ? tirAimPoint(aimPointRef.current, charge, wobbleTime) : aimTarget;
  const reticleX = aimAtRender.x;
  const reticleY = aimAtRender.y;
  reticleRef.current = { x: reticleX, y: reticleY };
  const previewEnd = drawing ? { x: reticleX, y: reticleY } : null;
  const playerLanding = lastShot ? (lastShot.aimY ?? tirLandingY(lastShot.playerCharge, aimTarget)) : aimTarget.y;
  const opponentLanding = lastShot
    ? (lastShot.opponentHit ? opponentTarget.y : opponentTarget.y + opponentTarget.radius * 0.55)
    : opponentTarget.y;
  // Лук ставится по центру своей мишени; стрела и лук — отдельные слои.
  // Вид от первого лица: лук крупный на переднем плане справа от мишени.
  const playerStart = { x: config.bow?.x ?? playerTarget.x, y: config.bow?.y ?? 0.9 };
  const opponentStart = { x: opponentTarget.x, y: config.bow?.y ?? 0.9 };
  const bowLift = drawing ? 0.02 + charge * 0.015 : 0;
  const playerBowY = playerStart.y - bowLift;
  const playerBowX = state.mode === 'hunt' && drawing
    ? Math.max(0.08, Math.min(0.92, aimPointRef.current.x))
    : playerStart.x;
  bowOriginRef.current = { x: playerBowX, y: playerBowY };
  const playerFlightOrigin = state.phase === 'flight' ? shotOriginRef.current : playerStart;
  const playerArrow = arrowPosition(flight, playerFlightOrigin, { x: lastShot?.aimX ?? aimTarget.x, y: playerLanding });
  const opponentArrow = arrowPosition(flight, opponentStart, { x: opponentTarget.x, y: opponentLanding });
  const arrowFlightScale = 1 - 0.75 * flight;
  useEffect(() => {
    if (state.phase !== 'flight' || !lastShot) return;
    const key = `${state.mode}:${state.round}:${lastShot.round}:${lastShot.playerCharge}:${lastShot.playerHit}:${lastShot.opponentHit}:${hunt?.sequence ?? 0}`;
    if (lastShotKeyRef.current === key) return;
    lastShotKeyRef.current = key;
    const addBurst = (side: 'player' | 'opponent', kind: 'shot' | 'hit' | 'miss', seed: string, x: number, y: number) => {
      const id = comicIdRef.current += 1;
      const text = brawlComicWord(kind, `${key}:${seed}`);
      setComicBursts((current) => [...current, { id, side, kind, text, x, y }]);
      const timer = window.setTimeout(() => {
        setComicBursts((current) => current.filter((burst) => burst.id !== id));
      }, 1000);
      comicTimersRef.current.push(timer);
    };
    addBurst('player', 'shot', 'player-shot', playerStart.x, playerStart.y);
    if (state.mode === 'duel') addBurst('opponent', 'shot', 'opponent-shot', opponentStart.x, opponentStart.y);
    const resultTimer = window.setTimeout(() => {
      addBurst('player', lastShot.playerHit ? 'hit' : 'miss', 'player-result', aimTarget.x, aimTarget.y);
      if (state.mode === 'duel') {
        addBurst('opponent', lastShot.opponentHit ? 'hit' : 'miss', 'opponent-result', opponentTarget.x, opponentTarget.y);
        const playerStuckX = lastShot.aimX ?? playerTarget.x;
        const playerStuckY = lastShot.aimY ?? (lastShot.playerHit ? playerTarget.y : playerTarget.y + playerTarget.radius * 0.55);
        const playerStuckAngle = Math.atan2(playerStuckY - playerStart.y, playerStuckX - playerStart.x) * (180 / Math.PI);
        const playerArrowId = stuckArrowIdRef.current += 1;
        setStuckArrows((current) => [...current, { id: playerArrowId, side: 'player', x: playerStuckX, y: playerStuckY, angle: playerStuckAngle }]);
        const opponentStuckAngle = Math.atan2(opponentLanding - opponentStart.y, opponentTarget.x - opponentStart.x) * (180 / Math.PI);
        const opponentArrowId = stuckArrowIdRef.current += 1;
        setStuckArrows((current) => [...current, { id: opponentArrowId, side: 'opponent', x: opponentTarget.x, y: opponentLanding, angle: opponentStuckAngle }]);
      }
    }, flightMs * 0.58);
    comicTimersRef.current.push(resultTimer);
  }, [aimTarget.x, aimTarget.y, flightMs, hunt?.sequence, lastShot, opponentStart.x, opponentStart.y, opponentTarget.x, opponentTarget.y, playerStart.x, playerStart.y, state.mode, state.phase, state.round]);

  const label = (key: string, fallback: string) => config.labels?.[key] ?? fallback;
  const playerLabel = label('player', 'ВЫ');
  const opponentLabel = label('opponent', config.opponent?.name ?? 'СОПЕРНИК');
  const bow = config.bow;
  const bowFrame = (() => {
    if (!bow) return undefined;
    if (flying && bow.release?.length) {
      return bow.release[Math.min(bow.release.length - 1, Math.floor(flight * bow.release.length))];
    }
    if (drawing && bow.draw?.length) {
      return bow.draw[Math.min(bow.draw.length - 1, Math.floor(charge * bow.draw.length))];
    }
    return bow.idle ?? bow.draw?.[0] ?? bow.release?.[0];
  })();
  const arrowAngleOffset = config.bow?.arrow ? 90 : 0;
  const nockedArrowAngle = config.bow?.arrow ? 0 : -90;

  return (
    <div
      className={`tir-screen${state.mode === 'solo' ? ' is-solo' : state.mode === 'hunt' ? ' is-hunt is-solo' : ' is-duel'}${singleDuel ? ' is-single' : ''}${flying ? ' is-flying' : ''}`}
      style={config.background ? { backgroundImage: `url(${assetBase}${config.background})` } : undefined}
    >
      <header className="tir-topbar">
        <div>
          <div className="battle-kicker">{label('kicker', state.mode === 'duel' ? 'ТИР · СОСТЯЗАНИЕ' : state.mode === 'hunt' ? 'ТИР · ОХОТА' : 'ТИР · ОДИНОЧНАЯ СТРЕЛЬБА')}</div>
          <h1>{label('title', state.mode === 'duel' ? 'СТРЕЛЬБА ИЗ ЛУКА' : 'ТИР')}</h1>
        </div>
        <div className="tir-score">
          {state.mode === 'duel' ? (
            <>
              <span>{playerLabel} <b>{state.playerScore}</b></span>
              <span className="tir-score-sep">:</span>
              <span><b>{state.opponentScore}</b> {opponentLabel}</span>
              <span className="tir-round">РАУНД {state.round}</span>
            </>
          ) : state.mode === 'hunt' ? (
            <>
              <span>ЖИЗНИ ПУПКА <b>{hunt?.lives ?? 0}</b> / {hunt?.totalLives ?? 0}</span>
              <span className="tir-round">ПОДХОД {hunt?.sequence ?? 0}</span>
            </>
          ) : (
            <>
              <span>ПОПАДАНИЯ <b>{state.playerScore}</b> / {state.targetScore}</span>
              <span className="tir-round">СТРЕЛЫ {state.attemptsLeft ?? 0}</span>
            </>
          )}
        </div>
      </header>

      <div
        className="tir-stage"
        ref={stageRef}
        onPointerDown={(event) => {
          if (!canShoot) return;
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          aimPointRef.current = {
            x: Math.max(0.02, Math.min(0.98, (event.clientX - rect.left) / rect.width)),
            y: Math.max(0.05, Math.min(0.95, (event.clientY - rect.top) / rect.height)),
          };
          event.currentTarget.setPointerCapture(event.pointerId);
          startDraw();
        }}
        onPointerMove={(event) => {
          if (!drawingRef.current) return;
          const rect = event.currentTarget.getBoundingClientRect();
          aimPointRef.current = {
            x: Math.max(0.02, Math.min(0.98, (event.clientX - rect.left) / rect.width)),
            y: Math.max(0.05, Math.min(0.95, (event.clientY - rect.top) / rect.height)),
          };
        }}
        onPointerUp={(event) => {
          if (!canShoot) return;
          event.preventDefault();
          release();
        }}
        onPointerCancel={release}
      >
        {state.mode === 'duel' && (
          <>
            <div className="tir-field-bg is-player" style={{ backgroundImage: `url(${assetBase}${config.background})` }} />
            {!singleDuel && <div className="tir-field-bg is-opponent" style={{ backgroundImage: `url(${assetBase}${config.opponentBackground ?? config.background})` }} />}
          </>
        )}
        {state.mode === 'duel' && (
          <div className="tir-comic-strip" aria-hidden="true">
            <div className="tir-comic-panel is-player"><span>{playerLabel}</span></div>
            {!singleDuel && <div className="tir-comic-panel is-opponent"><span>{opponentLabel}</span></div>}
          </div>
        )}
        {previewEnd && (
          <svg className="tir-preview" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d={arcPreviewPath({ x: playerBowX, y: playerBowY }, previewEnd)} />
            <circle cx={previewEnd.x * 100} cy={previewEnd.y * 100} r="0.7" />
          </svg>
        )}
        {canShoot && (
          <>
            <div className={`tir-reticle${drawing ? ' is-drawing' : ''}`} style={{ left: `${reticleX * 100}%`, top: `${reticleY * 100}%` }} />
          </>
        )}
        {state.mode !== 'hunt' && (
          <div
            className="tir-target-placement"
            style={{ left: `${playerTarget.x * 100}%`, top: `${playerTarget.y * 100}%`, width: `${playerTarget.radius * 200}%`, transform: `translate(-50%, -50%) scale(${targetScale})` }}
          >
            <TargetMark
              radius={playerTarget.radius}
              centerRadius={playerTarget.centerRadius}
              label={state.mode === 'duel' ? undefined : label('target', 'ЦЕЛЬ')}
              asset={playerTarget.asset}
              seed={1}
              assetBase={assetBase}
            />
          </div>
        )}
        {state.mode === 'hunt' && hunt && (
          <div
            className={`tir-hunt-target${hunt.phase === 'dead' ? ' is-dead' : ''}`}
            style={{
              left: `${huntX * 100}%`,
              top: `${huntY * 100}%`,
              width: `${playerTarget.radius * 200 * huntScale}%`,
              transform: `translate(-50%, -50%) scale(${targetScale})`,
            }}
          >
            {huntFrame ? (
              <img src={`${assetBase}${huntFrame}`} alt="" draggable={false} />
            ) : (
              <TargetMark
                radius={playerTarget.radius}
                centerRadius={playerTarget.centerRadius}
                label={label('target', 'ЦЕЛЬ')}
                asset={playerTarget.asset}
                seed={1}
                assetBase={assetBase}
              />
            )}
          </div>
        )}
        {state.mode === 'duel' && !singleDuel && (
          <div
            className="tir-target-placement"
            style={{ left: `${opponentTarget.x * 100}%`, top: `${opponentTarget.y * 100}%`, width: `${opponentTarget.radius * 200}%` }}
          >
            <TargetMark
              radius={opponentTarget.radius}
              centerRadius={opponentTarget.centerRadius}
              asset={opponentTarget.asset}
              seed={2}
              assetBase={assetBase}
            />
          </div>
        )}

        {stuckArrows.filter((arrow) => !singleDuel || arrow.side === 'player').map((arrow) => (
          <div
            key={arrow.id}
            className={`tir-stuck-arrow is-${arrow.side}${config.bow?.arrow ? ' has-image' : ''}`}
            style={{ left: `${arrow.x * 100}%`, top: `${arrow.y * 100}%`, transform: `translate(-50%, -50%) rotate(${arrow.angle + arrowAngleOffset}deg) scale(0.25)` }}
          >
            {config.bow?.arrow ? <img src={`${assetBase}${config.bow.arrow}`} alt="" draggable={false} /> : null}
          </div>
        ))}
        {state.phase === 'aim' && (state.mode !== 'hunt' || hunt?.phase === 'approach') && (
          <>
            <div
              className={`tir-nocked-arrow${config.bow?.arrow ? ' has-image' : ''}`}
              style={{ left: `${playerBowX * 100}%`, top: `${playerBowY * 100}%`, transform: `translate(-50%, -50%) rotate(${nockedArrowAngle}deg)` }}
            >
              {config.bow?.arrow && <img src={`${assetBase}${config.bow.arrow}`} alt="" draggable={false} />}
            </div>
            {state.mode === 'duel' && !singleDuel && (
              <div
                className={`tir-nocked-arrow is-opponent${config.bow?.arrow ? ' has-image' : ''}`}
                style={{ left: `${opponentStart.x * 100}%`, top: `${opponentStart.y * 100}%`, transform: `translate(-50%, -50%) rotate(${nockedArrowAngle}deg)` }}
              >
                {config.bow?.arrow && <img src={`${assetBase}${config.bow.arrow}`} alt="" draggable={false} />}
              </div>
            )}
          </>
        )}
        {flying && lastShot && (
          <>
            <div className={`tir-arrow is-player${config.bow?.arrow ? ' has-image' : ''}`} style={{ left: `${playerArrow.x * 100}%`, top: `${playerArrow.y * 100}%`, transform: `translate(-50%, -50%) rotate(${playerArrow.angle + arrowAngleOffset}deg) scale(${arrowFlightScale})` }}>
              {config.bow?.arrow && <img src={`${assetBase}${config.bow.arrow}`} alt="" draggable={false} />}
            </div>
            {state.mode === 'duel' && !singleDuel && (
              <div className={`tir-arrow is-opponent${lastShot.opponentHit ? ' is-hit' : ''}${config.bow?.arrow ? ' has-image' : ''}`} style={{ left: `${opponentArrow.x * 100}%`, top: `${opponentArrow.y * 100}%`, transform: `translate(-50%, -50%) rotate(${opponentArrow.angle + arrowAngleOffset}deg) scale(${arrowFlightScale})` }}>
                {config.bow?.arrow && <img src={`${assetBase}${config.bow.arrow}`} alt="" draggable={false} />}
              </div>
            )}
          </>
        )}

        <div className={`tir-bow-wrap${bowFrame ? ' has-image' : ''}${drawing ? ' is-drawing' : ''}${drawing && charge >= 0.95 ? ' is-full-draw' : ''}`} style={{ left: `${playerBowX * 100}%`, top: `${playerBowY * 100}%`, transform: `translate(-50%, -50%) ${bowFrame ? '' : 'rotate(90deg) '}scale(${config.bow?.scale ?? 1.18})` }}>
          {bowFrame ? (
            <img className="tir-bow-image" src={`${assetBase}${bowFrame}`} alt="" draggable={false} />
          ) : (
            <BowVector />
          )}
        </div>
        {state.mode === 'duel' && !singleDuel && (
          <div className={`tir-bow-wrap is-opponent${bowFrame ? ' has-image' : ''}`} style={{ left: `${opponentStart.x * 100}%`, top: `${opponentStart.y * 100}%`, transform: `translate(-50%, -50%) ${bowFrame ? '' : 'rotate(90deg) '}scale(${config.bow?.scale ?? 1.18})` }}>
            {bowFrame ? (
              <img className="tir-bow-image" src={`${assetBase}${bowFrame}`} alt="" draggable={false} />
            ) : (
              <BowVector />
            )}
          </div>
        )}

        {comicBursts.filter((burst) => !singleDuel || burst.side === 'player').map((burst) => (
          <div
            key={burst.id}
            className={`tir-comic-burst-wrap is-${burst.side}`}
            style={{ left: `${burst.x * 100}%`, top: `${burst.y * 100}%` }}
          >
            <BrawlComicBurst text={burst.text} kind={burst.kind} />
          </div>
        ))}
        {state.mode === 'hunt' && hunt?.phase === 'attack' && <div className="tir-hint">ПУПОК ДОБЕЖАЛ…</div>}
        {state.mode === 'hunt' && hunt?.phase === 'retreat' && <div className="tir-hint">ПУПОК УБЕГАЕТ…</div>}
        {state.phase === 'aim' && (state.mode !== 'hunt' || hunt?.phase === 'approach') && (
          <div className="tir-hint">{state.mode === 'hunt' ? 'СТРЕЛЯЙ, ПОКА ПУПОК БЕЖИТ' : `ЗАЖМИ И УДЕРЖИВАЙ — НАТЯНИ ЛУК · ОТПУСТИ — ВЫСТРЕЛ${state.mode === 'duel' ? ' · ОБА СТРЕЛЯЮТ ОДНОВРЕМЕННО' : ''}`}</div>
        )}
        {flying && <div className="tir-hint">СТРЕЛА В ПОЛЁТЕ…</div>}
      </div>

      <div className="tir-log-panel">
        <div className="tir-log-strip" ref={logRef}>
          {state.log.map((line, index) => <p key={`${line}-${index}`}>{line}</p>)}
        </div>
      </div>

      {finished && (
        <div className="tir-finish">
          <div className="battle-kicker">{label('kicker', state.mode === 'duel' ? 'ТИР · СОСТЯЗАНИЕ' : 'ТИР')}</div>
          <h2>{state.winner === 'player' ? label('win', 'ПОБЕДА') : label('lose', 'ПОРАЖЕНИЕ')}</h2>
          <p>
            {state.mode === 'duel'
              ? `${playerLabel} ${state.playerScore} : ${state.opponentScore} ${opponentLabel}`
              : state.mode === 'hunt'
                ? `Пупок повержен после ${state.playerScore} попаданий`
                : `Попаданий: ${state.playerScore} · осталось стрел: ${state.attemptsLeft ?? 0}`}
          </p>
          <div className="zombie-arcade-buttons">
            <button type="button" className="duel-button is-green" onClick={() => onAction('continue')}>ПРОДОЛЖИТЬ</button>
            <button type="button" className="duel-button is-ghost" onClick={() => onAction('restart')}>СЫГРАТЬ ЕЩЁ</button>
          </div>
        </div>
      )}
    </div>
  );
}
