import type { IChartApi, IPriceScaleApi } from 'lightweight-charts';
import { PriceScaleMode } from 'lightweight-charts';
import { TUNING, easeStep, springStep, wheelKind, type Range, type WheelKind } from './smoothMotion';

/**
 * The mouse wheel (or a trackpad's two-finger swipe, or a pinch) over a price scale scales its
 * prices, as dragging the scale up and down does and as in TradingView: up spreads the prices
 * (fewer on screen), down packs them in, around the scale's middle (the library's drag does the
 * same). Auto-fit goes off, as with a drag; Shift+A or "auto" brings it back. Each pane's own
 * scale (indicator panes too) is scaled by the wheel over it. Over the chart and the time scale
 * the wheel moves and zooms the bars as before.
 *
 * lightweight-charts has no wheel on its scales: its own wheel handler, on the whole chart,
 * zooms the bars wherever the mouse is. This one listens on the chart's container before it
 * (capture) and keeps a wheel over a price scale from reaching it, or SmoothMotion's.
 */

/**
 * The price range scaled by `factor` (above 1: more prices on screen) around its middle. On a
 * log scale the middle and the scaling are in log prices, as the library draws them.
 */
export function scalePriceRange(r: Range, factor: number, log: boolean): Range | null {
  if (!(factor > 0) || !Number.isFinite(factor)) return null;
  const lo = Math.min(r.from, r.to);
  const hi = Math.max(r.from, r.to);
  if (log && lo > 0) {
    const a = Math.log(lo);
    const b = Math.log(hi);
    const mid = (a + b) / 2;
    const half = ((b - a) / 2) * factor;
    if (!(half > 0) || half > 50) return null;
    return { from: Math.exp(mid - half), to: Math.exp(mid + half) };
  }
  const mid = (lo + hi) / 2;
  const half = ((hi - lo) / 2) * factor;
  // Not so far in that the numbers stop meaning anything, nor out past any sense.
  if (!(half > Math.abs(mid) * 1e-9 + 1e-12) || half > (Math.abs(mid) + 1) * 1e6) return null;
  return { from: mid - half, to: mid + half };
}

/** The scale factor of one wheel event's up/down `dy` pixels (already in pixels), by its kind. */
export function priceWheelFactor(dy: number, kind: WheelKind, pinch: boolean): number {
  const amount =
    kind === 'notch'
      ? Math.sign(dy) * TUNING.zoomPerNotch * Math.min(3, Math.max(1, Math.abs(dy) / 100))
      : dy * (pinch ? TUNING.pinchPerPx : TUNING.zoomPerPx);
  return Math.exp(amount);
}

export class PriceWheel {
  private scale: IPriceScaleApi | null = null;
  /** The pane of `scale` (the library hands out a new scale object on each call). */
  private pane = -1;
  private log = false;
  private target: Range | null = null;
  private current: Range | null = null;
  private speed = { from: 0, to: 0 };
  private spring = false;
  private frame = 0;
  private lastFrame = 0;
  private lastWheel = 0;
  private kind: WheelKind | null = null;

  constructor(
    private readonly chart: IChartApi,
    element: HTMLElement,
    /** Smooth scrolling (Settings → Chart): ease toward each step instead of jumping to it. */
    private readonly smooth: () => boolean,
    /** Called once a wheel turns a scale's auto-fit off. */
    private readonly autoScaleOff: () => void = () => {},
  ) {
    element.addEventListener('wheel', this.onWheel, { capture: true, passive: false });
    element.addEventListener('pointerdown', () => this.stop(), true);
  }

  /** Stops easing where the prices are (a drag on the scale, auto-fit, new data). */
  stop(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.target = this.current = null;
    this.scale = null;
    this.pane = -1;
    this.speed = { from: 0, to: 0 };
  }

  /** The right price scale under the mouse, of whichever pane it is over; null elsewhere. */
  private scaleAt(x: number, y: number): { scale: IPriceScaleApi; pane: number } | null {
    for (const pane of this.chart.panes()) {
      const row = pane.getHTMLElement()?.getBoundingClientRect();
      if (!row || y < row.top || y >= row.bottom) continue;
      const scale = pane.priceScale('right');
      const width = scale.width();
      if (width <= 0 || x < row.right - width || x > row.right) return null;
      return { scale, pane: pane.paneIndex() };
    }
    return null;
  }

  private onWheel = (e: WheelEvent): void => {
    const at = this.scaleAt(e.clientX, e.clientY);
    if (!at) return;
    const { scale, pane } = at;
    // Whatever it does here, the wheel over a scale never moves the bars.
    e.preventDefault();
    e.stopPropagation();
    const mode = scale.options().mode;
    if (mode === PriceScaleMode.Percentage || mode === PriceScaleMode.IndexedTo100) return;

    const now = performance.now();
    const newGesture = now - this.lastWheel > 200;
    this.lastWheel = now;
    const kind = wheelKind(e as WheelEvent & { wheelDeltaY?: number; wheelDeltaX?: number }, newGesture ? null : this.kind);
    this.kind = kind;
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 32;
    else if (e.deltaMode === 2) dy *= scale.width() * 10;
    if (dy === 0) return;

    const log = mode === PriceScaleMode.Logarithmic;
    let base = this.pane === pane && this.target && this.log === log ? this.target : null;
    if (!base) {
      this.stop();
      const visible = scale.getVisibleRange();
      if (!visible) return;
      base = { from: visible.from, to: visible.to };
      this.current = { ...base };
      this.scale = scale;
      this.pane = pane;
      this.log = log;
    }
    const next = scalePriceRange(base, priceWheelFactor(dy, kind, e.ctrlKey && kind === 'trackpad'), log);
    if (!next) return;
    if (scale.options().autoScale) {
      // Off at once (keeping the range): the "auto" button shows it right after this event.
      scale.applyOptions({ autoScale: false });
      this.autoScaleOff();
    }
    if (!this.smooth()) {
      scale.setVisibleRange(next);
      this.target = next;
      this.current = { ...next };
      return;
    }
    this.target = next;
    this.spring = kind === 'notch';
    if (!this.spring) this.speed = { from: 0, to: 0 };
    if (!this.frame) {
      this.lastFrame = 0;
      this.frame = requestAnimationFrame(this.step);
    }
  };

  private step = (time: number): void => {
    this.frame = 0;
    const scale = this.scale;
    const c = this.current;
    const tgt = this.target;
    if (!scale || !c || !tgt) return;
    const since = time - this.lastFrame;
    const dt = since > 0 && since <= 50 ? since : 16;
    this.lastFrame = time;
    // Eased in log prices on a log scale, so both ends arrive together as drawn.
    const f = this.log ? Math.log : (v: number) => v;
    const g = this.log ? Math.exp : (v: number) => v;
    let from = f(c.from);
    let to = f(c.to);
    const tFrom = f(tgt.from);
    const tTo = f(tgt.to);
    if (this.spring) {
      [from, this.speed.from] = springStep(from, this.speed.from, tFrom, dt, TUNING.notchSpring);
      [to, this.speed.to] = springStep(to, this.speed.to, tTo, dt, TUNING.notchSpring);
    } else {
      const a = easeStep(dt, TUNING.trackpadTau);
      from += (tFrom - from) * a;
      to += (tTo - to) * a;
    }
    const span = Math.abs(tTo - tFrom) || 1;
    const done = Math.max(Math.abs(tFrom - from), Math.abs(tTo - to)) < span * 2e-4 && Math.max(Math.abs(this.speed.from), Math.abs(this.speed.to)) < span * 1e-6;
    if (done) {
      c.from = tgt.from;
      c.to = tgt.to;
    } else {
      c.from = g(from);
      c.to = g(to);
    }
    scale.setVisibleRange({ from: c.from, to: c.to });
    if (!done) this.frame = requestAnimationFrame(this.step);
  };
}
