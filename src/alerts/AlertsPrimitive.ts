import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  ISeriesPrimitiveAxisView,
  SeriesAttachedParameter,
  Time,
} from 'lightweight-charts';
import { labelTextColor, withAlpha } from '../chart/appearance';
import type { ChartController } from '../chart/ChartController';
import type { Drawing } from '../drawings/model';
import { alertPriceAt, type PriceAlert } from './AlertManager';
import { zoneOf } from './zone';

type RenderTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

/** The bell from the toolbar icon, as canvas paths (24×24 box). */
const BELL = new Path2D('M6 16V11a6 6 0 0112 0v5l1.5 2h-15z');
const BELL_CLAPPER = new Path2D('M10 20a2 2 0 004 0');

/** Draws a small bell badge centered at (x, y). */
export function drawBellBadge(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, background: string): void {
  const size = 18;
  ctx.save();
  ctx.fillStyle = background;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.roundRect(x - size / 2, y - size / 2, size, size, 4);
  ctx.fill();
  ctx.stroke();
  ctx.translate(x - 6, y - 6.5);
  ctx.scale(0.5, 0.5);
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke(BELL);
  ctx.stroke(BELL_CLAPPER);
  ctx.restore();
}

/**
 * Shows the current symbol's active alerts in the chart's own text color:
 * a dashed line (unless the alert sits on a drawing), a bell at the right edge,
 * and the level on the price scale (a zone: its top and bottom, see drawZone).
 */
export class AlertsPrimitive implements ISeriesPrimitive<Time> {
  private requestUpdateFn: (() => void) | null = null;
  private axisViews: ISeriesPrimitiveAxisView[] = [];
  private readonly views: readonly IPrimitivePaneView[];
  /** An alert being dragged, shown at its new level before it is saved. */
  private preview: { id: string; price: number } | null = null;

  constructor(
    private readonly cc: ChartController,
    private readonly alerts: () => readonly PriceAlert[],
    /** The drawing an alert sits on (a zone alert's rectangle gives the bell its place). */
    private readonly drawingOf: (id: string) => Drawing | undefined = () => undefined,
  ) {
    const renderer: IPrimitivePaneRenderer = { draw: (target) => this.draw(target) };
    this.views = [{ zOrder: () => 'normal', renderer: () => renderer }];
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

  setPreview(preview: { id: string; price: number } | null): void {
    this.preview = preview;
    this.requestUpdate();
  }

  /** Active alerts of the symbol on the chart, with their current level. */
  active(): { alert: PriceAlert; level: number }[] {
    const now = Date.now() / 1000;
    return this.alerts()
      .filter((a) => !a.triggeredAt)
      .map((alert) => ({
        alert,
        level: this.preview?.id === alert.id ? this.preview.price : alertPriceAt(alert, now),
      }));
  }

  updateAllViews(): void {
    const color = this.cc.themeColors.text;
    const text = labelTextColor(color);
    // A zone shows its top and bottom; any other alert its one level.
    const levels = this.active().flatMap(({ alert, level }) => {
      if (!alert.zone) return [level];
      const { top, bottom } = this.zoneNow(alert);
      return [top, bottom];
    });
    this.axisViews = levels.map((level) => {
      const y = this.cc.priceToY(level);
      const label = this.cc.formatPrice(level);
      return {
        coordinate: () => y ?? -100,
        text: () => label,
        textColor: () => text,
        backColor: () => color,
        visible: () => y !== null,
      };
    });
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  priceAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this.axisViews;
  }

  private draw(target: RenderTarget): void {
    const items = this.active();
    if (items.length === 0) return;
    const { text: color, background } = this.cc.themeColors;
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      for (const { alert, level } of items) {
        if (alert.zone) {
          this.drawZone(ctx, mediaSize.width, alert, color, background);
          continue;
        }
        const y = this.cc.priceToY(level);
        if (y === null) continue;
        const yy = Math.round(y) + 0.5;
        // Alerts on a drawing need no extra line: the drawing is already there.
        if (!alert.drawingId) {
          ctx.save();
          // Softer than the candles and drawings: short dashes, mostly see-through.
          ctx.strokeStyle = withAlpha(color, 0.35);
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 4]);
          ctx.beginPath();
          ctx.moveTo(0, yy);
          ctx.lineTo(mediaSize.width - 22, yy);
          ctx.stroke();
          ctx.restore();
        }
        drawBellBadge(ctx, mediaSize.width - 12, yy, withAlpha(color, 0.8), background);
      }
    });
  }

  /** A zone's top and bottom: its rectangle's while it is there (moved, it leads the saved alert). */
  private zoneNow(alert: PriceAlert): { top: number; bottom: number; right: number | null } {
    const d = alert.drawingId ? this.drawingOf(alert.drawingId) : undefined;
    if (!d || d.type !== 'rect') return { ...alert.zone!, right: null };
    const a = this.cc.timeToX(d.p1.time);
    const b = this.cc.timeToX(d.p2.time);
    return { ...zoneOf(d), right: a === null || b === null ? null : Math.max(a, b) };
  }

  /**
   * A zone alert: its top and bottom run on from the rectangle's right side to the bell as
   * faint dashes (the alert reaches past the box; maintainer's pick C, 2026-12-26), the bell at
   * the right edge across from the zone's middle.
   */
  private drawZone(ctx: CanvasRenderingContext2D, width: number, alert: PriceAlert, color: string, background: string): void {
    const zone = this.zoneNow(alert);
    const top = this.cc.priceToY(zone.top);
    const bottom = this.cc.priceToY(zone.bottom);
    if (top === null || bottom === null) return;
    const from = Math.max(zone.right ?? 0, 0);
    const to = width - 22;
    if (from < to) {
      ctx.save();
      ctx.strokeStyle = withAlpha(color, 0.35);
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      for (const y of [top, bottom]) {
        const yy = Math.round(y) + 0.5;
        ctx.moveTo(from, yy);
        ctx.lineTo(to, yy);
      }
      ctx.stroke();
      ctx.restore();
    }
    drawBellBadge(ctx, width - 12, Math.round((top + bottom) / 2) + 0.5, withAlpha(color, 0.8), background);
  }
}
