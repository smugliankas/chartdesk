import type { ChartController } from '../chart/ChartController';
import { t } from '../i18n';
import { ICONS } from './tools';

/**
 * The crosshair by finger (maintainer, 2026-12-27): a long press on the chart puts the dashed
 * crosshair lines right under the finger, with the price and time on the scales and the legend
 * on that bar; dragging moves them; lifting leaves them; one more tap takes them away. While
 * they show, a "+" beside the price label opens the chart's menu at that price (an alert first).
 *
 * The press, drag and tap are the chart library's own "tracking mode" (lightweight-charts: a long
 * tap of 240 ms, its crosshair kept until the next tap); its crosshair events, which come only
 * while a finger is down or tracking goes on, place our lines and the "+".
 */
export interface TouchCrosshair {
  /** Whether the lines show now (a tap on the chart then only takes them away: touchDrawing.ts). */
  readonly shown: boolean;
  /** The library's crosshair moved (a point on the main pane, or on an indicator pane: `paneIndex` > 0), or went (null). */
  follow(point: { x: number; y: number } | null, paneIndex: number): void;
  /** Takes the lines and the "+" away (a drawing tool was picked: the finger draws now). */
  hide(): void;
}

export function setupTouchCrosshair(o: {
  wrap: HTMLElement;
  chartEl: HTMLElement;
  cc: ChartController;
  /** Our dashed lines at (x, y) from the chart's top left (y null: the vertical one only; x null: none). */
  lines: (x: number | null, y: number | null) => void;
  /** The chart's menu at a point of the page, for a price. */
  openMenu: (clientX: number, clientY: number, price: number | null) => void;
}): TouchCrosshair {
  const { wrap, chartEl, cc } = o;
  let fingers = 0;
  let shown = false;
  let price: number | null = null;

  const plus = document.createElement('button');
  plus.type = 'button';
  plus.className = 'touch-plus hidden';
  plus.innerHTML = ICONS.add;
  wrap.append(plus);

  // A finger on the chart: the library's crosshair events now are its tracking mode.
  chartEl.addEventListener('touchstart', (e) => (fingers = e.touches.length), { capture: true, passive: true });
  const lifted = (e: TouchEvent) => (fingers = e.touches.length);
  chartEl.addEventListener('touchend', lifted, { capture: true, passive: true });
  chartEl.addEventListener('touchcancel', lifted, { capture: true, passive: true });

  const hide = (): void => {
    shown = false;
    price = null;
    o.lines(null, null);
    plus.classList.add('hidden');
  };

  plus.addEventListener('click', () => {
    const r = plus.getBoundingClientRect();
    o.openMenu(r.left, r.top, price);
  });

  return {
    get shown() {
      return shown;
    },
    hide() {
      if (shown) hide();
    },
    follow(point, paneIndex) {
      if (!point) {
        if (shown) hide();
        return;
      }
      // One finger only (two pinch), and never a mouse.
      if (!shown && fingers !== 1) return;
      shown = true;
      const onChart = paneIndex === 0 && point.y < cc.paneSize().height;
      o.lines(point.x, onChart ? point.y : null);
      price = onChart ? cc.yToPrice(point.y) : null;
      plus.classList.toggle('hidden', price === null);
      if (price === null) return;
      plus.style.top = `${Math.round(point.y) - 13}px`;
      plus.style.right = `${cc.priceScaleWidth() + 4}px`;
      plus.setAttribute('aria-label', t('app.chartMenuAt', { price: cc.formatPrice(price) }));
    },
  };
}
