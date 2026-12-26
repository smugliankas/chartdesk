/**
 * How the bars are drawn, as in TradingView's chart types: candles, Heikin Ashi, bars (OHLC),
 * a line or an area of the closes. Only the drawing changes: prices, indicators, alerts, the
 * legend, the magnet and replay trading always read the real bars (maintainer, 2026-12-26).
 * Each chart panel has its own, kept by the panel's place like its indicators (so tabs share
 * them per place, and backups carry them: every `chartdesk:` key is backed up).
 */
export type ChartType = 'candles' | 'heikinashi' | 'bars' | 'line' | 'area';

export const CHART_TYPES: readonly ChartType[] = ['candles', 'heikinashi', 'bars', 'line', 'area'];

const STORAGE_KEY = 'chartdesk:chartType';

/** Where a panel's chart type is saved (the first panel's without a number, like indicatorsKey). */
export function chartTypeKey(panel: number): string {
  return panel === 0 ? STORAGE_KEY : `${STORAGE_KEY}:${panel + 1}`;
}

export function loadChartType(panel: number, storage: Storage = localStorage): ChartType {
  try {
    const saved = storage.getItem(chartTypeKey(panel));
    return CHART_TYPES.includes(saved as ChartType) ? (saved as ChartType) : 'candles';
  } catch {
    return 'candles';
  }
}

export function saveChartType(panel: number, type: ChartType, storage: Storage = localStorage): void {
  try {
    storage.setItem(chartTypeKey(panel), type);
  } catch {
    /* storage unavailable: kept for this session */
  }
}
