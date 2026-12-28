import { zoomOf } from '../ui/zoom';

/**
 * Lets a small floating thing of the phone shell (the magnet / undo / redo pill) be moved by a
 * finger: press on it and drag. A press that does not move (under DRAG_SLOP) stays a tap on the
 * button under it; once the finger moves further it carries the pill and the tap is dropped.
 * The place is kept as a share of the room around it (`chartdesk:…` key), so it stays sensible
 * when the screen turns or the chart's size changes.
 */

/** How far a finger moves before a press becomes a drag, in CSS pixels. */
export const DRAG_SLOP = 8;

interface Share {
  x: number;
  y: number;
}

export interface Room {
  /** Free room to the left edge, in px of the host. */
  left: number;
  right: number;
  /** Free room between these heights, in px of the host. */
  top: number;
  bottom: number;
}

/** Where an element of size `w`×`h` goes for a share of the room (both kept inside it). */
export function placeIn(room: Room, w: number, h: number, share: Share): { left: number; top: number } {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const freeW = Math.max(0, room.right - room.left - w);
  const freeH = Math.max(0, room.bottom - room.top - h);
  return { left: Math.round(room.left + clamp(share.x) * freeW), top: Math.round(room.top + clamp(share.y) * freeH) };
}

/** The share of the room for an element of size `w`×`h` whose top left is at (left, top). */
export function shareOf(room: Room, w: number, h: number, left: number, top: number): Share {
  const freeW = Math.max(0, room.right - room.left - w);
  const freeH = Math.max(0, room.bottom - room.top - h);
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return { x: freeW ? clamp((left - room.left) / freeW) : 0, y: freeH ? clamp((top - room.top) / freeH) : 0 };
}

export function dragToMove(
  el: HTMLElement,
  host: HTMLElement,
  storageKey: string,
  /** Off: the element keeps its place from CSS (e.g. in the tray on a phone held sideways). */
  movable: () => boolean,
  room: () => Room,
): { apply(): void } {
  let share: Share | null = null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw) share = JSON.parse(raw) as Share;
  } catch {
    share = null;
  }

  const apply = (): void => {
    if (!share || !movable() || !el.offsetWidth) {
      el.classList.remove('moved');
      el.style.left = el.style.top = el.style.right = '';
      return;
    }
    // The room is in page pixels; the element's size and place in its own (ui/zoom.ts).
    const z = zoomOf(el);
    const at = placeIn(room(), el.offsetWidth * z, el.offsetHeight * z, share);
    el.classList.add('moved');
    el.style.left = `${at.left / z}px`;
    el.style.top = `${at.top / z}px`;
    el.style.right = 'auto';
  };

  let dropClick = false;
  el.addEventListener(
    'click',
    (e) => {
      if (!dropClick) return;
      dropClick = false;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );

  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || !movable()) return;
    const start = { x: e.clientX, y: e.clientY };
    const box = el.getBoundingClientRect();
    const hostBox = host.getBoundingClientRect();
    const grab = { x: e.clientX - box.left, y: e.clientY - box.top };
    let dragging = false;
    dropClick = false;

    const move = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return;
      if (!dragging) {
        if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < DRAG_SLOP) return;
        dragging = true;
        el.setPointerCapture(e.pointerId);
        el.classList.add('dragging');
      }
      ev.preventDefault();
      const z = zoomOf(el);
      share = shareOf(room(), el.offsetWidth * z, el.offsetHeight * z, ev.clientX - hostBox.left - grab.x, ev.clientY - hostBox.top - grab.y);
      apply();
    };
    const end = (ev: PointerEvent): void => {
      if (ev.pointerId !== e.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (!dragging) return;
      el.classList.remove('dragging');
      // The click that may follow the lift belongs to the drag, not to the button under it.
      dropClick = true;
      setTimeout(() => (dropClick = false), 400);
      try {
        localStorage.setItem(storageKey, JSON.stringify(share));
      } catch {
        /* ignore */
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });

  // In the next frame: placing it from inside the observer's callback can change the layout
  // other observers watch (WebKit reports a ResizeObserver loop then).
  let queued = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(queued);
    queued = requestAnimationFrame(apply);
  }).observe(host);
  return { apply };
}
