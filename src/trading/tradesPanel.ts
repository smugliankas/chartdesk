import { formatDateTime } from '../format';
import { ICONS } from '../ui/tools';
import { profit, rMultiple, type Trade } from './engine';
import { formatMoney, formatR, type ReplayTrading } from './replayTrading';
import { stats, type Stats, type TradingSession } from './sessions';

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
    <div class="wl-header dl-header"><h3>Trades</h3><span class="muted tp-where"></span></div>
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
    cell('Result', formatMoney(s.profit), signClass(s.profit));
    cell('In R', formatR(s.totalR), signClass(s.totalR));
    cell('Trades', String(s.trades));
    cell('Win rate', s.trades ? pct(s.winRate) : '–');
    cell('Average', s.trades ? formatR(s.averageR) : '–', signClass(s.averageR));
    cell('Profit factor', s.trades ? factor(s.profitFactor) : '–');
    cell('Deepest fall', s.maxDrawdown ? formatMoney(-s.maxDrawdown) : '$0', s.maxDrawdown ? 'loss' : '');
    cell('Best / worst', s.trades ? `${formatR(s.bestR)} / ${formatR(s.worstR)}` : '–');
    return grid;
  }

  function sideTag(t: Trade): HTMLElement {
    const long = t.side === 'buy';
    return el('span', `tp-side ${long ? 'gain' : 'loss'}`, long ? 'Long' : 'Short');
  }

  /** An open position or pending order, with its stop and target editable. */
  function liveRow(t: Trade): HTMLElement {
    const row = el('div', 'tp-row live');
    const top = el('div', 'tp-row-top');
    const what = t.status === 'pending' ? `${t.kind} ${formatPrice(t.price)}` : `@ ${formatPrice(t.entryPrice!)}`;
    top.append(sideTag(t), el('span', 'tp-what', what));
    const price = trading.price;
    if (t.status === 'open' && price !== undefined) {
      const r = rMultiple(t, price);
      top.append(el('span', `tp-r ${signClass(r)}`, `${formatR(r)} · ${formatMoney(profit(t, price))}`));
    } else top.append(el('span', 'tp-r muted', 'Waiting'));
    const close = el('button', 'tp-close', t.status === 'pending' ? 'Cancel' : 'Close');
    close.dataset.tip = t.status === 'pending' ? 'Cancel this order' : 'Close at the current price';
    close.addEventListener('click', () => trading.close(t.id));
    top.append(close);

    const levels = el('div', 'tp-levels');
    const field = (label: string, value: number | undefined, apply: (v: number | null) => void) => {
      const wrap = el('label', 'tp-level');
      const input = el('input');
      input.type = 'text';
      input.inputMode = 'decimal';
      input.value = value === undefined ? '' : formatPrice(value);
      input.placeholder = label === 'TP' ? 'none' : '';
      const commit = () => {
        const text = input.value.trim().replace(',', '.');
        const v = text === '' ? null : Number(text);
        try {
          if (v !== null && !Number.isFinite(v)) throw new Error('Enter a price.');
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
    field('SL', t.sl, (v) => {
      if (v === null) throw new Error('A stop loss is needed.');
      trading.modify(t.id, { sl: v });
    });
    field('TP', t.tp, (v) => trading.modify(t.id, { tp: v }));
    const problem = el('p', 'tp-problem');
    row.append(top, levels, problem);
    return row;
  }

  function closedRow(t: Trade): HTMLElement {
    const row = el('div', 'tp-row');
    const r = rMultiple(t);
    const reason = { sl: 'stop', tp: 'target', manual: 'closed', end: 'session end' }[t.exitReason ?? 'manual'];
    const top = el('div', 'tp-row-top');
    top.append(sideTag(t), el('span', 'tp-what', `${formatPrice(t.entryPrice!)} → ${formatPrice(t.exitPrice!)}`), el('span', `tp-r ${signClass(r)}`, `${formatR(r)} · ${formatMoney(profit(t))}`));
    const detail = el('div', 'tp-detail muted', `${formatDateTime(t.entryTime!)} · ${reason}`);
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
    const result = el('span', `tp-session-result ${signClass(st.profit)}`, `${formatR(st.totalR)} · ${st.trades} trade${st.trades === 1 ? '' : 's'}`);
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
      for (const t of [...s.trades].filter((x) => x.status === 'closed').reverse()) inner.append(closedRow(t));
      const remove = el('button', 'tp-remove', 'Delete this session');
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
    where.textContent = session ? `${session.symbol} · replay` : '';
    body.replaceChildren();

    if (!session) {
      body.append(
        el(
          'p',
          'muted tp-hint',
          replayActive()
            ? 'Place an order with the ticket on the chart, or right-click a long or short position drawing.'
            : 'Start a bar replay to trade the past: the replay button in the top bar.',
        ),
      );
    } else {
      const trades = trading.trades;
      body.append(statGrid(stats(trades)));
      const live = trades.filter((t) => t.status === 'open' || t.status === 'pending');
      if (live.length) {
        body.append(el('h4', 'tp-heading', 'Open and pending'));
        for (const t of live) body.append(liveRow(t));
      }
      const closed = trades.filter((t) => t.status === 'closed').reverse();
      if (closed.length) {
        body.append(el('h4', 'tp-heading', 'Closed'));
        for (const t of closed) body.append(closedRow(t));
      }
    }

    const past = trading.pastSessions;
    if (past.length) {
      body.append(el('h4', 'tp-heading', 'Past sessions'));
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
