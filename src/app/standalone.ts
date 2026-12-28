/** Opened from the home screen (Add to Home Screen: no browser bars): `html.standalone`. */

/** Whether the page runs as a home-screen app. */
export function isStandalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Marks a home-screen app on <html>. */
export function setupStandalone(): void {
  if (isStandalone()) document.documentElement.classList.add('standalone');
}

/**
 * The browser's and the status bar's color (meta theme-color) follows the app's own bars, so a
 * light theme gets a light status bar with dark text on a home-screen app and in Safari's bars.
 */
export function syncThemeColor(): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const color = getComputedStyle(document.body).getPropertyValue('--panel').trim();
  if (meta && color) meta.content = color;
}
