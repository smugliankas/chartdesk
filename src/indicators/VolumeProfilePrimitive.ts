import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, ISeriesPrimitiveAxisView, SeriesAttachedParameter, Time } from 'lightweight-charts';
import { labelTextColor, withAlpha } from '../chart/appearance';
import type { ChartController } from '../chart/ChartController';
import type { IndicatorConfig } from './model';
import { NUMBER_DEFAULTS } from './model';
import type { VolumeProfile } from './volumeProfile';

type RenderTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

/** One volume profile indicator and its profile of the bars on screen. */
export interface ProfileLayer {
  config: IndicatorConfig;
  profile: VolumeProfile;
}

/** Bars in the value area are stronger than the rest, as in TradingView. */
const IN_AREA_ALPHA = 0.5;
const OUT_AREA_ALPHA = 0.22;

/**
 * Draws volume profiles: a bar per row from the chart's right edge, its up volume and its down
 * volume side by side, longest at the point of control; the POC as a line across the chart and
 * its price on the price scale. All under the candles, which stay readable through it.
 */
export class VolumeProfilePrimitive implements ISeriesPrimitive<Time> {
  private requestUpdateFn: (() => void) | null = null;
  private readonly views: readonly IPrimitivePaneView[];
  private layers: ProfileLayer[] = [];
  private axisViews: ISeriesPrimitiveAxisView[] = [];
  private valueLabels = true;

  constructor(private readonly cc: ChartController) {
    const renderer: IPrimitivePaneRenderer = { draw: () => {}, drawBackground: (target) => this.draw(target) };
    this.views = [{ zOrder: () => 'normal', renderer: () => renderer }];
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.requestUpdateFn = param.requestUpdate;
  }

  detached(): void {
    this.requestUpdateFn = null;
  }

  set(layers: ProfileLayer[]): void {
    this.layers = layers;
    this.axisViews = layers.map(({ config, profile }) => {
      const color = config.color3 ?? config.color;
      const row = profile.rows[profile.poc];
      const price = (row.low + row.high) / 2;
      return {
        coordinate: () => this.cc.priceToY(price) ?? -1000,
        text: () => this.cc.formatPrice(price),
        textColor: () => labelTextColor(color),
        backColor: () => color,
        visible: () => this.valueLabels,
      };
    });
    this.requestUpdateFn?.();
  }

  /** Shows or hides the POC's price on the price scale (Settings → Chart → Indicator values). */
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

  private draw(target: RenderTarget): void {
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      for (const { config, profile } of this.layers) {
        const widthPct = config.widthPct ?? NUMBER_DEFAULTS.widthPct;
        const full = (mediaSize.width * widthPct) / 100;
        const right = mediaSize.width;
        const up = config.color;
        const down = config.color2 ?? config.color;
        profile.rows.forEach((row, k) => {
          const top = this.cc.priceToY(row.high);
          const bottom = this.cc.priceToY(row.low);
          if (top === null || bottom === null || bottom < 0 || top > mediaSize.height) return;
          // A pixel between rows, when they are tall enough to spare it.
          const y = Math.round(top);
          const h = Math.max(1, Math.round(bottom) - y - (bottom - top >= 3 ? 1 : 0));
          const alpha = k >= profile.vaLow && k <= profile.vaHigh ? IN_AREA_ALPHA : OUT_AREA_ALPHA;
          const upWidth = (row.up / profile.max) * full;
          const downWidth = (row.down / profile.max) * full;
          ctx.fillStyle = withAlpha(up, alpha);
          ctx.fillRect(right - upWidth, y, upWidth, h);
          ctx.fillStyle = withAlpha(down, alpha);
          ctx.fillRect(right - upWidth - downWidth, y, downWidth, h);
        });

        // The point of control across the chart.
        const poc = profile.rows[profile.poc];
        const y = this.cc.priceToY((poc.low + poc.high) / 2);
        if (y === null) continue;
        ctx.strokeStyle = config.color3 ?? config.color;
        ctx.lineWidth = config.width;
        ctx.setLineDash([]);
        ctx.beginPath();
        const py = Math.round(y) + (config.width % 2 ? 0.5 : 0);
        ctx.moveTo(0, py);
        ctx.lineTo(right, py);
        ctx.stroke();
      }
    });
  }
}
