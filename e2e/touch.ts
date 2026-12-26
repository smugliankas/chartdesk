import type { Page } from '@playwright/test';

// Fingers for the click-through tests: touch events sent on the page as a phone's browser sends
// them (start on the element under the finger, moves and end to that same element). Playwright
// only taps; drawing needs the finger to move.

type Point = readonly [number, number];

/** Sends one touch event of finger `id` at a point of the page (CSS pixels). */
export async function touch(app: Page, type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel', [x, y]: Point, id = 1): Promise<void> {
  await app.evaluate(
    ({ type, x, y, id }) => {
      const w = window as unknown as { __touchTargets?: Record<number, Element> };
      const targets = (w.__touchTargets ??= {});
      if (type === 'touchstart') targets[id] = document.elementFromPoint(x, y)!;
      const target = targets[id];
      const at = { identifier: id, target, clientX: x, clientY: y, pageX: x + scrollX, pageY: y + scrollY, screenX: x, screenY: y };
      const lifted = type === 'touchend' || type === 'touchcancel';
      let event: Event;
      try {
        const finger = new Touch(at);
        const down = lifted ? [] : [finger];
        event = new TouchEvent(type, { touches: down, targetTouches: down, changedTouches: [finger], bubbles: true, cancelable: true, composed: true });
      } catch {
        // Desktop WebKit (Playwright's) has touch events but no Touch to make: the same fields on a plain event.
        event = new Event(type, { bubbles: true, cancelable: true, composed: true });
        const down = lifted ? [] : [at];
        Object.defineProperties(event, { touches: { value: down }, targetTouches: { value: down }, changedTouches: { value: [at] } });
      }
      target.dispatchEvent(event);
    },
    { type, x, y, id },
  );
}

/** A finger pressed at `from`, moved in steps to `to` and lifted there. */
export async function swipe(app: Page, from: Point, to: Point, steps = 6): Promise<void> {
  await touch(app, 'touchstart', from);
  for (let i = 1; i <= steps; i++) await touch(app, 'touchmove', [from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps]);
  await touch(app, 'touchend', to);
}

/** A tap: pressed and lifted at once at one point. */
export async function fingerTap(app: Page, at: Point): Promise<void> {
  await touch(app, 'touchstart', at);
  await touch(app, 'touchend', at);
}
