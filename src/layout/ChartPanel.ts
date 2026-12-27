import type { CandlestickData, Time } from 'lightweight-charts';
import type { AlertManager } from '../alerts/AlertManager';
import { AlertsPrimitive } from '../alerts/AlertsPrimitive';
import { setupChartAlerts, shortSourceName, type ChartAlerts } from '../alerts/chartAlerts';
import { setupPriceAlertButton, type PriceAlertButton } from '../alerts/priceAlertButton';
import { settings } from '../app/settings';
import type { StatusLine } from '../app/status';
import { ChartController } from '../chart/ChartController';
import { BarCountdown } from '../chart/countdown';
import { loadChartType, saveChartType, type ChartType } from '../chart/chartType';
import { DrawingManager } from '../drawings/DrawingManager';
import type { Drawing } from '../drawings/model';
import { formatAge } from '../format';
import { t } from '../i18n';
import { indicatorsKey, type IndicatorConfig } from '../indicators/model';
import { IndicatorManager } from '../indicators/IndicatorManager';
import { csv, getProvider, type DataProvider } from '../providers';
import { cacheKey, candleCache, isFreshCache, meetsCache, MAX_BARS } from '../providers/candleCache';
import { onWake } from '../providers/wake';
import type { Replay } from '../replay';
import { TF_LABELS, TF_SECONDS, type Candle, type Timeframe } from '../types';
import { setupChartControls, type ChartControls } from '../ui/chartControls';
import { setupChartMenu, type ChartMenu } from '../ui/chartMenu';
import type { MenuEntry } from '../ui/contextMenu';
import { setupCrosshair } from '../ui/crosshair';
import { setupTouchCrosshair, type TouchCrosshair } from '../ui/touchCrosshair';
import { attachTouchDrawing } from '../drawings/touchDrawing';
import { barChange, signedPercent } from '../mobile/quote';
import { setupIndicatorLegend } from '../ui/indicators';
import type { PanelChart } from './layouts';
import { barsByClock, coversClock } from './replayFollow';

export interface ViewAnchor {
  /** The time at the view's right edge. */
  time: number;
  /** With the last bar on screen: the share of the view's width after it; null otherwise. */
  liveShare: number | null;
}

export interface ReplayClock {
  clock: number;
  finer: readonly Candle[] | null;
}

/** What a chart panel needs from the app around it (main.ts). */
export interface PanelHost {
  alerts: AlertManager;
  /** The status line under the top bar: the active panel's messages, and every panel's errors. */
  status: StatusLine;
  isActive(panel: ChartPanel): boolean;
  /** The bar replay, when it runs (or is being started) on this panel; null otherwise. */
  replayOn(panel: ChartPanel): Replay | null;
  /**
   * While the replay runs on another panel: its clock (the close time of its last bar) and, for
   * the same symbol on a shorter timeframe, its bars (to build this chart's forming bar); null
   * when no replay runs elsewhere.
   */
  replayClock(panel: ChartPanel): ReplayClock | null;
  /** The panel's chart (source, symbol or timeframe) changed: it is saved in the tab. */
  chartChanged(panel: ChartPanel): void;
  /** A new chart's bars are on screen (or a replay went on with them). */
  chartShown(panel: ChartPanel): void;
  /** The bell on an indicator's row. */
  indicatorAlert(panel: ChartPanel, config: IndicatorConfig): void;
  confirmClearAll(): Promise<void>;
  /** More entries for a drawing's right-click menu (trading a position in a replay). */
  drawingEntries(panel: ChartPanel, d: Drawing): MenuEntry[];
  /** Whether another line that can be dragged is at this height (a replay trade's stop or target). */
  overTradeLine(panel: ChartPanel, y: number | null): boolean;
  /** This chart's view moved (scrolled, zoomed, new bars). */
  rangeMoved(panel: ChartPanel): void;
  /** The mouse moved on this panel's chart: the time and price under it, or nulls when it left. */
  crosshairMoved(panel: ChartPanel, time: number | null, price: number | null): void;
}

const chartKey = (providerId: string, sym: string, tf: Timeframe) => `${providerId}\n${sym}\n${tf}`;

/**
 * One chart of the layout, with everything that belongs to it: its chart, drawings and
 * indicators, the legend, the crosshair, the alert bell and the buttons at its bottom right, and
 * loading its bars (the candle cache, live prices, older bars when scrolled back). A layout has
 * up to four (see layouts.ts); the top bar shows the active one.
 */
export class ChartPanel {
  readonly el: HTMLDivElement;
  readonly chartEl: HTMLDivElement;
  readonly legendEl: HTMLDivElement;
  readonly cc: ChartController;
  readonly drawings: DrawingManager;
  readonly indicators: IndicatorManager;
  readonly indicatorLegend: ReturnType<typeof setupIndicatorLegend>;
  readonly chartAlerts: ChartAlerts;
  readonly alertsPrimitive: AlertsPrimitive;
  readonly controls: ChartControls;
  private readonly countdown: BarCountdown;
  private readonly priceAlertButton: PriceAlertButton;
  private readonly loadingBar: HTMLDivElement;
  /** Over cached bars that are not recent, until the source's come: dimmed chart, their age. */
  private readonly staleNote: HTMLDivElement;
  /**
   * When the chart's bars were last known to be current (ms): its fresh load, then each live
   * price or refresh. Kept with them in the candle cache, so an old copy is shown as old.
   */
  private dataAt = 0;
  private readonly crosshair: ReturnType<typeof setupCrosshair>;
  private readonly touchCrosshair: TouchCrosshair;
  /** More lines a finger can drag (the replay trades' stop, target and orders: main.ts sets it on the first panel). */
  fingerLines: ((x: number, y: number, reach: number) => number | null) | null = null;
  /** The bar the legend shows now (drawn again when the phone's legend is tapped). */
  private legendBar: Candle | undefined;
  /** The chart's right-click menu (also the finger crosshair's "+" and the phone style bar's ⋯). */
  readonly chartMenu: ChartMenu;
  /** Only the active panel's messages reach the status line (and every panel's errors). */
  private readonly status: StatusLine;

  private chart: { provider: DataProvider; symbol: string; timeframe: Timeframe };
  private stopLive: (() => void) | null = null;
  private loadSeq = 0;
  private historyLoading = false;
  private historyDone = false;
  private refreshing = false;
  private pendingLoads = 0;
  /** Timeframe of the live (still forming) bars on screen, or null for static data like a CSV file. */
  private liveTimeframe: Timeframe | null = null;
  /**
   * The chart on screen, to keep in the candle cache when it is left (with the live bars it got
   * since): its cache key and how many bars one load of it fetched. Null while nothing is to be
   * kept (a replay's bars are the past, a CSV file is on the disk already).
   */
  private cacheTarget: { key: string; bars: number } | null = null;
  /** What the chart has loaded fully (source, symbol, timeframe), or '' while loading, after an error or when parked. */
  private loadedKey = '';
  /** What the chart is loading now (as loadedKey), or ''. */
  private loadingKey = '';
  /** Whether the crosshair is on a bar (the legend then shows that bar). */
  private crosshairOnBar = false;
  /** Price under the mouse on the chart, for ⌥A; null off the chart. */
  crosshairPrice: number | null = null;
  /** Where this panel's own mouse is on the chart (not an indicator pane), or null. */
  private mouseY: number | null = null;

  constructor(
    readonly index: number,
    private readonly host: PanelHost,
    chart: PanelChart,
  ) {
    this.chart = { provider: getProvider(chart.provider), symbol: chart.symbol, timeframe: chart.timeframe };
    this.el = document.createElement('div');
    this.el.className = 'chart-panel';
    this.el.innerHTML = `
      <div class="legend"></div>
      <div class="chart"></div>
      <div class="crosshair-line vertical hidden"></div>
      <div class="crosshair-line horizontal hidden"></div>
      <button class="price-alert hidden"></button>
      <div class="chart-controls latest"><button class="icon to-latest hidden"></button></div>
      <div class="loading-bar"></div>
      <div class="stale-note hidden" role="status"></div>`;
    const part = <T extends HTMLElement>(selector: string) => this.el.querySelector<T>(selector)!;
    this.chartEl = part('.chart');
    this.legendEl = part('.legend');
    // On a phone a tap on the legend shows or hides the bar's open, high, low and close.
    this.legendEl.addEventListener('click', () => {
      if (document.documentElement.classList.contains('mobile')) toggleFullLegend();
    });
    window.addEventListener(LEGEND_EVENT, () => this.showLegend(this.legendBar));
    this.loadingBar = part('.loading-bar');
    this.staleNote = part('.stale-note');
    part('.price-alert').setAttribute('aria-label', t('page.addAlert'));
    part('.to-latest').title = t('page.toLatest');

    const status = host.status;
    const mine = () => host.isActive(this);
    this.status = {
      set: (text, isError) => (mine() || isError) && status.set(text, isError),
      error: (err) => status.error(err),
      ready: () => mine() && status.ready(),
      get text() {
        return status.text;
      },
    };

    this.cc = new ChartController(this.chartEl);
    this.cc.setChartType(loadChartType(index));
    this.drawings = new DrawingManager(this.cc, this.chartEl);
    this.indicators = new IndicatorManager(this.cc, indicatorsKey(index));
    this.countdown = new BarCountdown(this.cc);
    this.cc.candles.attachPrimitive(this.countdown);
    this.alertsPrimitive = new AlertsPrimitive(
      this.cc,
      () => host.alerts.forSymbol(this.chart.provider.id, this.chart.symbol),
      (id) => this.drawings.drawings.find((d) => d.id === id),
    );
    this.cc.candles.attachPrimitive(this.alertsPrimitive);

    this.controls = setupChartControls(this.cc, this.el, () => this.controlsChanged?.());
    this.indicatorLegend = setupIndicatorLegend({
      host: this.el,
      legend: this.legendEl,
      chart: this.chartEl,
      manager: this.indicators,
      onAlert: (config) => host.indicatorAlert(this, config),
    });
    this.chartAlerts = setupChartAlerts({
      alerts: host.alerts,
      cc: this.cc,
      drawings: this.drawings,
      status: this.status,
      chart: () => ({ providerId: this.chart.provider.id, symbol: this.chart.symbol, live: !!this.chart.provider.subscribe }),
    });
    this.drawings.onChange(() => this.chartAlerts.syncWithDrawings());
    this.priceAlertButton = setupPriceAlertButton({
      button: part<HTMLButtonElement>('.price-alert'),
      wrap: this.el,
      chartEl: this.chartEl,
      cc: this.cc,
      drawings: this.drawings,
      alerts: host.alerts,
      primitive: this.alertsPrimitive,
      live: () => !!this.chart.provider.subscribe,
      addAlertAt: (price) => this.chartAlerts.addAt(price),
      overOtherLine: (y) => host.overTradeLine(this, y),
    });
    const chartMenu = setupChartMenu({
      chartEl: this.chartEl,
      cc: this.cc,
      drawings: this.drawings,
      alerts: this.chartAlerts,
      live: () => !!this.chart.provider.subscribe,
      confirmClearAll: () => host.confirmClearAll(),
      viewChanged: () => this.controls.sync(),
      drawingEntries: (d) => host.drawingEntries(this, d),
    });
    this.chartMenu = chartMenu;
    this.crosshair = setupCrosshair(this.cc, this.chartEl, this.el);
    // A long press: the crosshair lines under the finger, with a "+" for the chart's menu.
    this.touchCrosshair = setupTouchCrosshair({
      wrap: this.el,
      chartEl: this.chartEl,
      cc: this.cc,
      lines: (x, y) => this.crosshair.showAt(x, y),
      openMenu: (x, y, price) => chartMenu.openAt(x, y, price),
    });
    // A finger draws with the tool's point above it, the crosshair there (drawings/touchAim.ts).
    attachTouchDrawing(
      this.chartEl,
      this.drawings,
      () => this.cc.paneSize(),
      (p) => this.showAim(p),
      () => !host.replayOn(this)?.isSelecting,
      () => this.touchCrosshair.shown,
      (x, y, reach) => this.priceAlertButton.lineNear(x, y, reach) ?? this.fingerLines?.(x, y, reach) ?? null,
    );
    this.el.addEventListener('pointerleave', () => host.crosshairMoved(this, null, null));
    // A drawing tool picked while a long press's crosshair shows: the finger draws now, so the
    // lines, the "+" and the library's own crosshair go (it sends no event for that: the legend
    // goes back to the last bar here).
    this.drawings.onToolChange(() => {
      if (!this.touchCrosshair.shown || this.drawings.currentTool === 'cursor') return;
      this.touchCrosshair.hide();
      this.cc.chart.clearCrosshairPosition();
      this.crosshairOnBar = false;
      this.showLegend(this.cc.lastCandle);
      this.indicatorLegend.showValues();
    });

    this.indicators.onChange(() => requestAnimationFrame(this.controls.sync));
    this.cc.chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      this.controls.sync();
      if (range && range.from < 30) void this.loadOlder();
      host.rangeMoved(this);
    });

    this.cc.chart.subscribeCrosshairMove((param) => {
      const bar = param.seriesData.get(this.cc.candles) as CandlestickData<Time> | undefined;
      this.crosshairOnBar = !!bar;
      // Put there by another panel's mouse (see syncCrosshair): the legend follows, nothing else.
      const fromMouse = !!param.sourceEvent;
      // Over an indicator pane there is no chart price (and no alert bell). The library also
      // sends this with no mouse event after new prices, with the mouse still where it was:
      // its place is kept then, and dropped only when it leaves (no point).
      if (fromMouse) this.mouseY = param.point && !param.paneIndex ? param.point.y : null;
      else if (!param.point) this.mouseY = null;
      const y = this.mouseY;
      this.crosshairPrice = y === null ? null : this.cc.yToPrice(y);
      // A finger's long press (the library's tracking mode): our lines under it.
      if (fromMouse || !param.point) this.touchCrosshair.follow(param.point ?? null, param.paneIndex ?? 0);
      // The bell follows this panel's own mouse only (another panel's moves would keep it from
      // hiding); a finger's crosshair has its "+" instead.
      if (!this.syncing) this.priceAlertButton.place(this.touchCrosshair.shown ? null : y);
      if (fromMouse) {
        this.cc.endSyncedCrosshair();
        // The time under the mouse, also right of the last bar (where there is no bar yet).
        const time = bar ? (bar.time as number) : param.logical !== undefined && param.point ? this.cc.logicalToTime(param.logical) : null;
        host.crosshairMoved(this, time, this.crosshairPrice);
      }
      this.showLegend(bar ? { time: bar.time as number, open: bar.open, high: bar.high, low: bar.low, close: bar.close } : this.cc.lastCandle);
      this.indicatorLegend.showValues(bar ? (bar.time as number) : undefined);
    });

    // New bars and live prices move the indicators' values in the legend (unless the crosshair is
    // on a bar: then that bar's values stay). At most once a frame: a busy market can send several
    // prices between two screen updates.
    let valuesFrame = 0;
    this.cc.onData((change) => {
      if (valuesFrame || change !== 'last') {
        if (change === 'all' && !this.crosshairOnBar) this.indicatorLegend.showValues();
        return;
      }
      valuesFrame = requestAnimationFrame(() => {
        valuesFrame = 0;
        if (this.crosshairOnBar) return;
        this.showLegend(this.cc.lastCandle);
        this.indicatorLegend.showValues();
      });
    });

    // Also when the window is hidden or closed: the next start then opens on the latest bars.
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && this.saveChartToCache());
    onWake(() => void this.refreshRecent());
  }

  /**
   * The crosshair where another panel's mouse is: on the bar holding `time`, with its OHLC in the
   * legend; at `price` only for the same symbol. Null time: gone.
   */
  syncCrosshair(time: number | null, price: number | null): void {
    this.syncing = true;
    const at = this.cc.showCrosshairAt(time, price);
    this.syncing = false;
    if (at) {
      this.synced = true;
      this.crosshair.showAt(at.x, at.y);
      return;
    }
    if (!this.synced) return;
    this.synced = false;
    this.syncing = true;
    this.cc.clearSyncedCrosshair();
    this.syncing = false;
    this.crosshair.showAt(null, null);
    // The library tells nothing when its crosshair is taken away: the legend goes back to the last bar here.
    this.crosshairOnBar = false;
    this.showLegend(this.cc.lastCandle);
    this.indicatorLegend.showValues();
  }

  /**
   * The crosshair where a drawing tool aims with a finger (null: gone): our lines, and the
   * chart's price and time labels with the legend on that bar, as for a mouse.
   */
  private showAim(p: { x: number; y: number } | null): void {
    const at = this.crosshair.aimAt(p?.x ?? null, p?.y ?? null);
    this.syncing = true;
    if (at) {
      const logical = this.cc.xToLogical(at.x);
      this.cc.showCrosshairAt(logical === null ? null : this.cc.logicalToTime(Math.round(logical)), this.cc.yToPrice(at.y));
      this.aiming = true;
    } else if (this.aiming) {
      this.aiming = false;
      this.cc.clearSyncedCrosshair();
      this.crosshairOnBar = false;
      this.showLegend(this.cc.lastCandle);
      this.indicatorLegend.showValues();
    }
    this.syncing = false;
  }

  /** Whether a finger's aim shows the crosshair (showAim). */
  private aiming = false;

  /** Whether a crosshair from another panel is on this chart. */
  private synced = false;
  /** True while that crosshair is being put or taken away (its events are not this panel's mouse). */
  private syncing = false;

  /** Set by main.ts: after this chart's buttons are synced (the top bar's vol / log / auto follow the active chart). */
  controlsChanged?: () => void;

  get provider(): DataProvider {
    return this.chart.provider;
  }

  get symbol(): string {
    return this.chart.symbol;
  }

  get timeframe(): Timeframe {
    return this.chart.timeframe;
  }

  /** The chart as saved in the tab's layout. */
  get panelChart(): PanelChart {
    return { provider: this.chart.provider.id, symbol: this.chart.symbol, timeframe: this.chart.timeframe };
  }

  /** Whether the panel already shows this: picking it again loads nothing (a failed load can be tried again). */
  showing(providerId: string, sym: string, tf: Timeframe): boolean {
    return this.loadedKey !== '' && this.loadedKey === chartKey(providerId, sym, tf);
  }

  /** Sets what the panel shows, without loading it (see load). */
  setChart(chart: { provider?: DataProvider; symbol?: string; timeframe?: Timeframe }): void {
    this.chart = { ...this.chart, ...chart };
  }

  /**
   * Shows a chart: loads it, unless it is on screen already or loading. A source this app doesn't have
   * (cTrader, from a desktop app's backup restored in the browser) becomes the first one, at that
   * source's own symbol.
   */
  show(chart: PanelChart, { load = true } = {}): void {
    const p = getProvider(chart.provider);
    const symbol = p.id === chart.provider ? chart.symbol : p.freeSymbolInput ? (settings.symbols[p.id] ?? p.defaultSymbol ?? '') : '';
    if (this.showing(p.id, symbol, chart.timeframe)) return;
    this.chart = { provider: p, symbol, timeframe: chart.timeframe };
    if (!load || (symbol && this.loadingKey === chartKey(p.id, symbol, chart.timeframe))) return;
    if (symbol) void this.load();
    else this.showNoChart();
  }

  /** The panel is not in the layout any more: no live prices, nothing loading; shown again, it loads afresh. */
  park(): void {
    this.saveChartToCache();
    this.cacheTarget = null;
    this.showStale(null);
    this.followFull = null;
    ++this.loadSeq;
    this.loadedKey = '';
    this.loadingKey = '';
    this.stopLive?.();
    this.stopLive = null;
    this.liveTimeframe = null;
    this.syncCountdown(); // its clock stops too
  }

  /** How this panel draws its bars (candles, Heikin Ashi, bars, line, area). */
  get chartType(): ChartType {
    return this.cc.chartType;
  }

  /** Draws this panel's bars another way, kept for its place (like its indicators). */
  setChartType(type: ChartType): void {
    this.cc.setChartType(type);
    saveChartType(this.index, type);
  }

  /** How much of the panel's top the glass top bar covers (layout/glassTop.ts). */
  setTopInset(px: number): void {
    this.el.style.setProperty('--inset-top', `${px}px`);
    this.cc.setTopInset(px);
  }

  /** Active or not: the active panel has a light frame, the keyboard and the top bar. */
  setActive(on: boolean): void {
    this.el.classList.toggle('active', on);
    this.drawings.setKeysActive(on);
  }

  syncCountdown(): void {
    // No countdown in a replay: the bar on screen is not the live one.
    this.countdown.setTimeframe(this.cc.appearance.countdown && !this.inReplay() ? this.liveTimeframe : null);
  }

  /** The legend's bar again (the last), unless the crosshair is on one. */
  refreshLegend(): void {
    if (!this.crosshairOnBar) this.showLegend(this.cc.lastCandle);
  }

  /**
   * Where this chart's view is, for the other panels to follow (time sync): the time at its right
   * edge; when the last bar is on screen, instead the share of the view left empty after it (so
   * every panel keeps its latest bar in view, whatever its timeframe).
   */
  viewAnchor(): ViewAnchor | null {
    const r = this.cc.chart.timeScale().getVisibleLogicalRange();
    const n = this.cc.barCount;
    if (!r || n === 0 || r.to <= r.from) return null;
    const last = n - 1;
    return { time: this.cc.logicalToTime(r.to), liveShare: r.to >= last ? (r.to - last) / (r.to - r.from) : null };
  }

  /** Scrolls this chart to another panel's view (time sync), keeping its own zoom. */
  followView(a: ViewAnchor): void {
    const ts = this.cc.chart.timeScale();
    const r = ts.getVisibleLogicalRange();
    const n = this.cc.barCount;
    if (!r || n === 0) return;
    const width = r.to - r.from;
    const to = a.liveShare !== null ? n - 1 + a.liveShare * width : this.cc.timeToLogical(a.time);
    if (Math.abs(to - r.to) < 0.01) return;
    this.cc.motion.stop();
    ts.setVisibleLogicalRange({ from: to - width, to });
  }

  /** Whether this chart shows the past: the replay runs here, or on another panel and this one follows it. */
  private inReplay(): boolean {
    return !!this.host.replayOn(this)?.active || this.host.replayClock(this) !== null;
  }

  /** While the replay runs on another panel: all of this chart's bars; only those up to its clock are shown. */
  private followFull: Candle[] | null = null;

  /**
   * Synced replay: the replay on another panel moved (or ended: null). This chart shows its bars
   * up to the replay's clock, with the forming bar where the replay's own bars can build it.
   */
  followReplay(state: ReplayClock | null): void {
    if (!state) {
      // Not following (also not when its next chart is still loading: the drawings say).
      if (this.followFull === null && !this.drawings.replayHidden) return;
      this.followFull = null;
      this.replayChanged(false);
      void this.load(); // the live chart again
      return;
    }
    if (this.followFull === null) {
      // Still loading: load() takes the replay's clock once its bars are in.
      if (!this.loadedKey) return;
      const all = this.cc.allCandles();
      // The replay starts before this chart's first bar: load() fetches older bars up to it.
      if (!coversClock(all, this.timeframe, state.clock)) {
        void this.load();
        return;
      }
      this.followFull = all;
      this.replayChanged(true);
    }
    const bars = barsByClock(this.followFull, this.timeframe, state.clock, state.finer);
    const view = this.cc.candlesView();
    const n = view.length;
    // A step: the same bars, the last one changed and maybe a few more: updated in place, the view stays.
    if (n > 0 && bars.length >= n && bars.length - n <= 64 && bars[0].time === view[0].time && bars[n - 1].time === view[n - 1].time) {
      for (let i = n - 1; i < bars.length; i++) if (i >= n || !sameBar(bars[i], view[i])) this.cc.update(bars[i]);
    } else {
      this.cc.setData(bars, TF_SECONDS[this.timeframe], this.cc.barsInView());
    }
    if (!this.crosshairOnBar) this.showLegend(this.cc.lastCandle);
  }

  /** A replay started or ended here: its bars never go into the candle cache (the next load sets it again). */
  replayChanged(active: boolean): void {
    if (active) this.cacheTarget = null;
    // The drawings already there could give away what happens next: hidden while replaying.
    this.drawings.setReplay(active);
    this.syncCountdown();
    this.refreshLegend();
    this.controls.sync();
  }

  /** The cached bars on screen that are not recent (null: none). */
  private stale: { asOf: number | undefined; failed: boolean } | null = null;

  /** Dims the chart and tells the age of its cached bars, or (null) shows it as usual again. */
  private showStale(state: { asOf: number | undefined; failed: boolean } | null): void {
    this.stale = state;
    this.chartEl.classList.toggle('stale', !!state);
    this.staleNote.classList.toggle('hidden', !state);
    if (!state) return void (this.staleNote.textContent = '');
    const age = state.asOf === undefined ? null : formatAge(Date.now() - state.asOf);
    this.staleNote.textContent = age
      ? t(state.failed ? 'app.staleFailed' : 'app.staleUpdating', { age })
      : t(state.failed ? 'app.staleFailedUnknown' : 'app.staleUpdatingUnknown');
  }

  /** Shows the loading bar until the returned function is called (once counts; again does nothing). */
  private startLoading(): () => void {
    this.pendingLoads++;
    this.loadingBar.classList.add('active');
    let ended = false;
    return () => {
      if (ended) return;
      ended = true;
      this.pendingLoads = Math.max(0, this.pendingLoads - 1);
      if (this.pendingLoads === 0) this.loadingBar.classList.remove('active');
    };
  }

  /** Keeps the chart's latest bars, so it appears at once when it is opened again. */
  saveChartToCache(): void {
    if (!this.cacheTarget || this.inReplay() || this.host.replayOn(this)?.isSelecting || this.cc.barCount === 0) return;
    void candleCache.write(this.cacheTarget.key, this.cc.candlesView().slice(-this.cacheTarget.bars), this.dataAt || undefined);
  }

  /** A source with nothing to show yet (a CSV file not opened): an empty chart, no live prices, a hint. */
  showNoChart(): void {
    this.saveChartToCache();
    this.cacheTarget = null;
    this.showStale(null);
    this.host.chartChanged(this);
    ++this.loadSeq; // a chart still loading is not shown
    this.loadedKey = '';
    this.loadingKey = '';
    this.cc.setData([], TF_SECONDS[this.timeframe]);
    this.showLegend(undefined);
    this.stopLive?.();
    this.stopLive = null;
    this.liveTimeframe = null;
    this.syncCountdown();
    this.status.set(t('app.openCsvToStart'));
  }

  /**
   * Puts a new chart's bars on screen, with everything that goes with them (drawings, legend,
   * levels). `loaded` settles once the chart's own fresh bars are in (see chartShown).
   */
  private showCandles(candles: Candle[], loaded: Promise<unknown>): void {
    this.cc.setData(candles, TF_SECONDS[this.timeframe]);
    this.chartShown(loaded);
  }

  /** What follows a new chart's bars on screen (set by showCandles, or by a replay going on). */
  private chartShown(loaded: Promise<unknown>): void {
    // A new symbol or timeframe: frame its prices once, even with auto-scale off.
    this.cc.fitPrice();
    // Previous day/week/month highs and lows come from this source's own bars of those periods,
    // asked once the chart's own bars are in, and marked as levels: cTrader drops a chart's history
    // requests still waiting when another chart is asked for, so these must not count as one.
    const { provider: source, symbol: sym } = this.chart;
    const panel = this.index;
    const after = loaded.then(
      () => {},
      () => {},
    );
    this.indicators.setPeriodSource({ key: `${source.id}:${sym}`, fetch: (tf) => after.then(() => source.getCandles(sym, tf, { for: 'levels', panel })) });
    this.drawings.setStorageKey(`${source.id}:${sym}`);
    this.drawings.setTimeframe(this.timeframe);
    this.showLegend(this.cc.lastCandle);
    this.controls.sync();
    this.host.chartShown(this);
  }

  async load(): Promise<void> {
    this.saveChartToCache();
    this.cacheTarget = null;
    this.host.chartChanged(this);
    const { provider, symbol, timeframe } = this.chart;
    if (!symbol) return;
    const seq = ++this.loadSeq;
    const panel = this.index;
    this.loadedKey = '';
    this.loadingKey = '';
    this.dataAt = 0;
    this.showStale(null);
    this.stopLive?.();
    this.stopLive = null;
    this.liveTimeframe = null;
    this.syncCountdown();
    this.historyLoading = false;
    this.historyDone = false;
    if (provider.account && !provider.account.isConnected()) {
      this.cc.setData([], TF_SECONDS[timeframe]);
      this.showLegend(undefined);
      this.status.set(t('app.connectAccount', { source: shortSourceName(provider.id) }));
      return;
    }
    this.status.set(t('app.loading', { symbol, timeframe: TF_LABELS[timeframe] }));
    this.loadingKey = chartKey(provider.id, symbol, timeframe);
    const done = this.startLoading();
    const key = cacheKey(provider.id, symbol, timeframe);
    const replay = this.host.replayOn(this);
    const following = this.host.replayClock(this) !== null;
    // The bars of the chart before (another timeframe, say) are not this one's: replay steps wait
    // for the new bars (followReplay does nothing while loadedKey is empty).
    this.followFull = null;
    // No replay any more (it ended while this panel was away or loading): its drawings show again.
    if (!following && !replay?.active && this.drawings.replayHidden) this.replayChanged(false);
    // Not in a replay (it needs the bars up to its date) and not for a CSV file (already local).
    const useCache = !replay?.active && !following && provider !== csv;

    try {
      // The source is asked at once; meanwhile a chart opened before is drawn from the cache.
      const fresh = provider.getCandles(symbol, timeframe, { panel });
      fresh.catch(() => {}); // a newer chart may leave it unawaited; its error is shown below otherwise
      const cached = useCache ? await candleCache.read(key) : null;
      if (seq !== this.loadSeq) return; // a newer request has started
      if (cached?.candles.length) {
        this.showCandles(cached.candles, fresh);
        // Old bars are not passed off as live: dimmed, with their age, until the source's come.
        // Recent ones are the chart as it is: no loading bar while the source catches up quietly.
        if (!isFreshCache(cached.asOf, Date.now())) this.showStale({ asOf: cached.asOf, failed: false });
        else done();
      } else if (this.cc.barCount > 0) this.chartEl.classList.add('loading');

      let candles = await fresh;
      if (seq !== this.loadSeq) return;
      if (candles.length === 0) throw new Error(t('app.noData', { symbol }));

      if (replay?.active) {
        // Keep the replay's date: fetch older bars until it is covered, then show up to it.
        for (let page = 0; page < 40 && !replay.covers(candles) && provider.getCandlesBefore; page++) {
          const older = await provider.getCandlesBefore(symbol, timeframe, candles[0].time, { panel });
          if (seq !== this.loadSeq) return;
          const add = older.filter((c) => c.time < candles[0].time);
          if (add.length === 0) break;
          candles = [...add, ...candles];
        }
        replay.resume(candles, TF_SECONDS[timeframe]);
        this.chartShown(fresh);
      } else if (following) {
        // The replay runs on another panel: the bars up to its clock, older ones fetched until they reach it.
        const clockNow = () => this.host.replayClock(this)?.clock ?? Infinity;
        for (let page = 0; page < 40 && !coversClock(candles, timeframe, clockNow()) && provider.getCandlesBefore; page++) {
          const older = await provider.getCandlesBefore(symbol, timeframe, candles[0].time, { panel });
          if (seq !== this.loadSeq) return;
          const add = older.filter((c) => c.time < candles[0].time);
          if (add.length === 0) break;
          candles = [...add, ...candles];
        }
        const state = this.host.replayClock(this);
        if (!state) {
          // The replay ended meanwhile: the live chart.
          this.followFull = null;
          this.showCandles(candles, fresh);
        } else {
          this.followFull = candles;
          this.cc.setData(barsByClock(candles, timeframe, state.clock, state.finer), TF_SECONDS[timeframe]);
          this.chartShown(fresh);
          this.replayChanged(true); // nothing new when it was following already
        }
      } else if (cached?.candles.length && meetsCache(cached.candles, candles)) {
        // The fresh bars go over the cached ones; the view stays where it is.
        this.cc.mergeRecent(candles);
        this.cc.reframeIfOffscreen();
        this.showLegend(this.cc.lastCandle);
        this.controls.sync();
      } else {
        // Nothing cached, or the chart was away longer than one load covers: the fresh bars alone.
        this.showCandles(candles, fresh);
      }
      this.dataAt = Date.now();
      this.showStale(null);
      this.status.ready();
      this.loadedKey = chartKey(provider.id, symbol, timeframe);
      if (useCache) {
        this.cacheTarget = { key, bars: Math.min(MAX_BARS, candles.length) };
        this.saveChartToCache();
      }

      if (provider.subscribe) {
        this.liveTimeframe = timeframe;
        this.syncCountdown();
        this.stopLive = provider.subscribe(symbol, timeframe, (c) => {
          if (seq !== this.loadSeq) return;
          if (this.inReplay()) {
            // Alerts keep watching the live price; the chart stays in the past.
            this.host.alerts.observe(provider.id, symbol, c.close);
            return;
          }
          // A bar more than one step after the last: the feed was away, fetch what it missed.
          const last = this.cc.lastCandle;
          if (last && c.time > last.time + TF_SECONDS[timeframe]) void this.refreshRecent();
          this.cc.update(c); // the legend follows (see cc.onData)
          this.dataAt = Date.now();
          this.host.alerts.observe(provider.id, symbol, c.close);
        });
      }
    } catch (err) {
      if (seq === this.loadSeq) {
        this.status.error(err);
        // Cached bars still on screen stay dimmed: the source could not bring them up to date.
        if (this.stale) this.showStale({ ...this.stale, failed: true });
      }
    } finally {
      done();
      if (seq === this.loadSeq) {
        this.chartEl.classList.remove('loading');
        this.loadingKey = '';
      }
    }
  }

  /**
   * Fetches the latest bars again and puts them over the chart's: after a wake from sleep or a
   * network change, or when the live feed skipped bars, so no hole is left in the chart.
   */
  async refreshRecent(): Promise<void> {
    if (this.refreshing || this.inReplay() || !this.liveTimeframe || this.cc.barCount === 0) return;
    const seq = this.loadSeq;
    const { provider, symbol, timeframe } = this.chart;
    this.refreshing = true;
    try {
      const recent = await provider.getCandles(symbol, timeframe, { panel: this.index, for: 'refresh' });
      if (seq !== this.loadSeq || this.inReplay()) return;
      this.cc.mergeRecent(recent);
      this.dataAt = Date.now();
      this.showLegend(this.cc.lastCandle);
    } catch {
      /* the live feed keeps the chart going; the next wake or gap tries again */
    } finally {
      this.refreshing = false;
    }
  }

  /** Loads the page of history before the first bar when the user scrolls to the left edge. */
  private async loadOlder(): Promise<void> {
    const before = this.cc.firstTime;
    const { provider, symbol, timeframe } = this.chart;
    if (this.historyLoading || this.historyDone || !provider.getCandlesBefore || before === undefined) return;
    const seq = this.loadSeq;
    this.historyLoading = true;
    this.status.set(t('app.loadingOlder'));
    const done = this.startLoading();
    try {
      const older = await provider.getCandlesBefore(symbol, timeframe, before, { panel: this.index });
      if (seq !== this.loadSeq) return;
      const added = this.cc.prependData(older);
      const replay = this.host.replayOn(this);
      if (replay?.active) replay.prepend(older);
      const full = this.followFull;
      if (full) this.followFull = [...older.filter((c) => !full.length || c.time < full[0].time), ...full];
      if (added === 0) this.historyDone = true;
      this.status.ready();
    } catch (err) {
      if (seq === this.loadSeq) this.status.error(err);
    } finally {
      done();
      if (seq === this.loadSeq) this.historyLoading = false;
    }
  }

  showLegend(c: Candle | undefined): void {
    const el = this.legendEl;
    if (!c) {
      el.textContent = '';
      return;
    }
    this.legendBar = c;
    const cls = c.close >= c.open ? 'up' : 'down';
    const f = (n: number) => this.cc.formatPrice(n);
    const root = document.documentElement.classList;
    if (root.contains('mobile') && !root.contains('legend-full')) {
      // A phone: the close and the change from the close before, until the legend is tapped.
      const change = barChange(this.cc.candlesView(), c.time);
      const changeCls = change === null ? cls : change >= 0 ? 'up' : 'down';
      el.innerHTML = `<b></b><span class="${changeCls}">${f(c.close)}</span>${change === null ? '' : ` <span class="${changeCls}">${signedPercent(change)}</span>`}`;
    } else
      el.innerHTML =
        `<b></b>${t('app.legendOpen')} <span class="${cls}">${f(c.open)}</span>  ${t('app.legendHigh')} <span class="${cls}">${f(c.high)}</span>  ` +
        `${t('app.legendLow')} <span class="${cls}">${f(c.low)}</span>  ${t('app.legendClose')} <span class="${cls}">${f(c.close)}</span>`;
    // Symbol names come from user input or file names, so set them as text, never as HTML.
    el.querySelector('b')!.textContent = `${this.symbol} · ${TF_LABELS[this.timeframe]}`;
  }
}

const FULL_LEGEND_KEY = 'chartdesk:legendFull';
/** Sent when the phone's legends turn short or whole: every panel draws its own again. */
const LEGEND_EVENT = 'chartdesk:legend';
/** The phone's legends show the whole bar (`html.legend-full`), kept across visits. */
try {
  document.documentElement.classList.toggle('legend-full', localStorage.getItem(FULL_LEGEND_KEY) === '1');
} catch {
  /* no storage: the short legend */
}
function toggleFullLegend(): void {
  const on = document.documentElement.classList.toggle('legend-full');
  window.dispatchEvent(new Event(LEGEND_EVENT));
  try {
    localStorage.setItem(FULL_LEGEND_KEY, on ? '1' : '0');
  } catch {
    /* ignore */
  }
}

function sameBar(a: Candle, b: Candle): boolean {
  return a.time === b.time && a.open === b.open && a.high === b.high && a.low === b.low && a.close === b.close && a.volume === b.volume;
}
