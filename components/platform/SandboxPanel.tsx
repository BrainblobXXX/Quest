'use client';

import { useRef, useState } from 'react';
import type { CoreViewModel } from '@/lib/core';
import type { SandboxPermission, SandboxResult } from '@/lib/sandbox/protocol';
import { SandboxWorkerHost } from '@/lib/sandbox/workerHost';
import { CoreView } from './CoreView';

const DEMO_SOURCE = `module.exports = {
  manifest: {
    id: 'sandbox-demo',
    version: '0.1.0',
    apiVersion: '0.1',
    permissions: []
  },
  createState() {
    return { count: 0, submitted: false };
  },
  reduce(state, event) {
    if (event.type === 'tick') {
      return {
        state: { ...state, count: state.count + 1 },
        effects: [{ type: 'log', text: 'tick' }],
        status: 'active'
      };
    }
    if (event.type === 'submit') {
      return {
        state: { ...state, submitted: true },
        effects: [],
        status: 'completed',
        outcome: { count: state.count }
      };
    }
    return { state, effects: [], status: 'active' };
  },
  view(state) {
    return {
      title: 'SANDBOX COUNTER',
      body: [
        { type: 'text', text: 'count: ' + state.count },
        {
          type: 'row',
          children: [
            { type: 'button', label: 'TICK', action: 'tick' },
            { type: 'button', label: 'SUBMIT', action: 'submit' }
          ]
        }
      ]
    };
  }
};`;

const PERMISSIONS: SandboxPermission[] = ['network', 'storage', 'audio'];

export function SandboxPanel() {
  const hostRef = useRef<SandboxWorkerHost | null>(null);
  const [source, setSource] = useState(DEMO_SOURCE);
  const [granted, setGranted] = useState<SandboxPermission[]>([]);
  const [state, setState] = useState<unknown>(null);
  const [view, setView] = useState<CoreViewModel | null>(null);
  const [effects, setEffects] = useState<unknown[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async () => {
    hostRef.current?.dispose();
    setError(null);
    setState(null);
    setView(null);
    setEffects([]);
    try {
      const manifest = {
        id: 'sandbox-demo',
        version: '0.1.0',
        apiVersion: '0.1',
        permissions: granted,
      };
      const host = new SandboxWorkerHost(granted);
      hostRef.current = host;
      const ready = await host.init({
        source,
        manifest,
        config: {},
        context: { counters: { hp: 10 }, items: {} },
      });
      setState(ready.state);
      setView((ready.view as CoreViewModel | undefined) ?? null);
      setRunning(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setRunning(false);
    }
  };

  const act = async (action: string) => {
    if (!hostRef.current) return;
    try {
      const result: SandboxResult = await hostRef.current.event(action);
      setState(result.state);
      setEffects(result.effects as unknown[]);
      setView((result.view as CoreViewModel | undefined) ?? null);
      if (result.status !== 'active') setRunning(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const stop = () => {
    hostRef.current?.dispose();
    hostRef.current = null;
    setRunning(false);
  };

  return (
    <section className="sandbox-panel">
      <header>
        <div>
          <div className="studio-kicker">PLATFORM / SANDBOX</div>
          <h1>Сторонний плагин</h1>
          <p>Код исполняется в отдельном Worker. Main thread не получает DOM-доступ.</p>
        </div>
        <a className="studio-link" href="/dev/studio">← В Studio</a>
      </header>

      <div className="sandbox-grid">
        <div className="studio-column">
          <label htmlFor="sandbox-source">plugin.js</label>
          <textarea
            id="sandbox-source"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            spellCheck={false}
          />
          <div className="sandbox-permissions">
            {PERMISSIONS.map((permission) => (
              <label key={permission}>
                <input
                  type="checkbox"
                  checked={granted.includes(permission)}
                  onChange={() => setGranted((current) => (
                    current.includes(permission)
                      ? current.filter((item) => item !== permission)
                      : [...current, permission]
                  ))}
                />
                {permission}
              </label>
            ))}
          </div>
          <div className="studio-file-actions">
            <button type="button" className="core-primary" onClick={() => void start()}>
              {running ? 'ПЕРЕЗАПУСТИТЬ' : 'ЗАПУСТИТЬ В WORKER'}
            </button>
            {running && <button type="button" className="core-secondary" onClick={stop}>ОСТАНОВИТЬ</button>}
          </div>
          {error && <div className="studio-sample-error">{error}</div>}
        </div>

        <aside className="sandbox-output">
          <h2>Результат</h2>
          {view ? <CoreView model={view} onAction={(action) => void act(action)} /> : <p className="studio-meta">Запустите плагин.</p>}
          <pre>{JSON.stringify({ state, effects }, null, 2)}</pre>
        </aside>
      </div>
    </section>
  );
}
