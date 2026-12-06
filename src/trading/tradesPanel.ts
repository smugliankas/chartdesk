import { formatDateTime } from '../format';
import { ICONS } from '../ui/tools';
import { profit, rMultiple, type Trade } from './engine';
import { formatMoney, formatR, type ReplayTrading } from './replayTrading';
import { stats, type Stats, type TradingSession } from './sessions';
import { t, plural } from '../i18n';

interface Options {
  trading: ReplayTrading;
  formatPrice: (p: number) => string;
  /** Whether a replay is running (orders can be placed). */
  replayActive: () => boolean;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const factor = (v: number) => (v === Infinity ? '∞' : v.toFixed(2));

/**
 * The Trades view of the right panel: the running replay session (its figures, open positions
 * and pending orders, closed trades) and the sessions played before.
 */
export function createTradesPanel({ trading, formatPrice, replayActive }: Options): { element: HTMLElement; show: () => void; hide: () => void } {
  const view = document.createElement('section');
  view.className = 'panel-view';
  view.id = 'tradesPanel';
  view.innerHTML = `
    <div class="wl-header dl-header"><h3>${t('trading.trades')}</h3><span class="muted tp-where"></span></div>
    <div class="tp-body"></div>`;
  const where = view.querySelector<HTMLElement>('.tp-where')!;
  const body = view.querySelector<HTMLElement>('.tp-body')!;
  let visible = false;
  /** Past sessions opened to show their trades. */
  const expanded = new Set<string>();

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text) e.textContent = text;
    return e;
  };

  const signClass = (v: number) => (v > 0 ? 'gain' : v < 0 ? 'loss' : '');

  function statGrid(s: Stats): HTMLElement {
    const grid = el('div', 'tp-stats');
    const cell = (label: string, value: string, cls = '') => {
      const c = el('div', 'tp-stat');
      c.append(el('span', 'tp-stat-label', label), el('span', `tp-stat-value ${cls}`, value));
      grid.append(c);
    };
    cell(t('trading.result'), formatMoney(s.profit), signClass(s.profit));
    cell(t('trading.inR'), formatR(s.totalR), signClass(s.totalR));
    cell(t('trading.trades'), String(s.trades));
    cell(t('trading.winRate'), s.trades ? pct(s.winRate) : '–');
    cell(t('trading.average'), s.trades ? formatR(s.averageR) : '–', signClass(s.averageR));
    cell(t('trading.profitFactor'), s.trades ? factor(s.profitFactor) : '–');
    cell(t('trading.deepestFall'), s.maxDrawdown ? formatMoney(-s.maxDrawdown) : '$0', s.maxDrawdown ? 'loss' : '');
    cell(t('trading.bestWorst'), s.trades ? `${formatR(s.bestR)} / ${formatR(s.worstR)}` : '–');
    return grid;
  }

  function sideTag(trade: Trade): HTMLElement {
    const long = trade.side === 'buy';
    return el('span', `tp-side ${long ? 'gain' : 'loss'}`, t(long ? 'drawings.long' : 'drawings.short'));
  }

  /** An open position or pending order, with its stop and target editable. */
  function liveRow(trade: Trade): HTMLElement {
    const row = el('div', 'tp-row live');
    const top = el('div', 'tp-row-top');
    const what = trade.status === 'pending' ? `${trade.kind} ${formatPrice(trade.price)}` : `@ ${formatPrice(trade.entryPrice!)}`;
    top.append(sideTag(trade), el('span', 'tp-what', what));
    const price = trading.price;
    if (trade.status === 'open' && price !== undefined) {
      const r = rMultiple(trade, price);
      top.append(el('span', `tp-r ${signClass(r)}`, `${formatR(r)} · ${formatMoney(profit(trade, price))}`));
    } else top.append(el('span', 'tp-r muted', t('trading.waiting')));
    const close = el('button', 'tp-close', t(trade.status === 'pending' ? 'trading.cancel' : 'trading.close'));
    close.dataset.tip = t(trade.status === 'pending' ? 'trading.cancelOrder' : 'trading.closeAtPrice');
    close.addEventListener('click', () => trading.close(trade.id));
    top.append(close);

    const levels = el('div', 'tp-levels');
    const field = (label: string, value: number | undefined, apply: (v: number | null) => void) => {
      const wrap = el('label', 'tp-level');
      const input = el('input');
      input.type = 'text';
      input.inputMode = 'decimal';
      input.value = value === undefined ? '' : formatPrice(value);
      input.placeholder = label === 'TP' ? t('trading.none') : '';
      const commit = () => {
        const text = input.value.trim().replace(',', '.');
        const v = text === '' ? null : Number(text);
        try {
          if (v !== null && !Number.isFinite(v)) throw new Error(t('trading.enterPrice'));
          apply(v);
          row.classList.remove('has-error');
        } catch (err) {
          row.classList.add('has-error');
          row.dataset.error = err instanceof Error ? err.message : String(err);
          problem.textContent = row.dataset.error;
          input.value = value === undefined ? '' : formatPrice(value);
        }
      };
      input.addEventListener('change', commit);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') input.blur();
      });
      wrap.append(el('span', 'muted', label), input);
      levels.append(wrap);
    };
    field('SL', trade.sl, (v) => {
      if (v === null) throw new Error(t('trading.stopNeeded'));
      trading.modify(trade.id, { sl: v });
    });
    field('TP', trade.tp, (v) => trading.modify(trade.id, { tp: v }));
    const problem = el('p', 'tp-problem');
    row.append(top, levels, problem);
    return row;
  }

  function closedRow(trade: Trade): HTMLElement {
    const row = el('div', 'tp-row');
    const r = rMultiple(trade);
    const reason = t(({ sl: 'trading.reasonStop', tp: 'trading.reasonTarget', manual: 'trading.reasonClosed', end: 'trading.reasonEnd' } as const)[trade.exitReason ?? 'manual']);
    const top = el('div', 'tp-row-top');
    top.append(sideTag(trade), el('span', 'tp-what', `${formatPrice(trade.entryPrice!)} → ${formatPrice(trade.exitPrice!)}`), el('span', `tp-r ${signClass(r)}`, `${formatR(r)} · ${formatMoney(profit(trade))}`));
    const detail = el('div', 'tp-detail muted', `${formatDateTime(trade.entryTime!)} · ${reason}`);
    row.append(top, detail);
    return row;
  }

  function sessionBlock(s: TradingSession): HTMLElement {
    const block = el('div', 'tp-session');
    const st = stats(s.trades);
    const head = el('button', 'tp-session-head');
    head.type = 'button';
    const open = expanded.has(s.id);
    head.innerHTML = ICONS.more;
    head.classList.toggle('open', open);
    const name = el('span', 'tp-session-name', `${s.symbol} · ${s.timeframe}`);
    const when = el('span', 'tp-session-when muted', `${formatDateTime(s.from)} → ${formatDateTime(s.to)}`);
    const result = el('span', `tp-session-result ${signClass(st.profit)}`, `${formatR(st.totalR)} · ${plural(st.trades, 'trading.tradeOne', 'trading.tradeOther')}`);
    const text = el('span', 'tp-session-text');
    text.append(name, when);
    head.append(text, result);
    head.addEventListener('click', () => {
      if (open) expanded.delete(s.id);
      else expanded.add(s.id);
      render();
    });
    block.append(head);
    if (open) {
      const inner = el('div', 'tp-session-body');
      inner.append(statGrid(st));
      for (const trade of [...s.trades].filter((x) => x.status === 'closed').reverse()) inner.append(closedRow(trade));
      const remove = el('button', 'tp-remove', t('trading.deleteSession'));
      remove.addEventListener('click', () => {
        expanded.delete(s.id);
        trading.deleteSession(s.id);
      });
      inner.append(remove);
      block.append(inner);
    }
    return block;
  }

  // While a stop or target is being typed, the replay's steps must not rebuild the box under
  // the cursor: the update waits until the box is left.
  let waiting = false;
  view.addEventListener('focusout', () => {
    if (!waiting) return;
    waiting = false;
    requestAnimationFrame(render);
  });

  function render(): void {
    if (!visible) return;
    const focused = document.activeElement;
    if (focused instanceof HTMLInputElement && view.contains(focused)) {
      waiting = true;
      return;
    }
    const session = trading.current;
    where.textContent = session ? t('trading.replayWhere', { symbol: session.symbol }) : '';
    body.replaceChildren();

    if (!session) {
      body.append(
        el(
          'p',
          'muted tp-hint',
          replayActive()
            ? t('trading.hintInReplay')
            : t('trading.hintStart'),
        ),
      );
    } else {
      const trades = trading.trades;
      body.append(statGrid(stats(trades)));
      const live = trades.filter((trade) => trade.status === 'open' || trade.status === 'pending');
      if (live.length) {
        body.append(el('h4', 'tp-heading', t('trading.openAndPending')));
        for (const trade of live) body.append(liveRow(trade));
      }
      const closed = trades.filter((trade) => trade.status === 'closed').reverse();
      if (closed.length) {
        body.append(el('h4', 'tp-heading', t('trading.closed')));
        for (const trade of closed) body.append(closedRow(trade));
      }
    }

    const past = trading.pastSessions;
    if (past.length) {
      body.append(el('h4', 'tp-heading', t('trading.pastSessions')));
      body.append(statGrid(stats(past.flatMap((s) => s.trades))));
      for (const s of past) body.append(sessionBlock(s));
    }
  }

  trading.onChange(render);

  return {
    element: view,
    show: () => {
      visible = true;
      render();
    },
    hide: () => {
      visible = false;
    },
  };
}
