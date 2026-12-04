/**
 * Previous day, week and month high and low (PDH/PDL, PWH/PWL, PMH/PML).
 *
 * The levels come from the source's own daily, weekly and monthly bars, not from the chart's
 * bars: on a 1-minute chart the previous day may not be loaded in full, and a broker's day
 * starts at its own hour (cTrader's often at 21:00 UTC), which its daily bars already know.
 *
 * Each period's levels are the high and low of the period before it, drawn from the period's
 * start to the next one's. Only periods that have started by the chart's last bar count, so a
 * bar replay shows nothing it couldn't have known then.
 */

import type { Candle, Timeframe } from '../types';
import { TF_SECONDS } from '../types';

export type LevelPeriod = 'day' | 'week' | 'month';

export const LEVEL_PERIODS: readonly LevelPeriod[] = ['day', 'week', 'month'];

/** The source's bars each period's levels are read from. */
export const PERIOD_TIMEFRAME: Record<LevelPeriod, Timeframe> = { day: '1d', week: '1w', month: '1M' };

export const PERIOD_NAMES: Record<LevelPeriod, { name: string; high: string; low: string }> = {
  day: { name: 'Previous day', high: 'PDH', low: 'PDL' },
  week: { name: 'Previous week', high: 'PWH', low: 'PWL' },
  month: { name: 'Previous month', high: 'PMH', low: 'PML' },
};

/** One period's setting: shown or not, and its color. */
export interface LevelDef {
  period: LevelPeriod;
  on: boolean;
  color: string;
}

/** The day and week to start with; the month to turn on. */
export const DEFAULT_LEVELS: readonly LevelDef[] = [
  { period: 'day', on: true, color: '#4f8cff' },
  { period: 'week', on: true, color: '#f5a623' },
  { period: 'month', on: false, color: '#ec407a' },
];

export type LevelLineStyle = 'solid' | 'dashed' | 'dotted';

/** A period's levels: the previous period's high and low, from this period's start to the next one's. */
export interface LevelSegment {
  /** Start of the period (seconds). */
  from: number;
  /** Start of the next period, or undefined for the one still running. */
  to?: number;
  high: number;
  low: number;
}

/**
 * The segments of one period from the source's bars of that period (sorted by time), up to the
 * period running at `until` (the chart's last bar). The last segment is the running one.
 */
export function levelSegments(periodBars: readonly Candle[], until: number): LevelSegment[] {
  const out: LevelSegment[] = [];
  for (let i = 1; i < periodBars.length && periodBars[i].time <= until; i++) {
    const prev = periodBars[i - 1];
    out.push({ from: periodBars[i].time, high: prev.high, low: prev.low });
  }
  for (let k = 0; k + 1 < out.length; k++) out[k].to = out[k + 1].from;
  return out;
}

/** The segment in effect at a time, or undefined before the first. */
export function segmentAt(segments: readonly LevelSegment[], time: number): LevelSegment | undefined {
  let lo = 0;
  let hi = segments.length - 1;
  let found: LevelSegment | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segments[mid].from <= time) {
      found = segments[mid];
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found;
}

/** Whether a period's levels say anything on a chart of this timeframe (not on its own bars or longer ones). */
export function periodShownOn(period: LevelPeriod, chartSeconds: number): boolean {
  return chartSeconds < TF_SECONDS[PERIOD_TIMEFRAME[period]];
}

/**
 * When the period after a period bar starts. A day and a week have fixed lengths (a gap, like a
 * weekend, only means the next bar comes later). A month runs to the same moment of the next
 * calendar month, at the source's own hour: a broker whose March starts at 21:00 UTC on
 * 28 February starts April at 21:00 UTC on 31 March.
 */
export function nextPeriodStart(period: LevelPeriod, start: number): number {
  if (period === 'day') return start + 86400;
  if (period === 'week') return start + 7 * 86400;
  // The month the bar belongs to: its start can be a few hours before the 1st (UTC).
  const d = new Date((start + 12 * 3600) * 1000);
  const first = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000 + (start - first);
}

/**
 * Whether the period bars are behind the chart: its last bar is in a period after their last
 * one, so the period that just ended (whose high and low are now the "previous" ones) was
 * fetched before it was over.
 */
export function periodBarsBehind(period: LevelPeriod, periodBars: readonly Candle[], lastBarTime: number): boolean {
  const last = periodBars[periodBars.length - 1];
  return !!last && lastBarTime >= nextPeriodStart(period, last.time);
}
