import type { ChartController } from '../chart/ChartController';
import type { DrawingManager } from '../drawings/DrawingManager';
import { showContextMenu } from '../ui/contextMenu';
import { ALT, ICONS } from '../ui/tools';
import type { AlertManager } from './AlertManager';
import type { AlertsPrimitive } from './AlertsPrimitive';
import { attachAlertInteraction } from './alertInteraction';
import { t } from '../i18n';

interface PriceAlertButtonOptions {
  button: HTMLButtonElement;
  wrap: HTMLElement;
  chartEl: HTMLElement;
  cc: ChartController;
  drawings: DrawingManager;
  alerts: AlertManager;
  primitive: AlertsPrimitive;
  /** Whether the chart has live prices (alerts need them). */
  live: () => boolean;
  addAlertAt: (price: number) => void;
  /** Whether another line that can be dragged is at this height (a replay trade's stop or target). */
  overOtherLine?: (y: number | null) => boolean;
}

export interface PriceAlertButton {
  /** Puts the bell at the crosshair's height on the chart, or hides it (null). */
  place(y: number | null): void;
}

/**
 * The bell next to the price scale that follows the cursor: click it for a small menu to add an
 * alert (or a horizontal line) at that price. Also hovering and dragging the alert lines: hover
 * one for its price and a × to delete it, drag it to move the alert.
 */
export function setupPriceAlertButton(o: PriceAlertButtonOptions): PriceAlertButton {
  const { button, wrap, chartEl, cc, drawings } = o;
  button.innerHTML = ICONS.bell;
  let price: number | null = null;
  let hover = false;
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  let hoveringAlertLine = false;
  let lastY: number | null = null;

  /** When the bell's menu last closed: a press on the bell that closed it must not open it again. */
  let menuClosedAt = -Infinity;

  /** While its menu is open, the bell stays where it was clicked. */
  const menuOpen = () => button.classList.contains('open');

  /**
   * vol / log / auto sit at the bell's right edge near the chart's bottom: while the bell is at
   * their height they slide left to make room for it (and stay there while the mouse is on them,
   * so the button being aimed at doesn't move away under it).
   */
  const controls = wrap.querySelector<HTMLElement>('.chart-controls');
  let overControls = false;
  const syncRoom = (): void => {
    if (!controls) return;
    let room = false;
    if (!button.classList.contains('hidden')) {
      const b = button.getBoundingClientRect();
      const c = controls.getBoundingClientRect();
      room = b.top < c.bottom + 2 && b.bottom > c.top - 2;
    }
    if (room || !overControls) controls.classList.toggle('make-room', room);
  };
  controls?.addEventListener('pointerenter', () => (overControls = true));
  controls?.addEventListener('pointerleave', () => {
    overControls = false;
    syncRoom();
  });
  const hide = (): void => {
    button.classList.add('hidden');
    syncRoom();
  };

  const hideSoon = (): void => {
    if (menuOpen()) return;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      if (!hover) hide();
    }, 400);
  };

  /** Gone at once, like TradingView's: the moment the mouse reaches the price scale. */
  const hideNow = (): void => {
    if (menuOpen()) return;
    clearTimeout(hideTimer);
    hide();
  };

  const place = (y: number | null): void => {
    lastY = y;
    if (menuOpen()) return;
    // On a trade's stop or target (or dragging one): out of the way at once.
    if (o.overOtherLine?.(y)) return hideNow();
    // Only over the chart itself, not over an indicator pane below it.
    const at = y === null || y >= cc.paneSize().height ? null : cc.yToPrice(y);
    if (y === null || at === null || !o.live() || drawings.currentTool !== 'cursor' || hoveringAlertLine) {
      hideSoon();
      return;
    }
    clearTimeout(hideTimer);
    price = at;
    button.style.top = `${Math.round(y) - 11}px`;
    button.style.right = `${cc.priceScaleWidth() + 4}px`;
    button.setAttribute('aria-label', t('alerts.addAlertAt', { price: cc.formatPrice(at) }));
    button.classList.remove('hidden');
    syncRoom();
  };

  // The mouse passes through the bell (pointer-events: none in CSS), so the chart keeps getting
  // every move: the bell and the crosshair glide with the mouse instead of the bell sitting still
  // under it and jumping once the mouse comes out. Hover and clicks are worked out here instead.
  const over = (e: MouseEvent): boolean => {
    if (button.classList.contains('hidden')) return false;
    const r = button.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2;
  };
  const setHover = (on: boolean): void => {
    if (on === hover) return;
    hover = on;
    button.classList.toggle('hover', on);
    wrap.classList.toggle('over-alert-button', on);
    if (!on) hideSoon();
  };

  /**
   * The bell opens a small menu rather than setting the alert at once, like TradingView's "+":
   * a stray click near the last bars (where drawing clicks go) only opens the menu, and the alert
   * takes a second, deliberate click. `Alt/⌥` + `A` still sets it straight away.
   */
  const openMenu = (): void => {
    const at = price;
    if (at === null) return;
    const r = button.getBoundingClientRect();
    const text = cc.formatPrice(at);
    button.classList.add('open');
    showContextMenu(
      r.left,
      r.bottom + 4,
      [
        { label: t('alerts.addAlertAt', { price: text }), icon: ICONS.bell, shortcut: `${ALT}A`, disabled: !o.live(), action: () => o.addAlertAt(at) },
        { label: t('alerts.hlineAt', { price: text }), icon: ICONS.hline, action: () => drawings.addHorizontalLine(at) },
      ],
      () => {
        button.classList.remove('open');
        menuClosedAt = performance.now();
        hideSoon();
      },
    );
  };

  let press = false;
  wrap.addEventListener(
    'mousemove',
    (e) => {
      const x = e.clientX - chartEl.getBoundingClientRect().left;
      if (x > cc.paneSize().width) {
        setHover(false);
        hideNow();
        return;
      }
      setHover(over(e));
    },
    true,
  );
  wrap.addEventListener('mouseleave', () => setHover(false));
  wrap.addEventListener(
    'mousedown',
    (e) => {
      if (e.button !== 0 || !over(e)) return;
      // Ours: the chart must not start a pan, a selection or a drawing, and the new alert line
      // under the mouse must not start a drag (its handler sits on this same element).
      e.preventDefault();
      e.stopImmediatePropagation();
      press = true;
      // The same press already closed the bell's open menu (a second click): leave it closed.
      if (performance.now() - menuClosedAt > 100) openMenu();
    },
    true,
  );
  wrap.addEventListener(
    'click',
    (e) => {
      if (!press) return;
      press = false;
      e.stopImmediatePropagation();
    },
    true,
  );
  // Keyboard: Tab to the bell and press Enter.
  button.addEventListener('click', (e) => {
    if (e.detail === 0) openMenu();
  });

  attachAlertInteraction({
    host: wrap,
    chartEl,
    cc,
    manager: o.alerts,
    primitive: o.primitive,
    isCursor: () => drawings.currentTool === 'cursor',
    onHoverChange: (h) => {
      hoveringAlertLine = h;
      if (h) hide();
      else place(lastY); // the crosshair may have moved before this ran
    },
  });

  return {
    place,
  };
}
