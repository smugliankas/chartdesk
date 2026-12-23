import type { DataProvider, MarketInfo } from '../providers/types';
import type { Candle, Timeframe } from '../types';
import { categoryOf, type Category } from '../symbols/category';
import { changeOver, rankMovers, WINDOW_BARS, type MoverWindow } from './changes';

/** A market as the search shows it: a source's entry with its category. */
export interface Market extends MarketInfo {
  providerId: string;
  category: Category;
}

/** Who wants bars: the highlighted row's details, the rows on screen, or the top movers' scan (in that order). */
export type Need = 'detail' | 'rows' | 'movers';
const NEED_ORDER: Record<Need, number> = { detail: 0, rows: 1, movers: 2 };

/** Requests at once per source (cTrader: one, its own queue spaces them out). */
const PARALLEL = 4;
/** How long fetched bars stay good, by their timeframe (seconds). */
const FRESH: Partial<Record<Timeframe, number>> = { '5m': 120, '1h': 600 };
/** The markets of a source ranked for top movers: its busiest (its own order for cTrader). */
export const MOVERS_PER_SOURCE = 300;
const LISTS_FRESH_MS = 60_000;

interface Job {
  need: Need;
  gen: number;
  run: () => Promise<void>;
  drop: () => void;
}

export interface MoversResult {
  /** Ranked, best first. `change` is over the asked window. */
  list: (Market & { change: number })[];
  /** Sources still filling in (their bars come one request per market), with how far along. */
  filling: { providerId: string; done: number; total: number }[];
}

/**
 * Everything the symbol search shows besides the names: each source's market list with prices,
 * and small batches of bars for sparklines, changes and the top gainers and losers. Bars are
 * cached a few minutes; requests wait in a short line per source and are dropped once nobody
 * needs them (the search closed, or the view moved on).
 */
export class MarketData {
  private lists = new Map<string, { at: number; data: Promise<Market[]> }>();
  private bars = new Map<string, { at: number; tf: Timeframe; count: number; data: Promise<Candle[]> }>();
  private queues = new Map<string, { waiting: Job[]; running: number }>();
  private gens: Record<Need, number> = { detail: 0, rows: 0, movers: 0 };

  constructor(private readonly providers: () => readonly DataProvider[]) {}

  /** The sources the search can list. */
  sources(): DataProvider[] {
    return this.providers().filter((p) => p.markets);
  }

  /** A source's markets, busiest first (fetched again after a minute). */
  markets(p: DataProvider): Promise<Market[]> {
    const cached = this.lists.get(p.id);
    if (cached && Date.now() - cached.at < LISTS_FRESH_MS) return cached.data;
    const data = p.markets!().then((list) => list.map((m) => ({ ...m, providerId: p.id, category: categoryOf(m.symbol, p.id) })));
    data.catch(() => this.lists.delete(p.id));
    this.lists.set(p.id, { at: Date.now(), data });
    return data;
  }

  /** The list fetched last, if any, without asking again (for lookups while typing). */
  marketNow(providerId: string, symbol: string): Market | undefined {
    return this.known.get(`${providerId}:${symbol}`);
  }
  private known = new Map<string, Market>();
  /** Every market of the lists fetched so far. */
  knownMarkets(): IterableIterator<Market> {
    return this.known.values();
  }
  remember(list: readonly Market[]): void {
    for (const m of list) this.known.set(`${m.providerId}:${m.symbol}`, m);
  }

  /** Drops the waiting requests of one kind (the view moved on); those already sent still land in the cache. */
  cancel(need: Need): void {
    this.gens[need]++;
    for (const q of this.queues.values()) {
      const keep = q.waiting.filter((j) => j.need !== need);
      q.waiting.filter((j) => j.need === need).forEach((j) => j.drop());
      q.waiting = keep;
    }
  }

  cancelAll(): void {
    (Object.keys(this.gens) as Need[]).forEach((n) => this.cancel(n));
  }

  /** Bars already fetched and still good, without asking. */
  cachedBars(providerId: string, symbol: string, tf: Timeframe, count: number): Promise<Candle[]> | null {
    const c = this.bars.get(`${providerId}:${symbol}:${tf}`);
    if (!c || c.count < count || Date.now() - c.at > (FRESH[tf] ?? 300) * 1000) return null;
    return c.data;
  }

  /** The latest `count` bars of a market (from the cache when fresh). Rejects when dropped. */
  recentBars(p: DataProvider, symbol: string, tf: Timeframe, count: number, need: Need): Promise<Candle[]> {
    const cached = this.cachedBars(p.id, symbol, tf, count);
    if (cached) return cached;
    if (!p.recentBars) return Promise.reject(new Error('no bars'));
    const gen = this.gens[need];
    const keep = () => gen === this.gens[need];
    const data = new Promise<Candle[]>((resolve, reject) => {
      this.enqueue(p.id, {
        need,
        gen,
        drop: () => reject(new Error('dropped')),
        run: async () => {
          if (!keep()) return reject(new Error('dropped'));
          try {
            resolve(await p.recentBars!(symbol, tf, count, { keep }));
          } catch (e) {
            reject(e);
          }
        },
      });
    });
    const key = `${p.id}:${symbol}:${tf}`;
    this.bars.set(key, { at: Date.now(), tf, count, data });
    data.catch(() => {
      if (this.bars.get(key)?.data === data) this.bars.delete(key);
    });
    return data;
  }

  private enqueue(providerId: string, job: Job): void {
    let q = this.queues.get(providerId);
    if (!q) this.queues.set(providerId, (q = { waiting: [], running: 0 }));
    q.waiting.push(job);
    this.pump(providerId);
  }

  private pump(providerId: string): void {
    const q = this.queues.get(providerId)!;
    const limit = providerId === 'ctrader' ? 1 : PARALLEL;
    while (q.running < limit && q.waiting.length > 0) {
      const best = Math.min(...q.waiting.map((j) => NEED_ORDER[j.need]));
      const job = q.waiting.splice(
        q.waiting.findIndex((j) => NEED_ORDER[j.need] === best),
        1,
      )[0];
      q.running++;
      void job.run().finally(() => {
        q.running--;
        this.pump(providerId);
      });
    }
  }

  /**
   * The change of a market over a window, and its price: the list's own 24h change where it has
   * one, else from its bars (null when they don't reach back that far).
   */
  async change(p: DataProvider, m: Market, window: MoverWindow, need: Need): Promise<{ change: number | null; price?: number }> {
    if (window === '24h' && m.changePct !== undefined && m.price !== undefined) return { change: m.changePct, price: m.price };
    const { tf, count } = WINDOW_BARS[window];
    const bars = await this.recentBars(p, m.symbol, tf, count, need);
    return { change: changeOver(bars, tf, window, Date.now() / 1000, m.price), price: m.price ?? bars.at(-1)?.close };
  }

  /**
   * The top gainers or losers over a window across every source, among markets `filter` keeps.
   * `onUpdate` gets the ranking again as changes come in (at most every 250 ms) and once at the
   * end. Stops when cancel('movers') is called.
   */
  async movers(window: MoverWindow, dir: 'gainers' | 'losers', filter: (m: Market) => boolean, limit: number, onUpdate: (r: MoversResult) => void): Promise<void> {
    const gen = this.gens.movers;
    const live = () => gen === this.gens.movers;
    const entries: (Market & { change: number | null })[] = [];
    const filling = new Map<string, { providerId: string; done: number; total: number }>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const publish = (now = false) => {
      if (!live()) return;
      const send = () => {
        timer = undefined;
        if (!live()) return;
        const list = rankMovers(entries, dir, limit) as (Market & { change: number })[];
        onUpdate({ list, filling: [...filling.values()].filter((f) => f.done < f.total) });
      };
      if (now) {
        clearTimeout(timer);
        send();
      } else timer ??= setTimeout(send, 250);
    };

    await Promise.all(
      this.sources().map(async (p) => {
        let list: Market[];
        try {
          list = await this.markets(p);
        } catch {
          return; // not signed in, or out of reach: the others still rank
        }
        if (!live()) return;
        this.remember(list);
        const mine = list.filter(filter).slice(0, MOVERS_PER_SOURCE);
        const direct = mine.filter((m) => window === '24h' && m.changePct !== undefined && m.price !== undefined);
        for (const m of direct) entries.push({ ...m, change: m.changePct! });
        const rest = mine.filter((m) => !direct.includes(m));
        if (rest.length === 0 || !p.recentBars) return publish();
        const progress = { providerId: p.id, done: 0, total: rest.length };
        filling.set(p.id, progress);
        publish();
        await Promise.all(
          rest.map(async (m) => {
            const got = await this.change(p, m, window, 'movers').catch(() => null);
            if (!live()) return;
            progress.done++;
            if (got && got.change !== null) entries.push({ ...m, price: got.price, change: got.change });
            publish();
          }),
        );
      }),
    );
    publish(true);
  }
}
