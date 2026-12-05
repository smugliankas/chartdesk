import { describe, expect, it } from 'vitest';
import { atr, bollinger, ema, macd, rma, rsi, sma, sourceOf, stdev, stochastic, supertrend, trueRange, vwap } from '../src/indicators/math';
import { indicatorTitle, macdBarColor, newIndicator } from '../src/indicators/model';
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

describe('oscillators', () => {
  const hlc = (rows: [number, number, number][]): Candle[] => rows.map(([high, low, close], i) => ({ time: i * 60, open: close, high, low, close }));
  const bars = hlc([
    [10, 8, 9],
    [12, 9, 11],
    [11, 10, 10.5],
    [13, 10, 12],
  ]);

  it("ATR: Wilder's average of the true range, which reaches back to a gap's previous close", () => {
    expect(trueRange(bars)).toEqual([2, 3, 1, 3]);
    // A gap up: from the previous close 9 to the high 15 is more than the bar's own range.
    expect(trueRange(hlc([[10, 8, 9], [15, 14, 14.5]]))).toEqual([2, 6]);
    expect(atr(bars, 2)).toEqual([null, 2.5, 1.75, 2.375]);
  });

  it('Stochastic: where the close sits in the recent range, %D its average', () => {
    const { k, d } = stochastic(bars, 3, 1, 2);
    // Bar 2: range 8 to 12, close 10.5. Bar 3: range 9 to 13, close 12.
    expect(k).toEqual([null, null, 62.5, 75]);
    expect(d).toEqual([null, null, null, 68.75]);
    // %K smoothed over 2 bars.
    expect(stochastic(bars, 3, 2, 1).k).toEqual([null, null, null, 68.75]);
    // A flat stretch has no place in its range.
    const flat = hlc([
      [5, 5, 5],
      [5, 5, 5],
      [6, 4, 5],
    ]);
    expect(stochastic(flat, 2, 1, 1).k).toEqual([null, null, 50]);
  });

  it('MACD: fast EMA less slow EMA; the signal is an EMA of it from its first value', () => {
    const values = Array.from({ length: 30 }, (_, i) => 100 + 10 * Math.sin(i / 3));
    const m = macd(values, 3, 5, 2);
    const fast = ema(values, 3);
    const slow = ema(values, 5);
    expect(m.macd.slice(0, 4)).toEqual([null, null, null, null]);
    for (let i = 4; i < 30; i++) expect(m.macd[i]).toBeCloseTo(fast[i]! - slow[i]!, 10);
    // The signal's first value is the mean of the first two MACD values, then the EMA.
    expect(m.signal[4]).toBeNull();
    expect(m.signal[5]).toBeCloseTo((m.macd[4]! + m.macd[5]!) / 2, 10);
    expect(m.signal[6]).toBeCloseTo((2 / 3) * m.macd[6]! + (1 / 3) * m.signal[5]!, 10);
    for (let i = 5; i < 30; i++) expect(m.histogram[i]).toBeCloseTo(m.macd[i]! - m.signal[i]!, 10);
  });

  it('Supertrend: starts down, turns up on a close over the upper band, holds its band, turns back down', () => {
    const st = supertrend(
      hlc([
        [11, 9, 10],
        [13, 11, 12.5],
        [12, 10, 10.5],
        [10, 7, 7.5],
      ]),
      1,
      1,
    );
    // Bar 0: down at the upper band 12. Bar 1 closes over it (12.5): up, at the lower band 9.
    // Bar 2's lower band (8.5) would loosen: it stays at 9. Bar 3 closes under 9: down at 12.
    expect(st.up).toEqual([null, 9, 9, null]);
    expect(st.down).toEqual([12, null, null, 12]);
  });

  it('MACD histogram colors: green above zero, red below, paler as bars shrink', () => {
    expect(macdBarColor(2, 1)).toBe('#26a69a');
    expect(macdBarColor(1, 2)).toBe('#b2dfdb');
    expect(macdBarColor(-2, -1)).toBe('#ff5252');
    expect(macdBarColor(-1, -2)).toBe('#ffcdd2');
  });

  it("start with TradingView's settings and name themselves like it", () => {
    expect(indicatorTitle(newIndicator('macd', [], 'a'))).toBe('MACD 12 26 close 9');
    expect(indicatorTitle(newIndicator('stoch', [], 'b'))).toBe('Stoch 14 1 3');
    expect(indicatorTitle(newIndicator('atr', [], 'c'))).toBe('ATR 14');
    expect(indicatorTitle(newIndicator('supertrend', [], 'd'))).toBe('Supertrend 10 3');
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
