import { saveSettings, settings } from '../app/settings';
import type { ChartController } from '../chart/ChartController';
import { AUTO_SCALE_KEYS } from './fullscreen';
import { ICONS } from './tools';
import { t } from '../i18n';

export interface ChartControls {
  /** Puts the controls in place and shows which are on. */
  sync(): void;
  /** Auto-fit of the price scale on or off (remembered). */
  toggleAutoScale(): void;
}

/**
 * The buttons at the bottom right of the chart: back to the latest bar, and one segmented control
 * of three on/off parts, volume, log scale and auto-fit, in the chart panel `wrap`. `toggleVolume` turns the volume bars on or off (they are part of the appearance).
 */
export function setupChartControls(cc: ChartController, wrap: HTMLElement, toggleVolume: () => void): ChartControls {
  const controls = wrap.querySelector<HTMLDivElement>('.chart-controls')!;
  const toLatest = controls.querySelector<HTMLButtonElement>('.to-latest')!;
  const log = controls.querySelector<HTMLButtonElement>('.log-scale')!;
  const volume = controls.querySelector<HTMLButtonElement>('.volume')!;
  const auto = controls.querySelector<HTMLButtonElement>('.auto-scale')!;

  const sync = (): void => {
    controls.style.right = `${cc.priceScaleWidth() + 8}px`;
    // At the bottom of the chart itself, above any indicator panes.
    controls.style.bottom = `${cc.timeScaleHeight() + cc.panesHeight() - cc.paneSize().height + 8}px`;
    toLatest.classList.toggle('hidden', cc.barCount === 0 || cc.isLastBarVisible());
    log.classList.toggle('active', cc.isLogScale());
    auto.classList.toggle('active', cc.isAutoScale());
    volume.classList.toggle('active', cc.appearance.showVolume);
  };

  const toggleAutoScale = (): void => {
    cc.setAutoScale(!cc.isAutoScale());
    settings.autoScale = cc.isAutoScale();
    saveSettings();
    sync();
  };

  toLatest.innerHTML = ICONS.toLatest;
  toLatest.addEventListener('click', () => cc.scrollToRealtime());
  log.addEventListener('click', () => {
    // sync once the mode is in (with auto-fit off, after a frame or two: see setScaleMode).
    cc.setLogScale(!cc.isLogScale(), sync);
  });
  volume.addEventListener('click', () => {
    toggleVolume();
    sync();
  });
  auto.addEventListener('click', toggleAutoScale);
  auto.title = t('app.autoScale', { keys: AUTO_SCALE_KEYS });

  // Dragging or wheeling the price scale turns auto-scale off; refresh the button afterwards.
  const syncSoon = () => requestAnimationFrame(sync);
  wrap.addEventListener('mouseup', syncSoon);
  // Capture: a wheel over a price scale goes no further than the chart (priceWheel.ts).
  wrap.addEventListener('wheel', syncSoon, { capture: true, passive: true });
  new ResizeObserver(syncSoon).observe(wrap);

  return { sync, toggleAutoScale };
}
