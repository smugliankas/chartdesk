import { desktopWindow, IS_DESKTOP } from '../desktop';
import { IS_MAC } from '../platform';
import { t } from '../i18n';

/**
 * Our sign (design/logo/), drawn in the text color at the far left of the tab row: the wings and
 * the ring of icon-full-small.svg (its bolder lines read at 18 px), without the tile.
 */
const LOGO_SVG =
  '<svg viewBox="102 102 820 820" aria-hidden="true"><g fill="currentColor">' +
  [
    '512.00 200.00',
    '755.93 317.47',
    '816.18 581.43',
    '647.37 793.10',
    '376.63 793.10',
    '207.82 581.43',
    '268.07 317.47',
  ]
    .map((end) => `<path d="M512 512 A160 160 0 0 1 ${end} A345 345 0 0 0 512 512 Z"/>`)
    .join('') +
  '</g><circle cx="512" cy="512" r="378" fill="none" stroke="currentColor" stroke-width="64"/></svg>';

/** The window buttons' pictures, drawn on a 10×10 grid with 1 px lines, like Windows 11's. */
const WINDOW_ICONS = {
  minimize: '<path d="M0 5.5h10"/>',
  maximize: '<rect x="0.5" y="0.5" width="9" height="9"/>',
  restore: '<rect x="0.5" y="2.5" width="7" height="7"/><path d="M2.5 2.5v-2h7v7h-2"/>',
  close: '<path d="M0.5 0.5l9 9M9.5 0.5l-9 9"/>',
};

const icon = (body: string) => `<svg viewBox="0 0 10 10" aria-hidden="true">${body}</svg>`;

/**
 * The tab row is the window's title bar (desktop app). Puts the logo at its left; in the
 * desktop app it also makes the row's empty part a drag region (double-click maximizes), and:
 * - macOS: the traffic lights sit over the row (titleBarStyle Overlay), so the row leaves room
 *   for them, except in full screen where they are gone;
 * - Windows, Linux: the window has no frame (lib.rs), so minimize, maximize/restore and close
 *   are ours, at the right. Close asks the window to close, the same as the system's ×: with
 *   alerts waiting the app stays in the tray (background.rs).
 * In a browser there are no window buttons.
 */
export function setupWindowFrame(strip: HTMLElement): void {
  const logo = document.createElement('span');
  logo.className = 'app-logo';
  logo.innerHTML = LOGO_SVG;
  strip.prepend(logo);
  if (!IS_DESKTOP) return;

  // "deep": a press anywhere in the row drags the window, except on tabs and buttons.
  strip.dataset.tauriDragRegion = 'deep';
  document.body.classList.add(IS_MAC ? 'frame-mac' : 'frame-own');

  const windowApi = import('@tauri-apps/api/window').then(({ getCurrentWindow }) => getCurrentWindow());
  let maximize: HTMLButtonElement | null = null;

  if (!IS_MAC) {
    const controls = document.createElement('div');
    controls.className = 'window-controls';
    const button = (cls: string, label: string, action: (w: Awaited<typeof windowApi>) => Promise<void>) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `window-button ${cls}`;
      b.dataset.tip = label;
      b.setAttribute('aria-label', label);
      b.addEventListener('click', () => void windowApi.then(action).catch(() => {}));
      controls.append(b);
      return b;
    };
    button('window-minimize', t('app.minimize'), (w) => w.minimize()).innerHTML = icon(WINDOW_ICONS.minimize);
    maximize = button('window-maximize', t('app.maximize'), (w) => w.toggleMaximize());
    showMaximized(maximize, false);
    button('window-close', t('app.closeWindow'), (w) => w.close()).innerHTML = icon(WINDOW_ICONS.close);
    strip.append(controls);
  }

  // Full screen (the traffic lights go) and maximized (the button becomes "Restore down").
  void windowApi
    .then(async (w) => {
      const sync = async () => {
        const [full, max] = await Promise.all([w.isFullscreen(), w.isMaximized()]);
        document.body.classList.toggle('window-fullscreen', full);
        if (maximize) showMaximized(maximize, max);
      };
      await desktopWindow.onResized(() => void sync());
      await sync();
    })
    .catch(() => {});
}

function showMaximized(button: HTMLButtonElement, on: boolean): void {
  const label = t(on ? 'app.restore' : 'app.maximize');
  button.innerHTML = icon(on ? WINDOW_ICONS.restore : WINDOW_ICONS.maximize);
  button.dataset.tip = label;
  button.setAttribute('aria-label', label);
}
