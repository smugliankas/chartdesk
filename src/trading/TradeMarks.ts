import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, SeriesAttachedParameter, Time } from 'lightweight-charts';
import { APP_FONT, labelTextColor, withAlpha } from '../chart/appearance';
import type { ChartController } from '../chart/ChartController';
import { profit, rMultiple, type Trade } from './engine';
import { formatAmount } from '../format';

type RenderTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

/** "+2.5R · +$250" for the label at a trade's exit. */
function resultText(t: Trade): string {
  const r = Math.round(rMultiple(t) * 100) / 100;
  const p = Math.round(profit(t) * 100) / 100;
  const sign = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '');
  const money = formatAmount(Math.abs(p));
  return `${sign(r)}${Math.abs(r)}R · ${sign(p)}$${money}`;
}

/**
 * The replay's trades on the chart: a small triangle where each one got in (up for a long,
 * down for a short), and for a closed one a dashed line to where it got out, with its result in
 * R and dollars on a label there, green or red.
 */
export class TradeMarks implements ISeriesPrimitive<Time> {
  private requestUpdateFn: (() => void) | null = null;
  private readonly views: readonly IPrimitivePaneView[];

  constructor(
    private readonly cc: ChartController,
    private readonly trades: () => readonly Trade[],
  ) {
    const renderer: IPrimitivePaneRenderer = { draw: (target) => this.draw(target) };
    this.views = [{ zOrder: () => 'top', renderer: () => renderer }];
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.requestUpdateFn = param.requestUpdate;
  }

  detached(): void {
    this.requestUpdateFn = null;
  }

  requestUpdate(): void {
    this.requestUpdateFn?.();
  }

  updateAllViews(): void {}

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  /** x of the bar a moment falls in, at the chart's timeframe. */
  private xAt(time: number, times: readonly number[]): number | null {
    if (times.length === 0 || time < times[0]) return null;
    let lo = 0;
    let hi = times.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (times[mid] <= time) lo = mid;
      else hi = mid - 1;
    }
    return this.cc.chart.timeScale().timeToCoordinate(times[lo] as Time);
  }

  private draw(target: RenderTarget): void {
    const trades = this.trades().filter((t) => t.entryTime !== undefined && t.entryPrice !== undefined);
    if (trades.length === 0) return;
    const times = this.cc.barTimes();
    const { upColor: up, downColor: down } = this.cc.appearance;

    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      ctx.save();
      ctx.font = `600 11px ${APP_FONT}`;
      ctx.textBaseline = 'middle';
      for (const t of trades) {
        const long = t.side === 'buy';
        const x1 = this.xAt(t.entryTime!, times);
        const y1 = this.cc.priceToY(t.entryPrice!);
        if (x1 === null || y1 === null) continue;

        const closed = t.status === 'closed' && t.exitTime !== undefined && t.exitPrice !== undefined;
        const x2 = closed ? this.xAt(t.exitTime!, times) : null;
        const y2 = closed ? this.cc.priceToY(t.exitPrice!) : null;
        const result = closed ? profit(t) : 0;
        const color = result >= 0 ? up : down;

        // From entry to exit.
        if (closed && x2 !== null && y2 !== null) {
          ctx.strokeStyle = withAlpha(color, 0.75);
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Entry: a triangle pointing the way of the trade, its tip on the price.
        const side = long ? up : down;
        const dir = long ? 1 : -1;
        ctx.fillStyle = side;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 - 5, y1 + dir * 8);
        ctx.lineTo(x1 + 5, y1 + dir * 8);
        ctx.closePath();
        ctx.fill();

        if (!closed || x2 === null || y2 === null) continue;

        // Exit: a short bar on the price and the result beside it.
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x2 - 5, y2);
        ctx.lineTo(x2 + 5, y2);
        ctx.stroke();

        const text = resultText(t);
        const w = Math.ceil(ctx.measureText(text).width) + 12;
        const h = 20;
        // To the right of the exit, or to the left when that runs off the chart.
        const right = x2 + 10 + w <= mediaSize.width - 4;
        const lx = right ? x2 + 10 : x2 - 10 - w;
        const ly = Math.round(Math.min(Math.max(y2 - h / 2, 2), mediaSize.height - h - 2));
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(lx, ly, w, h, 6);
        ctx.fill();
        ctx.fillStyle = labelTextColor(color);
        ctx.textAlign = 'left';
        ctx.fillText(text, lx + 6, ly + h / 2 + 0.5);
      }
      ctx.restore();
    });
  }
}
