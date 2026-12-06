import { LineStyle, type IPriceLine } from 'lightweight-charts';
import type { ChartController } from '../chart/ChartController';
import { PaperAccount, rMultiple, type NewOrder, type Trade } from './engine';
import { loadTrading, saveTrading, type TradingSession } from './sessions';
import { TradeMarks } from './TradeMarks';
import { formatAmount } from '../format';
import { t } from '../i18n';

/** Which of a trade's prices a line on the chart shows and can move. */
export type TradeField = 'price' | 'sl' | 'tp';

/** A line on the chart that can be dragged: a stop, a target or a pending order's price. */
export interface TradeLevel {
  tradeId: string;
  field: TradeField;
  price: number;
}

interface Host {
  cc: ChartController;
  /** The chart's source, symbol and timeframe. */
  chart: () => { providerId: string; symbol: string; timeframe: string };
}

/** "+1.5R", "−1R", "0R". */
export function formatR(r: number): string {
  const v = Math.round(r * 100) / 100;
  if (v === 0) return '0R';
  return `${v > 0 ? '+' : '−'}${Math.abs(v)}R`;
}

/** "+$150", "−$100". */
export function formatMoney(v: number): string {
  const n = Math.round(v * 100) / 100;
  const text = formatAmount(Math.abs(n));
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}$${text}`;
}

/**
 * Trading during bar replay: one session per replay run and symbol. Orders go to a
 * PaperAccount; each replay step goes through it, and the chart shows the orders and
 * positions as lines (entry, stop, target) and the fills and exits as marks.
 *
 * Sessions are saved with their trades. One still running is saved too, so closing the app
 * mid-replay loses nothing: the next start closes its positions at the last price it saw.
 */
export class ReplayTrading {
  private store = loadTrading();
  private account: PaperAccount | null = null;
  private session: (TradingSession & { live?: boolean; lastPrice?: number }) | null = null;
  private lines: IPriceLine[] = [];
  private draggable: TradeLevel[] = [];
  /** A line being dragged: drawn at this price until it is dropped. */
  private preview: TradeLevel | null = null;
  private readonly marks: TradeMarks;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly host: Host) {
    this.marks = new TradeMarks(host.cc, () => this.trades);
    host.cc.candles.attachPrimitive(this.marks);
    this.finishLeftOver();
    // Leaving the page ends the session properly (positions closed at the last price).
    window.addEventListener('pagehide', () => this.end());
  }

  /** Dollars risked per trade (remembered). */
  get risk(): number {
    return this.store.risk;
  }

  set risk(v: number) {
    if (!(v > 0) || v === this.store.risk) return;
    this.store.risk = v;
    saveTrading(this.store);
  }

  /** The running session's trades (none outside replay). */
  get trades(): readonly Trade[] {
    return this.account?.trades ?? [];
  }

  get current(): TradingSession | null {
    return this.session;
  }

  /** Finished sessions, newest first. */
  get pastSessions(): TradingSession[] {
    return this.store.sessions.filter((s) => s !== this.session).reverse();
  }

  /** The price trades go by now: the last close on the chart. */
  get price(): number | undefined {
    return this.host.cc.lastCandle?.close;
  }

  onChange(fn: () => void): void {
    this.listeners.add(fn);
  }

  private changed(save = true): void {
    if (save) this.persist();
    this.render();
    for (const fn of this.listeners) fn();
  }

  // --- orders ------------------------------------------------------------------

  /** Places an order now (market) or at a price; throws with a message for the person. */
  place(o: NewOrder): Trade {
    const last = this.host.cc.lastCandle;
    if (!last) throw new Error(t('trading.noBars'));
    const account = this.account ?? new PaperAccount();
    const trade = account.place(o, last.time, last.close);
    if (!this.account) this.begin(account);
    this.risk = o.risk;
    this.changed();
    return trade;
  }

  modify(id: string, change: { sl?: number; tp?: number | null; price?: number }): void {
    if (!this.account || this.price === undefined) return;
    this.account.modify(id, change, this.price);
    this.changed();
  }

  /** The lines that can be dragged now, at the prices they show. */
  get levels(): readonly TradeLevel[] {
    return this.draggable;
  }

  /** Draws a line at another price while it is dragged (null puts it back). */
  setPreview(p: TradeLevel | null): void {
    this.preview = p;
    this.render();
  }

  /** Moves a line to a price (dropped after a drag); throws with a message when it can't go there. */
  moveLevel(tradeId: string, field: TradeField, price: number): void {
    this.modify(tradeId, { [field]: price });
  }

  /** Closes a position at the current price, or cancels a pending order. */
  close(id: string): void {
    const last = this.host.cc.lastCandle;
    if (!this.account || !last) return;
    this.account.close(id, last.time, last.close);
    this.changed();
  }

  // --- replay ------------------------------------------------------------------

  /** A new replay bar. */
  onBar(bar: { time: number; open: number; high: number; low: number; close: number }): void {
    if (!this.account || !this.session) return;
    this.session.to = bar.time;
    this.session.lastPrice = bar.close;
    const events = this.account.onBar(bar);
    // Saved when something happened; otherwise only the lines move (an open trade's R).
    this.changed(events.length > 0);
  }

  /** After the chart loaded other bars: a different symbol ends the session. */
  chartChanged(): void {
    const s = this.session;
    if (!s) return this.render();
    const { providerId, symbol } = this.host.chart();
    if (s.providerId !== providerId || s.symbol !== symbol) this.end();
    else this.render();
  }

  /** Ends the session: positions closed at the last price, pending orders cancelled, saved. */
  end(): void {
    const s = this.session;
    if (!s || !this.account) return;
    if (s.lastPrice !== undefined) this.account.closeAll(s.to, s.lastPrice);
    s.live = false;
    delete s.lastPrice;
    this.account = null;
    this.session = null;
    this.changed();
  }

  deleteSession(id: string): void {
    this.store.sessions = this.store.sessions.filter((s) => s.id !== id || s === this.session);
    saveTrading(this.store);
    for (const fn of this.listeners) fn();
  }

  private begin(account: PaperAccount): void {
    const { providerId, symbol, timeframe } = this.host.chart();
    const last = this.host.cc.lastCandle!;
    this.account = account;
    this.session = {
      id: `s${Date.now().toString(36)}`,
      providerId,
      symbol,
      timeframe,
      from: last.time,
      to: last.time,
      playedAt: Date.now(),
      trades: account.trades,
      live: true,
      lastPrice: last.close,
    };
    this.store.sessions.push(this.session);
  }

  private persist(): void {
    if (this.session && this.host.cc.lastCandle) {
      this.session.to = Math.max(this.session.to, this.host.cc.lastCandle.time);
      this.session.lastPrice = this.host.cc.lastCandle.close;
    }
    saveTrading(this.store);
  }

  /** A session still running when the app last closed: finish it at the last price it saw. */
  private finishLeftOver(): void {
    let changed = false;
    for (const s of this.store.sessions as (TradingSession & { live?: boolean; lastPrice?: number })[]) {
      if (!s.live) continue;
      if (s.lastPrice !== undefined) new PaperAccount(s.trades).closeAll(s.to, s.lastPrice);
      s.live = false;
      delete s.lastPrice;
      changed = true;
    }
    this.store.sessions = this.store.sessions.filter((s) => s.trades.length > 0);
    if (changed) saveTrading(this.store);
  }

  // --- on the chart --------------------------------------------------------------

  private render(): void {
    const cc = this.host.cc;
    for (const l of this.lines) cc.candles.removePriceLine(l);
    this.lines = [];
    this.draggable = [];
    const trades = this.account?.trades ?? [];
    const up = cc.appearance.upColor;
    const down = cc.appearance.downColor;
    const price = this.price;

    const at = (t: Trade, field: TradeField, price: number): number => {
      const p = this.preview;
      const shown = p && p.tradeId === t.id && p.field === field ? p.price : price;
      this.draggable.push({ tradeId: t.id, field, price: shown });
      return shown;
    };

    for (const trade of trades) {
      if (trade.status !== 'open' && trade.status !== 'pending') continue;
      const long = trade.side === 'buy';
      const name = trade.status === 'pending' ? t(long ? 'trading.buyKind' : 'trading.sellKind', { kind: trade.kind }) : t(long ? 'drawings.long' : 'drawings.short');
      const open = trade.status === 'open' && price !== undefined ? ` ${formatR(rMultiple(trade, price))}` : '';
      this.lines.push(
        cc.candles.createPriceLine({
          // An open trade's entry is where it got in; only a pending order's price moves.
          price: trade.status === 'open' ? trade.entryPrice! : at(trade, 'price', trade.price),
          color: long ? up : down,
          lineWidth: 1,
          lineStyle: trade.status === 'pending' ? LineStyle.Dashed : LineStyle.Solid,
          axisLabelVisible: true,
          title: `${name}${open}`,
        }),
        cc.candles.createPriceLine({ price: at(trade, 'sl', trade.sl), color: down, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: 'SL' }),
      );
      if (trade.tp !== undefined) {
        this.lines.push(cc.candles.createPriceLine({ price: at(trade, 'tp', trade.tp), color: up, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: true, title: 'TP' }));
      }
    }

    // Fills and exits, with the result of each closed trade (TradeMarks).
    this.marks.requestUpdate();
  }
}
