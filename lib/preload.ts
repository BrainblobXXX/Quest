/**
 * Единый кэш предзагрузки изображений.
 *
 * Держим не только промисы, но и сами HTMLImageElement: так браузер не
 * выбрасывает декодированный кадр между репликами. Память ограничена по
 * оценке декодированного размера (RGBA), а не по количеству файлов.
 */
export type PreloadPriority = 'critical' | 'high' | 'normal' | 'low';

export type PreloadOptions = {
  priority?: PreloadPriority;
  /** Не хранить изображение в памяти после загрузки (например, для фона). */
  retain?: boolean;
};

type Entry = {
  src: string;
  status: 'queued' | 'loading' | 'ready' | 'failed';
  image?: HTMLImageElement;
  bytes: number;
  priority: PreloadPriority;
  retain: boolean;
  lastUsed: number;
  failedAt?: number;
  waiters: Array<() => void>;
};

const PRIORITY_RANK: Record<PreloadPriority, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1,
};

const MAX_ACTIVE = 3;
const RETRY_AFTER_MS = 30_000;
const LOAD_TIMEOUT_MS = 12_000;
const MOBILE_BUDGET = 24 * 1024 * 1024;
const DESKTOP_BUDGET = 64 * 1024 * 1024;

const entries = new Map<string, Entry>();
const queue: string[] = [];
let active = 0;
let totalBytes = 0;
let budgetBytes = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 760px)').matches
  ? MOBILE_BUDGET
  : DESKTOP_BUDGET;
let cacheVersion = '';

export function configurePreloadCache(options: { version?: string; budgetBytes?: number }): void {
  if (options.version !== undefined && options.version !== cacheVersion) {
    clearPreloadCache();
    cacheVersion = options.version;
  }
  if (options.budgetBytes !== undefined && options.budgetBytes > 0) {
    budgetBytes = options.budgetBytes;
  }
  trim();
}

function entryBytes(image: HTMLImageElement): number {
  const width = image.naturalWidth || image.width || 0;
  const height = image.naturalHeight || image.height || 0;
  return width > 0 && height > 0 ? width * height * 4 : 0;
}

function trim(): void {
  if (totalBytes <= budgetBytes) return;
  const candidates = [...entries.values()]
    // Удаляем только готовые записи: у queued ещё есть ожидающие промисы.
    .filter((entry) => entry.status === 'ready')
    .sort((a, b) => {
      const byPriority = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      return byPriority !== 0 ? byPriority : a.lastUsed - b.lastUsed;
    });
  for (const entry of candidates) {
    if (totalBytes <= budgetBytes) break;
    entries.delete(entry.src);
    totalBytes = Math.max(0, totalBytes - entry.bytes);
    if (entry.image) entry.image.src = '';
  }
}

function pump(): void {
  while (active < MAX_ACTIVE && queue.length > 0) {
    queue.sort((a, b) => {
      const ea = entries.get(a);
      const eb = entries.get(b);
      const byPriority = (eb ? PRIORITY_RANK[eb.priority] : 0) - (ea ? PRIORITY_RANK[ea.priority] : 0);
      return byPriority !== 0 ? byPriority : (ea?.lastUsed ?? 0) - (eb?.lastUsed ?? 0);
    });
    const src = queue.shift();
    if (!src) break;
    const entry = entries.get(src);
    if (!entry || entry.status !== 'queued') continue;
    entry.status = 'loading';
    active += 1;

    const image = new window.Image();
    entry.image = image;
    image.decoding = 'async';
    let settled = false;
    let timeout = 0;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      active = Math.max(0, active - 1);

      if (ok && image.naturalWidth > 0) {
        entry.status = 'ready';
        entry.bytes = entry.retain ? entryBytes(image) : 0;
        totalBytes += entry.bytes;
        if (!entry.retain) entry.image = undefined;
      } else {
        entry.status = 'failed';
        entry.failedAt = Date.now();
        entry.bytes = 0;
        entry.image = undefined;
      }

      const waiters = entry.waiters.splice(0);
      for (const resolve of waiters) resolve();
      trim();
      pump();
    };

    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    timeout = window.setTimeout(() => finish(false), LOAD_TIMEOUT_MS);
    image.src = src;
    if (typeof image.decode === 'function') void image.decode().catch(() => undefined);
  }
}

export function preloadImage(src: string, options: PreloadOptions = {}): Promise<void> {
  if (typeof window === 'undefined' || !src) return Promise.resolve();
  const priority = options.priority ?? 'normal';
  const existing = entries.get(src);
  if (existing) {
    existing.lastUsed = Date.now();
    if (PRIORITY_RANK[priority] > PRIORITY_RANK[existing.priority]) existing.priority = priority;
    if (existing.status === 'ready') return Promise.resolve();
    if (existing.status === 'queued' || existing.status === 'loading') {
      return new Promise<void>((resolve) => existing.waiters.push(resolve));
    }
    if (existing.status === 'failed' && Date.now() - (existing.failedAt ?? 0) < RETRY_AFTER_MS) {
      return Promise.resolve();
    }
    entries.delete(src);
  }

  const entry: Entry = {
    src,
    status: 'queued',
    bytes: 0,
    priority,
    retain: options.retain !== false,
    lastUsed: Date.now(),
    waiters: [],
  };
  entries.set(src, entry);
  const promise = new Promise<void>((resolve) => entry.waiters.push(resolve));
  queue.push(src);
  pump();
  return promise;
}

export function preloadImages(sources: readonly string[], options: PreloadOptions = {}): Promise<void> {
  return Promise.all(sources.map((src) => preloadImage(src, options))).then(() => undefined);
}

/** Сбросить память предзагрузки при запуске другой книги или смене версии. */
export function clearPreloadCache(): void {
  const pending = [...entries.values()].flatMap((entry) => entry.waiters.splice(0));
  for (const entry of entries.values()) {
    if (entry.image) entry.image.src = '';
  }
  entries.clear();
  queue.length = 0;
  active = 0;
  totalBytes = 0;
  cacheVersion = '';
  for (const resolve of pending) resolve();
}
