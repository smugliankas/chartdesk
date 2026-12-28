/**
 * Things leaving the screen (a menu, a sheet, the Draw tray) animate out instead of vanishing.
 *
 * The page itself changes at once: the element is taken away (or hidden) right as before, so no
 * click, tap or test ever meets a half-closed menu. What animates is a picture of it, drawn by
 * the browser's view transitions (Chromium 111+, Safari 18+): each part is named for the time of
 * the change, and style.css animates `::view-transition-old(<name>)`. The rest of the page is
 * not in the transition (`:root { view-transition-name: none }`), so the chart stays live and
 * takes presses while a picture fades. Without view transitions, or with reduced motion asked
 * for, the change is simply made.
 *
 * Only in the phone shell (html.mobile): on the desktop a menu goes at once, as in TradingView, and
 * a mouse can click again within the frame the browser takes its picture in (a click then meets
 * the page itself); a finger never comes back that fast.
 */

type ViewTransition = { finished: Promise<void>; ready?: Promise<void>; updateCallbackDone?: Promise<void>; skipTransition?: () => void };

/** The longest a leaving picture may stay (the animations take 160–200 ms): past it the transition
 * is cut short, so a slow device never leaves a picture hanging over the chart. */
export const LEAVE_MAX_MS = 400;
type TransitionDocument = Document & { startViewTransition?: (update: () => void) => ViewTransition };

const reduce = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

/** Whether the user asked for less motion. */
export function reducedMotion(): boolean {
  return !!reduce?.matches;
}

/** The names leave() animates (style.css). */
export type LeaveName = 'leave-sheet' | 'leave-card' | 'leave-shade' | 'leave-tray' | 'leave-replay' | 'leave-search' | 'leave-dialog';

/**
 * Makes `update` (which takes the parts away) and lets each part's picture leave with the
 * animation of its name. Parts not on screen are left out; with none, `update` simply runs.
 */
export function leave(parts: [HTMLElement | null | undefined, LeaveName][], update: () => void): void {
  const doc = document as TransitionDocument;
  const shown = parts.filter((p): p is [HTMLElement, LeaveName] => !!p[0] && p[0].isConnected && p[0].getClientRects().length > 0);
  if (!doc.startViewTransition || !document.documentElement.classList.contains('mobile') || reducedMotion() || shown.length === 0 || document.visibilityState === 'hidden') {
    update();
    return;
  }
  for (const [el, name] of shown) {
    el.style.setProperty('view-transition-name', name);
    // A picture has no frosting (the blur is of what is behind it): a card leaves solid, so the
    // chart does not show through it (mobile.css .m-leaving). The dim stays a dim.
    if (name !== 'leave-shade') el.classList.add('m-leaving');
    // Until the browser has its picture (the next frame), the part takes no more presses.
    el.style.pointerEvents = 'none';
  }
  let done = false;
  const run = (): void => {
    if (done) return;
    done = true;
    update();
    for (const [el] of shown) {
      el.style.removeProperty('view-transition-name');
      el.classList.remove('m-leaving');
      el.style.pointerEvents = '';
    }
  };
  try {
    const transition = doc.startViewTransition(run);
    // A transition the browser skips (another one started, a duplicate name) still runs `run`,
    // but rejects its promises: they are caught here, and the names never outlive it.
    transition.ready?.catch(() => undefined);
    transition.updateCallbackDone?.catch(() => undefined);
    const cut = window.setTimeout(() => transition.skipTransition?.(), LEAVE_MAX_MS);
    transition.finished
      .catch(() => undefined)
      .finally(() => {
        window.clearTimeout(cut);
        run();
      });
  } catch {
    run();
  }
}
