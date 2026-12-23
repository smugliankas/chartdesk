import { getProvider, type DataProvider, type Quote, type SymbolInfo } from '../providers';
import { showContextMenu, type MenuEntry } from './contextMenu';
import { attachSymbolSearch } from './symbolSearch';
import { symbolIcon } from '../symbols/icon';
import {
  addTo,
  blockEnd,
  cleanEntries,
  isSection,
  itemsOf,
  moveBlock,
  newSectionId,
  removeSection,
  sectionSlot,
  type WatchEntry,
  type WatchItem,
} from './watchlistModel';
import { t } from '../i18n';

export type { WatchItem } from './watchlistModel';

interface Saved {
  items: WatchEntry[];
  /** The "Default" group (symbols in no section) is folded. */
  defaultCollapsed?: boolean;
}

interface Options {
  /** Data source of the default list (for a first visit). */
  providerId: string;
  /** Data source for a typed symbol that isn't in the search results: the chart's, when it can list prices. */
  addProvider: () => DataProvider;
  /** Symbol search for the add box (across sources; each result names its source). */
  search: (query: string, partial: (items: SymbolInfo[]) => void) => Promise<SymbolInfo[]> | null;
  /** The symbol on the chart, to highlight its row. */
  current: () => WatchItem;
  /** Switches the chart to a symbol. */
  onSelect: (item: WatchItem) => void;
}

const KEY = 'chartdesk:watchlist';
const DEFAULT_SYMBOLS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'];
/** How far the mouse must move with the button down before a row starts to move. */
const DRAG_START_PX = 4;

const CHEVRON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
const ADD_SECTION =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h10M4 12h10M4 18h7M18 14v8M14 18h8"/></svg>';

function load(providerId: string): Saved {
  const fallback: Saved = { items: DEFAULT_SYMBOLS.map((symbol) => ({ providerId, symbol })) };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<Saved>;
    const items = cleanEntries(saved.items);
    return items ? { items, defaultCollapsed: saved.defaultCollapsed === true } : fallback;
  } catch {
    return fallback;
  }
}

/**
 * The market's own decimals when known (from the tick size), otherwise fixed decimals by
 * size, so prices don't jump around as trailing zeros come and go.
 */
function formatQuotePrice(p: number, decimals?: number): string {
  if (decimals !== undefined) return p.toFixed(decimals);
  if (p >= 1000) return p.toFixed(2);
  if (p >= 1) return p.toFixed(4);
  if (p >= 0.01) return p.toFixed(5);
  return p.toFixed(8);
}

/**
 * Watchlist view for the right panel: live prices of a list of symbols, in sections if wanted.
 * Click a row to open it on the chart; drag a row (or a section's header) to move it.
 */
export function createWatchlist({ providerId, addProvider, search, current, onSelect }: Options): {
  element: HTMLElement;
  show: () => void;
  hide: () => void;
  sync: () => void;
  /** The group a symbol is in ("Default" for none), or null when it isn't in the watchlist. */
  groupOf: (item: WatchItem) => string | null;
  /** Adds a symbol, asking for its section with a menu at (x, y) when there are sections. */
  promptAdd: (item: WatchItem, x: number, y: number, added?: () => void) => void;
  /** The symbols in the watchlist, in its order. */
  items: () => WatchItem[];
  /** Takes a symbol out of the watchlist. */
  remove: (item: WatchItem) => void;
} {
  const state = load(providerId);
  /** Quotes and rows by "provider:symbol": the same symbol can come from two sources. */
  const quotes = new Map<string, Quote>();
  const keyOf = (providerId: string, symbol: string) => `${providerId}:${symbol}`;
  let stopQuotes: (() => void)[] = [];
  let visible = false;
  /** A section whose name is being typed right after it was added. */
  let renameNext: string | null = null;

  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* ignore */
    }
  };

  const panel = document.createElement('section');
  panel.className = 'panel-view';
  panel.id = 'watchlist';
  panel.innerHTML = `
    <div class="wl-header">
      <div class="wl-title">
        <h3>${t('watchlist.watchlist')}</h3>
        <button type="button" class="icon wl-add-section" title="${t('watchlist.addSection')}">${ADD_SECTION}</button>
      </div>
      <div class="symbol-box wl-add"><input type="text" spellcheck="false" autocomplete="off" placeholder="${t('watchlist.addSymbol')}" /></div>
    </div>
    <div class="wl-columns"><span>${t('watchlist.symbol')}</span><span>${t('watchlist.last')}</span><span>${t('watchlist.change24h')}</span></div>
    <div class="wl-rows"></div>`;

  const rowsEl = panel.querySelector<HTMLDivElement>('.wl-rows')!;
  const addInput = panel.querySelector<HTMLInputElement>('.wl-add input')!;

  panel.querySelector('.wl-add-section')!.addEventListener('click', () => {
    const id = newSectionId();
    state.items.push({ section: t('watchlist.newSection'), id });
    renameNext = id;
    save();
    render();
    rowsEl.scrollTop = rowsEl.scrollHeight;
  });

  attachSymbolSearch(addInput, {
    search,
    onPick: (symbol, item) => {
      addInput.value = '';
      const pid = item?.providerId ?? addProvider().id;
      const r = addInput.getBoundingClientRect();
      // After this event: a pick made with the mouse happens on mousedown, and that same
      // mousedown reaching the page would close the section menu the moment it opens.
      setTimeout(() => promptAdd({ providerId: pid, symbol: symbol.toUpperCase() }, r.left, r.bottom + 4), 0);
    },
  });

  /** The group a symbol is in ("Default" for none), or null when it isn't in the list. */
  function groupOf(item: WatchItem): string | null {
    let group = 'Default';
    for (const e of state.items) {
      if (isSection(e)) group = e.section;
      else if (e.providerId === item.providerId && e.symbol === item.symbol) return group;
    }
    return null;
  }

  /**
   * Adds a symbol. With sections, a menu at (x, y) asks where it goes: Default or a section.
   * `added` runs once it is in.
   */
  function promptAdd(item: WatchItem, x: number, y: number, added?: () => void): void {
    if (groupOf(item) !== null) return;
    const add = (sectionId: string | null) => {
      state.items = addTo(state.items, item, sectionId);
      save();
      restartQuotes();
      render();
      added?.();
    };
    const sections = state.items.filter(isSection);
    if (sections.length === 0) {
      add(null);
      return;
    }
    const entries: MenuEntry[] = [
      { heading: t('watchlist.addTo', { symbol: item.symbol }) },
      { label: t('watchlist.defaultGroup'), action: () => add(null) },
      ...sections.map((sec) => ({ label: sec.section, action: () => add(sec.id) })),
    ];
    showContextMenu(x, y, entries, undefined, { layered: true });
  }

  const rowEls = new Map<string, { row: HTMLElement; price: HTMLElement; change: HTMLElement }>();
  /** Rows on screen, each with the index of its entry (collapsed sections hide theirs). */
  let shown: { el: HTMLElement; index: number }[] = [];

  function setEntries(items: WatchEntry[]): void {
    state.items = items;
    save();
    render();
  }

  function sectionRow(index: number): HTMLElement {
    const sec = state.items[index];
    if (!isSection(sec)) throw new Error('not a section');
    const row = document.createElement('div');
    row.className = 'wl-section' + (sec.collapsed ? ' collapsed' : '');

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'wl-chevron';
    toggle.title = t(sec.collapsed ? 'watchlist.showSymbols' : 'watchlist.hideSymbols');
    toggle.innerHTML = CHEVRON;
    const flip = () => {
      sec.collapsed = !sec.collapsed;
      save();
      render();
    };
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      flip();
    });

    const name = document.createElement('span');
    name.className = 'wl-section-name';
    name.textContent = sec.section;
    name.title = t('watchlist.rename');
    name.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      rename(name, sec.id);
    });

    const count = document.createElement('span');
    count.className = 'wl-section-count';
    const n = blockEnd(state.items, index) - index - 1;
    count.textContent = String(n);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'wl-remove';
    remove.title = t('watchlist.removeSection');
    remove.textContent = '×';
    remove.addEventListener('click', (e) => {
      e.stopPropagation();
      setEntries(removeSection(state.items, sec.id));
    });

    row.append(toggle, name, count, remove);
    row.addEventListener('click', () => {
      if (!consumeDragClick()) flip();
    });
    return row;
  }

  /** Header of the "Default" group: folds like a section, but can't be renamed, moved or removed. */
  function defaultRow(count: number): HTMLElement {
    const row = document.createElement('div');
    row.className = 'wl-section wl-default' + (state.defaultCollapsed ? ' collapsed' : '');
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'wl-chevron';
    toggle.title = t(state.defaultCollapsed ? 'watchlist.showSymbols' : 'watchlist.hideSymbols');
    toggle.innerHTML = CHEVRON;
    const name = document.createElement('span');
    name.className = 'wl-section-name';
    name.textContent = t('watchlist.defaultGroup');
    const n = document.createElement('span');
    n.className = 'wl-section-count';
    n.textContent = String(count);
    row.append(toggle, name, n);
    row.addEventListener('click', () => {
      state.defaultCollapsed = !state.defaultCollapsed;
      save();
      render();
    });
    return row;
  }

  /** Types a section's name in place: Enter or leaving the box keeps it, Esc goes back. */
  function rename(nameEl: HTMLElement, id: string): void {
    const sec = state.items.find((e) => isSection(e) && e.id === id);
    if (!sec || !isSection(sec)) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'wl-section-input';
    input.value = sec.section;
    input.spellcheck = false;
    let done = false;
    const finish = (keep: boolean) => {
      if (done) return;
      done = true;
      const v = input.value.trim();
      if (keep && v) sec.section = v;
      save();
      render();
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') finish(true);
      if (e.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', () => finish(true));
    input.addEventListener('click', (e) => e.stopPropagation());
    input.addEventListener('pointerdown', (e) => e.stopPropagation());
    nameEl.replaceWith(input);
    input.focus();
    input.select();
  }

  function itemRow(item: WatchItem): HTMLElement {
    const cur = current();
    const row = document.createElement('div');
    row.className = 'wl-row' + (item.providerId === cur.providerId && item.symbol === cur.symbol ? ' current' : '');
    row.addEventListener('click', () => {
      if (!consumeDragClick()) onSelect(item);
    });

    const label = document.createElement('span');
    label.className = 'wl-label';
    const name = document.createElement('span');
    name.className = 'wl-symbol';
    label.append(symbolIcon(item.symbol, item.providerId), name);
    const code = document.createElement('span');
    code.textContent = item.symbol;
    name.append(code);
    const source = getProvider(item.providerId);
    if (item.providerId !== providerId) {
      // Symbols from another source carry a small line with its name.
      const tag = document.createElement('small');
      tag.className = 'wl-source';
      tag.textContent = source.name.replace(/\s*\(.*\)$/, '');
      name.append(tag);
    }
    const price = document.createElement('span');
    price.className = 'wl-price';
    const change = document.createElement('span');
    change.className = 'wl-change';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'wl-remove';
    remove.title = t('watchlist.removeSymbol');
    remove.textContent = '×';
    remove.addEventListener('click', (e) => {
      e.stopPropagation();
      state.items = state.items.filter((i) => i !== item);
      save();
      restartQuotes();
      render();
    });

    row.append(label, price, change, remove);
    const key = keyOf(item.providerId, item.symbol);
    rowEls.set(key, { row, price, change });
    const q = quotes.get(key);
    if (q) showQuote(key, q, false);
    return row;
  }

  function render(): void {
    rowsEl.replaceChildren();
    rowEls.clear();
    shown = [];
    let hiding = false;
    // Symbols in no section form the "Default" group, shown with its own header once there are
    // sections; the header goes away when the group is empty.
    const firstSection = state.items.findIndex(isSection);
    if (firstSection > 0) {
      rowsEl.append(defaultRow(firstSection));
      hiding = state.defaultCollapsed === true;
    }
    state.items.forEach((entry, index) => {
      if (isSection(entry)) {
        hiding = entry.collapsed === true;
        const el = sectionRow(index);
        rowsEl.append(el);
        shown.push({ el, index });
        if (entry.id === renameNext) {
          renameNext = null;
          rename(el.querySelector<HTMLElement>('.wl-section-name')!, entry.id);
        }
      } else if (!hiding) {
        const el = itemRow(entry);
        rowsEl.append(el);
        shown.push({ el, index });
      }
    });
    for (const { el, index } of shown) {
      el.addEventListener('pointerdown', (e) => startDrag(e, index));
    }
    if (state.items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted wl-empty';
      empty.textContent = t('watchlist.empty');
      rowsEl.append(empty);
    }
  }

  // --- moving rows ------------------------------------------------------------------

  let dragClick = false;
  /** True once for the click that ends a drag, so dropping a row doesn't also open it. */
  function consumeDragClick(): boolean {
    const was = dragClick;
    dragClick = false;
    return was;
  }

  function startDrag(down: PointerEvent, from: number): void {
    if (down.button !== 0 || (down.target as HTMLElement).closest('button, input')) return;
    const section = isSection(state.items[from]);
    const end = blockEnd(state.items, from);
    const startY = down.clientY;
    let dragging = false;
    let slot = from;
    let marker: HTMLElement | null = null;
    let scrollTimer: ReturnType<typeof setInterval> | undefined;
    let lastY = startY;

    const moving = () => shown.filter((s) => s.index >= from && s.index < end).map((s) => s.el);

    const place = (y: number) => {
      // The first row whose middle is below the mouse; the dragged rows themselves don't count.
      let target = state.items.length;
      for (const s of shown) {
        if (s.index >= from && s.index < end) continue;
        const r = s.el.getBoundingClientRect();
        if (y < r.top + r.height / 2) {
          target = s.index;
          break;
        }
      }
      slot = section ? sectionSlot(state.items, from, target) : target;
      const still = slot >= from && slot <= end;
      marker!.classList.toggle('hidden', still);
      if (still) return;
      const host = rowsEl.getBoundingClientRect();
      const next = shown.find((s) => s.index >= slot && !(s.index >= from && s.index < end));
      const top = next ? next.el.getBoundingClientRect().top : shown.length ? shown[shown.length - 1].el.getBoundingClientRect().bottom : host.top;
      marker!.style.top = `${top - host.top + rowsEl.scrollTop - 1}px`;
    };

    const onMove = (e: PointerEvent) => {
      lastY = e.clientY;
      if (!dragging) {
        if (Math.abs(e.clientY - startY) < DRAG_START_PX) return;
        dragging = true;
        panel.classList.add('wl-dragging');
        for (const el of moving()) el.classList.add('wl-moving');
        marker = document.createElement('div');
        marker.className = 'wl-drop hidden';
        rowsEl.append(marker);
        // Near the top or bottom edge, the list scrolls on its own.
        scrollTimer = setInterval(() => {
          const r = rowsEl.getBoundingClientRect();
          const step = lastY < r.top + 24 ? -8 : lastY > r.bottom - 24 ? 8 : 0;
          if (step) {
            rowsEl.scrollTop += step;
            place(lastY);
          }
        }, 30);
      }
      e.preventDefault();
      place(e.clientY);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      clearInterval(scrollTimer);
      if (!dragging) return;
      dragClick = true;
      setTimeout(() => (dragClick = false), 0);
      panel.classList.remove('wl-dragging');
      setEntries(moveBlock(state.items, from, slot));
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function showQuote(key: string, q: Quote, animate = true): void {
    const el = rowEls.get(key);
    if (!el) {
      quotes.set(key, q);
      return;
    }
    const prev = quotes.get(key);
    quotes.set(key, q);
    el.price.textContent = formatQuotePrice(q.price, q.decimals);
    el.change.textContent = `${q.changePct >= 0 ? '+' : ''}${q.changePct.toFixed(2)}%`;
    el.change.classList.toggle('up', q.changePct >= 0);
    el.change.classList.toggle('down', q.changePct < 0);
    // A short flash in the direction of the move.
    if (animate && prev && prev.price !== q.price) {
      el.price.classList.remove('flash-up', 'flash-down');
      void el.price.offsetWidth; // restart the animation
      el.price.classList.add(q.price > prev.price ? 'flash-up' : 'flash-down');
    }
  }

  /** Prices stream only while the watchlist is on screen. */
  function restartQuotes(): void {
    stopQuotes.forEach((stop) => stop());
    stopQuotes = [];
    if (!visible) return;
    // One stream per data source.
    const bySource = new Map<string, string[]>();
    for (const i of itemsOf(state.items)) bySource.set(i.providerId, [...(bySource.get(i.providerId) ?? []), i.symbol]);
    for (const [pid, symbols] of bySource) {
      const p = getProvider(pid);
      if (p.id !== pid || !p.watchQuotes) continue;
      stopQuotes.push(p.watchQuotes(symbols, (q) => showQuote(keyOf(pid, q.symbol), q)));
    }
  }

  render();

  return {
    element: panel,
    groupOf,
    promptAdd,
    items: () => itemsOf(state.items).map((i) => ({ providerId: i.providerId, symbol: i.symbol })),
    remove: (item) => {
      state.items = state.items.filter((e) => isSection(e) || e.providerId !== item.providerId || e.symbol !== item.symbol);
      save();
      restartQuotes();
      render();
    },
    show: () => {
      visible = true;
      restartQuotes();
    },
    hide: () => {
      visible = false;
      restartQuotes();
    },
    /** Re-highlights the current symbol. */
    sync: () => {
      const cur = current();
      for (const item of itemsOf(state.items)) {
        rowEls.get(keyOf(item.providerId, item.symbol))?.row.classList.toggle('current', item.providerId === cur.providerId && item.symbol === cur.symbol);
      }
    },
  };
}
