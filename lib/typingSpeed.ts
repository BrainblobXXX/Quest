const MIN = 0.75;
const MAX = 1.25;
let current = 1;
const listeners = new Set<() => void>();

function clamp(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX, Math.max(MIN, Math.round(value * 100) / 100));
}

export function getTypingSpeed(): number {
  return current;
}

export function setTypingSpeed(value: number): void {
  const next = clamp(value);
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener();
}

export function subscribeTypingSpeed(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
