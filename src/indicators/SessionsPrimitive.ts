import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, SeriesAttachedParameter, Time } from 'lightweight-charts';
import { withAlpha } from '../chart/appearance';
import type { ChartController } from '../chart/ChartController';
import type { IndicatorConfig } from './model';
import type { SessionBox } from './sessions';

type RenderTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

/**
 * Draws the session boxes behind the candles: a fill, a line along the top and the bottom,
 * and the session's name where the settings put it.
 */
export class SessionsPrimitive implements ISeriesPrimitive<Time> {
  private requestUpdateFn: (() => void) | null = null;
  private readonly views: readonly IPrimitivePaneView[];
  private boxes: SessionBox[] = [];
  private config: IndicatorConfig | null = null;

  constructor(private readonly cc: ChartController) {
    const renderer: IPrimitivePaneRenderer = { draw: (target) => this.draw(target) };
    // Behind the candles, so they stay readable through the boxes.
    this.views = [{ zOrder: () => 'bottom', renderer: () => renderer }];
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.requestUpdateFn = param.requestUpdate;
  }

  detached(): void {
    this.requestUpdateFn = null;
  }

  /** What to draw: the boxes, and the settings they come from (null: nothing). */
  set(boxes: SessionBox[], config: IndicatorConfig | null): void {
    this.boxes = boxes;
    this.config = config;
    this.requestUpdateFn?.();
  }

  updateAllViews(): void {}

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  private draw(target: RenderTarget): void {
    const config = this.config;
    const sessions = config?.sessions;
    if (!config || !sessions || config.hidden || this.boxes.length === 0) return;
    const half = this.cc.chart.timeScale().options().barSpacing / 2;
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const names: { name: string; color: string; x1: number; x2: number; y1: number; y2: number }[] = [];
      for (const box of this.boxes) {
        const s = sessions[box.session];
        if (!s) continue;
        const a = this.cc.timeToX(box.from);
        const b = this.cc.timeToX(box.to);
        const top = this.cc.priceToY(box.high);
        const bottom = this.cc.priceToY(box.low);
        if (a === null || b === null || top === null || bottom === null) continue;
        const x1 = Math.round(a - half);
        const x2 = Math.round(b + half);
        if (x2 < 0 || x1 > mediaSize.width) continue;
        const y1 = Math.round(top) + 0.5;
        const y2 = Math.round(bottom) + 0.5;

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

        names.push({ name: s.name, color: s.border, x1, x2, y1, y2 });
      }

      // Names after all the boxes, so an overlapping box (London and New York) doesn't cover one.
      if (config.showNames === false) return;
      const size = config.nameSize ?? 11;
      const place = config.namePlace ?? 'above';
      const align = config.nameAlign ?? 'left';
      ctx.font = `500 ${size}px ${getComputedStyle(document.body).fontFamily}`;
      ctx.textAlign = align;
      ctx.textBaseline = place === 'above' || place === 'bottom' ? 'bottom' : 'top';
      for (const n of names) {
        // Inside a box too small for it, a name would sit on the candles: leave it out.
        if ((place === 'top' || place === 'bottom') && n.y2 - n.y1 < size + 6) continue;
        const x = align === 'left' ? n.x1 + 4 : align === 'right' ? n.x2 - 4 : (n.x1 + n.x2) / 2;
        const y = place === 'above' ? n.y1 - 3 : place === 'top' ? n.y1 + 3 : place === 'bottom' ? n.y2 - 3 : n.y2 + 3;
        ctx.fillStyle = n.color;
        ctx.fillText(n.name, x, y);
      }
    });
  }
}
