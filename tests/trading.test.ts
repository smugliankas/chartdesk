import { describe, expect, it } from 'vitest';
import { barPath, orderProblem, PaperAccount, pendingKind, profit, rMultiple } from '../src/trading/engine';
import { stats } from '../src/trading/sessions';
import type { Candle } from '../src/types';

const bar = (time: number, open: number, high: number, low: number, close: number): Candle => ({ time, open, high, low, close });

describe('orders', () => {
  it('need a risk and a stop on the right side', () => {
    expect(orderProblem({ side: 'buy', sl: 95, risk: 0 }, 100)).toMatch(/dollars/);
    expect(orderProblem({ side: 'buy', sl: NaN, risk: 100 }, 100)).toMatch(/stop loss/);
    expect(orderProblem({ side: 'buy', sl: 101, risk: 100 }, 100)).toMatch(/below/);
    expect(orderProblem({ side: 'sell', sl: 99, risk: 100 }, 100)).toMatch(/above/);
    expect(orderProblem({ side: 'buy', sl: 95, tp: 99, risk: 100 }, 100)).toMatch(/take profit must be above/);
    expect(orderProblem({ side: 'buy', price: 90, sl: 85, tp: 95, risk: 100 }, 100)).toBeNull();
  });

  it('wait as a limit or a stop depending on where the price is', () => {
    expect(pendingKind('buy', 90, 100)).toBe('limit');
    expect(pendingKind('buy', 110, 100)).toBe('stop');
    expect(pendingKind('sell', 110, 100)).toBe('limit');
    expect(pendingKind('sell', 90, 100)).toBe('stop');
  });

  it('a market order fills at once at the last close', () => {
    const a = new PaperAccount();
    const t = a.place({ side: 'buy', sl: 95, tp: 110, risk: 100 }, 1000, 100);
    expect(t.status).toBe('open');
    expect(t.entryPrice).toBe(100);
    expect(t.kind).toBe('market');
    expect(() => a.place({ side: 'buy', sl: 105, risk: 100 }, 1000, 100)).toThrow(/below/);
  });
});

describe('bars', () => {
  it('a rising bar goes to its low first, a falling one to its high', () => {
    expect(barPath(bar(0, 100, 110, 95, 108))).toEqual([100, 95, 110, 108]);
    expect(barPath(bar(0, 100, 110, 95, 97))).toEqual([100, 110, 95, 97]);
  });

  it('a stop loss loses the risk, a target makes risk × R', () => {
    const a = new PaperAccount();
    const win = a.place({ side: 'buy', sl: 95, tp: 110, risk: 100 }, 0, 100);
    const lose = a.place({ side: 'sell', sl: 105, tp: 90, risk: 50 }, 0, 100);
    const events = a.onBar(bar(60, 100, 111, 99, 110));
    expect(events.map((e) => `${e.trade.side} ${e.kind} ${e.price}`)).toEqual(['sell closed 105', 'buy closed 110']);
    expect(win.exitReason).toBe('tp');
    expect(rMultiple(win)).toBe(2);
    expect(profit(win)).toBe(200);
    expect(lose.exitReason).toBe('sl');
    expect(rMultiple(lose)).toBe(-1);
    expect(profit(lose)).toBe(-50);
  });

  it('a bar that reaches both stop and target: the path decides', () => {
    // Rising bar: low first, so the long is stopped out before reaching its target.
    const a = new PaperAccount();
    const t = a.place({ side: 'buy', sl: 95, tp: 110, risk: 100 }, 0, 100);
    a.onBar(bar(60, 100, 112, 94, 111));
    expect(t.exitReason).toBe('sl');
    // Falling bar: high first, so it reaches the target.
    const b = new PaperAccount();
    const u = b.place({ side: 'buy', sl: 95, tp: 110, risk: 100 }, 0, 100);
    b.onBar(bar(60, 100, 112, 94, 96));
    expect(u.exitReason).toBe('tp');
  });

  it('a limit fills when price comes to it, then its stop and target count from there', () => {
    const a = new PaperAccount();
    const t = a.place({ side: 'buy', price: 95, sl: 90, tp: 105, risk: 100 }, 0, 100);
    expect(t.kind).toBe('limit');
    expect(a.onBar(bar(60, 100, 101, 96, 97))).toEqual([]); // not there yet
    // Falls to 94 (fills at 95), then rises to 106 (target): in the same bar.
    const events = a.onBar(bar(120, 97, 106, 94, 105));
    expect(events.map((e) => e.kind)).toEqual(['filled', 'closed']);
    expect(t.entryPrice).toBe(95);
    expect(t.entryTime).toBe(120);
    expect(t.exitReason).toBe('tp');
    expect(rMultiple(t)).toBe(2);
  });

  it('a stop order waits for a break', () => {
    const a = new PaperAccount();
    const t = a.place({ side: 'sell', price: 95, sl: 100, risk: 100 }, 0, 98);
    expect(t.kind).toBe('stop');
    a.onBar(bar(60, 98, 99, 96, 97));
    expect(t.status).toBe('pending');
    a.onBar(bar(120, 97, 97, 90, 91));
    expect(t.status).toBe('open');
    expect(t.entryPrice).toBe(95);
  });

  it('a gap fills at the open: better for a limit, worse for a stop', () => {
    const a = new PaperAccount();
    const limit = a.place({ side: 'buy', price: 95, sl: 90, risk: 100 }, 0, 100);
    const stopOut = a.place({ side: 'buy', sl: 97, risk: 100 }, 0, 100);
    a.onBar(bar(60, 93, 94, 92, 93.5));
    expect(limit.entryPrice).toBe(93);
    expect(stopOut.exitPrice).toBe(93);
    expect(rMultiple(stopOut)).toBeCloseTo(-7 / 3); // the gap costs more than 1R
    // The limit's size was set for a 95 entry: getting 93 shows in the result.
    expect(rMultiple(limit, 100)).toBeCloseTo(7 / 5);
  });

  it('closing by hand, cancelling, and the end of a session', () => {
    const a = new PaperAccount();
    const open = a.place({ side: 'buy', sl: 95, risk: 100 }, 0, 100);
    const pending = a.place({ side: 'buy', price: 90, sl: 85, risk: 100 }, 0, 100);
    expect(a.close(pending.id, 60, 102)).toBeNull();
    expect(pending.status).toBe('cancelled');
    const e = a.close(open.id, 60, 102.5);
    expect(e?.price).toBe(102.5);
    expect(open.exitReason).toBe('manual');
    expect(rMultiple(open)).toBe(0.5);

    const b = new PaperAccount();
    const x = b.place({ side: 'sell', sl: 105, risk: 100 }, 0, 100);
    const y = b.place({ side: 'sell', price: 110, sl: 115, risk: 100 }, 0, 100);
    b.closeAll(60, 99);
    expect(x.exitReason).toBe('end');
    expect(y.status).toBe('cancelled');
  });

  it('moving the stop: past the entry is fine once open, and R still counts from the first stop', () => {
    const a = new PaperAccount();
    const t = a.place({ side: 'buy', sl: 95, risk: 100 }, 0, 100);
    a.onBar(bar(60, 100, 106, 100, 106));
    a.modify(t.id, { sl: 102 }, 106);
    expect(() => a.modify(t.id, { sl: 107 }, 106)).toThrow(/below the current price/);
    a.onBar(bar(120, 106, 106, 101, 101));
    expect(t.exitReason).toBe('sl');
    expect(t.exitPrice).toBe(102);
    expect(rMultiple(t)).toBeCloseTo(0.4);
  });
});

describe('statistics', () => {
  it('count wins, losses, R, profit factor and the deepest fall', () => {
    const a = new PaperAccount();
    // +2R, -1R, -1R, +3R with $100 risk each.
    const results = [110, 95, 95, 115];
    results.forEach((exit, i) => {
      const t = a.place({ side: 'buy', sl: 95, risk: 100 }, i * 60, 100);
      a.close(t.id, i * 60 + 30, exit);
    });
    a.place({ side: 'buy', price: 90, sl: 85, risk: 100 }, 999, 100); // pending: not counted
    const s = stats(a.trades);
    expect(s.trades).toBe(4);
    expect(s.wins).toBe(2);
    expect(s.losses).toBe(2);
    expect(s.winRate).toBe(0.5);
    expect(s.profit).toBe(300);
    expect(s.totalR).toBe(3);
    expect(s.averageR).toBe(0.75);
    expect(s.profitFactor).toBe(2.5);
    expect(s.maxDrawdown).toBe(200);
    expect(s.bestR).toBe(3);
    expect(s.worstR).toBe(-1);
  });

  it('with no trades, all zero', () => {
    expect(stats([])).toMatchObject({ trades: 0, winRate: 0, profitFactor: 0, averageR: 0, bestR: 0, worstR: 0 });
  });
});
