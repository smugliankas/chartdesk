/**
 * Which interface the page shows: the desktop one, or the phone and tablet shell (src/mobile/shell.ts).
 *
 * The shell is for screens narrower than the desktop app's smallest window (900 px: phones, a
 * narrow browser window), for touch screens less than 500 px high (a phone on its side) and for
 * touch screens up to a large tablet's width (TABLET_MAX_WIDTH): a tablet has one layout whichever
 * way it is held, so turning it moves no button (maintainer, 2026-12-28; until then an iPad held
 * sideways had the desktop layout, used by finger). A larger touch screen (a touch monitor) keeps
 * the desktop layout. The desktop app never shows the shell.
 *
 * This file is small and part of the app's own script, so `html.mobile` is set before the first
 * paint and the desktop's top bar never flashes on a phone; the shell itself is loaded apart.
 */
/** The widest touch screen given the shell: an iPad Pro 13 held sideways is 1376 px. */
export const TABLET_MAX_WIDTH = 1400;

export const MOBILE_QUERY = `(max-width: 899px), (max-height: 499px) and (pointer: coarse), (max-width: ${TABLET_MAX_WIDTH}px) and (pointer: coarse)`;

/**
 * A tablet in the shell (an iPad either way up, an unfolded phone): wide and tall enough for a
 * tablet's own cards (popovers by their button, form sheets in the middle, a side panel), the
 * drawing tools as a rail at the left (mobile.css) and a larger scale of the whole touch UI
 * (`--ui-s`). Phones never match: upright they are narrower, on their side shorter.
 */
export const TABLET_QUERY = '(min-width: 600px) and (min-height: 600px)';

/** A finger is the main pointer (phones, tablets): drawing tools then aim above the finger. */
export const TOUCH_QUERY = '(pointer: coarse)';

export interface MobileMode {
  /** Whether the shell shows now. */
  readonly on: boolean;
  /** Called when it turns on or off (the window resized, a tablet turned). */
  onChange(fn: (on: boolean) => void): void;
}

/**
 * Keeps `mobile`, `tablet` and `touch` on <html> in step with the screen; returns the mobile state.
 * `allowed` false (the desktop app) keeps the shell away whatever the window's size.
 */
export function setupMobileMode(allowed: boolean): MobileMode {
  const mobile = window.matchMedia(MOBILE_QUERY);
  const touch = window.matchMedia(TOUCH_QUERY);
  const tablet = window.matchMedia(TABLET_QUERY);
  const root = document.documentElement;
  const listeners: ((on: boolean) => void)[] = [];
  const isOn = (): boolean => allowed && mobile.matches;
  const sync = (): void => {
    root.classList.toggle('touch', touch.matches);
    root.classList.toggle('tablet', isOn() && tablet.matches);
    if (root.classList.contains('mobile') === isOn()) return;
    root.classList.toggle('mobile', isOn());
    for (const fn of listeners) fn(isOn());
  };
  root.classList.toggle('mobile', isOn());
  root.classList.toggle('tablet', isOn() && tablet.matches);
  root.classList.toggle('touch', touch.matches);
  mobile.addEventListener('change', sync);
  touch.addEventListener('change', sync);
  tablet.addEventListener('change', sync);
  return {
    get on() {
      return isOn();
    },
    onChange: (fn) => listeners.push(fn),
  };
}
