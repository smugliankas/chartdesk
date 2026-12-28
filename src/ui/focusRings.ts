/**
 * Focus rings only while the keyboard is in use: `html.key-focus` from a key press until the next
 * press of a mouse, pen or finger (style.css draws the rings under it).
 *
 * The browsers' own `:focus-visible` is not enough: WebKit takes the button a dialog focuses on
 * opening (`autofocus`, the About dialog's Close) for keyboard focus even when a tap or a click
 * opened the dialog, so the blue button showed a grey ring (maintainer, 2026-12-28, on an iPhone).
 */

/** Keys that are only modifiers: holding ⌘ to click is not moving the focus by keyboard. */
const MODIFIERS = new Set(['Meta', 'Control', 'Alt', 'Shift', 'CapsLock', 'Fn']);

/** Whether a key press means the keyboard is in use. */
export function isKeyboardUse(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey'>): boolean {
  return !MODIFIERS.has(e.key) && !e.metaKey && !e.ctrlKey;
}

/** Keeps `key-focus` on <html> in step with the last kind of input. */
export function setupFocusRings(root: HTMLElement = document.documentElement): void {
  window.addEventListener('keydown', (e) => {
    if (isKeyboardUse(e)) root.classList.add('key-focus');
  }, true);
  window.addEventListener('pointerdown', () => root.classList.remove('key-focus'), true);
}
