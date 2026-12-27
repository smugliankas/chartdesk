import { t } from '../i18n';
import { ICONS } from '../ui/tools';

export interface SheetOptions {
  title: string;
  content: HTMLElement;
  /**
   * `dock`: over the chart's lower part, just above the tab bar, which stays (the watchlist, the
   * alerts: the chart above stays in sight); `full`: over everything up to the top, the page dimmed.
   */
  size: 'dock' | 'full';
  /** A class for the sheet's own look. */
  className?: string;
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
 * (opening one closes the other). Its content scrolls inside it.
 */
export function openSheet(opts: SheetOptions): Sheet {
  closeSheet();
  const shade = document.createElement('div');
  shade.className = 'm-shade';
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
  head.append(grab, title, x);
  const body = document.createElement('div');
  body.className = 'm-sheet-body';
  body.append(opts.content);
  el.append(head, body);
  if (opts.size === 'full') document.body.append(shade);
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
    shade.remove();
    el.remove();
    opts.onClose?.();
  };
  const sheet: Sheet = { el, close };
  current = { sheet, size: opts.size };

  x.addEventListener('click', close);
  shade.addEventListener('click', close);
  window.addEventListener('keydown', onKey);

  // Swiped down by its top: it follows the finger, and goes once pulled far enough.
  head.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('button')) return;
    const startY = e.clientY;
    let dy = 0;
    head.setPointerCapture(e.pointerId);
    el.classList.add('dragging');
    const move = (ev: PointerEvent): void => {
      dy = Math.max(0, ev.clientY - startY);
      el.style.transform = `translateY(${dy}px)`;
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
