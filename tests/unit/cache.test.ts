import { describe, expect, it, vi } from 'vitest';
import { LruTtlCache } from '../../api/_server/services/cache.js';

describe('LruTtlCache', () => {
  it('validates constructor bounds', () => {
    expect(() => new LruTtlCache(0, 1000)).toThrow();
    expect(() => new LruTtlCache(10, 0)).toThrow();
  });

  it('evicts least-recently-used entry when capacity is reached', () => {
    const cache = new LruTtlCache<string>(2, 10_000);
    cache.set('a', '1');
    cache.set('b', '2');
    // Access 'a' so 'b' becomes LRU
    expect(cache.get('a')).toBe('1');
    cache.set('c', '3');

    expect(cache.get('a')).toBe('1');
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBe('3');
    expect(cache.size).toBe(2);
  });

  it('expires entries past TTL', () => {
    let now = 1000;
    const cache = new LruTtlCache<number>(4, 500, () => now);
    cache.set('k', 42);
    expect(cache.get('k')).toBe(42);

    now = 1500;
    expect(cache.get('k')).toBeUndefined();
  });

  it('coalesces concurrent getOrCompute calls into a single upstream execution', async () => {
    const cache = new LruTtlCache<string>(10, 10_000);
    const compute = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
      return 'computed-value';
    });

    const [r1, r2, r3] = await Promise.all([
      cache.getOrCompute('key-1', compute),
      cache.getOrCompute('key-1', compute),
      cache.getOrCompute('key-1', compute),
    ]);

    expect(compute).toHaveBeenCalledTimes(1);
    expect(r1.value).toBe('computed-value');
    expect(r2.value).toBe('computed-value');
    expect(r3.value).toBe('computed-value');
    expect(r2.cacheHit).toBe(true);

    const r4 = await cache.getOrCompute('key-1', compute);
    expect(compute).toHaveBeenCalledTimes(1);
    expect(r4.cacheHit).toBe(true);
  });
});
