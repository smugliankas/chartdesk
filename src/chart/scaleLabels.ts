import type { IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesPrimitive, SeriesAttachedParameter, Time } from 'lightweight-charts';
import { APP_FONT } from './appearance';
import type { ChartController } from './ChartController';
import { localTickWeight } from './localTicks';
import { boldWeight, priceMarks, timeLabelWidth, timeMarks, tickTypeOf } from './scaleTicks';

/*
 * The numbers on the price scale and the time scale, drawn by us so they fade in and out as
 * the chart scrolls and zooms (the library's appear and vanish at once). The library still
 * picks them (scaleTicks.ts does the same sums) and draws the grid; its own labels are drawn in
 * a clear color (ChartController.applyAppearance), so only ours show.
 */

/** How long a label takes to appear or go. */
const FADE_MS = 200;

interface Label {
  text: string;
  /** Where it is: a price (price scale) or a bar's time (time scale). */
  at: number;
  alpha: number;
  target: number;
  bold: boolean;
}

type Formatter = (time: number, type: 0 | 1 | 2 | 3) => string;

export class ScaleLabels implements ISeriesPrimitive<Time> {
  private requestUpdate: (() => void) | null = null;
  private prices = new Map<string, Label>();
  private times = new Map<number, Label>();
  private last = 0;
  /** The next update shows its labels at once (a new chart, a new look). */
  private snap = true;
  private frame = 0;
  private weights: { times: readonly number[]; weights: number[] } | null = null;
  private marksCache: { weights: number[]; perMark: number; marks: number[] } | null = null;
  private readonly measure = document.createElement('canvas').getContext('2d');
  private readonly reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly priceViews: readonly IPrimitivePaneView[];
  private readonly timeViews: readonly IPrimitivePaneView[];

  constructor(
    private readonly cc: ChartController,
    private readonly formatTick: Formatter,
  ) {
    const priceRenderer: IPrimitivePaneRenderer = {
      draw: (target) => target.useMediaCoordinateSpace(({ context }) => this.drawPrices(context)),
    };
    const timeRenderer: IPrimitivePaneRenderer = {
      draw: (target) => target.useMediaCoordinateSpace(({ context }) => this.drawTimes(context)),
    };
    this.priceViews = [{ zOrder: () => 'bottom', renderer: () => priceRenderer }];
    this.timeViews = [{ zOrder: () => 'bottom', renderer: () => timeRenderer }];
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.requestUpdate = param.requestUpdate;
  }

  detached(): void {
    this.requestUpdate = null;
    cancelAnimationFrame(this.frame);
  }

  /** Shows the next labels at once, without fading (new bars, another symbol or timeframe). */
  reset(): void {
    this.snap = true;
    this.weights = null;
  }

  priceAxisPaneViews(): readonly IPrimitivePaneView[] {
    return this.priceViews;
  }

  timeAxisPaneViews(): readonly IPrimitivePaneView[] {
    return this.timeViews;
  }

  updateAllViews(): void {
    const now = performance.now();
    // At most a frame's worth at a time: the first update after a quiet spell starts the fade.
    const step = this.snap || this.reduced ? 1 : Math.min(now - this.last, 34) / FADE_MS;
    this.last = now;
    const snap = this.snap;
    this.snap = false;

    const prices = this.currentPrices();
    const times = this.currentTimes();
    const moving = fade(this.prices, prices, step, snap) | fade(this.times, times, step, snap);
    if (moving && !this.frame) {
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.requestUpdate?.();
      });
    }
  }

  /** The prices the library labels now, by their text. */
  private currentPrices(): Map<string, Label> {
    const out = new Map<string, Label>();
    const series = this.cc.candles;
    const height = this.cc.paneSize().height;
    if (height <= 0 || this.cc.barCount === 0) return out;
    // The library works in prices on a log scale too; there it only spaces the labels anew
    // after each one, as they crowd towards the top.
    const marks = priceMarks({
      height,
      fontSize: this.cc.appearance.fontSize,
      base: Math.round(10 ** this.cc.pricePrecision),
      log: this.cc.isLogScale(),
      valueAt: (y) => series.coordinateToPrice(y),
      yOf: (v) => series.priceToCoordinate(v),
    });
    const format = series.priceFormatter();
    for (const m of marks) {
      const text = format.format(m.value);
      out.set(text, { text, at: m.value, alpha: 0, target: 1, bold: false });
    }
    return out;
  }

  /** The bars the library labels now, by their time. */
  private currentTimes(): Map<number, Label> {
    const out = new Map<number, Label>();
    const times = this.cc.barTimes();
    const ts = this.cc.chart.timeScale();
    const range = ts.getVisibleLogicalRange();
    if (times.length === 0 || !range) return out;
    const weights = this.weightsOf(times);
    const spacing = ts.options().barSpacing;
    const perMark = Math.ceil(timeLabelWidth(this.cc.appearance.fontSize) / spacing);
    const c = this.marksCache;
    const marks = c && c.weights === weights && c.perMark === perMark ? c.marks : timeMarks(weights, spacing, timeLabelWidth(this.cc.appearance.fontSize));
    this.marksCache = { weights, perMark, marks };
    const from = Math.floor(range.from);
    const to = Math.ceil(range.to);
    const shown = marks.filter((i) => i >= from && i <= to);
    if (shown.length === 0) return out;
    const bold = boldWeight(shown.map((i) => weights[i]));
    for (const i of shown) {
      const time = times[i];
      out.set(time, { text: this.formatTick(time, tickTypeOf(weights[i])), at: time, alpha: 0, target: 1, bold: weights[i] >= bold });
    }
    return out;
  }

  /** Each bar's label weight, by local time (localTicks.ts), worked out again when the bars change. */
  private weightsOf(times: readonly number[]): number[] {
    const w = this.weights;
    if (w && w.times === times && w.weights.length === times.length) return w.weights;
    const weights = times.map((t, i) => {
      if (i > 0) return localTickWeight(t, times[i - 1]);
      // The first bar has none before it: as the library does, guess one an average step back.
      const step = times.length > 1 ? Math.ceil((times[times.length - 1] - times[0]) / (times.length - 1)) : 60;
      return localTickWeight(t, t - step);
    });
    this.weights = { times, weights };
    return weights;
  }

  private font(bold = false): string {
    return `${bold ? 'bold ' : ''}${this.cc.appearance.fontSize}px ${APP_FONT}`;
  }

  private drawPrices(ctx: CanvasRenderingContext2D): void {
    const fontSize = this.cc.appearance.fontSize;
    ctx.font = this.font();
    ctx.fillStyle = this.cc.themeColors.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    // As the library places them: after its 5 px tick and an inner padding.
    const x = Math.round(5 + (fontSize / 12) * 5);
    for (const l of this.prices.values()) {
      const y = this.cc.candles.priceToCoordinate(l.at);
      if (y === null || l.alpha <= 0) continue;
      ctx.globalAlpha = l.alpha;
      ctx.fillText(l.text, x, y + this.midCorrection(l.text));
    }
    ctx.globalAlpha = 1;
  }

  private drawTimes(ctx: CanvasRenderingContext2D): void {
    const fontSize = this.cc.appearance.fontSize;
    ctx.fillStyle = this.cc.themeColors.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // As the library places them: under its 1 px border, 5 px tick and a top padding.
    const y = 1 + 5 + (3 * fontSize) / 12 + fontSize / 2;
    for (const l of this.times.values()) {
      const x = this.cc.timeToX(l.at);
      if (x === null || l.alpha <= 0) continue;
      ctx.font = this.font(l.bold);
      ctx.globalAlpha = l.alpha;
      ctx.fillText(l.text, x, y);
    }
    ctx.globalAlpha = 1;
  }

  /** The library's nudge to center digits on their line (TextWidthCache.yMidCorrection). */
  private midCorrection(text: string): number {
    const ctx = this.measure;
    if (!ctx) return 0;
    ctx.font = this.font();
    ctx.textBaseline = 'middle';
    const m = ctx.measureText(text.replace(/[2-9]/g, '0'));
    return ((m.actualBoundingBoxAscent || 0) - (m.actualBoundingBoxDescent || 0)) / 2;
  }
}

/**
 * Brings `shown` toward `now`: labels still there head for full, new ones start clear (or full
 * when snapping), gone ones head for clear and are dropped once clear. True while any moves.
 */
function fade<K>(shown: Map<K, Label>, now: Map<K, Label>, step: number, snap: boolean): number {
  let moving = 0;
  if (snap) shown.clear();
  for (const [key, l] of now) {
    const had = shown.get(key);
    if (had) {
      had.text = l.text;
      had.at = l.at;
      had.bold = l.bold;
      had.target = 1;
    } else shown.set(key, { ...l, alpha: snap ? 1 : 0 });
  }
  for (const [key, l] of shown) {
    if (!now.has(key)) l.target = 0;
    l.alpha = l.target > l.alpha ? Math.min(l.target, l.alpha + step) : Math.max(l.target, l.alpha - step);
    if (l.alpha !== l.target) moving = 1;
    else if (l.target === 0) shown.delete(key);
  }
  return moving;
}
