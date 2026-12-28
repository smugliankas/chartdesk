/**
 * The page itself never zooms: zooming is only ever the chart's own (maintainer, 2026-12-28: on
 * an iPad and an iPhone a pinch on the bars, or between two charts of a split layout, zoomed the
 * whole page). A pinch on a chart still zooms that chart (the chart library's own touch pinch),
 * as ⌘/Ctrl + wheel does on a desktop (chart/smoothMotion.ts). Larger text is the text-size
 * setting's (Settings → Appearance).
 *
 * - iOS ignores the viewport's `user-scalable=no`; its page pinch comes as `gesture…` events,
 *   whose default is the zoom: stopped here outside the charts (Safari on a Mac sends them for a
 *   trackpad pinch too). Not on a chart: stopping them there stops iOS's touch moves too, and so
 *   the chart's own pinch (seen in the iOS Simulator); the chart library keeps the page still
 *   there itself, by its touch events.
 * - Double-tap zoom and the pinch of other browsers: `touch-action: pan-x pan-y` (style.css) and
 *   the viewport meta in index.html.
 * - ⌘/Ctrl + wheel (a trackpad pinch in Chromium) outside a chart: the browser's page zoom,
 *   stopped once the chart's own wheel handling has had it (this listener is the window's, last).
 */

/** Events whose default action is the page's zoom. */
export const ZOOM_GESTURES = ['gesturestart', 'gesturechange', 'gestureend'] as const;

/** Stops the page's own zoom for good. */
export function lockPageZoom(target: Window = window): void {
  const stop = (e: Event) => {
    if (!onChart(e.target)) e.preventDefault();
  };
  for (const type of ZOOM_GESTURES) target.addEventListener(type, stop, { passive: false });
  target.addEventListener(
    'wheel',
    (e) => {
      if ((e as WheelEvent).ctrlKey) e.preventDefault();
    },
    { passive: false },
  );
}

/** Whether an event's target is in a chart (whose own pinch the chart library handles). */
function onChart(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('.chart') !== null;
}
