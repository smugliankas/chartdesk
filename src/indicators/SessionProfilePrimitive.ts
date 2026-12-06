import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, SeriesAttachedParameter, Time } from 'lightweight-charts';
import { withAlpha } from '../chart/appearance';
import type { ChartController } from '../chart/ChartController';
import type { IndicatorConfig } from './model';
import { NUMBER_DEFAULTS } from './model';
import type { SessionProfile } from './volumeProfile';

type RenderTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

/** One Session Volume Profile indicator and the profiles of its sessions. */
export interface SessionProfileLayer {
  config: IndicatorConfig;
  profiles: SessionProfile[];
}

/** Bars in the value area are stronger than the rest, as in the visible range profile. */
const IN_AREA_ALPHA = 0.5;
const OUT_AREA_ALPHA = 0.22;

/**
 * Draws session volume profiles: over each session's bars, a bar per row from the session's
 * first bar to the right, its up volume and down volume side by side, longest at the point of
 * control; the POC as a line across the session, the value area's top and bottom (VAH, VAL)
 * dotted. Under the candles, which stay readable through it.
 */
export class SessionProfilePrimitive implements ISeriesPrimitive<Time> {
  private requestUpdateFn: (() => void) | null = null;
  private readonly views: readonly IPrimitivePaneView[];
  private layers: SessionProfileLayer[] = [];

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

  set(layers: SessionProfileLayer[]): void {
    this.layers = layers;
    this.requestUpdateFn?.();
  }

  updateAllViews(): void {}

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  private draw(target: RenderTarget): void {
    const half = this.cc.chart.timeScale().options().barSpacing / 2;
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      for (const { config, profiles } of this.layers) {
        const widthPct = config.widthPct ?? NUMBER_DEFAULTS.widthPct;
        const up = config.color;
        const down = config.color2 ?? config.color;
        for (const { from, to, profile } of profiles) {
          const a = this.cc.timeToX(from);
          const b = this.cc.timeToX(to);
          if (a === null || b === null) continue;
          const left = Math.round(a - half);
          const right = Math.round(b + half);
          if (right < 0 || left > mediaSize.width) continue;
          const full = ((right - left) * widthPct) / 100;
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
            ctx.fillRect(left, y, upWidth, h);
            ctx.fillStyle = withAlpha(down, alpha);
            ctx.fillRect(left + upWidth, y, downWidth, h);
          });

          const line = (price: number, color: string, width: number, dash: number[]) => {
            const y = this.cc.priceToY(price);
            if (y === null) return;
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.setLineDash(dash);
            ctx.beginPath();
            const py = Math.round(y) + (width % 2 ? 0.5 : 0);
            ctx.moveTo(left, py);
            ctx.lineTo(right, py);
            ctx.stroke();
          };
          line(profile.rows[profile.vaHigh].high, withAlpha(up, 0.7), 1, [2, 2]);
          line(profile.rows[profile.vaLow].low, withAlpha(up, 0.7), 1, [2, 2]);
          const poc = profile.rows[profile.poc];
          line((poc.low + poc.high) / 2, config.color3 ?? config.color, config.width, []);
        }
      }
      ctx.setLineDash([]);
    });
  }
}
