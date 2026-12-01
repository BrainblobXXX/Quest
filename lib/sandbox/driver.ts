import type { AsyncActivityDriver, AsyncActivityInit, AsyncActivityStep, CoreEffect } from '@/lib/core';
import type { SandboxPermission } from './protocol';
import { SandboxWorkerHost } from './workerHost';

export class SandboxWorkerDriver implements AsyncActivityDriver {
  private host: SandboxWorkerHost | null = null;

  constructor(private readonly allowed: readonly SandboxPermission[]) {}

  async init(params: AsyncActivityInit): Promise<{ state: unknown; view?: unknown }> {
    this.host = new SandboxWorkerHost(this.allowed);
    return this.host.init({
      source: params.source,
      manifest: params.manifest as never,
      config: params.config,
      context: params.context,
      initialState: params.initialState,
    });
  }

  async event(type: string, payload?: unknown): Promise<AsyncActivityStep> {
    if (!this.host) throw new Error('SANDBOX_NOT_READY');
    const result = await this.host.event(type, payload);
    return { ...result, effects: result.effects as CoreEffect[] };
  }

  dispose(): void {
    this.host?.dispose();
    this.host = null;
  }
}
