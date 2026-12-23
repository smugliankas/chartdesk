import { describe, expect, it } from 'vitest';
import { CandleCache, cacheKey, MAX_BARS, meetsCache, pack, toEvict, unpack, type CacheEntry, type CacheStore } from '../src/providers/candleCache';
import type { Candle } from '../src/types';

/** The cache's store as a Map, counting reads of bars. */
function memoryStore() {
  const bars = new Map<string, Float64Array>();
  const entries = new Map<string, CacheEntry>();
  const store: CacheStore & { bars: typeof bars; entriesMap: typeof entries } = {
    bars,
    entriesMap: entries,
    entries: async () => new Map(entries),
    get: async (key) => bars.get(key),
    put: async (key, data, entry) => {
      bars.set(key, data);
      entries.set(key, entry);
    },
    touch: async (key, entry) => void entries.set(key, entry),
    remove: async (keys) => keys.forEach((k) => (bars.delete(k), entries.delete(k))),
    clear: async () => (bars.clear(), entries.clear()),
  };
  return store;
}

const bars = (n: number, from = 0, step = 60): Candle[] =>
  Array.from({ length: n }, (_, i) => ({ time: from + i * step, open: 1 + i, high: 2 + i, low: 0.5 + i, close: 1.5 + i, volume: 10 + i }));

describe('candle cache', () => {
  it('packs bars into numbers and back, a missing volume included', () => {
    const list: Candle[] = [...bars(3), { time: 999, open: 1.23456, high: 2, low: 1, close: 1.5 }];
    const data = pack(list);
    expect(data.byteLength).toBe(4 * 6 * 8);
    expect(unpack(data)).toEqual(list);
  });

  it('stores a chart and reads it back', async () => {
    const cache = new CandleCache(memoryStore());
    const key = cacheKey('binance', 'BTCUSDT', '1h');
    expect(await cache.read(key)).toBeNull();
    await cache.write(key, bars(10));
    expect(await cache.read(key)).toEqual(bars(10));
    expect(await cache.read(cacheKey('binance', 'BTCUSDT', '4h'))).toBeNull();
    expect(await cache.usage()).toEqual({ bytes: 10 * 48, charts: 1 });
  });

  it('keeps only the latest bars of one load, never a growing history', async () => {
    const store = memoryStore();
    const cache = new CandleCache(store);
    await cache.write('k', bars(MAX_BARS + 500));
    const back = (await cache.read('k'))!;
    expect(back).toHaveLength(MAX_BARS);
    expect(back[0].time).toBe(500 * 60);
    expect(back.at(-1)!.time).toBe((MAX_BARS + 499) * 60);
    // About 240 KB a chart at most.
    expect(store.bars.get('k')!.byteLength).toBeLessThanOrEqual(250 * 1024);
  });

  it('drops the charts opened longest ago once the total is over the cap', async () => {
    let now = 1000;
    const store = memoryStore();
    // Room for two charts of 10 bars (480 bytes each).
    const cache = new CandleCache(store, 1000, () => now);
    await cache.write('a', bars(10));
    now = 2000;
    await cache.write('b', bars(10));
    now = 3000;
    await cache.read('a'); // opening a counts: b is now the oldest
    now = 4000;
    await cache.write('c', bars(10));
    expect([...store.bars.keys()].sort()).toEqual(['a', 'c']);
    expect(await cache.usage()).toEqual({ bytes: 960, charts: 2 });
  });

  it('never drops the chart just written, even when it alone is over the cap', async () => {
    const store = memoryStore();
    const cache = new CandleCache(store, 100);
    await cache.write('a', bars(10));
    await cache.write('b', bars(10));
    expect([...store.bars.keys()]).toEqual(['b']);
  });

  it('picks the oldest entries to evict', () => {
    const entries = new Map<string, CacheEntry>([
      ['new', { at: 30, bytes: 40 }],
      ['old', { at: 10, bytes: 40 }],
      ['mid', { at: 20, bytes: 40 }],
    ]);
    expect(toEvict(entries, 120)).toEqual([]);
    expect(toEvict(entries, 80)).toEqual(['old']);
    expect(toEvict(entries, 40)).toEqual(['old', 'mid']);
    expect(toEvict(entries, 0, 'old')).toEqual(['mid', 'new']);
  });

  it('clears everything', async () => {
    const store = memoryStore();
    const cache = new CandleCache(store);
    await cache.write('a', bars(5));
    await cache.write('b', bars(5));
    await cache.clear();
    expect(store.bars.size).toBe(0);
    expect(await cache.read('a')).toBeNull();
    expect(await cache.usage()).toEqual({ bytes: 0, charts: 0 });
  });

  it('a broken store makes the cache empty, never an error', async () => {
    const fail = async () => {
      throw new Error('no IndexedDB');
    };
    const cache = new CandleCache({ entries: fail, get: fail, put: fail, touch: fail, remove: fail, clear: fail });
    await expect(cache.write('a', bars(3))).resolves.toBeUndefined();
    await expect(cache.read('a')).resolves.toBeNull();
  });

  it('merges fresh bars only when they reach back to the cached ones', () => {
    const cached = bars(100, 0, 60); // last bar at 99 × 60
    expect(meetsCache(cached, bars(50, 80 * 60))).toBe(true); // overlaps
    expect(meetsCache(cached, bars(50, 99 * 60))).toBe(true); // starts at the last cached bar
    expect(meetsCache(cached, bars(50, 100 * 60))).toBe(false); // the very next bar: the cache's last may have been unfinished
    expect(meetsCache(cached, bars(50, 500 * 60))).toBe(false); // a hole
    expect(meetsCache(cached, [])).toBe(false);
    expect(meetsCache([], bars(5))).toBe(false);
  });
});
