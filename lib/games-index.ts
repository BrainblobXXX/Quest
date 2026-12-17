import type { GameIndexEntry } from './types';

const BASE = '/api/games';

export type LoadStage = 'mount' | 'manifest' | 'story' | 'items' | 'parse' | 'ready';
export type LoadProgress = { stage: LoadStage; loaded?: number; total?: number };

async function fetchIndex(): Promise<GameIndexEntry[]> {
  const res = await fetch(`${BASE}?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`E_INDEX: ${res.status}`);
  return (await res.json()) as GameIndexEntry[];
}

export async function loadIndex(attempts = 3): Promise<GameIndexEntry[]> {
  let lastError: unknown = new Error('E_INDEX');
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const list = await fetchIndex();
      if (list.length) return list;
      lastError = new Error('E_INDEX_EMPTY');
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }
  throw lastError instanceof Error ? lastError : new Error('E_INDEX');
}
