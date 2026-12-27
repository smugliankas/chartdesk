import { CHART_TYPES, type ChartType } from '../chart/chartType';
import { t } from '../i18n';
import { menuJustClosedBy, showContextMenu } from './contextMenu';
import { ICONS } from './tools';

/** Each chart type's name, in the UI's language. */
export const CHART_TYPE_NAMES: Record<ChartType, () => string> = {
  candles: () => t('app.chartCandles'),
  heikinashi: () => t('app.chartHeikinAshi'),
  bars: () => t('app.chartBars'),
  line: () => t('app.chartLine'),
  area: () => t('app.chartArea'),
};

export const CHART_TYPE_ICONS: Record<ChartType, string> = {
  candles: ICONS.chartCandles,
  heikinashi: ICONS.chartHeikinAshi,
  bars: ICONS.chartBars,
  line: ICONS.chartLine,
  area: ICONS.chartArea,
};

/**
 * The chart type button in the top bar, next to the timeframes (TradingView's place and look,
 * option A of three; maintainer, 2026-12-26): the active panel's type as an icon, a click opens
 * the five types. Returns a function that shows the active panel's type again.
 */
export function createChartTypeButton(button: HTMLButtonElement, current: () => ChartType, pick: (type: ChartType) => void): () => void {
  const sync = (): void => {
    const type = current();
    button.innerHTML = CHART_TYPE_ICONS[type];
    button.title = `${t('app.chartType')}: ${CHART_TYPE_NAMES[type]()}`;
    button.setAttribute('aria-label', t('app.chartType'));
    button.dataset.type = type;
  };
  button.addEventListener('click', () => {
    if (menuJustClosedBy(button)) return; // a second click closes the menu
    const r = button.getBoundingClientRect();
    const now = current();
    showContextMenu(
      r.left,
      r.bottom + 4,
      CHART_TYPES.map((type) => ({
        label: CHART_TYPE_NAMES[type](),
        icon: CHART_TYPE_ICONS[type],
        checked: type === now,
        action: () => {
          pick(type);
          sync();
        },
      })),
      undefined,
      { opener: button },
    );
  });
  sync();
  return sync;
}
