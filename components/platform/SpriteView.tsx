'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { audio } from '@/lib/audio';

const assetCache = new Map<string, SpriteAsset>();

type SpriteAsset = {
  states?: Record<string, string | string[]>;
  animations?: Record<string, string[]>;
  frames?: { file: string; state?: string }[];
};

function normalize(asset: SpriteAsset, state: string, assetPath: string, assetBase: string): string[] {
  const baseDir = assetPath.slice(0, assetPath.lastIndexOf('/') + 1);
  const absolute = (path: string) => /^(https?:|data:|\/)/.test(path) ? path : `${assetBase}${path.replace(/^\//, '')}`;
  const relative = (path: string) => /^(https?:|data:|\/|assets\/)/.test(path) ? absolute(path) : `${assetBase}${baseDir}${path}`;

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
  mirror = false,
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
  mirror?: boolean;
  children?: ReactNode;
}) {
  const [frames, setFrames] = useState<string[]>([]);
  const [frame, setFrame] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loadedKey, setLoadedKey] = useState('');
  const playedSoundRef = useRef('');

  useEffect(() => {
    let cancelled = false;
    const join = (path: string) => {
      if (/^(https?:|data:|\/)/.test(path)) return path;
      const clean = path.replace(/^\//, '');
      if (/\/assets\/$/.test(assetBase) && clean.startsWith('assets/')) return `${assetBase}${clean.slice('assets/'.length)}`;
      return `${assetBase}${clean}`;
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
      const next = normalize(json, state, source, assetBase);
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
        for (const frameSrc of normalize(json, s, source, assetBase)) {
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
  }, [asset, assetBase, state, directFrames]);

  useEffect(() => {
    if (!sound || frames.length === 0) return;
    const key = `${sound}:${frames.join('|')}`;
    if (playedSoundRef.current === key) return;
    playedSoundRef.current = key;
    audio.sfx(/^(https?:|data:|\/)/.test(sound) ? sound : `${assetBase}${sound.replace(/^\//, '')}`, 0.8);
  }, [sound, frames, assetBase]);

  useEffect(() => {
    if (frames.length <= 1 || !animate) return;
    if (!animate) setFrame(0);
    setFrame(0);
    if (!loop) {
      let frame = 0;
      const timer = window.setInterval(() => {
        frame += 1;
        if (frame >= frames.length) {
          window.clearInterval(timer);
          setFrame(frames.length - 1);
          return;
        }
        setFrame(frame);
      }, durationMs ? Math.max(80, durationMs / frames.length) : 1000 / fps);
      return () => window.clearInterval(timer);
    }
    const timer = window.setInterval(() => setFrame((value) => (value + 1) % frames.length), 1000 / fps);
    return () => window.clearInterval(timer);
  }, [frames, fps, loop, durationMs, animate]);

  if (failed) return null;
  if (!frames.length) return <div className="core-sprite-loading">ЗАГРУЗКА…</div>;
  return (
    <figure className="core-sprite" aria-label={label} data-state={loadedKey}>
      <img src={frames[frame]} alt="" draggable={false} style={mirror ? { transform: 'scaleX(-1)' } : undefined} />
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
