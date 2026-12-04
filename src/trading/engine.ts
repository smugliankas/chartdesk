import type { Candle } from '../types';

// Paper trading during bar replay: orders, fills, stop-loss and take-profit, profit and loss.
// No money and no broker: a trade's result is in R (how many times the risk it made or lost)
// and in dollars (R × the dollars risked). Sizing by a dollar risk makes that exact for any
// symbol, without converting currencies: a trade that hits its stop loses the risk, one that
// reaches 2R makes twice the risk.

export type Side = 'buy' | 'sell';

/** How an order gets in: now at the market, or when price reaches its price (limit or stop). */
export type OrderKind = 'market' | 'limit' | 'stop';

export type ExitReason = 'sl' | 'tp' | 'manual' | 'end';

export interface Trade {
  id: string;
  side: Side;
  kind: OrderKind;
  /** Dollars lost if the stop is hit (as first placed). */
  risk: number;
  /** For a pending order, its price; once filled, the price it got. */
  price: number;
  /** Stop loss as first placed: one R is the distance from the entry to it. */
  initialSl: number;
  sl: number;
  tp?: number;
  /** Bar time (UNIX seconds) when the order was placed. */
  placedAt: number;
  status: 'pending' | 'open' | 'closed' | 'cancelled';
  /** Bar time of the fill and the price it got. */
  entryTime?: number;
  entryPrice?: number;
  exitTime?: number;
  exitPrice?: number;
  exitReason?: ExitReason;
}

export interface NewOrder {
  side: Side;
  /** Market: now at `marketPrice`. Otherwise a price to enter at; limit or stop follows from where it is. */
  price?: number;
  sl: number;
  tp?: number;
  risk: number;
}

/** Something that happened to a trade, for the chart's marks and the trade list. */
export interface TradeEvent {
  trade: Trade;
  kind: 'filled' | 'closed';
  time: number;
  price: number;
}

/** Why an order cannot be placed, or null if it can. */
export function orderProblem(o: NewOrder, marketPrice: number): string | null {
  const entry = o.price ?? marketPrice;
  if (!(o.risk > 0)) return 'Enter the dollars to risk.';
  if (!Number.isFinite(o.sl)) return 'Set a stop loss: the risk is measured to it.';
  if (!Number.isFinite(entry) || entry <= 0) return 'Enter a price.';
  const long = o.side === 'buy';
  if (long ? o.sl >= entry : o.sl <= entry) return `The stop loss must be ${long ? 'below' : 'above'} the entry.`;
  if (o.tp !== undefined && (long ? o.tp <= entry : o.tp >= entry)) return `The take profit must be ${long ? 'above' : 'below'} the entry.`;
  return null;
}

/**
 * Limit or stop, from where the price is: a buy below the market waits for a dip (limit),
 * a buy above it waits for a break (stop); the other way round for a sell.
 */
export function pendingKind(side: Side, price: number, marketPrice: number): OrderKind {
  return side === 'buy' ? (price <= marketPrice ? 'limit' : 'stop') : price >= marketPrice ? 'limit' : 'stop';
}

/**
 * Result of a closed trade (or an open one, at `price`) in R. The size was set from the planned
 * entry (the order's price) and stop, so a fill at a better or worse price shows in the result.
 */
export function rMultiple(t: Trade, price = t.exitPrice): number {
  if (t.entryPrice === undefined || price === undefined) return 0;
  const risk = Math.abs(t.price - t.initialSl);
  if (risk === 0) return 0;
  const move = t.side === 'buy' ? price - t.entryPrice : t.entryPrice - price;
  return move / risk;
}

/** Result in dollars. */
export const profit = (t: Trade, price?: number): number => rMultiple(t, price) * t.risk;

/**
 * The path price took inside a bar, as far as open/high/low/close tell: a rising bar is taken to
 * have gone down to its low first and then up to its high, a falling bar the other way round.
 * (The common assumption when only the bar is known; it decides which comes first when one bar
 * reaches both a stop and a target.)
 */
export function barPath(c: Candle): number[] {
  return c.close >= c.open ? [c.open, c.low, c.high, c.close] : [c.open, c.high, c.low, c.close];
}

/** Whether `price` satisfies a trigger "at or below `level`" (`below`) or "at or above" it. */
const reached = (price: number, level: number, below: boolean) => (below ? price <= level : price >= level);

/**
 * Walking from `from` to `to`, the first price where the trigger holds: `from` itself when it
 * already does (a gap), the level when the walk crosses it, or null.
 */
function firstReach(from: number, to: number, level: number, below: boolean): number | null {
  if (reached(from, level, below)) return from;
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  return level >= lo && level <= hi ? level : null;
}

let nextId = 0;
const newId = () => `t${Date.now().toString(36)}${(nextId++).toString(36)}`;

/** The orders and positions of one replay session. */
export class PaperAccount {
  readonly trades: Trade[] = [];

  constructor(trades: Trade[] = []) {
    this.trades.push(...trades);
  }

  get open(): Trade[] {
    return this.trades.filter((t) => t.status === 'open');
  }

  get pending(): Trade[] {
    return this.trades.filter((t) => t.status === 'pending');
  }

  get closed(): Trade[] {
    return this.trades.filter((t) => t.status === 'closed');
  }

  /**
   * Places an order at bar time `time`, with the market at `marketPrice` (the last close).
   * A market order fills at once. Throws with a message for the person if it cannot be placed.
   */
  place(o: NewOrder, time: number, marketPrice: number): Trade {
    const problem = orderProblem(o, marketPrice);
    if (problem) throw new Error(problem);
    const kind: OrderKind = o.price === undefined ? 'market' : pendingKind(o.side, o.price, marketPrice);
    const t: Trade = {
      id: newId(),
      side: o.side,
      kind,
      risk: o.risk,
      price: o.price ?? marketPrice,
      initialSl: o.sl,
      sl: o.sl,
      tp: o.tp,
      placedAt: time,
      status: 'pending',
    };
    if (kind === 'market') this.fill(t, time, marketPrice);
    this.trades.push(t);
    return t;
  }

  /** Moves a trade's stop loss or take profit (undefined takes the target off). */
  modify(id: string, change: { sl?: number; tp?: number | null; price?: number }, marketPrice: number): void {
    const t = this.trades.find((x) => x.id === id);
    if (!t || (t.status !== 'open' && t.status !== 'pending')) return;
    const next = {
      side: t.side,
      price: t.status === 'pending' ? (change.price ?? t.price) : (t.entryPrice ?? t.price),
      sl: change.sl ?? t.sl,
      tp: change.tp === null ? undefined : (change.tp ?? t.tp),
      risk: t.risk,
    };
    // An open trade's stop may go past its entry (to lock in profit): only a pending order's is checked.
    const problem = t.status === 'pending' ? orderProblem(next, marketPrice) : this.openProblem(t, next.sl, next.tp, marketPrice);
    if (problem) throw new Error(problem);
    if (t.status === 'pending') {
      t.price = next.price;
      t.kind = pendingKind(t.side, t.price, marketPrice);
      t.initialSl = next.sl;
    }
    t.sl = next.sl;
    t.tp = next.tp;
  }

  /** An open trade's stop and target must stay on their sides of the current price. */
  private openProblem(t: Trade, sl: number, tp: number | undefined, marketPrice: number): string | null {
    const long = t.side === 'buy';
    if (long ? sl >= marketPrice : sl <= marketPrice) return `The stop loss must be ${long ? 'below' : 'above'} the current price.`;
    if (tp !== undefined && (long ? tp <= marketPrice : tp >= marketPrice)) return `The take profit must be ${long ? 'above' : 'below'} the current price.`;
    return null;
  }

  /** Closes an open trade at `price`, or cancels a pending one. */
  close(id: string, time: number, price: number): TradeEvent | null {
    const t = this.trades.find((x) => x.id === id);
    if (!t) return null;
    if (t.status === 'pending') {
      t.status = 'cancelled';
      return null;
    }
    if (t.status !== 'open') return null;
    return this.exit(t, time, price, 'manual');
  }

  /** Closes everything at `price` and cancels the pending orders (the end of a session). */
  closeAll(time: number, price: number): TradeEvent[] {
    const events: TradeEvent[] = [];
    for (const t of this.trades) {
      if (t.status === 'pending') t.status = 'cancelled';
      else if (t.status === 'open') events.push(this.exit(t, time, price, 'end'));
    }
    return events;
  }

  /**
   * A new bar: fills the pending orders it reached and closes the trades whose stop or target
   * it reached, in the order price got there along the bar's path (see barPath).
   */
  onBar(c: Candle): TradeEvent[] {
    const events: TradeEvent[] = [];
    const path = barPath(c);
    for (let i = 0; i < path.length - 1; i++) {
      let from = path[i];
      const to = path[i + 1];
      // Several things can happen along one stretch: take them one at a time, nearest first.
      for (let guard = 0; guard < 1000; guard++) {
        const next: { at: number; run: (at: number) => void }[] = [];
        const consider = (at: number | null, run: (at: number) => void) => {
          if (at !== null) next.push({ at, run });
        };
        for (const t of this.trades) {
          if (t.status === 'pending') {
            const below = (t.side === 'buy') === (t.kind === 'limit');
            consider(firstReach(from, to, t.price, below), (at) => events.push(this.fill(t, c.time, at)));
          } else if (t.status === 'open') {
            const long = t.side === 'buy';
            consider(firstReach(from, to, t.sl, long), (at) => events.push(this.exit(t, c.time, at, 'sl')));
            if (t.tp !== undefined) consider(firstReach(from, to, t.tp, !long), (at) => events.push(this.exit(t, c.time, at, 'tp')));
          }
        }
        if (next.length === 0) break;
        const start = from;
        const first = next.reduce((a, b) => (Math.abs(b.at - start) < Math.abs(a.at - start) ? b : a));
        from = first.at;
        first.run(first.at);
      }
    }
    return events;
  }

  /**
   * Fills `t` at `price`: its own price when price came to it, or where price jumped to past it
   * (a gap: a limit then gets a better price, a stop a worse one).
   */
  private fill(t: Trade, time: number, price: number): TradeEvent {
    t.status = 'open';
    t.entryTime = time;
    t.entryPrice = price;
    return { trade: t, kind: 'filled', time, price };
  }

  private exit(t: Trade, time: number, price: number, reason: ExitReason): TradeEvent {
    t.status = 'closed';
    t.exitTime = time;
    t.exitPrice = price;
    t.exitReason = reason;
    return { trade: t, kind: 'closed', time, price };
  }
}
