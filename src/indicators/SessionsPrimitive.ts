import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, SeriesAttachedParameter, Time } from 'lightweight-charts';
import { withAlpha } from '../chart/appearance';
import type { ChartController } from '../chart/ChartController';
import type { IndicatorConfig } from './model';
import type { SessionBox } from './sessions';

type RenderTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

/** One indicator's boxes (Sessions, or ICT Killzones) and its settings. */
export interface SessionLayer {
  config: IndicatorConfig;
  boxes: SessionBox[];
}

/**
 * Draws the session and killzone boxes: the fill and the top and bottom lines over the grid but
 * under the candles, and the names over the candles, so neither the grid nor the bars cut them.
 */
export class SessionsPrimitive implements ISeriesPrimitive<Time> {
  private requestUpdateFn: (() => void) | null = null;
  private readonly views: readonly IPrimitivePaneView[];
  private layers: SessionLayer[] = [];

  constructor(private readonly cc: ChartController) {
    const renderer: IPrimitivePaneRenderer = {
      // On the series' level: the background part goes under the candles, the rest over them.
      drawBackground: (target) => this.drawBoxes(target),
      draw: (target) => this.drawNames(target),
    };
    this.views = [{ zOrder: () => 'normal', renderer: () => renderer }];
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.requestUpdateFn = param.requestUpdate;
  }

  detached(): void {
    this.requestUpdateFn = null;
  }

  set(layers: SessionLayer[]): void {
    this.layers = layers;
    this.requestUpdateFn?.();
  }

  updateAllViews(): void {}

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  /** Each box on screen with its session, or nothing when it is off screen. */
  private *placed(mediaWidth: number) {
    const half = this.cc.chart.timeScale().options().barSpacing / 2;
    for (const { config, boxes } of this.layers) {
      const sessions = config.sessions;
      if (!sessions || config.hidden) continue;
      for (const box of boxes) {
        const s = sessions[box.session];
        if (!s) continue;
        const a = this.cc.timeToX(box.from);
        const b = this.cc.timeToX(box.to);
        const top = this.cc.priceToY(box.high);
        const bottom = this.cc.priceToY(box.low);
        if (a === null || b === null || top === null || bottom === null) continue;
        const x1 = Math.round(a - half);
        const x2 = Math.round(b + half);
        if (x2 < 0 || x1 > mediaWidth) continue;
        yield { config, s, x1, x2, y1: Math.round(top) + 0.5, y2: Math.round(bottom) + 0.5 };
      }
    }
  }

  private drawBoxes(target: RenderTarget): void {
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      for (const { s, x1, x2, y1, y2 } of this.placed(mediaSize.width)) {
        ctx.fillStyle = withAlpha(s.fill, Math.max(0, Math.min(100, s.opacity)) / 100);
        ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
        ctx.strokeStyle = s.border;
        ctx.lineWidth = 1;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y1);
        ctx.moveTo(x1, y2);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    });
  }

  private drawNames(target: RenderTarget): void {
    const font = getComputedStyle(document.body).fontFamily;
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      for (const { config, s, x1, x2, y1, y2 } of this.placed(mediaSize.width)) {
        if (config.showNames === false) continue;
        const size = config.nameSize ?? 11;
        const place = config.namePlace ?? 'above';
        const align = config.nameAlign ?? 'left';
        // Inside a box too small for it, a name would cover the candles: leave it out.
        if ((place === 'top' || place === 'bottom') && y2 - y1 < size + 6) continue;
        ctx.font = `500 ${size}px ${font}`;
        ctx.textAlign = align;
        ctx.textBaseline = place === 'above' || place === 'bottom' ? 'bottom' : 'top';
        const x = align === 'left' ? x1 + 4 : align === 'right' ? x2 - 4 : (x1 + x2) / 2;
        const y = place === 'above' ? y1 - 3 : place === 'top' ? y1 + 3 : place === 'bottom' ? y2 - 3 : y2 + 3;
        ctx.fillStyle = s.border;
        ctx.fillText(s.name, x, y);
      }
    });
  }
}
