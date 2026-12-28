import { formatDateTime, MONTHS } from '../format';
import {
  AreaSeries,
  BarSeries,
  CandlestickSeries,
  createChartEx,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  TickMarkType,
  type AutoscaleInfo,
  type CandlestickData,
  type IChartApi,
  type ISeriesApi,
  type Logical,
  type Time,
  type UTCTimestamp,
  type SeriesPartialOptions,
  type WhitespaceData,
} from 'lightweight-charts';
import type { Candle } from '../types';
import type { ChartType } from './chartType';
import { heikinAshi, nextHeikinAshi, type HeikinAshiBar } from './heikinAshi';
import { HeikinAshiSeries, type HeikinAshiData, type HeikinAshiOptions } from './HeikinAshiSeries';

type HeikinAshiApi = ISeriesApi<'Custom', Time, HeikinAshiData | WhitespaceData<Time>, HeikinAshiOptions, SeriesPartialOptions<HeikinAshiOptions>>;
import { LocalTimeScaleBehavior } from './localTicks';
import { ScaleLabels } from './scaleLabels';
import { PriceWheel } from './priceWheel';
import { SmoothMotion } from './smoothMotion';
import { APP_FONT, VOLUME_ALPHA, contrastText, defaultAppearance, effectiveTextColor, THEMES, withAlpha, type Appearance, type ThemeColors } from './appearance';

/**
 * Owns the chart, the candle and volume series, and the mapping between
 * real time (UNIX seconds) and the chart's bar index ("logical" coordinate).
 *
 * Drawings are stored in real time + price, so they stay in place when the
 * timeframe changes and can extend into the empty space right of the last bar.
 */
/** Volume bars: the bottom share of the chart they may fill, and how see-through they are (quiet, behind the candles). */
const VOLUME_HEIGHT = 0.15;

/** Smallest width of the price scale in pixels (TradingView's is about this wide). */
const PRICE_SCALE_MIN_WIDTH = 76;
/** How many bars a freshly loaded chart shows. */
const DEFAULT_BARS_IN_VIEW = 150;
/** Candles drawn clear: in the other chart types the candles series stays, holding the real bars. */
const CLEAR = 'rgba(0, 0, 0, 0)';
/** The line and area chart types' line width, TradingView's. */
const LINE_WIDTH = 2;

export class ChartController {
  readonly chart: IChartApi;
  /**
   * The real bars. Drawings, alerts, the countdown and the scale numbers hang on it, and the
   * chart reads its prices (the magnet, the legend). In the other chart types it is drawn clear
   * and `shown` draws the bars instead (see setChartType).
   */
  readonly candles: ISeriesApi<'Candlestick'>;
  readonly volume: ISeriesApi<'Histogram'>;
  /** Smooth scrolling and zooming, and the price scale's eased auto-fit (Settings → Chart). */
  readonly motion: SmoothMotion;
  /** The wheel over a price scale scales its prices (priceWheel.ts). */
  private readonly priceWheel: PriceWheel;
  private readonly scaleLabels: ScaleLabels;

  private data: Candle[] = [];
  private times: number[] = [];
  private interval = 3600;
  private precision = 2;
  private look: Appearance = defaultAppearance();
  private dataListeners: ((change: 'all' | 'last') => void)[] = [];
  private type: ChartType = 'candles';
  /** What draws the bars in a chart type other than candles, under the candles' own drawings. */
  private shown: ISeriesApi<'Bar'> | ISeriesApi<'Line'> | ISeriesApi<'Area'> | HeikinAshiApi | null = null;
  /** The Heikin Ashi bars, while that type is on. */
  private ha: HeikinAshiBar[] = [];
  /** The countdown draws the last price itself (countdown.ts): no series shows its own then. */
  private ownPriceLabel = false;

  constructor(container: HTMLElement) {
    // Labels on the time scale are placed by local time (a day's at local midnight): see localTicks.ts.
    this.chart = createChartEx(container, new LocalTimeScaleBehavior(), {
      autoSize: true,
      layout: {
        // The license's attribution and link to tradingview.com are given in the About dialog instead (see index.html).
        attributionLogo: false,
      },
      crosshair: { mode: CrosshairMode.Normal },
      // As wide as TradingView's: room to grab the scale for scaling without landing on the chart.
      rightPriceScale: { minimumWidth: PRICE_SCALE_MIN_WIDTH },
      timeScale: {
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 12,
        tickMarkFormatter: (time: Time, type: TickMarkType) => formatTick(time as number, type),
      },
      localization: {
        timeFormatter: (time: Time) => formatFull(time as number),
      },
    }) as IChartApi;
    this.motion = new SmoothMotion(this.chart, container);
    this.priceWheel = new PriceWheel(this.chart, container, () => this.motion.enabled);

    const eased = this.motion.autoscale();
    this.candles = this.chart.addSeries(CandlestickSeries, { autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => this.candlesAutoscale(original, eased) });
    // The scales' numbers, fading in and out (the library's own are drawn clear: applyAppearance).
    this.scaleLabels = new ScaleLabels(this, (time, type) => formatTick(time, type as TickMarkType));
    this.candles.attachPrimitive(this.scaleLabels);

    this.volume = this.chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
      lastValueVisible: false,
      priceLineVisible: false,
      autoscaleInfoProvider: this.motion.autoscale(),
    });
    this.chart.priceScale('volume').applyOptions({ scaleMargins: { top: 1 - VOLUME_HEIGHT, bottom: 0 } });
    this.applyAppearance(this.look);

    // The magnet's price label follows our own snap (see snapCrosshair).
    this.chart.subscribeCrosshairMove((param) => {
      if (!param.sourceEvent) {
        // The library places its crosshair again after new prices, a scroll or a price-scale
        // drag (no mouse event, the mouse where it was), and clears it when the mouse leaves.
        if (!param.point) this.mouse = null;
        else if (this.magnet && this.mouse) this.followSnap();
        return;
      }
      this.mouse = param.point && !param.paneIndex ? { x: param.point.x, y: param.point.y } : null;
      if (this.magnet) this.snapCrosshair();
    });
  }

  // --- appearance -----------------------------------------------------------

  get appearance(): Appearance {
    return this.look;
  }

  /** How much larger the chart's text is drawn than the Appearance's size (setTextScale). */
  private textScale = 1;

  /**
   * The size the chart's text is drawn at: the Appearance's, times the UI's scale on a tablet
   * (`--ui-s`), so the scales' numbers and labels keep in step with the larger bars around them.
   */
  get fontSize(): number {
    return Math.round(this.look.fontSize * this.textScale);
  }

  /** The UI's scale (main.ts reads `--ui-s`); 1 on phones and with a mouse. */
  setTextScale(scale: number): void {
    if (scale === this.textScale) return;
    this.textScale = scale;
    this.applyAppearance(this.look);
  }

  /** Colors of the current theme, for drawings that need to contrast with the background. */
  get themeColors(): ThemeColors {
    return { ...THEMES[this.look.theme], background: this.look.background, text: effectiveTextColor(this.look) };
  }

  private readonly appearanceListeners: ((a: Appearance) => void)[] = [];

  /** Called after the colors change (a theme, the scale text), for what sets its own. */
  onAppearance(fn: (a: Appearance) => void): void {
    this.appearanceListeners.push(fn);
  }

  applyAppearance(a: Appearance): void {
    const volumeColorsChanged = a.upColor !== this.look.upColor || a.downColor !== this.look.downColor;
    this.look = a;
    this.scaleLabels.reset();
    this.chart.applyOptions({
      layout: {
        background: { color: a.background },
        // The scales' numbers are scaleLabels.ts's; the library's own are left clear. Indicator
        // panes set their scale's color themselves (IndicatorManager.scaleText).
        textColor: 'rgba(0, 0, 0, 0)',
        fontSize: Math.round(a.fontSize * this.textScale),
        fontFamily: APP_FONT,
        // The border between the chart and an indicator pane: quiet, a bit clearer on hover (it can be dragged).
        panes: { separatorColor: withAlpha(contrastText(a.background), 0.12), separatorHoverColor: withAlpha(contrastText(a.background), 0.08) },
      },
      grid: {
        vertLines: { visible: a.gridVert, color: a.gridColor },
        horzLines: { visible: a.gridHorz, color: a.gridColor },
      },
      // main.ts draws the crosshair lines itself (they follow the mouse more smoothly); the
      // chart keeps drawing their labels on the scales.
      crosshair: {
        vertLine: { visible: false, labelVisible: true, color: withAlpha(contrastText(a.background), 0.3), width: 1, style: LineStyle.Solid },
        horzLine: { visible: false, labelVisible: true, color: withAlpha(contrastText(a.background), 0.3), width: 1, style: LineStyle.Solid },
      },
      // No border lines between the chart and its axes: a cleaner, more modern look.
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false },
    });
    this.styleSeries();
    this.volume.applyOptions({ visible: a.showVolume });
    if (a.smoothScroll !== this.motion.enabled) this.motion.setEnabled(a.smoothScroll);
    if (volumeColorsChanged && this.data.length) this.volume.setData(this.data.map((c) => this.toVolumeData(c)));
    for (const fn of this.appearanceListeners) fn(a);
  }

  /**
   * Called after the bars change: 'all' when they were replaced or older ones added, 'last' when
   * a live update changed the last bar or added a new one.
   */
  onData(fn: (change: 'all' | 'last') => void): void {
    this.dataListeners.push(fn);
  }

  /** Decimals the prices are shown with. */
  get pricePrecision(): number {
    return this.precision;
  }

  /** Height of all panes together (the chart and any indicator panes below it). */
  panesHeight(): number {
    return this.chart.panes().reduce((h, p) => h + p.getHeight(), 0) + Math.max(0, this.chart.panes().length - 1);
  }

  get barCount(): number {
    return this.data.length;
  }

  get lastCandle(): Candle | undefined {
    return this.data[this.data.length - 1];
  }

  /**
   * Replaces all bars. Shows the last 150 bars, or keeps `barsInView` bars on screen
   * (with the last bar near the right edge) when given.
   */
  setData(candles: Candle[], intervalSeconds: number, barsInView?: number): void {
    this.data = candles.slice();
    this.interval = intervalSeconds;
    this.precision = detectPrecision(this.data);
    this.candles.applyOptions({ priceFormat: this.priceFormat() });
    this.shown?.applyOptions({ priceFormat: this.priceFormat() });
    this.motion.reset();
    this.priceWheel.stop();
    this.pushToSeries();

    const n = this.data.length;
    const span = Math.max(20, Math.round(barsInView ?? DEFAULT_BARS_IN_VIEW));
    this.shownFrom = Math.max(0, n - span);
    if (n > 0) this.chart.timeScale().setVisibleLogicalRange({ from: this.shownFrom, to: n + 12 });
    if (!this.isAutoScale()) this.fitPriceIfOffscreen(this.shownFrom);
  }

  /**
   * Back to the latest bars at the default zoom. With auto-scale off the price scale is framed
   * on those bars once and stays off.
   */
  resetView(): void {
    const n = this.data.length;
    if (n === 0) return;
    this.motion.stop();
    const from = Math.max(0, n - DEFAULT_BARS_IN_VIEW);
    this.chart.timeScale().setVisibleLogicalRange({ from, to: n + 12 });
    if (!this.isAutoScale()) this.framePrice(from);
  }

  /** The first bar setData put on screen. */
  private shownFrom = 0;

  /**
   * With auto-scale off, frames the bars setData put on screen, once (after a new symbol or
   * timeframe, whose prices the old range says nothing about). Auto-scale stays off.
   */
  fitPrice(): void {
    if (this.isAutoScale() || this.data.length === 0) return;
    this.framePrice(this.shownFrom);
  }

  /**
   * With auto-scale off, frames the bars on screen when the last price has gone off the price
   * scale (fresh bars merged over cached ones may have moved on). Auto-scale stays off.
   */
  reframeIfOffscreen(): void {
    if (this.isAutoScale() || this.data.length === 0) return;
    const range = this.chart.timeScale().getVisibleLogicalRange();
    this.fitPriceIfOffscreen(Math.max(0, Math.min(this.data.length - 1, Math.floor(range?.from ?? 0))));
  }

  /** Bar size in seconds. */
  get intervalSeconds(): number {
    return this.interval;
  }

  /** The bars' times, in order: for reading only, right away. */
  barTimes(): readonly number[] {
    return this.times;
  }

  /** A copy of all bars on the chart. */
  allCandles(): Candle[] {
    return this.data.slice();
  }

  /** The bars themselves, not a copy: for reading only, right away (they change with the next update). */
  candlesView(): readonly Candle[] {
    return this.data;
  }

  /** How many bars are on screen now. */
  barsInView(): number {
    const range = this.chart.timeScale().getVisibleLogicalRange();
    return range ? range.to - range.from : 150;
  }

  /**
   * With auto-scale off the price scale keeps its old range, so after switching to a
   * symbol at a very different price the candles would be off screen. In that case,
   * frame the visible bars once and leave auto-scale off, as the user had it.
   */
  private fitPriceIfOffscreen(fromIndex: number): void {
    const last = this.lastCandle;
    if (!last) return;
    const scale = this.candles.priceScale();
    const range = scale.getVisibleRange();
    if (range && last.close >= Math.min(range.from, range.to) && last.close <= Math.max(range.from, range.to)) return;
    this.framePrice(fromIndex);
  }

  /**
   * Sets the price range to the bars from `fromIndex` to the last. The price scale's margins
   * still apply on top, so this frames them exactly as auto-scale would.
   */
  private framePrice(fromIndex: number): void {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = fromIndex; i < this.data.length; i++) {
      lo = Math.min(lo, this.data[i].low);
      hi = Math.max(hi, this.data[i].high);
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return;
    const pad = hi > lo ? 0 : Math.abs(hi) * 0.01 || 1;
    this.candles.priceScale().setVisibleRange({ from: lo - pad, to: hi + pad });
  }

  /**
   * Adds older candles to the left without moving what the user is looking at.
   * Returns how many bars were added.
   */
  prependData(older: Candle[]): number {
    const first = this.data[0];
    const add = first ? older.filter((c) => c.time < first.time) : older;
    if (add.length === 0) return 0;

    const ts = this.chart.timeScale();
    const range = ts.getVisibleLogicalRange();
    this.data = [...add, ...this.data];
    this.pushToSeries();
    if (range) ts.setVisibleLogicalRange({ from: range.from + add.length, to: range.to + add.length });
    this.motion.shift(add.length);
    return add.length;
  }

  /**
   * Puts the latest bars from the source over the chart's own (after the live feed was away:
   * bars it missed, and the last ones' final prices), without moving what the user is looking
   * at; a view that showed the last bar keeps showing it. Returns how many bars were added.
   */
  mergeRecent(recent: Candle[]): number {
    if (recent.length === 0 || this.data.length === 0) return 0;
    const from = recent[0].time;
    const keep = this.data.filter((c) => c.time < from);
    const merged = [...keep, ...recent.filter((c, i) => i === 0 || c.time > recent[i - 1].time)];
    const added = merged.length - this.data.length;
    const ts = this.chart.timeScale();
    const range = ts.getVisibleLogicalRange();
    const followLast = this.isLastBarVisible();
    this.data = merged;
    this.pushToSeries();
    if (range) {
      const shift = followLast ? Math.max(0, added) : 0;
      ts.setVisibleLogicalRange({ from: range.from + shift, to: range.to + shift });
      this.motion.shift(shift);
    }
    return added;
  }

  private pushToSeries(): void {
    this.times = this.data.map((c) => c.time);
    this.scaleLabels.reset();
    this.candles.setData(this.data.map(toCandleData));
    this.fillShown();
    this.volume.setData(this.data.map((c) => this.toVolumeData(c)));
    for (const fn of this.dataListeners) fn('all');
  }

  // --- chart type -------------------------------------------------------------

  get chartType(): ChartType {
    return this.type;
  }

  /**
   * Draws the bars as candles, Heikin Ashi, bars, a line or an area. Only the drawing changes:
   * the candles series keeps the real bars (drawn clear), so everything that reads prices reads
   * real ones; the other type's series lies under the candles' own drawings.
   */
  setChartType(type: ChartType): void {
    if (type === this.type) return;
    this.type = type;
    if (this.shown) this.chart.removeSeries(this.shown);
    this.shown = null;
    this.ha = [];
    const common = { priceFormat: this.priceFormat(), lastValueVisible: !this.ownPriceLabel };
    if (type === 'heikinashi') {
      // The main series' autoscale covers the HA bars (candlesAutoscale); this one adds nothing.
      this.shown = this.chart.addCustomSeries(new HeikinAshiSeries(), { ...common, autoscaleInfoProvider: () => null });
    } else if (type === 'bars') {
      this.shown = this.chart.addSeries(BarSeries, { ...common, thinBars: true, autoscaleInfoProvider: this.motion.autoscale() });
    } else if (type === 'line') {
      this.shown = this.chart.addSeries(LineSeries, { ...common, lineWidth: LINE_WIDTH, autoscaleInfoProvider: this.motion.autoscale() });
    } else if (type === 'area') {
      this.shown = this.chart.addSeries(AreaSeries, { ...common, lineWidth: LINE_WIDTH, autoscaleInfoProvider: this.motion.autoscale() });
    }
    // First in the pane: drawn under the clear candles, so drawings and levels stay on top.
    this.shown?.setSeriesOrder(0);
    this.styleSeries();
    this.fillShown();
  }

  /** The countdown's two-line label replaces the series' own last-price label while it counts. */
  setOwnPriceLabel(own: boolean): void {
    this.ownPriceLabel = own;
    this.styleSeries();
  }

  /** The color of the last-price label: the last bar's as drawn (a line's own color). */
  lastPriceColor(): string {
    const a = this.look;
    if (this.type === 'line' || this.type === 'area') return a.lineColor;
    const last = this.type === 'heikinashi' ? this.ha[this.ha.length - 1] : this.lastCandle;
    return !last || last.close >= last.open ? a.upColor : a.downColor;
  }

  private priceFormat() {
    return { type: 'price' as const, precision: this.precision, minMove: 10 ** -this.precision };
  }

  /** Colors and labels of the candles and of the series drawing another chart type. */
  private styleSeries(): void {
    const a = this.look;
    const own = this.type === 'candles';
    this.candles.applyOptions({
      upColor: own ? a.upColor : CLEAR,
      downColor: own ? a.downColor : CLEAR,
      borderVisible: own && a.borders,
      borderUpColor: own ? a.borderUpColor : CLEAR,
      borderDownColor: own ? a.borderDownColor : CLEAR,
      wickVisible: own && a.wicks,
      wickUpColor: own ? a.wickUpColor : CLEAR,
      wickDownColor: own ? a.wickDownColor : CLEAR,
      lastValueVisible: own && !this.ownPriceLabel,
      priceLineVisible: own,
    });
    const s = this.shown;
    if (!s) return;
    s.applyOptions({ lastValueVisible: !this.ownPriceLabel });
    if (this.type === 'heikinashi') {
      (s as HeikinAshiApi).applyOptions({
        upColor: a.upColor,
        downColor: a.downColor,
        borderVisible: a.borders,
        borderUpColor: a.borderUpColor,
        borderDownColor: a.borderDownColor,
        wickVisible: a.wicks,
        wickUpColor: a.wickUpColor,
        wickDownColor: a.wickDownColor,
      });
      // The last-price label's color comes with each bar.
      this.fillShown();
    } else if (this.type === 'bars') {
      (s as ISeriesApi<'Bar'>).applyOptions({ upColor: a.upColor, downColor: a.downColor });
    } else if (this.type === 'line') {
      (s as ISeriesApi<'Line'>).applyOptions({ color: a.lineColor });
    } else if (this.type === 'area') {
      (s as ISeriesApi<'Area'>).applyOptions({ lineColor: a.lineColor, topColor: withAlpha(a.lineColor, 0.28), bottomColor: withAlpha(a.lineColor, 0.05) });
    }
  }

  /** Puts all bars into the series drawing another chart type. */
  private fillShown(): void {
    const s = this.shown;
    if (!s) return;
    if (this.type === 'heikinashi') {
      this.ha = heikinAshi(this.data);
      (s as HeikinAshiApi).setData(this.ha.map((h, i) => this.toHeikinAshiData(h, this.data[i])));
    } else if (this.type === 'bars') {
      (s as ISeriesApi<'Bar'>).setData(this.data.map(toCandleData));
    } else {
      (s as ISeriesApi<'Line'>).setData(this.data.map(toLineData));
    }
  }

  /** A live update of the last bar (or a new one) in the series drawing another chart type. */
  private updateShown(candle: Candle, added: boolean): void {
    const s = this.shown;
    if (!s) return;
    if (this.type === 'heikinashi') {
      const n = this.ha.length;
      const prev = added ? this.ha[n - 1] : this.ha[n - 2];
      const bar = nextHeikinAshi(prev, candle);
      if (added || n === 0) this.ha.push(bar);
      else this.ha[n - 1] = bar;
      (s as HeikinAshiApi).update(this.toHeikinAshiData(bar, candle));
    } else if (this.type === 'bars') {
      (s as ISeriesApi<'Bar'>).update(toCandleData(candle));
    } else {
      (s as ISeriesApi<'Line'>).update(toLineData(candle));
    }
  }

  private toHeikinAshiData(h: HeikinAshiBar, real: Candle): HeikinAshiData {
    return {
      time: h.time as UTCTimestamp,
      open: h.open,
      high: h.high,
      low: h.low,
      close: h.close,
      real: real.close,
      color: h.close >= h.open ? this.look.upColor : this.look.downColor,
    };
  }

  /**
   * The candles' price range for auto-fit: the real bars', eased. A line or an area fits its
   * closes alone (its own series does that), as TradingView's; Heikin Ashi bars can reach past the
   * real ones (their open is the last HA bar's middle), so their highs and lows count too.
   */
  private candlesAutoscale(original: () => AutoscaleInfo | null, eased: (original: () => AutoscaleInfo | null) => AutoscaleInfo | null): AutoscaleInfo | null {
    if (this.type === 'line' || this.type === 'area') return null;
    if (this.type !== 'heikinashi') return eased(original);
    return eased(() => {
      const info = original();
      const range = this.chart.timeScale().getVisibleLogicalRange();
      if (!info?.priceRange || !range || this.ha.length === 0) return info;
      let { minValue, maxValue } = info.priceRange;
      const to = Math.min(this.ha.length - 1, Math.ceil(range.to));
      for (let i = Math.max(0, Math.floor(range.from)); i <= to; i++) {
        minValue = Math.min(minValue, this.ha[i].low);
        maxValue = Math.max(maxValue, this.ha[i].high);
      }
      return { ...info, priceRange: { minValue, maxValue } };
    });
  }

  get firstTime(): number | undefined {
    return this.data[0]?.time;
  }

  /** The candle at a bar index, if there is one. */
  candleAt(index: number): Candle | undefined {
    return this.data[index];
  }

  // --- view controls ------------------------------------------------------

  scrollToRealtime(): void {
    this.motion.stop();
    this.chart.timeScale().scrollToRealTime();
  }

  /** True when the last bar is on screen. */
  isLastBarVisible(): boolean {
    const range = this.chart.timeScale().getVisibleLogicalRange();
    return !range || range.to >= this.data.length - 1;
  }

  isLogScale(): boolean {
    return this.candles.priceScale().options().mode === PriceScaleMode.Logarithmic;
  }

  setLogScale(on: boolean, done?: () => void): void {
    this.setScaleMode(on ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal, done);
  }

  /**
   * A new scale mode (normal, log, %). With auto-fit off, the library kept the old mode's price
   * range, which means nothing in the new one, and the candles left the screen: the scale is
   * fitted once in the new mode, then auto-fit goes back off. `done` runs once it is.
   */
  private setScaleMode(mode: PriceScaleMode, done?: () => void): void {
    const scale = this.candles.priceScale();
    const auto = this.isAutoScale();
    scale.applyOptions({ mode, autoScale: true });
    if (auto) return done?.();
    // The fit happens at the library's next draw. Meanwhile auto-fit is still off as far as
    // anyone asks (the phone's More sheet showed "auto" on after a tap on "log").
    this.fittingOnce = true;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        // Auto-fit asked for meanwhile (setAutoScale): it stays on.
        if (this.fittingOnce) scale.applyOptions({ autoScale: false });
        this.fittingOnce = false;
        done?.();
      }),
    );
  }

  /** setScaleMode's one fit in a new mode is under way (auto-fit only for a moment). */
  private fittingOnce = false;

  isAutoScale(): boolean {
    return !this.fittingOnce && this.candles.priceScale().options().autoScale;
  }

  private magnet = false;
  /** Where the mouse is on the chart's own pane (not an indicator pane), from the library's crosshair events. */
  private mouse: { x: number; y: number } | null = null;

  /** Whether the crosshair snaps to open/high/low/close right now. */
  get magnetOn(): boolean {
    return this.magnet;
  }

  /**
   * With the magnet on, the crosshair snaps to the nearest open, high, low or close. The
   * library's own magnet (CrosshairMode.MagnetOHLC) is not used: it snaps to every series on the
   * pane, so its price label jumped onto a moving average while our lines (crosshair.ts) and the
   * drawings stayed on the candle. The library's crosshair stays in Normal mode and is put on
   * our snapped price instead, at once (also when ⌘/Ctrl flips the magnet without a mouse move).
   */
  setCrosshairMagnet(on: boolean): void {
    if (on === this.magnet) return;
    this.magnet = on;
    this.snapCrosshair();
  }

  /**
   * The library's crosshair (its price label) on the price our crosshair lines show: the bar's
   * nearest open/high/low/close with the magnet on, the mouse's price with it off. Called right
   * after the library placed it from a mouse move, before it draws (setCrosshairPosition sends
   * no crosshair event of its own); the library keeps that place after new prices.
   */
  private snapCrosshair(): number | null {
    const m = this.mouse;
    if (!m) return null;
    const logical = this.xToLogical(m.x);
    const c = logical === null ? undefined : this.candleAt(Math.round(logical));
    const price = this.yToPrice(m.y);
    if (!c || price === null) return null;
    const at = this.magnet ? nearestOhlc(c, price) : price;
    this.chart.setCrosshairPosition(at, c.time as UTCTimestamp, this.candles);
    return this.priceToY(at);
  }

  private snapFrame = 0;
  private readonly snapListeners: (() => void)[] = [];

  /** Called when the magnet moved the crosshair while the mouse rested (crosshair.ts moves its lines then). */
  onSnapMoved(fn: () => void): void {
    this.snapListeners.push(fn);
  }

  /**
   * New prices or a scroll while the mouse rests with the magnet on: the bar's open/high/low/close
   * moved on screen, so the crosshair follows it, each frame until it stays put (auto-fit eases
   * the price scale over a few frames, and the library says nothing then). The old code left the
   * label and the lines where the mouse had put them, off the candle, until the mouse moved.
   */
  private followSnap(): void {
    if (this.snapFrame) return;
    let lastY: number | null = null;
    let still = 0;
    let frames = 0;
    const step = (): void => {
      this.snapFrame = 0;
      if (!this.magnet || !this.mouse) return;
      const y = this.snapCrosshair();
      for (const fn of this.snapListeners) fn();
      if (y === null) return;
      still = lastY !== null && Math.abs(y - lastY) < 0.5 ? still + 1 : 0;
      lastY = y;
      if (still < 3 && ++frames < 120) this.snapFrame = requestAnimationFrame(step);
    };
    step();
  }

  /**
   * Where the crosshair lines cross, in pane pixels: the vertical line sits on the bar under the
   * mouse (not the mouse itself), the horizontal one on the mouse, or with the magnet on the
   * nearest open/high/low/close of that bar.
   */
  crosshairCenter(point: { x: number; y: number }, logical: number | undefined): { x: number; y: number } | null {
    if (logical === undefined) return null;
    const x = this.chart.timeScale().logicalToCoordinate(logical as Logical);
    if (x === null) return null;
    let y = point.y;
    const c = this.magnet ? this.candleAt(Math.round(logical)) : undefined;
    const price = this.yToPrice(point.y);
    if (c && price !== null) y = this.priceToY(nearestOhlc(c, price)) ?? y;
    return { x, y };
  }

  private topInset = -1;
  private insetHeight = 0;

  /**
   * The glass top bar covers this many pixels of the chart's top (0 for a panel lower down):
   * the price scale keeps its usual top margin (20% of the height) below it, so the highest
   * candles never sit under the bar. Called again when the chart's size changes.
   */
  setTopInset(px: number): void {
    const height = this.chart.paneSize(0).height;
    if (px === this.topInset && height === this.insetHeight) return;
    this.topInset = px;
    this.insetHeight = height;
    const usual = 0.2;
    const top = height > px && px > 0 ? (px + usual * (height - px)) / height : usual;
    this.candles.priceScale().applyOptions({ scaleMargins: { top: Math.min(top, 0.6), bottom: 0.1 } });
  }

  /** Turning auto-scale off keeps the current price range where it is. */
  setAutoScale(on: boolean): void {
    this.priceWheel.stop();
    this.fittingOnce = false;
    this.candles.priceScale().setAutoScale(on);
  }

  priceScaleWidth(): number {
    return this.candles.priceScale().width();
  }

  timeScaleHeight(): number {
    return this.chart.timeScale().height();
  }

  /** Applies a live update: replaces the last bar or appends a new one. */
  update(candle: Candle): void {
    const last = this.lastCandle;
    if (!last || candle.time < last.time) return;
    if (candle.time === last.time) {
      this.data[this.data.length - 1] = candle;
    } else {
      this.data.push(candle);
      this.times.push(candle.time);
    }
    this.candles.update(toCandleData(candle));
    this.updateShown(candle, candle.time !== last.time);
    this.volume.update(this.toVolumeData(candle));
    for (const fn of this.dataListeners) fn('last');
  }

  private toVolumeData(c: Candle) {
    return {
      time: c.time as UTCTimestamp,
      value: c.volume ?? 0,
      color: withAlpha(c.close >= c.open ? this.look.upColor : this.look.downColor, VOLUME_ALPHA),
    };
  }

  // --- coordinate helpers -------------------------------------------------

  /** Real time → bar index. Interpolates between bars and extrapolates outside the data. */
  timeToLogical(time: number): number {
    const t = this.times;
    const n = t.length;
    if (n === 0) return 0;
    if (time <= t[0]) return (time - t[0]) / this.interval;
    if (time >= t[n - 1]) return n - 1 + (time - t[n - 1]) / this.interval;
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (t[mid] <= time) lo = mid;
      else hi = mid;
    }
    return lo + (time - t[lo]) / (t[hi] - t[lo]);
  }

  /** Bar index → real time. Inverse of `timeToLogical`. */
  logicalToTime(logical: number): number {
    const t = this.times;
    const n = t.length;
    if (n === 0) return 0;
    if (logical <= 0) return t[0] + logical * this.interval;
    if (logical >= n - 1) return t[n - 1] + (logical - (n - 1)) * this.interval;
    const i = Math.floor(logical);
    return t[i] + (logical - i) * (t[i + 1] - t[i]);
  }

  /** The time halfway between two times on screen (in bars, so gaps like weekends don't count). */
  midTime(a: number, b: number): number {
    return this.logicalToTime((this.timeToLogical(a) + this.timeToLogical(b)) / 2);
  }

  /** Whether a crosshair from another panel is shown without its price label (another symbol). */
  private syncedWithoutPrice = false;

  /**
   * The crosshair put where another chart panel's mouse is (TradingView's crosshair sync): on
   * the bar that holds `time`, at `price` when the panel shows the same symbol (else with no
   * price label: another symbol's price means nothing here). Returns where its lines go (x, and
   * y when there is a price), or null when the time is outside this chart's bars (nothing is
   * shown then: see clearSyncedCrosshair).
   */
  showCrosshairAt(time: number | null, price: number | null): { x: number; y: number | null } | null {
    const t = this.times;
    const n = t.length;
    if (time === null || n === 0 || time < t[0] || time >= t[n - 1] + this.interval) return null;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (t[mid] <= time) lo = mid;
      else hi = mid - 1;
    }
    if ((price === null) !== this.syncedWithoutPrice) {
      this.syncedWithoutPrice = price === null;
      this.chart.applyOptions({ crosshair: { horzLine: { labelVisible: price !== null } } });
    }
    this.chart.setCrosshairPosition(price ?? this.data[lo].close, t[lo] as UTCTimestamp, this.candles);
    const x = this.logicalToX(lo);
    return x === null ? null : { x, y: price === null ? null : this.priceToY(price) };
  }

  /** Takes away a crosshair put by another panel, and gives the price label back. */
  clearSyncedCrosshair(): void {
    this.chart.clearCrosshairPosition();
    this.endSyncedCrosshair();
  }

  /** The mouse is on this chart now: its own crosshair shows its price again. */
  endSyncedCrosshair(): void {
    if (!this.syncedWithoutPrice) return;
    this.syncedWithoutPrice = false;
    this.chart.applyOptions({ crosshair: { horzLine: { labelVisible: true } } });
  }

  timeToX(time: number): number | null {
    return this.logicalToX(this.timeToLogical(time));
  }

  /**
   * Bar index → x. The library only converts whole bar indexes, so fractional
   * positions (a time between two bars) are interpolated here.
   */
  logicalToX(logical: number): number | null {
    const ts = this.chart.timeScale();
    const i = Math.floor(logical);
    const x0 = ts.logicalToCoordinate(i as Logical);
    if (x0 === null || logical === i) return x0;
    const x1 = ts.logicalToCoordinate((i + 1) as Logical);
    return x1 === null ? x0 : x0 + (logical - i) * (x1 - x0);
  }

  priceToY(price: number): number | null {
    return this.candles.priceToCoordinate(price);
  }

  /**
   * x → bar index, with the fraction between bars (the inverse of logicalToX). The library
   * gives only the nearest whole bar, which made freehand strokes step from bar to bar; callers
   * that want a bar round it.
   */
  xToLogical(x: number): number | null {
    const ts = this.chart.timeScale();
    const i = ts.coordinateToLogical(x);
    if (i === null) return null;
    const x0 = ts.logicalToCoordinate(i);
    const x1 = ts.logicalToCoordinate((i + 1) as Logical);
    if (x0 === null || x1 === null || !(x1 > x0)) return i;
    return i + (x - x0) / (x1 - x0);
  }

  yToPrice(y: number): number | null {
    return this.candles.coordinateToPrice(y);
  }

  formatPrice(price: number): string {
    return price.toFixed(this.precision);
  }

  /** Size of the main drawing area (excludes the price and time axes). */
  paneSize(): { width: number; height: number } {
    const ts = this.chart.timeScale();
    const size = this.chart.paneSize(0);
    return { width: ts.width(), height: size.height };
  }
}

// ---------------------------------------------------------------------------

function toCandleData(c: Candle): CandlestickData<Time> {
  return { time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close };
}

/** The bar's open, high, low or close nearest to `price` (the magnet). */
function nearestOhlc(c: Candle, price: number): number {
  return [c.open, c.high, c.low, c.close].reduce((best, v) => (Math.abs(v - price) < Math.abs(best - price) ? v : best));
}

function toLineData(c: Candle) {
  return { time: c.time as UTCTimestamp, value: c.close };
}


function decimals(n: number): number {
  const s = String(n);
  if (s.includes('e')) return 8;
  const dot = s.indexOf('.');
  return dot < 0 ? 0 : s.length - dot - 1;
}

function detectPrecision(data: Candle[]): number {
  let p = 0;
  for (let i = Math.max(0, data.length - 300); i < data.length; i++) {
    const c = data[i];
    p = Math.max(p, decimals(c.open), decimals(c.high), decimals(c.low), decimals(c.close));
  }
  return Math.min(Math.max(p, 2), 8);
}

// Axis labels in the user's local time zone.
const pad = (n: number) => String(n).padStart(2, '0');
function formatTick(time: number, type: TickMarkType): string {
  const d = new Date(time * 1000);
  switch (type) {
    case TickMarkType.Year:
      return String(d.getFullYear());
    case TickMarkType.Month:
      return MONTHS[d.getMonth()];
    case TickMarkType.DayOfMonth:
      return String(d.getDate());
    case TickMarkType.Time:
      return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    case TickMarkType.TimeWithSeconds:
      return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
}

function formatFull(time: number): string {
  return formatDateTime(time);
}
