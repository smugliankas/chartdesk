import type { Drawing } from './model';

/**
 * The prices and times a selected drawing spans, shown on the scales as TradingView does: its
 * top and bottom on the price scale, its start and end on the time scale, the span between
 * shaded (maintainer, 2026-12-26; long/short do the same in DrawingsPrimitive.positionLabels).
 * Only drawings that cover a stretch of both: not horizontal lines or rays (their price is on the
 * scale already) or one-point marks.
 */
export function scaleSpan(d: Drawing): { top: number; bottom: number; start: number; end: number } | null {
  let prices: number[];
  switch (d.type) {
    case 'rect':
    case 'fib':
    case 'pricerange':
    case 'daterange':
    case 'dprange':
    case 'vprofile':
    case 'trend':
      prices = [d.p1.price, d.p2.price];
      break;
    case 'channel':
      prices = [d.p1.price, d.p2.price, d.p1.price + d.offset, d.p2.price + d.offset];
      break;
    default:
      return null;
  }
  return {
    top: Math.max(...prices),
    bottom: Math.min(...prices),
    start: Math.min(d.p1.time, d.p2.time),
    end: Math.max(d.p1.time, d.p2.time),
  };
}
