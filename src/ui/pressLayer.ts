/**
 * A tap outside an open menu, sheet or dialog only closes it (maintainer, 2026-12-27: closing the
 * phone shell's More by tapping the header opened the symbol search under it). A finger's tap is
 * a whole train of events (pointerdown, touchstart, touchend, then the mouse events and the click
 * the browser makes of it, which it may aim anew at whatever is under the finger by then), so the
 * thing that closes on the press must keep the rest of that press away from what lies under it.
 *
 * Two pieces: `pressLayer`, a see-through layer put over the page while the popup is open, so
 * the press lands on it and never on the chart (whose touches the chart takes at once); and
 * `shieldRestOfPress`, for a popup that closed on a press it caught itself (its own overlay, a
 * dialog's backdrop): a layer for the rest of that press only.
 */

/** How long a layer stays after a finger lifted: the click a browser makes of a tap comes after the touch ends. */
const AFTER_TAP_MS = 350;

/** Whether presses outside popups should only close them: the phone shell, or any touch screen. */
export function outsideTapOnlyCloses(): boolean {
  const root = document.documentElement.classList;
  return root.contains('mobile') || root.contains('touch');
}

let pointersDown = 0;
let tracking = false;
function track(): void {
  if (tracking) return;
  tracking = true;
  window.addEventListener('pointerdown', () => pointersDown++, true);
  const up = () => (pointersDown = Math.max(0, pointersDown - 1));
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', up, true);
}
track();

/** Takes every event of a press, so nothing under it gets one. */
function swallowAll(layer: HTMLElement): void {
  const stop = (e: Event): void => {
    e.stopPropagation();
    if (e.cancelable && e.type !== 'pointerdown') e.preventDefault();
  };
  for (const type of ['mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchmove', 'touchend']) {
    layer.addEventListener(type, stop, { passive: false });
  }
}

/** Removes `layer` once the press now going on is over (and the click a finger's tap brings), or soon when none is. */
function removeAfterPress(layer: HTMLElement): void {
  const later = () => setTimeout(() => layer.remove(), AFTER_TAP_MS);
  if (pointersDown === 0) return void later();
  const done = () => {
    window.removeEventListener('pointerup', done, true);
    window.removeEventListener('pointercancel', done, true);
    later();
  };
  window.addEventListener('pointerup', done, true);
  window.addEventListener('pointercancel', done, true);
}

/**
 * For a popup that closed itself on a press (its own overlay, a dialog's backdrop, a press
 * elsewhere it listened for): the rest of that press lands on nothing.
 */
export function shieldRestOfPress(): void {
  const layer = document.createElement('div');
  layer.className = 'press-layer';
  swallowAll(layer);
  document.body.append(layer);
  removeAfterPress(layer);
}

export interface PressLayer {
  readonly el: HTMLElement;
  /** Takes the layer away (the popup closed some other way); a press on it now keeps it until that press is over. */
  remove(): void;
}

/**
 * A see-through layer over the page while a popup is open: a press on it calls `onPress` (the
 * popup closes) and the rest of that press lands on the layer, which goes once it is over.
 * `className` sets its place in the stack (style.css, mobile.css) and any dimming.
 */
export function pressLayer(className: string, onPress: () => void): PressLayer {
  const el = document.createElement('div');
  el.className = `press-layer ${className}`;
  let pressed = false;
  swallowAll(el);
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    // Clicking it leaves the focus where it was (a search box under a menu stays focused).
    e.preventDefault();
    if (pressed) return;
    pressed = true;
    onPress();
    removeAfterPress(el);
  });
  // Cancelling the press also keeps a mouse's focus where it is.
  el.addEventListener('mousedown', (e) => e.preventDefault());
  document.body.append(el);
  return {
    el,
    remove: () => {
      if (!pressed) el.remove();
    },
  };
}
