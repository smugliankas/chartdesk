import type { AlertManager } from '../alerts/AlertManager';
import { IS_DESKTOP } from '../desktop';

const KEY = 'chartdesk:background';

/** Whether the desktop app keeps running for alerts after its window is closed (on unless turned off). */
function enabled(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

/**
 * Alerts after the window is closed (desktop app). The app checks alerts itself on the live
 * prices it receives, so they work only while it runs: with alerts waiting, closing the window
 * leaves it running in the menu bar / notification area (see src-tauri/src/background.rs).
 *
 * This tells the app how many alerts are waiting, and keeps the page from being put to sleep
 * while it is hidden (a held Web Lock: the browser engine does not freeze a page holding one).
 * Returns the settings section ("Alerts"), or null in the browser.
 */
export function setupBackgroundAlerts(alerts: AlertManager): HTMLElement | null {
  if (!IS_DESKTOP) return null;

  let releaseLock: (() => void) | null = null;
  const holdLock = (on: boolean): void => {
    if (on && !releaseLock && 'locks' in navigator) {
      void navigator.locks.request('chartdesk-alerts-awake', () => new Promise<void>((resolve) => (releaseLock = resolve)));
    } else if (!on && releaseLock) {
      releaseLock();
      releaseLock = null;
    }
  };

  const sync = (): void => {
    const waiting = alerts.all.filter((a) => !a.triggeredAt).length;
    const on = enabled();
    holdLock(on && waiting > 0);
    void import('@tauri-apps/api/core').then(({ invoke }) => invoke('background_state', { alerts: waiting, enabled: on })).catch(() => {});
  };
  alerts.onChange(sync);
  sync();

  const section = document.createElement('section');
  const mac = /Mac/.test(navigator.platform);
  section.innerHTML = `
    <h3>Alerts</h3>
    <p class="hint">ChartDesk checks your alerts itself, on the live prices it receives, so they work while it runs.</p>
    <div class="settings-row">
      <label><input type="checkbox" class="bg-enabled" /> Keep watching alerts after the window is closed</label>
    </div>
    <p class="hint">With alerts waiting, closing the window leaves ChartDesk running ${
      mac ? 'in the menu bar' : 'in the notification area, by the clock'
    }: its icon opens it again, or quits it. Alerts still sound, show and go to Telegram. With no alert waiting, closing the window quits as usual.</p>`;
  const box = section.querySelector<HTMLInputElement>('.bg-enabled')!;
  box.checked = enabled();
  box.addEventListener('change', () => {
    try {
      localStorage.setItem(KEY, box.checked ? '1' : '0');
    } catch {
      /* unavailable */
    }
    sync();
  });
  return section;
}
