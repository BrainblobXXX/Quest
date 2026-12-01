'use client';

import { useEffect, useRef, useState } from 'react';
import type { CoreResolutionNode } from '@/lib/core';
import { loadResolutionSkin, type AnimationClip, type ResolutionAnimationSkin } from '@/lib/animations/skin';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function ResolutionView({
  node,
  assetBase = '',
  onDone,
}: {
  node: CoreResolutionNode;
  assetBase?: string;
  onDone: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const [skin, setSkin] = useState<ResolutionAnimationSkin | null>(null);
  const [spritesheetUrl, setSpritesheetUrl] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useEffect(() => {
    if (!node.skin || prefersReducedMotion()) return;
    let cancelled = false;
    loadResolutionSkin(assetBase, node.skin)
      .then((loaded) => {
        if (cancelled) return;
        const image = new Image();
        image.onload = () => {
          if (cancelled) return;
          setSkin(loaded.skin);
          setSpritesheetUrl(loaded.spritesheetUrl);
          setReady(true);
        };
        image.onerror = () => { if (!cancelled) setFailed(true); };
        image.src = loaded.spritesheetUrl;
        setSkin(loaded.skin);
        setSpritesheetUrl(loaded.spritesheetUrl);
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [assetBase, node.skin]);

  if (!node.skin || failed || prefersReducedMotion()) {
    return <ProbabilityBar node={node} onDone={onDone} />;
  }

  if (!ready || !skin || !spritesheetUrl) {
    return <div className="resolution-loading">АНИМАЦИЯ…</div>;
  }

  return (
    <SpriteResolution
      node={node}
      skin={skin}
      spritesheetUrl={spritesheetUrl}
      onDone={() => doneRef.current()}
    />
  );
}

function resultPosition(node: CoreResolutionNode): number {
  const chance = Math.max(0, Math.min(1, node.chance));
  if (node.result === 'success') return 50;
  const edge = (1 - chance) * 50;
  return edge > 0 ? (node.id.length % 2 === 0 ? edge / 1.6 : 100 - edge / 1.6) : 50;
}

const SWEEP_MS = 1000;
const HOLD_MS = 700;

function ProbabilityBar({ node, onDone }: { node: CoreResolutionNode; onDone: () => void }) {
  const [position, setPosition] = useState(0);
  const [done, setDone] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const barRef = useRef<HTMLDivElement>(null);
  const chance = Math.max(0, Math.min(1, node.chance));
  const target = resultPosition(node);
  const successWidth = chance * 100;
  const successLeft = (100 - successWidth) / 2;
  const [lines, setLines] = useState<string[]>([
    `${node.label}: ШАНС ${Math.round(chance * 100)}%`,
  ]);

  useEffect(() => {
    barRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    if (prefersReducedMotion()) {
      setPosition(target);
      setDone(true);
      setLines((current) => [...current, `РЕЗУЛЬТАТ: ${node.result === 'success' ? 'УСПЕХ' : 'ПРОВАЛ'}`]);
      const hold = window.setTimeout(() => doneRef.current(), 450);
      return () => window.clearTimeout(hold);
    }

    let frame = 0;
    let hold = 0;
    let finished = false;
    const started = performance.now();
    // Последний отрезок заканчивается ровно в target: без скачка в конце.
    const segments: Array<[number, number]> = [
      [0, 100],
      [100, 0],
      [0, 100],
      [100, target],
    ];
    const segmentDuration = SWEEP_MS / segments.length;
    const finish = () => {
      if (finished) return;
      finished = true;
      setPosition(target);
      setDone(true);
      setLines((current) => current.some((line) => line.startsWith('РЕЗУЛЬТАТ:'))
        ? current
        : [...current, `РЕЗУЛЬТАТ: ${node.result === 'success' ? 'УСПЕХ' : 'ПРОВАЛ'}`]);
      // финальный кадр держим, но затем гарантированно отпускаем управление
      hold = window.setTimeout(() => doneRef.current(), HOLD_MS);
    };
    const tick = (now: number) => {
      const elapsed = now - started;
      if (elapsed < SWEEP_MS) {
        const segmentIndex = Math.min(segments.length - 1, Math.floor(elapsed / segmentDuration));
        const local = Math.min(1, Math.max(0, (elapsed - segmentIndex * segmentDuration) / segmentDuration));
        const segment = segments[segmentIndex] ?? [0, target];
        const from = segment[0];
        const to = segment[1];
        setPosition(from + (to - from) * local);
        frame = window.requestAnimationFrame(tick);
        return;
      }
      finish();
    };
    setPosition(0);
    frame = window.requestAnimationFrame(tick);
    // страховка на случай, если браузер остановил rAF
    const safety = window.setTimeout(finish, SWEEP_MS + 250);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(safety);
      window.clearTimeout(hold);
    };
  }, [target]);

  return (
    <div ref={barRef} className={`resolution-bar ${done ? 'is-done' : ''}`}>
      <div className="resolution-bar-head">
        <span>{node.label}</span>
        {node.showOdds && <span className="resolution-bar-odds">{Math.round(chance * 100)}%</span>}
      </div>
      <div className="resolution-log" aria-live="polite">
        {lines.map((line, index) => (
          <div key={`${line}-${index}`} className={index === lines.length - 1 ? 'is-last' : ''}>
            &gt; {line}
          </div>
        ))}
      </div>
      <div className="resolution-bar-track" aria-hidden="true">
        <div className="resolution-bar-success" style={{ left: `${successLeft}%`, width: `${successWidth}%` }} />
        <div className="resolution-track-ticks" />
        <div className="resolution-bar-center" />
        <div className="resolution-bar-marker" style={{ left: `${position}%` }} />
      </div>
      <div className="resolution-bar-scale">
        <span>0</span><span>50</span><span>100</span>
      </div>
      <div className={`resolution-bar-result ${done ? node.result : ''}`}>
        {done ? (node.result === 'success' ? 'УСПЕХ' : 'ПРОВАЛ') : '…'}
      </div>
    </div>
  );
}

function SpriteResolution({
  node,
  skin,
  spritesheetUrl,
  onDone,
}: {
  node: CoreResolutionNode;
  skin: ResolutionAnimationSkin;
  spritesheetUrl: string;
  onDone: () => void;
}) {
  const [clipName, setClipName] = useState(
    node.clip ?? skin.resolution?.[node.result] ?? node.result,
  );
  const [frame, setFrame] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const spriteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    spriteRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, []);

  useEffect(() => {
    let clip: AnimationClip | undefined = skin.clips[clipName];
    if (!clip) {
      doneRef.current();
      return;
    }
    if (prefersReducedMotion()) {
      setFrame(clip.frames[clip.frames.length - 1] ?? 0);
      doneRef.current();
      return;
    }
    let index = 0;
    const fps = Math.max(1, clip.fps ?? 10);
    const timer = window.setInterval(() => {
      index += 1;
      if (index < clip!.frames.length) {
        setFrame(clip!.frames[index]);
        return;
      }
      if (clip!.next && skin.clips[clip!.next]) {
        clip = skin.clips[clip!.next];
        index = 0;
        setClipName(clip!.next!);
        setFrame(clip!.frames[0]);
        return;
      }
      window.clearInterval(timer);
      if (clip!.loop) {
        index = 0;
        setFrame(clip!.frames[0]);
      } else {
        doneRef.current();
      }
    }, 1000 / fps);
    setFrame(clip.frames[0]);
    return () => window.clearInterval(timer);
  }, [clipName, node.result, skin]);

  const clip = skin.clips[clipName] ?? Object.values(skin.clips)[0];
  const columns = skin.frame.columns;
  const column = frame % columns;
  const row = Math.floor(frame / columns);
  const sheetWidth = columns * skin.frame.width;
  const sheetHeight = Math.ceil((skin.frame.count ?? columns * 2) / columns) * skin.frame.height;

  return (
    <div ref={spriteRef} className="resolution-sprite">
      <div className="resolution-sprite-title">{node.label}</div>
      <div
        className="resolution-sprite-frame"
        style={{
          width: skin.frame.width,
          height: skin.frame.height,
          backgroundImage: `url(${spritesheetUrl})`,
          backgroundSize: `${sheetWidth}px ${sheetHeight}px`,
          backgroundPosition: `-${column * skin.frame.width}px -${row * skin.frame.height}px`,
        }}
        role="img"
        aria-label={`${node.label}: ${node.result === 'success' ? 'успех' : 'провал'}`}
      />
      <div className="resolution-sprite-result">{node.result === 'success' ? 'УСПЕХ' : 'ПРОВАЛ'}</div>
      <span hidden>{clip.frames.length}</span>
    </div>
  );
}
