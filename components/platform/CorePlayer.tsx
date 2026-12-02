'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  choices,
  currentScene,
  createSession,
  dispatch,
  AsyncActivityRuntime,
  type CoreSession,
  type CoreStory,
} from '@/lib/core';
import type { CoreViewModel, PluginRegistry } from '@/lib/core';
import type { SandboxPermission } from '@/lib/sandbox/protocol';
import { SandboxWorkerDriver } from '@/lib/sandbox/driver';
import { CoreView } from './CoreView';
import { SceneRoll } from './SceneRoll';
import { MapView } from './MapView';

export type PresentationMode = 'classic' | 'visual-novel' | 'combat-vs' | 'map';

function initials(name: string): string {
  return name.trim().slice(0, 1).toUpperCase() || '?';
}

export function CorePlayer({
  story,
  registry,
  presentation = 'classic',
  assetBase = '',
  onRestartPackage,
}: {
  story: CoreStory;
  registry: PluginRegistry;
  presentation?: PresentationMode;
  assetBase?: string;
  onRestartPackage?: () => void;
}) {
  const [session, setSession] = useState<CoreSession>(() => createSession(story, undefined, registry));
  const scene = currentScene(session);
  const options = choices(session);
  const activity = session.state.activity;
  const plugin = activity ? registry.get(activity.pluginId) : undefined;
  const [asyncView, setAsyncView] = useState<CoreViewModel | null>(null);
  const [asyncError, setAsyncError] = useState<string | null>(null);
  const runtimeRef = useRef<AsyncActivityRuntime | null>(null);
  const scrollRef = useRef<HTMLElement | null>(null);

  const view = useMemo(
    () => (activity?.sandbox
      ? asyncView
      : plugin?.view && activity
        ? plugin.view(activity.state)
        : null),
    [plugin, activity, asyncView],
  );

  useEffect(() => () => {
    runtimeRef.current?.dispose();
    runtimeRef.current = null;
  }, []);

  const hasResolution = Boolean(view?.body.some((node) => node.type === 'resolution'));
  useEffect(() => {
    if (!hasResolution) return;
    const frame = window.requestAnimationFrame(() => {
      scrollRef.current?.querySelector('.resolution-wheel, .resolution-sprite')
        ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hasResolution, activity?.id]);

  const sendActivity = async (type: string) => {
    if (!activity?.sandbox) {
      setSession((current) => dispatch(current, { type: 'activity.event', event: { type } }));
      return;
    }
    const runtime = runtimeRef.current;
    if (!runtime) return;
    try {
      const result = await runtime.event(session.state, { type });
      setSession((current) => ({
        ...current,
        state: result.state,
        events: [...current.events, ...result.events],
      }));
      setAsyncView((result.view as CoreViewModel | undefined) ?? null);
      if (!result.state.activity) {
        runtime.dispose();
        runtimeRef.current = null;
      }
    } catch (error) {
      setAsyncError(error instanceof Error ? error.message : String(error));
    }
  };

  const startSandbox = async () => {
    const ref = scene.activity;
    if (!ref?.sandbox) return;
    runtimeRef.current?.dispose();
    setAsyncError(null);
    const permissions = (ref.sandbox.permissions ?? []) as SandboxPermission[];
    const runtime = new AsyncActivityRuntime(story, new SandboxWorkerDriver(permissions));
    try {
      const result = await runtime.start(session.state);
      runtimeRef.current = runtime;
      setSession((current) => ({
        ...current,
        state: result.state,
        events: [...current.events, ...result.events],
      }));
      setAsyncView((result.view as CoreViewModel | undefined) ?? null);
    } catch (error) {
      runtime.dispose();
      setAsyncError(error instanceof Error ? error.message : String(error));
    }
  };

  const assetUrl = (path: string) => (/^(?:https?:|data:|\/)/.test(path) ? path : `${assetBase}${path.replace(/^\//, '')}`);
  const background = scene.background ?? scene.image;
  const speaker = scene.speaker ?? scene.title;

  return (
    <section className={`core-player core-player-${presentation}`} ref={scrollRef}>
      <header className="core-player-head">
        <div>
          <div className="core-kicker">STUDIO / {story.id} / {presentation}</div>
          <h2>{scene.title}</h2>
        </div>
        <div className="core-player-stats">
          {Object.entries(session.state.player.counters).map(([id, value]) => (
            <span key={id}>{id}: {value}</span>
          ))}
          <span>
            items: {Object.entries(session.state.player.items)
              .filter(([, item]) => item.count > 0)
              .map(([id, item]) => `${story.items?.[id]?.title ?? id} ${item.count}`)
              .join(', ') || '—'}
          </span>
        </div>
      </header>

      {presentation === 'map' ? (
        <MapView
          map={story.map}
          currentScene={scene.id}
          assetBase={assetBase}
          onTravel={(target) => setSession((current) => dispatch(current, { type: 'goto', scene: target }))}
        />
      ) : presentation === 'visual-novel' ? (
        <div className="vn-stage">
          <div
            className="vn-backdrop"
            style={background ? { backgroundImage: `url(${assetUrl(background)})` } : undefined}
            aria-hidden="true"
          />
          <div className="vn-speaker-side">
            {scene.portrait ? (
              <img className="vn-portrait" src={assetUrl(scene.portrait)} alt={speaker} draggable={false} />
            ) : (
              <div className="vn-silhouette" aria-hidden="true">
                <span>{initials(speaker)}</span>
              </div>
            )}
            {scene.expression && <span className="vn-expression">{scene.expression}</span>}
          </div>
          <div className="vn-dialogue">
            <div className="vn-speaker">{speaker}</div>
            <p>{scene.text}</p>
          </div>
        </div>
      ) : (
        <>
          {scene.image && <img className="core-scene-image" src={assetUrl(scene.image)} alt={scene.title} draggable={false} />}
          <p className="core-scene-text">{scene.text}</p>
        </>
      )}

      {activity && view ? (
        <CoreView model={view} onAction={(action) => void sendActivity(action)} assetBase={assetBase} />
      ) : activity ? (
        <div className="core-activity-fallback">
          Активность <b>{activity.pluginId}</b> не имеет ViewModel.
        </div>
      ) : scene.activity ? (
        <button
          type="button"
          className="core-primary"
          onClick={() => {
            if (scene.activity?.sandbox) void startSandbox();
            else setSession((current) => dispatch(current, { type: 'activity.start' }));
          }}
        >
          НАЧАТЬ: {scene.activity.type.toUpperCase()}
        </button>
      ) : scene.roll ? (
        <div className="core-choices">
          <SceneRoll
            formula={scene.roll.formula}
            onRoll={(faces, total) => setSession((current) => dispatch(current, { type: 'roll', faces, total }))}
            label={`БРОСИТЬ ${scene.roll.formula.toUpperCase()}`}
            buttonClassName="core-choice"
          />
        </div>
      ) : options.length > 0 ? (
        <div className="core-choices">
          {options.map((choice) => (
            <button
              type="button"
              className="core-choice"
              key={choice.id}
              onClick={() => setSession((current) => dispatch(current, { type: 'choose', choiceId: choice.id }))}
            >
              {choice.label}
            </button>
          ))}
        </div>
      ) : session.state.status === 'active' && scene.ending ? (
        <button type="button" className="core-primary" onClick={() => setSession((current) => dispatch(current, { type: 'advance' }))}>
          ЗАВЕРШИТЬ
        </button>
      ) : session.state.status === 'active' ? (
        <button type="button" className="core-primary" onClick={() => setSession((current) => dispatch(current, { type: 'advance' }))}>
          ДАЛЕЕ
        </button>
      ) : (
        <div className="core-ending">
          <strong>{session.state.status === 'won' ? 'ПОБЕДА' : 'КОНЕЦ'}</strong>
          <button type="button" className="core-primary" onClick={() => setSession((current) => dispatch(current, { type: 'restart' }))}>
            НАЧАТЬ ЗАНОВО
          </button>
          {onRestartPackage && (
            <button type="button" className="core-secondary" onClick={onRestartPackage}>
              ВЕРНУТЬСЯ К РЕДАКТОРУ
            </button>
          )}
        </div>
      )}

      {asyncError && <div className="core-activity-fallback">{asyncError}</div>}

      <div className="core-log">
        {session.state.log.slice(-6).map((line, index) => <div key={`${line}-${index}`}>{line}</div>)}
      </div>
    </section>
  );
}
