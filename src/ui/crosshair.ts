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
 * the mouse and made it feel heavy. Drawings, alert lines and the bell set a cursor of their own.
 */
export function setupCrosshair(cc: ChartController, chartEl: HTMLElement, wrap: HTMLElement): void {
  const lineV = $<HTMLDivElement>('crosshairV');
  const lineH = $<HTMLDivElement>('crosshairH');

  const hide = (): void => {
    lineV.classList.add('hidden');
    lineH.classList.add('hidden');
  };

  const place = (e: PointerEvent): void => {
    // Over the style bar, a menu or a button on the chart: no crosshair, like the chart's own.
    if (!chartEl.contains(e.target as Node)) return hide();
    const r = chartEl.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const pane = cc.paneSize();
    // The lines run over the indicator panes below the chart too.
    const height = cc.panesHeight();
    if (x < 0 || y < 0 || x >= pane.width || y >= height || cc.barCount === 0) return hide();
    let lx = x;
    let ly = y;
    if (cc.magnetOn && y < pane.height) {
      const logical = cc.xToLogical(x);
      const snapped = logical === null ? null : cc.crosshairCenter({ x, y }, Math.round(logical));
      if (snapped) ({ x: lx, y: ly } = snapped);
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

  wrap.addEventListener('pointermove', place);
  wrap.addEventListener('pointerleave', hide);

  const setCursor = (): void => {
    const { text, background } = cc.themeColors;
    const value = crossCursor(text, background);
    if (value) chartEl.style.setProperty('--cross-cursor', value);
  };
  setCursor();
  cc.onAppearance(setCursor);
}

/** Size of the cross in CSS pixels, and where the mouse is on it. */
const CROSS = 20;
const HOT = CROSS / 2;

/**
 * A CSS cursor value: a cross in `color` with an outline in `halo`, so it reads over candles and
 * lines alike, sharp on Retina screens (a second picture at twice the size). Null when the
 * browser can't draw pictures (the stylesheet's plain crosshair stays).
 */
export function crossCursor(color: string, halo: string): string | null {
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
  if (!one || !two) return null;
  const candidates = [
    `-webkit-image-set(url("${one}") 1x, url("${two}") 2x) ${HOT} ${HOT}, crosshair`,
    `image-set(url("${one}") 1x, url("${two}") 2x) ${HOT} ${HOT}, crosshair`,
    `url("${one}") ${HOT} ${HOT}, crosshair`,
  ];
  return candidates.find((c) => typeof CSS === 'undefined' || CSS.supports('cursor', c)) ?? null;
}
