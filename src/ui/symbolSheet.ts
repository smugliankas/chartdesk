import { leave } from './motion';
import type { DataProvider, SymbolInfo } from '../providers/types';
import { sourceLabel } from '../providers/search';
import { assetKey, CATEGORIES, categoryOf, type Category } from '../symbols/category';
import { symbolIcon } from '../symbols/icon';
import { changeOver, closesSince, sparkPoints, WINDOW_BARS, WINDOWS, type MoverWindow } from '../search/changes';
import { MOVERS_PER_SOURCE, type Market, type MarketData } from '../search/marketData';
import { locale, t, type Key } from '../i18n';
import type { WatchItem } from './watchlistModel';
import { outsideTapOnlyCloses, shieldRestOfPress } from './pressLayer';
import { symbolCase, upperCaseTyping } from './upperCaseInput';
import { starIcon } from './contextMenu';
import { ICONS } from './tools';

/**
 * The symbol search, after openmarket.xyz's: one glass sheet over the chart with the search box,
 * category chips, a column to browse (all markets, the watchlist, recent picks, top gainers and
 * losers, each source), the markets with a sparkline, price and change, and a detail pane for the
 * highlighted one. ↑↓ move, Enter opens, Esc closes.
 */

interface Options {
  data: MarketData;
  /** Searches every source (the chart's own first); `partial` gets results as sources answer. */
  search: (query: string, partial: (items: SymbolInfo[]) => void) => Promise<SymbolInfo[]> | null;
  /** The chart's source: listed first, and where a typed symbol opens when nothing matches. */
  firstSource: () => DataProvider;
  provider: (id: string) => DataProvider | undefined;
  onPick: (providerId: string, symbol: string) => void;
  watchlist: {
    items: () => WatchItem[];
    groupOf: (item: WatchItem) => string | null;
    add: (item: WatchItem, x: number, y: number, done: () => void) => void;
    remove: (item: WatchItem) => void;
  };
  /** Whether a letter typed on the chart may open the search now (no dialog or menu open, etc.). */
  canOpen: () => boolean;
}

interface Row {
  providerId: string;
  symbol: string;
  name?: string;
  category: Category;
  price?: number;
  /** Over 24 hours. */
  changePct?: number;
  decimals?: number;
  /** Over the top movers' window. */
  change?: number;
}

type View = { kind: 'all' } | { kind: 'watchlist' } | { kind: 'recent' } | { kind: 'movers'; dir: 'gainers' | 'losers' } | { kind: 'source'; id: string };

const RECENT_KEY = 'chartdesk:recentSymbols';
const WINDOW_KEY = 'chartdesk:moversWindow';
const RECENT_MAX = 20;
const MOVERS_SHOWN = 50;
const SOURCE_ROWS = 200;
/** An empty box lists this many of the chart's source, and of each other source. */
const EMPTY_FIRST = 20;
const EMPTY_OTHERS = 10;

const CATEGORY_KEYS: Record<Category, Key> = {
  crypto: 'search.crypto',
  forex: 'search.forex',
  indices: 'search.indices',
  commodities: 'search.commodities',
  stocks: 'search.stocks',
  other: 'search.other',
};
const WINDOW_KEYS: Record<MoverWindow, Key> = { '1h': 'search.w1h', '4h': 'search.w4h', '24h': 'search.w24h', '7d': 'search.w7d' };

const SEARCH_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>';
const star = (on: boolean) => starIcon(on, 15);

/** A price with the market's decimals (else by its size), grouped as the language writes numbers. */
export function formatPrice(p: number, decimals?: number): string {
  const d = decimals ?? (p >= 100 ? 2 : p >= 1 ? 4 : p >= 0.01 ? 5 : 8);
  return p.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });
}

/** A change in percent with its sign, written as the language writes numbers ("+1.18%", "+1,18%"). */
export const formatPct = (c: number) =>
  `${c >= 0 ? '+' : '-'}${Math.abs(c).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** Markets opened from the search (and the phone's Markets), newest first. */
export function loadRecent(): WatchItem[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as WatchItem[];
    return Array.isArray(list) ? list.filter((i) => typeof i?.providerId === 'string' && typeof i?.symbol === 'string') : [];
  } catch {
    return [];
  }
}

export function saveRecent(item: WatchItem): void {
  const list = [item, ...loadRecent().filter((i) => i.providerId !== item.providerId || i.symbol !== item.symbol)].slice(0, RECENT_MAX);
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

function loadWindow(): MoverWindow {
  const w = localStorage.getItem(WINDOW_KEY) as MoverWindow | null;
  return w && WINDOWS.includes(w) ? w : '24h';
}

/** A sparkline of `values` (w × h), rising or falling by its ends; `base` draws a dashed line at the first value. */
export function sparkSvg(values: readonly number[], w: number, h: number, cls: string, base = false): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', cls);
  svg.setAttribute('width', String(w));
  svg.setAttribute('height', String(h));
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('aria-hidden', 'true');
  if (values.length < 2) return svg;
  const up = values[values.length - 1] >= values[0];
  if (base) {
    const lo = Math.min(...values);
    const span = Math.max(...values) - lo || 1;
    const y = (h - 1 - ((values[0] - lo) / span) * (h - 2)).toFixed(1);
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('x1', '0');
    line.setAttribute('x2', String(w));
    line.setAttribute('y1', y);
    line.setAttribute('y2', y);
    line.setAttribute('class', 'base');
    svg.append(line);
  }
  const poly = document.createElementNS(ns, 'polyline');
  poly.setAttribute('points', sparkPoints(values, w, h));
  poly.setAttribute('class', up ? 'up' : 'down');
  svg.append(poly);
  return svg;
}

export function createSymbolSheet(o: Options): { open: (text?: string) => void; close: () => void; isOpen: () => boolean } {
  const { data } = o;
  const overlay = el('div', 'symbol-sheet-overlay hidden');
  overlay.innerHTML = `
    <div class="symbol-sheet" role="dialog" aria-label="${t('search.title')}">
      <div class="ss-field">${SEARCH_ICON}<input type="text" spellcheck="false" autocomplete="off" placeholder="${t('search.placeholder')}" aria-label="${t('search.title')}" /><kbd>Esc</kbd><button type="button" class="ss-close" aria-label="${t('search.close')}">${ICONS.close}</button></div>
      <div class="ss-chips" role="tablist"></div>
      <div class="ss-cols">
        <nav class="ss-browse"></nav>
        <div class="ss-list">
          <div class="ss-listhead"><h3></h3><span class="ss-sub"></span></div>
          <div class="ss-rows" role="listbox"></div>
          <div class="ss-fill"></div>
        </div>
        <aside class="ss-detail"></aside>
      </div>
      <div class="ss-foot">
        <span><kbd>↑</kbd><kbd>↓</kbd> ${t('search.move')}</span>
        <span><kbd>↵</kbd> ${t('search.openKey')}</span>
        <span><kbd>Esc</kbd> ${t('search.close')}</span>
      </div>
    </div>`;
  document.body.append(overlay);
  const sheet = overlay.querySelector<HTMLElement>('.symbol-sheet')!;
  const input = overlay.querySelector<HTMLInputElement>('.ss-field input')!;
  upperCaseTyping(input);
  // The phone shell's way out (a phone has no Esc key); hidden on a wide screen.
  overlay.querySelector('.ss-close')!.addEventListener('click', () => close());
  const chipsEl = overlay.querySelector<HTMLElement>('.ss-chips')!;
  const browseEl = overlay.querySelector<HTMLElement>('.ss-browse')!;
  const headEl = overlay.querySelector<HTMLElement>('.ss-listhead')!;
  const titleEl = headEl.querySelector('h3')!;
  const subEl = headEl.querySelector<HTMLElement>('.ss-sub')!;
  const rowsEl = overlay.querySelector<HTMLElement>('.ss-rows')!;
  const fillEl = overlay.querySelector<HTMLElement>('.ss-fill')!;
  const detailEl = overlay.querySelector<HTMLElement>('.ss-detail')!;

  let view: View = { kind: 'all' };
  let category: Category | 'all' = 'all';
  let moverWindow = loadWindow();
  let rows: Row[] = [];
  let active = -1;
  let seq = 0;
  let message: string | null = null;
  /** The box's text the list was made for (it lags behind typing until the search answers). */
  let shownQuery = '';
  let refreshedQuery = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  let detailTimer: ReturnType<typeof setTimeout> | undefined;
  /** Each source's list: its count, or why it has none. */
  const sourceState = new Map<string, { count?: number; error?: string }>();

  // Open from open() to close(); the overlay itself may still be on its way out (ui/motion.ts).
  let opened = !overlay.classList.contains('hidden');
  const isOpen = () => opened;
  const query = () => input.value.trim();
  const keyOf = (r: { providerId: string; symbol: string }) => `${r.providerId}:${r.symbol}`;
  const label = (providerId: string) => {
    const p = o.provider(providerId);
    return p ? sourceLabel(p) : providerId;
  };

  /** A row from a market list entry, or from just a source and a symbol (filled from the lists when they have it). */
  const rowOf = (providerId: string, symbol: string, name?: string): Row => {
    const m = data.marketNow(providerId, symbol);
    return m
      ? { providerId, symbol, name: m.name ?? name, category: m.category, price: m.price, changePct: m.changePct, decimals: m.decimals }
      : { providerId, symbol, name, category: categoryOf(symbol, providerId) };
  };
  const fromMarket = (m: Market): Row => ({ providerId: m.providerId, symbol: m.symbol, name: m.name, category: m.category, price: m.price, changePct: m.changePct, decimals: m.decimals });
  const inCategory = (r: { category: Category }) => category === 'all' || r.category === category;
  const matches = (r: { symbol: string; name?: string }, q: string) => {
    const Q = symbolCase(q);
    return !Q || r.symbol.toUpperCase().includes(Q) || symbolCase(r.name ?? '').includes(Q);
  };
  /** Symbols starting with the query first, then the rest, each in their own order. */
  const byQuery = <T extends { symbol: string }>(list: T[], q: string) => {
    const Q = symbolCase(q);
    return Q ? [...list.filter((r) => r.symbol.toUpperCase().startsWith(Q)), ...list.filter((r) => !r.symbol.toUpperCase().startsWith(Q))] : list;
  };

  // --- chips and the browse column ----------------------------------------------------

  const keepFocus = (b: HTMLElement) => b.addEventListener('mousedown', (e) => e.preventDefault());

  function renderChips(): void {
    chipsEl.replaceChildren(
      ...(['all', ...CATEGORIES] as const).map((c) => {
        const b = el('button', 'ss-chip' + (c === category ? ' on' : ''), c === 'all' ? t('search.all') : t(CATEGORY_KEYS[c]));
        b.type = 'button';
        b.setAttribute('role', 'tab');
        b.setAttribute('aria-selected', String(c === category));
        b.dataset.category = c;
        keepFocus(b);
        b.addEventListener('click', () => {
          category = c;
          renderChips();
          refresh();
        });
        return b;
      }),
    );
  }

  const sameView = (a: View, b: View) => JSON.stringify(a) === JSON.stringify(b);

  function renderBrowse(): void {
    const item = (v: View, text: string, extra?: string, muted = false) => {
      const b = el('button', 'ss-nav' + (sameView(v, view) ? ' on' : '') + (muted ? ' off' : ''));
      b.type = 'button';
      b.dataset.view = v.kind === 'movers' ? v.dir : v.kind === 'source' ? `source:${v.id}` : v.kind;
      b.append(el('span', 'ss-nav-text', text));
      if (extra !== undefined) b.append(el('span', 'n', extra));
      keepFocus(b);
      b.addEventListener('click', () => {
        view = v;
        renderBrowse();
        refresh();
      });
      return b;
    };
    const watched = o.watchlist.items().length;
    const parts: HTMLElement[] = [
      el('div', 'ss-label', t('search.browse')),
      item({ kind: 'all' }, t('search.allMarkets')),
      item({ kind: 'watchlist' }, t('search.watchlist'), watched ? String(watched) : undefined),
      item({ kind: 'recent' }, t('search.recent')),
      item({ kind: 'movers', dir: 'gainers' }, t('search.gainers')),
      item({ kind: 'movers', dir: 'losers' }, t('search.losers')),
      el('div', 'ss-label', t('search.sources')),
    ];
    for (const p of data.sources()) {
      const st = sourceState.get(p.id);
      const extra = st?.error ?? (st?.count !== undefined ? st.count.toLocaleString(locale()) : undefined);
      parts.push(item({ kind: 'source', id: p.id }, sourceLabel(p), extra, !!st?.error));
    }
    browseEl.replaceChildren(...parts);
  }

  /** Fetches every source's list (prices, names, counts for the browse column, twins for the detail pane). */
  function loadLists(): void {
    for (const p of data.sources()) {
      data
        .markets(p)
        .then((list) => {
          data.remember(list);
          sourceState.set(p.id, { count: list.length });
        })
        .catch(() => sourceState.set(p.id, { error: p.account && !p.account.isConnected() ? t('search.notSignedIn') : t('search.unreachable') }))
        .finally(() => {
          if (!isOpen()) return;
          renderBrowse();
          // Prices and names that were missing.
          let changed = false;
          rows = rows.map((r) => {
            if (r.price !== undefined) return r;
            const m = data.marketNow(r.providerId, r.symbol);
            if (!m) return r;
            changed = true;
            return { ...r, name: r.name ?? m.name, price: m.price, changePct: m.changePct, decimals: m.decimals };
          });
          if (changed) renderRows(false);
        });
    }
  }

  // --- the list ---------------------------------------------------------------------------

  function setHead(title: string, sub = ''): void {
    titleEl.textContent = title;
    subEl.textContent = sub;
    headEl.querySelector('.ss-seg')?.remove();
    if (view.kind !== 'movers') return;
    const seg = el('div', 'ss-seg');
    seg.setAttribute('role', 'radiogroup');
    for (const w of WINDOWS) {
      const b = el('button', w === moverWindow ? 'on' : '', t(WINDOW_KEYS[w]));
      b.type = 'button';
      b.dataset.window = w;
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(w === moverWindow));
      keepFocus(b);
      b.addEventListener('click', () => {
        moverWindow = w;
        try {
          localStorage.setItem(WINDOW_KEY, w);
        } catch {
          /* ignore */
        }
        refresh();
      });
      seg.append(b);
    }
    headEl.append(seg);
  }

  const show = (list: Row[], keepActive = true) => {
    const was = rows[active];
    rows = list;
    message = null;
    shownQuery = refreshedQuery;
    active = keepActive && was ? rows.findIndex((r) => keyOf(r) === keyOf(was)) : -1;
    if (active === -1 && rows.length > 0) active = 0;
    renderRows();
  };

  const say = (text: string) => {
    rows = [];
    active = -1;
    message = text;
    shownQuery = text === t('search.loading') ? '\u0000' : refreshedQuery;
    renderRows();
  };

  /** Shows what the view, the chips and the box ask for. Each call outdates the one before. */
  function refresh(): void {
    const mine = ++seq;
    const live = () => mine === seq && isOpen();
    data.cancel('rows');
    data.cancel('movers');
    fillEl.replaceChildren();
    clearTimeout(timer);
    const q = query();
    refreshedQuery = q;

    if (view.kind === 'movers') {
      const dir = view.dir;
      setHead(t(dir === 'gainers' ? 'search.gainers' : 'search.losers'));
      say(t('search.loading'));
      void data.movers(moverWindow, dir, (m) => inCategory(m) && matches(m, q), MOVERS_SHOWN, (r) => {
        if (!live()) return;
        const list = r.list.map((m) => ({ ...fromMarket(m), change: m.change }));
        if (list.length > 0) show(list);
        else if (r.filling.length === 0) say(t('search.noMovers'));
        renderFill(r.filling);
      });
      return;
    }

    if (view.kind === 'watchlist' || view.kind === 'recent') {
      const items = view.kind === 'watchlist' ? o.watchlist.items() : loadRecent();
      setHead(t(view.kind === 'watchlist' ? 'search.watchlist' : 'search.recent'));
      const list = byQuery(
        items.map((i) => rowOf(i.providerId, i.symbol)).filter((r) => inCategory(r) && matches(r, q)),
        q,
      );
      if (list.length > 0) show(list, false);
      else say(items.length === 0 ? t(view.kind === 'watchlist' ? 'search.emptyWatchlist' : 'search.emptyRecent') : t('search.noMatches'));
      return;
    }

    if (view.kind === 'source') {
      const p = o.provider(view.id);
      setHead(p ? sourceLabel(p) : view.id);
      if (!p) return say(t('search.failed'));
      say(t('search.loading'));
      data
        .markets(p)
        .then((list) => {
          if (!live()) return;
          data.remember(list);
          const found = byQuery(
            list.filter((m) => inCategory(m) && matches(m, q)),
            q,
          ).slice(0, SOURCE_ROWS);
          if (found.length > 0) show(found.map(fromMarket), false);
          else say(t('search.noMatches'));
        })
        .catch(() => live() && say(sourceState.get(p.id)?.error ?? t('search.failed')));
      return;
    }

    // All markets: typed, the search across sources; empty, each source's busiest.
    if (q) {
      setHead(t('search.results'));
      const toRows = (items: SymbolInfo[]) => items.map((i) => rowOf(i.providerId ?? o.firstSource().id, i.symbol, i.name)).filter(inCategory);
      const pending = o.search(q, (items) => live() && show(toRows(items)));
      if (!pending) return say(t('search.noMatches'));
      pending
        .then((items) => {
          if (!live()) return;
          const list = toRows(items);
          if (list.length > 0) show(list);
          else say(t('search.noMatches'));
        })
        .catch(() => live() && say(t('search.failed')));
      return;
    }
    setHead(t('search.markets'), t('search.marketsSub'));
    const first = o.firstSource().id;
    const sources = data.sources().sort((a, b) => Number(b.id === first) - Number(a.id === first));
    const lists: Row[][] = sources.map(() => []);
    let left = sources.length;
    let failed = 0;
    if (left === 0) return say(t('search.noMatches'));
    say(t('search.loading'));
    sources.forEach((p, i) => {
      data
        .markets(p)
        .then((list) => {
          data.remember(list);
          lists[i] = list
            .filter(inCategory)
            .slice(0, p.id === first ? EMPTY_FIRST : EMPTY_OTHERS)
            .map(fromMarket);
        })
        .catch(() => failed++)
        .finally(() => {
          left--;
          if (!live()) return;
          const all = lists.flat();
          if (all.length > 0) show(all);
          else if (left === 0) say(failed === sources.length ? t('search.failed') : t('search.noMatches'));
        });
    });
  }

  /** Under the top movers: which markets are ranked, and the sources still filling in. */
  function renderFill(filling: { providerId: string; done: number; total: number }[]): void {
    fillEl.replaceChildren(
      el('div', 'ss-fill-line', t('search.busiest', { count: MOVERS_PER_SOURCE })),
      ...filling.map((f) => {
        const line = el('div', 'ss-fill-line');
        line.append(el('span', '', t('search.filling', { source: label(f.providerId), done: f.done, total: f.total })));
        const bar = el('span', 'ss-bar');
        const i = el('i');
        i.style.width = `${Math.round((f.done / f.total) * 100)}%`;
        bar.append(i);
        line.append(bar);
        return line;
      }),
    );
  }

  /** Rows whose sparkline is wanted, as they scroll into sight. */
  const sparkObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        sparkObserver.unobserve(e.target);
        loadSpark(e.target as HTMLElement);
      }
    },
    { root: rowsEl, rootMargin: '120px 0px' },
  );

  function loadSpark(rowEl: HTMLElement): void {
    const r = rows[Number(rowEl.dataset.index)];
    const p = r && o.provider(r.providerId);
    if (!p?.recentBars || keyOf(r) !== rowEl.dataset.key) return;
    const { tf, count } = WINDOW_BARS['24h'];
    data
      .recentBars(p, r.symbol, tf, count, 'rows')
      .then((bars) => {
        if (!rowEl.isConnected) return;
        const now = Date.now() / 1000;
        rowEl.querySelector('.ss-spark')?.replaceWith(sparkSvg(closesSince(bars, now - 86_400), 72, 24, 'ss-spark'));
        // A source without prices in its list (cTrader): the bars give them.
        if (r.price === undefined && bars.length > 0) {
          r.price = bars[bars.length - 1].close;
          r.changePct = changeOver(bars, tf, '24h', now) ?? undefined;
          fillPrice(rowEl, r);
          if (rows[active] === r) scheduleDetail();
        }
      })
      .catch(() => {});
  }

  function fillPrice(rowEl: HTMLElement, r: Row): void {
    const px = rowEl.querySelector('.px')!;
    const change = r.change ?? r.changePct;
    px.replaceChildren(
      el('b', '', r.price !== undefined ? formatPrice(r.price, r.decimals) : ''),
      el('small', change === undefined ? '' : change >= 0 ? 'up' : 'down', change !== undefined ? formatPct(change) : ''),
    );
  }

  function starButton(r: { providerId: string; symbol: string }, cls: string): HTMLButtonElement {
    const b = el('button', cls);
    b.type = 'button';
    const sync = () => {
      const on = o.watchlist.groupOf(r) !== null;
      b.classList.toggle('in', on);
      b.innerHTML = star(on);
      b.setAttribute('aria-label', t(on ? 'search.removeFromWatchlist' : 'search.addToWatchlist'));
      b.setAttribute('aria-pressed', String(on));
    };
    sync();
    keepFocus(b);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (o.watchlist.groupOf(r) !== null) {
        o.watchlist.remove(r);
        afterStar();
      } else {
        const box = b.getBoundingClientRect();
        o.watchlist.add(r, box.left, box.bottom + 4, afterStar);
      }
    });
    const afterStar = () => {
      sync();
      renderBrowse();
      for (const other of overlay.querySelectorAll<HTMLButtonElement>('.ss-star')) if (other !== b) other.dispatchEvent(new Event('sync'));
    };
    b.addEventListener('sync', sync);
    return b;
  }

  function renderRows(scroll = true): void {
    if (message !== null) {
      rowsEl.replaceChildren(el('div', 'ss-message', message));
      detailEl.replaceChildren();
      return;
    }
    const q = query().toUpperCase();
    const showSource = view.kind !== 'source';
    rowsEl.replaceChildren(
      ...rows.map((r, i) => {
        const row = el('div', 'ss-row' + (i === active ? ' on' : ''));
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', String(i === active));
        row.dataset.index = String(i);
        row.dataset.key = keyOf(r);
        if (view.kind === 'movers') row.append(el('span', 'rank', String(i + 1)));
        else row.append(starButton(r, 'ss-star'));
        row.append(symbolIcon(r.symbol, r.providerId));
        const nm = el('span', 'nm');
        const sym = el('b');
        const at = q ? r.symbol.toUpperCase().indexOf(q) : -1;
        if (at >= 0) sym.append(r.symbol.slice(0, at), el('mark', '', r.symbol.slice(at, at + q.length)), r.symbol.slice(at + q.length));
        else sym.textContent = r.symbol;
        nm.append(sym, el('small', '', [r.name, t(CATEGORY_KEYS[r.category])].filter(Boolean).join(' · ')));
        row.append(nm);
        if (showSource) row.append(el('span', 'srcb', label(r.providerId)));
        row.append(el('span', 'ss-spark'));
        const px = el('span', 'px');
        row.append(px);
        fillPrice(row, r);
        row.addEventListener('mousedown', (e) => e.preventDefault());
        row.addEventListener('click', () => pick(r));
        // A real move only: rows scrolling under a still mouse don't take the highlight.
        row.addEventListener('mousemove', () => active !== i && setActive(i, false));
        sparkObserver.observe(row);
        return row;
      }),
    );
    if (scroll) rowsEl.querySelector('.ss-row.on')?.scrollIntoView({ block: 'nearest' });
    scheduleDetail();
  }

  function setActive(i: number, scroll = true): void {
    if (i < 0 || i >= rows.length) return;
    active = i;
    for (const r of rowsEl.querySelectorAll<HTMLElement>('.ss-row')) {
      const on = Number(r.dataset.index) === i;
      r.classList.toggle('on', on);
      r.setAttribute('aria-selected', String(on));
      if (on && scroll) r.scrollIntoView({ block: 'nearest' });
    }
    scheduleDetail();
  }

  // --- the detail pane ------------------------------------------------------------------

  function scheduleDetail(): void {
    clearTimeout(detailTimer);
    detailTimer = setTimeout(renderDetail, 90);
  }

  /** The same market on other sources (one each, the busiest), by what it is a price of. */
  function twins(r: Row): Market[] {
    const key = assetKey(r.symbol, r.providerId);
    if (!key) return [];
    const found = new Map<string, Market>();
    for (const m of data.knownMarkets()) {
      if (m.providerId === r.providerId || found.has(m.providerId)) continue;
      if (assetKey(m.symbol, m.providerId) === key) found.set(m.providerId, m);
    }
    return [...found.values()].slice(0, 4);
  }

  function renderDetail(): void {
    const r = rows[active];
    data.cancel('detail');
    if (!r) return detailEl.replaceChildren();
    const p = o.provider(r.providerId);
    const head = el('div', 'ss-dhead');
    const title = el('span', 't');
    title.append(el('b', '', r.symbol), el('small', '', [r.name, t(CATEGORY_KEYS[r.category]), label(r.providerId)].filter(Boolean).join(' · ')));
    head.append(symbolIcon(r.symbol, r.providerId), title, starButton(r, 'ss-star ss-dstar'));

    const price = el('div', 'ss-dprice');
    const priceText = el('b', '', r.price !== undefined ? formatPrice(r.price, r.decimals) : '');
    const dayChange = el('span', r.changePct === undefined ? '' : r.changePct >= 0 ? 'up' : 'down', r.changePct !== undefined ? formatPct(r.changePct) : '');
    price.append(priceText, dayChange, el('em', '', t('search.w24h')));

    const chart = el('div', 'ss-chart');
    chart.append(sparkSvg([], 302, 92, 'ss-week'), el('small', '', t('search.week')));

    const changes = el('div', 'ss-changes');
    const cells = new Map<MoverWindow, HTMLElement>();
    for (const w of WINDOWS) {
      const cell = el('div');
      const value = el('span', '', '…');
      cell.append(el('small', '', t(WINDOW_KEYS[w])), value);
      cells.set(w, value);
      changes.append(cell);
    }
    const setChange = (w: MoverWindow, c: number | null | undefined) => {
      const v = cells.get(w)!;
      v.textContent = c === null || c === undefined ? '–' : formatPct(c);
      v.className = c === null || c === undefined ? '' : c >= 0 ? 'up' : 'down';
    };

    const also = el('div', 'ss-also');
    const others = twins(r);
    if (others.length > 0) {
      also.append(el('div', 'ss-label', t('search.alsoOn')));
      for (const m of others) {
        const line = el('button', 'ss-arow');
        line.type = 'button';
        const a = el('span', 'a');
        a.append(el('b', '', m.symbol), el('small', '', label(m.providerId)));
        const right = el('span', 'r', m.price !== undefined ? formatPrice(m.price, m.decimals) : '');
        if (m.changePct !== undefined) right.append(el('small', m.changePct >= 0 ? 'up' : 'down', formatPct(m.changePct)));
        line.append(symbolIcon(m.symbol, m.providerId), a, right);
        keepFocus(line);
        line.addEventListener('click', () => pick(fromMarket(m)));
        also.append(line);
      }
    }

    const open = el('button', 'ss-open primary');
    open.type = 'button';
    open.append(t('search.open'), el('kbd', '', '↵'));
    keepFocus(open);
    open.addEventListener('click', () => pick(r));

    detailEl.replaceChildren(head, price, chart, changes, also, open);

    if (!p?.recentBars) return WINDOWS.forEach((w) => setChange(w, w === '24h' ? r.changePct : null));
    const now = Date.now() / 1000;
    const short = WINDOW_BARS['1h'];
    const long = WINDOW_BARS['7d'];
    void data
      .recentBars(p, r.symbol, long.tf, long.count, 'detail')
      .then((bars) => {
        if (rows[active] !== r) return;
        chart.querySelector('svg')!.replaceWith(sparkSvg(bars.map((b) => b.close), 302, 92, 'ss-week', true));
        if (r.price === undefined && bars.length > 0) {
          r.price = bars[bars.length - 1].close;
          priceText.textContent = formatPrice(r.price, r.decimals);
        }
        const day = r.changePct ?? changeOver(bars, long.tf, '24h', now, r.price);
        setChange('24h', day);
        if (r.changePct === undefined && day !== null) {
          dayChange.textContent = formatPct(day);
          dayChange.className = day >= 0 ? 'up' : 'down';
        }
        setChange('7d', changeOver(bars, long.tf, '7d', now, r.price));
      })
      .catch(() => {
        setChange('24h', r.changePct);
        setChange('7d', null);
      });
    void data
      .recentBars(p, r.symbol, short.tf, short.count, 'detail')
      .then((bars) => {
        if (rows[active] !== r) return;
        setChange('1h', changeOver(bars, short.tf, '1h', now, r.price));
        setChange('4h', changeOver(bars, short.tf, '4h', now, r.price));
      })
      .catch(() => {
        setChange('1h', null);
        setChange('4h', null);
      });
  }

  // --- open, pick, close --------------------------------------------------------------------

  function pick(r: { providerId: string; symbol: string }): void {
    saveRecent({ providerId: r.providerId, symbol: r.symbol });
    close();
    o.onPick(r.providerId, r.symbol);
  }

  function close(): void {
    if (!isOpen()) return;
    opened = false;
    leave([[sheet, 'leave-search'], [overlay, 'leave-shade']], () => {
      if (!opened) overlay.classList.add('hidden');
    });
    clearTimeout(timer);
    clearTimeout(detailTimer);
    seq++;
    data.cancelAll();
    if (sheet.contains(document.activeElement)) input.blur();
  }

  function open(text = ''): void {
    opened = true;
    overlay.classList.remove('hidden');
    input.value = text;
    // The box opens on all markets; a view picked before stays while it is the same session.
    renderChips();
    renderBrowse();
    loadLists();
    // A finger browses first: the keyboard comes only when the box itself is tapped (it would
    // cover half the list). A letter typed on the chart has a keyboard already.
    if (!document.documentElement.classList.contains('touch') || text) {
      input.focus();
      input.setSelectionRange(text.length, text.length);
    }
    refresh();
  }

  /**
   * Enter before the list caught up with the typing: the search's answer decides (the market of
   * exactly that name, else its best match), else the typed symbol on the chart's source.
   */
  async function enterTyped(q: string): Promise<void> {
    clearTimeout(timer);
    const first = o.firstSource().id;
    const found = await o.search(q, () => {})?.catch(() => null);
    if (!isOpen() || query() !== q) return;
    const inView = (found ?? []).filter((i) => view.kind !== 'source' || i.providerId === view.id);
    const hit = inView.find((i) => i.symbol === q.toUpperCase()) ?? inView[0];
    pick(hit ? { providerId: hit.providerId ?? first, symbol: hit.symbol } : { providerId: first, symbol: q.toUpperCase() });
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 80);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (rows.length === 0) return;
      setActive(e.key === 'ArrowDown' ? Math.min(rows.length - 1, active + 1) : Math.max(0, active - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const q = query();
      if (q && shownQuery !== q && (view.kind === 'all' || view.kind === 'source')) return void enterTyped(q);
      if (rows[active]) pick(rows[active]);
      else if (q) pick({ providerId: o.firstSource().id, symbol: q.toUpperCase() });
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  });
  // A press outside the sheet closes it (one on a menu it opened, the watchlist's section menu,
  // doesn't). On a touch screen the tap ends there: nothing under it gets the rest (pressLayer.ts).
  overlay.addEventListener('pointerdown', (e) => {
    if (e.target !== overlay || !outsideTapOnlyCloses()) return;
    close();
    shieldRestOfPress();
  });
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) {
      e.preventDefault();
      close();
    }
  });
  // Anything else in the sheet keeps the box focused, so typing and the keys go on working.
  sheet.addEventListener('mousedown', (e) => {
    if (e.target !== input) e.preventDefault();
  });

  // TradingView's "just start typing": a letter or digit typed on the chart opens the search with it.
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (e.key.length !== 1 || !/[a-z0-9]/i.test(e.key)) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
    if (isOpen() || !o.canOpen()) return;
    e.preventDefault();
    open(e.key.toUpperCase());
  });

  return { open, close, isOpen };
}
