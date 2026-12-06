import type { ChartController } from '../chart/ChartController';
import { makeDraggable } from '../ui/draggable';
import { ICONS } from '../ui/tools';
import { orderProblem, pendingKind, type NewOrder, type Side } from './engine';
import type { ReplayTrading } from './replayTrading';
import { t } from '../i18n';

type Field = 'price' | 'sl' | 'tp';

/** A price typed by the person: commas taken as decimal points, empty as nothing. */
function parsePrice(text: string): number | undefined {
  const t = text.trim().replace(',', '.');
  if (!t) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

/**
 * The order ticket over the chart during a replay: market or at a price, stop loss and take
 * profit (typed, or picked with a click on the chart), the dollars to risk, Buy and Sell.
 * Returns a function to call when the replay starts, stops or moves on.
 */
export function createOrderTicket(wrap: HTMLElement, chartEl: HTMLElement, cc: ChartController, trading: ReplayTrading, replayActive: () => boolean): () => void {
  const el = document.createElement('div');
  el.id = 'orderTicket';
  el.className = 'hidden';
  el.innerHTML = `
    <div class="ot-head" data-drag-handle>
      <span class="ot-title">${t('trading.order')}</span>
      <div class="segmented ot-kind" role="group" aria-label="${t('trading.orderType')}">
        <button type="button" data-kind="market" class="active">${t('trading.market')}</button>
        <button type="button" data-kind="price">${t('trading.atPrice')}</button>
      </div>
      <button type="button" class="ot-fold" data-tip="${t('trading.fold')}"></button>
    </div>
    <div class="ot-body">
      <label class="ot-field ot-price"><span>${t('trading.price')}</span><input type="text" inputmode="decimal" data-field="price" autocomplete="off" /><button type="button" class="ot-pick" data-pick="price" data-tip="${t('trading.pickOnChart')}"></button></label>
      <label class="ot-field"><span>${t('trading.stopLoss')}</span><input type="text" inputmode="decimal" data-field="sl" autocomplete="off" /><button type="button" class="ot-pick" data-pick="sl" data-tip="${t('trading.pickOnChart')}"></button></label>
      <label class="ot-field"><span>${t('trading.takeProfit')}</span><input type="text" inputmode="decimal" data-field="tp" autocomplete="off" placeholder="${t('trading.optional')}" /><button type="button" class="ot-pick" data-pick="tp" data-tip="${t('trading.pickOnChart')}"></button></label>
      <label class="ot-field"><span>${t('trading.risk')}</span><input type="text" inputmode="decimal" data-field="risk" autocomplete="off" /></label>
      <p class="ot-note"></p>
      <div class="ot-sides">
        <button type="button" class="ot-buy" data-side="buy">${t('trading.buy')}</button>
        <button type="button" class="ot-sell" data-side="sell">${t('trading.sell')}</button>
      </div>
    </div>`;
  wrap.append(el);
  makeDraggable(el, wrap, 'chartdesk:orderTicketPos');

  const input = (f: string) => el.querySelector<HTMLInputElement>(`input[data-field="${f}"]`)!;
  const priceInput = input('price');
  const slInput = input('sl');
  const tpInput = input('tp');
  const riskInput = input('risk');
  const note = el.querySelector<HTMLElement>('.ot-note')!;
  const buyButton = el.querySelector<HTMLButtonElement>('.ot-buy')!;
  const sellButton = el.querySelector<HTMLButtonElement>('.ot-sell')!;
  const foldButton = el.querySelector<HTMLButtonElement>('.ot-fold')!;
  const kindButtons = [...el.querySelectorAll<HTMLButtonElement>('.ot-kind button')];
  for (const b of el.querySelectorAll<HTMLButtonElement>('.ot-pick')) b.innerHTML = ICONS.cross;
  foldButton.innerHTML = ICONS.more;
  riskInput.value = String(trading.risk);

  let atPrice = false;
  // Folded until the person opens it (and then as they last left it).
  const OPEN_KEY = 'chartdesk:orderTicketOpen';
  let folded = true;
  try {
    folded = localStorage.getItem(OPEN_KEY) !== '1';
  } catch {
    /* unavailable */
  }
  el.classList.toggle('folded', folded);
  let error = '';

  const setKind = (price: boolean): void => {
    atPrice = price;
    for (const b of kindButtons) b.classList.toggle('active', (b.dataset.kind === 'price') === price);
    el.classList.toggle('at-price', price);
    if (price && !priceInput.value && trading.price !== undefined) priceInput.value = cc.formatPrice(trading.price);
    error = '';
    sync();
  };
  for (const b of kindButtons) b.addEventListener('click', () => setKind(b.dataset.kind === 'price'));

  const setFolded = (f: boolean): void => {
    folded = f;
    el.classList.toggle('folded', folded);
    try {
      localStorage.setItem(OPEN_KEY, folded ? '0' : '1');
    } catch {
      /* unavailable */
    }
    if (folded) stopPicking();
    sync();
  };
  foldButton.addEventListener('click', (e) => {
    e.stopPropagation(); // not the ticket's own "click to open" below
    setFolded(!folded);
  });
  // The folded ticket opens with a click anywhere on it (but the grip still moves it).
  el.addEventListener('click', (e) => {
    if (folded && !(e.target as HTMLElement).closest('.drag-grip, .ot-fold')) setFolded(false);
  });

  const order = (side: Side): NewOrder => ({
    side,
    price: atPrice ? parsePrice(priceInput.value) ?? NaN : undefined,
    sl: parsePrice(slInput.value) ?? NaN,
    tp: parsePrice(tpInput.value),
    risk: parsePrice(riskInput.value) ?? NaN,
  });

  /** The ticket's line under the fields: what the order would be, or what is missing. */
  function sync(): void {
    foldButton.dataset.tip = t(folded ? 'trading.openTicket' : 'trading.fold');
    el.title = folded ? t('trading.openTicket') : '';
    const market = trading.price;
    if (error) {
      note.textContent = error;
      note.classList.add('error');
      return;
    }
    note.classList.remove('error');
    if (market === undefined) return void (note.textContent = '');
    const o = order('buy');
    const entry = o.price ?? market;
    const parts: string[] = [];
    if (Number.isFinite(o.sl) && Number.isFinite(entry) && o.sl !== entry) {
      // The side follows from where the stop is.
      const side: Side = o.sl < entry ? 'buy' : 'sell';
      if (atPrice && Number.isFinite(entry)) parts.push(t(side === 'buy' ? 'trading.buyKind' : 'trading.sellKind', { kind: pendingKind(side, entry, market) }));
      if (o.tp !== undefined && Number.isFinite(o.tp)) {
        const rr = Math.abs(o.tp - entry) / Math.abs(entry - o.sl);
        parts.push(t('trading.targetR', { r: rr.toFixed(rr < 10 ? 2 : 1) }));
      }
    }
    if (o.risk > 0) parts.push(t('trading.oneR', { risk: o.risk }));
    note.textContent = parts.join(' · ');
  }
  for (const i of [priceInput, slInput, tpInput, riskInput]) {
    i.addEventListener('input', () => {
      error = '';
      sync();
    });
    // Enter places nothing (which side?): it just leaves the box.
    i.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === 'Escape') i.blur();
    });
  }

  const submit = (side: Side): void => {
    const o = order(side);
    const market = trading.price;
    const problem = market === undefined ? t('trading.noBars') : orderProblem(o, market);
    if (problem) {
      error = problem;
      return sync();
    }
    try {
      trading.place(o);
      // Ready for the next one: the same stop distance rarely fits twice.
      slInput.value = '';
      tpInput.value = '';
      error = '';
    } catch (err) {
      error = err instanceof Error ? err.message : String(err);
    }
    sync();
  };
  buyButton.addEventListener('click', () => submit('buy'));
  sellButton.addEventListener('click', () => submit('sell'));

  // --- picking a price on the chart -------------------------------------------------
  let picking: Field | null = null;
  const stopPicking = () => {
    picking = null;
    wrap.classList.remove('ot-picking');
    for (const b of el.querySelectorAll('.ot-pick')) b.classList.remove('active');
  };
  for (const b of el.querySelectorAll<HTMLButtonElement>('.ot-pick')) {
    b.addEventListener('click', (e) => {
      e.preventDefault();
      const f = b.dataset.pick as Field;
      if (picking === f) return stopPicking();
      stopPicking();
      picking = f;
      if (f === 'price') setKind(true);
      b.classList.add('active');
      wrap.classList.add('ot-picking');
    });
  }
  // Capture phase: while picking, the click sets the price and goes no further (no drawing starts).
  wrap.addEventListener(
    'mousedown',
    (e) => {
      if (!picking || e.button !== 0 || !(e.target as HTMLElement).closest('#chart')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const y = e.clientY - chartEl.getBoundingClientRect().top;
      const price = y < cc.paneSize().height ? cc.yToPrice(y) : null;
      if (price !== null) {
        input(picking).value = cc.formatPrice(price);
        error = '';
        sync();
      }
      stopPicking();
    },
    true,
  );
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && picking) {
      e.stopImmediatePropagation();
      stopPicking();
    }
  }, true);

  trading.onChange(sync);

  return () => {
    const on = replayActive();
    el.classList.toggle('hidden', !on);
    if (!on) stopPicking();
    sync();
  };
}
