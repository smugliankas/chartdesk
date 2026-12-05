import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Candle, Timeframe } from '../src/types';

/** A made-up live source: bars to start with, and the live updates the test sends. */
const source = {
  bars: new Map<string, Candle[]>(),
  listeners: [] as ((c: Candle) => void)[],
  send(c: Candle) {
    for (const fn of this.listeners) fn(c);
  },
};

vi.mock('../src/providers', () => ({
  getProvider: (id: string) => ({
    id,
    name: 'Test',
    freeSymbolInput: true,
    getCandles: async (_symbol: string, tf: Timeframe) => source.bars.get(tf) ?? [],
    subscribe: (_symbol: string, _tf: Timeframe, fn: (c: Candle) => void) => {
      source.listeners.push(fn);
      return () => (source.listeners = source.listeners.filter((x) => x !== fn));
    },
  }),
}));

const { AlertManager, alertDescription } = await import('../src/alerts/AlertManager');
const { IndicatorAlertWatcher } = await import('../src/alerts/IndicatorAlertWatcher');
const { alertLineNames, alertLineValues, crossed, describeCondition } = await import('../src/alerts/indicatorAlerts');
const { newIndicator } = await import('../src/indicators/model');

const H = 3600;
const DAY = 86400;
const bar = (time: number, close: number, open = close): Candle => ({ time, open, high: Math.max(open, close), low: Math.min(open, close), close, volume: 1 });
const settle = () => new Promise((r) => setTimeout(r, 0));

/** Moving Averages with just an MA 2 on. */
function ma2() {
  const c = newIndicator('ma', [], 'm');
  c.lines = [{ type: 'sma', length: 2, color: '#fff', on: true }];
  return c;
}

describe('alert conditions', () => {
  it('crosses like the price alerts: from under to at-or-over is up, from over to at-or-under down', () => {
    expect(crossed('crossUp', -1, 0)).toBe(true);
    expect(crossed('crossUp', 0, 1)).toBe(false);
    expect(crossed('crossDown', 1, -1)).toBe(true);
    expect(crossed('crossDown', -1, 1)).toBe(false);
    expect(crossed('cross', 1, -1) && crossed('cross', -1, 1)).toBe(true);
    expect(crossed('cross', 1, 2)).toBe(false);
  });

  it('names the lines an alert can use', () => {
    expect(alertLineNames(newIndicator('ma', [], 'a'), '1h')).toEqual(['EMA 20', 'MA 20', 'MA 50']);
    expect(alertLineNames(newIndicator('macd', [], 'b'), '1h')).toEqual(['MACD', 'MACD signal', 'MACD histogram']);
    // The previous day's levels say nothing on daily bars: only the week's are left there.
    const levels = newIndicator('levels', [], 'c');
    expect(alertLineNames(levels, '1h')).toEqual(['PDH', 'PDL', 'PWH', 'PWL']);
    expect(alertLineNames(levels, '1d')).toEqual(['PWH', 'PWL']);
  });

  it('gives Supertrend as one line, the one in effect', () => {
    const st = newIndicator('supertrend', [], 's');
    Object.assign(st, { length: 1, mult: 1 });
    const candles = [
      { time: 0, open: 10, high: 11, low: 9, close: 10 },
      { time: H, open: 10, high: 13, low: 11, close: 12.5 },
    ];
    // Down at 12 on the first bar, up at 9 on the second (see the Supertrend test).
    expect(alertLineValues(st, '1h', candles)).toEqual([[12, 9]]);
  });

  it("reads the previous day's high and low from the day bars", () => {
    const levels = newIndicator('levels', [], 'l');
    const days = [{ time: 0, open: 1, high: 110, low: 90, close: 1 }, { time: DAY, open: 1, high: 120, low: 100, close: 1 }];
    const hours = [bar(DAY - H, 1), bar(DAY + H, 1)];
    const [pdh, pdl] = alertLineValues(levels, '1h', hours, new Map([['day', days]]));
    expect(pdh).toEqual([null, 110]);
    expect(pdl).toEqual([null, 90]);
  });

  it('describes itself', () => {
    const spec = { config: ma2(), timeframe: '4h' as const, left: { kind: 'price' as const }, op: 'crossUp' as const, right: { kind: 'line' as const, line: 0 }, onClose: false, decimals: 2 };
    expect(describeCondition(spec)).toBe('Price crossing up MA 2 · 4H');
    expect(describeCondition({ ...spec, onClose: true }, true)).toBe('Price crossed up MA 2 · 4H, bar close');
    const rsi = { ...spec, config: newIndicator('rsi', [], 'r'), left: { kind: 'line' as const, line: 0 }, right: { kind: 'value' as const, value: 30 } };
    expect(describeCondition({ ...rsi, op: 'crossDown' })).toBe('RSI 14 close crossing down 30 · 4H');
  });
});

describe('the indicator alert watcher', () => {
  beforeEach(() => {
    source.listeners = [];
    // Closes 10, 10, 9.5, 9: each of the last two under its MA 2 (9.75, then 9.25).
    source.bars.set('1h', [bar(0, 10), bar(H, 10), bar(2 * H, 9.5), bar(3 * H, 9)]);
  });

  async function setUp(onClose: boolean) {
    const alerts = new AlertManager();
    new IndicatorAlertWatcher(alerts);
    const fired: [string, number][] = [];
    alerts.onTrigger((a, v) => fired.push([alertDescription(a), v]));
    const a = alerts.add({
      providerId: 'test',
      symbol: 'X',
      price: 0,
      priceText: '',
      indicator: { config: ma2(), timeframe: '1h', left: { kind: 'price' }, op: 'crossUp', right: { kind: 'line', line: 0 }, onClose, decimals: 2 },
    });
    await settle();
    return { alerts, fired, a };
  }

  it('fires as the price crosses the line, once', async () => {
    const { alerts, fired, a } = await setUp(false);
    // Still under (9.2 against an MA of 9.35): nothing.
    source.send(bar(3 * H, 9.2, 9));
    expect(fired).toEqual([]);
    // 12 against an MA of 10.75: crossed up.
    source.send(bar(3 * H, 12, 9));
    expect(fired).toEqual([['Price crossing up MA 2 · 1H', 12]]);
    expect(alerts.all.find((x) => x.id === a.id)?.triggeredAt).toBeDefined();
    // Fired alerts are done: its feed is closed.
    expect(source.listeners).toHaveLength(0);
  });

  it('waits for the bar to close when asked, and checks the closed bar', async () => {
    const { fired } = await setUp(true);
    source.send(bar(3 * H, 12, 9));
    expect(fired).toEqual([]);
    // The next bar opens: the bar at 3H closed at 12, over its MA of 10.75 (the one before under its own).
    source.send(bar(4 * H, 12));
    expect(fired).toEqual([['Price crossing up MA 2 · 1H, bar close', 12]]);
  });

  it('does not fire on a crossing that turned back before the bar closed', async () => {
    const { fired } = await setUp(true);
    source.send(bar(3 * H, 12, 9));
    source.send(bar(3 * H, 9, 9));
    source.send(bar(4 * H, 9));
    expect(fired).toEqual([]);
  });
});
