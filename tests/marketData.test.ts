import { describe, expect, it } from 'vitest';
import { MarketData, MOVERS_PER_SOURCE, type MoversResult } from '../src/search/marketData';
import type { DataProvider, MarketInfo } from '../src/providers/types';
import type { Candle, Timeframe } from '../src/types';

/** A source whose markets each moved `move` percent over every window, from bars it makes up. */
function source(id: string, markets: (MarketInfo & { move: number })[], opts: { bulk24h?: boolean; delayMs?: number } = {}) {
  const asked: string[] = [];
  const p: DataProvider = {
    id,
    name: id,
    freeSymbolInput: true,
    getCandles: async () => [],
    markets: async () => markets.map(({ move, ...m }) => (opts.bulk24h ? { ...m, price: 100 + move, changePct: move } : m)),
    recentBars: async (symbol: string, tf: Timeframe, count: number): Promise<Candle[]> => {
      asked.push(`${symbol} ${tf}`);
      if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
      const move = markets.find((m) => m.symbol === symbol)!.move;
      const step = tf === '5m' ? 300 : 3600;
      const now = Math.floor(Date.now() / 1000 / step) * step;
      // Flat at 100 until the last bar, which closes `move` percent higher.
      return Array.from({ length: count }, (_, i) => {
        const time = now - (count - 1 - i) * step;
        const close = i === count - 1 ? 100 + move : 100;
        return { time, open: 100, high: Math.max(100, close), low: Math.min(100, close), close };
      });
    },
  };
  return { p, asked };
}

describe('search: market data', () => {
  it('ranks top gainers across sources: 24h from the lists where they have it, other windows and other sources from bars', async () => {
    const binance = source('binance', [{ symbol: 'BTCUSDT', move: 2 }, { symbol: 'ETHUSDT', move: -1 }, { symbol: 'SOLUSDT', move: 5 }], { bulk24h: true });
    const ctrader = source('ctrader', [{ symbol: 'XAUUSD', move: 3 }, { symbol: 'EURUSD', move: 0.5 }]);
    const data = new MarketData(() => [binance.p, ctrader.p]);
    const updates: MoversResult[] = [];
    await data.movers('24h', 'gainers', () => true, 10, (r) => updates.push(r));
    const last = updates.at(-1)!;
    expect(last.list.map((m) => `${m.providerId}:${m.symbol}`)).toEqual(['binance:SOLUSDT', 'ctrader:XAUUSD', 'binance:BTCUSDT', 'ctrader:EURUSD']);
    expect(last.list[1].change).toBeCloseTo(3, 6);
    expect(last.list[1].price).toBe(103); // a list without prices: the bars give it
    expect(last.filling).toEqual([]);
    // Binance's 24h came with its list; only cTrader's markets needed bars.
    expect(binance.asked).toEqual([]);
    expect(ctrader.asked.sort()).toEqual(['EURUSD 1h', 'XAUUSD 1h']);

    // An hour: every market from 5-minute bars.
    const hour: MoversResult[] = [];
    await data.movers('1h', 'losers', () => true, 10, (r) => hour.push(r));
    expect(hour.at(-1)!.list.map((m) => m.symbol)).toEqual(['ETHUSDT']);
    expect(binance.asked).toHaveLength(3);
  });

  it('ranks the busiest markets of each source that the filter keeps (a category: its busiest)', async () => {
    const many = Array.from({ length: MOVERS_PER_SOURCE + 20 }, (_, i) => ({ symbol: `S${i}`, move: i + 1 }));
    const big = source('hyperliquid', many);
    const data = new MarketData(() => [big.p]);
    let last: MoversResult | null = null;
    await data.movers('4h', 'gainers', (m) => m.symbol !== 'S5', 500, (r) => (last = r));
    // S5 left out, so the first 300 others: S0…S300 without S5.
    expect(big.asked).toHaveLength(MOVERS_PER_SOURCE);
    expect(big.asked).not.toContain('S5 5m');
    expect(last!.list).toHaveLength(MOVERS_PER_SOURCE);
    expect(last!.list[0].symbol).toBe(`S${MOVERS_PER_SOURCE}`);
  });

  it('drops the waiting requests of a view that moved on, and caches the bars it got', async () => {
    const slow = source('ctrader', Array.from({ length: 30 }, (_, i) => ({ symbol: `S${i}`, move: 1 })), { delayMs: 5 });
    const data = new MarketData(() => [slow.p]);
    const run = data.movers('7d', 'gainers', () => true, 50, () => {});
    await new Promise((r) => setTimeout(r, 30));
    data.cancel('movers');
    await run;
    // cTrader goes one request at a time: the rest never went.
    expect(slow.asked.length).toBeLessThan(30);
    const before = slow.asked.length;
    await data.recentBars(slow.p, 'S0', '1h', 170, 'detail');
    await data.recentBars(slow.p, 'S0', '1h', 26, 'rows'); // fewer bars of the same: from the cache
    expect(slow.asked.length - before).toBeLessThanOrEqual(1);
  });
});
