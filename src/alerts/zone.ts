import type { Rectangle } from '../drawings/model';

/**
 * The price span of a zone alert: a rectangle's top and bottom (an FVG, an order block). Only the
 * prices count: the zone reaches right past the rectangle's end, until price comes back to it
 * (maintainer, 2026-12-26). `topText`/`bottomText` keep the symbol's decimals as shown.
 */
export interface AlertZone {
  top: number;
  bottom: number;
  topText: string;
  bottomText: string;
}

/** A rectangle's top and bottom price, whichever corner was placed first. */
export function zoneOf(d: Pick<Rectangle, 'p1' | 'p2'>): { top: number; bottom: number } {
  return { top: Math.max(d.p1.price, d.p2.price), bottom: Math.min(d.p1.price, d.p2.price) };
}

/** Whether a price is inside the zone, its edges included. */
export function insideZone(price: number, zone: { top: number; bottom: number }): boolean {
  return price >= zone.bottom && price <= zone.top;
}

/**
 * Whether the price, moving from `prev` to `price`, entered the zone from outside: it touched
 * an edge or went into it, or jumped over it (from below its bottom to above its top, or back).
 * A price already inside does not enter: it has to leave first.
 */
export function entersZone(prev: number, price: number, zone: { top: number; bottom: number }): boolean {
  if (insideZone(prev, zone)) return false;
  if (insideZone(price, zone)) return true;
  return (prev < zone.bottom && price > zone.top) || (prev > zone.top && price < zone.bottom);
}
