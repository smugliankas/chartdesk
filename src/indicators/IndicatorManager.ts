import { LineSeries, LineStyle, type ISeriesApi, type LineData, type Time, type UTCTimestamp, type WhitespaceData } from 'lightweight-charts';
import type { ChartController } from '../chart/ChartController';
import { withAlpha } from '../chart/appearance';
import type { Candle } from '../types';
import { bollinger, ema, rsi, sma, sourceOf, vwap } from './math';
import { INDICATORS, loadIndicators, newIndicator, saveIndicators, type IndicatorConfig, type IndicatorKind } from './model';

/** Height of a new indicator pane (RSI), in pixels; the user can drag the border to change it. */
const PANE_HEIGHT = 130;

interface Drawn {
  config: IndicatorConfig;
  series: ISeriesApi<'Line'>[];
  /** One list of values per line (Bollinger Bands has three), one value per bar. */
  lines: (number | null)[][];
}

/**
 * The indicators on the chart: works out their values from the chart's bars, draws them as
 * lines (over the candles, or in a pane of their own below), and keeps them up to date as bars
 * come in. The list is saved, and the same indicators show on every symbol and timeframe.
 */
export class IndicatorManager {
  private configs: IndicatorConfig[] = loadIndicators();
  private drawn: Drawn[] = [];
  private times: number[] = [];
  private listeners: (() => void)[] = [];

  constructor(private readonly cc: ChartController) {
    this.build();
    cc.onData((change) => (change === 'all' ? this.recompute(true) : this.recompute(false)));
  }

  get list(): readonly IndicatorConfig[] {
    return this.configs;
  }

  /** Called when indicators are added, removed or changed (for the legend). */
  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  add(kind: IndicatorKind): IndicatorConfig {
    const config = newIndicator(kind, this.configs, Math.random().toString(36).slice(2, 10));
    this.configs = [...this.configs, config];
    this.commit();
    return config;
  }

  remove(id: string): void {
    this.configs = this.configs.filter((c) => c.id !== id);
    this.commit();
  }

  update(id: string, patch: Partial<IndicatorConfig>): void {
    this.configs = this.configs.map((c) => (c.id === id ? { ...c, ...patch } : c));
    this.commit();
  }

  /**
   * The values of each indicator at a time (the bar under the crosshair), or at the last bar.
   * One value per line; null where there is none.
   */
  valuesAt(time?: number): Map<string, (number | null)[]> {
    const i = time === undefined ? this.times.length - 1 : indexOf(this.times, time);
    const out = new Map<string, (number | null)[]>();
    for (const d of this.drawn) out.set(d.config.id, d.lines.map((l) => (i >= 0 ? (l[i] ?? null) : null)));
    return out;
  }

  /** The element of the pane an indicator is drawn in (for placing its legend row). */
  paneElement(id: string): HTMLElement | null {
    return this.drawn.find((d) => d.config.id === id)?.series[0]?.getPane().getHTMLElement() ?? null;
  }

  /** Number format for an indicator's values: like the prices, or two decimals for RSI. */
  format(config: IndicatorConfig, v: number): string {
    return INDICATORS[config.kind].pane === 'own' ? v.toFixed(2) : v.toFixed(this.cc.pricePrecision);
  }

  // --- drawing -------------------------------------------------------------------------

  private commit(): void {
    saveIndicators(this.configs);
    this.build();
    for (const fn of this.listeners) fn();
  }

  /** Takes all the lines off the chart and draws them again from the settings. */
  private build(): void {
    const chart = this.cc.chart;
    // Pane heights the user dragged to, kept across the rebuild.
    const heights = new Map<string, number>();
    for (const d of this.drawn) {
      const pane = d.series[0]?.getPane();
      if (pane && pane.paneIndex() > 0) heights.set(d.config.id, pane.getHeight());
    }
    for (const d of this.drawn) for (const s of d.series) chart.removeSeries(s);
    // Panes left empty by removed indicators go too (from the bottom, so the numbers hold).
    for (let i = chart.panes().length - 1; i > 0; i--) if (chart.panes()[i].getSeries().length === 0) chart.removePane(i);

    let nextPane = 1;
    this.drawn = this.configs.map((config) => {
      const own = INDICATORS[config.kind].pane === 'own';
      const pane = own ? nextPane++ : 0;
      const lineCount = config.kind === 'bb' ? 3 : config.kind === 'ma' ? (config.lines ?? []).length : 1;
      const series: ISeriesApi<'Line'>[] = [];
      for (let k = 0; k < lineCount; k++) {
        const band = config.kind === 'bb' && k > 0;
        const maLine = config.kind === 'ma' ? config.lines![k] : null;
        series.push(
          chart.addSeries(
            LineSeries,
            {
              color: maLine ? maLine.color : band ? withAlpha(config.color, 0.75) : config.color,
              lineWidth: config.width as 1 | 2 | 3 | 4,
              // A Moving Averages line turned off in the settings is not drawn.
              visible: !config.hidden && (!maLine || maLine.on),
              priceLineVisible: false,
              lastValueVisible: !band,
              crosshairMarkerVisible: false,
              ...(own
                ? {
                    priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
                    // RSI always shows 0 to 100, whatever the line does.
                    autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
                  }
                : { priceFormat: { type: 'price', precision: this.cc.pricePrecision, minMove: 10 ** -this.cc.pricePrecision } }),
            },
            pane,
          ),
        );
      }
      if (own) series[0].priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.08 } });
      if (config.kind === 'rsi') {
        for (const level of [70, 50, 30]) {
          series[0].createPriceLine({
            price: level,
            color: withAlpha(config.color, level === 50 ? 0.25 : 0.45),
            lineWidth: 1,
            lineStyle: level === 50 ? LineStyle.Dotted : LineStyle.Dashed,
            axisLabelVisible: false,
          });
        }
      }
      return { config, series, lines: [] };
    });
    // Indicator panes keep their height; a new one gets a sensible one, the chart the rest.
    for (const d of this.drawn) {
      const pane = d.series[0].getPane();
      if (pane.paneIndex() > 0) pane.setHeight(heights.get(d.config.id) ?? PANE_HEIGHT);
    }
    this.recompute(true);
  }

  /** Works the values out again; `all`: give the lines all of them, else only the last bar. */
  private recompute(all: boolean): void {
    const candles = this.cc.allCandles();
    const grew = candles.length !== this.times.length;
    this.times = candles.map((c) => c.time);
    const precision = this.cc.pricePrecision;
    for (const d of this.drawn) {
      d.lines = compute(d.config, candles);
      // Over the candles, values show with the prices' decimals (known once bars are loaded).
      if (all && INDICATORS[d.config.kind].pane === 'main') {
        for (const s of d.series) s.applyOptions({ priceFormat: { type: 'price', precision, minMove: 10 ** -precision } });
      }
      d.series.forEach((s, k) => {
        const values = d.lines[k];
        if (values.length === 0 && candles.length > 0) {
          if (all) s.setData([]); // a line turned off
          return;
        }
        if (all || values.length === 0) s.setData(values.map((v, i) => point(this.times[i], v)));
        else {
          // A new bar: the one before it is final now, so give it its last value too.
          const last = values.length - 1;
          if (grew && last > 0 && values[last - 1] !== null) s.update(point(this.times[last - 1], values[last - 1]));
          s.update(point(this.times[last], values[last]));
        }
      });
    }
  }
}

function compute(c: IndicatorConfig, candles: readonly Candle[]): (number | null)[][] {
  const src = sourceOf(candles, c.source);
  switch (c.kind) {
    case 'ma':
      // Lines turned off are skipped (an empty list), so they cost nothing.
      return (c.lines ?? []).map((l) => (!l.on ? [] : l.type === 'ema' ? ema(src, l.length) : sma(src, l.length)));
    case 'rsi':
      return [rsi(src, c.length)];
    case 'vwap':
      return [vwap(candles, c.source)];
    case 'bb': {
      const b = bollinger(src, c.length, c.mult);
      return [b.basis, b.upper, b.lower];
    }
  }
}

function point(time: number, value: number | null): LineData<Time> | WhitespaceData<Time> {
  return value === null ? { time: time as UTCTimestamp } : { time: time as UTCTimestamp, value };
}

/** Index of a bar's time in a sorted list, or -1. */
function indexOf(times: readonly number[], time: number): number {
  let lo = 0;
  let hi = times.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid] === time) return mid;
    if (times[mid] < time) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}
