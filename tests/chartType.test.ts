import { describe, expect, it } from 'vitest';
import { heikinAshi, nextHeikinAshi } from '../src/chart/heikinAshi';
import { chartTypeKey, loadChartType, saveChartType } from '../src/chart/chartType';
import type { Candle } from '../src/types';

const bar = (time: number, open: number, high: number, low: number, close: number): Candle => ({ time, open, high, low, close });

// Worked out by hand:
//   1: close (10+12+9+11)/4 = 10.5, open (10+11)/2 = 10.5 (the first bar: its own open and close),
//      high max(12, 10.5, 10.5) = 12, low min(9, 10.5, 10.5) = 9
//   2: close (11+14+10+13)/4 = 12, open (10.5+10.5)/2 = 10.5, high 14, low min(10, 10.5, 12) = 10
//   3: close (13+13.5+11+11.5)/4 = 12.25, open (10.5+12)/2 = 11.25, high 13.5, low 11
//   4: close (11.5+11.6+11.4+11.5)/4 = 11.5, open (11.25+12.25)/2 = 11.75: above the real high,
//      so high = 11.75; low min(11.4, 11.75, 11.5) = 11.4
const REAL = [bar(1, 10, 12, 9, 11), bar(2, 11, 14, 10, 13), bar(3, 13, 13.5, 11, 11.5), bar(4, 11.5, 11.6, 11.4, 11.5)];
const HA = [
  { time: 1, open: 10.5, high: 12, low: 9, close: 10.5 },
  { time: 2, open: 10.5, high: 14, low: 10, close: 12 },
  { time: 3, open: 11.25, high: 13.5, low: 11, close: 12.25 },
  { time: 4, open: 11.75, high: 11.75, low: 11.4, close: 11.5 },
];

describe('Heikin Ashi', () => {
  it('works out the bars as TradingView does', () => {
    const ha = heikinAshi(REAL);
    expect(ha).toHaveLength(4);
    ha.forEach((h, i) => {
      expect(h.time).toBe(HA[i].time);
      expect(h.open).toBeCloseTo(HA[i].open, 10);
      expect(h.high).toBeCloseTo(HA[i].high, 10);
      expect(h.low).toBeCloseTo(HA[i].low, 10);
      expect(h.close).toBeCloseTo(HA[i].close, 10);
    });
  });

  it('can reach past the real bar (its open is the last HA bar’s middle)', () => {
    const last = heikinAshi(REAL)[3];
    expect(last.high).toBeGreaterThan(REAL[3].high);
  });

  it('gives the same bars one at a time, as live prices come', () => {
    let prev = nextHeikinAshi(undefined, REAL[0]);
    for (let i = 1; i < REAL.length; i++) {
      // A forming bar first (a price on the way), then its final prices.
      nextHeikinAshi(prev, { ...REAL[i], close: REAL[i].open });
      prev = nextHeikinAshi(prev, REAL[i]);
    }
    expect(prev).toEqual(heikinAshi(REAL)[3]);
  });

  it('has nothing for no bars', () => {
    expect(heikinAshi([])).toEqual([]);
  });
});

describe('chart type per panel', () => {
  const storage = (): Storage => {
    const m = new Map<string, string>();
    return {
      getItem: (k) => m.get(k) ?? null,
      setItem: (k, v) => void m.set(k, v),
      removeItem: (k) => void m.delete(k),
      clear: () => m.clear(),
      key: () => null,
      get length() {
        return m.size;
      },
    };
  };

  it('is kept by the panel’s place, candles when nothing (or nonsense) is saved', () => {
    const s = storage();
    expect(loadChartType(0, s)).toBe('candles');
    saveChartType(0, 'heikinashi', s);
    saveChartType(2, 'line', s);
    expect(loadChartType(0, s)).toBe('heikinashi');
    expect(loadChartType(1, s)).toBe('candles');
    expect(loadChartType(2, s)).toBe('line');
    expect(chartTypeKey(0)).toBe('chartdesk:chartType');
    expect(chartTypeKey(2)).toBe('chartdesk:chartType:3');
    s.setItem(chartTypeKey(1), 'renko');
    expect(loadChartType(1, s)).toBe('candles');
  });
});
