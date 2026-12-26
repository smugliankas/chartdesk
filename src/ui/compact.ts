/**
 * The compact layout, for phones and narrow windows (tablets in portrait too): a slim top bar
 * (symbol, timeframe, chart type, indicators), the drawing tools and panels behind a tab bar at
 * the bottom, and menus opening as sheets from the bottom (style.css, `html.compact`).
 *
 * It applies below 900 px (the desktop app's smallest window, so the desktop app never shows it)
 * and on a touch screen less than 500 px high (a phone held sideways).
 */
export const COMPACT_QUERY = '(max-width: 899px), (max-height: 499px) and (pointer: coarse)';

/** A finger is the main pointer (phones, tablets): drawing tools then aim above the finger. */
export const TOUCH_QUERY = '(pointer: coarse)';

export interface Compact {
  /** Whether the compact layout is on now. */
  readonly on: boolean;
  /** Called when it turns on or off (the window resized, the phone turned). */
  onChange(fn: (on: boolean) => void): void;
}

/** Keeps `compact` and `touch` on <html> in step with the screen; returns the compact state. */
export function setupCompact(): Compact {
  const compact = window.matchMedia(COMPACT_QUERY);
  const touch = window.matchMedia(TOUCH_QUERY);
  const root = document.documentElement;
  const listeners: ((on: boolean) => void)[] = [];
  const sync = (): void => {
    root.classList.toggle('touch', touch.matches);
    if (root.classList.contains('compact') === compact.matches) return;
    root.classList.toggle('compact', compact.matches);
    for (const fn of listeners) fn(compact.matches);
  };
  root.classList.toggle('compact', compact.matches);
  root.classList.toggle('touch', touch.matches);
  compact.addEventListener('change', sync);
  touch.addEventListener('change', sync);
  return {
    get on() {
      return compact.matches;
    },
    onChange: (fn) => listeners.push(fn),
  };
}
