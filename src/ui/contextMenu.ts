import { zoomOf } from './zoom';
import { leave } from './motion';
import { outsideTapOnlyCloses, pressLayer, type PressLayer } from './pressLayer';

export interface MenuItem {
  label: string;
  /** Shown on the right, e.g. "⌘D" (left out on a touch screen). */
  shortcut?: string;
  /** Shown on the right instead of a shortcut: the setting's value ("Binance", "One chart"). */
  value?: string;
  danger?: boolean;
  disabled?: boolean;
  /** SVG markup shown before the label. */
  icon?: string;
  /** Highlighted as the current choice. */
  checked?: boolean;
  action: () => void;
  /**
   * A star at the row's end (the tool menus' favorites): a click on it turns it on or off and
   * leaves the menu open; the item itself still does `action`.
   */
  star?: MenuStar;
}

export interface MenuStar {
  on: boolean;
  /** The star's aria-label and tip while off and while on. */
  labels: { add: string; remove: string };
  toggle(on: boolean): void;
}

const STAR_PATH = 'M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z';
/** The favorites star (the same as the symbol search's), filled while on. */
export const starIcon = (on: boolean, size = 16): string =>
  `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="${STAR_PATH}"/></svg>`;

function starButton(star: MenuStar): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = 'context-star';
  let on = star.on;
  const show = () => {
    b.classList.toggle('on', on);
    b.innerHTML = starIcon(on);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? star.labels.remove : star.labels.add);
    b.dataset.tip = on ? star.labels.remove : star.labels.add;
  };
  show();
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    on = !on;
    show();
    star.toggle(on);
  });
  return b;
}

/** A small title over the items that follow (not clickable). */
export interface MenuHeading {
  heading: string;
}

/** `null` draws a separator. */
export type MenuEntry = MenuItem | MenuHeading | null;

let menu: HTMLDivElement | null = null;
let backdrop: PressLayer | null = null;
let onClose: (() => void) | null = null;
/** The button the open menu came from, if it said (MenuOptions.opener). */
let opener: Element | null = null;
/** The last press that closed a menu (outside it): the menu's button, where, and when. */
let closedByPress: { opener: Element | null; target: EventTarget | null; at: number } | null = null;

/**
 * Whether a press on `el` just closed a menu. A button that opens a menu checks this on its
 * click: the press on it already closed its menu, and the click must not open it again.
 */
export function menuJustClosedBy(el: Element): boolean {
  const press = closedByPress;
  closedByPress = null; // one click answers for one press
  return !!press && press.opener === el && performance.now() - press.at < 600 && el.contains(press.target as Node);
}

function close(): void {
  // On a phone its picture slides away (ui/motion.ts); the menu itself is gone at once.
  const leaving = menu;
  if (leaving) leave([[leaving, 'leave-card']], () => leaving.remove());
  menu = null;
  // A press on the layer keeps it until that press is over (pressLayer.ts).
  backdrop?.remove();
  backdrop = null;
  const fn = onClose;
  onClose = null;
  fn?.();
}

// One set of listeners for every menu: any click elsewhere, Esc, scrolling or resizing closes it.
let listening = false;
function listen(): void {
  if (listening) return;
  listening = true;
  // pointerdown, caught on the way down: a click anywhere else closes the menu even where the
  // page cancels the press (the chart does, and Safari/WebKit then sends no mousedown at all).
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (menu && !backdrop?.el.contains(e.target as Node) && !menu.contains(e.target as Node)) {
        closedByPress = { opener, target: e.target, at: performance.now() };
        close();
      }
    },
    true,
  );
  // Esc closes the menu and nothing else (not the search under it, not full screen): caught
  // before anything below gets it.
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !menu) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      close();
    },
    true,
  );
  window.addEventListener('blur', () => close());
  window.addEventListener('resize', () => close());
  // Capture: the chart keeps a wheel over its price scale to itself (priceWheel.ts).
  document.addEventListener('wheel', () => close(), { capture: true, passive: true });
}

interface MenuOptions {
  /**
   * For a menu opened over another popup (e.g. the symbol search): a click outside only closes
   * the menu and does nothing else, so the popup under it stays open and nothing under the
   * mouse is clicked. Always so on a touch screen and in the phone shell (pressLayer.ts).
   */
  layered?: boolean;
  /** The button that opened the menu: a press on it closes the menu (see menuJustClosedBy). */
  opener?: Element;
  /** A class for the menu's own look (the phone shell's timeframes and speeds: `grid-menu`). */
  className?: string;
}

/** Opens a right-click menu at the given screen position. */
export function showContextMenu(clientX: number, clientY: number, entries: MenuEntry[], closed?: () => void, options: MenuOptions = {}): void {
  listen();
  close();
  onClose = closed ?? null;
  opener = options.opener ?? null;
  if (options.layered || outsideTapOnlyCloses()) {
    // A see-through layer over the page takes the press, which closes the menu and lands
    // nowhere else; cancelling it keeps the focus where it is (the search box stays focused,
    // so its window stays open).
    backdrop = pressLayer('context-backdrop', () => close());
  }
  menu = document.createElement('div');
  menu.className = 'context-menu' + (options.className ? ` ${options.className}` : '');
  menu.setAttribute('role', 'menu');
  // Clicking an item leaves the focus where it was (e.g. in a search box whose list stays open).
  menu.addEventListener('mousedown', (e) => e.preventDefault());

  for (const entry of entries) {
    if (!entry) {
      menu.append(Object.assign(document.createElement('div'), { className: 'context-sep' }));
      continue;
    }
    if ('heading' in entry) {
      menu.append(Object.assign(document.createElement('div'), { className: 'context-heading', textContent: entry.heading }));
      continue;
    }
    const item = document.createElement('button');
    item.className = 'context-item' + (entry.danger ? ' danger' : '') + (entry.checked ? ' checked' : '');
    item.setAttribute('role', 'menuitem');
    item.disabled = !!entry.disabled;
    const label = document.createElement('span');
    label.className = 'context-label';
    label.textContent = entry.label;
    if (entry.icon) {
      const icon = document.createElement('span');
      icon.className = 'context-icon';
      icon.innerHTML = entry.icon; // our own SVG markup, never user input
      item.append(icon);
    }
    item.append(label);
    if (entry.shortcut || entry.value) {
      const key = document.createElement('span');
      key.className = 'context-shortcut' + (entry.value ? ' context-value' : '');
      key.textContent = entry.value ?? entry.shortcut ?? '';
      item.append(key);
    }
    item.addEventListener('click', () => {
      close();
      entry.action();
    });
    if (entry.star) {
      const row = document.createElement('div');
      row.className = 'context-row';
      row.append(item, starButton(entry.star));
      menu.append(row);
    } else menu.append(item);
  }

  document.body.append(menu);
  // Keep it on screen. Measured in page pixels; placed in its own, which a touch screen's larger
  // UI zooms (ui/zoom.ts).
  const r = menu.getBoundingClientRect();
  const x = Math.max(6, Math.min(clientX, window.innerWidth - r.width - 6));
  const y = clientY + r.height > window.innerHeight - 6 ? Math.max(6, clientY - r.height) : clientY;
  const z = zoomOf(menu);
  menu.style.left = `${x / z}px`;
  menu.style.top = `${y / z}px`;
}
