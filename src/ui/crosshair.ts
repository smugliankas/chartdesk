import type { ChartController } from '../chart/ChartController';
import { $ } from '../app/dom';

/**
 * The crosshair and the cursor, drawn by us rather than by the chart library: the library moves
 * its lines in its own drawing loop and snaps the vertical one to whole bars, which felt jumpy
 * (worst when sweeping the mouse to a corner). Ours follow every mouse move as it happens, the
 * vertical one included. The cross is the cursor (the system pointer is hidden over the chart)
 * and always sits on the mouse; with the magnet on, the lines jump to the bar and its nearest
 * open/high/low/close while the cross stays with the mouse. The chart still draws the price and
 * time labels on the scales.
 *
 * `busyCursor` says when the mouse shows a cursor of its own (over the alert bell), so the cross
 * steps aside.
 */
export function setupCrosshair(cc: ChartController, chartEl: HTMLElement, wrap: HTMLElement, busyCursor: () => boolean): void {
  const lineV = $<HTMLDivElement>('crosshairV');
  const lineH = $<HTMLDivElement>('crosshairH');
  const cross = $<HTMLDivElement>('crossCursor');
  cross.innerHTML =
    '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">' +
    '<path d="M10 0v20M0 10h20" stroke="var(--cross-halo)" stroke-width="4"/>' +
    '<path d="M10 0v20M0 10h20" stroke="currentColor" stroke-width="2"/></svg>';

  const hide = (): void => {
    lineV.classList.add('hidden');
    lineH.classList.add('hidden');
    cross.classList.add('hidden');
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
    // Over a drawing or an alert line the mouse shows its own cursor (move, resize) instead.
    const overSomething = chartEl.style.cursor !== '' || busyCursor();
    cross.classList.toggle('hidden', overSomething);
    cross.style.transform = `translate(${Math.round(x) - 10}px, ${Math.round(y) - 10}px)`;
  };

  wrap.addEventListener('pointermove', place);
  wrap.addEventListener('pointerleave', hide);
}
