/**
 * The phone's on-screen keyboard. iOS Safari lays the page out as if the keyboard weren't there:
 * it only shrinks (and may slide) the visual viewport, so a sheet pinned to the screen's bottom
 * would hide its list behind the keyboard. The shell keeps `--vv-top` and `--vv-bottom` on
 * <html> (how much of the page's top and bottom the visual viewport leaves out), and its sheets
 * (mobile.css) keep to what is still in sight.
 */

/** How far the visible part of the page is from the layout's top and bottom, in CSS pixels. */
export function viewportInsets(layoutHeight: number, vv: { offsetTop: number; height: number }): { top: number; bottom: number } {
  const top = Math.max(0, Math.round(vv.offsetTop));
  const bottom = Math.max(0, Math.round(layoutHeight - vv.offsetTop - vv.height));
  return { top, bottom };
}

/** Keeps `--vv-top` / `--vv-bottom` on <html> and `keyboard` while the keyboard takes room. */
export function trackVisualViewport(): void {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  const sync = (): void => {
    const { top, bottom } = viewportInsets(window.innerHeight, vv);
    root.style.setProperty('--vv-top', `${top}px`);
    root.style.setProperty('--vv-bottom', `${bottom}px`);
    // More than a toolbar's worth: a keyboard (the home indicator's strip is no longer under the sheet).
    root.classList.toggle('keyboard', bottom > 120);
  };
  vv.addEventListener('resize', sync);
  vv.addEventListener('scroll', sync);
  sync();
}
