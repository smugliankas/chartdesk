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
  it('gives each new indicator of a kind the next usual length and a color not in use', async () => {
    const { newIndicator, indicatorTitle } = await import('../src/indicators/model');
    const a = newIndicator('ema', [], 'a');
    const b = newIndicator('ema', [a], 'b');
    const c = newIndicator('ema', [a, b], 'c');
    expect([a.length, b.length, c.length]).toEqual([20, 50, 100]);
    // Once the usual and the other common lengths are all there, the next free one.
    const many = [20, 50, 100, 200, 9, 10, 21, 30, 34, 55, 89, 144, 150, 233, 300].map((length, i) => ({ ...a, id: `m${i}`, length }));
    expect(newIndicator('ema', many.slice(0, 4), 'x').length).toBe(9);
    expect(newIndicator('ema', many, 'y').length).toBe(301);
    expect(new Set([a.color, b.color, c.color]).size).toBe(3);
    // Each kind counts its own: an MA after an EMA 20 still starts at 20.
    expect(newIndicator('sma', [a], 'z').length).toBe(20);
    expect(indicatorTitle(a)).toBe('EMA 20 close');
    expect(indicatorTitle(newIndicator('bb', [], 'd'))).toBe('BB 20 close 2');
    expect(indicatorTitle(newIndicator('vwap', [], 'e'))).toBe('VWAP hlc3');
  });
});
