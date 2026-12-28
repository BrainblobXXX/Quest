'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { audio } from '@/lib/audio';

const assetCache = new Map<string, SpriteAsset>();

type SpriteAsset = {
  states?: Record<string, string | string[]>;
  animations?: Record<string, string[]>;
  frames?: { file: string; state?: string }[];
};

function normalize(asset: SpriteAsset, state: string, assetPath: string, assetBase: string, assetVersion?: string): string[] {
  const baseDir = assetPath.slice(0, assetPath.lastIndexOf('/') + 1);
  const versioned = (url: string) => {
    if (!assetVersion) return url;
    const separator = url.includes('?') ? '&' : '?';
    return `${url}${separator}v=${encodeURIComponent(assetVersion)}`;
  };
  const absolute = (path: string) => versioned(/^(https?:|data:|\/)/.test(path) ? path : `${assetBase}${path.replace(/^\//, '')}`);
  const relative = (path: string) => versioned(/^(https?:|data:|\/|assets\/)/.test(path) ? absolute(path) : `${assetBase}${baseDir}${path}`);

  if (asset.animations?.[state]?.length) return asset.animations[state].map(relative);
  const stateValue = asset.states?.[state];
  if (typeof stateValue === 'string') return [absolute(stateValue)];
  if (Array.isArray(stateValue)) return stateValue.map(absolute);
  if (asset.frames?.length) {
    const files = asset.frames
      .filter((frame) => {
        if (frame.state) {
          return frame.state === state || (state === 'passive' && frame.state === 'static');
        }
        const id = frame.file.toLowerCase();
        if (state === 'attack') return /attack/.test(id);
        if (state === 'death') return /die|death/.test(id);
        return /static|passive/.test(id);
      })
      .map((frame) => absolute(frame.file));
    if (files.length) return files;
  }
  return [];
}

function frameWeights(state: string, count: number): number[] {
  if (count <= 1) return [1];
  if (state === 'passive') {
    return Array.from({ length: count }, (_, index) => {
      const t = Math.abs((index / (count - 1)) * 2 - 1);
      return 0.8 + 0.4 * t;
    });
  }
  const range = state === 'attack'
    ? [1.4, 0.45]
    : state === 'death'
      ? [1.4, 0.5]
      : state === 'block' || state === 'hurt'
        ? [0.55, 1.5]
        : [1, 1];
  return Array.from({ length: count }, (_, index) => (
    count === 1 ? 1 : range[0] + ((range[1] - range[0]) * index) / (count - 1)
  ));
}

function stableSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function SpriteView({
  asset,
  frames: directFrames,
  state = 'passive',
  assetBase = '',
  label,
  fps = 7,
  loop = true,
  durationMs,
  animate = true,
  sound,
  assetVersion,
  mirror = false,
  crossfadeMs = 0,
  desync = false,
  desyncKey,
  loopPauseMs = 0,
  children,
}: {
  asset?: string;
  frames?: readonly string[];
  state?: string;
  assetBase?: string;
  label?: string;
  fps?: number;
  loop?: boolean;
  durationMs?: number;
  animate?: boolean;
  sound?: string;
  assetVersion?: string;
  mirror?: boolean;
  crossfadeMs?: number;
  /** Разнести фазу одинаковых loop-анимаций между экземплярами. */
  desync?: boolean;
  /** Уникальный ключ экземпляра для desync (если label не задан). */
  desyncKey?: string;
  /** Пауза перед следующим проходом loop-анимации, мс. */
  loopPauseMs?: number;
  children?: ReactNode;
}) {
  const [frames, setFrames] = useState<string[]>([]);
  const [frame, setFrame] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loadedKey, setLoadedKey] = useState('');
  const [fade, setFade] = useState<{ from: string; key: number } | null>(null);
  const lastFrameRef = useRef<string | null>(null);
  const fadeIdRef = useRef(0);
  const playedSoundRef = useRef('');

  useEffect(() => {
    let cancelled = false;
    const join = (path: string) => {
      const raw = /^(https?:|data:|\/)/.test(path)
        ? path
        : (() => {
            const clean = path.replace(/^\//, '');
            if (/\/assets\/$/.test(assetBase) && clean.startsWith('assets/')) return `${assetBase}${clean.slice('assets/'.length)}`;
            return `${assetBase}${clean}`;
          })();
      if (!assetVersion) return raw;
      const separator = raw.includes('?') ? '&' : '?';
      return `${raw}${separator}v=${encodeURIComponent(assetVersion)}`;
    };
    if (directFrames?.length) {
      setFrames(directFrames.map(join));
      setFrame(0);
      return () => { cancelled = true; };
    }
    if (!asset) {
      setFailed(true);
      return () => { cancelled = true; };
    }
    const source = asset;
    const url = join(source);
    setFailed(false);
    setFrames([]);
    setFrame(0);
    const apply = (json: SpriteAsset) => {
      if (cancelled) return;
      const next = normalize(json, state, source, assetBase, assetVersion);
      if (!next.length) throw new Error('no frames');
      setFrames(next);
      setFrame(0);
      setLoadedKey(`${source}:${state}`);
      // прогреваем остальные состояния, чтобы attack/death не мигали пустотой
      const states = new Set<string>(['passive', 'attack', 'death']);
      for (const group of [json.animations, json.states]) {
        if (group) for (const key of Object.keys(group)) states.add(key);
      }
      for (const s of states) {
        for (const frameSrc of normalize(json, s, source, assetBase, assetVersion)) {
          const img = new Image();
          img.src = frameSrc;
        }
      }
    };
    const cached = assetCache.get(url);
    if (cached) {
      try { apply(cached); } catch { setFailed(true); }
      return () => { cancelled = true; };
    }
    fetch(url, { cache: 'force-cache' })
      .then((response) => response.ok ? response.json() : Promise.reject(new Error(String(response.status))))
      .then((json) => {
        assetCache.set(url, json as SpriteAsset);
        apply(json as SpriteAsset);
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [asset, assetBase, assetVersion, state, directFrames]);

  useEffect(() => {
    if (!sound || frames.length === 0) return;
    const key = `${sound}:${frames.join('|')}`;
    if (playedSoundRef.current === key) return;
    playedSoundRef.current = key;
    audio.sfx(/^(https?:|data:|\/)/.test(sound) ? sound : `${assetBase}${sound.replace(/^\//, '')}`, 0.8);
  }, [sound, frames, assetBase]);

  useEffect(() => {
    if (frames.length <= 1 || !animate) {
      if (!animate) setFrame(0);
      return;
    }
    const count = frames.length;
    const total = loop
      ? (count * 1000) / Math.max(1, fps)
      : (durationMs ?? (count * 1000) / Math.max(1, fps));
    const weights = crossfadeMs > 0 ? frameWeights(state, count) : Array.from({ length: count }, () => 1);
    const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
    const delayFor = (index: number) => Math.max(30, (total * weights[index]) / weightSum);
    const seed = desync ? stableSeed(desyncKey ?? label ?? asset ?? 'sprite') : 0;
    const startIndex = desync && loop ? seed % count : 0;
    setFrame(startIndex);
    let current = startIndex;
    let timer: number | null = null;
    let cancelled = false;
    let first = true;
    const schedule = () => {
      const base = delayFor(current);
      const pause = loop && loopPauseMs > 0 && current === count - 1
        ? loopPauseMs * (0.8 + Math.random() * 0.4)
        : 0;
      const jitter = first && desync && loop ? seed % 700 : 0;
      first = false;
      timer = window.setTimeout(() => {
        if (cancelled) return;
        if (!loop && current >= count - 1) return;
        current = loop ? (current + 1) % count : current + 1;
        setFrame(current);
        if (!loop && current >= count - 1) return;
        schedule();
      }, base + pause + jitter);
    };
    schedule();
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [frames, fps, loop, durationMs, animate, crossfadeMs, state, desync, desyncKey, loopPauseMs, label, asset]);

  useIsomorphicLayoutEffect(() => {
    const current = frames[frame] ?? null;
    const previous = lastFrameRef.current;
    lastFrameRef.current = current;
    if (!current || !animate || crossfadeMs <= 0 || !previous || previous === current) {
      setFade(null);
      return;
    }
    fadeIdRef.current += 1;
    setFade({ from: previous, key: fadeIdRef.current });
    const timer = window.setTimeout(() => setFade(null), crossfadeMs + 40);
    return () => window.clearTimeout(timer);
  }, [frame, frames, animate, crossfadeMs]);

  if (failed) return null;
  if (!frames.length) return <div className="core-sprite-loading">ЗАГРУЗКА…</div>;
  const frameStyle = mirror ? { transform: 'scaleX(-1)' } : undefined;
  const useCrossfade = crossfadeMs > 0 && frames.length > 1 && animate;
  return (
    <figure className="core-sprite" aria-label={label} data-state={loadedKey}>
      {useCrossfade ? (
        <span className="core-sprite-frame-stack">
          {fade && (
            <img
              className="core-sprite-frame is-previous"
              src={fade.from}
              alt=""
              draggable={false}
              style={{ ...frameStyle, animationDuration: `${crossfadeMs}ms` }}
            />
          )}
          <img
            className={`core-sprite-frame is-current${fade ? ' is-crossfading' : ''}`}
            key={`${loadedKey}:${frame}:${fade?.key ?? 0}`}
            src={frames[frame]}
            alt=""
            draggable={false}
            style={{ ...frameStyle, ...(fade ? { animationDuration: `${crossfadeMs}ms` } : {}) }}
          />
        </span>
      ) : (
        <img src={frames[frame]} alt="" draggable={false} style={frameStyle} />
      )}
      {children}
      {label && <figcaption>{label}</figcaption>}
    </figure>
  );
}

/** Прогреть JSON и кадры спрайта до первого боя. */
export async function preloadSprite(asset: string, assetBase = ''): Promise<void> {
  const url = /^(https?:|data:|\/)/.test(asset) ? asset : `${assetBase}${asset.replace(/^\//, '')}`;
  try {
    const json = (await (await fetch(url, { cache: 'force-cache' })).json()) as SpriteAsset;
    assetCache.set(url, json);
    const baseDir = asset.slice(0, asset.lastIndexOf('/') + 1);
    const absolute = (path: string) => /^(https?:|data:|\/)/.test(path)
      ? path
      : `${assetBase}${path.replace(/^\//, '')}`;
    const relative = (path: string) => /^(https?:|data:|\/|assets\/)/.test(path)
      ? absolute(path)
      : `${assetBase}${baseDir}${path}`;
    const sources = new Set<string>();

    // animations в JSON обычно содержат имена кадров относительно каталога ассета.
    for (const value of Object.values(json.animations ?? {})) {
      for (const path of (Array.isArray(value) ? value : [value])) sources.add(relative(path));
    }
    // states и frames обычно уже содержат полный путь внутри пакета.
    for (const value of Object.values(json.states ?? {})) {
      for (const path of (Array.isArray(value) ? value : [value])) sources.add(absolute(path));
    }
    for (const frame of json.frames ?? []) sources.add(absolute(frame.file));

    for (const source of sources) {
      const image = new Image();
      image.src = source;
    }
  } catch {
    // предзагрузка не должна ломать игру
  }
}
