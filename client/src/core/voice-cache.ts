// Pure helpers for client voice polling & AudioBuffer caching.
// Kept free of browser/SDK imports so unit tests can run directly.

const POLL_BACKOFF_MS = [350, 500, 750, 1000, 1250] as const;

/** Stepped polling backoff for privileged readVoice checks (reduces cold starts). */
export function pollDelayMs(attempt: number): number {
  const index = Math.max(0, Math.min(Math.floor(attempt), POLL_BACKOFF_MS.length - 1));
  return POLL_BACKOFF_MS[index] ?? 1250;
}

/** Small insertion-order LRU cache backed by Map. */
export class LruCache<K, V> {
  private readonly maxEntries: number;
  private readonly store = new Map<K, V>();

  constructor(maxEntries: number) {
    this.maxEntries = maxEntries;
  }

  get size(): number {
    return this.store.size;
  }

  get(key: K): V | undefined {
    const value = this.store.get(key);
    if (value === undefined) return undefined;
    // Promote to most-recently-used.
    this.store.delete(key);
    this.store.set(key, value);
    return value;
  }

  set(key: K, value: V): void {
    if (this.maxEntries <= 0) return;
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldest = this.store.keys().next();
      if (!oldest.done) this.store.delete(oldest.value);
    }
    this.store.set(key, value);
  }

  clear(): void {
    this.store.clear();
  }
}
