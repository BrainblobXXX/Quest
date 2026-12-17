'use client';

import { useEffect, useState } from 'react';
import {
  FIGHTER_DISPLAY_SCALE,
  FIGHTER_FRAME_MS,
  FIGHTER_FRAMES,
  fighterFrameSrc,
  type FighterAction,
} from '@/lib/duel/config';
import type { FighterCharacter } from '@/lib/duel/types';


export function DuelFighterSprite({
  character,
  side,
  action = 'idle',
  actionKey = '',
  nick,
  assetBase,
}: {
  character: FighterCharacter;
  side: 'left' | 'right';
  action?: FighterAction;
  actionKey?: string | number;
  nick: string;
  assetBase: string;
}) {
  const counts = FIGHTER_FRAMES[character];
  const [mode, setMode] = useState<FighterAction>('idle');
  const [frame, setFrame] = useState(1);
  const [playing, setPlaying] = useState(false);
  const src = `${assetBase}${fighterFrameSrc(character, mode, frame)}`;

  useEffect(() => {
    if (!action || action === 'idle') {
      setMode('idle');
      setFrame(1);
      setPlaying(false);
      return;
    }
    setMode(action);
    setFrame(1);
    setPlaying(true);
    let current = 1;
    const total = counts[action];
    const timer = window.setInterval(() => {
      current += 1;
      if (current > total) {
        window.clearInterval(timer);
        if (action === 'die') setFrame(total);
        else {
          setMode('idle');
          setFrame(1);
        }
        setPlaying(false);
        return;
      }
      setFrame(current);
    }, FIGHTER_FRAME_MS[action]);
    return () => window.clearInterval(timer);
  }, [action, actionKey, counts]);

  useEffect(() => {
    if (mode !== 'idle') return;
    const timer = window.setInterval(() => setFrame((current) => (current % counts.idle) + 1), FIGHTER_FRAME_MS.idle);
    return () => window.clearInterval(timer);
  }, [mode, counts]);


  const glow = mode === 'attack'
    ? 'fighter-aura-green'
    : mode === 'block'
      ? 'fighter-aura-block'
      : mode === 'hurt' || (mode === 'die' && playing)
        ? 'fighter-aura-red'
        : '';

  return (
    <div
      className={`fighter-sprite-frame ${glow} ${mode === 'attack' || mode === 'block' || mode === 'hurt' || mode === 'die' ? 'is-motion' : ''}`}
      style={{
        transform: `${side === 'right' ? 'scaleX(-1) ' : ''}scale(${FIGHTER_DISPLAY_SCALE[character]})`,
        transformOrigin: 'bottom center',
      }}
    >
      <img
        src={src}
        alt={nick}
        draggable={false}
        aria-hidden="true"
        className="fighter-frame-current"
        style={{ imageRendering: 'pixelated' }}
      />
    </div>
  );
}
