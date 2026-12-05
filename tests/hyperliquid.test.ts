import { afterEach, describe, expect, it, vi } from 'vitest';
import { HyperliquidProvider, MAX_BARS, priceDecimals } from '../src/providers/hyperliquid';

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

const META: Record<string, unknown> = {
  xyz: { universe: [
    { name: 'xyz:XYZ100', szDecimals: 4 },
    { name: 'xyz:GOLD', szDecimals: 4 },
    { name: 'xyz:EUR', szDecimals: 1 },
    { name: 'xyz:DXY', szDecimals: 2, isDelisted: true },
    { name: 'xyz:AAPL', szDecimals: 3 },
  ] },
  '': { universe: [
    { name: 'BTC', szDecimals: 5 },
    { name: 'kPEPE', szDecimals: 0 },
  ] },
};

const CTXS: Record<string, unknown[]> = {
  xyz: [
    { markPx: '26500', midPx: '26500', prevDayPx: '26000', dayNtlVlm: '500' },
    { markPx: '3800', midPx: '3800', prevDayPx: '3800', dayNtlVlm: '900' },
    { markPx: '1.08', midPx: '1.08', prevDayPx: '1.08', dayNtlVlm: '10' },
    { markPx: '97', prevDayPx: '97', dayNtlVlm: '0' },
    { markPx: '345', midPx: '345', prevDayPx: '345', dayNtlVlm: '20' },
  ],
  '': [
    { markPx: '90000', midPx: '90000', prevDayPx: '90000', dayNtlVlm: '99999' },
    { markPx: '0.01', midPx: '0.01', prevDayPx: '0.01', dayNtlVlm: '5' },
  ],
};

function markets(q: Query, candles: unknown[] = []): unknown {
  if (q.type === 'meta') return META[q.dex ?? ''];
  if (q.type === 'metaAndAssetCtxs') return [META[q.dex ?? ''], CTXS[q.dex ?? '']];
  return candles;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Hyperliquid', () => {
  it('asks for the last 5,000 bars by its own case-sensitive name and returns them oldest first', async () => {
    vi.useFakeTimers({ now: 1_796_479_200_000, toFake: ['Date'] });
    const row = (t: number, o: string) => ({ t, T: t + 3_599_999, s: 'xyz:GOLD', i: '1h', o, h: '5', l: '1', c: '3', v: '7', n: 2 });
    const queries = mockInfo((q) => markets(q, [row(3_600_000, '2'), row(7_200_000, '4')]));
    const p = new HyperliquidProvider();
    const c = await p.getCandles('XYZ:GOLD', '1h');
    expect(c).toEqual([
      { time: 3600, open: 2, high: 5, low: 1, close: 3, volume: 7 },
      { time: 7200, open: 4, high: 5, low: 1, close: 3, volume: 7 },
    ]);
    const req = queries.find((q) => q.type === 'candleSnapshot')!.req!;
    expect(req).toEqual({ coin: 'xyz:GOLD', interval: '1h', startTime: 1_796_479_200_000 - MAX_BARS * 3_600_000, endTime: 1_796_479_200_000 });

    await p.getCandles('KPEPE', '1d');
    expect(queries.filter((q) => q.type === 'candleSnapshot')[1].req!.coin).toBe('kPEPE');
  });

  it('leaves out the bar a time falls in when asking for bars before it', async () => {
    const row = (t: number) => ({ t, T: t + 59_999, s: 'BTC', i: '1m', o: '1', h: '1', l: '1', c: '1', v: '1', n: 1 });
    const queries = mockInfo((q) => markets(q, [row(60_000), row(120_000)]));
    const c = await new HyperliquidProvider().getCandlesBefore('BTC', '1m', 120);
    expect(c.map((x) => x.time)).toEqual([60]);
    const req = queries.find((q) => q.type === 'candleSnapshot')!.req!;
    expect(req.endTime).toBe(119_999);
    expect(req.startTime).toBe(0);
  });

  it('lists trade.xyz markets first with plain names, busiest first, without delisted ones', async () => {
    mockInfo((q) => markets(q));
    const p = new HyperliquidProvider();
    const all = await p.searchSymbols('');
    expect(all.map((s) => [s.symbol, s.name, s.detail])).toEqual([
      ['XYZ:GOLD', 'Gold', '+0.00%'],
      ['XYZ:XYZ100', 'Nasdaq-100', '+1.92%'],
      ['XYZ:AAPL', undefined, '+0.00%'],
      ['XYZ:EUR', 'EUR / USD', '+0.00%'],
      ['BTC', undefined, '+0.00%'],
      ['KPEPE', undefined, '+0.00%'],
    ]);
    expect((await p.searchSymbols('gold')).map((s) => s.symbol)).toEqual(['XYZ:GOLD']);
    expect((await p.searchSymbols('nasdaq')).map((s) => s.symbol)).toEqual(['XYZ:XYZ100']);
    expect((await p.searchSymbols('eur'))[0].symbol).toBe('XYZ:EUR');
  });

  it('shows prices with at most 5 significant figures and 6 − szDecimals decimals', () => {
    expect(priceDecimals(26515, 4)).toBe(0);
    expect(priceDecimals(3782.1, 4)).toBe(1);
    expect(priceDecimals(1.0845, 1)).toBe(4);
    expect(priceDecimals(0.012345, 0)).toBe(6);
    expect(priceDecimals(0.012345, 4)).toBe(2);
  });

  it('reports when Hyperliquid answers with an error', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 422, statusText: 'Unprocessable Entity', json: async () => { throw new Error('not json'); } }));
    await expect(new HyperliquidProvider().getCandles('NOPE', '1h')).rejects.toThrow('Hyperliquid: Unprocessable Entity');
  });
});
