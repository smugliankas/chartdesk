/**
 * Drawing with a finger, like TradingView's app: while a drawing tool is on, its point (and the
 * crosshair) sits a little above the finger, so the finger never covers where the point goes;
 * lifting the finger places it there. These are the numbers and the pure math of it
 * (touchDrawing.ts does the touches).
 */

/** How far above the finger a drawing tool aims, in CSS pixels. */
export const AIM_ABOVE = 56;
/** How far from a selected drawing's handle or line a finger may press to take hold of it. */
export const TOUCH_REACH = 18;
/** A finger moving less than this (px) and lifted soon is a tap. */
export const TAP_SLOP = 10;
/** A press longer than this (ms) is not a tap. */
export const TAP_MS = 500;

/** Where a drawing tool aims for a finger at (x, y), kept on the chart's pane. */
export function aimPoint(finger: { x: number; y: number }, pane: { width: number; height: number }): { x: number; y: number } {
  return {
    x: Math.min(Math.max(finger.x, 0), Math.max(0, pane.width - 1)),
    y: Math.min(Math.max(finger.y - AIM_ABOVE, 0), Math.max(0, pane.height - 1)),
  };
}

/** Whether a touch from `start` to `end`, `ms` long, is a tap (not a drag or a long press). */
export function isTap(start: { x: number; y: number }, end: { x: number; y: number }, ms: number): boolean {
  return Math.hypot(end.x - start.x, end.y - start.y) < TAP_SLOP && ms < TAP_MS;
}
