import { CHART_TYPES } from '../chart/chartType';
import { t } from '../i18n';
import { symbolIcon } from '../symbols/icon';
import { TF_LABELS, TIMEFRAMES } from '../types';
import { CHART_TYPE_ICONS, CHART_TYPE_NAMES } from '../ui/chartTypeButton';
import { menuJustClosedBy, showContextMenu } from '../ui/contextMenu';
import { ICONS } from '../ui/tools';
import type { MobileHost } from './host';
import { dayChange, signedPercent } from './quote';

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

  const timeframe = button('m-timeframe', t('page.timeframe'));
  timeframe.addEventListener('click', () => {
    if (menuJustClosedBy(timeframe)) return;
    const now = host.chart().timeframe;
    const r = timeframe.getBoundingClientRect();
    showContextMenu(
      r.left,
      r.bottom + 4,
      [{ heading: t('page.timeframe') }, ...TIMEFRAMES.map((tf) => ({ label: TF_LABELS[tf], checked: tf === now, action: () => host.pickTimeframe(tf) }))],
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

  el.append(symbol, timeframe, chartType, indicators);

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
    timeframe.innerHTML = `<span>${TF_LABELS[c.timeframe]}</span>${ICONS.chevronDown}`;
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
