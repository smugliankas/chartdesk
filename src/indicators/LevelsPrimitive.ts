import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, ISeriesPrimitiveAxisView, SeriesAttachedParameter, Time } from 'lightweight-charts';
import { APP_FONT, labelTextColor } from '../chart/appearance';
import type { ChartController } from '../chart/ChartController';
import { PERIOD_NAMES, type LevelLineStyle, type LevelPeriod, type LevelSegment } from './levels';
import type { IndicatorConfig } from './model';

type RenderTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

/** One period of one indicator, ready to draw: its color and its segments (the last is the running one). */
export interface LevelLayer {
  config: IndicatorConfig;
  period: LevelPeriod;
  color: string;
  segments: LevelSegment[];
}

const DASH: Record<LevelLineStyle, number[]> = { solid: [], dashed: [6, 4], dotted: [1, 3] };

/** A level of the running period, with its name and price label. */
interface Current {
  name: string;
  price: number;
  color: string;
  names: boolean;
}

/**
 * Draws the previous period highs and lows: a line for each, from the period's start to the
 * next one's (the running period's to the right edge), its name at the right end (PDH, PWL…),
 * and its price on the price scale.
 */
export class LevelsPrimitive implements ISeriesPrimitive<Time> {
  private requestUpdateFn: (() => void) | null = null;
  private readonly views: readonly IPrimitivePaneView[];
  private layers: LevelLayer[] = [];
  private axisViews: ISeriesPrimitiveAxisView[] = [];
  private valueLabels = true;
  /** The chart's last bar: the running period's lines end a little after it. */
  private lastTime: number | undefined;

  constructor(private readonly cc: ChartController) {
    const renderer: IPrimitivePaneRenderer = { draw: (target) => this.draw(target) };
    this.views = [{ zOrder: () => 'normal', renderer: () => renderer }];
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.requestUpdateFn = param.requestUpdate;
  }

  detached(): void {
    this.requestUpdateFn = null;
  }

  set(layers: LevelLayer[], lastTime: number | undefined): void {
    this.layers = layers;
    this.lastTime = lastTime;
    this.axisViews = this.current().map((c) => ({
      coordinate: () => this.cc.priceToY(c.price) ?? -1000,
      text: () => this.cc.formatPrice(c.price),
      textColor: () => labelTextColor(c.color),
      backColor: () => c.color,
      visible: () => this.valueLabels,
    }));
    this.requestUpdateFn?.();
  }

  /** Shows or hides the prices on the price scale (Settings → Chart → Indicator values). */
  setValueLabels(on: boolean): void {
    this.valueLabels = on;
    this.requestUpdateFn?.();
  }

  updateAllViews(): void {}

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  priceAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this.axisViews;
  }

  /** The running period's levels of every shown layer. */
  private current(): Current[] {
    const out: Current[] = [];
    for (const { config, period, color, segments } of this.layers) {
      const s = segments[segments.length - 1];
      if (!s || config.hidden) continue;
      const names = config.showNames !== false;
      out.push(
        { name: PERIOD_NAMES[period].high, price: s.high, color, names },
        { name: PERIOD_NAMES[period].low, price: s.low, color, names },
      );
    }
    return out;
  }

  /** Where the running period's lines end: a few bars after the last one, not the chart's edge. */
  private lineEnd(): number | null {
    if (this.lastTime === undefined) return null;
    const x = this.cc.timeToX(this.lastTime);
    const later = this.cc.logicalToX(this.cc.timeToLogical(this.lastTime) + 3);
    if (x === null) return null;
    return Math.max(x + 24, later ?? x);
  }

  private draw(target: RenderTarget): void {
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const yOf = (price: number, width: number): number | null => {
        const y = this.cc.priceToY(price);
        return y === null ? null : Math.round(y) + (width % 2 ? 0.5 : 0);
      };
      const end = this.lineEnd();
      ctx.save();
      for (const { config, color, segments } of this.layers) {
        if (config.hidden) continue;
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = config.width;
        ctx.setLineDash(DASH[config.lineStyle ?? 'dashed']);
        ctx.beginPath();
        // Past periods (only when asked for): from each period's start to the next one's.
        for (const s of config.history ? segments.slice(0, -1) : []) {
          const a = this.cc.timeToX(s.from);
          const b = s.to === undefined ? null : this.cc.timeToX(s.to);
          if (a === null || b === null || b < 0 || a > mediaSize.width) continue;
          for (const price of [s.high, s.low]) {
            const y = yOf(price, config.width);
            if (y === null) continue;
            ctx.moveTo(Math.max(a, 0), y);
            ctx.lineTo(Math.min(b, mediaSize.width), y);
          }
        }
        // The running period: each line from the bar that made it to a little after the last bar.
        const s = segments[segments.length - 1];
        const dots: [number, number][] = [];
        if (s && end !== null) {
          for (const [price, at] of [[s.high, s.highAt], [s.low, s.lowAt]] as const) {
            const a = this.cc.timeToX(at ?? s.from);
            const y = yOf(price, config.width);
            if (a === null || y === null || end < 0 || a > mediaSize.width) continue;
            ctx.moveTo(Math.max(a, 0), y);
            ctx.lineTo(Math.min(end, mediaSize.width), y);
            if (at !== undefined && a >= 0) dots.push([a, y]);
          }
        }
        ctx.stroke();
        // A dot on the bar that made the level.
        for (const [x, y] of dots) {
          ctx.beginPath();
          ctx.arc(x, y, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.setLineDash([]);

      // Names right after the end of the lines; levels at the same price share one ("PDH · PWH").
      ctx.font = `500 11px ${APP_FONT}`;
      ctx.textBaseline = 'middle';
      const byY = new Map<number, Current[]>();
      for (const c of this.current()) {
        if (!c.names) continue;
        const y = this.cc.priceToY(c.price);
        if (y === null || y < 0 || y > mediaSize.height) continue;
        const key = Math.round(y);
        byY.set(key, [...(byY.get(key) ?? []), c]);
      }
      for (const [y, list] of byY) {
        const texts = list.map((c, k) => (k > 0 ? ` · ${c.name}` : c.name));
        const width = texts.reduce((w, t) => w + ctx.measureText(t).width, 0);
        // Right after the lines' end; at the chart's right edge when the end is past it.
        let x = Math.min((end ?? mediaSize.width) + 4, mediaSize.width - 6 - width);
        ctx.textAlign = 'left';
        list.forEach((c, k) => {
          ctx.fillStyle = c.color;
          ctx.fillText(texts[k], x, y);
          x += ctx.measureText(texts[k]).width;
        });
      }
      ctx.restore();
    });
  }
}
