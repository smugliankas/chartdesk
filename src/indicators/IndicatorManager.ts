import { LineSeries, LineStyle, type IPriceLine, type ISeriesApi, type LineData, type Time, type UTCTimestamp, type WhitespaceData } from 'lightweight-charts';
import type { ChartController } from '../chart/ChartController';
import { withAlpha } from '../chart/appearance';
import type { Candle } from '../types';
import { bollinger, ema, rsi, sma, sourceOf, vwap } from './math';
import { SessionsPrimitive } from './SessionsPrimitive';
import { sessionBoxes } from './sessions';
import { INDICATORS, loadIndicators, newIndicator, saveIndicators, type IndicatorConfig, type IndicatorKind } from './model';

/** Height of a new indicator pane (RSI), in pixels; the user can drag the border to change it. */
const PANE_HEIGHT = 130;

interface Drawn {
  config: IndicatorConfig;
  series: ISeriesApi<'Line'>[];
  /** RSI's 70, 50 and 30 levels. */
  priceLines: IPriceLine[];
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

  /** Session boxes are drawn behind the candles rather than as lines. */
  private readonly sessions: SessionsPrimitive;

  constructor(private readonly cc: ChartController) {
    this.sessions = new SessionsPrimitive(cc);
    cc.candles.attachPrimitive(this.sessions);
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

  /**
   * Where the pane an indicator is drawn in starts, in pixels from the top of the chart (for its
   * legend row): the heights of the panes above it and the 1px borders between them, as the
   * chart itself counts them. Null when it is not in a pane of its own.
   */
  paneTop(id: string): number | null {
    const index = this.drawn.find((d) => d.config.id === id)?.series[0]?.getPane().paneIndex() ?? 0;
    if (index <= 0) return null;
    const panes = this.cc.chart.panes();
    let top = 0;
    for (let i = 0; i < index; i++) top += panes[i].getHeight() + 1;
    return top;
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

  /**
   * Brings the lines on the chart in line with the settings. Only what changed is touched: an
   * indicator added or taken out gets or loses its lines, a changed one gets new colors or
   * widths in place, and the others (and their panes, with the height the user gave them) stay
   * as they are.
   */
  private build(): void {
    const chart = this.cc.chart;
    const before = new Map(this.drawn.map((d) => [d.config.id, d]));
    const next: Drawn[] = [];
    for (const config of this.configs) {
      const old = before.get(config.id);
      if (old && old.series.length === lineCount(config) && old.config.kind === config.kind) {
        before.delete(config.id);
        this.style(old.series, old.priceLines, config);
        next.push({ ...old, config });
      } else next.push(this.create(config));
    }
    // Indicators taken out (or rebuilt above): their lines go, and a pane left empty with them.
    for (const d of before.values()) {
      if (this.drawn.includes(d) && !next.some((n) => n.series === d.series)) {
        const pane = d.series[0]?.getPane();
        for (const s of d.series) chart.removeSeries(s);
        if (pane && pane.paneIndex() > 0 && pane.getSeries().length === 0) chart.removePane(pane.paneIndex());
      }
    }
    this.drawn = next;
    this.recompute(true);
  }

  /** The lines of a new indicator, over the candles or in a new pane at the bottom. */
  private create(config: IndicatorConfig): Drawn {
    const chart = this.cc.chart;
    const own = INDICATORS[config.kind].pane === 'own';
    const paneIndex = own ? chart.panes().length : 0;
    const series: ISeriesApi<'Line'>[] = [];
    for (let k = 0; k < lineCount(config); k++) {
      series.push(
        chart.addSeries(
          LineSeries,
          {
            priceLineVisible: false,
            crosshairMarkerVisible: false,
            ...(own
              ? {
                  priceFormat: { type: 'price', precision: 2, minMove: 0.01 },
                  // RSI always shows 0 to 100, whatever the line does.
                  autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
                }
              : { priceFormat: { type: 'price', precision: this.cc.pricePrecision, minMove: 10 ** -this.cc.pricePrecision } }),
          },
          paneIndex,
        ),
      );
    }
    const priceLines: IPriceLine[] = [];
    if (own) {
      series[0].priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.08 } });
      series[0].getPane().setHeight(PANE_HEIGHT);
    }
    if (config.kind === 'rsi') {
      for (const level of [70, 50, 30]) {
        priceLines.push(
          series[0].createPriceLine({
            price: level,
            color: '',
            lineWidth: 1,
            lineStyle: level === 50 ? LineStyle.Dotted : LineStyle.Dashed,
            axisLabelVisible: false,
          }),
        );
      }
    }
    this.style(series, priceLines, config);
    return { config, series, priceLines, lines: [] };
  }

  /** Colors, widths and visibility from the settings. */
  private style(series: ISeriesApi<'Line'>[], priceLines: IPriceLine[], config: IndicatorConfig): void {
    series.forEach((s, k) => {
      const band = config.kind === 'bb' && k > 0;
      const maLine = config.kind === 'ma' ? config.lines![k] : null;
      s.applyOptions({
        color: maLine ? maLine.color : band ? withAlpha(config.color, 0.75) : config.color,
        lineWidth: config.width as 1 | 2 | 3 | 4,
        // A Moving Averages line turned off in the settings is not drawn.
        visible: !config.hidden && (!maLine || maLine.on),
        lastValueVisible: !band,
      });
    });
    priceLines.forEach((line) => {
      const level = line.options().price;
      line.applyOptions({ color: withAlpha(config.color, level === 50 ? 0.25 : 0.45) });
    });
  }

  /**
   * The session boxes, on charts of an hour a bar or less (on longer bars a session is one or
   * two bars, and the boxes say nothing). Killzones count only while they are turned on.
   */
  private updateSessions(candles: readonly Candle[]): void {
    const config = this.configs.find((c) => c.kind === 'sessions') ?? null;
    if (!config?.sessions || this.cc.intervalSeconds > 3600) return this.sessions.set([], null);
    const sessions = config.sessions.map((x) => ({ ...x, on: x.on && (!x.killzone || !!config.killzones) }));
    this.sessions.set(sessionBoxes(candles, sessions, config.zone ?? 'America/New_York'), config);
  }

  /** Works the values out again; `all`: give the lines all of them, else only the last bar. */
  private recompute(all: boolean): void {
    const candles = this.cc.allCandles();
    const grew = candles.length !== this.times.length;
    this.times = candles.map((c) => c.time);
    this.updateSessions(candles);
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

/** How many lines an indicator draws (sessions draw boxes, no lines). */
function lineCount(c: IndicatorConfig): number {
  return c.kind === 'bb' ? 3 : c.kind === 'ma' ? (c.lines ?? []).length : c.kind === 'sessions' ? 0 : 1;
}

function compute(c: IndicatorConfig, candles: readonly Candle[]): (number | null)[][] {
  const src = sourceOf(candles, c.source);
  switch (c.kind) {
    case 'ma':
      // Lines turned off are skipped (an empty list), so they cost nothing.
      return (c.lines ?? []).map((l) => (!l.on ? [] : l.type === 'ema' ? ema(src, l.length) : sma(src, l.length)));
    case 'rsi':
      return [rsi(src, c.length)];
    case 'sessions':
      return [];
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
