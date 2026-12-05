import { afterEach, describe, expect, it, vi } from 'vitest';
import { coinOf, HyperliquidProvider, MARKETS, MAX_BARS, priceDecimals, symbolOf } from '../src/providers/hyperliquid';

interface Query {
  type: string;
  dex?: string;
  req?: { coin: string; interval: string; startTime: number; endTime: number };
}

/** Answers Hyperliquid's POST /info queries with the body returned for each one. */
function mockInfo(answer: (q: Query) => unknown): Query[] {
  const queries: Query[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: { method?: string; body?: string }) => {
    expect(url).toBe('https://api.hyperliquid.xyz/info');
    expect(init?.method).toBe('POST');
    const q = JSON.parse(init!.body!) as Query;
    queries.push(q);
    return { ok: true, json: async () => answer(q) };
  });
  return queries;
}

const META = { universe: [
  { name: 'xyz:XYZ100', szDecimals: 4 },
  { name: 'xyz:AAPL', szDecimals: 3 },
  { name: 'xyz:TSLA', szDecimals: 3 },
  { name: 'xyz:GOLD', szDecimals: 4 },
  { name: 'xyz:EUR', szDecimals: 1 },
  { name: 'xyz:DXY', szDecimals: 2, isDelisted: true },
] };

const CTXS = [
  { markPx: '26500', midPx: '26500', prevDayPx: '26000', dayNtlVlm: '500' },
  { markPx: '345', midPx: '345', prevDayPx: '345', dayNtlVlm: '20' },
  { markPx: '400', midPx: '400', prevDayPx: '400', dayNtlVlm: '90' },
  { markPx: '3800', midPx: '3800', prevDayPx: '3800', dayNtlVlm: '900' },
  { markPx: '1.08', midPx: '1.08', prevDayPx: '1.08', dayNtlVlm: '10' },
  { markPx: '97', prevDayPx: '97', dayNtlVlm: '0' },
];

function markets(q: Query, candles: unknown[] = []): unknown {
  if (q.type === 'meta') return META;
  if (q.type === 'metaAndAssetCtxs') return [META, CTXS];
  return candles;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Hyperliquid', () => {
  it('names markets the way brokers do, and maps them back to its coins', () => {
    expect(symbolOf('XYZ100')).toBe('NAS100');
    expect(symbolOf('GOLD')).toBe('XAUUSD');
    expect(symbolOf('JPY')).toBe('USDJPY');
    expect(symbolOf('AAPL')).toBe('AAPL');
    expect(coinOf('NAS100')).toBe('xyz:XYZ100');
    expect(coinOf('xauusd')).toBe('xyz:GOLD');
    expect(coinOf('USOIL')).toBe('xyz:CL');
    expect(coinOf('AAPL')).toBe('xyz:AAPL');
    expect(coinOf('XYZ:GOLD')).toBe('xyz:GOLD'); // the form an unreleased build saved
  });

  it('never gives a market a symbol that is another market code', () => {
    const symbols = Object.values(MARKETS).flatMap((m) => (m.symbol ? [m.symbol] : []));
    expect(new Set(symbols).size).toBe(symbols.length);
    for (const s of symbols) expect(MARKETS[s]).toBeUndefined();
  });

  it('asks for the last 5,000 bars of the right coin and returns them oldest first', async () => {
    vi.useFakeTimers({ now: 1_796_479_200_000, toFake: ['Date'] });
    const row = (t: number, o: string) => ({ t, T: t + 3_599_999, s: 'xyz:GOLD', i: '1h', o, h: '5', l: '1', c: '3', v: '7', n: 2 });
    const queries = mockInfo((q) => markets(q, [row(3_600_000, '2'), row(7_200_000, '4')]));
    const c = await new HyperliquidProvider().getCandles('XAUUSD', '1h');
    expect(c).toEqual([
      { time: 3600, open: 2, high: 5, low: 1, close: 3, volume: 7 },
      { time: 7200, open: 4, high: 5, low: 1, close: 3, volume: 7 },
    ]);
    expect(queries).toHaveLength(1);
    expect(queries[0].req).toEqual({
      coin: 'xyz:GOLD',
      interval: '1h',
      startTime: 1_796_479_200_000 - MAX_BARS * 3_600_000,
      endTime: 1_796_479_200_000,
    });
  });

  it('leaves out the bar a time falls in when asking for bars before it', async () => {
    const row = (t: number) => ({ t, T: t + 59_999, s: 'xyz:EUR', i: '1m', o: '1', h: '1', l: '1', c: '1', v: '1', n: 1 });
    const queries = mockInfo((q) => markets(q, [row(60_000), row(120_000)]));
    const c = await new HyperliquidProvider().getCandlesBefore('EURUSD', '1m', 120);
    expect(c.map((x) => x.time)).toEqual([60]);
    expect(queries[0].req).toMatchObject({ coin: 'xyz:EUR', startTime: 0, endTime: 119_999 });
  });

  it('lists indices, forex and metals first, then stocks by volume, without delisted ones', async () => {
    mockInfo((q) => markets(q));
    const p = new HyperliquidProvider();
    const all = await p.searchSymbols('');
    expect(all.map((s) => [s.symbol, s.name, s.detail])).toEqual([
      ['NAS100', 'Nasdaq-100', '+1.92%'],
      ['XAUUSD', 'Gold', '+0.00%'],
      ['EURUSD', 'EUR / USD', '+0.00%'],
      ['TSLA', undefined, '+0.00%'],
      ['AAPL', undefined, '+0.00%'],
    ]);
    const first = async (q: string) => (await p.searchSymbols(q))[0]?.symbol;
    expect(await first('xau')).toBe('XAUUSD');
    expect(await first('gold')).toBe('XAUUSD');
    expect(await first('nas')).toBe('NAS100');
    expect(await first('nasdaq')).toBe('NAS100');
    expect(await first('eur')).toBe('EURUSD');
    expect(await first('dxy')).toBeUndefined();
  });

  it('shows prices with at most 5 significant figures and 6 − szDecimals decimals', () => {
    expect(priceDecimals(26515, 4)).toBe(0);
    expect(priceDecimals(3782.1, 4)).toBe(1);
    expect(priceDecimals(1.0845, 1)).toBe(4);
    expect(priceDecimals(0.012345, 0)).toBe(6);
    expect(priceDecimals(0.012345, 4)).toBe(2);
  });

  it('says so when a market does not exist', async () => {
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      const q = JSON.parse(init.body) as Query;
      if (q.type === 'meta') return { ok: true, json: async () => META };
      return { ok: false, status: 500, statusText: 'Internal Server Error', json: async () => null };
    });
    await expect(new HyperliquidProvider().getCandles('btc', '1h')).rejects.toThrow('Hyperliquid has no market BTC.');
    await expect(new HyperliquidProvider().getCandles('XAUUSD', '1h')).rejects.toThrow('Hyperliquid: Internal Server Error');
  });

  it('reports when Hyperliquid answers with an error', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 422, statusText: 'Unprocessable Entity', json: async () => { throw new Error('not json'); } }));
    await expect(new HyperliquidProvider().getCandles('NOPE', '1h')).rejects.toThrow('Hyperliquid: Unprocessable Entity');
  });
});
