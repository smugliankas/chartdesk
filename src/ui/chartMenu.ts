import { ALERTABLE, type ChartAlerts } from '../alerts/chartAlerts';
import type { ChartController } from '../chart/ChartController';
import type { DrawingManager } from '../drawings/DrawingManager';
import type { Drawing } from '../drawings/model';
import { showContextMenu, type MenuEntry } from './contextMenu';
import { ALT, MOD } from './tools';
import { t } from '../i18n';

interface ChartMenuOptions {
  chartEl: HTMLElement;
  cc: ChartController;
  drawings: DrawingManager;
  alerts: ChartAlerts;
  /** Whether the chart has live prices (alerts need them). */
  live: () => boolean;
  confirmClearAll: () => Promise<void>;
  /** After the view changed (the controls at the bottom right follow it). */
  viewChanged: () => void;
  /** More entries for a drawing's menu (placed first). */
  drawingEntries?: (d: Drawing) => MenuEntry[];
}

export interface ChartMenu {
  /** The chart's own menu at a point of the page, for a price (the finger's crosshair "+": touchCrosshair.ts). */
  openAt(clientX: number, clientY: number, price: number | null): void;
  /** A drawing's own menu (copy, lock, front/back, alert, delete): the phone's style bar's ⋯. */
  openDrawing(d: Drawing, clientX: number, clientY: number, first?: MenuEntry[]): void;
}

/** The right-click menu: a drawing's own menu over a drawing, the chart's menu elsewhere. */
export function setupChartMenu({ chartEl, cc, drawings, alerts, live, confirmClearAll, viewChanged, drawingEntries }: ChartMenuOptions): ChartMenu {
  const openDrawing = (d: Drawing, clientX: number, clientY: number, first: MenuEntry[] = []): void => {
    const extra = [...first, ...(drawingEntries?.(d) ?? [])];
    const entries: MenuEntry[] = [
      ...extra,
      ...(extra.length ? [null] : []),
      { label: t('app.duplicate'), shortcut: `${MOD}D`, action: () => drawings.duplicateSelected() },
      { label: t('app.copy'), shortcut: `${MOD}C`, action: () => drawings.copySelected() },
      { label: t(d.locked ? 'app.unlock' : 'app.lock'), action: () => drawings.toggleLock(d.id) },
      null,
      { label: t('app.bringToFront'), action: () => drawings.bringToFront(d.id) },
      { label: t('app.sendToBack'), action: () => drawings.sendToBack(d.id) },
    ];
    if (ALERTABLE.includes(d.type)) {
      entries.push(null, {
        label: t(alerts.hasActive(d.id) ? 'app.removeAlert' : d.type === 'rect' ? 'app.addAlertOnZone' : 'app.addAlertOnLine'),
        disabled: !live(),
        action: () => alerts.toggleOnDrawing(d),
      });
    }
    entries.push(null, { label: t('app.delete'), shortcut: 'Del', danger: true, action: () => drawings.deleteSelected() });
    showContextMenu(clientX, clientY, entries);
  };
  const openAt = (clientX: number, clientY: number, price: number | null): void => {
    showContextMenu(clientX, clientY, [
      {
        label: price === null ? t('app.addAlert') : t('app.addAlertAt', { price: cc.formatPrice(price) }),
        shortcut: `${ALT}A`,
        disabled: price === null || !live(),
        action: () => price !== null && alerts.addAt(price),
      },
      { label: t('app.paste'), shortcut: `${MOD}V`, disabled: !drawings.canPaste, action: () => drawings.paste() },
      null,
      { label: t(drawings.hidden ? 'app.showDrawings' : 'app.hideDrawings'), action: () => drawings.setHidden(!drawings.hidden) },
      {
        label: t('app.resetView'),
        action: () => {
          cc.resetView();
          viewChanged();
        },
      },
      null,
      {
        label: t('app.removeAllDrawings'),
        danger: true,
        disabled: drawings.drawings.length === 0,
        action: () => void confirmClearAll(),
      },
    ]);
  };

  chartEl.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    // Mid-drawing a right-click does nothing: the drawing goes on (as in TradingView).
    if (drawings.isBusy) return;
    const { clientX, clientY } = e;
    const d = drawings.currentTool === 'cursor' ? drawings.selectAt(clientX, clientY) : null;

    if (d) {
      openDrawing(d, clientX, clientY);
      return;
    }

    const rect = chartEl.getBoundingClientRect();
    openAt(clientX, clientY, cc.yToPrice(clientY - rect.top));
  });
  return { openAt, openDrawing };
}
