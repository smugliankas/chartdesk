import { saveSettings, settings } from '../app/settings';
import type { ChartController } from '../chart/ChartController';
import { AUTO_SCALE_KEYS } from './fullscreen';
import { ICONS } from './tools';
import { t } from '../i18n';

export interface ChartControls {
  /** Puts the chart's button in place and tells the host (the top bar may show this chart). */
  sync(): void;
  /** Auto-fit of the price scale on or off (remembered). */
  toggleAutoScale(): void;
  /** The log scale on or off. */
  toggleLogScale(): void;
}

/**
 * The chart's own button in the panel `wrap`: back to the latest bar, at the bottom right of the
 * chart, left of where the price alert bell passes. vol / log / auto are in the top bar
 * (setupScaleModes); `changed` runs after every sync so the top bar can follow this chart.
 */
export function setupChartControls(cc: ChartController, wrap: HTMLElement, changed: () => void): ChartControls {
  const latest = wrap.querySelector<HTMLDivElement>('.chart-controls.latest')!;
  const toLatest = latest.querySelector<HTMLButtonElement>('.to-latest')!;

  const sync = (): void => {
    latest.style.right = `${cc.priceScaleWidth() + 34}px`;
    // At the bottom of the chart itself, above any indicator panes.
    latest.style.bottom = `${cc.timeScaleHeight() + cc.panesHeight() - cc.paneSize().height + 8}px`;
    toLatest.classList.toggle('hidden', cc.barCount === 0 || cc.isLastBarVisible());
    changed();
  };

  const toggleAutoScale = (): void => {
    cc.setAutoScale(!cc.isAutoScale());
    settings.autoScale = cc.isAutoScale();
    saveSettings();
    sync();
  };

  // sync once the mode is in (with auto-fit off, after a frame or two: see setScaleMode).
  const toggleLogScale = (): void => cc.setLogScale(!cc.isLogScale(), sync);

  toLatest.innerHTML = ICONS.toLatest;
  toLatest.addEventListener('click', () => cc.scrollToRealtime());

  // Dragging or wheeling the price scale turns auto-scale off; refresh the buttons afterwards.
  const syncSoon = () => requestAnimationFrame(sync);
  wrap.addEventListener('mouseup', syncSoon);
  // Capture: a wheel over a price scale goes no further than the chart (priceWheel.ts).
  wrap.addEventListener('wheel', syncSoon, { capture: true, passive: true });
  new ResizeObserver(syncSoon).observe(wrap);

  return { sync, toggleAutoScale, toggleLogScale };
}

/** What the top bar's vol / log / auto act on: the active chart. */
export interface ScaleModesTarget {
  cc: ChartController;
  controls: ChartControls;
}

/**
 * vol / log / auto in the top bar (`group`, #scaleModes): one segmented control of three on/off
 * parts for the active chart, beside its timeframe and chart type. Off the chart, so nothing on it
 * (the price alert bell at the price scale's edge) ever meets them. `toggleVolume` turns the
 * volume bars on or off (part of the appearance, so every chart). Returns the sync.
 */
export function setupScaleModes(group: HTMLElement, active: () => ScaleModesTarget, toggleVolume: () => void): () => void {
  const volume = group.querySelector<HTMLButtonElement>('.volume')!;
  const log = group.querySelector<HTMLButtonElement>('.log-scale')!;
  const auto = group.querySelector<HTMLButtonElement>('.auto-scale')!;

  const sync = (): void => {
    const { cc } = active();
    volume.classList.toggle('active', cc.appearance.showVolume);
    log.classList.toggle('active', cc.isLogScale());
    auto.classList.toggle('active', cc.isAutoScale());
  };

  volume.addEventListener('click', () => {
    toggleVolume();
    sync();
  });
  log.addEventListener('click', () => active().controls.toggleLogScale());
  auto.addEventListener('click', () => active().controls.toggleAutoScale());
  auto.title = t('app.autoScale', { keys: AUTO_SCALE_KEYS });
  return sync;
}
