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
import { formatDateTime } from '../format';
import type { VolumeProfile } from '../indicators/volumeProfile';
import type { Candle, Timeframe } from '../types';
import { anchoredVwap, type VwapLine } from './anchoredVwap';
import { extendSegment, handlesOnScreen, segmentCrossesRect } from './geometry';
import { fibTimeIndexes, labelAbove, patternLabels, patternRatios, pitchforkLines, regressionTrend, rotatedCorners, type Regression, type XY } from './group2';
import { positionPath } from './positionPath';
import { barsBetween, profileSettings, profileTimes, rangeProfile } from './rangeProfile';
import { scaleSpan } from './scaleSpan';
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
  HIGHLIGHTER_ALPHA,
  HIGHLIGHTER_WIDTH,
  isProfile,
  formatVolume,
  measureText,
  shownOn,
  styleSupport,
  TEXT_PADDING,
  textFont,
  textLineHeight,
  type Drawing,
  type LineStyle,
  type AnchoredVwap,
  type ArrowMark,
  type Callout,
  type Note,
  type Point,
  type Position,
  type PriceLabel,
  type ProfileDrawing,
  type Pitchfork,
  type RegressionTrend,
  type FibChannel,
  type FibTimeZone,
  type FibTimeExtension,
  type PatternDrawing,
  type Circle,
  REGRESSION_DEVIATION,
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

/** A selected drawing's span and times on the scales (TradingView's blue). */
const SELECTION_COLOR = '#2962ff';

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
  /** The bars it covers. */
  bars: { from: number; to: number } | null;
}

/** An anchored VWAP worked out for a drawing, and what it was worked out from. */
interface VwapEntry {
  key: string;
  candles: readonly Candle[];
  line: VwapLine | null;
}

/** A box on screen (pane pixels). */
export interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Where a callout or price label sits on screen: its box, its text, and the point its tail reaches. */
export interface BubbleGeometry {
  box: ScreenBox;
  tip: { x: number; y: number };
  text: string;
  fontSize: number;
}

/** Arrow marks' size on screen: from the tip to the tail, the head's width and height, the shaft's width, the gap from the candle. */
const MARK = { length: 22, head: 15, headHeight: 9, shaft: 6, gap: 4 };
/** A note's pin: its round head's radius and how far above the point it sits. */
const PIN = { radius: 8, rise: 14 };
/** A note's text box: right of the pin, its top this far above the point. */
export const NOTE_TEXT_OFFSET = { x: PIN.radius + 6, y: -(PIN.rise + PIN.radius) };
/** Text boxes of callouts and price labels: the room around the text. */
const BUBBLE_PAD = 6;

const overlaps = (a1: number, a2: number, b1: number, b2: number) => Math.max(a1, a2) >= b1 && Math.min(a1, a2) <= b2;

/**
 * A single Lightweight Charts primitive that paints every drawing on top of the candles,
 * plus price-axis labels for horizontal lines.
 */
export class DrawingsPrimitive implements ISeriesPrimitive<Time> {
  private requestUpdateFn: (() => void) | null = null;
  private readonly views: readonly IPrimitivePaneView[];
  private axisViews: ISeriesPrimitiveAxisView[] = [];
  private timeViews: ISeriesPrimitiveAxisView[] = [];
  /** A selected long/short's price and time span, shaded on the scales as TradingView does. */
  private spans: { price: { top: number; bottom: number }[]; time: { left: number; right: number }[] } = { price: [], time: [] };
  private readonly priceSpanViews: readonly IPrimitivePaneView[];
  private readonly timeSpanViews: readonly IPrimitivePaneView[];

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
    // Shading on a scale: a band across it from `a` to `b` (pixels along it).
    const span = (bands: () => { a: number; b: number }[], across: 'x' | 'y'): IPrimitivePaneView => ({
      zOrder: () => 'bottom',
      renderer: () => ({
        draw: (target) =>
          target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio: hr, verticalPixelRatio: vr, bitmapSize }) => {
            context.fillStyle = withAlpha(SELECTION_COLOR, 0.25);
            for (const { a, b } of bands()) {
              if (across === 'y') {
                const t = Math.round(a * vr);
                context.fillRect(0, t, bitmapSize.width, Math.max(Math.round(b * vr) - t, 1));
              } else {
                const l = Math.round(a * hr);
                context.fillRect(l, 0, Math.max(Math.round(b * hr) - l, 1), bitmapSize.height);
              }
            }
          }),
      }),
    });
    this.priceSpanViews = [span(() => this.spans.price.map((p) => ({ a: p.top, b: p.bottom })), 'y')];
    this.timeSpanViews = [span(() => this.spans.time.map((p) => ({ a: p.left, b: p.right })), 'x')];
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
    this.timeViews = [];
    this.spans = { price: [], time: [] };
    // Each anchored VWAP's latest value, as TradingView labels it.
    const { drawings, hidden, timeframe, replayHidden } = this.source;
    if (hidden) return;
    this.positionLabels(lo, hi);
    this.spanLabels(lo, hi);
    for (const d of drawings) {
      if (d.type !== 'avwap' || d.hidden || !shownOn(d, timeframe) || replayHidden?.has(d.id)) continue;
      const vwap = this.vwapOf(d);
      const last = vwap ? vwap.vwap[vwap.vwap.length - 1] : NaN;
      if (!Number.isFinite(last) || last < lo || last > hi) continue;
      const y = this.cc.priceToY(last);
      const text = this.cc.formatPrice(last);
      this.axisViews.push({
        coordinate: () => y ?? -100,
        text: () => text,
        textColor: () => labelTextColor(d.color),
        backColor: () => d.color,
        visible: () => y !== null,
      });
    }
  }

  /**
   * Long and short positions on screen, as in TradingView: their target, entry and stop prices
   * on the price scale, in the target's, the entry line's and the stop's colors. A selected one
   * (or one being drawn) also shades its span on both scales and labels its start and end times.
   */
  private positionLabels(lo: number, hi: number): void {
    const { drawings, preview, selectedIds, timeframe, replayHidden } = this.source;
    const pane = this.cc.paneSize();
    const list = preview ? [...drawings, preview] : drawings;
    for (const d of list) {
      if ((d.type !== 'long' && d.type !== 'short') || d.hidden || !shownOn(d, timeframe) || replayHidden?.has(d.id)) continue;
      const x1 = this.cc.timeToX(d.entry.time);
      const x2 = this.cc.timeToX(d.endTime);
      if (x1 === null || x2 === null || Math.max(x1, x2) < 0 || Math.min(x1, x2) > pane.width) continue;
      const entryColor = this.cc.themeColors.text;
      const levels: [number, string][] = [
        [d.tp, d.profitColor ?? DEFAULT_PROFIT_COLOR],
        [d.entry.price, entryColor],
        [d.sl, d.lossColor ?? DEFAULT_LOSS_COLOR],
      ];
      for (const [price, color] of levels) {
        if (price < lo || price > hi) continue;
        const y = this.cc.priceToY(price);
        const text = this.cc.formatPrice(price);
        this.axisViews.push({
          coordinate: () => y ?? -100,
          text: () => text,
          textColor: () => labelTextColor(color),
          backColor: () => color,
          visible: () => y !== null,
        });
      }
      if (d !== preview && !selectedIds.includes(d.id)) continue;
      const yT = this.cc.priceToY(d.tp);
      const yS = this.cc.priceToY(d.sl);
      if (yT !== null && yS !== null) this.spans.price.push({ top: Math.min(yT, yS), bottom: Math.max(yT, yS) });
      this.timeSpan(d.entry.time, d.endTime);
    }
  }

  /**
   * Other selected drawings (or one being drawn) that cover a stretch of prices and time (see
   * scaleSpan.ts): their top and bottom on the price scale and their start and end on the time
   * scale, in the selection's blue, the span shaded on both, as for a selected long/short.
   */
  private spanLabels(lo: number, hi: number): void {
    const { drawings, preview, selectedIds, timeframe, replayHidden } = this.source;
    const list = drawings.filter((d) => selectedIds.includes(d.id));
    if (preview) list.push(preview);
    for (const d of list) {
      if (d.hidden || !shownOn(d, timeframe) || replayHidden?.has(d.id)) continue;
      const span = scaleSpan(d);
      if (!span) continue;
      const yT = this.cc.priceToY(span.top);
      const yB = this.cc.priceToY(span.bottom);
      if (yT !== null && yB !== null) this.spans.price.push({ top: Math.min(yT, yB), bottom: Math.max(yT, yB) });
      for (const price of span.top === span.bottom ? [span.top] : [span.top, span.bottom]) {
        if (price < lo || price > hi) continue;
        const y = this.cc.priceToY(price);
        const text = this.cc.formatPrice(price);
        this.axisViews.push({
          coordinate: () => y ?? -100,
          text: () => text,
          textColor: () => '#ffffff',
          backColor: () => SELECTION_COLOR,
          visible: () => y !== null,
        });
      }
      this.timeSpan(span.start, span.end);
    }
  }

  /** A time span shaded on the time scale, its two times labeled in the selection's blue. */
  private timeSpan(t1: number, t2: number): void {
    const pane = this.cc.paneSize();
    const x1 = this.cc.timeToX(t1);
    const x2 = this.cc.timeToX(t2);
    if (x1 === null || x2 === null) return;
    const left = Math.min(x1, x2);
    const right = Math.max(x1, x2);
    this.spans.time.push({ left, right });
    // Each time is centered on its edge; two that would overlap are pushed apart to touch.
    const texts = [formatDateTime(t1), formatDateTime(t2)];
    const [wl, wr] = texts.map((tx) => this.scaleLabelWidth(tx));
    const gap = (wl + wr) / 2 + 2 - (right - left);
    const xs = gap > 0 ? [left - gap / 2, right + gap / 2] : [left, right];
    const order = x1 <= x2 ? [0, 1] : [1, 0];
    for (const [x, text] of order.map((i, k) => [xs[k], texts[i]] as const)) {
      this.timeViews.push({
        coordinate: () => x,
        text: () => text,
        textColor: () => '#ffffff',
        backColor: () => SELECTION_COLOR,
        visible: () => x >= 0 && x <= pane.width,
      });
    }
  }

  private measureCtx: CanvasRenderingContext2D | null = null;

  /** How wide the library draws a label on the time scale (its text and padding). */
  private scaleLabelWidth(text: string): number {
    this.measureCtx ??= document.createElement('canvas').getContext('2d');
    const ctx = this.measureCtx;
    if (!ctx) return text.length * 7 + 16;
    ctx.font = `${this.cc.appearance.fontSize}px ${APP_FONT}`;
    return ctx.measureText(text).width + 18;
  }

  /** Anchored VWAPs by drawing id, worked out again only when their bars or anchor change. */
  private vwaps = new Map<string, VwapEntry>();

  /** An anchored VWAP's values from its anchor bar to the latest (null: no bar or no volume there). */
  vwapOf(d: AnchoredVwap): VwapLine | null {
    const candles = this.cc.candlesView();
    const n = candles.length;
    const c = candles[n - 1];
    const key = `${d.p.time}:${n}:${c?.time}:${c?.high}:${c?.low}:${c?.close}:${c?.volume}`;
    const hit = this.vwaps.get(d.id);
    if (hit && hit.key === key && hit.candles === candles) return hit.line;
    const line = anchoredVwap(candles, d.p.time);
    this.vwaps.set(d.id, { key, candles, line });
    return line;
  }

  /**
   * An anchored VWAP's line on screen (`k` 0), or one of its bands (`k` standard deviations above,
   * −k below), for the bars on screen and one either side.
   */
  vwapScreen(d: AnchoredVwap, k = 0): { x: number; y: number }[] {
    const line = this.vwapOf(d);
    const range = this.cc.chart.timeScale().getVisibleLogicalRange();
    if (!line) return [];
    const last = line.from + line.vwap.length - 1;
    const a = Math.max(line.from, range ? Math.floor(range.from) - 1 : line.from);
    const b = Math.min(last, range ? Math.ceil(range.to) + 1 : last);
    const out: { x: number; y: number }[] = [];
    for (let i = a; i <= b; i++) {
      const v = line.vwap[i - line.from] + k * line.dev[i - line.from];
      if (!Number.isFinite(v)) continue;
      const x = this.cc.logicalToX(i);
      const y = this.cc.priceToY(v);
      if (x !== null && y !== null) out.push({ x, y });
    }
    return out;
  }

  /** An arrow mark's outline on screen: from its tip to its tail, and its text below or above that. */
  markBox(d: ArrowMark): ScreenBox | null {
    const p = this.xy(d.p);
    if (!p) return null;
    const up = d.type === 'arrowup';
    const tip = p.y + (up ? MARK.gap : -MARK.gap);
    const tail = tip + (up ? MARK.length : -MARK.length);
    let top = Math.min(tip, tail);
    let bottom = Math.max(tip, tail);
    let half = MARK.head / 2;
    if (d.label) {
      const size = d.labelSize ?? DEFAULT_LABEL_SIZE;
      const m = measureText(d.label, size);
      half = Math.max(half, m.width / 2);
      if (up) bottom += m.height;
      else top -= m.height;
    }
    return { left: p.x - half, right: p.x + half, top, bottom };
  }

  /** A note's pin on screen (its round head and point). */
  pinBox(d: Note): ScreenBox | null {
    const p = this.xy(d.p);
    if (!p) return null;
    return { left: p.x - PIN.radius, right: p.x + PIN.radius, top: p.y - PIN.rise - PIN.radius, bottom: p.y };
  }

  /** A note's text box on screen, right of its pin. */
  noteTextBox(d: Note): ScreenBox | null {
    const p = this.xy(d.p);
    if (!p) return null;
    const m = measureText(d.text || ' ', d.fontSize ?? DEFAULT_FONT_SIZE);
    const left = p.x + NOTE_TEXT_OFFSET.x;
    const top = p.y + NOTE_TEXT_OFFSET.y;
    return { left, top, right: left + m.width + 4, bottom: top + m.height + 4 };
  }

  /**
   * A callout's or price label's box and tail on screen. A callout's box has its top left corner
   * at p2 and its tail reaching p1; a price label's box stands above and right of its point.
   */
  bubble(d: Callout | PriceLabel): BubbleGeometry | null {
    const fontSize = d.fontSize ?? DEFAULT_FONT_SIZE;
    if (d.type === 'callout') {
      const tip = this.xy(d.p1);
      const at = this.xy(d.p2);
      if (!tip || !at) return null;
      const text = d.text || t('drawings.textPlaceholder');
      const m = measureText(text, fontSize);
      const w = m.width - TEXT_PADDING * 2 + BUBBLE_PAD * 2;
      const h = m.height - TEXT_PADDING * 2 + BUBBLE_PAD * 2;
      return { box: { left: at.x, top: at.y, right: at.x + w, bottom: at.y + h }, tip, text, fontSize };
    }
    const tip = this.xy(d.p);
    if (!tip) return null;
    const text = this.cc.formatPrice(d.p.price);
    const m = measureText(text, fontSize);
    const w = m.width - TEXT_PADDING * 2 + BUBBLE_PAD * 2;
    const h = m.height - TEXT_PADDING * 2 + BUBBLE_PAD * 2;
    const left = tip.x + 10;
    const bottom = tip.y - 10;
    return { box: { left, top: bottom - h, right: left + w, bottom }, tip, text, fontSize };
  }

  // --- group 2: where things are on screen (shared with hit testing) ------------------

  /** A drawing's points on screen, those that have a place. */
  pointsOnScreen(points: readonly Point[]): XY[] {
    return points.map((p) => this.xy(p)).filter((p): p is XY => p !== null);
  }

  /**
   * A pitchfork's lines on screen, each from its start along the median's way to well past the
   * pane's edge. Null until it has its three points.
   */
  forkScreen(d: Pitchfork): { level: number; side: number; x1: number; y1: number; x2: number; y2: number }[] | null {
    const pts = this.pointsOnScreen(d.points);
    if (pts.length < 3) return null;
    const lines = pitchforkLines(d.variant ?? 'original', pts[0], pts[1], pts[2], fibLevelsOf(d));
    if (!lines) return null;
    const pane = this.cc.paneSize();
    const reach = (pane.width + pane.height) * 4;
    return lines.map((l) => {
      const len = Math.hypot(l.dir.x, l.dir.y);
      return { level: l.level, side: l.side, x1: l.from.x, y1: l.from.y, x2: l.from.x + (l.dir.x / len) * reach, y2: l.from.y + (l.dir.y / len) * reach };
    });
  }

  /** Regression trends by drawing id, worked out again only when their bars or times change. */
  private regressions = new Map<string, { key: string; candles: readonly Candle[]; r: Regression | null }>();

  regressionOf(d: RegressionTrend): Regression | null {
    const candles = this.cc.candlesView();
    const n = candles.length;
    const c = candles[n - 1];
    const key = `${d.p1.time}:${d.p2.time}:${n}:${c?.time}:${c?.close}`;
    const hit = this.regressions.get(d.id);
    if (hit && hit.key === key && hit.candles === candles) return hit.r;
    const r = regressionTrend(candles, d.p1.time, d.p2.time);
    this.regressions.set(d.id, { key, candles, r });
    return r;
  }

  /** A regression trend's middle line and its lines above and below, on screen (each [x1, y1, x2, y2]). */
  regressionScreen(d: RegressionTrend): { mid: number[]; up: number[]; down: number[] } | null {
    const r = this.regressionOf(d);
    if (!r) return null;
    const candles = this.cc.candlesView();
    const x1 = this.cc.timeToX(candles[r.from].time);
    const x2 = this.cc.timeToX(candles[r.to].time);
    if (x1 === null || x2 === null) return null;
    const at = (k: number): number[] | null => {
      const y1 = this.cc.priceToY(r.start + k * r.dev);
      const y2 = this.cc.priceToY(r.end + k * r.dev);
      return y1 === null || y2 === null ? null : [x1, y1, x2, y2];
    };
    const mid = at(0);
    const up = at(REGRESSION_DEVIATION);
    const down = at(-REGRESSION_DEVIATION);
    return mid && up && down ? { mid, up, down } : null;
  }

  /** A Fibonacci channel's level lines on screen, from p1's time to p2's. */
  fibChannelScreen(d: FibChannel): { level: number; x1: number; y1: number; x2: number; y2: number }[] {
    const out: { level: number; x1: number; y1: number; x2: number; y2: number }[] = [];
    for (const level of fibLevelsOf(d)) {
      const a = this.xy({ time: d.p1.time, price: d.p1.price + level * d.offset });
      const b = this.xy({ time: d.p2.time, price: d.p2.price + level * d.offset });
      if (a && b) out.push({ level, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    }
    return out;
  }

  /** Where a Fibonacci time drawing's vertical lines are on screen. Empty until it has its points. */
  fibTimeScreen(d: FibTimeZone | FibTimeExtension): { level: number; x: number }[] {
    const [p1, p2, p3] = d.type === 'fibtime' ? [d.p1, d.p2, d.p1] : d.points;
    if (!p1 || !p2 || !p3) return [];
    const L = (t: number) => this.cc.timeToLogical(t);
    const span = L(p2.time) - L(p1.time);
    const out: { level: number; x: number }[] = [];
    for (const { level, index } of fibTimeIndexes(L(p3.time), span, fibLevelsOf(d))) {
      const x = this.cc.logicalToX(index);
      if (x !== null) out.push({ level, x });
    }
    return out;
  }

  /** A circle's middle and radius on screen. */
  circleScreen(d: Circle): { x: number; y: number; r: number } | null {
    const a = this.xy(d.p1);
    const b = this.xy(d.p2);
    return a && b ? { x: a.x, y: a.y, r: Math.hypot(b.x - a.x, b.y - a.y) } : null;
  }

  /** A rotated rectangle's corners on screen (null until it has its three points). */
  rotrectScreen(points: readonly Point[]): [XY, XY, XY, XY] | null {
    const pts = this.pointsOnScreen(points);
    return pts.length < 3 ? null : rotatedCorners(pts[0], pts[1], pts[2]);
  }

  /** Fixed range volume profiles by drawing id, worked out again only when their bars or settings change. */
  private profiles = new Map<string, ProfileEntry>();

  /**
   * A fixed range volume profile's rows, from the chart's bars between its two times. Kept
   * until the drawing's range or settings change, the bars are replaced, or (when the range
   * reaches the last bar) the last bar moves.
   */
  profileOf(d: ProfileDrawing): VolumeProfile | null {
    return this.profileEntry(d).profile;
  }

  private profileEntry(d: ProfileDrawing): ProfileEntry {
    const candles = this.cc.candlesView();
    const times = profileTimes(d);
    const bars = barsBetween(candles, times.from, times.to);
    const { rows, valueArea } = profileSettings(d);
    const n = candles.length;
    let key = `${bars?.from}:${bars?.to}:${rows}:${valueArea}:${n}`;
    if (bars && bars.to === n - 1) {
      const c = candles[n - 1];
      key += `:${c.time}:${c.high}:${c.low}:${c.close}:${c.volume}`;
    }
    key += `:${times.from}:${times.to}`;
    const hit = this.profiles.get(d.id);
    if (hit && hit.key === key && hit.candles === candles) return hit;
    const entry = { key, candles, profile: rangeProfile(candles, d), bars };
    this.profiles.set(d.id, entry);
    return entry;
  }

  /**
   * Where a fixed range volume profile sits on screen: from its first bar's left edge to its
   * last bar's right edge, from its highest row to its lowest. Null when it has no profile.
   */
  profileBox(d: ProfileDrawing): { left: number; right: number; top: number; bottom: number; profile: VolumeProfile } | null {
    const { profile, bars } = this.profileEntry(d);
    if (!profile || !bars) return null;
    const times = profileTimes(d);
    // An anchored profile reaches the latest bar; a fixed range its own end, bars or not.
    const end = d.type === 'avprofile' ? this.cc.candlesView()[bars.to].time : times.to;
    const a = this.cc.timeToX(times.from);
    const b = this.cc.timeToX(end);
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

  timeAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return this.timeViews;
  }

  priceAxisPaneViews(): readonly IPrimitivePaneView[] {
    return this.spans.price.length ? this.priceSpanViews : [];
  }

  timeAxisPaneViews(): readonly IPrimitivePaneView[] {
    return this.spans.time.length ? this.timeSpanViews : [];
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
      case 'avwap':
        // It reaches from its anchor to the latest bar.
        return L(d.p.time) <= w.to;
      case 'avprofile': {
        if (L(d.p.time) > w.to + 1) return false;
        const p = this.profileOf(d);
        return !p || overlaps(p.rows[0].low, p.rows[p.rows.length - 1].high, w.low, w.high);
      }
      case 'arrowup':
      case 'arrowdown':
      case 'note':
      case 'pricelabel':
        // Small marks a few pixels off their point; text reaches further right.
        return L(d.p.time) >= w.from - 2 && L(d.p.time) <= w.to + 2 && priceIn(d.p.price);
      case 'callout': {
        const t1 = Math.min(d.p1.time, d.p2.time);
        const t2 = Math.max(d.p1.time, d.p2.time);
        return L(t1) <= w.to && L(t2) >= w.from - (w.to - w.from) && overlaps(d.p1.price, d.p2.price, w.low - (w.high - w.low), w.high);
      }
      case 'brush':
      case 'highlighter':
      case 'path': {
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
      case 'pitchfork':
        // Its lines reach out to the right of its points.
        return Math.min(...d.points.map((p) => L(p.time))) <= w.to;
      case 'fibtime':
        return L(Math.min(d.p1.time, d.p2.time)) <= w.to;
      case 'fibtimeext':
        return Math.min(...d.points.map((p) => L(p.time))) <= w.to;
      case 'regression':
        return overlaps(L(d.p1.time), L(d.p2.time), w.from, w.to);
      case 'fibchannel': {
        const ends = fibLevelsOf(d).flatMap((l) => [d.p1.price + l * d.offset, d.p2.price + l * d.offset]);
        return overlaps(L(d.p1.time), L(d.p2.time), w.from, w.to) && overlaps(Math.min(...ends, d.p1.price, d.p2.price), Math.max(...ends, d.p1.price, d.p2.price), w.low, w.high);
      }
      case 'circle':
        // Round on screen, so its reach in bars and prices depends on the zoom: when unsure, yes.
        return true;
      case 'triangle':
      case 'rotrect':
      case 'elliottimpulse':
      case 'elliottcorrection':
      case 'xabcd':
      case 'abcd': {
        let t1 = Infinity, t2 = -Infinity, p1 = Infinity, p2 = -Infinity;
        for (const p of d.points) {
          t1 = Math.min(t1, p.time);
          t2 = Math.max(t2, p.time);
          p1 = Math.min(p1, p.price);
          p2 = Math.max(p2, p.price);
        }
        // A rotated rectangle's far side, and labels, stick out a little.
        const dt = (L(t2) - L(t1)) * 0.5 + 2;
        const dp = (p2 - p1) * 0.5;
        return overlaps(L(t1) - dt, L(t2) + dt, w.from, w.to) && overlaps(p1 - dp, p2 + dp, w.low, w.high);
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
      // Profiles and VWAPs of deleted drawings go.
      for (const cache of [this.profiles, this.vwaps, this.regressions]) {
        for (const id of cache.keys()) if (id !== preview?.id && !drawings.some((d) => d.id === id)) cache.delete(id);
      }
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
    const list = hidden ? [] : drawings.filter((d) => isProfile(d) && d.id !== editingId && !d.hidden && shownOn(d, timeframe) && !replayHidden?.has(d.id));
    if (preview && isProfile(preview)) list.push(preview);
    if (list.length === 0) return;
    const w = this.viewWindow();
    target.useMediaCoordinateSpace(({ context: ctx }) => {
      for (const d of list) {
        if (!isProfile(d)) continue;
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
        if (d.info) this.drawInfo(ctx, d.p1, d.p2, a, b, color);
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
      case 'daterange':
      case 'dprange': {
        const a = this.xy(d.p1);
        const b = this.xy(d.p2);
        if (!a || !b) break;
        this.drawRange(ctx, d.type, d.p1, d.p2, a, b, color);
        break;
      }

      case 'vprofile':
      case 'avprofile':
        this.drawProfile(ctx, d, color, selected);
        break;

      case 'path': {
        const pts = d.points.map((p) => this.xy(p)).filter((p): p is { x: number; y: number } => p !== null);
        if (pts.length < 2) break;
        ctx.lineJoin = 'round';
        const arrow = d.arrowEnd !== false;
        const head = 8 + width * 2;
        const a = pts[pts.length - 2];
        const b = pts[pts.length - 1];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        // The last leg stops under the arrowhead, so a thick line doesn't poke through its tip.
        const k = arrow && len > head ? (len - head * 0.6) / len : 1;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.lineTo(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
        ctx.stroke();
        if (arrow && len > 0) arrowHead(ctx, a.x, a.y, b.x, b.y, head);
        break;
      }

      case 'highlighter': {
        const pts = d.points.map((p) => this.xy(p)).filter((p): p is { x: number; y: number } => p !== null);
        if (pts.length < 2) break;
        ctx.lineWidth = d.width ?? HIGHLIGHTER_WIDTH;
        ctx.setLineDash([]);
        // Its own color even where a line of it would not read (yellow on white): it is a wash, not a line.
        ctx.strokeStyle = d.color;
        ctx.globalAlpha = HIGHLIGHTER_ALPHA;
        smoothStroke(ctx, pts);
        ctx.globalAlpha = 1;
        break;
      }

      case 'avwap':
        this.drawVwap(ctx, d, width, selected);
        break;

      case 'arrowup':
      case 'arrowdown':
        this.drawMark(ctx, d);
        break;

      case 'note':
        this.drawNote(ctx, d, color, selected || d.id === this.source.hoveredId);
        break;

      case 'callout':
      case 'pricelabel': {
        const g = this.bubble(d);
        if (!g) break;
        // A callout being typed into shows no text of its own (the editor is over it).
        drawBubble(ctx, g, color, d.type === 'callout' && !d.text ? '' : g.text);
        break;
      }

      case 'brush': {
        const pts = d.points.map((p) => this.xy(p)).filter((p): p is { x: number; y: number } => p !== null);
        if (pts.length < 2) break;
        smoothStroke(ctx, pts);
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
        if (d.info) this.drawInfo(ctx, d.p1, d.p2, a, b, color);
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

      case 'pitchfork':
        this.drawPitchfork(ctx, d, color);
        break;

      case 'regression': {
        const g = this.regressionScreen(d);
        if (!g) {
          // Fewer than two bars between its times: its ends, while it is being drawn or selected.
          const a = this.xy(d.p1);
          const b = this.xy(d.p2);
          if (selected && a && b) {
            ctx.setLineDash([4, 4]);
            line(ctx, a.x, a.y, b.x, b.y);
          }
          break;
        }
        ctx.globalAlpha = 0.08;
        if (d.fillColor) ctx.fillStyle = d.fillColor;
        ctx.beginPath();
        ctx.moveTo(g.up[0], g.up[1]);
        ctx.lineTo(g.up[2], g.up[3]);
        ctx.lineTo(g.down[2], g.down[3]);
        ctx.lineTo(g.down[0], g.down[1]);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = color;
        ctx.globalAlpha = 1;
        line(ctx, g.mid[0], g.mid[1], g.mid[2], g.mid[3]);
        ctx.globalAlpha = 0.75;
        line(ctx, g.up[0], g.up[1], g.up[2], g.up[3]);
        line(ctx, g.down[0], g.down[1], g.down[2], g.down[3]);
        ctx.globalAlpha = 1;
        break;
      }

      case 'fibchannel': {
        const lines = this.fibChannelScreen(d);
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'right';
        for (const l of lines) {
          line(ctx, l.x1, l.y1, l.x2, l.y2);
          // The level at the line's left end, outside it.
          const left = l.x1 <= l.x2 ? [l.x1, l.y1] : [l.x2, l.y2];
          ctx.fillText(String(l.level), left[0] - 6, left[1]);
        }
        break;
      }

      case 'fibtime':
      case 'fibtimeext': {
        const pts = d.type === 'fibtime' ? this.pointsOnScreen([d.p1, d.p2]) : this.pointsOnScreen(d.points);
        if (fibShowsTrendLine(d) && pts.length > 1) {
          ctx.save();
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          polyline(ctx, pts);
          ctx.restore();
        }
        // The lines only once every point is placed (a trend-based one being drawn has two).
        if (d.type === 'fibtimeext' && d.points.length < 3) break;
        ctx.textBaseline = 'bottom';
        ctx.textAlign = 'left';
        // Left to right; a level's number is left out where it would run into the one before.
        let free = -Infinity;
        for (const { level, x } of [...this.fibTimeScreen(d)].sort((p, q) => p.x - q.x)) {
          if (x < -10 || x > size.w + 10) continue;
          line(ctx, x, 0, x, size.h);
          if (x + 4 < free) continue;
          ctx.fillText(String(level), x + 4, size.h - 6);
          free = x + 4 + ctx.measureText(String(level)).width + 4;
        }
        break;
      }

      case 'circle':
      case 'ellipse':
      case 'triangle':
      case 'rotrect': {
        ctx.beginPath();
        if (d.type === 'circle') {
          const c = this.circleScreen(d);
          if (!c) break;
          ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
        } else if (d.type === 'ellipse') {
          const a = this.xy(d.p1);
          const b = this.xy(d.p2);
          if (!a || !b) break;
          ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
        } else {
          // Being drawn, with fewer points than it needs: the sides so far.
          const pts = d.type === 'rotrect' ? (this.rotrectScreen(d.points) ?? this.pointsOnScreen(d.points)) : this.pointsOnScreen(d.points);
          if (pts.length < 2) break;
          if (pts.length < 3) {
            polyline(ctx, pts);
            break;
          }
          ctx.moveTo(pts[0].x, pts[0].y);
          for (const p of pts.slice(1)) ctx.lineTo(p.x, p.y);
          ctx.closePath();
        }
        ctx.globalAlpha = 0.15;
        if (d.fillColor) ctx.fillStyle = d.fillColor;
        ctx.fill();
        ctx.fillStyle = color;
        ctx.globalAlpha = 1;
        ctx.stroke();
        break;
      }

      case 'elliottimpulse':
      case 'elliottcorrection':
      case 'xabcd':
      case 'abcd':
        this.drawPattern(ctx, d, color);
        break;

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
  private drawProfile(ctx: CanvasRenderingContext2D, d: ProfileDrawing, color: string, selected: boolean): void {
    const box = this.profileBox(d);
    if (!box) {
      if (!selected) return;
      ctx.save();
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      const [p1, p2] = d.type === 'avprofile' ? [d.p, d.p] : [d.p1, d.p2];
      for (const t of new Set([p1.time, p2.time])) {
        const x = this.cc.timeToX(t);
        const y1 = this.cc.priceToY(p1.price);
        const y2 = this.cc.priceToY(p2.price);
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
  private drawProfileRows(ctx: CanvasRenderingContext2D, d: ProfileDrawing, selected: boolean): void {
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
    kind: 'pricerange' | 'daterange' | 'dprange',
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
      text = this.priceText(p1, p2);
      // Label beyond the end point, like TradingView: above when the range goes up.
      where = b.y <= a.y ? 'above' : 'below';
      labelY = where === 'above' ? top : bottom;
    } else if (kind === 'daterange') {
      line(ctx, a.x, top, a.x, bottom);
      line(ctx, b.x, top, b.x, bottom);
      const cy = (top + bottom) / 2;
      line(ctx, a.x, cy, b.x, cy);
      if (Math.abs(b.x - a.x) > 10) arrowHead(ctx, a.x, cy, b.x, cy, 7);
      text = this.barsText(p1, p2);
      where = 'below';
      labelY = bottom;
    } else {
      // Both at once, as TradingView's: an arrow up or down the middle and one across it.
      const cx = (left + right) / 2;
      const cy = (top + bottom) / 2;
      line(ctx, cx, a.y, cx, b.y);
      line(ctx, a.x, cy, b.x, cy);
      if (Math.abs(b.y - a.y) > 10) arrowHead(ctx, cx, a.y, cx, b.y, 7);
      if (Math.abs(b.x - a.x) > 10) arrowHead(ctx, a.x, cy, b.x, cy, 7);
      text = `${this.priceText(p1, p2)}\n${this.barsText(p1, p2)}`;
      where = b.y <= a.y ? 'above' : 'below';
      labelY = where === 'above' ? top : bottom;
    }
    label(ctx, text, (left + right) / 2, labelY, where, color);
  }

  /** "+12.50 (+1.23%)": the price change from p1 to p2. */
  private priceText(p1: Point, p2: Point): string {
    const diff = p2.price - p1.price;
    const pct = p1.price !== 0 ? (diff / p1.price) * 100 : 0;
    const sign = diff >= 0 ? '+' : '−';
    return `${sign}${this.cc.formatPrice(Math.abs(diff))} (${sign}${Math.abs(pct).toFixed(2)}%)`;
  }

  /** "24 bars, 1d", and the volume of those bars on a second line when the source has volume. */
  private barsText(p1: Point, p2: Point): string {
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
    let text = t('drawings.bars', { n: bars, duration: `${bars < 0 ? '−' : ''}${formatDuration(p2.time - p1.time)}` });
    if (hasVolume) text += `\n${t('drawings.volume', { volume: formatVolume(volume) })}`;
    return text;
  }

  /**
   * A line's figures (TradingView's info line), in a label beyond its end: the price change and
   * %, the bars and time, and the angle on screen (it changes with the zoom, as TradingView's).
   */
  private drawInfo(ctx: CanvasRenderingContext2D, p1: Point, p2: Point, a: { x: number; y: number }, b: { x: number; y: number }, color: string): void {
    const i1 = this.cc.timeToLogical(p1.time);
    const i2 = this.cc.timeToLogical(p2.time);
    const bars = Math.round(i2 - i1);
    const angle = (Math.atan2(a.y - b.y, b.x - a.x) * 180) / Math.PI;
    const text =
      `${this.priceText(p1, p2)}\n` +
      `${t('drawings.bars', { n: bars, duration: `${bars < 0 ? '−' : ''}${formatDuration(p2.time - p1.time)}` })}\n` +
      t('drawings.angle', { angle: angle.toFixed(1) });
    ctx.save();
    ctx.setLineDash([]);
    label(ctx, text, b.x, b.y, b.y <= a.y ? 'above' : 'below', color);
    ctx.restore();
  }

  /** An anchored VWAP: its line from the anchor bar on, and its bands with a light fill between the widest. */
  private drawVwap(ctx: CanvasRenderingContext2D, d: AnchoredVwap, width: number, selected: boolean): void {
    if (!this.vwapOf(d)) {
      // No bars from the anchor, or no volume (a CSV without it): say so while it is selected.
      const p = this.xy(d.p);
      if (selected && p) label(ctx, t('drawings.noVolume'), p.x, p.y + 6, 'below', String(ctx.strokeStyle));
      return;
    }
    const bands = [...new Set(d.bands ?? [])].filter((k) => k > 0).sort((x, y) => x - y);
    if (bands.length) {
      const widest = bands[bands.length - 1];
      const up = this.vwapScreen(d, widest);
      const down = this.vwapScreen(d, -widest);
      if (up.length > 1 && down.length > 1) {
        ctx.globalAlpha = 0.06;
        ctx.beginPath();
        ctx.moveTo(up[0].x, up[0].y);
        for (const p of up) ctx.lineTo(p.x, p.y);
        for (let i = down.length - 1; i >= 0; i--) ctx.lineTo(down[i].x, down[i].y);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.save();
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.65;
      for (const k of bands) for (const sign of [1, -1]) polyline(ctx, this.vwapScreen(d, sign * k));
      ctx.restore();
    }
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    polyline(ctx, this.vwapScreen(d));
  }

  /** An arrow mark: a filled arrow off its candle, pointing at it, and its text at the tail. */
  private drawMark(ctx: CanvasRenderingContext2D, d: ArrowMark): void {
    const p = this.xy(d.p);
    if (!p) return;
    const dir = d.type === 'arrowup' ? 1 : -1;
    const tip = p.y + dir * MARK.gap;
    const neck = tip + dir * MARK.headHeight;
    const tail = tip + dir * MARK.length;
    const h = MARK.head / 2;
    const s = MARK.shaft / 2;
    ctx.beginPath();
    ctx.moveTo(p.x, tip);
    ctx.lineTo(p.x + h, neck);
    ctx.lineTo(p.x + s, neck);
    ctx.lineTo(p.x + s, tail);
    ctx.lineTo(p.x - s, tail);
    ctx.lineTo(p.x - s, neck);
    ctx.lineTo(p.x - h, neck);
    ctx.closePath();
    ctx.fill();
    if (d.label) {
      ctx.font = textFont(d.labelSize ?? DEFAULT_LABEL_SIZE);
      ctx.textAlign = 'center';
      ctx.textBaseline = dir > 0 ? 'top' : 'bottom';
      ctx.fillText(d.label, p.x, tail + dir * 3);
    }
  }

  /** A note: a pin at its point, and its text in a box beside it while pointed at or selected. */
  private drawNote(ctx: CanvasRenderingContext2D, d: Note, color: string, open: boolean): void {
    const p = this.xy(d.p);
    if (!p) return;
    const cy = p.y - PIN.rise;
    ctx.beginPath();
    ctx.arc(p.x, cy, PIN.radius, Math.PI * 0.8, Math.PI * 2.2);
    ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fill();
    // A few lines of "text" on the pin, in the pin's text color.
    ctx.strokeStyle = labelTextColor(d.color);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([]);
    line(ctx, p.x - 3.5, cy - 2, p.x + 3.5, cy - 2);
    line(ctx, p.x - 3.5, cy + 1.5, p.x + 1.5, cy + 1.5);
    ctx.strokeStyle = color;
    if (!open || !d.text || d.id === this.source.editingId) return;
    const box = this.noteTextBox(d);
    if (!box) return;
    const theme = this.cc.themeColors;
    ctx.fillStyle = theme.background;
    ctx.globalAlpha = 0.96;
    ctx.beginPath();
    ctx.roundRect(box.left, box.top, box.right - box.left, box.bottom - box.top, 4);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.stroke();
    const fontSize = d.fontSize ?? DEFAULT_FONT_SIZE;
    ctx.font = textFont(fontSize);
    ctx.fillStyle = theme.text;
    ctx.textBaseline = 'top';
    const lh = textLineHeight(fontSize);
    const offset = (lh - fontSize) / 2;
    d.text.split('\n').forEach((l, i) => ctx.fillText(l, box.left + 2 + TEXT_PADDING, box.top + 2 + TEXT_PADDING + i * lh + offset));
  }

  /**
   * A pitchfork: B–C, the median line from its start, and each level's two lines, the space
   * between the outermost ones lightly filled. Being drawn (fewer than three points): the
   * points so far joined.
   */
  private drawPitchfork(ctx: CanvasRenderingContext2D, d: Pitchfork, color: string): void {
    const pts = this.pointsOnScreen(d.points);
    const lines = this.forkScreen(d);
    if (!lines) {
      polyline(ctx, pts);
      return;
    }
    const outer = Math.max(...lines.map((l) => l.level));
    const up = lines.find((l) => l.level === outer && l.side === 1);
    const down = lines.find((l) => l.level === outer && l.side === -1);
    if (up && down) {
      ctx.globalAlpha = 0.08;
      if (d.fillColor) ctx.fillStyle = d.fillColor;
      ctx.beginPath();
      ctx.moveTo(up.x1, up.y1);
      ctx.lineTo(up.x2, up.y2);
      ctx.lineTo(down.x2, down.y2);
      ctx.lineTo(down.x1, down.y1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = color;
      ctx.globalAlpha = 1;
    }
    // B–C across the levels' starts.
    if (up && down) line(ctx, up.x1, up.y1, down.x1, down.y1);
    for (const l of lines) {
      // The median and the prongs (level 1) full, the other levels quieter.
      ctx.globalAlpha = l.level === 0 || l.level === 1 ? 1 : 0.6;
      line(ctx, l.x1, l.y1, l.x2, l.y2);
    }
    ctx.globalAlpha = 1;
    // The median's start (it may not be one of the points: Schiff), dashed to A.
    const o = lines[0];
    if (Math.hypot(o.x1 - pts[0].x, o.y1 - pts[0].y) > 1) {
      ctx.save();
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      line(ctx, pts[0].x, pts[0].y, o.x1, o.y1);
      ctx.restore();
    }
  }

  /**
   * Elliott waves and harmonic patterns: the legs through the points, each point's label above a
   * top and below a bottom, and for XABCD and ABCD the ratios on dashed lines (XABCD's two
   * triangles lightly filled).
   */
  private drawPattern(ctx: CanvasRenderingContext2D, d: PatternDrawing, color: string): void {
    const pts = d.points.map((p) => this.xy(p));
    if (pts.some((p) => p === null) || pts.length === 0) return;
    const xy = pts as XY[];
    const prices = d.points.map((p) => p.price);
    if (d.type === 'xabcd') {
      ctx.globalAlpha = 0.12;
      for (const tri of [[0, 1, 2], [2, 3, 4]]) {
        if (tri[2] >= xy.length) continue;
        ctx.beginPath();
        ctx.moveTo(xy[tri[0]].x, xy[tri[0]].y);
        ctx.lineTo(xy[tri[1]].x, xy[tri[1]].y);
        ctx.lineTo(xy[tri[2]].x, xy[tri[2]].y);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.lineJoin = 'round';
    polyline(ctx, xy);
    // Ratios on dashed lines between the legs' ends.
    for (const r of patternRatios(d.type, prices)) {
      const a = xy[r.from];
      const b = xy[r.to];
      ctx.save();
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.8;
      ctx.setLineDash([4, 4]);
      line(ctx, a.x, a.y, b.x, b.y);
      ctx.restore();
      label(ctx, r.ratio.toFixed(3), (a.x + b.x) / 2, (a.y + b.y) / 2, 'center', color);
    }
    const names = patternLabels(d.type);
    const fontSize = d.fontSize ?? DEFAULT_FONT_SIZE;
    ctx.setLineDash([]);
    xy.forEach((p, i) => {
      const name = names[i];
      if (name) this.pointLabel(ctx, name, p, labelAbove(prices, i), fontSize, color);
    });
  }

  /** A pattern point's label, just above or below it. */
  private pointLabel(ctx: CanvasRenderingContext2D, text: string, p: XY, above: boolean, fontSize: number, color: string): void {
    ctx.font = `600 ${textFont(fontSize)}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = above ? 'bottom' : 'top';
    ctx.fillStyle = color;
    ctx.fillText(text, p.x, p.y + (above ? -6 : 6));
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

/** Straight lines through the points. */
function polyline(ctx: CanvasRenderingContext2D, pts: readonly { x: number; y: number }[]): void {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

/**
 * A freehand stroke as a smooth curve through the points: each one bends the line toward it, and
 * the curve passes through the midpoints between them (no corners).
 */
function smoothStroke(ctx: CanvasRenderingContext2D, pts: readonly { x: number; y: number }[]): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, (pts[i].x + pts[i + 1].x) / 2, (pts[i].y + pts[i + 1].y) / 2);
  }
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  ctx.stroke();
}

/**
 * A filled text box in the drawing's color with a tail to its point (callouts, price labels):
 * the tail is a wedge from the box's middle, drawn first so the box covers its base.
 */
function drawBubble(ctx: CanvasRenderingContext2D, g: BubbleGeometry, color: string, text: string): void {
  const { box, tip } = g;
  const cx = (box.left + box.right) / 2;
  const cy = (box.top + box.bottom) / 2;
  const inside = tip.x >= box.left && tip.x <= box.right && tip.y >= box.top && tip.y <= box.bottom;
  ctx.fillStyle = color;
  ctx.setLineDash([]);
  if (!inside) {
    const len = Math.hypot(tip.x - cx, tip.y - cy) || 1;
    const half = Math.min(11, (box.bottom - box.top) / 2 - 1, (box.right - box.left) / 2);
    const nx = (-(tip.y - cy) / len) * half;
    const ny = ((tip.x - cx) / len) * half;
    ctx.beginPath();
    ctx.moveTo(cx + nx, cy + ny);
    ctx.lineTo(tip.x, tip.y);
    ctx.lineTo(cx - nx, cy - ny);
    ctx.closePath();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.roundRect(box.left, box.top, box.right - box.left, box.bottom - box.top, 4);
  ctx.fill();
  if (!text) return;
  ctx.font = textFont(g.fontSize);
  ctx.fillStyle = labelTextColor(color);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const lh = textLineHeight(g.fontSize);
  const offset = (lh - g.fontSize) / 2;
  text.split('\n').forEach((l, i) => ctx.fillText(l, box.left + BUBBLE_PAD, box.top + BUBBLE_PAD + i * lh + offset));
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
