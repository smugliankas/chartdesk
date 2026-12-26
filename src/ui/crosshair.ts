import type { ChartController } from '../chart/ChartController';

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
 * its lines drawn by the page). The lines stay exactly where the mouse last was: drawing them
 * ahead, where it was heading, was tried in v0.13.3–v0.13.4 and made them leap past the cross
 * whenever the mouse stopped or turned. The magnet moves only the lines; the cross stays on the
 * mouse. Drawings, alert lines and the bell set a cursor of their own.
 */
export function setupCrosshair(
  cc: ChartController,
  chartEl: HTMLElement,
  wrap: HTMLElement,
): { showAt: (x: number | null, y: number | null) => void; aimAt: (x: number | null, y: number | null) => { x: number; y: number } | null } {
  const lineV = wrap.querySelector<HTMLDivElement>('.crosshair-line.vertical')!;
  const lineH = wrap.querySelector<HTMLDivElement>('.crosshair-line.horizontal')!;
  let last: PointerEvent | null = null;

  const hide = (): void => {
    lineV.classList.add('hidden');
    lineH.classList.add('hidden');
  };

  /** Draws the lines at a point on the chart (x, y from its top left), with the magnet's snap; returns where they cross. */
  const drawAt = (x: number, y: number): { x: number; y: number } | null => {
    const pane = cc.paneSize();
    // The lines run over the indicator panes below the chart too.
    const height = cc.panesHeight();
    if (x < 0 || y < 0 || x >= pane.width || y >= height || cc.barCount === 0) {
      hide();
      return null;
    }
    let lx = x;
    let ly = y;
    if (cc.magnetOn && y < pane.height) {
      const logical = cc.xToLogical(x);
      const at = logical === null ? null : cc.crosshairCenter({ x, y }, Math.round(logical));
      if (at) ({ x: lx, y: ly } = at);
    }
    // The 1px lines are centered on the 2px cross; on a 1x screen half a pixel would blur them.
    const half = window.devicePixelRatio >= 2 ? 0.5 : 0;
    lineV.style.height = `${height}px`;
    lineV.style.transform = `translateX(${Math.round(lx) - half}px)`;
    lineH.style.width = `${pane.width}px`;
    lineH.style.transform = `translateY(${Math.round(ly) - half}px)`;
    lineV.classList.remove('hidden');
    lineH.classList.remove('hidden');
    return { x: lx, y: ly };
  };

  const place = (e: PointerEvent): void => {
    // Over the style bar, a menu or a button on the chart: no crosshair, like the chart's own.
    if (!chartEl.contains(e.target as Node)) return hide();
    const r = chartEl.getBoundingClientRect();
    drawAt(e.clientX - r.left, e.clientY - r.top);
  };

  wrap.addEventListener('pointermove', (e) => {
    // A finger: the lines go where a drawing tool aims, above it (drawings/touchDrawing.ts: aimAt).
    if (e.pointerType === 'touch') return;
    last = e;
    place(e);
  });
  wrap.addEventListener('pointerleave', () => {
    last = null;
    hide();
  });
  // ⌘/Ctrl held or let go switches the magnet: move the lines at once, not at the next mouse move.
  const replace = (): void => {
    requestAnimationFrame(() => {
      if (last) place(last);
    });
  };
  window.addEventListener('keydown', replace);
  window.addEventListener('keyup', replace);
  // New prices or the scale moving under a resting mouse: the magnet's point moved with the candle.
  cc.onSnapMoved(() => {
    if (last) place(last);
  });

  const setCursor = (): void => {
    const { text, background } = cc.themeColors;
    const cross = crossPictures(text, background);
    const value = cross && crossCursor(cross);
    if (value) chartEl.style.setProperty('--cross-cursor', value);
  };
  setCursor();
  cc.onAppearance(setCursor);

  /**
   * The lines where another panel's mouse is (crosshair sync): the vertical one at x, the
   * horizontal one only at a price of the same symbol (y); both hidden with x null.
   */
  const showAt = (x: number | null, y: number | null): void => {
    if (last) return; // the mouse is here: its own lines
    if (x === null) return hide();
    const half = window.devicePixelRatio >= 2 ? 0.5 : 0;
    lineV.style.height = `${cc.panesHeight()}px`;
    lineV.style.transform = `translateX(${Math.round(x) - half}px)`;
    lineV.classList.remove('hidden');
    if (y === null || y < 0 || y >= cc.paneSize().height) lineH.classList.add('hidden');
    else {
      lineH.style.width = `${cc.paneSize().width}px`;
      lineH.style.transform = `translateY(${Math.round(y) - half}px)`;
      lineH.classList.remove('hidden');
    }
  };
  /**
   * The lines where a drawing tool aims with a finger on the chart (drawings/touchDrawing.ts), at
   * (x, y) from the chart's top left, snapped by the magnet; null hides them. Returns where they cross.
   */
  const aimAt = (x: number | null, y: number | null): { x: number; y: number } | null => {
    if (x === null || y === null) {
      hide();
      return null;
    }
    return drawAt(x, y);
  };
  return { showAt, aimAt };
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
