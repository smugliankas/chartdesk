import type { DrawingManager } from './DrawingManager';
import { aimPoint, isTap, TOUCH_REACH } from './touchAim';

type Gesture =
  | { kind: 'aim' | 'stroke'; id: number; at: { x: number; y: number } }
  | { kind: 'drag'; id: number; dx: number; dy: number }
  | { kind: 'line'; id: number; dy: number; target: EventTarget }
  | { kind: 'tap'; id: number; start: { x: number; y: number }; t0: number; target: EventTarget | null; plain: boolean; inspect?: boolean };

/**
 * Drawing with a finger on one chart (see touchAim.ts):
 * - a drawing tool on: the tool's point sits above the finger, with the crosshair on it; lifting
 *   the finger is a click there (a line's first point, then its second, and so on); the brush
 *   draws above the finger as it moves;
 * - the cursor: a finger pressed on a selected drawing moves it (or the handle under it, which
 *   keeps its place relative to the finger); a tap selects the drawing under it (with a finger's
 *   reach), elsewhere it is a mouse click there (the chart cancels its touches, so the browser
 *   makes none); anything else moves and pinches the chart as before.
 * Touches are seen first here (capture), and kept from the chart only when they draw or move a drawing.
 */
export function attachTouchDrawing(
  chartEl: HTMLElement,
  drawings: DrawingManager,
  pane: () => { width: number; height: number },
  /** Shows the crosshair where the tool aims (x, y from the chart's top left); null hides it. */
  aim: (p: { x: number; y: number } | null) => void,
  /** False while something else takes the chart's taps (a replay's start bar being picked). */
  enabled: () => boolean = () => true,
  /**
   * Whether a long press's crosshair shows (ui/touchCrosshair.ts): the chart then moves it with
   * the finger, and a tap only takes it away.
   */
  inspecting: () => boolean = () => false,
  /**
   * An alert or trade line near a finger with the cursor (its height, chart pixels), or null.
   * A finger pressed there drags it as the mouse does: the press, moves and lift are sent on as
   * the mouse's, kept on the line's height (the finger needn't cover it).
   */
  lineNear: (x: number, y: number, reach: number) => number | null = () => null,
): void {
  let g: Gesture | null = null;

  const local = (t: Touch) => {
    const r = chartEl.getBoundingClientRect();
    return { x: t.clientX - r.left, y: t.clientY - r.top };
  };
  const find = (list: TouchList, id: number): Touch | null => {
    for (let i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i];
    return null;
  };
  const keep = (e: TouchEvent) => {
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
  };
  /** The mouse events a browser makes of a tap, sent to where the finger pressed. */
  const clickAt = (target: EventTarget, t: Touch): void => {
    const at = { clientX: t.clientX, clientY: t.clientY, screenX: t.screenX, screenY: t.screenY, button: 0, bubbles: true, cancelable: true, composed: true, view: window };
    target.dispatchEvent(new MouseEvent('mousemove', at));
    target.dispatchEvent(new MouseEvent('mousedown', { ...at, buttons: 1 }));
    target.dispatchEvent(new MouseEvent('mouseup', at));
    target.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
  };
  /** A mouse event at a finger, `dy` lower: the alert and trade lines' drags listen for these. */
  const mouse = (type: 'mousedown' | 'mousemove' | 'mouseup', target: EventTarget, t: Touch, dy: number): void => {
    target.dispatchEvent(
      new MouseEvent(type, { clientX: t.clientX, clientY: t.clientY + dy, screenX: t.screenX, screenY: t.screenY + dy, button: 0, buttons: type === 'mouseup' ? 0 : 1, bubbles: true, cancelable: true, composed: true, view: window }),
    );
  };
  const stop = (): void => {
    if (g?.kind === 'line') {
      // A second finger: the line stays where it was dragged to, as a mouse let go.
      document.dispatchEvent(new MouseEvent('mouseup', { button: 0, bubbles: true, view: window }));
      g = null;
      return;
    }
    if (g && g.kind !== 'tap') {
      drawings.touchCancel();
      aim(null);
    }
    g = null;
  };

  chartEl.addEventListener(
    'touchstart',
    (e) => {
      // A second finger: a pinch is the chart's, whatever one finger was doing.
      if (e.touches.length > 1) return stop();
      const t = e.changedTouches[0];
      const p = local(t);
      const tap = { kind: 'tap' as const, id: t.identifier, start: p, t0: performance.now(), target: e.target };
      // Something else takes the chart's taps now: a tap is only sent on as a click.
      if (!enabled()) {
        g = { ...tap, plain: true };
        return;
      }
      // The long press's crosshair: the chart moves it, a tap takes it away (end() sends nothing).
      if (inspecting() && !drawings.aimsWithTouch) {
        g = { ...tap, plain: true, inspect: true };
        return;
      }
      if (drawings.aimsWithTouch) {
        keep(e);
        const at = aimPoint(p, pane());
        if (drawings.strokes) {
          drawings.touchPress(at.x, at.y);
          g = { kind: 'stroke', id: t.identifier, at };
        } else {
          drawings.touchHover(at.x, at.y);
          aim(at);
          g = { kind: 'aim', id: t.identifier, at };
        }
        return;
      }
      const grab = drawings.touchGrab(p.x, p.y, TOUCH_REACH);
      if (grab) {
        keep(e);
        aim(grab);
        g = { kind: 'drag', id: t.identifier, dx: grab.x - p.x, dy: grab.y - p.y };
        return;
      }
      const lineY = lineNear(p.x, p.y, TOUCH_REACH);
      if (lineY !== null) {
        keep(e);
        g = { kind: 'line', id: t.identifier, dy: lineY - p.y, target: e.target ?? chartEl };
        mouse('mousedown', g.target, t, g.dy);
        return;
      }
      g = { ...tap, plain: false };
    },
    { capture: true, passive: false },
  );

  chartEl.addEventListener(
    'touchmove',
    (e) => {
      if (!g) return;
      const t = find(e.changedTouches, g.id);
      if (!t) return;
      const p = local(t);
      if (g.kind === 'tap') return;
      keep(e);
      if (g.kind === 'line') return mouse('mousemove', g.target, t, g.dy);
      if (g.kind === 'drag') {
        const at = { x: p.x + g.dx, y: p.y + g.dy };
        drawings.touchDragTo(at.x, at.y);
        aim(at);
        return;
      }
      g.at = aimPoint(p, pane());
      if (g.kind === 'stroke') drawings.touchStrokeTo(g.at.x, g.at.y);
      else {
        drawings.touchHover(g.at.x, g.at.y);
        aim(g.at);
      }
    },
    { capture: true, passive: false },
  );

  const end = (e: TouchEvent, cancelled: boolean): void => {
    if (!g || !find(e.changedTouches, g.id)) return;
    const now = g;
    g = null;
    if (now.kind === 'tap') {
      const t = find(e.changedTouches, now.id)!;
      const p = local(t);
      if (cancelled || !isTap(now.start, p, performance.now() - now.t0)) return;
      // A long press that put the crosshair up, or the tap that takes it away: nothing more.
      if (inspecting() || now.inspect) {
        if (e.cancelable) e.preventDefault();
        return;
      }
      // The browser makes no mouse click of it (the chart cancels its touches): on a drawing
      // the tap selects it, with a finger's reach; elsewhere it is sent on as a click there
      // (taking the selection away, picking a replay's start bar…).
      if (e.cancelable) e.preventDefault();
      if (!now.plain && drawings.touchTap(p.x, p.y, TOUCH_REACH)) return;
      clickAt(now.target ?? chartEl, t);
      return;
    }
    keep(e);
    if (now.kind === 'line') return mouse('mouseup', now.target, find(e.changedTouches, now.id)!, now.dy);
    if (now.kind === 'stroke') drawings.touchStrokeEnd();
    else if (now.kind === 'drag') drawings.touchDragEnd();
    else if (!cancelled) {
      drawings.touchPress(now.at.x, now.at.y);
      // The next point's preview starts where this one went.
      if (drawings.aimsWithTouch) drawings.touchHover(now.at.x, now.at.y);
    }
    aim(null);
  };
  chartEl.addEventListener('touchend', (e) => end(e, false), { capture: true, passive: false });
  chartEl.addEventListener('touchcancel', (e) => end(e, true), { capture: true, passive: false });
}
