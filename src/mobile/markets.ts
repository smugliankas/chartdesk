import './markets.css';
import { t } from '../i18n';
import type { DataProvider } from '../providers/types';
import type { Market, MarketData } from '../search/marketData';
import { changeOver, closesSince, WINDOW_BARS } from '../search/changes';
import { symbolIcon } from '../symbols/icon';
import type { Candle, Timeframe } from '../types';
import { starIcon } from '../ui/contextMenu';
import { formatPct, formatPrice, sparkSvg } from '../ui/symbolSheet';
import type { WatchItem } from '../ui/watchlistModel';
import { START_CHARTS } from './welcome';

/** A chart left open in a tab: "where you left off". */
export interface MarketsChart {
  /** The tab's id. */
  id: string;
  providerId: string;
  symbol: string;
  timeframe: Timeframe;
  /** As the app writes it ("1H", "15m"). */
  timeframeLabel: string;
  /** The tab shown now. */
  active: boolean;
}

/** What the Markets card needs of the app (src/main.ts). */
export interface MarketsModel {
  /** The symbol search's own data (lists, bars, top movers), so the two share their cache. */
  data: MarketData;
  provider(id: string): DataProvider | undefined;
  /** The source's short name ("Binance", "cTrader"). */
  sourceName(id: string): string;
  /** The tabs' charts, in the tab strip's order. */
  charts(): MarketsChart[];
  /** Shows a tab's chart. */
  openChart(id: string): void;
  /** Opens a market on the chart (a row, a mover, a recent pick): kept among the search's recent picks. */
  pick(providerId: string, symbol: string): void;
  /** Markets opened from the search or from here, newest first. */
  recent(): WatchItem[];
  watchlist: {
    items(): WatchItem[];
    groupOf(item: WatchItem): string | null;
    /** Adds a market, asking for its section by (x, y) when there are sections. */
    add(item: WatchItem, x: number, y: number, done: () => void): void;
    remove(item: WatchItem): void;
  };
}

/** What the card does besides the model: the shell closes it, opens the search, the watchlist's editor… */
export interface MarketsActions {
  close(): void;
  openSearch(): void;
  /** The watchlist as on the desktop: sections, order, removing. */
  editWatchlist(): void;
  /** A first visit: a start chart (15 minutes, the killzones), and the welcome card's tips. */
  startChart(providerId: string, symbol: string): void;
  showTips(): void;
}

/** Bars a chart card draws. */
export const CARD_BARS = 30;
/** Rows of the top movers. */
const MOVERS_SHOWN = 5;
/** Recent picks shown as chips. */
const RECENT_SHOWN = 8;

const SEARCH_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>';
const CHEVRON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
/** A finger pressing: the welcome card's "press and hold". */
const HOLD_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="2.2"/></svg>';
const CLOSE_ICON =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

/** A candle of a card's picture, in its own pixels. */
export interface MiniCandle {
  x: number;
  /** The wick. */
  high: number;
  low: number;
  /** The body (top ≤ bottom; at least 1 px tall). */
  top: number;
  bottom: number;
  up: boolean;
}

/**
 * The last `count` bars laid out in a w × h box: one slot each from the left (the latest at the
 * right edge when there are fewer), prices from the bars' high to their low, 2 px kept clear above
 * and below.
 */
export function miniCandles(bars: readonly Candle[], w: number, h: number, count = CARD_BARS): { candles: MiniCandle[]; width: number } {
  const shown = bars.slice(-count);
  const step = w / count;
  const width = Math.max(1, Math.min(step * 0.62, 6));
  if (shown.length === 0) return { candles: [], width };
  const hi = Math.max(...shown.map((b) => b.high));
  const lo = Math.min(...shown.map((b) => b.low));
  const span = hi - lo || 1;
  const y = (p: number) => 2 + ((hi - p) / span) * (h - 4);
  const start = count - shown.length;
  const candles = shown.map((b, i) => {
    const top = y(Math.max(b.open, b.close));
    const bottom = Math.max(top + 1, y(Math.min(b.open, b.close)));
    return { x: (start + i + 0.5) * step, high: y(b.high), low: y(b.low), top, bottom, up: b.close >= b.open };
  });
  return { candles, width };
}

const SVG = 'http://www.w3.org/2000/svg';

function candlesSvg(bars: readonly Candle[], w: number, h: number): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'm-mk-candles');
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  svg.setAttribute('aria-hidden', 'true');
  const { candles, width } = miniCandles(bars, w, h);
  for (const c of candles) {
    const g = document.createElementNS(SVG, 'g');
    g.setAttribute('class', c.up ? 'up' : 'down');
    const wick = document.createElementNS(SVG, 'line');
    wick.setAttribute('x1', c.x.toFixed(1));
    wick.setAttribute('x2', c.x.toFixed(1));
    wick.setAttribute('y1', c.high.toFixed(1));
    wick.setAttribute('y2', c.low.toFixed(1));
    const body = document.createElementNS(SVG, 'rect');
    body.setAttribute('x', (c.x - width / 2).toFixed(1));
    body.setAttribute('y', c.top.toFixed(1));
    body.setAttribute('width', width.toFixed(1));
    body.setAttribute('height', (c.bottom - c.top).toFixed(1));
    g.append(wick, body);
    svg.append(g);
  }
  return svg;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(cls: string): HTMLButtonElement {
  const b = el('button', cls);
  b.type = 'button';
  return b;
}

const sameItem = (a: WatchItem, b: WatchItem) => a.providerId === b.providerId && a.symbol === b.symbol;

/**
 * The phone shell's Markets (maintainer, 2026-12-28: of three looks, B, a card over the chart):
 * the search, the charts left open in the tabs ("where you left off"), the watchlist, the day's top
 * movers and the recent picks, on one card. The app still opens on the chart a trader left; a
 * first visit opens on this card, with a line of tips and three charts to start from.
 * `stop()` drops what it still waits for (the card closed).
 */
export function marketsContent(model: MarketsModel, actions: MarketsActions, first: boolean): { head: HTMLElement; body: HTMLElement; stop(): void } {
  const { data } = model;
  let live = true;
  /** The prices and changes known, by "provider:symbol", from the lists or from bars. */
  const known = new Map<string, { price?: number; change?: number; decimals?: number; name?: string }>();
  const keyOf = (i: WatchItem) => `${i.providerId}:${i.symbol}`;
  /** Everything that shows a market's price: filled in again as prices come. */
  const priceSlots: { item: WatchItem; fill: () => void }[] = [];
  const rowsOf = new Set<() => void>();

  // --- the head: the search field (a button: the symbol search opens) and × ---
  const head = el('div', 'm-mk-head');
  const field = button('m-mk-search');
  field.innerHTML = `${SEARCH_ICON}<span></span>`;
  field.querySelector('span')!.textContent = t('search.placeholder');
  field.setAttribute('aria-label', t('search.title'));
  field.addEventListener('click', () => actions.openSearch());
  const x = button('m-mk-close');
  x.innerHTML = CLOSE_ICON;
  x.setAttribute('aria-label', t('page.closeSheet'));
  x.addEventListener('click', () => actions.close());
  head.append(field, x);

  const body = el('div', 'm-markets');

  const section = (cls: string, title: string, count?: number, right?: HTMLElement): HTMLElement => {
    const s = el('section', `m-mk-section ${cls}`);
    const h = el('div', 'm-mk-h');
    h.append(el('h3', '', title));
    if (count !== undefined) h.append(el('small', '', String(count)));
    if (right) h.append(right);
    s.append(h);
    return s;
  };

  const sub = (item: WatchItem): string => {
    const name = known.get(keyOf(item))?.name ?? data.marketNow(item.providerId, item.symbol)?.name;
    const source = model.sourceName(item.providerId);
    return name && name !== item.symbol ? `${name} · ${source}` : source;
  };

  /** A price and its change, written into `px` (empty until known). */
  const fillPrice = (px: HTMLElement, item: WatchItem): void => {
    const k = known.get(keyOf(item));
    const change = k?.change;
    px.replaceChildren(
      el('span', 'm-mk-price', k?.price !== undefined ? formatPrice(k.price, k.decimals) : ''),
      el('span', 'm-mk-chg' + (change === undefined ? '' : change >= 0 ? ' up' : ' down'), change !== undefined ? formatPct(change) : ''),
    );
  };
  const priceInto = (px: HTMLElement, item: WatchItem): void => {
    const fill = () => fillPrice(px, item);
    priceSlots.push({ item, fill });
    fill();
  };
  const refreshPrices = (item?: WatchItem): void => {
    for (const s of priceSlots) if (!item || sameItem(s.item, item)) s.fill();
    for (const r of rowsOf) r();
  };

  /** A 1-day line and, for a source whose list has no prices (cTrader), the price from the bars. */
  const loadSpark = (row: HTMLElement, item: WatchItem): void => {
    const p = model.provider(item.providerId);
    if (!p?.recentBars) return;
    const { tf, count } = WINDOW_BARS['24h'];
    data
      .recentBars(p, item.symbol, tf, count, 'rows')
      .then((bars) => {
        if (!live) return;
        const now = Date.now() / 1000;
        row.querySelector('.m-mk-spark')?.replaceWith(sparkSvg(closesSince(bars, now - 86_400), 60, 24, 'm-mk-spark'));
        const k = known.get(keyOf(item)) ?? {};
        if (k.price === undefined && bars.length > 0) {
          known.set(keyOf(item), { ...k, price: bars[bars.length - 1].close, change: changeOver(bars, tf, '24h', now) ?? undefined });
          refreshPrices(item);
        }
      })
      .catch(() => {});
  };

  const starButton = (item: WatchItem): HTMLButtonElement => {
    const b = button('m-mk-star');
    const sync = () => {
      const on = model.watchlist.groupOf(item) !== null;
      b.classList.toggle('on', on);
      b.innerHTML = starIcon(on, 16);
      b.setAttribute('aria-label', t(on ? 'search.removeFromWatchlist' : 'search.addToWatchlist'));
      b.setAttribute('aria-pressed', String(on));
    };
    sync();
    rowsOf.add(sync);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const done = () => {
        renderWatchlist();
        refreshPrices();
      };
      if (model.watchlist.groupOf(item) !== null) {
        model.watchlist.remove(item);
        done();
      } else {
        const box = b.getBoundingClientRect();
        model.watchlist.add(item, box.left, box.bottom + 4, done);
      }
    });
    return b;
  };

  /** A market's row: icon, symbol and name, a 1-day line, price and change; a tap opens it. */
  const marketRow = (item: WatchItem, withStar: boolean): HTMLElement => {
    const row = el('div', 'm-mk-row');
    row.setAttribute('role', 'button');
    row.tabIndex = 0;
    row.dataset.symbol = item.symbol;
    row.dataset.provider = item.providerId;
    if (withStar) row.append(starButton(item));
    const name = el('span', 'm-mk-name');
    const subEl = el('small', '', sub(item));
    name.append(el('b', '', item.symbol), subEl);
    rowsOf.add(() => (subEl.textContent = sub(item)));
    const px = el('span', 'm-mk-px');
    row.append(symbolIcon(item.symbol, item.providerId), name, el('span', 'm-mk-spark'), px);
    priceInto(px, item);
    loadSpark(row, item);
    const open = () => {
      model.pick(item.providerId, item.symbol);
      actions.close();
    };
    row.addEventListener('click', open);
    row.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') open();
    });
    return row;
  };

  // --- tips (a first visit) ---
  if (first) {
    const tips = el('div', 'm-mk-tips');
    tips.innerHTML = `<span class="m-mk-tips-icon">${HOLD_ICON}</span><span></span>`;
    tips.querySelector('span + span')!.textContent = t('page.marketsTips');
    const more = button('m-mk-link m-mk-tips-more');
    more.innerHTML = `<span></span>${CHEVRON}`;
    more.querySelector('span')!.textContent = t('page.marketsTipsMore');
    more.addEventListener('click', () => actions.showTips());
    tips.append(more);
    body.append(tips);
  }

  // --- where you left off: the tabs' charts as cards (a first visit: three charts to start from) ---
  const cards = el('div', 'm-mk-cards');
  const chartCard = (c: { symbol: string; providerId: string; tf: Timeframe; tfLabel: string; note?: string; active?: boolean }, act: () => void): HTMLElement => {
    const card = button('m-mk-card' + (c.active ? ' on' : ''));
    card.dataset.symbol = c.symbol;
    if (c.active) card.setAttribute('aria-current', 'true');
    const top = el('span', 'm-mk-card-top');
    top.append(symbolIcon(c.symbol, c.providerId), el('b', '', c.symbol), el('span', 'm-mk-tf', c.tfLabel));
    const pic = el('span', 'm-mk-pic');
    const bot = el('span', 'm-mk-card-bot');
    const item = { providerId: c.providerId, symbol: c.symbol };
    if (c.note) {
      const price = el('span', 'm-mk-price');
      priceSlots.push({ item, fill: () => {
        const k = known.get(keyOf(item));
        price.textContent = k?.price !== undefined ? formatPrice(k.price, k.decimals) : '';
      } });
      bot.append(price, el('small', '', c.note));
    } else priceInto(bot, item);
    card.append(top, pic, bot);
    card.addEventListener('click', act);
    const p = model.provider(c.providerId);
    if (p?.recentBars)
      data
        .recentBars(p, c.symbol, c.tf, CARD_BARS + 1, 'rows')
        .then((bars) => {
          if (!live) return;
          pic.replaceChildren(candlesSvg(bars, 140, 50));
          // A source whose list has no price for it (cTrader, or a list not in yet): the last close.
          const k = known.get(keyOf(item));
          if (k?.price === undefined && bars.length > 0) {
            known.set(keyOf(item), { ...k, price: bars[bars.length - 1].close });
            refreshPrices(item);
          }
        })
        .catch(() => {});
    return card;
  };
  if (first) {
    for (const c of START_CHARTS)
      cards.append(chartCard({ symbol: c.symbol, providerId: c.providerId, tf: '15m', tfLabel: '15m', note: t('page.marketsKillzones') }, () => {
        actions.close();
        actions.startChart(c.providerId, c.symbol);
      }));
  } else {
    for (const c of model.charts())
      cards.append(chartCard({ symbol: c.symbol, providerId: c.providerId, tf: c.timeframe, tfLabel: c.timeframeLabel, active: c.active }, () => {
        actions.close();
        if (!c.active) model.openChart(c.id);
      }));
  }
  const leftOff = section('m-mk-left', first ? t('page.marketsStartWith') : t('page.marketsLeftOff'));
  leftOff.append(cards);
  body.append(leftOff);

  // --- the watchlist ---
  const edit = button('m-mk-link m-mk-edit');
  edit.textContent = t('page.marketsEdit');
  edit.addEventListener('click', () => actions.editWatchlist());
  const watchSection = el('section', 'm-mk-section m-mk-watch');
  const watchRows = el('div', 'm-mk-rows');
  function renderWatchlist(): void {
    const items = model.watchlist.items();
    const h = section('', t('search.watchlist'), items.length, edit).firstElementChild!;
    watchRows.replaceChildren(...(items.length ? items.map((i) => marketRow(i, false)) : [el('p', 'm-mk-empty', t('search.emptyWatchlist'))]));
    watchSection.replaceChildren(h, watchRows);
  }
  renderWatchlist();
  body.append(watchSection);

  // --- top movers over the day: the sources whose lists give a 24h change ---
  let dir: 'gainers' | 'losers' = 'gainers';
  const seg = el('div', 'm-mk-seg');
  seg.setAttribute('role', 'tablist');
  const moverRows = el('div', 'm-mk-rows');
  const segButtons = (['gainers', 'losers'] as const).map((d) => {
    const b = button(d === dir ? 'on' : '');
    b.dataset.dir = d;
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(d === dir));
    b.textContent = t(d === 'gainers' ? 'page.marketsGainers' : 'page.marketsLosers');
    b.addEventListener('click', () => {
      if (dir === d) return;
      dir = d;
      for (const o of segButtons) {
        o.classList.toggle('on', o.dataset.dir === d);
        o.setAttribute('aria-selected', String(o.dataset.dir === d));
      }
      loadMovers();
    });
    return b;
  });
  seg.append(...segButtons);
  const movers = section('m-mk-movers', t('page.marketsMovers'), undefined, el('span', 'm-mk-window', t('search.w24h')));
  movers.append(seg, moverRows);
  body.append(movers);
  function loadMovers(): void {
    data.cancel('movers');
    moverRows.replaceChildren(el('p', 'm-mk-empty', t('search.loading')));
    let shownKeys = '';
    void data.movers('24h', dir, (m: Market) => m.changePct !== undefined && m.price !== undefined, MOVERS_SHOWN, ({ list }) => {
      if (!live) return;
      for (const m of list) known.set(keyOf(m), { price: m.price, change: m.change, decimals: m.decimals, name: m.name });
      const keys = list.map(keyOf).join();
      if (keys === shownKeys) return refreshPrices();
      shownKeys = keys;
      moverRows.replaceChildren(...(list.length ? list.map((m) => marketRow({ providerId: m.providerId, symbol: m.symbol }, true)) : [el('p', 'm-mk-empty', t('search.noMovers'))]));
    });
  }

  // --- recent picks as chips ---
  const recent = model.recent().slice(0, RECENT_SHOWN);
  if (recent.length) {
    const s = section('m-mk-recent', t('search.recent'));
    const chips = el('div', 'm-mk-chips');
    for (const item of recent) {
      const chip = button('m-mk-chip');
      chip.dataset.symbol = item.symbol;
      chip.append(symbolIcon(item.symbol, item.providerId), el('span', '', item.symbol));
      chip.addEventListener('click', () => {
        model.pick(item.providerId, item.symbol);
        actions.close();
      });
      chips.append(chip);
    }
    s.append(chips);
    body.append(s);
  }

  // Prices of the markets listed above, from the sources' lists (fetched once a minute at most).
  const wanted = new Set([...model.charts().map(keyOf), ...model.watchlist.items().map(keyOf), ...START_CHARTS.map(keyOf)]);
  for (const p of data.sources()) {
    data
      .markets(p)
      .then((list) => {
        if (!live) return;
        data.remember(list);
        for (const m of list) {
          if (!wanted.has(keyOf(m))) continue;
          const k = known.get(keyOf(m));
          known.set(keyOf(m), { ...k, name: m.name, decimals: m.decimals, price: m.price ?? k?.price, change: m.changePct ?? k?.change });
        }
        refreshPrices();
      })
      .catch(() => {});
  }
  loadMovers();

  return {
    head,
    body,
    stop: () => {
      live = false;
      data.cancel('rows');
      data.cancel('movers');
    },
  };
}
