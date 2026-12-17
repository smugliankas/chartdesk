import type { ChartTab, TabsState } from '../app/tabs';
import { TF_LABELS } from '../types';
import { showContextMenu } from './contextMenu';
import { symbolIcon } from '../symbols/icon';
import { ICONS } from './tools';
import { t } from '../i18n';
import { setupWindowFrame } from './windowFrame';

interface Options {
  /** What a tab's tooltip calls its source ("Binance"). */
  sourceName: (providerId: string) => string;
  onSelect: (id: string) => void;
  /** "+": a new tab, with the chart of the active one. */
  onAdd: () => void;
  /** A copy of a tab, next to it. */
  onDuplicate: (id: string) => void;
  onClose: (id: string) => void;
  onCloseOthers: (id: string) => void;
  onMove: (id: string, toIndex: number) => void;
}

/** How far the mouse moves before a press on a tab becomes a drag. */
const DRAG_START_PX = 5;
/** How long a dragged tab takes to glide into its place (style.css .tab.settling). */
const SETTLE_MS = 150;

/**
 * The row of chart tabs above the top bar, like TradingView's: a tab per chart (symbol and
 * timeframe), × to close it (or a middle click), "+" for a new one, drag to put them in order,
 * and a right-click menu. In the desktop app it is also the window's title bar (windowFrame.ts).
 * Returns render(state) to show the tabs as they are.
 */
export function createTabStrip(host: HTMLElement, o: Options): (state: TabsState) => void {
  const strip = document.createElement('nav');
  strip.id = 'tabStrip';
  strip.setAttribute('role', 'tablist');
  strip.setAttribute('aria-label', t('watchlist.charts'));
  const list = document.createElement('div');
  list.className = 'tab-list';
  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'tab-add';
  add.innerHTML = ICONS.add;
  add.setAttribute('aria-label', t('watchlist.newTab'));
  add.addEventListener('click', () => o.onAdd());
  strip.append(list, add);
  setupWindowFrame(strip);
  // More tabs than fit scroll sideways; a mouse wheel's up and down scrolls them too.
  list.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || list.scrollWidth <= list.clientWidth) return;
      list.scrollLeft += e.deltaY;
      e.preventDefault();
    },
    { passive: false },
  );
  host.prepend(strip);

  let current: TabsState | null = null;
  /** A drag just ended: the click that follows it is not a pick. */
  let dragClick = false;

  const tabEl = (tab: ChartTab, state: TabsState, index: number): HTMLElement => {
    const el = document.createElement('div');
    el.className = 'tab' + (tab.id === state.active ? ' active' : '');
    el.dataset.id = tab.id;
    el.setAttribute('role', 'tab');
    el.setAttribute('aria-selected', String(tab.id === state.active));
    el.tabIndex = tab.id === state.active ? 0 : -1;
    const tf = TF_LABELS[tab.timeframe];
    el.setAttribute('aria-label', `${tab.symbol || t('watchlist.noSymbol')} · ${tf} · ${o.sourceName(tab.provider)}`);

    const name = document.createElement('span');
    name.className = 'tab-symbol';
    name.textContent = tab.symbol || t('watchlist.newChart');
    const time = document.createElement('span');
    time.className = 'tab-tf';
    time.textContent = tf;
    el.append(...(tab.symbol ? [symbolIcon(tab.symbol, tab.provider)] : []), name, time);

    if (state.tabs.length > 1) {
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'tab-close';
      close.innerHTML = ICONS.close;
      close.setAttribute('aria-label', t('watchlist.closeTab'));
      close.addEventListener('pointerdown', (e) => e.stopPropagation());
      close.addEventListener('click', (e) => {
        e.stopPropagation();
        o.onClose(tab.id);
      });
      el.append(close);
    }

    el.addEventListener('click', () => {
      if (dragClick) return;
      if (tab.id !== current?.active) o.onSelect(tab.id);
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (tab.id !== current?.active) o.onSelect(tab.id);
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const tabs = [...list.querySelectorAll<HTMLElement>('.tab')];
        const next = tabs[(index + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
        next?.focus();
      }
    });
    // A middle click closes it, as in a browser.
    el.addEventListener('mousedown', (e) => {
      if (e.button === 1) e.preventDefault(); // no scrolling mode
    });
    el.addEventListener('auxclick', (e) => {
      if (e.button === 1 && state.tabs.length > 1) o.onClose(tab.id);
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const many = (current?.tabs.length ?? 1) > 1;
      showContextMenu(e.clientX, e.clientY, [
        { label: t('watchlist.duplicateTab'), action: () => o.onDuplicate(tab.id) },
        { label: t('watchlist.closeTab'), disabled: !many, action: () => o.onClose(tab.id) },
        { label: t('watchlist.closeOthers'), disabled: !many, action: () => o.onCloseOthers(tab.id) },
      ]);
    });
    el.addEventListener('pointerdown', (e) => startDrag(e, el, tab.id));
    return el;
  };

  /**
   * Drags a tab along the row, as in a browser: the tab follows the mouse (kept inside the row),
   * the others slide aside as it passes their middle, and on release it glides into its place.
   * Only transforms move during the drag; the order is changed once, at the end.
   */
  function startDrag(down: PointerEvent, el: HTMLElement, id: string): void {
    if (down.button !== 0) return;
    const startX = down.clientX;
    let dragging = false;
    let tabs: HTMLElement[] = [];
    let rects: DOMRect[] = [];
    let from = 0;
    let to = 0;
    let slot = 0;
    let minDx = 0;
    let maxDx = 0;

    const begin = () => {
      dragging = true;
      tabs = [...list.querySelectorAll<HTMLElement>('.tab')];
      rects = tabs.map((t) => t.getBoundingClientRect());
      from = to = tabs.indexOf(el);
      // How far a tab moves to make room: the dragged tab's width and the gap after it.
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      slot = rects[from].width + gap;
      minDx = rects[0].left - rects[from].left;
      maxDx = rects[rects.length - 1].right - rects[from].right;
      strip.classList.add('dragging');
      el.classList.add('moving');
    };

    const onMove = (e: PointerEvent) => {
      if (!dragging) {
        if (Math.abs(e.clientX - startX) < DRAG_START_PX) return;
        begin();
      }
      e.preventDefault();
      const dx = Math.min(maxDx, Math.max(minDx, e.clientX - startX));
      el.style.transform = `translateX(${dx}px)`;
      // A tab the dragged one covers half of moves one slot toward where the dragged one began.
      const left = rects[from].left + dx;
      const right = rects[from].right + dx;
      to = from;
      tabs.forEach((t, i) => {
        if (i === from) return;
        const theirs = rects[i].left + rects[i].width / 2;
        let shift = 0;
        if (i < from && left < theirs) shift = slot;
        else if (i > from && right > theirs) shift = -slot;
        if (shift > 0) to = Math.min(to, i);
        if (shift < 0) to = Math.max(to, i);
        t.style.transform = shift ? `translateX(${shift}px)` : '';
      });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      if (!dragging) return;
      dragClick = true;
      setTimeout(() => (dragClick = false), 0);
      // Glide into the place it will have, then put it there for real.
      const left = to > from ? rects[to].right - rects[from].width : rects[to].left;
      el.classList.add('settling');
      el.style.transform = `translateX(${left - rects[from].left}px)`;
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        strip.classList.remove('dragging');
        for (const t of tabs) t.style.transform = '';
        el.classList.remove('moving', 'settling');
        if (to !== from) o.onMove(id, to);
      };
      el.addEventListener('transitionend', (e) => e.propertyName === 'transform' && finish());
      // No transition when nothing has to move, or with reduced motion.
      setTimeout(finish, SETTLE_MS + 50);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  return (state) => {
    current = state;
    list.replaceChildren(...state.tabs.map((t, i) => tabEl(t, state, i)));
    // The active tab in view when there are more than fit.
    list.querySelector<HTMLElement>('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
}
