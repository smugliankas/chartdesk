import type { Candle } from '../types';
import { volumeProfile, type VolumeProfile } from '../indicators/volumeProfile';
import { PROFILE_DEFAULTS, PROFILE_RANGES, type ProfileDrawing } from './model';

/** A fixed range volume profile's settings, each within its range (older or hand-edited saves included). */
export function profileSettings(d: ProfileDrawing): { rows: number; valueArea: number; widthPct: number; upColor: string; downColor: string } {
  const clamp = (v: number | undefined, fallback: number, [lo, hi]: readonly [number, number]) =>
    Number.isFinite(v) ? Math.min(hi, Math.max(lo, v!)) : fallback;
  return {
    rows: Math.round(clamp(d.rows, PROFILE_DEFAULTS.rows, PROFILE_RANGES.rows)),
    valueArea: clamp(d.valueArea, PROFILE_DEFAULTS.valueArea, PROFILE_RANGES.valueArea),
    widthPct: clamp(d.widthPct, PROFILE_DEFAULTS.widthPct, PROFILE_RANGES.widthPct),
    upColor: d.upColor ?? PROFILE_DEFAULTS.upColor,
    downColor: d.downColor ?? PROFILE_DEFAULTS.downColor,
  };
}

/** The bars (first and last index) whose times lie from `t1` to `t2`, either way round; null when none do. */
export function barsBetween(candles: readonly Candle[], t1: number, t2: number): { from: number; to: number } | null {
  const lo = Math.min(t1, t2);
  const hi = Math.max(t1, t2);
  // The first bar at or after `lo`, then the last at or before `hi`.
  let a = 0;
  let b = candles.length;
  while (a < b) {
    const mid = (a + b) >> 1;
    if (candles[mid].time < lo) a = mid + 1;
    else b = mid;
  }
  let c = a;
  let d = candles.length;
  while (c < d) {
    const mid = (c + d) >> 1;
    if (candles[mid].time <= hi) c = mid + 1;
    else d = mid;
  }
  const last = c - 1;
  return a <= last ? { from: a, to: last } : null;
}

/**
 * The times a profile covers: a fixed range's from p1 to p2 (earlier first); an anchored one's
 * from its anchor to the last bar (Infinity: it grows with new bars).
 */
export function profileTimes(d: ProfileDrawing): { from: number; to: number } {
  if (d.type === 'avprofile') return { from: d.p.time, to: Infinity };
  return { from: Math.min(d.p1.time, d.p2.time), to: Math.max(d.p1.time, d.p2.time) };
}

/**
 * The profile of the bars the drawing covers (see profileTimes, both ends included), as its
 * settings ask. Null when no bar with volume lies there.
 */
export function rangeProfile(candles: readonly Candle[], d: ProfileDrawing): VolumeProfile | null {
  const { from, to } = profileTimes(d);
  const bars = barsBetween(candles, from, to);
  if (!bars) return null;
  const { rows, valueArea } = profileSettings(d);
  return volumeProfile(candles, bars.from, bars.to, rows, valueArea);
}
