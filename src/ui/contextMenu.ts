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
let onClose: (() => void) | null = null;

function close(): void {
  menu?.remove();
  menu = null;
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
      if (menu && !menu.contains(e.target as Node)) close();
    },
    true,
  );
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
  window.addEventListener('blur', close);
  window.addEventListener('resize', close);
  document.addEventListener('wheel', close, { passive: true });
}

/** Opens a right-click menu at the given screen position. */
export function showContextMenu(clientX: number, clientY: number, entries: MenuEntry[], closed?: () => void): void {
  listen();
  close();
  onClose = closed ?? null;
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
