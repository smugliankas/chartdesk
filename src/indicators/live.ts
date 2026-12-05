/**
 * Indicator values that can be brought up to date one bar at a time. A full pass works them out
 * with math.ts; after that, a new price only touches the last bar (and a new bar the one before
 * it), so a live tick costs a few steps instead of a pass over every bar on the chart.
 *
 * Each step uses the same formulas as math.ts (Pine's), so the values match a full pass.
 */

import type { Candle } from '../types';
import { atr, bollinger, ema, macd, rma, rsi, sma, sourceOf, stochastic, supertrend, vwap, type Source } from './math';
import { NUMBER_DEFAULTS, type IndicatorConfig } from './model';

type Line = (number | null)[];

function sourceAt(c: Candle, source: Source): number {
  switch (source) {
    case 'open':
      return c.open;
    case 'high':
      return c.high;
    case 'low':
      return c.low;
    case 'hl2':
      return (c.high + c.low) / 2;
    case 'hlc3':
      return (c.high + c.low + c.close) / 3;
    case 'ohlc4':
      return (c.open + c.high + c.low + c.close) / 4;
    default:
      return c.close;
  }
}

/** Mean of values[i - n + 1 .. i], or null before there are n values. */
function meanAt(values: readonly number[], i: number, n: number): number | null {
  if (i < n - 1) return null;
  let sum = 0;
  for (let k = i - n + 1; k <= i; k++) sum += values[k];
  return sum / n;
}

/** One step of an EMA/RMA (see math.ts `smoothed`): needs the value at i - 1. */
function smoothedAt(values: readonly number[], out: Line, i: number, n: number, alpha: number): number | null {
  if (i < n - 1) return null;
  if (i === n - 1) return meanAt(values, i, n);
  const prev = out[i - 1];
  return prev === null ? null : alpha * values[i] + (1 - alpha) * prev;
}

/** The values of one indicator, kept between ticks. */
export class LiveIndicator {
  /** One list of values per line, one value per bar. */
  lines: Line[] = [];
  private src: number[] = [];
  // RSI: the gains and losses and their Wilder averages (index i is the move into bar i).
  private up: number[] = [];
  private down: number[] = [];
  private avgUp: Line = [];
  private avgDown: Line = [];
  // VWAP: running price × volume and volume since the day started.
  private pv: number[] = [];
  private vol: number[] = [];

  constructor(readonly config: IndicatorConfig) {}

  /** Works out every bar. */
  full(candles: readonly Candle[]): Line[] {
    const c = this.config;
    this.src = sourceOf(candles, c.source);
    const src = this.src;
    switch (c.kind) {
      case 'ma':
        // Lines turned off are skipped (an empty list), so they cost nothing.
        this.lines = (c.lines ?? []).map((l) => (!l.on ? [] : l.type === 'ema' ? ema(src, l.length) : sma(src, l.length)));
        break;
      case 'rsi': {
        this.up = [0];
        this.down = [0];
        for (let i = 1; i < src.length; i++) {
          const change = src[i] - src[i - 1];
          this.up.push(Math.max(change, 0));
          this.down.push(Math.max(-change, 0));
        }
        // Wilder's averages over the moves (which start at bar 1), shifted back in line with the bars.
        this.avgUp = [null, ...rma(this.up.slice(1), c.length)];
        this.avgDown = [null, ...rma(this.down.slice(1), c.length)];
        this.lines = [rsi(src, c.length)];
        break;
      }
      case 'vwap': {
        this.pv = [];
        this.vol = [];
        for (let i = 0; i < candles.length; i++) this.vwapStep(candles, i);
        this.lines = [vwap(candles, c.source)];
        break;
      }
      case 'bb': {
        const b = bollinger(src, c.length, c.mult);
        this.lines = [b.basis, b.upper, b.lower];
        break;
      }
      case 'macd': {
        const m = macd(src, c.length, c.slow ?? NUMBER_DEFAULTS.slow, c.signal ?? NUMBER_DEFAULTS.signal);
        this.lines = [m.histogram, m.macd, m.signal];
        break;
      }
      case 'stoch': {
        const st = stochastic(candles, c.length, c.kSmooth ?? NUMBER_DEFAULTS.kSmooth, c.dSmooth ?? NUMBER_DEFAULTS.dSmooth);
        this.lines = [st.k, st.d];
        break;
      }
      case 'atr':
        this.lines = [atr(candles, c.length)];
        break;
      case 'supertrend': {
        const st = supertrend(candles, c.length, c.mult);
        this.lines = [st.up, st.down];
        break;
      }
      default:
        this.lines = [];
    }
    return this.lines;
  }

  /** Works out bars `from` to the end again (the bars before it have not changed). */
  update(candles: readonly Candle[], from: number): Line[] {
    const c = this.config;
    // These look back over averages of averages: a full pass (a few thousand steps) is quick
    // enough for a live price, and can't drift from it.
    if (c.kind === 'macd' || c.kind === 'stoch' || c.kind === 'atr' || c.kind === 'supertrend') return this.full(candles);
    for (let i = Math.max(0, from); i < candles.length; i++) {
      this.src[i] = sourceAt(candles[i], c.source);
      switch (c.kind) {
        case 'ma':
          (c.lines ?? []).forEach((l, k) => {
            if (!l.on) return;
            this.lines[k][i] = l.type === 'ema' ? smoothedAt(this.src, this.lines[k], i, l.length, 2 / (l.length + 1)) : meanAt(this.src, i, l.length);
          });
          break;
        case 'rsi':
          this.rsiStep(i);
          break;
        case 'vwap':
          this.vwapStep(candles, i);
          this.lines[0][i] = this.vol[i] > 0 ? this.pv[i] / this.vol[i] : null;
          break;
        case 'bb': {
          const basis = meanAt(this.src, i, c.length);
          let dev: number | null = null;
          if (basis !== null) {
            let sum = 0;
            for (let k = i - c.length + 1; k <= i; k++) sum += (this.src[k] - basis) ** 2;
            dev = Math.sqrt(sum / c.length);
          }
          this.lines[0][i] = basis;
          this.lines[1][i] = basis === null || dev === null ? null : basis + c.mult * dev;
          this.lines[2][i] = basis === null || dev === null ? null : basis - c.mult * dev;
          break;
        }
      }
    }
    // The lists end at the last bar (a shorter history after a reload).
    for (const line of this.lines) if (line.length > candles.length) line.length = candles.length;
    return this.lines;
  }

  private rsiStep(i: number): void {
    const n = this.config.length;
    if (i === 0) {
      this.up[0] = 0;
      this.down[0] = 0;
      this.avgUp[0] = null;
      this.avgDown[0] = null;
      this.lines[0][0] = null;
      return;
    }
    const change = this.src[i] - this.src[i - 1];
    this.up[i] = Math.max(change, 0);
    this.down[i] = Math.max(-change, 0);
    // The moves start at bar 1, so their n-th one is bar n.
    const j = i - 1;
    const step = (moves: number[], avg: Line): number | null => {
      if (j < n - 1) return null;
      if (j === n - 1) {
        let sum = 0;
        for (let k = 1; k <= n; k++) sum += moves[k];
        return sum / n;
      }
      const prev = avg[i - 1];
      return prev === null ? null : (1 / n) * moves[i] + (1 - 1 / n) * prev;
    };
    this.avgUp[i] = step(this.up, this.avgUp);
    this.avgDown[i] = step(this.down, this.avgDown);
    const u = this.avgUp[i];
    const d = this.avgDown[i];
    this.lines[0][i] = u === null || d === null ? null : d === 0 ? 100 : u === 0 ? 0 : 100 - 100 / (1 + u / d);
  }

  private vwapStep(candles: readonly Candle[], i: number): void {
    const v = candles[i].volume ?? 0;
    const price = sourceAt(candles[i], this.config.source);
    const sameDay = i > 0 && Math.floor(candles[i].time / 86_400) === Math.floor(candles[i - 1].time / 86_400);
    this.pv[i] = (sameDay ? this.pv[i - 1] : 0) + price * v;
    this.vol[i] = (sameDay ? this.vol[i - 1] : 0) + v;
  }
}
