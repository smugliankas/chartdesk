import { CHART_TYPES } from '../chart/chartType';
import { t } from '../i18n';
import { symbolIcon } from '../symbols/icon';
import { TF_LABELS, TIMEFRAMES, type Timeframe } from '../types';
import { CHART_TYPE_ICONS, CHART_TYPE_NAMES } from '../ui/chartTypeButton';
import { menuJustClosedBy, showContextMenu } from '../ui/contextMenu';
import { ICONS } from '../ui/tools';
import type { MobileHost } from './host';
import { dayChange, signedPercent } from './quote';
import { loadRecentTimeframes, quickTimeframes, saveRecentTimeframes, withPicked } from './quickTimeframes';

/** A phone on its side has room for more timeframe buttons. */
const WIDE = '(min-width: 600px)';

const button = (className: string, label: string): HTMLButtonElement => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.setAttribute('aria-label', label);
  return b;
};

/**
 * The shell's header: the chart's symbol with its last price and the day's change (a tap opens
 * the symbol search), the timeframe, the chart type and the indicators. Returns a function that
 * shows the active chart again.
 */
export function createHeader(host: MobileHost): { el: HTMLElement; sync: () => void } {
  const el = document.createElement('header');
  el.id = 'mobileHeader';
  el.className = 'm-header';

  const symbol = button('m-symbol', t('page.symbol'));
  const icon = document.createElement('span');
  icon.className = 'm-symbol-icon';
  const text = document.createElement('span');
  text.className = 'm-symbol-text';
  const name = document.createElement('b');
  const quote = document.createElement('small');
  text.append(name, quote);
  symbol.append(icon, text);
  symbol.addEventListener('click', () => {
    if (host.chart().canSearch) host.openSymbolSearch();
  });

  // The timeframes picked last as buttons of their own, one tap each (maintainer, 2026-12-27);
  // the chevron opens all of them.
  const timeframes = document.createElement('div');
  timeframes.className = 'm-timeframes';
  timeframes.setAttribute('role', 'group');
  timeframes.setAttribute('aria-label', t('page.timeframe'));
  const quick = document.createElement('div');
  quick.className = 'm-tf-quick';
  let recent = loadRecentTimeframes();
  const wide = window.matchMedia(WIDE);
  const pick = (tf: Timeframe): void => {
    recent = withPicked(recent, tf, 5);
    saveRecentTimeframes(recent);
    host.pickTimeframe(tf);
  };
  // The fill under the timeframe on: it slides to the one picked (mobile.css).
  const thumb = document.createElement('span');
  thumb.className = 'm-tf-thumb';
  const placeThumb = (slide: boolean): void => {
    const on = quick.querySelector<HTMLElement>('.m-tf.on');
    thumb.classList.toggle('hidden', !on);
    if (!on || on.offsetWidth === 0) return;
    thumb.classList.toggle('moving', slide && thumb.style.width !== '');
    thumb.style.transform = `translateX(${on.offsetLeft}px)`;
    thumb.style.width = `${on.offsetWidth}px`;
  };
  // The buttons' widths are known once they are drawn (and change with the font).
  new ResizeObserver(() => placeThumb(false)).observe(quick);

  const renderQuick = (): void => {
    const now = host.chart().timeframe;
    quick.replaceChildren(
      thumb,
      ...quickTimeframes(recent, now, wide.matches ? 5 : 3).map((tf) => {
        const b = button('m-tf' + (tf === now ? ' on' : ''), TF_LABELS[tf]);
        b.dataset.tf = tf;
        b.textContent = TF_LABELS[tf];
        b.setAttribute('aria-pressed', String(tf === now));
        b.addEventListener('click', () => pick(tf));
        return b;
      }),
    );
    placeThumb(true);
  };
  wide.addEventListener('change', renderQuick);

  const timeframe = button('m-timeframe', t('page.allTimeframes'));
  timeframe.innerHTML = ICONS.chevronDown;
  timeframes.append(quick, timeframe);
  timeframe.addEventListener('click', () => {
    if (menuJustClosedBy(timeframe)) return;
    const now = host.chart().timeframe;
    const r = timeframe.getBoundingClientRect();
    showContextMenu(
      r.left,
      r.bottom + 4,
      [{ heading: t('page.timeframe') }, ...TIMEFRAMES.map((tf) => ({ label: TF_LABELS[tf], checked: tf === now, action: () => pick(tf) }))],
      undefined,
      { opener: timeframe, className: 'grid-menu' },
    );
  });

  const chartType = button('m-icon m-chart-type', t('app.chartType'));
  chartType.addEventListener('click', () => {
    if (menuJustClosedBy(chartType)) return;
    const now = host.chart().chartType;
    const r = chartType.getBoundingClientRect();
    showContextMenu(
      r.left,
      r.bottom + 4,
      [{ heading: t('app.chartType') }, ...CHART_TYPES.map((type) => ({ label: CHART_TYPE_NAMES[type](), icon: CHART_TYPE_ICONS[type], checked: type === now, action: () => host.setChartType(type) }))],
      undefined,
      { opener: chartType },
    );
  });

  const indicators = button('m-icon m-indicators', t('page.indicators'));
  indicators.innerHTML = ICONS.indicators;
  indicators.addEventListener('click', () => host.openIndicators());

  el.append(symbol, timeframes, chartType, indicators);

  let shownKey = '';
  const syncQuote = (): void => {
    const last = host.cc.lastCandle;
    if (!last) {
      quote.textContent = '';
      return;
    }
    const change = dayChange(host.cc.candlesView(), host.cc.intervalSeconds);
    quote.textContent = change === null ? host.cc.formatPrice(last.close) : `${host.cc.formatPrice(last.close)} · ${signedPercent(change)}`;
    quote.classList.toggle('up', change !== null && change >= 0);
    quote.classList.toggle('down', change !== null && change < 0);
  };
  const sync = (): void => {
    const c = host.chart();
    const key = `${c.providerId}:${c.symbol}`;
    if (key !== shownKey) {
      shownKey = key;
      icon.replaceChildren(...(c.symbol ? [symbolIcon(c.symbol, c.providerId)] : []));
      name.textContent = c.symbol || t('page.noChart');
    }
    symbol.disabled = !c.canSearch;
    renderQuick();
    chartType.innerHTML = CHART_TYPE_ICONS[c.chartType];
    chartType.dataset.type = c.chartType;
    syncQuote();
  };
  // The price moves with every trade: once a frame at most.
  let frame = 0;
  host.cc.onData(() => {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      syncQuote();
    });
  });
  sync();
  return { el, sync };
}
