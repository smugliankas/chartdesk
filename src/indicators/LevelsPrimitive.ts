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

  set(layers: LevelLayer[]): void {
    this.layers = layers;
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
      out.push({ name: PERIOD_NAMES[period].high, price: s.high, color, names }, { name: PERIOD_NAMES[period].low, price: s.low, color, names });
    }
    return out;
  }

  private draw(target: RenderTarget): void {
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      ctx.save();
      for (const { config, color, segments } of this.layers) {
        if (config.hidden) continue;
        ctx.strokeStyle = color;
        ctx.lineWidth = config.width;
        ctx.setLineDash(DASH[config.lineStyle ?? 'dashed']);
        // Past periods only when asked for; the running one always.
        const shown = config.history ? segments : segments.slice(-1);
        ctx.beginPath();
        for (const s of shown) {
          const a = this.cc.timeToX(s.from);
          const b = s.to === undefined ? mediaSize.width : this.cc.timeToX(s.to);
          if (a === null || b === null || b < 0 || a > mediaSize.width) continue;
          for (const price of [s.high, s.low]) {
            const y = this.cc.priceToY(price);
            if (y === null) continue;
            const yy = Math.round(y) + (config.width % 2 ? 0.5 : 0);
            ctx.moveTo(Math.max(a, 0), yy);
            ctx.lineTo(Math.min(b, mediaSize.width), yy);
          }
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Names at the right end, above their line; levels at the same price share one ("PDH · PWH").
      ctx.font = `500 11px ${APP_FONT}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      const byY = new Map<number, Current[]>();
      for (const c of this.current()) {
        if (!c.names) continue;
        const y = this.cc.priceToY(c.price);
        if (y === null || y < 0 || y > mediaSize.height) continue;
        const key = Math.round(y);
        byY.set(key, [...(byY.get(key) ?? []), c]);
      }
      for (const [y, list] of byY) {
        let x = mediaSize.width - 6;
        // Right to left, each name in its own color.
        for (let k = list.length - 1; k >= 0; k--) {
          const text = k > 0 ? ` · ${list[k].name}` : list[k].name;
          ctx.fillStyle = list[k].color;
          ctx.fillText(text, x, y - 2);
          x -= ctx.measureText(text).width;
        }
      }
      ctx.restore();
    });
  }
}
