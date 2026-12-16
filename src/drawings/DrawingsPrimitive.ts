import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  ISeriesPrimitiveAxisView,
  SeriesAttachedParameter,
  Time,
} from 'lightweight-charts';
import { APP_FONT, labelTextColor, readable, withAlpha } from '../chart/appearance';
import type { ChartController } from '../chart/ChartController';
import type { VolumeProfile } from '../indicators/volumeProfile';
import type { Candle, Timeframe } from '../types';
import { extendSegment, handlesOnScreen, segmentCrossesRect } from './geometry';
import { positionPath } from './positionPath';
import { barsBetween, profileSettings, rangeProfile } from './rangeProfile';
import {
  DEFAULT_FONT_SIZE,
  DEFAULT_LABEL_POS,
  DEFAULT_LABEL_SIZE,
  DEFAULT_WIDTH,
  DEFAULT_LOSS_COLOR,
  DEFAULT_PROFIT_COLOR,
  fibExtSpan,
  fibLevelsOf,
  fibPrice,
  fibShowsTrendLine,
  formatDuration,
  formatVolume,
  measureText,
  shownOn,
  styleSupport,
  TEXT_PADDING,
  textFont,
  textLineHeight,
  type Drawing,
  type LineStyle,
  type Point,
  type Position,
  type VolumeProfileDrawing,
} from './model';
import { t } from '../i18n';

type RenderTarget = Parameters<IPrimitivePaneRenderer['draw']>[0];

/** What the primitive needs to know to render. Implemented by DrawingManager. */
export interface DrawingSource {
  readonly drawings: readonly Drawing[];
  readonly preview: Drawing | null;
  readonly selectedIds: readonly string[];
  /** The drawing under the mouse (cursor tool only). */
  readonly hoveredId: string | null;
  /** Box being dragged out with ⌘/Ctrl to select drawings (pane pixels). */
  readonly selectBox: { x1: number; y1: number; x2: number; y2: number } | null;
  /** Hidden while the text is being edited in place. */
  readonly editingId: string | null;
  /** All drawings hidden ("hide drawings" toggle). */
  readonly hidden: boolean;
  readonly measure: { p1: Point; p2: Point } | null;
  /** The chart's timeframe; drawings limited to other timeframes are not shown. */
  readonly timeframe: Timeframe | null;
  /** Drawings hidden while a bar replay is on. */
  readonly replayHidden: ReadonlySet<string> | null;
}

const LABEL_FONT = `11px ${APP_FONT}`;

/** The visible part of the chart in bar indexes and prices, with a margin around it. */
export interface ViewWindow {
  from: number;
  to: number;
  low: number;
  high: number;
}

/** Volume profile rows in the value area are stronger than the rest, as in the indicators. */
const IN_AREA_ALPHA = 0.5;
const OUT_AREA_ALPHA = 0.22;

/** A fixed range volume profile worked out for a drawing, and what it was worked out from. */
interface ProfileEntry {
  key: string;
  candles: readonly Candle[];
  profile: VolumeProfile | null;
}

const overlaps = (a1: number, a2: number, b1: number, b2: number) => Math.max(a1, a2) >= b1 && Math.min(a1, a2) <= b2;

/**
 * A single Lightweight Charts primitive that paints every drawing on top of the candles,
 * plus price-axis labels for horizontal lines.
 */
export class DrawingsPrimitive implements ISeriesPrimitive<Time> {
  private requestUpdateFn: (() => void) | null = null;
  private readonly views: readonly IPrimitivePaneView[];
  private axisViews: ISeriesPrimitiveAxisView[] = [];

  constructor(
    private readonly source: DrawingSource,
    private readonly cc: ChartController,
  ) {
    const renderer: IPrimitivePaneRenderer = { draw: (target) => this.draw(target) };
    // Volume profiles' rows go under the candles (as the Volume Profile indicators' do), so the
    // candles stay readable through them; everything else, their lines included, on top.
    const below: IPrimitivePaneRenderer = { draw: () => {}, drawBackground: (target) => this.drawBelow(target) };
    this.views = [
      { zOrder: () => 'normal', renderer: () => below },
      { zOrder: () => 'top', renderer: () => renderer },
    ];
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

  updateAllViews(): void {
    // Labels only for lines inside the visible price range: with thousands of lines,
    // labels off screen would still cost time on every frame.
    const pane = this.cc.paneSize();
    const top = this.cc.yToPrice(0);
    const bottom = this.cc.yToPrice(pane.height);
    const lo = top === null || bottom === null ? -Infinity : Math.min(top, bottom);
    const hi = top === null || bottom === null ? Infinity : Math.max(top, bottom);
    this.axisViews = this.levelLines()
      .filter(({ price }) => price >= lo && price <= hi)
      .map(({ d, price }) => {
        const y = this.cc.priceToY(price);
        const text = this.cc.formatPrice(price);
        return {
          coordinate: () => y ?? -100,
          text: () => text,
          textColor: () => labelTextColor(d.color),
          backColor: () => d.color,
          visible: () => y !== null,
        };
      });
  }

  /** Fixed range volume profiles by drawing id, worked out again only when their bars or settings change. */
  private profiles = new Map<string, ProfileEntry>();

  /**
   * A fixed range volume profile's rows, from the chart's bars between its two times. Kept
   * until the drawing's range or settings change, the bars are replaced, or (when the range
   * reaches the last bar) the last bar moves.
   */
  profileOf(d: VolumeProfileDrawing): VolumeProfile | null {
    const candles = this.cc.candlesView();
    const bars = barsBetween(candles, d.p1.time, d.p2.time);
    const { rows, valueArea } = profileSettings(d);
    const n = candles.length;
    let key = `${bars?.from}:${bars?.to}:${rows}:${valueArea}:${n}`;
    if (bars && bars.to === n - 1) {
      const c = candles[n - 1];
      key += `:${c.time}:${c.high}:${c.low}:${c.close}:${c.volume}`;
    }
    const hit = this.profiles.get(d.id);
    if (hit && hit.key === key && hit.candles === candles) return hit.profile;
    const profile = rangeProfile(candles, d);
    this.profiles.set(d.id, { key, candles, profile });
    return profile;
  }

  /**
   * Where a fixed range volume profile sits on screen: from its first bar's left edge to its
   * last bar's right edge, from its highest row to its lowest. Null when it has no profile.
   */
  profileBox(d: VolumeProfileDrawing): { left: number; right: number; top: number; bottom: number; profile: VolumeProfile } | null {
    const profile = this.profileOf(d);
    if (!profile) return null;
    const a = this.cc.timeToX(Math.min(d.p1.time, d.p2.time));
    const b = this.cc.timeToX(Math.max(d.p1.time, d.p2.time));
    const top = this.cc.priceToY(profile.rows[profile.rows.length - 1].high);
    const bottom = this.cc.priceToY(profile.rows[0].low);
    if (a === null || b === null || top === null || bottom === null) return null;
    const half = this.cc.chart.timeScale().options().barSpacing / 2;
    return { left: a - half, right: b + half, top, bottom, profile };
  }

  private levelCache: {
    drawings: readonly Drawing[];
    hidden: boolean;
    timeframe: Timeframe | null;
    replayHidden: ReadonlySet<string> | null;
    lines: { d: Drawing; price: number }[];
  } | null = null;

  /** Drawings with a price label (horizontal lines and rays, cross lines). Worked out again only when the drawings change. */
  private levelLines(): { d: Drawing; price: number }[] {
    const { drawings, hidden, timeframe, replayHidden } = this.source;
    const c = this.levelCache;
    if (c && c.drawings === drawings && c.hidden === hidden && c.timeframe === timeframe && c.replayHidden === replayHidden) return c.lines;
    const lines = hidden
      ? []
      : drawings
          .filter((d) => !d.hidden && shownOn(d, timeframe) && !replayHidden?.has(d.id))
          .flatMap((d): { d: Drawing; price: number }[] =>
            d.type === 'hline' ? [{ d, price: d.price }] : d.type === 'hray' || d.type === 'cross' ? [{ d, price: d.p.price }] : [],
          );
    this.levelCache = { drawings, hidden, timeframe, replayHidden, lines };
    return lines;
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.views;
  }

  priceAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this.axisViews;
  }

  // --- rendering ----------------------------------------------------------

  /**
   * The visible area plus a margin, or null when it can't be worked out yet.
   * Drawings entirely outside it are skipped, so thousands of them stay fast.
   */
  viewWindow(): ViewWindow | null {
    const range = this.cc.chart.timeScale().getVisibleLogicalRange();
    const pane = this.cc.paneSize();
    const top = this.cc.yToPrice(0);
    const bottom = this.cc.yToPrice(pane.height);
    if (!range || top === null || bottom === null) return null;
    const bars = range.to - range.from;
    const prices = Math.abs(top - bottom);
    return {
      from: range.from - 5 - bars * 0.15,
      to: range.to + 5 + bars * 0.15,
      low: Math.min(top, bottom) - prices * 0.15,
      high: Math.max(top, bottom) + prices * 0.15,
    };
  }

  /** Whether any part of the drawing can be on screen. When unsure, says yes. */
  inView(d: Drawing, w: ViewWindow): boolean {
    const L = (t: number) => this.cc.timeToLogical(t);
    const priceIn = (p: number) => p >= w.low && p <= w.high;
    switch (d.type) {
      case 'hline':
        return priceIn(d.price);
      case 'vline':
        return L(d.time) >= w.from && L(d.time) <= w.to;
      case 'hray':
        return priceIn(d.p.price) && L(d.p.time) <= w.to;
      case 'cross':
        return priceIn(d.p.price) || (L(d.p.time) >= w.from && L(d.p.time) <= w.to);
      case 'ray':
      case 'extended': {
        // They reach past their points, so test the line itself against the screen.
        const a = this.xy(d.p1);
        const b = this.xy(d.p2);
        if (!a || !b) return true;
        const pane = this.cc.paneSize();
        const reach = (pane.width + pane.height) * 4;
        const [x1, y1, x2, y2] = extendSegment(a.x, a.y, b.x, b.y, reach, d.type === 'extended');
        return segmentCrossesRect(x1, y1, x2, y2, -50, -50, pane.width + 50, pane.height + 50);
      }
      case 'text':
        // Extends right and down from its point; only skip it when clearly away.
        return L(d.p.time) <= w.to && L(d.p.time) >= w.from - (w.to - w.from) && d.p.price >= w.low;
      case 'long':
      case 'short':
        return overlaps(L(d.entry.time), L(d.endTime), w.from, w.to) && overlaps(Math.min(d.tp, d.sl), Math.max(d.tp, d.sl), w.low, w.high);
      case 'brush': {
        let t1 = Infinity, t2 = -Infinity, p1 = Infinity, p2 = -Infinity;
        for (const p of d.points) {
          t1 = Math.min(t1, p.time);
          t2 = Math.max(t2, p.time);
          p1 = Math.min(p1, p.price);
          p2 = Math.max(p2, p.price);
        }
        return overlaps(L(t1), L(t2), w.from, w.to) && overlaps(p1, p2, w.low, w.high);
      }
      case 'fibext': {
        // The move and the levels to its right; labels stick out further, so a little margin.
        const span = fibExtSpan(d);
        const prices = [d.p1.price, d.p2.price, d.p3.price, ...fibLevelsOf(d).map((l) => fibPrice(d, l))];
        const t1 = Math.min(d.p1.time, d.p2.time, d.p3.time);
        const t2 = Math.max(d.p1.time, d.p2.time, span.to);
        return overlaps(L(t1), L(t2) + 30, w.from, w.to) && overlaps(Math.min(...prices), Math.max(...prices), w.low, w.high);
      }
      case 'vprofile': {
        if (!overlaps(L(d.p1.time), L(d.p2.time), w.from - 1, w.to + 1)) return false;
        const p = this.profileOf(d);
        return !p || overlaps(p.rows[0].low, p.rows[p.rows.length - 1].high, w.low, w.high);
      }
      case 'channel':
        return (
          overlaps(L(d.p1.time), L(d.p2.time), w.from, w.to) &&
          overlaps(
            Math.min(d.p1.price, d.p2.price, d.p1.price + d.offset, d.p2.price + d.offset),
            Math.max(d.p1.price, d.p2.price, d.p1.price + d.offset, d.p2.price + d.offset),
            w.low,
            w.high,
          )
        );
      default:
        // Two-point drawings (trend, arrow, rectangle, Fibonacci, ranges): their box.
        return overlaps(L(d.p1.time), L(d.p2.time), w.from, w.to) && overlaps(d.p1.price, d.p2.price, w.low, w.high);
    }
  }

  private draw(target: RenderTarget): void {
    target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
      const { drawings, preview, selectedIds, editingId, measure, hidden, timeframe, selectBox, replayHidden } = this.source;
      const size = { w: mediaSize.width, h: mediaSize.height };
      const w = this.viewWindow();
      // Profiles of deleted drawings go.
      for (const id of this.profiles.keys()) if (id !== preview?.id && !drawings.some((d) => d.id === id)) this.profiles.delete(id);
      if (!hidden) {
        for (const d of drawings) {
          if (d.id === editingId || d.hidden || !shownOn(d, timeframe) || replayHidden?.has(d.id)) continue;
          const selected = selectedIds.includes(d.id);
          if (!selected && w && !this.inView(d, w)) continue;
          this.drawOne(ctx, size, d, selected);
        }
      }
      if (preview) this.drawOne(ctx, size, preview, true);
      if (measure) this.drawMeasure(ctx, measure.p1, measure.p2);
      if (selectBox) drawSelectBox(ctx, selectBox);
    });
  }

  /** The rows of the fixed range volume profiles on screen (under the candles). */
  private drawBelow(target: RenderTarget): void {
    const { drawings, preview, selectedIds, editingId, hidden, timeframe, replayHidden } = this.source;
    const list = hidden ? [] : drawings.filter((d) => d.type === 'vprofile' && d.id !== editingId && !d.hidden && shownOn(d, timeframe) && !replayHidden?.has(d.id));
    if (preview?.type === 'vprofile') list.push(preview);
    if (list.length === 0) return;
    const w = this.viewWindow();
    target.useMediaCoordinateSpace(({ context: ctx }) => {
      for (const d of list) {
        if (d.type !== 'vprofile') continue;
        const selected = d === preview || selectedIds.includes(d.id);
        if (!selected && w && !this.inView(d, w)) continue;
        this.drawProfileRows(ctx, d, selected);
      }
      resetState(ctx);
    });
  }

  private xy(p: Point): { x: number; y: number } | null {
    const x = this.cc.timeToX(p.time);
    const y = this.cc.priceToY(p.price);
    return x === null || y === null ? null : { x, y };
  }

  private drawOne(ctx: CanvasRenderingContext2D, size: { w: number; h: number }, d: Drawing, selected: boolean): void {
    // No ctx.save()/restore() per drawing (slow with thousands of them): every drawing
    // sets what it uses, and resetState() puts back what some of them change.
    const theme = this.cc.themeColors;
    const color = readable(d.color, theme.background, theme.text);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    const width = d.width ?? DEFAULT_WIDTH;
    ctx.lineWidth = width;
    // Selected: the drawing looks the same; its handles (the dots at its points) show it.
    setDash(ctx, d.lineStyle ?? 'solid', width);
    ctx.font = LABEL_FONT;
    const reach = (size.w + size.h) * 4;

    switch (d.type) {
      case 'hline': {
        const y = this.cc.priceToY(d.price);
        if (y !== null) line(ctx, 0, y, size.w, y);
        break;
      }

      case 'vline': {
        const x = this.cc.timeToX(d.time);
        if (x !== null) line(ctx, x, 0, x, size.h);
        break;
      }

      case 'hray': {
        const p = this.xy(d.p);
        if (p) line(ctx, p.x, p.y, size.w, p.y);
        break;
      }

      case 'cross': {
        const p = this.xy(d.p);
        if (!p) break;
        line(ctx, 0, p.y, size.w, p.y);
        line(ctx, p.x, 0, p.x, size.h);
        break;
      }

      case 'arrow': {
        const a = this.xy(d.p1);
        const b = this.xy(d.p2);
        if (!a || !b) break;
        const head = 8 + width * 2;
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        // Stop the shaft under the arrowhead, so a thick line doesn't poke through its tip.
        const k = len > head ? (len - head * 0.6) / len : 0;
        line(ctx, a.x, a.y, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
        arrowHead(ctx, a.x, a.y, b.x, b.y, head);
        break;
      }

      case 'channel': {
        const a = this.xy(d.p1);
        const b = this.xy(d.p2);
        const a2 = this.xy({ time: d.p1.time, price: d.p1.price + d.offset });
        const b2 = this.xy({ time: d.p2.time, price: d.p2.price + d.offset });
        if (!a || !b || !a2 || !b2) break;
        ctx.globalAlpha = 0.1;
        if (d.fillColor) ctx.fillStyle = d.fillColor;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(b2.x, b2.y);
        ctx.lineTo(a2.x, a2.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = color;
        ctx.globalAlpha = 1;
        line(ctx, a.x, a.y, b.x, b.y);
        line(ctx, a2.x, a2.y, b2.x, b2.y);
        ctx.save();
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.7;
        ctx.setLineDash([4, 4]);
        line(ctx, (a.x + a2.x) / 2, (a.y + a2.y) / 2, (b.x + b2.x) / 2, (b.y + b2.y) / 2);
        ctx.restore();
        break;
      }

      case 'pricerange':
      case 'daterange': {
        const a = this.xy(d.p1);
        const b = this.xy(d.p2);
        if (!a || !b) break;
        this.drawRange(ctx, d.type, d.p1, d.p2, a, b, color);
        break;
      }

      case 'vprofile':
        this.drawProfile(ctx, d, color, selected);
        break;

      case 'brush': {
        const pts = d.points.map((p) => this.xy(p)).filter((p): p is { x: number; y: number } => p !== null);
        if (pts.length < 2) break;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        // A smooth curve through the points: each one bends the line toward it, and the curve
        // passes through the midpoints between them (no corners).
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
        }
        ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
        ctx.stroke();
        break;
      }

      case 'trend':
      case 'ray':
      case 'extended': {
        const a = this.xy(d.p1);
        const b = this.xy(d.p2);
        if (!a || !b) break;
        if (d.type === 'trend') line(ctx, a.x, a.y, b.x, b.y);
        else {
          const [x1, y1, x2, y2] = extendSegment(a.x, a.y, b.x, b.y, reach, d.type === 'extended');
          line(ctx, x1, y1, x2, y2);
        }
        break;
      }

      case 'rect': {
        const a = this.xy(d.p1);
        const b = this.xy(d.p2);
        if (!a || !b) break;
        const x = Math.min(a.x, b.x);
        const y = Math.min(a.y, b.y);
        const w = Math.abs(b.x - a.x);
        const h = Math.abs(b.y - a.y);
        ctx.globalAlpha = 0.15;
        if (d.fillColor) ctx.fillStyle = d.fillColor;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = color;
        ctx.globalAlpha = 1;
        ctx.strokeRect(x, y, w, h);
        if (d.midLine) {
          ctx.save();
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.7;
          ctx.setLineDash([4, 4]);
          line(ctx, x, y + h / 2, x + w, y + h / 2);
          ctx.restore();
        }
        break;
      }

      case 'fib': {
        const a = this.xy(d.p1);
        const b = this.xy(d.p2);
        if (!a || !b) break;
        const left = Math.min(a.x, b.x);
        const right = Math.max(a.x, b.x);
        if (fibShowsTrendLine(d)) {
          ctx.save();
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          line(ctx, a.x, a.y, b.x, b.y);
          ctx.restore();
        }
        // Level labels sit to the right of the lines, so they never cross the candles inside.
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        for (const level of fibLevelsOf(d)) {
          const price = fibPrice(d, level);
          const y = this.cc.priceToY(price);
          if (y === null) continue;
          line(ctx, left, y, right, y);
          ctx.fillText(`${level} (${this.cc.formatPrice(price)})`, right + 6, y);
        }
        break;
      }

      case 'fibext': {
        const a = this.xy(d.p1);
        const b = this.xy(d.p2);
        const c = this.xy(d.p3);
        if (!a || !b || !c) break;
        if (fibShowsTrendLine(d)) {
          ctx.save();
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          line(ctx, a.x, a.y, b.x, b.y);
          line(ctx, b.x, b.y, c.x, c.y);
          ctx.restore();
        }
        const span = fibExtSpan(d);
        const x1 = this.cc.timeToX(span.from);
        const x2 = this.cc.timeToX(span.to);
        if (x1 === null || x2 === null) break;
        // At least a short stretch, so a move drawn within one bar still shows its levels.
        const left = Math.min(x1, x2);
        const right = Math.max(Math.max(x1, x2), left + 40);
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';
        for (const level of fibLevelsOf(d)) {
          const price = fibPrice(d, level);
          const y = this.cc.priceToY(price);
          if (y === null) continue;
          line(ctx, left, y, right, y);
          ctx.fillText(`${level} (${this.cc.formatPrice(price)})`, right + 6, y);
        }
        break;
      }

      case 'text': {
        const p = this.xy(d.p);
        if (!p) break;
        const fontSize = d.fontSize ?? DEFAULT_FONT_SIZE;
        const box = measureText(d.text, fontSize);
        if (selected) {
          ctx.globalAlpha = 0.12;
          ctx.fillRect(p.x, p.y, box.width, box.height);
          ctx.globalAlpha = 1;
          ctx.lineWidth = 1;
          ctx.setLineDash([]);
          ctx.strokeRect(p.x, p.y, box.width, box.height);
        }
        ctx.font = textFont(fontSize);
        ctx.textBaseline = 'top';
        const lh = textLineHeight(fontSize);
        const offset = (lh - fontSize) / 2;
        d.text.split('\n').forEach((l, i) => ctx.fillText(l, p.x + TEXT_PADDING, p.y + TEXT_PADDING + i * lh + offset));
        break;
      }

      case 'long':
      case 'short':
        // Its figures show only while it's pointed at, selected or being drawn.
        this.drawPosition(ctx, d, selected || d.id === this.source.hoveredId);
        break;
    }

    if (d.label && styleSupport(d.type).label) {
      ctx.setLineDash([]);
      this.drawLabel(ctx, size, d, color);
    }
    ctx.shadowBlur = 0;
    if (selected && !d.locked) {
      ctx.setLineDash([]);
      for (const h of handlesOnScreen(d, this.cc)) handle(ctx, h.x, h.y, theme.background, squareHandle(d, h.part));
    }
    resetState(ctx);
  }

  /**
   * A drawing's text, at one of nine places. On a line: above, on or below it, at its left end,
   * middle or right end, turned along the line. In a box: at its top, middle or bottom, left,
   * center or right. "On the line" puts a patch of background behind the text so it reads.
   */
  private drawLabel(ctx: CanvasRenderingContext2D, size: { w: number; h: number }, d: Drawing, color: string): void {
    const [v, h] = (d.labelPos ?? DEFAULT_LABEL_POS).split('-') as ['top' | 'middle' | 'bottom', 'left' | 'center' | 'right'];
    const fontSize = d.labelSize ?? DEFAULT_LABEL_SIZE;
    const gap = 4 + (d.width ?? DEFAULT_WIDTH) / 2;
    ctx.font = textFont(fontSize);
    ctx.fillStyle = color;
    ctx.globalAlpha = 1;

    // Boxes: the text sits inside.
    if (d.type === 'rect') {
      const a = this.xy(d.p1);
      const b = this.xy(d.p2);
      if (!a || !b) return;
      const left = Math.min(a.x, b.x) + 6;
      const right = Math.max(a.x, b.x) - 6;
      const top = Math.min(a.y, b.y) + 4;
      const bottom = Math.max(a.y, b.y) - 4;
      const x = h === 'left' ? left : h === 'right' ? right : (left + right) / 2;
      const y = v === 'top' ? top : v === 'bottom' ? bottom : (top + bottom) / 2;
      ctx.textAlign = h;
      ctx.textBaseline = v === 'middle' ? 'middle' : v;
      ctx.fillText(d.label!, x, y);
      return;
    }

    // Lines: a stretch from (x1, y1) to (x2, y2) on screen, left to right.
    let seg: [number, number, number, number] | null = null;
    switch (d.type) {
      case 'hline': {
        const y = this.cc.priceToY(d.price);
        if (y !== null) seg = [8, y, size.w - 8, y];
        break;
      }
      case 'hray': {
        const p = this.xy(d.p);
        if (p) seg = [p.x + 8, p.y, size.w - 8, p.y];
        break;
      }
      case 'cross': {
        const p = this.xy(d.p);
        if (p) seg = [8, p.y, size.w - 8, p.y];
        break;
      }
      case 'vline': {
        const x = this.cc.timeToX(d.time);
        if (x === null) return;
        // Up the line: left end at the bottom, right end at the top (like a turned label).
        seg = [x, size.h - 8, x, 8];
        break;
      }
      default: {
        if (!('p1' in d) || !('p2' in d)) return;
        const a = this.xy(d.p1);
        const b = this.xy(d.p2);
        if (!a || !b) return;
        seg = a.x <= b.x ? [a.x, a.y, b.x, b.y] : [b.x, b.y, a.x, a.y];
      }
    }
    if (!seg) return;
    const [x1, y1, x2, y2] = seg;
    let angle = Math.atan2(y2 - y1, x2 - x1);
    if (d.type === 'vline') angle = -Math.PI / 2;
    const t = h === 'left' ? 0 : h === 'right' ? 1 : 0.5;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    const inset = h === 'left' ? 4 : h === 'right' ? -4 : 0;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    ctx.textAlign = h;
    ctx.textBaseline = v === 'top' ? 'bottom' : v === 'bottom' ? 'top' : 'middle';
    const ty = v === 'top' ? -gap : v === 'bottom' ? gap : 0;
    if (v === 'middle') {
      const w = ctx.measureText(d.label!).width;
      const bx = h === 'left' ? inset - 3 : h === 'right' ? inset - w - 3 : -w / 2 - 3;
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.fillStyle = this.cc.themeColors.background;
      ctx.fillRect(bx, -fontSize / 2 - 2, w + 6, fontSize + 4);
      ctx.restore();
    }
    ctx.fillText(d.label!, inset, ty);
    ctx.restore();
  }

  /**
   * Fixed range volume profile, over the candles (its rows are under them: drawProfileRows): the
   * POC as a line across the range in the drawing's color, line width and style, the value
   * area's top and bottom (VAH, VAL) dotted. With no bars in it, its two ends are drawn while
   * selected, so it can still be found and moved.
   */
  private drawProfile(ctx: CanvasRenderingContext2D, d: VolumeProfileDrawing, color: string, selected: boolean): void {
    const box = this.profileBox(d);
    if (!box) {
      if (!selected) return;
      ctx.save();
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      for (const t of [d.p1.time, d.p2.time]) {
        const x = this.cc.timeToX(t);
        const y1 = this.cc.priceToY(d.p1.price);
        const y2 = this.cc.priceToY(d.p2.price);
        if (x !== null && y1 !== null && y2 !== null) line(ctx, x, Math.min(y1, y2) - 20, x, Math.max(y1, y2) + 20);
      }
      ctx.restore();
      return;
    }
    const { profile } = box;
    const { upColor } = profileSettings(d);
    const left = Math.round(box.left);
    const right = Math.round(box.right);
    const across = (price: number) => {
      const y = this.cc.priceToY(price);
      if (y === null) return;
      const py = Math.round(y) + (ctx.lineWidth % 2 ? 0.5 : 0);
      line(ctx, left, py, right, py);
    };
    ctx.save();
    ctx.strokeStyle = withAlpha(upColor, 0.7);
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    across(profile.rows[profile.vaHigh].high);
    across(profile.rows[profile.vaLow].low);
    ctx.restore();
    const poc = profile.rows[profile.poc];
    ctx.strokeStyle = color;
    across((poc.low + poc.high) / 2);
  }

  /**
   * A fixed range volume profile's rows (drawn under the candles): a bar per row from the
   * range's first bar to the right, up volume and down volume side by side, the longest (the
   * point of control) `widthPct` of the range wide. Selected, the range is shaded lightly.
   */
  private drawProfileRows(ctx: CanvasRenderingContext2D, d: VolumeProfileDrawing, selected: boolean): void {
    const box = this.profileBox(d);
    if (!box) return;
    const { profile } = box;
    const { widthPct, upColor, downColor } = profileSettings(d);
    const left = Math.round(box.left);
    const right = Math.round(box.right);
    if (selected) {
      ctx.fillStyle = withAlpha(upColor, 0.07);
      ctx.fillRect(left, box.top, right - left, box.bottom - box.top);
    }
    const full = ((right - left) * widthPct) / 100;
    profile.rows.forEach((row, k) => {
      const top = this.cc.priceToY(row.high);
      const bottom = this.cc.priceToY(row.low);
      if (top === null || bottom === null) return;
      // A pixel between rows, when they are tall enough to spare it.
      const y = Math.round(top);
      const h = Math.max(1, Math.round(bottom) - y - (bottom - top >= 3 ? 1 : 0));
      const alpha = k >= profile.vaLow && k <= profile.vaHigh ? IN_AREA_ALPHA : OUT_AREA_ALPHA;
      const upWidth = (row.up / profile.max) * full;
      const downWidth = (row.down / profile.max) * full;
      ctx.fillStyle = withAlpha(upColor, alpha);
      ctx.fillRect(left, y, upWidth, h);
      ctx.fillStyle = withAlpha(downColor, alpha);
      ctx.fillRect(left + upWidth, y, downWidth, h);
    });
  }

  /** Price range: the distance between two prices. Date range: the bars and time between two dates. */
  private drawRange(
    ctx: CanvasRenderingContext2D,
    kind: 'pricerange' | 'daterange',
    p1: Point,
    p2: Point,
    a: { x: number; y: number },
    b: { x: number; y: number },
    color: string,
  ): void {
    const left = Math.min(a.x, b.x);
    const right = Math.max(a.x, b.x);
    const top = Math.min(a.y, b.y);
    const bottom = Math.max(a.y, b.y);
    ctx.globalAlpha = 0.12;
    ctx.fillRect(left, top, right - left, bottom - top);
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.setLineDash([]);

    let text: string;
    let labelY: number;
    let where: 'above' | 'below';
    if (kind === 'pricerange') {
      line(ctx, left, a.y, right, a.y);
      line(ctx, left, b.y, right, b.y);
      const cx = (left + right) / 2;
      line(ctx, cx, a.y, cx, b.y);
      if (Math.abs(b.y - a.y) > 10) arrowHead(ctx, cx, a.y, cx, b.y, 7);
      const diff = p2.price - p1.price;
      const pct = p1.price !== 0 ? (diff / p1.price) * 100 : 0;
      const sign = diff >= 0 ? '+' : '−';
      text = `${sign}${this.cc.formatPrice(Math.abs(diff))} (${sign}${Math.abs(pct).toFixed(2)}%)`;
      // Label beyond the end point, like TradingView: above when the range goes up.
      where = b.y <= a.y ? 'above' : 'below';
      labelY = where === 'above' ? top : bottom;
    } else {
      line(ctx, a.x, top, a.x, bottom);
      line(ctx, b.x, top, b.x, bottom);
      const cy = (top + bottom) / 2;
      line(ctx, a.x, cy, b.x, cy);
      if (Math.abs(b.x - a.x) > 10) arrowHead(ctx, a.x, cy, b.x, cy, 7);
      const i1 = this.cc.timeToLogical(p1.time);
      const i2 = this.cc.timeToLogical(p2.time);
      const bars = Math.round(i2 - i1);
      let volume = 0;
      let hasVolume = false;
      for (let i = Math.round(Math.min(i1, i2)); i <= Math.round(Math.max(i1, i2)); i++) {
        const c = this.cc.candleAt(i);
        if (c?.volume !== undefined) {
          volume += c.volume;
          hasVolume = true;
        }
      }
      text = t('drawings.bars', { n: bars, duration: `${bars < 0 ? '−' : ''}${formatDuration(p2.time - p1.time)}` });
      if (hasVolume) text += `\n${t('drawings.volume', { volume: formatVolume(volume) })}`;
      where = 'below';
      labelY = bottom;
    }
    label(ctx, text, (left + right) / 2, labelY, where, color);
  }

  private drawPosition(ctx: CanvasRenderingContext2D, d: Position, showInfo: boolean): void {
    const x1 = this.cc.timeToX(d.entry.time);
    const x2 = this.cc.timeToX(d.endTime);
    const yE = this.cc.priceToY(d.entry.price);
    const yT = this.cc.priceToY(d.tp);
    const yS = this.cc.priceToY(d.sl);
    if (x1 === null || x2 === null || yE === null || yT === null || yS === null) return;
    const left = Math.min(x1, x2);
    const w = Math.max(Math.abs(x2 - x1), 1);

    const zone = (y1: number, y2: number, color: string) => {
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.2;
      ctx.fillRect(left, Math.min(y1, y2), w, Math.abs(y2 - y1));
      ctx.globalAlpha = 1;
    };
    const profit = d.profitColor ?? DEFAULT_PROFIT_COLOR;
    const loss = d.lossColor ?? DEFAULT_LOSS_COLOR;
    zone(yE, yT, profit);
    zone(yE, yS, loss);

    // Where the trade went, as in TradingView: from the bar where the price reached the entry
    // (none yet: nothing), the part of the zone it reached, darker, up to the bar where the
    // trade closed (or the last bar), and a dashed line from the entry there.
    const path = positionPath(d, this.cc.candlesView());
    const xStart = path ? this.cc.timeToX(path.start) : null;
    const xEnd = path ? this.cc.timeToX(path.time) : null;
    const yEnd = path ? this.cc.priceToY(path.price) : null;
    if (path && xStart !== null && xEnd !== null && yEnd !== null) {
      const clamp = (x: number) => Math.min(Math.max(x, left), left + w);
      const a = clamp(xStart);
      const b = clamp(xEnd);
      const inProfit = path.outcome === 'target' || (path.outcome === 'open' && (d.type === 'long' ? path.price > d.entry.price : path.price < d.entry.price));
      ctx.fillStyle = inProfit ? profit : loss;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(a, Math.min(yE, yEnd), Math.max(b - a, 1), Math.abs(yEnd - yE));
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = this.cc.themeColors.text;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      line(ctx, a, yE, b, yEnd);
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = this.cc.themeColors.text;
    ctx.lineWidth = 1;
    line(ctx, left, yE, left + w, yE);
    if (!showInfo) return;

    const entry = d.entry.price;
    const reward = Math.abs(d.tp - entry);
    const risk = Math.abs(d.sl - entry);
    const pct = (diff: number) => ((diff / entry) * 100).toFixed(2);
    const rr = risk > 0 ? (reward / risk).toFixed(2) : '∞';

    const cx = left + w / 2;
    label(ctx, t('drawings.target', { price: this.cc.formatPrice(d.tp), pct: pct(reward) }), cx, yT, yT < yE ? 'above' : 'below', profit);
    label(ctx, t('drawings.stop', { price: this.cc.formatPrice(d.sl), pct: pct(risk) }), cx, yS, yS < yE ? 'above' : 'below', loss);
    // Just under the entry line, so the line itself stays visible.
    label(ctx, `${t(d.type === 'long' ? 'drawings.long' : 'drawings.short')} · R:R ${rr}`, cx, yE + 2, 'below', '#3a4154');
  }

  private drawMeasure(ctx: CanvasRenderingContext2D, p1: Point, p2: Point): void {
    const a = this.xy(p1);
    const b = this.xy(p2);
    if (!a || !b) return;
    const up = p2.price >= p1.price;
    const color = up ? '#4f8cff' : '#ef5350';

    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.15;
    ctx.fillRect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    line(ctx, a.x, a.y, b.x, b.y);
    ctx.setLineDash([]);

    const diff = p2.price - p1.price;
    const pct = p1.price !== 0 ? (diff / p1.price) * 100 : 0;
    const bars = Math.round(this.cc.timeToLogical(p2.time) - this.cc.timeToLogical(p1.time));
    const sign = diff >= 0 ? '+' : '−';
    const text =
      `${sign}${this.cc.formatPrice(Math.abs(diff))} (${sign}${Math.abs(pct).toFixed(2)}%)\n` +
      t('drawings.bars', { n: Math.abs(bars), duration: formatDuration(p2.time - p1.time) });
    ctx.font = LABEL_FONT;
    label(ctx, text, (a.x + b.x) / 2, Math.max(a.y, b.y) + 8, 'below', color);
    ctx.restore();
  }
}

// --- canvas helpers ------------------------------------------------------------------


/** Undoes the state changes a drawing may leave behind. */
function resetState(ctx: CanvasRenderingContext2D): void {
  ctx.globalAlpha = 1;
  ctx.shadowBlur = 0;
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'miter';
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
}

function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function setDash(ctx: CanvasRenderingContext2D, style: LineStyle, width: number): void {
  if (style === 'dashed') ctx.setLineDash([5 + width * 2, 4 + width]);
  else if (style === 'dotted') {
    ctx.lineCap = 'round';
    ctx.setLineDash([0.1, 2.5 * width + 1.5]);
  } else ctx.setLineDash([]);
}

/** A filled arrowhead at (x2, y2), pointing away from (x1, y1). */
function arrowHead(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, size: number): void {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  ctx.save();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - size * Math.cos(angle - Math.PI / 7), y2 - size * Math.sin(angle - Math.PI / 7));
  ctx.lineTo(x2 - size * Math.cos(angle + Math.PI / 7), y2 - size * Math.sin(angle + Math.PI / 7));
  ctx.closePath();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.fill();
  ctx.restore();
}

/**
 * Long/short positions, like TradingView: the target handle and the handle that sets the width
 * are squares; the entry and stop handles are dots.
 */
function squareHandle(d: Drawing, part: string): boolean {
  return (d.type === 'long' || d.type === 'short') && (part === 'tp' || part === 'end');
}

function handle(ctx: CanvasRenderingContext2D, x: number, y: number, fill: string, square = false): void {
  ctx.beginPath();
  if (square) ctx.roundRect(Math.round(x) - 3.5, Math.round(y) - 3.5, 7, 7, 2);
  else ctx.arc(x, y, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

/** A filled label box with white text, placed above, below or centered on `y`. */
function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  where: 'above' | 'below' | 'center',
  bg: string,
): void {
  const lines = text.split('\n');
  ctx.font = LABEL_FONT;
  const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 12;
  const lh = 15;
  const h = lines.length * lh + 6;
  const top = where === 'above' ? y - h - 4 : where === 'below' ? y + 4 : y - h / 2;
  ctx.save();
  ctx.fillStyle = bg;
  ctx.globalAlpha = 0.95;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, top, w, h, 4);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  lines.forEach((l, i) => ctx.fillText(l, cx, top + 4 + i * lh));
  ctx.restore();
}

/** The ⌘/Ctrl selection box: a faint fill with a dashed accent outline. */
function drawSelectBox(ctx: CanvasRenderingContext2D, b: { x1: number; y1: number; x2: number; y2: number }): void {
  const x = Math.min(b.x1, b.x2);
  const y = Math.min(b.y1, b.y2);
  const w = Math.abs(b.x2 - b.x1);
  const h = Math.abs(b.y2 - b.y1);
  ctx.fillStyle = 'rgba(79, 140, 255, 0.08)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(79, 140, 255, 0.85)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w), Math.round(h));
  ctx.setLineDash([]);
}
