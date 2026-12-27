import type { ChartController } from '../chart/ChartController';
import { ICONS } from '../ui/tools';
import type { AlertManager, PriceAlert } from './AlertManager';
import type { AlertsPrimitive } from './AlertsPrimitive';
import { t } from '../i18n';

interface Options {
  /** Element that holds the chart and overlays (#chartWrap). */
  host: HTMLElement;
  /** The chart's own element (#chart). */
  chartEl: HTMLElement;
  cc: ChartController;
  manager: AlertManager;
  primitive: AlertsPrimitive;
  /** Whether the cursor tool is active (drawing tools take precedence). */
  isCursor: () => boolean;
  /** Called when the pointer starts or stops hovering an alert line. */
  onHoverChange?: (hovering: boolean) => void;
}

const TOLERANCE = 5;

/**
 * Makes the dashed alert lines interactive, like TradingView: hover one to see its
 * price with a × to delete it, and drag it up or down to move the alert.
 * Alerts on a drawing move with the drawing instead.
 */
export interface AlertInteraction {
  /**
   * The height (chart pixels) of the alert line nearest (x, y) within `reach`, or null: a finger
   * pressed there drags that line (drawings/touchDrawing.ts sends the press on as the mouse's).
   */
  lineNear(x: number, y: number, reach: number): number | null;
}

export function attachAlertInteraction({ host, chartEl, cc, manager, primitive, isCursor, onHoverChange }: Options): AlertInteraction {
  const tag = document.createElement('div');
  tag.className = 'alert-tag hidden';
  tag.innerHTML = `<span class="alert-tag-icon">${ICONS.bell}</span><span class="alert-tag-price"></span>`;
  const priceEl = tag.querySelector<HTMLSpanElement>('.alert-tag-price')!;
  const remove = document.createElement('button');
  remove.className = 'alert-tag-remove';
  remove.title = t('alerts.deleteAlert');
  remove.textContent = '×';
  tag.append(remove);
  host.append(tag);

  let hovered: PriceAlert | null = null;
  let dragging: { alert: PriceAlert; price: number } | null = null;

  const local = (e: MouseEvent) => {
    const r = chartEl.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** A standalone alert line near this y (alerts on drawings are left to the drawing). */
  const hitTest = (x: number, y: number): PriceAlert | null => {
    const pane = cc.paneSize();
    if (x < 0 || x > pane.width || y < 0 || y > pane.height) return null;
    for (const { alert, level } of primitive.active()) {
      if (alert.drawingId) continue;
      const ly = cc.priceToY(level);
      if (ly !== null && Math.abs(ly - y) <= TOLERANCE) return alert;
    }
    return null;
  };

  /** The alert whose price tag is under the mouse: the whole tag drags its line, not just the line. */
  const onTag = (e: MouseEvent): PriceAlert | null => {
    if (!hovered || tag.classList.contains('hidden')) return null;
    const r = tag.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom ? hovered : null;
  };

  const showTag = (alert: PriceAlert, price: number) => {
    const y = cc.priceToY(price);
    if (y === null) return;
    const chart = chartEl.getBoundingClientRect();
    const box = host.getBoundingClientRect();
    priceEl.textContent = cc.formatPrice(price);
    tag.style.top = `${chart.top - box.top + Math.round(y) - 12}px`;
    tag.classList.remove('hidden');
    // In the middle of the chart, like TradingView's, not behind the latest bars at the right.
    tag.style.left = `${Math.round(chart.left - box.left + cc.paneSize().width / 2 - tag.offsetWidth / 2)}px`;
    if (hovered !== alert) {
      hovered = alert;
      onHoverChange?.(true);
    }
  };

  const hideTag = () => {
    tag.classList.add('hidden');
    if (hovered) {
      hovered = null;
      onHoverChange?.(false);
    }
  };

  remove.addEventListener('click', () => {
    if (hovered) manager.remove(hovered.id);
    hideTag();
  });

  // The tag lets the mouse through (pointer-events in CSS), so the line can be dragged right
  // where its price shows; only its × takes clicks.
  host.addEventListener('mousemove', (e) => {
    if (dragging) return;
    if (remove.contains(e.target as Node)) return; // keep it while the pointer is on the ×
    if (!isCursor()) return hideTag();
    const { x, y } = local(e);
    const hit = onTag(e) ?? hitTest(x, y);
    if (!hit) return hideTag();
    const level = primitive.active().find((a) => a.alert.id === hit.id)?.level ?? hit.price;
    showTag(hit, level);
    chartEl.style.cursor = 'ns-resize';
  });
  host.addEventListener('mouseleave', () => {
    if (!dragging) hideTag();
  });

  // Capture phase on the host: runs before the drawing tools and the chart's own panning.
  host.addEventListener(
    'mousedown',
    (e) => {
      if (e.button !== 0 || !isCursor() || !chartEl.contains(e.target as Node)) return;
      const { x, y } = local(e);
      const hit = onTag(e) ?? hitTest(x, y);
      if (!hit) return;
      e.stopPropagation();
      e.preventDefault();
      dragging = { alert: hit, price: hit.price };
      chartEl.style.cursor = 'ns-resize';

      const onMove = (ev: MouseEvent) => {
        if (!dragging) return;
        const price = cc.yToPrice(local(ev).y);
        if (price === null) return;
        dragging.price = price;
        primitive.setPreview({ id: dragging.alert.id, price });
        showTag(dragging.alert, price);
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        const d = dragging;
        dragging = null;
        primitive.setPreview(null);
        if (d && d.price !== d.alert.price) manager.update(d.alert.id, { price: d.price, priceText: cc.formatPrice(d.price) });
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    true,
  );

  return {
    lineNear: (x, y, reach) => {
      const pane = cc.paneSize();
      if (!isCursor() || x < 0 || x > pane.width || y < 0 || y > pane.height) return null;
      let best: number | null = null;
      for (const { alert, level } of primitive.active()) {
        if (alert.drawingId) continue;
        const ly = cc.priceToY(level);
        if (ly !== null && Math.abs(ly - y) <= reach && (best === null || Math.abs(ly - y) < Math.abs(best - y))) best = ly;
      }
      return best;
    },
  };
}
