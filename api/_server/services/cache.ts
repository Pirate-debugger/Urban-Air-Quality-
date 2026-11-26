interface CacheEntry<V> {
  value: V;
  expiresAtMs: number;
}

/**
 * Bounded O(1) Map-based LRU + TTL cache with in-flight request coalescing.
 * Avoids redundant external AQI fetches and duplicate Gemini API calls.
 */
export class LruTtlCache<V> {
  private readonly store = new Map<string, CacheEntry<V>>();
  private readonly inflight = new Map<string, Promise<V>>();

  public constructor(
    private readonly maxEntries: number,
    private readonly defaultTtlMs: number,
    private readonly nowFn: () => number = () => Date.now(),
  ) {
    if (maxEntries < 1) {
      throw new Error('maxEntries must be >= 1');
    }
    if (defaultTtlMs < 1) {
      throw new Error('defaultTtlMs must be >= 1');
    }
  }

  public get(key: string): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;

    if (this.nowFn() >= entry.expiresAtMs) {
      this.store.delete(key);
      return undefined;
    }

    // Refresh recency in Map insertion order
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  public set(key: string, value: V, ttlMs = this.defaultTtlMs): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAtMs: this.nowFn() + ttlMs,
    });
  }

  public async getOrCompute(
    key: string,
    computeFn: () => Promise<V>,
    ttlMs = this.defaultTtlMs,
  ): Promise<{ value: V; cacheHit: boolean }> {
    const cached = this.get(key);
    if (cached !== undefined) {
      return { value: cached, cacheHit: true };
    }

    const existingPromise = this.inflight.get(key);
    if (existingPromise) {
      const value = await existingPromise;
      return { value, cacheHit: true };
    }

    const promise = computeFn()
      .then((value) => {
        this.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inflight.delete(key);
      });

    this.inflight.set(key, promise);
    const value = await promise;
    return { value, cacheHit: false };
  }

  public get size(): number {
    return this.store.size;
  }

  public clear(): void {
    this.store.clear();
    this.inflight.clear();
  }
}
