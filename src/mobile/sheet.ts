import { leave } from '../ui/motion';
import { t } from '../i18n';
import { zoomOf } from '../ui/zoom';
import { pressLayer } from '../ui/pressLayer';
import { ICONS } from '../ui/tools';

export interface SheetOptions {
  title: string;
  content: HTMLElement;
  /**
   * `dock`: over the chart's lower part, just above the tab bar, which stays (the watchlist, the
   * alerts: the chart above stays in sight); `full`: over everything up to the top, the page dimmed;
   * `fit`: from the screen's bottom, as tall as its content (More), the page dimmed.
   */
  size: 'dock' | 'full' | 'fit';
  /** A class for the sheet's own look. */
  className?: string;
  /** In place of the title and ×: a head of its own (Markets: its search field and ×); `title` names the sheet. */
  head?: HTMLElement;
  /** A dock sheet that dims the chart behind it (Markets, which is tall). */
  dim?: boolean;
  /** Called once it has closed, however (its ×, a swipe down, Esc, another sheet opening). */
  onClose?: () => void;
}

export interface Sheet {
  readonly el: HTMLElement;
  close(): void;
}

/** A swipe down by this much (px) on the sheet's top closes it. */
const SWIPE_CLOSE = 80;

let current: { sheet: Sheet; size: SheetOptions['size'] } | null = null;

/** The sheet open now, if any, and its size. */
export function openSheetSize(): SheetOptions['size'] | null {
  return current?.size ?? null;
}

/** Closes whatever sheet is open. */
export function closeSheet(): void {
  current?.sheet.close();
}

/**
 * A sheet from the bottom of the phone shell, with a handle, a title and ×: one at a time
 * (opening one closes the other). Its content scrolls inside it. A press outside it only closes it.
 */
export function openSheet(opts: SheetOptions): Sheet {
  closeSheet();
  const el = document.createElement('section');
  el.className = `m-sheet ${opts.size}` + (opts.className ? ` ${opts.className}` : '');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', opts.title);
  const head = document.createElement('header');
  head.className = 'm-sheet-head';
  const grab = document.createElement('div');
  grab.className = 'm-grab';
  const title = document.createElement('h2');
  title.textContent = opts.title;
  const x = document.createElement('button');
  x.type = 'button';
  x.className = 'm-sheet-close';
  x.innerHTML = ICONS.close;
  x.setAttribute('aria-label', t('page.closeSheet'));
  if (opts.head) head.append(grab, opts.head);
  else head.append(grab, title, x);
  const body = document.createElement('div');
  body.className = 'm-sheet-body';
  body.append(opts.content);
  el.append(head, body);
  // A press outside only closes it, and goes no further (ui/pressLayer.ts): for a dock sheet the
  // layer is clear and leaves the tab bar out (its tabs switch sheets); for a full one it dims the page.
  const shade = pressLayer(`m-shade ${opts.size === 'dock' ? 'dock' : 'full'}${opts.dim ? ' dim' : ''}`, () => close());
  document.body.append(el);

  let closed = false;
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && !document.querySelector('.context-menu, dialog[open]')) close();
  };
  const close = (): void => {
    if (closed) return;
    closed = true;
    if (current?.sheet === sheet) current = null;
    window.removeEventListener('keydown', onKey);
    // A view lent to the sheet goes home in onClose, before the browser takes the picture that
    // slides away: a copy of it stays in the card meanwhile, so the picture is not an empty card.
    const copy = opts.content.cloneNode(true);
    // The card slides down and the dim fades (ui/motion.ts); both are gone from the page at once.
    leave(
      [
        [el, 'leave-sheet'],
        [opts.size === 'dock' && !opts.dim ? null : shade.el, 'leave-shade'],
      ],
      () => {
        // A shade kept until the press on it is over (pressLayer.ts) stays clear meanwhile.
        shade.el.classList.add('leaving');
        shade.remove();
        el.remove();
      },
    );
    opts.onClose?.();
    if (el.isConnected && !body.contains(opts.content)) body.append(copy);
  };
  const sheet: Sheet = { el, close };
  current = { sheet, size: opts.size };

  x.addEventListener('click', close);
  window.addEventListener('keydown', onKey);

  // Swiped down by its top: it follows the finger, and goes once pulled far enough.
  head.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button')) return;
    const startY = e.clientY;
    // The finger's distance in the sheet's own pixels (a tablet's larger UI zooms it: ui/zoom.ts).
    const z = zoomOf(el);
    let dy = 0;
    head.setPointerCapture(e.pointerId);
    el.classList.add('dragging');
    const move = (ev: PointerEvent): void => {
      dy = Math.max(0, ev.clientY - startY);
      el.style.transform = `translateY(${dy / z}px)`;
    };
    const up = (): void => {
      head.removeEventListener('pointermove', move);
      head.removeEventListener('pointerup', up);
      head.removeEventListener('pointercancel', up);
      el.classList.remove('dragging');
      if (dy > SWIPE_CLOSE) close();
      else el.style.transform = '';
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', up);
    head.addEventListener('pointercancel', up);
  });
  return sheet;
}
