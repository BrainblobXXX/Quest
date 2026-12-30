import type { TirConfig, TirState } from '../../../tir';

export type TirConfigState = TirConfig;
export type TirPluginState = TirState;
export type TirViewState = TirState & {
  maxAttempts?: number;
};

export type TirEvent =
  | { type: 'release'; payload?: { charge?: unknown } }
  | { type: 'shot-finished' }
  | { type: 'continue' }
  | { type: 'target-reached' }
  | { type: 'hunt-respawn' }
  | { type: 'restart' };
