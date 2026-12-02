import { describe, expect, it } from 'vitest';
import { bollinger, ema, rma, rsi, sma, sourceOf, stdev, vwap } from '../src/indicators/math';
import type { Candle } from '../src/types';

const close = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.0, 46.03, 46.41, 46.22, 45.64];

describe('indicator math', () => {
  it('SMA: the mean of the last n values', () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });

  it('EMA: starts from the mean of the first n, then weighs each value 2 / (n + 1)', () => {
    const e = ema([1, 2, 3, 4, 5], 3);
    expect(e.slice(0, 2)).toEqual([null, null]);
    expect(e[2]).toBe(2);
    expect(e[3]).toBeCloseTo(3); // 0.5 * 4 + 0.5 * 2
    expect(e[4]).toBeCloseTo(4);
  });

  it("RMA: Wilder's average, weight 1 / n", () => {
    const r = rma([2, 4, 6, 8], 2);
    expect(r).toEqual([null, 3, 4.5, 6.25]);
  });

  it("RSI: Wilder's classic 14-period example (values from his book's table)", () => {
    const r = rsi(close, 14);
    expect(r.slice(0, 14).every((v) => v === null)).toBe(true);
    expect(r[14]).toBeCloseTo(70.46, 1);
    expect(r[15]).toBeCloseTo(66.25, 1);
    expect(r[19]).toBeCloseTo(57.92, 0);
  });

  it('RSI: 100 when prices only rise, 0 when they only fall', () => {
    expect(rsi([1, 2, 3, 4], 2).at(-1)).toBe(100);
    expect(rsi([4, 3, 2, 1], 2).at(-1)).toBe(0);
  });

  it('standard deviation and Bollinger Bands', () => {
    expect(stdev([2, 4, 4, 4, 5, 5, 7, 9], 8).at(-1)).toBe(2);
    const bb = bollinger([2, 4, 4, 4, 5, 5, 7, 9], 8, 2);
    expect(bb.basis.at(-1)).toBe(5);
    expect(bb.upper.at(-1)).toBe(9);
    expect(bb.lower.at(-1)).toBe(1);
  });

  it('VWAP: weighted by volume, starting over each day', () => {
    const day = 86_400 * 20_000;
    const bar = (time: number, price: number, volume: number): Candle => ({ time, open: price, high: price, low: price, close: price, volume });
    const v = vwap([bar(day, 10, 1), bar(day + 60, 20, 3), bar(day + 86_400, 50, 2), bar(day + 86_460, 50, 0)]);
    expect(v).toEqual([10, 17.5, 50, 50]);
    expect(vwap([bar(day, 10, 0)])).toEqual([null]);
  });

  it('price sources', () => {
    const c: Candle[] = [{ time: 0, open: 1, high: 4, low: 2, close: 3 }];
    expect(sourceOf(c, 'hl2')).toEqual([3]);
    expect(sourceOf(c, 'hlc3')).toEqual([3]);
    expect(sourceOf(c, 'ohlc4')).toEqual([2.5]);
  });
});

describe('indicator settings', () => {
  it('Moving Averages comes with its usual lines, EMA 20, MA 20 and MA 50 turned on', async () => {
    const { newIndicator, indicatorTitle, maLineName } = await import('../src/indicators/model');
    const ma = newIndicator('ma', [], 'a');
    expect(ma.lines!.filter((l) => l.on).map(maLineName)).toEqual(['EMA 20', 'MA 20', 'MA 50']);
    expect(ma.lines!.map(maLineName)).toEqual(['EMA 9', 'EMA 20', 'EMA 50', 'MA 20', 'MA 50', 'MA 100', 'MA 200']);
    expect(indicatorTitle(ma)).toBe('Moving Averages close');
    expect(indicatorTitle(newIndicator('bb', [], 'd'))).toBe('BB 20 close 2');
    expect(indicatorTitle(newIndicator('vwap', [], 'e'))).toBe('VWAP hlc3');
    expect(indicatorTitle(newIndicator('rsi', [], 'f'))).toBe('RSI 14 close');
  });

  it('gives each new indicator a color not in use', async () => {
    const { newIndicator } = await import('../src/indicators/model');
    const a = newIndicator('bb', [], 'a');
    const b = newIndicator('rsi', [a], 'b');
    expect(a.color).not.toBe(b.color);
  });

  it('turns separate MA and EMA indicators saved before into the lines of one Moving Averages', async () => {
    const { loadIndicators, maLineName } = await import('../src/indicators/model');
    const saved = [
      { id: 'x', kind: 'rsi', length: 14, source: 'close', mult: 2, color: '#111111', width: 2 },
      { id: 'e20', kind: 'ema', length: 20, source: 'close', mult: 2, color: '#123456', width: 2 },
      { id: 's50', kind: 'sma', length: 50, source: 'close', mult: 2, color: '#abcdef', width: 2 },
      { id: 's33', kind: 'sma', length: 33, source: 'close', mult: 2, color: '#000000', width: 2, hidden: true },
    ];
    const storage = { getItem: () => JSON.stringify(saved) } as unknown as Storage;
    const list = loadIndicators(storage);
    expect(list.map((c) => c.kind)).toEqual(['rsi', 'ma']);
    const ma = list[1];
    expect(ma.id).toBe('e20');
    expect(ma.lines!.filter((l) => l.on).map(maLineName)).toEqual(['EMA 20', 'MA 50']);
    expect(ma.lines!.find((l) => maLineName(l) === 'EMA 20')!.color).toBe('#123456');
    // A length that isn't one of the usual lines comes along, off as it was hidden.
    expect(ma.lines!.at(-1)).toEqual({ type: 'sma', length: 33, color: '#000000', on: false });
  });
});
