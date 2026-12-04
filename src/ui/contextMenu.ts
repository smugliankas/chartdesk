export interface MenuItem {
  label: string;
  /** Shown on the right, e.g. "⌘D". */
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  /** SVG markup shown before the label. */
  icon?: string;
  /** Highlighted as the current choice. */
  checked?: boolean;
  action: () => void;
}

/** A small title over the items that follow (not clickable). */
export interface MenuHeading {
  heading: string;
}

/** `null` draws a separator. */
export type MenuEntry = MenuItem | MenuHeading | null;

let menu: HTMLDivElement | null = null;
let backdrop: HTMLDivElement | null = null;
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

function close(keepBackdrop = false): void {
  menu?.remove();
  menu = null;
  if (!keepBackdrop) backdrop?.remove();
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
      if (menu && e.target !== backdrop && !menu.contains(e.target as Node)) {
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
  document.addEventListener('wheel', () => close(), { passive: true });
}

interface MenuOptions {
  /**
   * For a menu opened over another popup (e.g. the symbol search): a click outside only closes
   * the menu and does nothing else, so the popup under it stays open and nothing under the
   * mouse is clicked.
   */
  layered?: boolean;
  /** The button that opened the menu: a press on it closes the menu (see menuJustClosedBy). */
  opener?: Element;
}

/** Opens a right-click menu at the given screen position. */
export function showContextMenu(clientX: number, clientY: number, entries: MenuEntry[], closed?: () => void, options: MenuOptions = {}): void {
  listen();
  close();
  onClose = closed ?? null;
  opener = options.opener ?? null;
  if (options.layered) {
    // A see-through layer over the page takes the click; cancelling its mousedown keeps the
    // focus where it is (the search box stays focused, so its window stays open).
    backdrop = document.createElement('div');
    backdrop.className = 'context-backdrop';
    backdrop.addEventListener('mousedown', (e) => e.preventDefault());
    const layer = backdrop;
    layer.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      close(true);
      // The layer stays until the press is over, so the rest of this click lands on it too.
      const done = () => setTimeout(() => layer.remove(), 0);
      window.addEventListener('pointerup', done, { once: true });
      window.addEventListener('pointercancel', done, { once: true });
    });
    backdrop.addEventListener('contextmenu', (e) => e.preventDefault());
    document.body.append(backdrop);
  }
  menu = document.createElement('div');
  menu.className = 'context-menu';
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
    if (entry.shortcut) {
      const key = document.createElement('span');
      key.className = 'context-shortcut';
      key.textContent = entry.shortcut;
      item.append(key);
    }
    item.addEventListener('click', () => {
      close();
      entry.action();
    });
    menu.append(item);
  }

  document.body.append(menu);
  // Keep it on screen.
  const r = menu.getBoundingClientRect();
  const x = Math.min(clientX, window.innerWidth - r.width - 6);
  const y = clientY + r.height > window.innerHeight - 6 ? Math.max(6, clientY - r.height) : clientY;
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
}
