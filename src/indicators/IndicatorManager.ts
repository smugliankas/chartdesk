import { HistogramSeries, LineSeries, LineStyle, type HistogramData, type IPriceLine, type ISeriesApi, type LineData, type SeriesType, type Time, type UTCTimestamp, type WhitespaceData } from 'lightweight-charts';
import type { ChartController } from '../chart/ChartController';
import { withAlpha } from '../chart/appearance';
import type { Candle, Timeframe } from '../types';
import { extremeBars, levelSegments, PERIOD_NAMES, PERIOD_TIMEFRAME, periodBarsBehind, periodShownOn, segmentAt, type LevelPeriod } from './levels';
import { LevelsPrimitive, type LevelLayer } from './LevelsPrimitive';
import { LiveIndicator } from './live';
import { SessionsPrimitive } from './SessionsPrimitive';
import { SessionProfilePrimitive, type SessionProfileLayer } from './SessionProfilePrimitive';
import { sessionProfiles, volumeProfile, type SessionProfile } from './volumeProfile';
import { VolumeProfilePrimitive, type ProfileLayer } from './VolumeProfilePrimitive';
import { sessionBoxes } from './sessions';
import {
  forgetSettings,
  INDICATORS,
  indicatorsKey,
  loadIndicatorDefaults,
  loadIndicators,
  macdBarColor,
  newIndicator,
  NUMBER_DEFAULTS,
  rememberedSettings,
  saveIndicatorDefaults,
  saveIndicators,
  type IndicatorConfig,
  type IndicatorKind,
} from './model';

/** Height of a new indicator pane (RSI, MACD…), in pixels; the user can drag the border to change it. */
const PANE_HEIGHT = 130;
/** The least the candles keep when indicator panes take the room. */
const MIN_CANDLES_HEIGHT = 160;
/** The time scale under the panes, roughly, for sizing them before the chart is laid out. */
const TIME_AXIS_HEIGHT = 28;

interface Drawn {
  config: IndicatorConfig;
  /** Its lines; MACD's first is the histogram. */
  series: ISeriesApi<SeriesType>[];
  /** Guide lines across its pane: RSI's 70, 50 and 30, MACD's zero. */
  priceLines: IPriceLine[];
  /** The values, one list per line (Bollinger Bands has three), kept up to date bar by bar. */
  live: LiveIndicator;
}

/** At most this often, the session boxes are worked out again while only the last bar changes. */
const SESSIONS_EVERY_MS = 1000;

/** At most this often, a period's bars are fetched again when they seem to be behind the chart. */
const REFETCH_EVERY_MS = 30_000;
/** After a failed fetch (no connection, or bars the source doesn't have), asking again waits this long. */
const RETRY_FAILED_MS = 5 * 60_000;

/** Where the daily, weekly and monthly bars for the previous highs and lows come from. */
export interface PeriodSource {
  /** Source and symbol: other bars are needed when it changes. */
  key: string;
  fetch: (tf: Timeframe) => Promise<Candle[]>;
}

/** A level in effect at a bar, for the legend: "PDH 91,250.00". */
export interface LevelValue {
  name: string;
  color: string;
  value: number;
}

/**
 * The indicators on the chart: works out their values from the chart's bars, draws them as
 * lines (over the candles, or in a pane of their own below), and keeps them up to date as bars
 * come in. The list is saved, and the same indicators show on every symbol and timeframe.
 */
export class IndicatorManager {
  private configs: IndicatorConfig[];
  /** The settings last set per kind: a new indicator of that kind starts from them. */
  private defaults = loadIndicatorDefaults();
  private drawn: Drawn[] = [];
  private times: number[] = [];
  private listeners: (() => void)[] = [];

  /** Session boxes are drawn behind the candles rather than as lines. */
  private readonly sessions: SessionsPrimitive;

  /** Previous day/week/month highs and lows, from the source's bars of those periods. */
  private readonly levels: LevelsPrimitive;
  private periodSource: PeriodSource | null = null;
  private periodBars = new Map<LevelPeriod, { bars: Candle[]; at: number; failed?: boolean }>();
  private fetching = new Set<LevelPeriod>();
  private levelLayers: LevelLayer[] = [];

  /** Volume profiles of the bars on screen: worked out again when the view or the bars change. */
  private readonly profiles: VolumeProfilePrimitive;
  private profileLayers: ProfileLayer[] = [];
  private profileFrame = 0;
  private profileListeners: (() => void)[] = [];

  /** Session volume profiles: worked out with the session boxes. */
  private readonly sessionProfiles: SessionProfilePrimitive;
  private sessionProfileLayers: SessionProfileLayer[] = [];

  /** `storageKey`: where this chart's indicators are saved (indicatorsKey: one list per chart panel). */
  constructor(
    private readonly cc: ChartController,
    private readonly storageKey = indicatorsKey(0),
  ) {
    this.configs = loadIndicators(localStorage, storageKey);
    this.profiles = new VolumeProfilePrimitive(cc);
    cc.candles.attachPrimitive(this.profiles);
    this.sessionProfiles = new SessionProfilePrimitive(cc);
    cc.candles.attachPrimitive(this.sessionProfiles);
    this.sessions = new SessionsPrimitive(cc);
    cc.candles.attachPrimitive(this.sessions);
    this.levels = new LevelsPrimitive(cc);
    cc.candles.attachPrimitive(this.levels);
    cc.chart.timeScale().subscribeVisibleLogicalRangeChange(() => this.scheduleProfiles());
    this.build();
    cc.onData((change) => (change === 'all' ? this.recompute(true) : this.recompute(false)));
    // The scales' text follows the theme.
    cc.onAppearance(() => {
      for (const d of this.drawn) {
        if (INDICATORS[d.config.kind].pane === 'own') d.series[0]?.priceScale().applyOptions({ textColor: this.scaleText(d.config) });
      }
    });
  }

  get list(): readonly IndicatorConfig[] {
    return this.configs;
  }

  /** Called when indicators are added, removed or changed (for the legend). */
  onChange(fn: () => void): void {
    this.listeners.push(fn);
  }

  /** A new indicator: with the settings last set on one of its kind, if any, else the defaults. */
  add(kind: IndicatorKind): IndicatorConfig {
    const config = newIndicator(kind, this.configs, Math.random().toString(36).slice(2, 10), this.defaults[kind]);
    this.configs = [...this.configs, config];
    this.commit();
    return config;
  }

  remove(id: string): void {
    this.configs = this.configs.filter((c) => c.id !== id);
    this.commit();
  }

  /**
   * Changes an indicator's settings. They are remembered for its kind, so one added later (after
   * this one is removed, say) comes back with them; showing or hiding it is not a setting.
   */
  update(id: string, patch: Partial<IndicatorConfig>): void {
    this.configs = this.configs.map((c) => (c.id === id ? { ...c, ...patch } : c));
    const changed = this.configs.find((c) => c.id === id);
    if (changed && Object.keys(patch).some((k) => k !== 'hidden')) {
      this.defaults = { ...this.defaults, [changed.kind]: rememberedSettings(changed) };
      saveIndicatorDefaults(this.defaults);
    }
    this.commit();
  }

  /**
   * Puts the built-in defaults back on an indicator and forgets the settings remembered for its
   * kind. It keeps its place, its id (its alerts stay with it) and whether it is shown.
   */
  resetToDefaults(id: string): void {
    const config = this.configs.find((c) => c.id === id);
    if (!config) return;
    this.defaults = forgetSettings(this.defaults, config.kind);
    saveIndicatorDefaults(this.defaults);
    const others = this.configs.filter((c) => c.id !== id);
    const fresh = newIndicator(config.kind, others, id);
    if (config.hidden) fresh.hidden = true;
    this.configs = this.configs.map((c) => (c.id === id ? fresh : c));
    this.commit();
  }

  /**
   * The values of each indicator at a time (the bar under the crosshair), or at the last bar.
   * One value per line; null where there is none.
   */
  valuesAt(time?: number): Map<string, (number | null)[]> {
    const i = time === undefined ? this.times.length - 1 : indexOf(this.times, time);
    const out = new Map<string, (number | null)[]>();
    for (const d of this.drawn) out.set(d.config.id, d.live.lines.map((l) => (i >= 0 ? (l[i] ?? null) : null)));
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

  /**
   * Where the previous highs and lows come from: the chart's source and symbol. Called after
   * each load; a new source or symbol drops the bars kept for the old one.
   */
  setPeriodSource(source: PeriodSource | null): void {
    if (source?.key !== this.periodSource?.key) {
      this.periodBars.clear();
      this.fetching.clear();
    }
    this.periodSource = source;
    this.updateLevels(this.cc.candlesView());
  }

  /** The previous highs and lows in effect at a bar (or the last), for the legend. */
  levelValuesAt(id: string, time?: number): LevelValue[] {
    const t = time ?? this.times[this.times.length - 1];
    const out: LevelValue[] = [];
    if (t === undefined) return out;
    for (const layer of this.levelLayers) {
      if (layer.config.id !== id) continue;
      const s = segmentAt(layer.segments, t);
      if (!s) continue;
      const names = PERIOD_NAMES[layer.period];
      out.push({ name: names.high, color: layer.color, value: s.high }, { name: names.low, color: layer.color, value: s.low });
    }
    return out;
  }

  /** A volume profile's POC, VAH and VAL, for the legend. */
  profileValues(id: string): LevelValue[] {
    const layer = this.profileLayers.find((l) => l.config.id === id);
    if (!layer) return [];
    const { config, profile } = layer;
    const poc = profile.rows[profile.poc];
    const area = withAlpha(config.color, 0.9);
    return [
      { name: 'POC', color: config.color3 ?? config.color, value: (poc.low + poc.high) / 2 },
      { name: 'VAH', color: area, value: profile.rows[profile.vaHigh].high },
      { name: 'VAL', color: area, value: profile.rows[profile.vaLow].low },
    ];
  }

  /**
   * The POC, VAH and VAL of the session under the crosshair (the latest one started there, as
   * London and New York overlap), or of the last session before it; at the last bar without one.
   */
  sessionProfileValues(id: string, time?: number): LevelValue[] {
    const layer = this.sessionProfileLayers.find((l) => l.config.id === id);
    const t = time ?? this.times[this.times.length - 1];
    if (!layer || t === undefined) return [];
    let found: SessionProfile | undefined;
    for (const p of layer.profiles) if (p.from <= t && (!found || p.from >= found.from)) found = p;
    if (!found) return [];
    const { config } = layer;
    const { profile } = found;
    const poc = profile.rows[profile.poc];
    const area = withAlpha(config.color, 0.9);
    return [
      { name: 'POC', color: config.color3 ?? config.color, value: (poc.low + poc.high) / 2 },
      { name: 'VAH', color: area, value: profile.rows[profile.vaHigh].high },
      { name: 'VAL', color: area, value: profile.rows[profile.vaLow].low },
    ];
  }

  /** Called when a volume profile changes with the view (for the legend's values). */
  onProfiles(fn: () => void): void {
    this.profileListeners.push(fn);
  }

  /** Number format for an indicator's values: like the prices, or two decimals for RSI. */
  format(config: IndicatorConfig, v: number): string {
    return INDICATORS[config.kind].percent ? v.toFixed(2) : v.toFixed(this.cc.pricePrecision);
  }

  // --- drawing -------------------------------------------------------------------------

  private commit(): void {
    saveIndicators(this.configs, localStorage, this.storageKey);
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
        next.push({ ...old, config, live: new LiveIndicator(config) });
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
    const info = INDICATORS[config.kind];
    const own = info.pane === 'own';
    const paneIndex = own ? chart.panes().length : 0;
    const precision = this.cc.pricePrecision;
    const options = {
      priceLineVisible: false,
      ...(info.percent
        ? {
            priceFormat: { type: 'price' as const, precision: 2, minMove: 0.01 },
            // RSI and the Stochastic always show 0 to 100, whatever the lines do.
            autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }),
          }
        : // MACD and ATR are in price units: the prices' decimals.
          { priceFormat: { type: 'price' as const, precision, minMove: 10 ** -precision } }),
    };
    // Each line's own eased auto-fit (smooth scrolling); a 0–100 pane keeps its fixed range.
    const eased = () => (info.percent ? {} : { autoscaleInfoProvider: this.cc.motion.autoscale() });
    // A new pane takes its room from the candles': the indicator panes already there keep their
    // heights. Before the chart is laid out (opening with saved indicators) its element's
    // height stands in for the panes'.
    const laidOut = chart.panes().reduce((h, p) => h + p.getHeight(), 0);
    const total = laidOut > 0 ? laidOut : chart.chartElement().clientHeight - TIME_AXIS_HEIGHT;
    const kept = own ? chart.panes().slice(1).map((p) => [p, p.getHeight() || PANE_HEIGHT] as const) : [];
    const series: ISeriesApi<SeriesType>[] = [];
    for (let k = 0; k < lineCount(config); k++) {
      series.push(
        config.kind === 'macd' && k === 0
          ? chart.addSeries(HistogramSeries, { ...options, ...eased() }, paneIndex)
          : chart.addSeries(LineSeries, { ...options, ...eased(), crosshairMarkerVisible: false }, paneIndex),
      );
    }
    const priceLines: IPriceLine[] = [];
    if (own) {
      series[0].priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.08 }, textColor: this.scaleText(config) });
      // The panes share the height in proportion to their stretch factors: given in pixels here.
      const panes = [...kept, [series[0].getPane(), PANE_HEIGHT] as const];
      const rest = total - panes.reduce((h, [, x]) => h + x, 0);
      chart.panes()[0].setStretchFactor(Math.max(rest, MIN_CANDLES_HEIGHT));
      for (const [pane, height] of panes) pane.setStretchFactor(height);
    }
    for (const level of info.guides ?? []) {
      priceLines.push(
        series[0].createPriceLine({
          price: level,
          color: '',
          lineWidth: 1,
          lineStyle: isMiddle(level) ? LineStyle.Dotted : LineStyle.Dashed,
          axisLabelVisible: !!info.percent,
          axisLabelColor: 'rgba(0, 0, 0, 0)',
        }),
      );
    }
    this.style(series, priceLines, config);
    return { config, series, priceLines, live: new LiveIndicator(config) };
  }

  /**
   * An indicator pane's scale text. A 0-to-100 scale shows its guide lines (70, 50, 30) instead
   * of its own round numbers; the others show theirs. Set on every pane: the chart passes one
   * pane's scale options on to the panes made after it.
   */
  private scaleText(config: IndicatorConfig): string {
    return INDICATORS[config.kind].percent ? 'rgba(0, 0, 0, 0)' : this.cc.themeColors.text;
  }

  /** Colors, widths and visibility from the settings. */
  private style(series: ISeriesApi<SeriesType>[], priceLines: IPriceLine[], config: IndicatorConfig): void {
    series.forEach((s, k) => {
      const band = config.kind === 'bb' && k > 0;
      const maLine = config.kind === 'ma' ? config.lines![k] : null;
      if (config.kind === 'macd' && k === 0) {
        // The histogram: each bar has its own color.
        s.applyOptions({ visible: !config.hidden, lastValueVisible: false });
        return;
      }
      const second = (config.kind === 'macd' && k === 2) || ((config.kind === 'stoch' || config.kind === 'supertrend') && k === 1);
      s.applyOptions({
        color: maLine ? maLine.color : band ? withAlpha(config.color, 0.75) : second ? (config.color2 ?? config.color) : config.color,
        lineWidth: config.width as 1 | 2 | 3 | 4,
        // A Moving Averages line turned off in the settings is not drawn.
        visible: !config.hidden && (!maLine || maLine.on),
        lastValueVisible: !band && this.labelShown(config, k),
      });
    });
    priceLines.forEach((line) => {
      const level = line.options().price;
      line.applyOptions({ color: withAlpha(config.kind === 'rsi' ? config.color : '#8a8a8a', isMiddle(level) ? 0.25 : 0.45), axisLabelTextColor: withAlpha(config.kind === 'rsi' ? config.color : '#8a8a8a', 0.85) });
    });
  }

  /**
   * The Sessions and ICT Killzones boxes, on charts of an hour a bar or less (on longer bars a
   * session is one or two bars, and the boxes say nothing).
   */
  private updateSessions(candles: readonly Candle[]): void {
    this.updateLevels(candles);
    if (this.cc.intervalSeconds > 3600) {
      this.sessionProfileLayers = [];
      this.sessionProfiles.set([]);
      return this.sessions.set([]);
    }
    this.sessionProfileLayers = this.configs
      .filter((c) => c.kind === 'svp' && c.sessions && !c.hidden)
      .map((config) => ({
        config,
        profiles: sessionProfiles(candles, config.sessions!, config.zone ?? 'America/New_York', config.length, config.valueArea ?? NUMBER_DEFAULTS.valueArea),
      }));
    this.sessionProfiles.set(this.sessionProfileLayers);
    this.sessions.set(
      this.configs
        .filter((c) => (c.kind === 'sessions' || c.kind === 'killzones') && c.sessions)
        .map((config) => ({ config, boxes: sessionBoxes(candles, config.sessions!, config.zone ?? 'America/New_York') })),
    );
  }

  /**
   * The previous highs and lows of the periods turned on, up to the chart's last bar (in a
   * replay, the last bar shown). Bars of a period not fetched yet, or behind the chart (a new
   * day has started since), are fetched; the levels are drawn again when they come.
   */
  private updateLevels(candles: readonly Candle[]): void {
    const last = candles[candles.length - 1]?.time;
    const layers: LevelLayer[] = [];
    for (const config of this.configs) {
      if (config.kind !== 'levels') continue;
      for (const def of config.levels ?? []) {
        if (!def.on || !periodShownOn(def.period, this.cc.intervalSeconds) || last === undefined) continue;
        const kept = this.periodBars.get(def.period);
        const age = kept ? Date.now() - kept.at : 0;
        if (!kept || (kept.failed ? age >= RETRY_FAILED_MS : periodBarsBehind(def.period, kept.bars, last) && age >= REFETCH_EVERY_MS)) this.fetchPeriod(def.period);
        if (!kept) continue;
        const segments = levelSegments(kept.bars, last);
        // The lines start at the bars that made the high and the low: the running period's,
        // and with "Past periods" the earlier ones' too.
        for (const s of config.history ? segments : segments.slice(-1)) Object.assign(s, extremeBars(candles, s.prev, s.from));
        layers.push({ config, period: def.period, color: def.color, segments });
      }
    }
    this.levelLayers = layers;
    this.levels.set(layers, last);
  }

  /** Works the volume profiles out once in the next frame, however often the view moves before it. */
  private scheduleProfiles(): void {
    if (this.profileFrame) return;
    this.profileFrame = requestAnimationFrame(() => {
      this.profileFrame = 0;
      this.updateProfiles();
    });
  }

  private updateProfiles(): void {
    const range = this.cc.chart.timeScale().getVisibleLogicalRange();
    const candles = this.cc.candlesView();
    const layers: ProfileLayer[] = [];
    for (const config of this.configs) {
      if (config.kind !== 'vp' || config.hidden || !range) continue;
      const profile = volumeProfile(candles, range.from, range.to, config.length, config.valueArea ?? NUMBER_DEFAULTS.valueArea);
      if (profile) layers.push({ config, profile });
    }
    const key = (list: ProfileLayer[]) => list.map((l) => `${l.config.id} ${l.profile.poc} ${l.profile.vaLow} ${l.profile.vaHigh} ${l.profile.rows[0]?.low} ${l.profile.rows[l.profile.rows.length - 1]?.high}`).join();
    const changed = key(layers) !== key(this.profileLayers);
    this.profileLayers = layers;
    this.profiles.set(layers);
    if (changed) for (const fn of this.profileListeners) fn();
  }

  private fetchPeriod(period: LevelPeriod): void {
    const source = this.periodSource;
    if (!source || this.fetching.has(period)) return;
    this.fetching.add(period);
    const done = (bars: Candle[], failed = false) => {
      if (this.periodSource?.key !== source.key) return; // another symbol since
      this.fetching.delete(period);
      this.periodBars.set(period, { bars, at: Date.now(), failed });
      this.updateLevels(this.cc.candlesView());
      for (const fn of this.listeners) fn(); // the legend shows the levels
    };
    source.fetch(PERIOD_TIMEFRAME[period]).then(
      (bars) => done([...bars].sort((a, b) => a.time - b.time)),
      // No connection, or not available from this source: no levels for now, asked again later.
      () => done([], true),
    );
  }

  private sessionsAt = 0;
  private valueLabels = true;

  /**
   * Whether a line's last value shows on the price scale. Supertrend's two lines take turns:
   * only the one in effect at the last bar shows its price.
   */
  private labelShown(config: IndicatorConfig, k: number): boolean {
    if (!this.valueLabels) return false;
    if (config.kind !== 'supertrend') return true;
    const line = this.drawn.find((d) => d.config.id === config.id)?.live.lines[k];
    return !line || line.length === 0 || line[line.length - 1] !== null;
  }

  /** Shows or hides the indicators' value labels on the price scale. */
  setValueLabels(on: boolean): void {
    if (on === this.valueLabels) return;
    this.valueLabels = on;
    this.levels.setValueLabels(on);
    this.profiles.setValueLabels(on);
    for (const d of this.drawn) this.style(d.series, d.priceLines, d.config);
  }

  /**
   * Works the values out again. `all`: every bar, and the lines get all of them. Otherwise only
   * the last bar changed (a live price) or a bar was added: just those bars are worked out
   * again and given to the lines.
   */
  private recompute(all: boolean): void {
    const candles = this.cc.candlesView();
    const before = this.times.length;
    // Only the end changed when the bars up to the old last one are the same ones.
    const tail =
      !all &&
      before > 0 &&
      candles.length >= before &&
      candles.length - before <= 1 &&
      candles[before - 1].time === this.times[before - 1] &&
      this.drawn.every((d) => d.live.lines.length > 0 || lineCount(d.config) === 0);
    const from = tail ? before - 1 : 0;
    if (tail) {
      for (let i = from; i < candles.length; i++) this.times[i] = candles[i].time;
    } else {
      this.times = candles.map((c) => c.time);
    }

    // Session boxes span many bars: worked out with every reload, with each new bar, and at most
    // once a second while the last bar moves.
    const now = Date.now();
    if (!tail || candles.length !== before || now - this.sessionsAt >= SESSIONS_EVERY_MS) {
      this.sessionsAt = now;
      this.updateSessions(candles);
    }
    this.scheduleProfiles();

    const precision = this.cc.pricePrecision;
    for (const d of this.drawn) {
      const lines = tail ? d.live.update(candles, from) : d.live.full(candles);
      // Over the candles, values show with the prices' decimals (known once bars are loaded).
      if (!tail && !INDICATORS[d.config.kind].percent) {
        for (const s of d.series) s.applyOptions({ priceFormat: { type: 'price', precision, minMove: 10 ** -precision } });
      }
      d.series.forEach((s, k) => {
        const values = lines[k];
        if (!values || (values.length === 0 && candles.length > 0)) {
          if (!tail) s.setData([]); // a line turned off
          return;
        }
        // MACD's histogram: each bar colored by its side of zero and whether it grows.
        // Supertrend's lines break where the trend turns: the chart would join a line across its
        // gap, so the point before a gap is transparent (a segment takes its first point's color).
        const breaks = d.config.kind === 'supertrend';
        const at =
          d.config.kind === 'macd' && k === 0
            ? (i: number) => bar(this.times[i], values[i], values[i - 1] ?? null)
            : (i: number) => point(this.times[i], values[i], breaks && values[i + 1] === null);
        if (!tail) s.setData(values.map((_, i) => at(i)));
        else {
          // A turn on the last bar changes the bar before it too.
          const start = breaks ? Math.max(0, from - 1) : from;
          for (let i = start; i < values.length; i++) s.update(at(i), i < before - 1);
        }
        if (breaks) s.applyOptions({ lastValueVisible: this.labelShown(d.config, k) });
      });
    }
  }
}

/** How many lines an indicator draws (sessions draw boxes, no lines; MACD's histogram counts). */
function lineCount(c: IndicatorConfig): number {
  if (c.kind === 'bb' || c.kind === 'macd') return 3;
  if (c.kind === 'stoch' || c.kind === 'supertrend') return 2;
  if (c.kind === 'ma') return (c.lines ?? []).length;
  return c.kind === 'sessions' || c.kind === 'killzones' || c.kind === 'levels' || c.kind === 'vp' || c.kind === 'svp' ? 0 : 1;
}

/** The middle guide (RSI's and the Stochastic's 50, MACD's zero): fainter, dotted. */
function isMiddle(level: number): boolean {
  return level === 50 || level === 0;
}

function bar(time: number, value: number | null, previous: number | null): HistogramData<Time> | WhitespaceData<Time> {
  return value === null ? { time: time as UTCTimestamp } : { time: time as UTCTimestamp, value, color: macdBarColor(value, previous) };
}

function point(time: number, value: number | null, beforeGap = false): LineData<Time> | WhitespaceData<Time> {
  if (value === null) return { time: time as UTCTimestamp };
  return beforeGap ? { time: time as UTCTimestamp, value, color: 'transparent' } : { time: time as UTCTimestamp, value };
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
