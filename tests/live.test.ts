import { describe, expect, it } from 'vitest';
import { LiveIndicator } from '../src/indicators/live';
import { newIndicator, type IndicatorConfig, type IndicatorKind } from '../src/indicators/model';
import type { Candle } from '../src/types';

/** A random walk of hourly bars, crossing a day boundary (for VWAP). */
function bars(n: number, seed = 7): Candle[] {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out: Candle[] = [];
  let p = 100;
  for (let i = 0; i < n; i++) {
    const open = p;
    const close = p * (1 + (rnd() - 0.5) * 0.02);
    out.push({ time: 1_700_000_000 + i * 3600, open, high: Math.max(open, close) * 1.003, low: Math.min(open, close) * 0.997, close, volume: rnd() * 100 });
    p = close;
  }
  return out;
}

function config(kind: IndicatorKind): IndicatorConfig {
  const c = newIndicator(kind, [], 'x');
  // Every moving average line on, so EMA and MA of several lengths are checked.
  if (kind === 'ma') c.lines = c.lines!.map((l) => ({ ...l, on: true }));
  return c;
}

function expectSame(a: (number | null)[][], b: (number | null)[][]): void {
  expect(a.length).toBe(b.length);
  a.forEach((line, k) => {
    expect(line.length).toBe(b[k].length);
    line.forEach((v, i) => {
      const w = b[k][i];
      if (v === null || w === null) expect([k, i, v]).toEqual([k, i, w]);
      else expect(Math.abs(v - w)).toBeLessThan(1e-9 * Math.max(1, Math.abs(w)));
    });
  });
}

describe('live indicator values', () => {
  for (const kind of ['ma', 'bb', 'rsi', 'vwap'] as IndicatorKind[]) {
    it(`${kind}: bar-by-bar updates match a full pass`, () => {
      const all = bars(260);
      const live = new LiveIndicator(config(kind));
      let candles = all.slice(0, 230);
      live.full(candles);
      for (let i = 230; i < all.length; i++) {
        // The last bar moves a few times (live prices)…
        for (const f of [1.001, 0.998, 1.0005]) {
          const last = candles[candles.length - 1];
          candles = [...candles.slice(0, -1), { ...last, close: last.close * f, high: Math.max(last.high, last.close * f), low: Math.min(last.low, last.close * f) }];
          live.update(candles, candles.length - 1);
          expectSame(live.lines, new LiveIndicator(live.config).full(candles));
        }
        // …then a new bar comes in.
        candles = [...candles, all[i]];
        live.update(candles, candles.length - 2);
        expectSame(live.lines, new LiveIndicator(live.config).full(candles));
      }
    });
  }

  it('works from the very first bars (before there is enough data for a value)', () => {
    const all = bars(40);
    const live = new LiveIndicator(config('rsi'));
    let candles = all.slice(0, 1);
    live.full(candles);
    for (let i = 1; i < all.length; i++) {
      candles = all.slice(0, i + 1);
      live.update(candles, i - 1);
      expectSame(live.lines, new LiveIndicator(live.config).full(candles));
    }
  });
});
