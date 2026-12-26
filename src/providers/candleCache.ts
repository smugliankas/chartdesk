import type { Candle, Timeframe } from '../types';

/*
 * A small cache of each chart's latest bars, so a chart opened before appears at once: it is
 * drawn from here, and the bars fetched from its source a moment later are merged over it.
 * It is for speed only, never a growing history: each chart keeps at most the bars one load
 * fetches (MAX_BARS, about 240 KB), and all charts together at most MAX_BYTES; past that the
 * charts opened longest ago go first.
 *
 * It lives in its own IndexedDB database (not "chartdesk", where the drawings are, and not
 * localStorage), so backups never carry it and clearing it touches nothing else.
 */

/** Bars kept per chart: what one load fetches at most (Hyperliquid's 5,000). */
export const MAX_BARS = 5000;
/** All charts together. */
export const MAX_BYTES = 40 * 1024 * 1024;
/** Numbers kept per bar: time, open, high, low, close, volume. */
const FIELDS = 6;

/** The cache's key of a chart. */
export const cacheKey = (providerId: string, symbol: string, tf: Timeframe): string => `${providerId}\n${symbol}\n${tf}`;

/** Bars as one block of numbers (8 bytes each): small to store and quick to read back. */
export function pack(candles: readonly Candle[]): Float64Array {
  const out = new Float64Array(candles.length * FIELDS);
  candles.forEach((c, i) => {
    const k = i * FIELDS;
    out[k] = c.time;
    out[k + 1] = c.open;
    out[k + 2] = c.high;
    out[k + 3] = c.low;
    out[k + 4] = c.close;
    out[k + 5] = c.volume ?? NaN;
  });
  return out;
}

export function unpack(data: Float64Array): Candle[] {
  const out: Candle[] = [];
  for (let k = 0; k + FIELDS <= data.length; k += FIELDS) {
    const c: Candle = { time: data[k], open: data[k + 1], high: data[k + 2], low: data[k + 3], close: data[k + 4] };
    if (!Number.isNaN(data[k + 5])) c.volume = data[k + 5];
    out.push(c);
  }
  return out;
}

/**
 * Whether fresh bars can be merged over cached ones: they must reach back to the cache's last
 * bar, or a hole would be left between them (the chart was away longer than one load covers).
 */
export function meetsCache(cached: readonly Candle[], fresh: readonly Candle[]): boolean {
  const last = cached[cached.length - 1];
  return !!last && fresh.length > 0 && fresh[0].time <= last.time;
}

/** What is known of a cached chart without reading its bars. */
export interface CacheEntry {
  /** When it was last opened or saved (ms). */
  at: number;
  bytes: number;
  /**
   * When its bars were last known to be current (ms): the last fresh load or live price before
   * it was saved. Missing in entries saved before it was kept: their age is unknown.
   */
  asOf?: number;
}

/** A chart's cached bars, and when they were last known to be current (ms; undefined: unknown). */
export interface CachedChart {
  candles: Candle[];
  asOf?: number;
}

/**
 * How old cached bars may be and still be shown as they are. Older ones are shown dimmed, with
 * their age, until the source's bars come: prices may have moved far since (a level broken, a
 * new high), and bars that look live but are not mislead.
 */
export const CACHE_FRESH_MS = 2 * 60_000;

/** Whether cached bars are recent enough to show as they are (see CACHE_FRESH_MS). */
export function isFreshCache(asOf: number | undefined, now: number): boolean {
  return asOf !== undefined && now - asOf <= CACHE_FRESH_MS;
}

/** The charts to drop so the rest fit in `cap` bytes: the ones opened longest ago, never `keep`. */
export function toEvict(entries: ReadonlyMap<string, CacheEntry>, cap: number, keep?: string): string[] {
  let total = 0;
  for (const e of entries.values()) total += e.bytes;
  const out: string[] = [];
  const oldestFirst = [...entries].filter(([k]) => k !== keep).sort((a, b) => a[1].at - b[1].at);
  for (const [key, e] of oldestFirst) {
    if (total <= cap) break;
    out.push(key);
    total -= e.bytes;
  }
  return out;
}

/** Where the cache keeps its data: IndexedDB in the app, a Map in tests. */
export interface CacheStore {
  entries(): Promise<Map<string, CacheEntry>>;
  get(key: string): Promise<Float64Array | undefined>;
  put(key: string, data: Float64Array, entry: CacheEntry): Promise<void>;
  touch(key: string, entry: CacheEntry): Promise<void>;
  remove(keys: string[]): Promise<void>;
  clear(): Promise<void>;
}

export class CandleCache {
  /** What is in the store, read once and then kept up to date here. */
  private known: Promise<Map<string, CacheEntry>> | null = null;
  /** Writes in order, so a clear or an eviction never overtakes a write still going. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly store: CacheStore,
    private readonly cap = MAX_BYTES,
    private readonly now = () => Date.now(),
    /** Bars kept per key (the CSV files keep all of theirs: csvFiles below). */
    private readonly maxBars = MAX_BARS,
  ) {}

  private entries(): Promise<Map<string, CacheEntry>> {
    this.known ??= this.store.entries().catch(() => new Map<string, CacheEntry>());
    return this.known;
  }

  private inLine<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => {});
    return run;
  }

  /** A chart's cached bars, oldest first, or null. Counts as opening it (for the cap). */
  async read(key: string): Promise<CachedChart | null> {
    try {
      await this.queue;
      const data = await this.store.get(key);
      if (!data || data.length === 0) return null;
      const entries = await this.entries();
      const asOf = entries.get(key)?.asOf;
      const entry: CacheEntry = { at: this.now(), bytes: data.byteLength, asOf };
      entries.set(key, entry);
      void this.store.touch(key, entry).catch(() => {});
      return { candles: unpack(data), asOf };
    } catch {
      return null; // no cache: the chart just waits for its source, as before
    }
  }

  /**
   * Keeps a chart's latest bars (at most MAX_BARS, or the cache's maxBars) and when they were last known to be current
   * (`asOf`, ms; now when not given), then drops old charts over the cap.
   */
  write(key: string, candles: readonly Candle[], asOf?: number): Promise<void> {
    if (candles.length === 0) return Promise.resolve();
    const data = pack(candles.length > this.maxBars ? candles.slice(-this.maxBars) : candles);
    return this.inLine(async () => {
      const entries = await this.entries();
      const now = this.now();
      const entry: CacheEntry = { at: now, bytes: data.byteLength, asOf: asOf ?? now };
      await this.store.put(key, data, entry);
      entries.set(key, entry);
      const drop = toEvict(entries, this.cap, key);
      if (drop.length === 0) return;
      await this.store.remove(drop);
      for (const k of drop) entries.delete(k);
    }).catch(() => {});
  }

  /** Space used and how many charts, for Settings. */
  async usage(): Promise<{ bytes: number; charts: number }> {
    await this.queue;
    const entries = await this.entries();
    let bytes = 0;
    for (const e of entries.values()) bytes += e.bytes;
    return { bytes, charts: entries.size };
  }

  clear(): Promise<void> {
    return this.inLine(async () => {
      await this.store.clear();
      (await this.entries()).clear();
    });
  }
}

// --- IndexedDB -----------------------------------------------------------------------------

const DB_NAME = 'chartdesk-candles';
const BARS = 'bars';
const ENTRIES = 'entries';

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

/** The cache's IndexedDB store: bars and entries apart, so the cap is worked out without reading bars. */
export function indexedDbStore(name = DB_NAME): CacheStore {
  let db: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> =>
    (db ??= new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore(BARS);
        r.result.createObjectStore(ENTRIES);
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(new Error('IndexedDB is blocked'));
    }).catch((err: unknown) => {
      db = null;
      throw err;
    }));
  const tx = async (mode: IDBTransactionMode) => (await open()).transaction([BARS, ENTRIES], mode);

  return {
    async entries() {
      const store = (await tx('readonly')).objectStore(ENTRIES);
      const [keys, values] = await Promise.all([request(store.getAllKeys()), request(store.getAll())]);
      return new Map(keys.map((k, i) => [String(k), values[i] as CacheEntry]));
    },
    async get(key) {
      const v: unknown = await request((await tx('readonly')).objectStore(BARS).get(key));
      return v instanceof Float64Array ? v : undefined;
    },
    async put(key, data, entry) {
      const t = await tx('readwrite');
      t.objectStore(BARS).put(data, key);
      t.objectStore(ENTRIES).put(entry, key);
      await done(t);
    },
    async touch(key, entry) {
      const t = await tx('readwrite');
      t.objectStore(ENTRIES).put(entry, key);
      await done(t);
    },
    async remove(keys) {
      const t = await tx('readwrite');
      for (const k of keys) {
        t.objectStore(BARS).delete(k);
        t.objectStore(ENTRIES).delete(k);
      }
      await done(t);
    },
    async clear() {
      const t = await tx('readwrite');
      t.objectStore(BARS).clear();
      t.objectStore(ENTRIES).clear();
      await done(t);
    },
  };
}

/** The app's cache. Without IndexedDB every read finds nothing and charts load as before. */
export const candleCache = new CandleCache(indexedDbStore());

/** All CSV files opened together, at most; past that the ones opened longest ago go first. */
export const CSV_MAX_BYTES = 200 * 1024 * 1024;

/**
 * The bars of the CSV files opened, all of them, by symbol (the file's name): a CSV tab shows its
 * file again after a reload or a restart, not an empty chart asking for it. In a database of its
 * own ("chartdesk-csv"): backups never carry it, and clearing the chart data leaves it.
 */
export const csvFiles = new CandleCache(indexedDbStore('chartdesk-csv'), CSV_MAX_BYTES, undefined, Infinity);
