/**
 * Scroll bars that look like the Mac's everywhere: a thin pill in the theme's own color, no track
 * and no arrows, shown while the mouse is over the list or it scrolls, hidden a moment after;
 * wider and clearer under the mouse, as on the Mac.
 *
 * On the Mac the system's own overlay scroll bars do exactly this (and float over the list), so
 * they are left as they are. Elsewhere (Windows' WebView2) the bars are drawn by style.css's
 * `html.custom-scrollbars` rules, and this module shows them: neither Chromium nor WebKit
 * repaints a scroll bar when the list's own :hover changes, but Chromium does when its class does
 * (`scroll-shown`). (WebKit would need its overflow switched off and on, which could stop a
 * trackpad's momentum: one more reason to leave the Mac's own.)
 */

/** How long a bar stays after the list last scrolled, with the mouse elsewhere (ms). */
export const SCROLL_SHOW_MS = 900;

/** Whether an element with these overflow values and sizes scrolls (so has a bar to show). */
export function scrolls(overflowX: string, overflowY: string, scrollWidth: number, clientWidth: number, scrollHeight: number, clientHeight: number): boolean {
  const can = (o: string) => o === 'auto' || o === 'scroll';
  return (can(overflowY) && scrollHeight > clientHeight + 1) || (can(overflowX) && scrollWidth > clientWidth + 1);
}

function scrollable(el: Element): boolean {
  if (!(el instanceof HTMLElement) || el.clientHeight === 0) return false;
  const s = getComputedStyle(el);
  return scrolls(s.overflowX, s.overflowY, el.scrollWidth, el.clientWidth, el.scrollHeight, el.clientHeight);
}

export function setupScrollbars(mac = /Mac/.test(navigator.platform || navigator.userAgent)): void {
  if (mac) return;
  const root = document.documentElement;
  root.classList.add('custom-scrollbars');

  /** The lists under the mouse (it can be over a list inside a list). */
  let hovered = new Set<Element>();
  const timers = new Map<Element, number>();
  const update = (el: Element) => el.classList.toggle('scroll-shown', hovered.has(el) || timers.has(el));

  document.addEventListener(
    'pointerover',
    (e) => {
      const now = new Set<Element>();
      for (let el = e.target instanceof Element ? e.target : null; el && el !== root; el = el.parentElement) {
        if (scrollable(el)) now.add(el);
      }
      const before = hovered;
      hovered = now;
      for (const el of before) if (!now.has(el)) update(el);
      for (const el of now) if (!before.has(el)) update(el);
    },
    true,
  );
  root.addEventListener('pointerleave', () => {
    const before = hovered;
    hovered = new Set();
    for (const el of before) update(el);
  });
  document.addEventListener(
    'scroll',
    (e) => {
      const el = e.target;
      if (!(el instanceof Element) || el === root) return;
      clearTimeout(timers.get(el));
      timers.set(
        el,
        window.setTimeout(() => {
          timers.delete(el);
          update(el);
        }, SCROLL_SHOW_MS),
      );
      update(el);
    },
    true,
  );
}
