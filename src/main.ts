import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-ext-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-ext-500.css';
import '@fontsource/roboto/latin-700.css';
import '@fontsource/roboto/latin-ext-700.css';
import './style.css';
import { plural, t, translatePage } from './i18n';
import type { CandlestickData, Time } from 'lightweight-charts';
import { AlertManager } from './alerts/AlertManager';
import { AlertsPrimitive } from './alerts/AlertsPrimitive';
import { ALERTABLE, setupChartAlerts, shortSourceName } from './alerts/chartAlerts';
import { unlockAudioOnFirstInteraction } from './alerts/notify';
import { IndicatorAlertWatcher } from './alerts/IndicatorAlertWatcher';
import { setupPriceAlertButton } from './alerts/priceAlertButton';
import { $, isTyping } from './app/dom';
import { saveSettings, settings } from './app/settings';
import { createStatusLine } from './app/status';
import { activeTab, addTab, closeTab, loadTabs, moveTab, saveTabs, updateActive, type ChartTab, type TabsState } from './app/tabs';
import { chooseAndRestoreBackup, downloadBackup } from './backup';
import { contrastText, effectiveTextColor, loadAppearance, saveAppearance, withAlpha, type Appearance } from './chart/appearance';
import { ChartController } from './chart/ChartController';
import { BarCountdown } from './chart/countdown';
import { desktopWindow, IS_DESKTOP, openLinksInBrowser } from './desktop';
import { DrawingManager } from './drawings/DrawingManager';
import { initDrawingStorage } from './drawings/storage';
import { IndicatorManager } from './indicators/IndicatorManager';
import { IS_MAC } from './platform';
import { csv, getProvider, PROVIDERS, type DataProvider, type SymbolInfo } from './providers';
import { cacheKey, candleCache, meetsCache, MAX_BARS } from './providers/candleCache';
import { searchAll } from './providers/search';
import { onWake } from './providers/wake';
import { Replay } from './replay';
import { createOrderTicket } from './trading/orderTicket';
import { ReplayTrading } from './trading/replayTrading';
import { attachTradeLineDrag } from './trading/tradeLineDrag';
import { createTradesPanel } from './trading/tradesPanel';
import { pendingKind } from './trading/engine';
import { TF_LABELS, TF_SECONDS, TIMEFRAMES, type Candle, type Timeframe } from './types';
import { setupAboutDialogs } from './ui/aboutDialogs';
import { setupBackgroundAlerts } from './ui/backgroundSettings';
import { setupAccountButton } from './ui/accountButton';
import { createAlertsPanel } from './ui/alertsPanel';
import { openIndicatorAlertDialog } from './ui/indicatorAlertDialog';
import { setupChartControls } from './ui/chartControls';
import { setupChartMenu } from './ui/chartMenu';
import { setupCrosshair } from './ui/crosshair';
import { makeDraggable } from './ui/draggable';
import { createDrawingsList } from './ui/drawingsList';
import { setupFullscreen } from './ui/fullscreen';
import { setupIndicatorsUi } from './ui/indicators';
import { keepBarsClearOfLegend } from './ui/keepClear';
import { setupQuickSearch } from './ui/quickSearch';
import { createRightPanel } from './ui/rightPanel';
import { enhanceSelect } from './ui/selectMenu';
import { createSettingsDialog } from './ui/settingsDialog';
import { setupSidebar } from './ui/sidebar';
import { setupSnapshot } from './ui/snapshotMenu';
import { createStyleBar } from './ui/styleBar';
import { attachSymbolSearch } from './ui/symbolSearch';
import { setupTelegramSettings } from './ui/telegramSettings';
import { createTabStrip } from './ui/tabStrip';
import { installTabKeys } from './ui/tabKeys';
import { symbolIcon } from './symbols/icon';
import { createTimeframeBar } from './ui/timeframes';
import { installTooltips } from './ui/tooltips';
import { ICONS, MOD, TOOLS } from './ui/tools';
import { setupUpdates } from './ui/updates';
import { createWatchlist } from './ui/watchlist';

// This file puts the app together: the chart and its parts, the top bar, and loading data.
// The parts themselves live in their own modules (ui/, alerts/, app/ …).

// --- elements ----------------------------------------------------------------

// index.html's texts in the UI's language, before anything reads them.
translatePage();

const providerSelect = $<HTMLSelectElement>('provider');
const symbolInput = $<HTMLInputElement>('symbol');
const csvButton = $<HTMLLabelElement>('csvButton');
const csvFile = $<HTMLInputElement>('csvFile');
const undoButton = $<HTMLButtonElement>('undo');
const redoButton = $<HTMLButtonElement>('redo');
const legendEl = $<HTMLDivElement>('legend');
const chartWrap = $<HTMLElement>('chartWrap');
const chartEl = $<HTMLDivElement>('chart');

// --- state -------------------------------------------------------------------

let provider: DataProvider = getProvider(settings.provider);
let symbol = provider.freeSymbolInput ? (settings.symbols[provider.id] ?? provider.defaultSymbol ?? '') : '';
let timeframe: Timeframe = TIMEFRAMES.includes(settings.timeframe) ? settings.timeframe : '1h';
// The chart tabs; the chart opens on the active one (the first time, on the chart as it was).
let tabs: TabsState = loadTabs({ provider: provider.id, symbol, timeframe });
({ provider, symbol, timeframe } = tabChart(activeTab(tabs)));
let stopLive: (() => void) | null = null;
let loadSeq = 0;
let historyLoading = false;
let historyDone = false;
/** Timeframe of the live (still forming) bars on screen, or null for static data like a CSV file. */
let liveTimeframe: Timeframe | null = null;
/**
 * The chart on screen, to keep in the candle cache when it is left (with the live bars it got
 * since): its cache key and how many bars one load of it fetched. Null while nothing is to be
 * kept (a replay's bars are the past, a CSV file is on the disk already).
 */
let cacheTarget: { key: string; bars: number } | null = null;

const cc = new ChartController(chartEl);
cc.setAutoScale(settings.autoScale);
const drawings = new DrawingManager(cc, chartEl);
const indicators = new IndicatorManager(cc);
const indicatorsUi = setupIndicatorsUi({
  button: $<HTMLButtonElement>('indicatorsButton'),
  host: chartWrap,
  legend: legendEl,
  chart: chartEl,
  manager: indicators,
  onAlert: (config) => {
    // A replay's bars are the past: an alert on them would never see a live price.
    if (replay.active) return status.set(t('app.alertsInReplay'), true);
    if (!chartAlerts.canAlert() || cc.barCount === 0) return;
    openIndicatorAlertDialog({
      config,
      symbol,
      timeframe,
      decimals: cc.pricePrecision,
      candles: cc.candlesView(),
      onCreate: (spec) => chartAlerts.addOnIndicator(spec),
    });
  },
});
const countdown = new BarCountdown(cc);
cc.candles.attachPrimitive(countdown);

// The date is on the replay bar; the status line only says that this is a replay.
const status = createStatusLine($('status'), () => (replay.active ? t(replay.atEnd ? 'app.replayEnd' : 'app.replay') : ''));

function syncCountdown(): void {
  // No countdown in a replay: the bar on screen is not the live one.
  countdown.setTimeframe(cc.appearance.countdown && !replay.active ? liveTimeframe : null);
}

// --- bar replay ----------------------------------------------------------------------

const replay = new Replay({
  cc,
  wrap: chartWrap,
  timeframe: () => timeframe,
  onChange: syncReplay,
  onExit: () => {
    trading.end();
    void load();
  },
  // Another start bar is another session: the trades so far end where the replay was.
  onStart: () => trading.end(),
  onBar: (bar) => trading.onBar(bar),
});

// --- trading in replay ----------------------------------------------------------------

const trading = new ReplayTrading({ cc, chart: () => ({ providerId: provider.id, symbol, timeframe: TF_LABELS[timeframe] }) });
const syncOrderTicket = createOrderTicket(chartWrap, chartEl, cc, trading, () => replay.active);
const tradeLines = attachTradeLineDrag({ host: chartWrap, chartEl, cc, trading, isCursor: () => drawings.currentTool === 'cursor' });

const replayButton = $<HTMLButtonElement>('replay');
replayButton.innerHTML = ICONS.replay;
replayButton.title = t('app.replayButton');
replayButton.addEventListener('click', () => {
  if (replay.isSelecting) replay.cancelSelecting();
  else replay.startSelecting();
});

function syncReplay(): void {
  // A replay shows the past: its bars never go into the candle cache (the next load sets it again).
  if (replay.active) cacheTarget = null;
  replayButton.classList.toggle('active', replay.active || replay.isSelecting);
  // The drawings already there could give away what happens next: hidden while replaying.
  drawings.setReplay(replay.active);
  syncCountdown();
  if (!crosshairActive) showLegend(cc.lastCandle);
  if (replay.active) status.ready();
  syncOrderTicket();
  controls.sync();
}

// Shift + → shows the next bar (when no drawing is selected; then the arrows move the drawing).
window.addEventListener('keydown', (e) => {
  if (isTyping(e.target)) return;
  if (!replay.active || drawings.selectedIds.length || !e.shiftKey || e.key !== 'ArrowRight' || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  replay.pause();
  replay.step();
});
drawings.setMagnet(settings.magnet);
drawings.setHidden(settings.drawingsHidden);

// --- appearance ---------------------------------------------------------------

const controls = setupChartControls(cc, chartWrap, () => {
  applyAppearance({ ...cc.appearance, showVolume: !cc.appearance.showVolume });
  settingsDialog.sync();
});

function applyAppearance(a: Appearance): void {
  cc.applyAppearance(a);
  indicators.setValueLabels(a.indicatorLabels);
  saveAppearance(a);
  document.body.classList.toggle('light', a.theme === 'light');
  document.body.style.setProperty('--up', a.upColor);
  document.body.style.setProperty('--down', a.downColor);
  document.body.style.setProperty('--chart-text', effectiveTextColor(a));
  document.body.style.setProperty('--chart-bg', a.background);
  document.body.style.setProperty('--crosshair', withAlpha(contrastText(a.background), 0.3));
  controls.sync();
  drawings.redraw();
  syncCountdown();
}

const alerts = new AlertManager();
// Indicator alerts follow their own bars, whatever the chart shows.
new IndicatorAlertWatcher(alerts);

/**
 * An indicator's alerts go with it: taking it off the chart deletes them (each keeps the
 * indicator's id in its copy of the settings). Returns how many went.
 */
function dropAlertsOfRemovedIndicators(): number {
  const ids = new Set(indicators.list.map((c) => c.id));
  const gone = alerts.all.filter((a) => a.indicator && !ids.has(a.indicator.config.id));
  for (const a of gone) alerts.remove(a.id);
  return gone.length;
}
// Alerts left from indicators removed before this was so.
dropAlertsOfRemovedIndicators();
indicators.onChange(() => {
  const n = dropAlertsOfRemovedIndicators();
  if (!n) return;
  const text = plural(n, 'app.indicatorAlertDeletedOne', 'app.indicatorAlertDeletedOther');
  status.set(text);
  setTimeout(() => status.text === text && status.ready(), 4000);
});
// Desktop app: alerts keep working after the window is closed (Settings → Alerts).
const alertsInBackground = setupBackgroundAlerts(alerts);

const settingsDialog = createSettingsDialog(() => cc.appearance, applyAppearance, {
  onExport: async () => {
    const s = await downloadBackup();
    if (!s) return; // "Save as" cancelled
    status.set(
      t('app.backupSaved', {
        drawings: plural(s.drawings, 'settings.drawingsOne', 'settings.drawingsOther'),
        symbols: plural(s.drawingSymbols.length, 'settings.symbolsOne', 'settings.symbolsOther'),
        alerts: plural(s.alerts, 'settings.alertsOne', 'settings.alertsOther'),
      }),
    );
  },
  onImport: () => chooseAndRestoreBackup((message) => status.set(message, true)),
  chartData: { usage: () => candleCache.usage(), clear: () => candleCache.clear() },
}, [setupTelegramSettings(), alertsInBackground, setupUpdates()]);
applyAppearance(loadAppearance());
// Canvas text (scales, drawings) is measured with the font loaded at that moment: draw again once Roboto is in.
void document.fonts?.ready.then(() => applyAppearance({ ...cc.appearance, fontSize: cc.appearance.fontSize }));

// --- top bar ---------------------------------------------------------------------

for (const p of PROVIDERS) {
  // "Bybit TradFi (forex, gold, stocks)": the part in brackets goes on the menu's second line.
  const [, main, detail] = /^(.*?)(?:\s*\((.*)\))?$/.exec(p.name)!;
  const option = new Option(main, p.id);
  if (detail) option.dataset.detail = detail;
  if (p.description) option.title = p.description;
  providerSelect.append(option);
}
enhanceSelect(providerSelect);

/** What the chart has loaded fully (source, symbol, timeframe), or '' while loading or after an error. */
let loadedKey = '';
const chartKey = (providerId: string, sym: string, tf: Timeframe) => `${providerId}\n${sym}\n${tf}`;
/** Whether the chart already shows this: picking it again loads nothing (a failed load can be tried again). */
const showing = (providerId: string, sym: string, tf: Timeframe): boolean => loadedKey !== '' && loadedKey === chartKey(providerId, sym, tf);

const syncTimeframeUi = createTimeframeBar($('timeframes'), (tf) => {
  if (showing(provider.id, symbol, tf)) return;
  timeframe = tf;
  settings.timeframe = tf;
  saveSettings();
  void load();
});

undoButton.innerHTML = ICONS.undo;
undoButton.title = t('app.undo', { key: `${MOD}Z` });
undoButton.addEventListener('click', () => drawings.undo());
redoButton.innerHTML = ICONS.redo;
redoButton.title = t('app.redo', { key: `${MOD}⇧Z` });
redoButton.addEventListener('click', () => drawings.redo());

providerSelect.addEventListener('change', () => {
  provider = getProvider(providerSelect.value);
  settings.provider = provider.id;
  saveSettings();
  symbol = provider.freeSymbolInput ? (settings.symbols[provider.id] ?? provider.defaultSymbol ?? '') : '';
  syncProviderUi();
  if (provider.freeSymbolInput && symbol) void load();
  else if (!provider.freeSymbolInput) showNoChart();
});

/** A source with nothing to show yet (a CSV file not opened): an empty chart, no live prices, a hint. */
function showNoChart(): void {
  saveChartToCache();
  cacheTarget = null;
  syncTab();
  ++loadSeq; // a chart still loading is not shown
  loadedKey = '';
  cc.setData([], TF_SECONDS[timeframe]);
  showLegend(undefined);
  stopLive?.();
  stopLive = null;
  liveTimeframe = null;
  syncCountdown();
  status.set(t('app.openCsvToStart'));
}

// The symbol box searches every source; picking a result from another source switches to it.
/** The "+" on search results: adds the symbol to the watchlist (the watchlist is made further down). */
const searchWatchlist = {
  group: (item: SymbolInfo) => watchlist.groupOf({ providerId: item.providerId ?? provider.id, symbol: item.symbol }),
  add: (item: SymbolInfo, x: number, y: number, done: () => void) =>
    watchlist.promptAdd({ providerId: item.providerId ?? provider.id, symbol: item.symbol }, x, y, done),
};

attachSymbolSearch(symbolInput, {
  search: (q, partial) => (provider.searchSymbols ? searchAll(q, provider.id, partial) : null),
  onPick: (s, item) => selectSymbol(item?.providerId ?? provider.id, s.toUpperCase()),
  watchlist: searchWatchlist,
});
// Leaving the box without picking puts the chart's symbol back.
symbolInput.addEventListener('blur', () => setTimeout(() => (symbolInput.value = symbol), 0));

// Typing a letter on the chart opens a symbol search with it, like TradingView.
setupQuickSearch({
  search: (q, partial) => (provider.searchSymbols ? searchAll(q, provider.id, partial) : null),
  onPick: (s, item) => selectSymbol(item?.providerId ?? provider.id, s.toUpperCase()),
  watchlist: searchWatchlist,
  canOpen: () =>
    !!provider.searchSymbols &&
    !replay.isSelecting &&
    !document.querySelector('dialog[open], .context-menu, .select-menu:not(.hidden), .palette:not(.hidden), .levels-menu:not(.hidden), .indicator-dialog:not(.hidden), .indicator-settings:not(.hidden)'),
});

csvFile.addEventListener('change', async () => {
  const file = csvFile.files?.[0];
  csvFile.value = '';
  if (!file) return;
  try {
    status.set(t('app.reading', { file: file.name }));
    symbol = await csv.loadFile(file);
    symbolInput.value = symbol;
    const base = csv.baseTimeframe(symbol);
    if (TF_SECONDS[timeframe] < TF_SECONDS[base]) timeframe = base;
    await load();
  } catch (err) {
    status.error(err);
  }
});

// Sources that need signing in (cTrader).
const syncAccountUi = setupAccountButton($<HTMLButtonElement>('accountButton'), () => provider, status, () => void load());

function syncProviderUi(): void {
  providerSelect.value = provider.id;
  symbolInput.value = symbol;
  symbolInput.disabled = !provider.freeSymbolInput;
  csvButton.classList.toggle('hidden', provider.id !== csv.id);
  providerSelect.title = provider.description ?? t('page.dataSource');
  syncAccountUi();
}

/** Opens a symbol on the chart, switching the data source if needed. */
function selectSymbol(providerId: string, newSymbol: string): void {
  if (showing(providerId, newSymbol, timeframe)) {
    symbolInput.value = symbol;
    return;
  }
  if (providerId !== provider.id) {
    provider = getProvider(providerId);
    settings.provider = provider.id;
  }
  symbol = newSymbol;
  if (provider.freeSymbolInput) settings.symbols[provider.id] = symbol;
  saveSettings();
  syncProviderUi();
  void load();
}

// --- left toolbar ------------------------------------------------------------------

const sidebar = setupSidebar($('sidebar'), drawings, () => symbol);

// --- alerts -------------------------------------------------------------------------

const alertsPrimitive = new AlertsPrimitive(cc, () => alerts.forSymbol(provider.id, symbol));
cc.candles.attachPrimitive(alertsPrimitive);
unlockAudioOnFirstInteraction();

const chartAlerts = setupChartAlerts({
  alerts,
  cc,
  drawings,
  status,
  chart: () => ({ providerId: provider.id, symbol, live: !!provider.subscribe }),
});

/** Price under the mouse on the chart, for ⌥A. */
let crosshairPrice: number | null = null;

const alertsPanel = createAlertsPanel({
  button: $<HTMLButtonElement>('alerts'),
  manager: alerts,
  context: () => ({ canAlert: !!provider.subscribe && cc.barCount > 0, price: cc.lastCandle?.close, format: (p) => cc.formatPrice(p) }),
  onAdd: (price) => chartAlerts.addAt(price),
  onSelect: (a) => selectSymbol(a.providerId, a.symbol),
});

const syncStyleBar = createStyleBar(chartWrap, drawings, {
  supports: (d) => ALERTABLE.includes(d.type),
  has: (id) => chartAlerts.hasActive(id),
  toggle: (d) => chartAlerts.toggleOnDrawing(d),
});
makeDraggable($('styleBar'), chartWrap, 'chartdesk:styleBarPos');

const keepFloatingBarsClear = keepBarsClearOfLegend(chartWrap, legendEl, [$('styleBar'), document.getElementById('replayHint'), document.getElementById('orderTicket')]);
indicators.onChange(() => requestAnimationFrame(keepFloatingBarsClear));

const priceAlertButton = setupPriceAlertButton({
  button: $<HTMLButtonElement>('priceAlertButton'),
  wrap: chartWrap,
  chartEl,
  cc,
  drawings,
  alerts,
  primitive: alertsPrimitive,
  live: () => !!provider.subscribe,
  addAlertAt: (price) => chartAlerts.addAt(price),
  overOtherLine: (y) => tradeLines.activeAt(y),
});

alerts.onChange(() => {
  alertsPrimitive.requestUpdate();
  alertsPanel.sync();
  syncStyleBar();
});

// --- drawings -------------------------------------------------------------------------

// The brush shows the style bar for its own look; other tools hide it.
drawings.onToolChange(() => syncStyleBar());

// Several drawings selected (⌘/Ctrl): the status line says how many and what can be done.
let selectionNote: string | null = null;
function syncSelectionNote(): void {
  const n = drawings.selectedIds.length;
  if (n > 1) {
    selectionNote = t('app.selectedMany', { n, key: IS_MAC ? 'Delete' : 'Del' });
    status.set(selectionNote);
  } else if (selectionNote) {
    if (status.text === selectionNote) status.ready();
    selectionNote = null;
  }
}

drawings.onChange(() => {
  chartAlerts.syncWithDrawings();
  syncStyleBar();
  undoButton.disabled = !drawings.canUndo;
  redoButton.disabled = !drawings.canRedo;
  syncSelectionNote();
});

// Alt/Option + key selects a tool; Alt/Option + A sets an alert at the cursor's price.
window.addEventListener('keydown', (e) => {
  if (isTyping(e.target)) return;
  if (!e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.code === 'KeyA') {
    e.preventDefault();
    const price = crosshairPrice ?? cc.lastCandle?.close;
    if (price !== undefined) chartAlerts.addAt(price);
    return;
  }
  const t = TOOLS.find((d) => d.key === e.code);
  if (t) {
    e.preventDefault();
    drawings.setTool(t.id);
  }
});

setupChartMenu({
  chartEl,
  cc,
  drawings,
  alerts: chartAlerts,
  live: () => !!provider.subscribe,
  confirmClearAll: () => sidebar.confirmClearAll(),
  viewChanged: () => controls.sync(),
  // In a replay, a long or short position drawing can be traded: entry, stop and target from it.
  drawingEntries: (d) => {
    if (!replay.active || (d.type !== 'long' && d.type !== 'short') || trading.price === undefined) return [];
    const side = d.type === 'long' ? 'buy' : 'sell';
    const place = (price?: number) => {
      try {
        trading.place({ side, price, sl: d.sl, tp: d.tp, risk: trading.risk });
        rightPanel.show('trades');
      } catch (err) {
        status.error(err);
      }
    };
    return [
      {
        label: t('trading.placeAt', {
          order: t(side === 'buy' ? 'trading.buyKind' : 'trading.sellKind', { kind: pendingKind(side, d.entry.price, trading.price) }),
          price: cc.formatPrice(d.entry.price),
          risk: trading.risk,
        }),
        action: () => place(d.entry.price),
      },
      { label: t(side === 'buy' ? 'trading.buyNow' : 'trading.sellNow', { risk: trading.risk }), action: () => place() },
    ];
  },
});

// --- chart view ---------------------------------------------------------------------

indicators.onChange(() => requestAnimationFrame(controls.sync));

cc.chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
  controls.sync();
  if (range && range.from < 30) void loadOlder();
});

// --- loading -------------------------------------------------------------------

const loadingBar = document.createElement('div');
loadingBar.id = 'loadingBar';
chartWrap.append(loadingBar);
let pendingLoads = 0;

/** Shows the loading bar until the returned function is called. */
function startLoading(): () => void {
  pendingLoads++;
  loadingBar.classList.add('active');
  return () => {
    pendingLoads = Math.max(0, pendingLoads - 1);
    if (pendingLoads === 0) loadingBar.classList.remove('active');
  };
}

/** Keeps the chart's latest bars, so it appears at once when it is opened again. */
function saveChartToCache(): void {
  if (!cacheTarget || replay.active || replay.isSelecting || cc.barCount === 0) return;
  void candleCache.write(cacheTarget.key, cc.candlesView().slice(-cacheTarget.bars));
}
// Also when the window is hidden or closed: the next start then opens on the latest bars.
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && saveChartToCache());

/**
 * Puts a new chart's bars on screen, with everything that goes with them (drawings, legend,
 * levels). `loaded` settles once the chart's own fresh bars are in (see chartShown).
 */
function showCandles(candles: Candle[], loaded: Promise<unknown>): void {
  cc.setData(candles, TF_SECONDS[timeframe]);
  chartShown(loaded);
}

/** What follows a new chart's bars on screen (set by showCandles, or by a replay going on). */
function chartShown(loaded: Promise<unknown>): void {
  // A new symbol or timeframe: frame its prices once, even with auto-scale off.
  cc.fitPrice();
  // Previous day/week/month highs and lows come from this source's own bars of those periods,
  // asked once the chart's own bars are in, and `beside` the chart: cTrader drops a chart's
  // history requests still waiting when another chart is asked for, so these must not count as one.
  const source = provider;
  const sym = symbol;
  const after = loaded.then(
    () => {},
    () => {},
  );
  indicators.setPeriodSource({ key: `${source.id}:${sym}`, fetch: (tf) => after.then(() => source.getCandles(sym, tf, { beside: true })) });
  // Another symbol ends a replay trading session; another timeframe redraws its marks.
  trading.chartChanged();
  drawings.setStorageKey(`${provider.id}:${symbol}`);
  drawings.setTimeframe(timeframe);
  watchlist.sync();
  showLegend(cc.lastCandle);
  controls.sync();
}

async function load(): Promise<void> {
  saveChartToCache();
  cacheTarget = null;
  syncTab();
  if (!symbol) return;
  const seq = ++loadSeq;
  loadedKey = '';
  stopLive?.();
  stopLive = null;
  liveTimeframe = null;
  syncCountdown();
  historyLoading = false;
  historyDone = false;
  syncTimeframeUi(timeframe);
  if (provider.account && !provider.account.isConnected()) {
    cc.setData([], TF_SECONDS[timeframe]);
    showLegend(undefined);
    status.set(t('app.connectAccount', { source: shortSourceName(provider.id) }));
    return;
  }
  status.set(t('app.loading', { symbol, timeframe: TF_LABELS[timeframe] }));
  const done = startLoading();
  const key = cacheKey(provider.id, symbol, timeframe);
  // Not in a replay (it needs the bars up to its date) and not for a CSV file (already local).
  const useCache = !replay.active && provider !== csv;

  try {
    // The source is asked at once; meanwhile a chart opened before is drawn from the cache.
    const fresh = provider.getCandles(symbol, timeframe);
    fresh.catch(() => {}); // a newer chart may leave it unawaited; its error is shown below otherwise
    const cached = useCache ? await candleCache.read(key) : null;
    if (seq !== loadSeq) return; // a newer request has started
    if (cached?.length) showCandles(cached, fresh);
    else if (cc.barCount > 0) chartEl.classList.add('loading');

    let candles = await fresh;
    if (seq !== loadSeq) return;
    if (candles.length === 0) throw new Error(t('app.noData', { symbol }));

    if (replay.active) {
      // Keep the replay's date: fetch older bars until it is covered, then show up to it.
      for (let page = 0; page < 40 && !replay.covers(candles) && provider.getCandlesBefore; page++) {
        const older = await provider.getCandlesBefore(symbol, timeframe, candles[0].time);
        if (seq !== loadSeq) return;
        const add = older.filter((c) => c.time < candles[0].time);
        if (add.length === 0) break;
        candles = [...add, ...candles];
      }
      replay.resume(candles, TF_SECONDS[timeframe]);
      chartShown(fresh);
    } else if (cached?.length && meetsCache(cached, candles)) {
      // The fresh bars go over the cached ones; the view stays where it is.
      cc.mergeRecent(candles);
      cc.reframeIfOffscreen();
      showLegend(cc.lastCandle);
      controls.sync();
    } else {
      // Nothing cached, or the chart was away longer than one load covers: the fresh bars alone.
      showCandles(candles, fresh);
    }
    status.ready();
    loadedKey = chartKey(provider.id, symbol, timeframe);
    if (useCache) {
      cacheTarget = { key, bars: Math.min(MAX_BARS, candles.length) };
      saveChartToCache();
    }

    if (provider.subscribe) {
      liveTimeframe = timeframe;
      syncCountdown();
      stopLive = provider.subscribe(symbol, timeframe, (c) => {
        if (seq !== loadSeq) return;
        if (replay.active) {
          // Alerts keep watching the live price; the chart stays in the past.
          alerts.observe(provider.id, symbol, c.close);
          return;
        }
        // A bar more than one step after the last: the feed was away, fetch what it missed.
        const last = cc.lastCandle;
        if (last && c.time > last.time + TF_SECONDS[timeframe]) void refreshRecent();
        cc.update(c); // the legend follows (see cc.onData below)
        alerts.observe(provider.id, symbol, c.close);
      });
    }
  } catch (err) {
    if (seq === loadSeq) status.error(err);
  } finally {
    done();
    if (seq === loadSeq) chartEl.classList.remove('loading');
  }
}

let refreshing = false;

/**
 * Fetches the latest bars again and puts them over the chart's: after a wake from sleep or a
 * network change, or when the live feed skipped bars, so no hole is left in the chart.
 */
async function refreshRecent(): Promise<void> {
  if (refreshing || replay.active || !liveTimeframe || cc.barCount === 0) return;
  const seq = loadSeq;
  refreshing = true;
  try {
    const recent = await provider.getCandles(symbol, timeframe);
    if (seq !== loadSeq || replay.active) return;
    cc.mergeRecent(recent);
    showLegend(cc.lastCandle);
  } catch {
    /* the live feed keeps the chart going; the next wake or gap tries again */
  } finally {
    refreshing = false;
  }
}

onWake(() => void refreshRecent());

/** Loads the page of history before the first bar when the user scrolls to the left edge. */
async function loadOlder(): Promise<void> {
  const before = cc.firstTime;
  if (historyLoading || historyDone || !provider.getCandlesBefore || before === undefined) return;
  const seq = loadSeq;
  historyLoading = true;
  status.set(t('app.loadingOlder'));
  const done = startLoading();
  try {
    const older = await provider.getCandlesBefore(symbol, timeframe, before);
    if (seq !== loadSeq) return;
    const added = cc.prependData(older);
    if (replay.active) replay.prepend(older);
    if (added === 0) historyDone = true;
    status.ready();
  } catch (err) {
    if (seq === loadSeq) status.error(err);
  } finally {
    done();
    if (seq === loadSeq) historyLoading = false;
  }
}

// --- OHLC legend -------------------------------------------------------------------

let crosshairActive = false;

cc.chart.subscribeCrosshairMove((param) => {
  const bar = param.seriesData.get(cc.candles) as CandlestickData<Time> | undefined;
  crosshairActive = !!bar;
  // Over an indicator pane there is no chart price (and no alert bell).
  const y = param.point && !param.paneIndex ? param.point.y : null;
  crosshairPrice = y === null ? null : cc.yToPrice(y);
  priceAlertButton.place(y);
  showLegend(bar ? { time: bar.time as number, open: bar.open, high: bar.high, low: bar.low, close: bar.close } : cc.lastCandle);
  indicatorsUi.showValues(bar ? (bar.time as number) : undefined);
});

// New bars and live prices move the indicators' values in the legend (unless the crosshair is
// on a bar: then that bar's values stay).
// At most once a frame: a busy market can send several prices between two screen updates.
let valuesFrame = 0;
cc.onData((change) => {
  if (valuesFrame || change !== 'last') {
    if (change === 'all' && !crosshairActive) indicatorsUi.showValues();
    return;
  }
  valuesFrame = requestAnimationFrame(() => {
    valuesFrame = 0;
    if (crosshairActive) return;
    showLegend(cc.lastCandle);
    indicatorsUi.showValues();
  });
});

setupCrosshair(cc, chartEl, chartWrap);

function showLegend(c: Candle | undefined): void {
  if (!c) {
    legendEl.textContent = '';
    return;
  }
  const cls = c.close >= c.open ? 'up' : 'down';
  const f = (n: number) => cc.formatPrice(n);
  legendEl.innerHTML =
    `<b></b>${t('app.legendOpen')} <span class="${cls}">${f(c.open)}</span>  ${t('app.legendHigh')} <span class="${cls}">${f(c.high)}</span>  ` +
    `${t('app.legendLow')} <span class="${cls}">${f(c.low)}</span>  ${t('app.legendClose')} <span class="${cls}">${f(c.close)}</span>`;
  // Symbol names come from user input or file names, so set them as text, never as HTML.
  legendEl.querySelector('b')!.textContent = `${symbol} · ${TF_LABELS[timeframe]}`;
}

// --- chart image ---------------------------------------------------------------------

setupSnapshot({
  button: $<HTMLButtonElement>('snapshot'),
  cc,
  drawings,
  describe: () => ({ symbol, timeframe: TF_LABELS[timeframe], source: shortSourceName(provider.id) }),
  report: (text) => status.set(text),
  fail: (err) => status.error(err),
});

// --- full screen and view shortcuts -------------------------------------------------------

/** Whether Esc has something to cancel before it may leave full screen. */
function escHasWork(): boolean {
  if (drawings.hasEscapable || replay.isSelecting) return true;
  const open = document.querySelector(
    '.context-menu, dialog[open], #alertsPanel:not(.hidden), .symbol-list:not(.hidden), .select-menu:not(.hidden), .palette:not(.hidden), .levels-menu:not(.hidden)',
  );
  if (open) return true;
  // A focused text box: Esc leaves the box first.
  const active = document.activeElement as HTMLElement | null;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) {
    active.blur();
    return true;
  }
  return false;
}

const fullscreen = setupFullscreen($<HTMLButtonElement>('fullscreen'), escHasWork);

// Shift + letter toggles a view setting, like TradingView: Shift+F full screen, Shift+A auto-scale.
window.addEventListener('keydown', (e) => {
  if (isTyping(e.target)) return;
  if (!e.shiftKey || e.altKey || e.metaKey || e.ctrlKey || e.repeat) return;
  if (e.code === 'KeyF') {
    e.preventDefault();
    fullscreen.toggle();
  } else if (e.code === 'KeyA') {
    e.preventDefault();
    controls.toggleAutoScale();
  }
});

const settingsButton = $<HTMLButtonElement>('settings');
settingsButton.innerHTML = ICONS.settings;
settingsButton.addEventListener('click', () => settingsDialog.open());

// --- right panel: watchlist and drawings list ---------------------------------------

const watchlistButton = $<HTMLButtonElement>('watchlistToggle');
watchlistButton.innerHTML = ICONS.list;
const drawingsListButton = $<HTMLButtonElement>('drawingsToggle');
drawingsListButton.innerHTML = ICONS.layers;
const watchlist = createWatchlist({
  providerId: 'binance',
  addProvider: () => (provider.searchSymbols && provider.watchQuotes ? provider : getProvider('binance')),
  search: (q, partial) => searchAll(q, provider.id, partial),
  current: () => ({ providerId: provider.id, symbol }),
  onSelect: (item) => selectSymbol(item.providerId, item.symbol),
});
const drawingsList = createDrawingsList({ drawings, formatPrice: (p) => cc.formatPrice(p), symbol: () => symbol });
const tradesButton = $<HTMLButtonElement>('tradesToggle');
tradesButton.innerHTML = ICONS.trades;
const tradesPanel = createTradesPanel({ trading, formatPrice: (p) => cc.formatPrice(p), replayActive: () => replay.active });
const rightPanel = createRightPanel(
  $('body'),
  [
    { id: 'watchlist', button: watchlistButton, ...watchlist },
    { id: 'drawings', button: drawingsListButton, ...drawingsList },
    { id: 'trades', button: tradesButton, ...tradesPanel },
  ],
  () => requestAnimationFrame(controls.sync),
);

setupAboutDialogs();

// --- chart tabs -------------------------------------------------------------------------

const renderTabs = createTabStrip(document.body, {
  sourceName: shortSourceName,
  onSelect: (id) => setTabs({ ...tabs, active: id }),
  onAdd: () => newTab(),
  onDuplicate: (id) => setTabs(addTab(tabs, tabs.tabs.find((t) => t.id === id)!)),
  onClose: (id) => setTabs(closeTab(tabs, id)),
  onCloseOthers: (id) => setTabs({ tabs: tabs.tabs.filter((t) => t.id === id), active: id }),
  onMove: (id, index) => setTabs(moveTab(tabs, id, index)),
});

/** "+" in the tab row and ⌘T: a copy of the chart on screen, then typing picks its symbol. */
function newTab(): void {
  setTabs(addTab(tabs, activeTab(tabs)));
  if (!symbolInput.disabled) {
    symbolInput.focus();
    symbolInput.select();
  }
}

// ⌘1…⌘9, Ctrl+Tab, ⌘T, ⌘W: desktop app only (in a browser these keys are the browser's).
if (IS_DESKTOP) {
  installTabKeys({
    count: () => tabs.tabs.length,
    activeIndex: () => tabs.tabs.findIndex((t) => t.id === tabs.active),
    select: (i) => {
      const id = tabs.tabs[i]?.id;
      if (id && id !== tabs.active) setTabs({ ...tabs, active: id });
    },
    add: newTab,
    close: () => setTabs(closeTab(tabs, tabs.active)),
  });
}

/** Saves and shows the tabs; when another chart is now active, opens it. */
function setTabs(next: TabsState): void {
  const before = activeTab(tabs);
  tabs = next;
  saveTabs(tabs);
  renderTabs(tabs);
  const now = activeTab(tabs);
  if (now.provider !== before.provider || now.symbol !== before.symbol || now.timeframe !== before.timeframe || now.id !== before.id) showTab(now);
}

/** The active tab takes the chart now on screen (after a new symbol, source or timeframe). */
function syncTab(): void {
  syncSymbolIcon();
  const next = updateActive(tabs, { provider: provider.id, symbol, timeframe });
  const was = activeTab(tabs);
  if (was.provider === provider.id && was.symbol === symbol && was.timeframe === timeframe) return;
  tabs = next;
  saveTabs(tabs);
  renderTabs(tabs);
}

/** The chart symbol's icon at the start of the symbol box. */
let symbolIconKey = '';
function syncSymbolIcon(): void {
  const key = symbol ? `${provider.id}:${symbol}` : '';
  if (key === symbolIconKey) return;
  symbolIconKey = key;
  symbolInput.parentElement!.querySelector('.sym-icon')?.remove();
  symbolInput.classList.toggle('with-icon', !!symbol);
  if (symbol) symbolInput.before(symbolIcon(symbol, provider.id));
}

/** Opens a tab's chart. A bar replay ends (it belongs to the chart it was started on). */
function showTab(tab: ChartTab): void {
  const next = tabChart(tab);
  if (provider === next.provider && symbol === next.symbol && timeframe === next.timeframe && loadedKey !== '') return;
  ({ provider, symbol, timeframe } = next);
  settings.provider = provider.id;
  settings.timeframe = timeframe;
  if (provider.freeSymbolInput && symbol) settings.symbols[provider.id] = symbol;
  saveSettings();
  syncProviderUi();
  syncTimeframeUi(timeframe);
  if (replay.isSelecting) replay.cancelSelecting();
  if (replay.active) replay.exit(); // leaving the replay loads the chart
  else if (symbol) void load();
  else showNoChart();
}

/**
 * The chart of a tab. A source this app doesn't have (cTrader, from a desktop app's backup
 * restored in the browser) becomes the first one, at that source's own symbol.
 */
function tabChart(tab: ChartTab): { provider: DataProvider; symbol: string; timeframe: Timeframe } {
  const p = getProvider(tab.provider);
  if (p.id === tab.provider) return { provider: p, symbol: tab.symbol, timeframe: tab.timeframe };
  return { provider: p, symbol: p.freeSymbolInput ? (settings.symbols[p.id] ?? p.defaultSymbol ?? '') : '', timeframe: tab.timeframe };
}

// --- start ----------------------------------------------------------------------------

openLinksInBrowser();
installTooltips();

renderTabs(tabs);
syncProviderUi();
syncTimeframeUi(timeframe);
drawings.setTool('cursor');
// Desktop: the window appears now, with the theme, texts and layout in place (not as a white
// page with bare text); the chart's data comes after.
if (IS_DESKTOP) void desktopWindow.ready().catch(() => {});
// Drawings are read from the browser's database first, then the chart loads.
void initDrawingStorage().then(() => {
  if (provider.freeSymbolInput && symbol) void load();
  else status.set(t('app.openCsvToStart'));
});
