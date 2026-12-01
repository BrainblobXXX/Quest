import type {
  SandboxManifest,
  SandboxPermission,
  SandboxRequest,
  SandboxResponse,
  SandboxResult,
} from './protocol';

export type SandboxHostOptions = {
  workerUrl?: string;
  timeoutMs?: number;
};

export type SandboxReady = {
  state: unknown;
  view?: unknown;
};

export class SandboxWorkerHost {
  private worker: Worker;
  private pending = new Map<string, { resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();
  private nextId = 0;
  private allowed: Set<SandboxPermission>;

  constructor(allowed: readonly SandboxPermission[], options: SandboxHostOptions = {}) {
    this.allowed = new Set(allowed);
    this.worker = new Worker(options.workerUrl ?? '/sandbox/plugin-worker.js');
    this.worker.onmessage = (event: MessageEvent<SandboxResponse>) => {
      const response = event.data;
      const entry = this.pending.get(response.id);
      if (!entry) return;
      clearTimeout(entry.timer);
      this.pending.delete(response.id);
      if (response.type === 'error') entry.reject(new Error(response.error));
      else if (response.type === 'ready') entry.resolve({ state: response.state, view: response.view });
      else if (response.type === 'result') entry.resolve(response.result);
      else entry.resolve(response.view);
    };
    this.worker.onerror = (event) => {
      for (const entry of this.pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(new Error(event.message || 'SANDBOX_WORKER_ERROR'));
      }
      this.pending.clear();
    };
  }

  private request<T>(message: SandboxRequest, timeoutMs = 5000): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(message.id);
        reject(new Error('SANDBOX_TIMEOUT'));
      }, timeoutMs);
      this.pending.set(message.id, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      });
      this.worker.postMessage(message);
    });
  }

  async init(params: {
    source: string;
    manifest: SandboxManifest;
    config: Record<string, unknown>;
    context: { counters: Record<string, number>; items: Record<string, { count: number }> };
  initialState?: unknown;
  }): Promise<SandboxReady> {
    const requested = params.manifest.permissions ?? [];
    for (const permission of requested) {
      if (!this.allowed.has(permission)) {
        throw new Error(`SANDBOX_PERMISSION_DENIED:${permission}`);
      }
    }
    const id = String(++this.nextId);
    return this.request<SandboxReady>({
      id,
      type: 'init',
      payload: {
        source: params.source,
        manifest: params.manifest,
        config: params.config,
        context: params.context,
        granted: [...this.allowed],
        ...(params.initialState === undefined ? {} : { state: params.initialState }),
      },
    });
  }

  async event(type: string, payload?: unknown): Promise<SandboxResult> {
    return this.request<SandboxResult>({ id: String(++this.nextId), type: 'event', payload: { type, payload } });
  }

  async view(): Promise<unknown> {
    return this.request<unknown>({ id: String(++this.nextId), type: 'view' });
  }

  dispose(): void {
    this.worker.terminate();
  }
}
