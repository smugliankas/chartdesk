import type { StatusLine } from '../app/status';
import type { ChartController } from '../chart/ChartController';
import type { DrawingManager } from '../drawings/DrawingManager';
import type { Drawing } from '../drawings/model';
import { getProvider } from '../providers';
import { alertTarget, zoneText, type AlertManager, type PriceAlert } from './AlertManager';
import { insideZone, zoneOf, type AlertZone } from './zone';
import { describeCondition, formatValue, operandName, type IndicatorAlertSpec } from './indicatorAlerts';
import { flashTitle, playAlertSound, requestNotificationPermission, showBrowserNotification, showToast } from './notify';
import { notifyTelegram } from './telegram';
import { formatNow } from '../format';
import { t } from '../i18n';

/** Drawings an alert can sit on. */
export const ALERTABLE: readonly Drawing['type'][] = ['hline', 'hray', 'cross', 'trend', 'ray', 'extended', 'arrow', 'rect'];

/** The fixed alert level of a horizontal drawing, if it is one. */
export function levelOf(d: Drawing): number | null {
  if (d.type === 'hline') return d.price;
  if (d.type === 'hray' || d.type === 'cross') return d.p.price;
  return null;
}

/** The line of a sloped drawing an alert follows, if it is one. */
function slopedLine(d: Drawing): PriceAlert['line'] | null {
  if (d.type !== 'trend' && d.type !== 'ray' && d.type !== 'extended' && d.type !== 'arrow') return null;
  return { kind: d.type, p1: d.p1, p2: d.p2 };
}

/** The zone of a rectangle an alert waits for, if it is one. */
function zoneOfDrawing(d: Drawing, format: (price: number) => string): AlertZone | null {
  if (d.type !== 'rect') return null;
  const { top, bottom } = zoneOf(d);
  return { top, bottom, topText: format(top), bottomText: format(bottom) };
}

/** The data source's name without the part in brackets: "Bybit TradFi (forex…)" → "Bybit TradFi". */
export const shortSourceName = (providerId: string) => getProvider(providerId).name.replace(/\s*\(.*\)$/, '');

interface ChartAlertsOptions {
  alerts: AlertManager;
  cc: ChartController;
  drawings: DrawingManager;
  status: StatusLine;
  /** The chart's source and symbol, and whether that source has live prices. */
  chart: () => { providerId: string; symbol: string; live: boolean };
}

export interface ChartAlerts {
  /** Whether alerts can be set on this chart; if not, says so on the status line. */
  canAlert(): boolean;
  /** Alert at a fixed price. */
  addAt(price: number, drawingId?: string): void;
  /** Alert on an indicator of the chart. */
  addOnIndicator(spec: IndicatorAlertSpec): void;
  /** Turns the alert on a drawing on or off. */
  toggleOnDrawing(d: Drawing): void;
  /** Whether a drawing has an alert that has not fired yet. */
  hasActive(drawingId: string): boolean;
  /** Keeps alerts that sit on a drawing in step with it (moved or deleted). */
  syncWithDrawings(): void;
}

/**
 * Alerts as the chart sets them: at a price, or on a drawing (a fixed level for a horizontal
 * line, a moving level for a sloped one), with a short note on the status line. One per chart
 * panel; what happens when an alert fires is notifyOnTrigger's.
 */
export function setupChartAlerts({ alerts, cc, drawings, status, chart }: ChartAlertsOptions): ChartAlerts {
  // "Alert set: …" in the status line is a short confirmation: it goes back to the usual line
  // after a few seconds, or right away when that alert is deleted or moved.
  let note: { id: string; priceText: string; text: string } | null = null;
  let noteTimer: ReturnType<typeof setTimeout> | undefined;

  const endNote = (): void => {
    clearTimeout(noteTimer);
    // Only if the line still shows the note (not an error or another message since).
    if (note && status.text === note.text) status.ready();
    note = null;
  };

  const noteSet = (a: PriceAlert, text: string): void => {
    status.set(text);
    note = { id: a.id, priceText: a.priceText, text };
    clearTimeout(noteTimer);
    noteTimer = setTimeout(endNote, 4000);
  };

  alerts.onChange(() => {
    if (!note) return;
    const a = alerts.all.find((x) => x.id === note!.id);
    if (!a || a.priceText !== note.priceText) endNote();
  });

  const canAlert = (): boolean => {
    if (chart().live) return true;
    status.set(t('alerts.needLive'), true);
    return false;
  };

  const addAt = (price: number, drawingId?: string): void => {
    if (!canAlert()) return;
    const { providerId, symbol } = chart();
    const a = alerts.add({ providerId, symbol, price, priceText: cc.formatPrice(price), currentPrice: cc.lastCandle?.close, drawingId });
    void requestNotificationPermission();
    noteSet(a, t('alerts.setPrice', { symbol, price: a.priceText }));
  };

  const addOnZone = (d: Drawing, zone: AlertZone): void => {
    const { providerId, symbol } = chart();
    const currentPrice = cc.lastCandle?.close;
    const a = alerts.add({ providerId, symbol, price: zone.top, priceText: zone.topText, currentPrice, drawingId: d.id, zone });
    void requestNotificationPermission();
    // Price already in the zone: the alert waits for it to leave and come back (say so).
    const inside = currentPrice !== undefined && insideZone(currentPrice, zone);
    noteSet(a, t(inside ? 'alerts.setZoneInside' : 'alerts.setZone', { symbol, zone: zoneText(zone) }));
  };

  const addOnDrawing = (d: Drawing): void => {
    if (!canAlert()) return;
    const level = levelOf(d);
    if (level !== null) return addAt(level, d.id);
    const zone = zoneOfDrawing(d, (p) => cc.formatPrice(p));
    if (zone) return addOnZone(d, zone);
    const line = slopedLine(d);
    if (!line) return;
    const { providerId, symbol } = chart();
    const a = alerts.add({
      providerId,
      symbol,
      price: line.p2.price,
      priceText: cc.formatPrice(line.p2.price),
      currentPrice: cc.lastCandle?.close,
      drawingId: d.id,
      line,
    });
    void requestNotificationPermission();
    noteSet(a, t('alerts.setLine', { symbol, line: alertTarget(a) }));
  };

  const addOnIndicator = (spec: IndicatorAlertSpec): void => {
    if (!canAlert()) return;
    const { providerId, symbol } = chart();
    const a = alerts.add({ providerId, symbol, price: 0, priceText: '', indicator: spec });
    void requestNotificationPermission();
    noteSet(a, t('alerts.setIndicator', { symbol, condition: describeCondition(spec) }));
  };

  const hasActive = (drawingId: string) => alerts.all.some((a) => a.drawingId === drawingId && !a.triggeredAt);

  const toggleOnDrawing = (d: Drawing): void => {
    const had = hasActive(d.id);
    alerts.all.filter((a) => a.drawingId === d.id).forEach((a) => alerts.remove(a.id));
    if (!had) addOnDrawing(d);
  };

  const syncWithDrawings = (): void => {
    for (const a of [...alerts.all]) {
      if (!a.drawingId || `${a.providerId}:${a.symbol}` !== drawings.currentKey) continue;
      const d = drawings.drawings.find((x) => x.id === a.drawingId);
      if (!d || !ALERTABLE.includes(d.type)) {
        alerts.remove(a.id);
        continue;
      }
      const level = levelOf(d);
      if (level !== null) {
        if (level !== a.price) alerts.update(a.id, { price: level, priceText: cc.formatPrice(level) });
        continue;
      }
      const zone = zoneOfDrawing(d, (p) => cc.formatPrice(p));
      if (zone) {
        if (!a.zone || a.zone.top !== zone.top || a.zone.bottom !== zone.bottom) alerts.update(a.id, { price: zone.top, priceText: zone.topText, zone });
        continue;
      }
      const line = slopedLine(d);
      if (!line) continue;
      const l = a.line;
      const moved = !l || l.p1.time !== line.p1.time || l.p1.price !== line.p1.price || l.p2.time !== line.p2.time || l.p2.price !== line.p2.price;
      if (moved) alerts.update(a.id, { price: line.p2.price, priceText: cc.formatPrice(line.p2.price), line });
    }
  };

  return { canAlert, addAt, addOnIndicator, toggleOnDrawing, hasActive, syncWithDrawings };
}

/** What happens when an alert fires: sound, toast, notification, Telegram (once for the app). */
export function notifyOnTrigger(alerts: AlertManager): void {
  alerts.onTrigger((a, value) => {
    let title: string;
    let body: string;
    if (a.indicator) {
      // "NAS100: Price crossed up EMA 20 · 4H", "RSI 14 is now 29.85".
      const spec = a.indicator;
      title = `${a.symbol}: ${describeCondition(spec, true)}`;
      body = t('alerts.valueNow', { name: operandName(spec, spec.left), value: spec.left.kind === 'price' ? value.toFixed(spec.decimals) : formatValue(spec, value) });
    } else {
      const decimals = a.priceText.split('.')[1]?.length ?? 2;
      title = a.zone
        ? t('alerts.enteredZone', { symbol: a.symbol, zone: zoneText(a.zone) })
        : a.line
          ? t('alerts.crossedLine', { symbol: a.symbol, line: alertTarget(a) })
          : t('alerts.crossedPrice', { symbol: a.symbol, price: a.priceText });
      body = t('alerts.priceNow', { price: value.toFixed(decimals) });
    }
    playAlertSound();
    showToast(title, body);
    showBrowserNotification(title, body);
    flashTitle(title);
    const when = formatNow();
    notifyTelegram(`${t('alerts.telegramTitle')}\n${title}\n${body} · ${shortSourceName(a.providerId)}\n${when}`, (message) =>
      showToast(t('alerts.telegramFailed'), message),
    );
  });
}
