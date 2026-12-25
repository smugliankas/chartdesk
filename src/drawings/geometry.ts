import type { ChartController } from '../chart/ChartController';
import { firstBarFrom } from './anchoredVwap';
import { regressionTrend, rotatedCorners } from './group2';
import type { Drawing, Point } from './model';
import type { Candle } from '../types';

/** A handle the user can grab to reshape a drawing. */
export type HandlePart =
  | 'p1' | 'p2' | 'p3' | 'p' | 'c1' | 'c2' | 'entry' | 'tp' | 'sl' | 'end'
  // A rectangle's other two corners and the middles of its four sides (p1's time side, p2's
  // time side, p1's price side, p2's price side).
  | 'q1' | 'q2' | 'side1' | 'side2' | 'side3' | 'side4'
  // A path's points, by index.
  | `n${number}`;
export type Part = HandlePart | 'body';

/**
 * Grabbable handles of a drawing, in chart coordinates. `midTime` gives the time halfway
 * between two times on screen (bars, not clock time, so weekends don't push a rectangle's
 * side handles off the middle); the plain average without a chart.
 */
export function handlesOf(
  d: Drawing,
  midTime: (a: number, b: number) => number = (a, b) => (a + b) / 2,
): { part: HandlePart; point: Point }[] {
  switch (d.type) {
    case 'rect': {
      // Like TradingView: the four corners and the middle of each side.
      const t = midTime(d.p1.time, d.p2.time);
      const price = (d.p1.price + d.p2.price) / 2;
      return [
        { part: 'p1', point: d.p1 },
        { part: 'p2', point: d.p2 },
        { part: 'q1', point: { time: d.p1.time, price: d.p2.price } },
        { part: 'q2', point: { time: d.p2.time, price: d.p1.price } },
        { part: 'side1', point: { time: d.p1.time, price } },
        { part: 'side2', point: { time: d.p2.time, price } },
        { part: 'side3', point: { time: t, price: d.p1.price } },
        { part: 'side4', point: { time: t, price: d.p2.price } },
      ];
    }
    case 'ellipse': {
      // On the ellipse: the middle of each side of its box.
      const t = midTime(d.p1.time, d.p2.time);
      const price = (d.p1.price + d.p2.price) / 2;
      return [
        { part: 'side1', point: { time: d.p1.time, price } },
        { part: 'side2', point: { time: d.p2.time, price } },
        { part: 'side3', point: { time: t, price: d.p1.price } },
        { part: 'side4', point: { time: t, price: d.p2.price } },
      ];
    }
    case 'trend':
    case 'ray':
    case 'extended':
    case 'arrow':
    case 'fib':
    case 'pricerange':
    case 'daterange':
    case 'dprange':
    case 'vprofile':
    case 'callout':
    case 'regression':
    case 'fibtime':
    case 'circle':
      return [
        { part: 'p1', point: d.p1 },
        { part: 'p2', point: d.p2 },
      ];
    case 'hray':
    case 'cross':
    case 'avwap':
    case 'avprofile':
    case 'arrowup':
    case 'arrowdown':
    case 'note':
    case 'pricelabel':
      return [{ part: 'p', point: d.p }];
    case 'path':
    case 'pitchfork':
    case 'fibtimeext':
    case 'triangle':
    case 'rotrect':
    case 'elliottimpulse':
    case 'elliottcorrection':
    case 'xabcd':
    case 'abcd':
      return d.points.map((point, i) => ({ part: `n${i}` as const, point }));
    case 'fibchannel':
      return [
        { part: 'p1', point: d.p1 },
        { part: 'p2', point: d.p2 },
        { part: 'c1', point: { time: d.p1.time, price: d.p1.price + d.offset } },
        { part: 'c2', point: { time: d.p2.time, price: d.p2.price + d.offset } },
      ];
    case 'fibext':
      return [
        { part: 'p1', point: d.p1 },
        { part: 'p2', point: d.p2 },
        { part: 'p3', point: d.p3 },
      ];
    case 'channel':
      return [
        { part: 'p1', point: d.p1 },
        { part: 'p2', point: d.p2 },
        { part: 'c1', point: { time: d.p1.time, price: d.p1.price + d.offset } },
        { part: 'c2', point: { time: d.p2.time, price: d.p2.price + d.offset } },
      ];
    case 'long':
    case 'short':
      return [
        { part: 'entry', point: d.entry },
        { part: 'tp', point: { time: d.entry.time, price: d.tp } },
        { part: 'sl', point: { time: d.entry.time, price: d.sl } },
        { part: 'end', point: { time: d.endTime, price: d.entry.price } },
      ];
    default:
      return [];
  }
}

/** A side shorter than this on screen gets no handle in its middle (it would crowd the corners). */
export const MIN_SIDE_FOR_MIDDLE = 48;

/**
 * The handles of a drawing where they sit on screen. A rectangle's side handles show only on
 * sides long enough for them, so a small box keeps room to be grabbed and moved.
 */
export function handlesOnScreen(
  d: Drawing,
  cc: Pick<ChartController, 'midTime' | 'timeToX' | 'priceToY'> & { candlesView?: () => readonly Candle[] },
): { part: HandlePart; x: number; y: number }[] {
  const out: { part: HandlePart; x: number; y: number }[] = [];
  if (d.type === 'avwap' && cc.candlesView) {
    // On the line's first point: the anchor bar's hlc3, whatever the timeframe.
    const candles = cc.candlesView();
    const i = firstBarFrom(candles, d.p.time);
    const c = i >= 0 ? candles[i] : null;
    const x = c ? cc.timeToX(c.time) : cc.timeToX(d.p.time);
    const y = cc.priceToY(c ? (c.high + c.low + c.close) / 3 : d.p.price);
    return x === null || y === null ? [] : [{ part: 'p', x, y }];
  }
  if (d.type === 'regression' && cc.candlesView) {
    // On the line's ends, wherever the points' prices are.
    const candles = cc.candlesView();
    const r = regressionTrend(candles, d.p1.time, d.p2.time);
    if (r) {
      const first = d.p1.time <= d.p2.time;
      const ends = [
        { part: (first ? 'p1' : 'p2') as HandlePart, time: candles[r.from].time, price: r.start },
        { part: (first ? 'p2' : 'p1') as HandlePart, time: candles[r.to].time, price: r.end },
      ];
      for (const e of ends) {
        const x = cc.timeToX(e.time);
        const y = cc.priceToY(e.price);
        if (x !== null && y !== null) out.push({ part: e.part, x, y });
      }
      return out;
    }
  }
  if (d.type === 'rotrect') {
    // Its first side's ends, and the middle of the side across from it.
    const [a, b, c] = d.points.map((p) => ({ x: cc.timeToX(p.time), y: cc.priceToY(p.price) }));
    if (!a || !b || !c || [a, b, c].some((p) => p.x === null || p.y === null)) return out;
    const A = a as { x: number; y: number };
    const B = b as { x: number; y: number };
    const corners = rotatedCorners(A, B, c as { x: number; y: number });
    out.push({ part: 'n0', ...A }, { part: 'n1', ...B });
    if (corners) out.push({ part: 'n2', x: (corners[2].x + corners[3].x) / 2, y: (corners[2].y + corners[3].y) / 2 });
    return out;
  }
  for (const h of handlesOf(d, (a, b) => cc.midTime(a, b))) {
    const x = cc.timeToX(h.point.time);
    const y = cc.priceToY(h.point.price);
    if (x !== null && y !== null) out.push({ part: h.part, x, y });
  }
  if (d.type !== 'rect' && d.type !== 'ellipse') return out;
  if (d.type === 'ellipse') return out;
  const corner = (part: HandlePart) => out.find((h) => h.part === part);
  const p1 = corner('p1');
  const p2 = corner('p2');
  if (!p1 || !p2) return out;
  const width = Math.abs(p2.x - p1.x);
  const height = Math.abs(p2.y - p1.y);
  return out.filter((h) =>
    h.part === 'side1' || h.part === 'side2' ? height >= MIN_SIDE_FOR_MIDDLE : h.part === 'side3' || h.part === 'side4' ? width >= MIN_SIDE_FOR_MIDDLE : true,
  );
}

/** Returns a copy of `d` with one handle moved to `pt`. */
export function moveHandle(d: Drawing, part: HandlePart, pt: Point): Drawing {
  switch (d.type) {
    case 'rect':
      // A corner moves both of its sides; a side's middle moves only that side.
      switch (part) {
        case 'p1': return { ...d, p1: pt };
        case 'p2': return { ...d, p2: pt };
        case 'q1': return { ...d, p1: { ...d.p1, time: pt.time }, p2: { ...d.p2, price: pt.price } };
        case 'q2': return { ...d, p1: { ...d.p1, price: pt.price }, p2: { ...d.p2, time: pt.time } };
        case 'side1': return { ...d, p1: { ...d.p1, time: pt.time } };
        case 'side2': return { ...d, p2: { ...d.p2, time: pt.time } };
        case 'side3': return { ...d, p1: { ...d.p1, price: pt.price } };
        case 'side4': return { ...d, p2: { ...d.p2, price: pt.price } };
        default: return d;
      }
    case 'ellipse':
      switch (part) {
        case 'side1': return { ...d, p1: { ...d.p1, time: pt.time } };
        case 'side2': return { ...d, p2: { ...d.p2, time: pt.time } };
        case 'side3': return { ...d, p1: { ...d.p1, price: pt.price } };
        case 'side4': return { ...d, p2: { ...d.p2, price: pt.price } };
        default: return d;
      }
    case 'trend':
    case 'ray':
    case 'extended':
    case 'arrow':
    case 'fib':
    case 'pricerange':
    case 'daterange':
    case 'dprange':
    case 'vprofile':
    case 'callout':
    case 'regression':
    case 'fibtime':
    case 'circle':
      return part === 'p1' ? { ...d, p1: pt } : part === 'p2' ? { ...d, p2: pt } : d;
    case 'hray':
    case 'cross':
    case 'avwap':
    case 'avprofile':
    case 'arrowup':
    case 'arrowdown':
    case 'note':
    case 'pricelabel':
      return part === 'p' ? { ...d, p: pt } : d;
    case 'path':
    case 'pitchfork':
    case 'fibtimeext':
    case 'triangle':
    case 'rotrect':
    case 'elliottimpulse':
    case 'elliottcorrection':
    case 'xabcd':
    case 'abcd': {
      const i = part.startsWith('n') ? Number(part.slice(1)) : -1;
      if (!(i >= 0 && i < d.points.length)) return d;
      return { ...d, points: d.points.map((p, k) => (k === i ? pt : p)) };
    }
    case 'fibext':
      return part === 'p1' ? { ...d, p1: pt } : part === 'p2' ? { ...d, p2: pt } : part === 'p3' ? { ...d, p3: pt } : d;
    case 'channel':
    case 'fibchannel':
      // The base line's ends move freely; the parallel line's ends only change the width.
      if (part === 'p1') return { ...d, p1: pt };
      if (part === 'p2') return { ...d, p2: pt };
      if (part === 'c1') return { ...d, offset: pt.price - d.p1.price };
      if (part === 'c2') return { ...d, offset: pt.price - d.p2.price };
      return d;
    case 'long':
    case 'short': {
      // Same as TradingView: the entry handle (left edge, at the entry price) moves the entry
      // price and the start time; target and stop move their price only; the right edge
      // moves the end time only. Levels can't be dragged across the entry.
      const long = d.type === 'long';
      const gap = Math.abs(d.entry.price) * 1e-5 || 1e-8;
      const above = Math.max(d.tp, d.sl);
      const below = Math.min(d.tp, d.sl);
      if (part === 'entry') {
        const price = Math.min(above - gap, Math.max(below + gap, pt.price));
        return { ...d, entry: { time: Math.min(pt.time, d.endTime), price } };
      }
      if (part === 'end') return { ...d, endTime: Math.max(pt.time, d.entry.time) };
      if (part === 'tp') {
        const tp = long ? Math.max(pt.price, d.entry.price + gap) : Math.min(pt.price, d.entry.price - gap);
        return { ...d, tp };
      }
      if (part === 'sl') {
        const sl = long ? Math.min(pt.price, d.entry.price - gap) : Math.max(pt.price, d.entry.price + gap);
        return { ...d, sl };
      }
      return d;
    }
    default:
      return d;
  }
}

/** Returns a copy of `d` moved as a whole. `shiftTime` moves a time by the dragged number of bars. */
export function moveWhole(d: Drawing, shiftTime: (t: number) => number, dPrice: number): Drawing {
  const shift = (p: Point): Point => ({ time: shiftTime(p.time), price: p.price + dPrice });
  switch (d.type) {
    case 'trend':
    case 'ray':
    case 'extended':
    case 'arrow':
    case 'rect':
    case 'fib':
    case 'pricerange':
    case 'daterange':
    case 'dprange':
    case 'vprofile':
    case 'channel':
    case 'callout':
    case 'regression':
    case 'fibtime':
    case 'circle':
    case 'ellipse':
    case 'fibchannel':
      return { ...d, p1: shift(d.p1), p2: shift(d.p2) };
    case 'avwap':
    case 'avprofile':
    case 'arrowup':
    case 'arrowdown':
    case 'note':
    case 'pricelabel':
      return { ...d, p: shift(d.p) };
    case 'path':
    case 'highlighter':
    case 'pitchfork':
    case 'fibtimeext':
    case 'triangle':
    case 'rotrect':
    case 'elliottimpulse':
    case 'elliottcorrection':
    case 'xabcd':
    case 'abcd':
      return { ...d, points: d.points.map(shift) };
    case 'fibext':
      return { ...d, p1: shift(d.p1), p2: shift(d.p2), p3: shift(d.p3) };
    case 'hray':
    case 'cross':
      return { ...d, p: shift(d.p) };
    case 'brush':
      return { ...d, points: d.points.map(shift) };
    case 'hline':
      return { ...d, price: d.price + dPrice };
    case 'vline':
      return { ...d, time: shiftTime(d.time) };
    case 'text':
      return { ...d, p: shift(d.p) };
    case 'long':
    case 'short':
      return { ...d, entry: shift(d.entry), tp: d.tp + dPrice, sl: d.sl + dPrice, endTime: shiftTime(d.endTime) };
  }
}

/**
 * Stretches the segment a→b so it reaches past the visible area:
 * forward only for a ray, both ways for an extended line.
 */
export function extendSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  reach: number,
  bothWays: boolean,
): [number, number, number, number] {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len === 0) return [ax, ay, bx, by];
  const f = reach / len;
  const x2 = bx + dx * f;
  const y2 = by + dy * f;
  if (!bothWays) return [ax, ay, x2, y2];
  return [ax - dx * f, ay - dy * f, x2, y2];
}

export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Distance from a point to a polyline (a freehand brush stroke). */
export function distToPolyline(px: number, py: number, pts: readonly { x: number; y: number }[]): number {
  if (pts.length === 0) return Infinity;
  if (pts.length === 1) return Math.hypot(px - pts[0].x, py - pts[0].y);
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    best = Math.min(best, distToSegment(px, py, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y));
  }
  return best;
}

/**
 * Whether (px, py) lies inside a parallel channel on screen: between the base line a→b and
 * the same line moved by `dy` pixels, within the base line's horizontal extent.
 */
export function insideChannel(
  px: number,
  py: number,
  a: { x: number; y: number },
  b: { x: number; y: number },
  dy: number,
): boolean {
  if (px < Math.min(a.x, b.x) || px > Math.max(a.x, b.x)) return false;
  const base = a.x === b.x ? a.y : a.y + ((b.y - a.y) * (px - a.x)) / (b.x - a.x);
  return py >= Math.min(base, base + dy) && py <= Math.max(base, base + dy);
}

/** Whether (px, py) lies inside a polygon on screen (even-odd rule). */
export function insidePolygon(px: number, py: number, pts: readonly { x: number; y: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Whether the segment (x1,y1)→(x2,y2) touches the rectangle (Liang–Barsky clipping). */
export function segmentCrossesRect(x1: number, y1: number, x2: number, y2: number, left: number, top: number, right: number, bottom: number): boolean {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, x1 - left],
    [dx, right - x1],
    [-dy, y1 - top],
    [dy, bottom - y1],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return false;
  }
  return true;
}

/**
 * Indexes of the points to keep so the line stays within `tolerance` pixels of the original
 * (Ramer–Douglas–Peucker). Keeps brush strokes small without changing how they look.
 */
export function simplify(pts: readonly { x: number; y: number }[], tolerance: number): number[] {
  if (pts.length <= 2) return pts.map((_, i) => i);
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = pts[a].x, ay = pts[a].y;
    const dx = pts[b].x - ax, dy = pts[b].y - ay;
    const len = Math.hypot(dx, dy);
    let far = -1;
    let dist = tolerance;
    for (let i = a + 1; i < b; i++) {
      const d = len === 0 ? Math.hypot(pts[i].x - ax, pts[i].y - ay) : Math.abs(dy * (pts[i].x - ax) - dx * (pts[i].y - ay)) / len;
      if (d > dist) {
        dist = d;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([a, far], [far, b]);
    }
  }
  const out: number[] = [];
  keep.forEach((k, i) => k && out.push(i));
  return out;
}
