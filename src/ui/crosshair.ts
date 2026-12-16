import type { ChartController } from '../chart/ChartController';
import { $ } from '../app/dom';

/**
 * The crosshair, drawn by us rather than by the chart library: the library moves its lines in
 * its own drawing loop and snaps the vertical one to whole bars, which felt jumpy (worst when
 * sweeping the mouse to a corner). Ours follow every mouse move as it happens, the vertical one
 * included; with the magnet on, they jump to the bar and its nearest open/high/low/close. The
 * chart still draws the price and time labels on the scales.
 *
 * The cross on the mouse is the system's own pointer with a picture of a cross (crossCursor):
 * the system draws it at once, where a cross drawn by the page came one to three frames behind
 * the mouse and made it feel heavy. TradingView does the same (the system's crosshair pointer,
 * its lines drawn by the page). The lines can't be part of the pointer (a pointer picture is
 * small), so they are drawn ahead, where the mouse is heading (predictPointer), and put back
 * exactly on it when it stops. The magnet moves only the lines; the cross stays on the mouse.
 * Drawings, alert lines and the bell set a cursor of their own.
 */
export function setupCrosshair(cc: ChartController, chartEl: HTMLElement, wrap: HTMLElement): void {
  const lineV = $<HTMLDivElement>('crosshairV');
  const lineH = $<HTMLDivElement>('crosshairH');
  let samples: PointerSample[] = [];
  let last: PointerEvent | null = null;
  let settle = 0;

  const hide = (): void => {
    lineV.classList.add('hidden');
    lineH.classList.add('hidden');
  };

  /** Puts the lines at the mouse; `ahead`: where it will most likely be when the frame shows. */
  const place = (e: PointerEvent, ahead: boolean): void => {
    // Over the style bar, a menu or a button on the chart: no crosshair, like the chart's own.
    if (!chartEl.contains(e.target as Node)) return hide();
    const r = chartEl.getBoundingClientRect();
    const pane = cc.paneSize();
    // The lines run over the indicator panes below the chart too.
    const height = cc.panesHeight();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (x < 0 || y < 0 || x >= pane.width || y >= height || cc.barCount === 0) return hide();
    let lx = x;
    let ly = y;
    if (cc.magnetOn && y < pane.height) {
      const logical = cc.xToLogical(x);
      const at = logical === null ? null : cc.crosshairCenter({ x, y }, Math.round(logical));
      if (at) ({ x: lx, y: ly } = at);
    } else if (ahead) {
      // The system moves its pointer at once; the page's lines show a frame or two later. Drawn
      // where the mouse is heading, they keep up with the pointer instead of trailing it.
      const p = predictPointer(samples, lead());
      lx = Math.max(0, Math.min(pane.width - 1, p.x - r.left));
      ly = Math.max(0, Math.min(height - 1, p.y - r.top));
    }
    // The 1px lines are centered on the 2px cross; on a 1x screen half a pixel would blur them.
    const half = window.devicePixelRatio >= 2 ? 0.5 : 0;
    lineV.style.height = `${height}px`;
    lineV.style.transform = `translateX(${Math.round(lx) - half}px)`;
    lineH.style.width = `${pane.width}px`;
    lineH.style.transform = `translateY(${Math.round(ly) - half}px)`;
    lineV.classList.remove('hidden');
    lineH.classList.remove('hidden');
  };

  wrap.addEventListener('pointermove', (e) => {
    last = e;
    const events = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const c of events.length ? events : [e]) samples.push({ t: c.timeStamp, x: c.clientX, y: c.clientY });
    const now = e.timeStamp;
    samples = samples.filter((s) => now - s.t <= TUNING_CROSSHAIR.window * 2);
    place(e, true);
    // When the mouse stops no more events come: put the lines back on it exactly.
    clearTimeout(settle);
    settle = window.setTimeout(() => {
      samples = [];
      if (last) place(last, false);
    }, TUNING_CROSSHAIR.settle);
  });
  wrap.addEventListener('pointerleave', () => {
    last = null;
    samples = [];
    clearTimeout(settle);
    hide();
  });
  // ⌘/Ctrl held or let go switches the magnet: move the lines at once, not at the next mouse move.
  const replace = (): void => {
    requestAnimationFrame(() => {
      if (last) place(last, false);
    });
  };
  window.addEventListener('keydown', replace);
  window.addEventListener('keyup', replace);

  const setCursor = (): void => {
    const { text, background } = cc.themeColors;
    const cross = crossPictures(text, background);
    const value = cross && crossCursor(cross);
    if (value) chartEl.style.setProperty('--cross-cursor', value);
  };
  setCursor();
  cc.onAppearance(setCursor);
}

/** The crosshair lines' look-ahead: what to tune if they lead or trail the pointer. */
export const TUNING_CROSSHAIR = {
  /**
   * How far ahead the lines are drawn, in frames of the screen (a 60 Hz screen's frame is
   * 16.7 ms, a 120 Hz one's 8.3): about the time from a mouse move to its frame on screen.
   */
  leadFrames: 2,
  /** The speed is taken over the last this many ms of the mouse's moves. */
  window: 40,
  /** No move for this long: the lines go back exactly onto the mouse. */
  settle: 30,
  /** Never ahead by more than this (px): a sudden turn can't throw the lines far off. */
  maxAhead: 40,
};

/** The screen's frame time (ms), measured once from a few animation frames; 60 Hz until then. */
let frameMs = 1000 / 60;
if (typeof requestAnimationFrame === 'function') {
  const times: number[] = [];
  const probe = (t: number): void => {
    times.push(t);
    if (times.length < 12) return void requestAnimationFrame(probe);
    const gaps = times.slice(1).map((v, i) => v - times[i]).sort((a, b) => a - b);
    const median = gaps[Math.floor(gaps.length / 2)];
    if (median >= 4 && median <= 34) frameMs = median;
  };
  requestAnimationFrame(probe);
}

/** How far ahead (ms) the lines are drawn on this screen. */
function lead(): number {
  return TUNING_CROSSHAIR.leadFrames * frameMs;
}

export interface PointerSample {
  /** ms */
  t: number;
  x: number;
  y: number;
}

/**
 * Where the mouse will be `lead` ms after its last sample, going on at its recent speed. Per
 * axis, the speed is the smaller of the last few moves' and the very last move's, and nothing
 * when they disagree: a mouse that slows down or turns back gets little or no lead, so the
 * lines don't shoot on in the old direction.
 */
export function predictPointer(samples: readonly PointerSample[], lead: number): { x: number; y: number } {
  const end = samples[samples.length - 1];
  if (!end) return { x: 0, y: 0 };
  const start = samples.find((s) => end.t - s.t <= TUNING_CROSSHAIR.window);
  if (!start || end.t - start.t < 4) return { x: end.x, y: end.y };
  // The last move: the closest sample at least 4 ms before the end.
  let prev = start;
  for (let i = samples.length - 2; i >= 0; i--) {
    if (end.t - samples[i].t >= 4) {
      prev = samples[i];
      break;
    }
  }
  const speed = (a: number, b: number, dt: number) => (b - a) / dt;
  const careful = (whole: number, last: number) =>
    whole === 0 || last === 0 || Math.sign(whole) !== Math.sign(last) ? 0 : Math.sign(whole) * Math.min(Math.abs(whole), Math.abs(last));
  const vx = careful(speed(start.x, end.x, end.t - start.t), speed(prev.x, end.x, end.t - prev.t));
  const vy = careful(speed(start.y, end.y, end.t - start.t), speed(prev.y, end.y, end.t - prev.t));
  let dx = vx * lead;
  let dy = vy * lead;
  const len = Math.hypot(dx, dy);
  if (len > TUNING_CROSSHAIR.maxAhead) {
    dx *= TUNING_CROSSHAIR.maxAhead / len;
    dy *= TUNING_CROSSHAIR.maxAhead / len;
  }
  return { x: end.x + dx, y: end.y + dy };
}

/** Size of the cross in CSS pixels, and where the mouse is on it. */
const CROSS = 20;
const HOT = CROSS / 2;

/**
 * The cross in `color` with an outline in `halo`, so it reads over candles and lines alike: PNGs
 * at 1x and 2x (sharp on Retina screens). Null when the browser can't draw pictures.
 */
export function crossPictures(color: string, halo: string): { one: string; two: string } | null {
  const png = (scale: number): string | null => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = CROSS * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.scale(scale, scale);
    const stroke = (style: string, width: number) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(HOT, 0);
      ctx.lineTo(HOT, CROSS);
      ctx.moveTo(0, HOT);
      ctx.lineTo(CROSS, HOT);
      ctx.stroke();
    };
    stroke(halo, 4);
    stroke(color, 2);
    return canvas.toDataURL('image/png');
  };
  const one = png(1);
  const two = png(2);
  return one && two ? { one, two } : null;
}

/** A CSS cursor value of the cross; null when the browser takes none (the plain crosshair stays). */
export function crossCursor({ one, two }: { one: string; two: string }): string | null {
  const candidates = [
    `-webkit-image-set(url("${one}") 1x, url("${two}") 2x) ${HOT} ${HOT}, crosshair`,
    `image-set(url("${one}") 1x, url("${two}") 2x) ${HOT} ${HOT}, crosshair`,
    `url("${one}") ${HOT} ${HOT}, crosshair`,
  ];
  return candidates.find((c) => typeof CSS === 'undefined' || CSS.supports('cursor', c)) ?? null;
}
