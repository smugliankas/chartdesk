import type { AutoscaleInfo, IChartApi, LogicalRange } from 'lightweight-charts';

/**
 * Smooth chart motion ("Smooth scrolling" in Settings): the wheel, the trackpad and pinches move
 * a target range of bars, and every frame the chart eases toward it, instead of jumping by each
 * event as lightweight-charts does on its own. Dragging the chart stays the library's (it follows
 * the mouse 1:1); let go while still moving fast, it glides on a short way (ours: the library's
 * kinetic scroll went on for over a second and was hard to stop where wanted). The price scale's
 * auto-fit eases to its new range instead of snapping to it each frame.
 *
 * lightweight-charts applies setVisibleLogicalRange at its next draw, in a requestAnimationFrame
 * of its own. Our frame callback is asked for before that draw is (once we are running), so the
 * range set in it is drawn in the same frame.
 */

/** How fast the chart catches up with the target, in ms (time constant of the easing). The feel is tuned here. */
export const TUNING = {
  /** Trackpads (and Mac mice): many small events, the OS adds momentum itself. */
  trackpadTau: 45,
  /**
   * Wheels that click (Windows, most mice): a few big steps, turned into a glide by a spring
   * (critically damped; this is 1/ω in ms). A spring keeps the speed when the next click comes,
   * so a turning wheel moves the chart evenly; plain easing sped up at each click and slowed down
   * before the next, which felt like bumps in the road.
   */
  notchSpring: 70,
  /**
   * Off the Mac, a gesture whose events come further apart than this (ms) also moves by the
   * spring: a mouse wheel with fine steps (many Windows mice) looks like a trackpad by its
   * deltas, but its events are sparse, and plain easing made it bumpy. Trackpads send one
   * event a frame.
   */
  sparseGap: 25,
  /** Price scale auto-fit. */
  priceTau: 110,
  /** Sideways: chart pixels moved per wheel pixel. */
  scrollPerPx: 1,
  /** Zoom per wheel pixel of a trackpad's up/down (fraction of the range, as an exponent). */
  zoomPerPx: 0.002,
  /** Zoom per pixel of a pinch (⌘/Ctrl + wheel on a trackpad sends small deltas). */
  pinchPerPx: 0.012,
  /** Zoom per click of a wheel. */
  zoomPerNotch: 0.12,
  /** Pixels moved sideways per click of a wheel (Shift+wheel on Windows). */
  scrollPerNotch: 90,
  /** The glide after a drag: its time constant (the distance is the release speed × this). */
  dragTau: 35,
  /** Slower than this at release (px per ms), a drag stops dead where it was let go. */
  dragMinSpeed: 0.3,
  /** The glide goes at most this share of the chart's width. */
  dragMaxShare: 0.04,
  /** The release speed is measured over the drag's last this many ms. */
  dragWindow: 60,
};

export type WheelKind = 'trackpad' | 'notch';

/** Whether a wheel event comes from a trackpad (small, smooth deltas) or a wheel that clicks. */
export function wheelKind(
  e: Pick<WheelEvent, 'deltaMode' | 'deltaX' | 'deltaY'> & { wheelDeltaY?: number; wheelDeltaX?: number },
  previous: WheelKind | null,
): WheelKind {
  if (e.deltaMode !== 0) return 'notch';
  // In the middle of a trackpad gesture a delta can happen to look like a click: stay with it.
  if (previous === 'trackpad') return 'trackpad';
  // One axis only (Shift turns a wheel's click sideways), in whole steps of 120 or big whole pixels.
  const legacyY = e.wheelDeltaY;
  const legacyX = e.wheelDeltaX;
  const click = (d: number, legacy: number | undefined) =>
    (legacy !== undefined && legacy !== 0 && legacy % 120 === 0) || (Math.abs(d) >= 50 && Number.isInteger(d));
  if (e.deltaX === 0 && click(e.deltaY, legacyY)) return 'notch';
  if (e.deltaY === 0 && click(e.deltaX, legacyX)) return 'notch';
  return 'trackpad';
}

/**
 * Whether a wheel gesture moves by the spring (see TUNING.sparseGap), given whether it did so
 * far, the ms since its last event (`newGesture`: the first event of one) and whether this is a
 * Mac (its trackpads and mice come with the system's own momentum: left as they are).
 */
export function sparseWheel(sparse: boolean, gap: number, newGesture: boolean, mac: boolean): boolean {
  if (mac || newGesture) return false;
  return sparse || gap > TUNING.sparseGap;
}

const IS_MAC = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform || navigator.userAgent);

export interface Range {
  from: number;
  to: number;
}

/** Bar spacing in pixels of a range shown over `width` pixels (the library counts both ends). */
export function barSpacing(r: Range, width: number): number {
  return width / (r.to - r.from + 1);
}

/** The range moved by `dx` pixels (positive: later bars come in from the right). */
export function scrollRange(r: Range, dx: number, width: number): Range {
  const bars = dx / barSpacing(r, width);
  return { from: r.from + bars, to: r.to + bars };
}

/**
 * The range zoomed by `factor` (above 1: closer, fewer bars) around the bar at pixel `x`, which
 * stays where it is on screen. Bar spacing is kept between `minSpacing` and `maxSpacing`.
 */
export function zoomRange(r: Range, x: number, width: number, factor: number, minSpacing = 0.5, maxSpacing = width / 4): Range {
  const spacing = barSpacing(r, width);
  const next = Math.min(maxSpacing, Math.max(minSpacing, spacing * factor));
  // The library puts bar i at x = width - 1 - (to - i + 0.5) * spacing.
  const anchor = r.to + 0.5 - (width - 1 - x) / spacing;
  const to = anchor - 0.5 + (width - 1 - x) / next;
  return { from: to - width / next + 1, to };
}

export interface DragSample {
  /** ms */
  t: number;
  from: number;
  to: number;
}

/**
 * How many bars the chart glides on after a drag let go at `end`, from the visible ranges seen
 * while dragging (oldest first). 0 when the mouse was slow or held still at the end, or when the
 * drag zoomed (the time scale's drag) instead of moving the chart.
 */
export function dragGlide(samples: readonly DragSample[], end: DragSample, width: number): number {
  const start = samples.find((s) => end.t - s.t <= TUNING.dragWindow);
  if (!start || width <= 0) return 0;
  const dt = end.t - start.t;
  if (dt < 8) return 0;
  if (Math.abs(end.to - end.from - (start.to - start.from)) > 1e-3) return 0;
  const bars = end.from - start.from;
  const spacing = barSpacing(end, width);
  const speed = (Math.abs(bars) * spacing) / dt;
  if (speed < TUNING.dragMinSpeed) return 0;
  const px = Math.min(speed * TUNING.dragTau, TUNING.dragMaxShare * width);
  return (Math.sign(bars) * px) / spacing;
}

/**
 * One frame of a critically damped spring pulling `x` (moving at `v` per ms) toward `target`,
 * after `dt` ms with 1/ω = `w` ms. Returns the new position and speed.
 */
export function springStep(x: number, v: number, target: number, dt: number, w: number): [number, number] {
  if (w <= 0) return [target, 0];
  const omega = 1 / w;
  const d = x - target;
  const k = v + omega * d;
  const e = Math.exp(-omega * dt);
  return [target + (d + k * dt) * e, (v - omega * k * dt) * e];
}

/** One frame of easing: how far toward the target to go after `dt` ms with time constant `tau`. */
export function easeStep(dt: number, tau: number): number {
  return tau <= 0 ? 1 : 1 - Math.exp(-dt / tau);
}

type Provider = (original: () => AutoscaleInfo | null) => AutoscaleInfo | null;

export class SmoothMotion {
  private on = false;
  private target: Range | null = null;
  private current: Range | null = null;
  private lastSet: Range | null = null;
  private tau = TUNING.trackpadTau;
  /** Clicking wheels move by a spring: its speed (bars per ms) at each end of the range. */
  private spring = false;
  /** The current wheel gesture's events come sparsely (a mouse, not a trackpad). */
  private sparse = false;
  private speed = { from: 0, to: 0 };
  private frame = 0;
  private lastFrame = 0;
  private lastWheel = 0;
  private kind: WheelKind | null = null;
  /** The axis a trackpad gesture started on: up/down zooms, sideways scrolls; a diagonal swipe does one. */
  private axis: 'x' | 'y' | null = null;
  /** Price easing: a redraw is wanted until every eased scale has caught up. */
  private priceMoving = false;
  private lastRange: Range | null = null;
  /** Bumped to make every eased price scale jump straight to its range (a new symbol or timeframe). */
  private generation = 0;
  /** A mouse button held on the chart: the visible ranges seen while it moves, for the glide. */
  private drag: DragSample[] | null = null;

  constructor(
    private readonly chart: IChartApi,
    private readonly element: HTMLElement,
  ) {
    element.addEventListener('wheel', this.onWheel, { passive: false });
    // A click on the chart takes over: a drag, a drawing, the scales.
    element.addEventListener('pointerdown', this.onPointerDown, true);
    window.addEventListener('pointermove', this.onPointerMove, true);
    window.addEventListener('pointerup', this.onPointerUp, true);
    window.addEventListener('pointercancel', () => (this.drag = null), true);
  }

  get enabled(): boolean {
    return this.on;
  }

  setEnabled(on: boolean): void {
    this.on = on;
    this.stop();
    this.chart.applyOptions({
      // With smooth motion on, the wheel and the glide after a drag are ours; the drags stay the library's.
      handleScroll: { mouseWheel: !on },
      handleScale: { mouseWheel: !on },
      kineticScroll: { mouse: false, touch: true },
    });
    this.redraw();
  }

  /** Stops easing where the chart is (something else sets the range now). */
  stop(): void {
    this.target = this.current = this.lastSet = null;
    this.speed = { from: 0, to: 0 };
  }

  /** The bars' numbers moved by `bars` (older bars added in front): the eased range moves with them. */
  shift(bars: number): void {
    for (const r of [this.target, this.current, this.lastSet]) {
      if (r) {
        r.from += bars;
        r.to += bars;
      }
    }
  }

  /** New data (a symbol, a timeframe): no easing out of the old view or prices. */
  reset(): void {
    this.stop();
    this.generation++;
  }

  /**
   * An autoscale provider for a series, easing its price range: give it as the series'
   * `autoscaleInfoProvider`. Each series gets its own (they are put together by the scale).
   */
  autoscale(): Provider {
    let shown: { min: number; max: number } | null = null;
    let at = 0;
    let gen = -1;
    return (original) => {
      const info = original();
      if (!info?.priceRange) return info;
      const { minValue, maxValue } = info.priceRange;
      const now = performance.now();
      const fresh = !shown || gen !== this.generation || !this.on;
      const span = maxValue - minValue;
      const shownSpan = shown ? shown.max - shown.min : 0;
      // A different market altogether: no glide from one to the other.
      const unrelated = shown && (maxValue < shown.min || minValue > shown.max || span > shownSpan * 6 || span * 6 < shownSpan);
      if (fresh || unrelated || !shown) {
        shown = { min: minValue, max: maxValue };
        gen = this.generation;
        at = now;
        return info;
      }
      const since = now - at;
      const a = easeStep(since > 0 && since <= 50 ? since : since > 50 ? 16 : 0, TUNING.priceTau);
      at = now;
      shown.min += (minValue - shown.min) * a;
      shown.max += (maxValue - shown.max) * a;
      const close = Math.max(Math.abs(shown.min - minValue), Math.abs(shown.max - maxValue)) <= Math.abs(span) * 0.0005;
      if (close) {
        shown.min = minValue;
        shown.max = maxValue;
      } else {
        this.priceMoving = true;
        this.schedule();
      }
      return { ...info, priceRange: { minValue: shown.min, maxValue: shown.max } };
    };
  }

  private sample(t: number): DragSample | null {
    const r = this.chart.timeScale().getVisibleLogicalRange();
    return r ? { t, from: r.from, to: r.to } : null;
  }

  private onPointerDown = (e: PointerEvent): void => {
    this.stop();
    // Touch keeps the library's own momentum.
    this.drag = this.on && e.button === 0 && e.pointerType !== 'touch' ? [] : null;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.drag) return;
    // The library moves the chart on the mouse event that follows: this reads the range up to the
    // move before, which is fine for a speed.
    const s = this.sample(e.timeStamp);
    if (!s) return;
    this.drag.push(s);
    while (this.drag.length > 2 && s.t - this.drag[0].t > TUNING.dragWindow * 2) this.drag.shift();
  };

  private onPointerUp = (e: PointerEvent): void => {
    const samples = this.drag;
    this.drag = null;
    if (!samples || !this.on) return;
    const end = this.sample(e.timeStamp);
    if (!end) return;
    const width = this.chart.timeScale().width();
    const bars = dragGlide(samples, end, width);
    if (bars === 0) return;
    this.current = { from: end.from, to: end.to };
    this.target = { from: end.from + bars, to: end.to + bars };
    this.lastSet = null;
    this.tau = TUNING.dragTau;
    this.spring = false;
    // The glide's first step now, not in our next frame: a range set in a frame is drawn by the
    // library in the frame after, so the chart stood still for a frame between the drag and the
    // glide (a hitch on every release; two frames at 144 Hz). Set here, it is drawn in the
    // coming frame, right after the drag's last move. Both this step and the next count as one frame.
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.lastFrame = 0;
    this.step(performance.now());
    this.lastFrame = 0;
  };

  private onWheel = (e: WheelEvent): void => {
    if (!this.on) return;
    if (e.deltaX === 0 && e.deltaY === 0) return;
    const ts = this.chart.timeScale();
    const width = ts.width();
    const visible = ts.getVisibleLogicalRange();
    if (!visible || width <= 0) return;
    e.preventDefault();

    const now = performance.now();
    const gap = now - this.lastWheel;
    this.lastWheel = now;
    const newGesture = gap > 200;
    const kind = wheelKind(e as WheelEvent & { wheelDeltaY?: number; wheelDeltaX?: number }, newGesture ? null : this.kind);
    this.kind = kind;
    if (newGesture) this.axis = null;
    this.sparse = sparseWheel(this.sparse, gap, newGesture, IS_MAC);

    let dx = e.deltaX;
    let dy = e.deltaY;
    if (e.deltaMode === 1) {
      dx *= 32;
      dy *= 32;
    } else if (e.deltaMode === 2) {
      dx *= width;
      dy *= width;
    }
    const pinch = e.ctrlKey && kind === 'trackpad';
    if (kind === 'trackpad' && !pinch) {
      // A trackpad swipe does one thing: the axis it started on, unless the other clearly takes over.
      if (this.axis === null) this.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      else if (this.axis === 'x' && Math.abs(dy) > 3 * Math.abs(dx) && Math.abs(dy) > 4) this.axis = 'y';
      else if (this.axis === 'y' && Math.abs(dx) > 3 * Math.abs(dy) && Math.abs(dx) > 4) this.axis = 'x';
      if (this.axis === 'x') dy = 0;
      else dx = 0;
    }

    const base = this.target ?? { from: visible.from, to: visible.to };
    let next = base;
    if (dx !== 0) {
      const px = kind === 'notch' ? Math.sign(dx) * TUNING.scrollPerNotch * Math.max(1, Math.abs(dx) / 100) : dx * TUNING.scrollPerPx;
      next = scrollRange(next, px, width);
    }
    if (dy !== 0) {
      const amount =
        kind === 'notch'
          ? Math.sign(dy) * TUNING.zoomPerNotch * Math.min(3, Math.max(1, Math.abs(dy) / 100))
          : dy * (pinch ? TUNING.pinchPerPx : TUNING.zoomPerPx);
      const x = e.clientX - this.element.getBoundingClientRect().left;
      next = zoomRange(next, Math.max(0, Math.min(width, x)), width, Math.exp(-amount));
    }
    if (!this.current) {
      this.current = { from: visible.from, to: visible.to };
      this.lastSet = null;
    }
    this.target = next;
    this.tau = TUNING.trackpadTau;
    this.spring = kind === 'notch' || this.sparse;
    if (!this.spring) this.speed = { from: 0, to: 0 };
    this.schedule();
  };

  private schedule(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(this.step);
  }

  private step = (time: number): void => {
    this.frame = 0;
    // The first frame after a pause counts as one frame, not the whole pause.
    const since = time - this.lastFrame;
    const dt = since > 0 && since <= 50 ? since : 16;
    this.lastFrame = time;
    const ts = this.chart.timeScale();
    const actual = ts.getVisibleLogicalRange();
    let moving = false;

    if (this.target && this.current && actual) {
      // Someone else moved the range since our last frame (a live bar, the library keeping bars
      // on screen at an edge): a plain shift is followed, anything else ends the easing.
      if (this.lastSet) {
        const dFrom = actual.from - this.lastSet.from;
        const dTo = actual.to - this.lastSet.to;
        if (Math.abs(dFrom) > 1e-6 || Math.abs(dTo) > 1e-6) {
          if (Math.abs(dFrom - dTo) < 1e-4) {
            this.shift(dFrom);
          } else {
            this.stop();
          }
        }
      }
    }
    if (this.target && this.current) {
      const c = this.current;
      const tgt = this.target;
      const width = ts.width();
      let still = true;
      if (this.spring) {
        [c.from, this.speed.from] = springStep(c.from, this.speed.from, tgt.from, dt, TUNING.notchSpring);
        [c.to, this.speed.to] = springStep(c.to, this.speed.to, tgt.to, dt, TUNING.notchSpring);
        // Still moving faster than a hundredth of a pixel a ms.
        still = Math.max(Math.abs(this.speed.from), Math.abs(this.speed.to)) * barSpacing(c, width) < 0.01;
      } else {
        const a = easeStep(dt, this.tau);
        c.from += (tgt.from - c.from) * a;
        c.to += (tgt.to - c.to) * a;
      }
      const px = Math.max(Math.abs(tgt.from - c.from), Math.abs(tgt.to - c.to)) * barSpacing(c, width);
      if (px < 0.05 && still) {
        c.from = tgt.from;
        c.to = tgt.to;
      } else {
        moving = true;
      }
      ts.setVisibleLogicalRange({ from: c.from, to: c.to } as LogicalRange);
      this.lastSet = { from: c.from, to: c.to };
      if (!moving) this.stop();
    } else if (this.priceMoving) {
      // Only the prices still ease: ask for a redraw, unless the library is moving the chart itself
      // (a drag, the momentum of a touch swipe), which redraws anyway and must not be stopped.
      const still = actual && this.lastRange && actual.from === this.lastRange.from && actual.to === this.lastRange.to;
      if (still && actual) this.redraw();
    }
    this.lastRange = actual ? { from: actual.from, to: actual.to } : null;
    this.priceMoving = false;
    if (moving) this.schedule();
  };

  /** A redraw of the chart that recalculates the price scales (and with them the eased ranges). */
  private redraw(): void {
    const r = this.chart.timeScale().getVisibleLogicalRange();
    if (r) this.chart.timeScale().setVisibleLogicalRange(r);
  }
}
