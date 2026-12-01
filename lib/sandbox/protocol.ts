export type SandboxPermission = 'network' | 'storage' | 'audio';

export type SandboxManifest = {
  id: string;
  version: string;
  apiVersion: string;
  permissions?: readonly SandboxPermission[];
};

export type SandboxContext = {
  counters: Record<string, number>;
  items: Record<string, { count: number }>;
};

export type SandboxInit = {
  source: string;
  manifest: SandboxManifest;
  config: Record<string, unknown>;
  context: SandboxContext;
  granted: readonly SandboxPermission[];
  state?: unknown;
};

export type SandboxResult = {
  state: unknown;
  effects: readonly unknown[];
  status: 'active' | 'completed' | 'cancelled';
  outcome?: unknown;
  view?: unknown;
};

export type SandboxRequest =
  | { id: string; type: 'init'; payload: SandboxInit }
  | { id: string; type: 'event'; payload: { type: string; payload?: unknown } }
  | { id: string; type: 'view' }
  | { id: string; type: 'dispose' };

export type SandboxResponse =
  | { id: string; type: 'ready'; state: unknown; view?: unknown }
  | { id: string; type: 'result'; result: SandboxResult }
  | { id: string; type: 'view'; view: unknown }
  | { id: string; type: 'error'; error: string };
