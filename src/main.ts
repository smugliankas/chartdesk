import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/latin-ext-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/latin-ext-500.css';
import '@fontsource/roboto/latin-700.css';
import '@fontsource/roboto/latin-ext-700.css';
import './style.css';
import { plural, t, translatePage } from './i18n';
import { AlertManager } from './alerts/AlertManager';
import { ALERTABLE, notifyOnTrigger, shortSourceName } from './alerts/chartAlerts';
import { unlockAudioOnFirstInteraction } from './alerts/notify';
import { IndicatorAlertWatcher } from './alerts/IndicatorAlertWatcher';
import { $, isTyping } from './app/dom';
import { saveSettings, settings } from './app/settings';
import { createStatusLine } from './app/status';
import { activeTab, addTab, closeTab, loadTabs, moveTab, saveTabs, tabLayout, updateActiveLayout, type TabsState } from './app/tabs';
import { chooseAndRestoreBackup, downloadBackup } from './backup';
import { contrastText, effectiveTextColor, loadAppearance, saveAppearance, withAlpha, type Appearance } from './chart/appearance';
import type { ChartController } from './chart/ChartController';
import { desktopWindow, IS_DESKTOP, openLinksInBrowser } from './desktop';
import type { DrawingManager } from './drawings/DrawingManager';
import { initDrawingStorage } from './drawings/storage';
import { ChartPanel, type PanelHost } from './layout/ChartPanel';
import { followActive } from './layout/follow';
import { MAXIMIZE_KEYS, setupSplitters } from './layout/splitters';
import { gridTemplate, LAYOUT_KINDS, MAX_PANELS, withSizes, sameLayout, shownPanels, withActive, withChart, withKind, withLink, type LayoutKind, type LayoutLinks, type TabLayout } from './layout/layouts';
import { IS_MAC } from './platform';
import { csv, getProvider, PROVIDERS, type DataProvider } from './providers';
import { candleCache } from './providers/candleCache';
import { searchAll } from './providers/search';
import { Replay } from './replay';
import { createOrderTicket } from './trading/orderTicket';
import { ReplayTrading } from './trading/replayTrading';
import { attachTradeLineDrag } from './trading/tradeLineDrag';
import { createTradesPanel } from './trading/tradesPanel';
import { pendingKind } from './trading/engine';
import { TF_LABELS, TF_SECONDS, TIMEFRAMES, type Timeframe } from './types';
import { setupAboutDialogs } from './ui/aboutDialogs';
import { setupBackgroundAlerts } from './ui/backgroundSettings';
import { setupAccountButton } from './ui/accountButton';
import { createAlertsPanel } from './ui/alertsPanel';
import { menuJustClosedBy, showContextMenu, type MenuEntry } from './ui/contextMenu';
import { openIndicatorAlertDialog } from './ui/indicatorAlertDialog';
import { makeDraggable } from './ui/draggable';
import { createDrawingsList } from './ui/drawingsList';
import { setupFullscreen } from './ui/fullscreen';
import { setupIndicatorsDialog } from './ui/indicators';
import { keepBarClearOfLegends, keepBarsClearOfLegend } from './ui/keepClear';
import { createRightPanel } from './ui/rightPanel';
import { enhanceSelect } from './ui/selectMenu';
import { createSettingsDialog } from './ui/settingsDialog';
import { setupSidebar } from './ui/sidebar';
import { createFavorites } from './ui/favoriteTools';
import { createFavoritesBar } from './ui/favoritesBar';
import { setupSnapshot } from './ui/snapshotMenu';
import { createStyleBar } from './ui/styleBar';
import { createSymbolSheet, loadRecent, saveRecent } from './ui/symbolSheet';
import { MarketData } from './search/marketData';
import { setupTelegramSettings } from './ui/telegramSettings';
import { createTabStrip } from './ui/tabStrip';
import { installTabKeys } from './ui/tabKeys';
import { symbolIcon } from './symbols/icon';
import { createTimeframeBar } from './ui/timeframes';
import { createChartTypeButton } from './ui/chartTypeButton';
import { setupScaleModes } from './ui/chartControls';
import { installTooltips } from './ui/tooltips';
import { ICONS, MOD, TOOLS } from './ui/tools';
import { setupUpdates } from './ui/updates';
import { createWatchlist } from './ui/watchlist';
import { setupGlassTop } from './layout/glassTop';
import { setupScrollbars } from './ui/scrollbars';
import { setupMobileMode } from './mobile/mode';
import { setupStandalone, syncThemeColor } from './app/standalone';
import { lockPageZoom } from './app/pageZoom';
import { setupFocusRings } from './ui/focusRings';
import { setupByFinger } from './ui/byFinger';
import type { MobileHost } from './mobile/host';
import type { MoreModel } from './mobile/more';
import type { MobileShell } from './mobile/shell';

// This file puts the app together: the chart panels (src/layout/ChartPanel.ts: one chart each,
// with its drawings, indicators and loading), the top bar that shows the active panel, the tabs
// and their layouts, and the parts around the charts (ui/, alerts/, app/ …).

// --- elements ----------------------------------------------------------------

// index.html's texts in the UI's language, before anything reads them.
translatePage();
// Windows: scroll bars drawn like the Mac's (the Mac keeps its own).
setupScrollbars();
// Zooming is the chart's alone: the page itself never zooms (a pinch on the bars, ⌘/Ctrl + wheel).
lockPageZoom();
// Focus rings while the keyboard is in use, never after a tap or a click.
setupFocusRings();
// Hover looks for a mouse or trackpad, never left on what a finger tapped (build/hoverOnly.ts).
setupByFinger();
// Phones, tablets and narrow windows: the phone shell (`html.mobile`; src/mobile/,
// put together at the end of this file). Never in the desktop app.
if (!IS_DESKTOP) setupStandalone();
const mobile = setupMobileMode(!IS_DESKTOP);

const providerSelect = $<HTMLSelectElement>('provider');
const symbolInput = $<HTMLInputElement>('symbol');
const csvButton = $<HTMLLabelElement>('csvButton');
const csvFile = $<HTMLInputElement>('csvFile');
const undoButton = $<HTMLButtonElement>('undo');
const redoButton = $<HTMLButtonElement>('redo');
const chartWrap = $<HTMLElement>('chartWrap');

const alerts = new AlertManager();
// Indicator alerts follow their own bars, whatever the charts show.
new IndicatorAlertWatcher(alerts);
notifyOnTrigger(alerts);

// The date is on the replay bar; the status line only says that this is a replay.
const status = createStatusLine($('status'), () => (replay.active ? t(replay.atEnd ? 'app.replayEnd' : 'app.replay') : ''));

// --- tabs and chart panels -----------------------------------------------------------

// The chart tabs; the first time, one tab with the chart as it was before tabs.
const startProvider = getProvider(settings.provider);
let tabs: TabsState = loadTabs({
  provider: startProvider.id,
  symbol: startProvider.freeSymbolInput ? (settings.symbols[startProvider.id] ?? startProvider.defaultSymbol ?? '') : '',
  timeframe: TIMEFRAMES.includes(settings.timeframe) ? settings.timeframe : '1h',
});
/** The active tab's layout: which panels show, their charts and the active one. */
let layout: TabLayout = tabLayout(activeTab(tabs));

/** The panel the mouse last pressed or scrolled in: with the time link, the others follow its view. */
let driver: ChartPanel | null = null;

const panelHost: PanelHost = {
  alerts,
  status,
  isActive: (p) => p === active,
  // Bar replay runs on the first panel (the one at the left or top).
  replayOn: (p) => (p === first ? replay : null),
  // The other panels follow its clock (synced replay).
  replayClock: (p) => {
    if (p === first || !replay.active) return null;
    // The same symbol on a longer timeframe: its forming bar is built from the replay's bars.
    const finer = p.provider.id === first.provider.id && p.symbol === first.symbol && TF_SECONDS[first.timeframe] < TF_SECONDS[p.timeframe];
    return { clock: replay.time, finer: finer ? first.cc.candlesView() : null };
  },
  chartChanged: (p) => panelChartChanged(p),
  chartShown: (p) => {
    // Another symbol ends a replay trading session; another timeframe redraws its marks.
    if (p === first) trading.chartChanged();
    if (p === active) watchlist.sync();
    // Time sync: a new chart opens where the others are.
    const lead = driver && driver !== p && shownPanelList().includes(driver) ? driver : active !== p ? active : null;
    const at = layout.links.time && lead ? lead.viewAnchor() : null;
    if (at) p.followView(at);
  },
  // Time sync: scrolling or zooming the panel under the mouse brings the others to the same time.
  rangeMoved: (p) => {
    if (!layout.links.time || p !== driver) return;
    const at = p.viewAnchor();
    if (at) for (const q of shownPanelList()) if (q !== p) q.followView(at);
  },
  indicatorAlert: (p, config) => {
    // A replay's bars are the past (the first panel's, and the others' following its clock):
    // an alert on them would never see a live price.
    if (replay.active) return status.set(t('app.alertsInReplay'), true);
    if (!p.chartAlerts.canAlert() || p.cc.barCount === 0) return;
    openIndicatorAlertDialog({
      config,
      symbol: p.symbol,
      timeframe: p.timeframe,
      decimals: p.cc.pricePrecision,
      candles: p.cc.candlesView(),
      onCreate: (spec) => p.chartAlerts.addOnIndicator(spec),
    });
  },
  confirmClearAll: () => sidebar.confirmClearAll(),
  // In a replay, a long or short position drawing can be traded: entry, stop and target from it.
  drawingEntries: (p, d) => {
    if (p !== first || !replay.active || (d.type !== 'long' && d.type !== 'short') || trading.price === undefined) return [];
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
          price: p.cc.formatPrice(d.entry.price),
          risk: trading.risk,
        }),
        action: () => place(d.entry.price),
      },
      { label: t(side === 'buy' ? 'trading.buyNow' : 'trading.sellNow', { risk: trading.risk }), action: () => place() },
    ];
  },
  overTradeLine: (p, y) => p === first && tradeLines.activeAt(y),
  // Crosshair sync: the other panels show the same time (and price, on the same symbol).
  crosshairMoved: (p, time, price) => {
    if (!layout.links.crosshair && time !== null) return;
    for (const q of shownPanelList()) {
      if (q === p) continue;
      const same = q.provider.id === p.provider.id && q.symbol === p.symbol;
      q.syncCrosshair(time, same ? price : null);
    }
  },
};

/** Every panel a layout can have, made once; a layout shows the first one, two or four. */
const panels: readonly ChartPanel[] = Array.from({ length: MAX_PANELS }, (_, i) => new ChartPanel(i, panelHost, layout.panels[i] ?? layout.panels[layout.active]));
const first = panels[0];
/** The panel the top bar shows and changes, with the keyboard. */
let active: ChartPanel = panels[layout.active];
for (const p of panels) {
  chartWrap.append(p.el);
  p.cc.setAutoScale(settings.autoScale);
  p.drawings.setMagnet(settings.magnet);
  p.drawings.setHidden(settings.drawingsHidden);
  // A press anywhere in a panel makes it the active one (before the press does anything else).
  p.el.addEventListener('pointerdown', () => {
    driver = p;
    activatePanel(p);
  }, true);
  p.el.addEventListener('wheel', () => (driver = p), { capture: true, passive: true });
}

/** The active panel's drawings, chart and indicators, for the parts of the app made for one chart. */
const drawings: DrawingManager = followActive(panels, () => active, (p) => p.drawings, ['onChange', 'onToolChange']);
const cc: ChartController = followActive(panels, () => active, (p) => p.cc, ['onData', 'onAppearance']);

// --- bar replay ----------------------------------------------------------------------

const replay = new Replay({
  cc: first.cc,
  wrap: first.el,
  timeframe: () => first.timeframe,
  onChange: syncReplay,
  onExit: () => {
    trading.end();
    void first.load();
  },
  // Another start bar is another session: the trades so far end where the replay was.
  onStart: () => trading.end(),
  onBar: (bar) => trading.onBar(bar),
});

// --- trading in replay ----------------------------------------------------------------

const trading = new ReplayTrading({ cc: first.cc, chart: () => ({ providerId: first.provider.id, symbol: first.symbol, timeframe: TF_LABELS[first.timeframe] }) });
const syncOrderTicket = createOrderTicket(first.el, first.chartEl, first.cc, trading, () => replay.active);
const tradeLines = attachTradeLineDrag({ host: first.el, chartEl: first.chartEl, cc: first.cc, trading, isCursor: () => first.drawings.currentTool === 'cursor' });
first.fingerLines = tradeLines.lineNear;

const replayButton = $<HTMLButtonElement>('replay');
replayButton.innerHTML = ICONS.replay;
replayButton.title = t('app.replayButton');
replayButton.addEventListener('click', () => {
  if (replay.isSelecting) return replay.cancelSelecting();
  // The replay runs on the first panel (the others follow its clock): its bar is there.
  activatePanel(first);
  // An empty chart (no CSV file opened, an account not connected) has no bar to pick: say so.
  if (first.cc.barCount < 2) return status.set(t('app.replayNoBars'));
  replay.startSelecting();
});

function syncReplay(): void {
  replayButton.classList.toggle('active', replay.active || replay.isSelecting);
  first.replayChanged(replay.active);
  for (const p of shownPanelList()) if (p !== first) p.followReplay(panelHost.replayClock(p));
  if (replay.active) status.ready();
  syncOrderTicket();
  shellChanged();
}

// Shift + → shows the next bar (when no drawing is selected; then the arrows move the drawing).
window.addEventListener('keydown', (e) => {
  if (isTyping(e.target)) return;
  // The arrows are the active panel's: with a drawing selected there they move it (see DrawingManager).
  if (!replay.active || active.drawings.selectedIds.length || !e.shiftKey || e.key !== 'ArrowRight' || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault();
  replay.pause();
  replay.step();
});

// --- appearance ---------------------------------------------------------------

const syncScaleModes = setupScaleModes(
  $<HTMLElement>('scaleModes'),
  () => active,
  () => {
    applyAppearance({ ...active.cc.appearance, showVolume: !active.cc.appearance.showVolume });
    settingsDialog.sync();
  },
);
for (const p of panels) {
  p.controlsChanged = () => {
    if (p === active) syncScaleModes();
  };
}

/** The look is the same for every panel. */
function applyAppearance(a: Appearance): void {
  for (const p of panels) {
    p.cc.applyAppearance(a);
    p.indicators.setValueLabels(a.indicatorLabels);
  }
  saveAppearance(a);
  document.body.classList.toggle('light', a.theme === 'light');
  syncThemeColor();
  document.body.style.setProperty('--up', a.upColor);
  document.body.style.setProperty('--down', a.downColor);
  document.body.style.setProperty('--chart-text', effectiveTextColor(a));
  document.body.style.setProperty('--chart-bg', a.background);
  document.body.style.setProperty('--crosshair', withAlpha(contrastText(a.background), 0.3));
  for (const p of panels) {
    p.controls.sync();
    p.drawings.redraw();
    p.syncCountdown();
  }
}

/**
 * An indicator's alerts go with it: taking it off its chart deletes them (each keeps the
 * indicator's id in its copy of the settings). Every panel's indicators count. Returns how many went.
 */
function dropAlertsOfRemovedIndicators(): number {
  const ids = new Set(panels.flatMap((p) => p.indicators.list.map((c) => c.id)));
  const gone = alerts.all.filter((a) => a.indicator && !ids.has(a.indicator.config.id));
  for (const a of gone) alerts.remove(a.id);
  return gone.length;
}
// Alerts left from indicators removed before this was so.
dropAlertsOfRemovedIndicators();
for (const p of panels) {
  p.indicators.onChange(() => {
    const n = dropAlertsOfRemovedIndicators();
    if (!n) return;
    const text = plural(n, 'app.indicatorAlertDeletedOne', 'app.indicatorAlertDeletedOther');
    status.set(text);
    setTimeout(() => status.text === text && status.ready(), 4000);
  });
}
// Desktop app: alerts keep working after the window is closed (Settings → Alerts).
const alertsInBackground = setupBackgroundAlerts(alerts);

const settingsDialog = createSettingsDialog(() => active.cc.appearance, applyAppearance, {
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
void document.fonts?.ready.then(() => applyAppearance({ ...first.cc.appearance, fontSize: first.cc.appearance.fontSize }));

// --- top bar: the active panel's chart ---------------------------------------------------

for (const p of PROVIDERS) {
  // "Bybit TradFi (forex, gold, stocks)": the part in brackets goes on the menu's second line.
  const [, main, detail] = /^(.*?)(?:\s*\((.*)\))?$/.exec(p.name)!;
  const option = new Option(main, p.id);
  if (detail) option.dataset.detail = detail;
  if (p.description) option.title = p.description;
  providerSelect.append(option);
}
enhanceSelect(providerSelect);

/** A timeframe picked in the top bar (or the phone shell's list) for the active chart. */
function pickTimeframe(tf: Timeframe): void {
  if (active.showing(active.provider.id, active.symbol, tf)) return;
  active.setChart({ timeframe: tf });
  settings.timeframe = tf;
  saveSettings();
  void active.load();
  if (layout.links.interval) followLinks({ timeframe: tf });
}
const syncTimeframeUi = createTimeframeBar($('timeframes'), pickTimeframe);

const syncChartTypeUi = createChartTypeButton(
  $<HTMLButtonElement>('chartTypeButton'),
  () => active.chartType,
  (type) => {
    active.setChartType(type);
    shellChanged();
  },
);

undoButton.innerHTML = ICONS.undo;
undoButton.title = t('app.undo', { key: `${MOD}Z` });
undoButton.addEventListener('click', () => drawings.undo());
redoButton.innerHTML = ICONS.redo;
redoButton.title = t('app.redo', { key: `${MOD}⇧Z` });
redoButton.addEventListener('click', () => drawings.redo());

providerSelect.addEventListener('change', () => {
  const provider = getProvider(providerSelect.value);
  settings.provider = provider.id;
  saveSettings();
  const symbol = provider.freeSymbolInput ? (settings.symbols[provider.id] ?? provider.defaultSymbol ?? '') : '';
  active.setChart({ provider, symbol });
  syncProviderUi();
  if (provider.freeSymbolInput && symbol) {
    void active.load();
    if (layout.links.symbol) followLinks({ provider, symbol });
  } else if (!provider.freeSymbolInput) active.showNoChart();
});

// The symbol search (ui/symbolSheet.ts): the symbol box opens it, and so does a letter typed
// on the chart, like TradingView. It searches every source; picking a market from another
// source switches the chart there.
/** The search's lists, bars and top movers: shared with the phone shell's Markets. */
const marketData = new MarketData(() => PROVIDERS);
const symbolSheet = createSymbolSheet({
  data: marketData,
  search: (q, partial) => searchAll(q, active.provider.id, partial),
  firstSource: () => active.provider,
  provider: (id) => PROVIDERS.find((p) => p.id === id),
  onPick: (providerId, symbol) => selectSymbol(providerId, symbol.toUpperCase()),
  // The watchlist is made further down.
  watchlist: {
    items: () => watchlist.items(),
    groupOf: (item) => watchlist.groupOf(item),
    add: (item, x, y, done) => watchlist.promptAdd(item, x, y, done),
    remove: (item) => watchlist.remove(item),
  },
  canOpen: () =>
    !replay.isSelecting &&
    !document.querySelector('dialog[open], .context-menu, .select-menu:not(.hidden), .palette:not(.hidden), .levels-menu:not(.hidden), .indicator-dialog:not(.hidden), .indicator-settings:not(.hidden)'),
});
// The box shows the chart's symbol; pressing it (or tabbing to it) opens the search.
symbolInput.readOnly = true;
symbolInput.addEventListener('mousedown', (e) => {
  e.preventDefault();
  if (!symbolInput.disabled) symbolSheet.open();
});
symbolInput.addEventListener('focus', () => {
  symbolInput.blur();
  symbolSheet.open();
});

csvFile.addEventListener('change', async () => {
  const file = csvFile.files?.[0];
  csvFile.value = '';
  if (!file) return;
  try {
    status.set(t('app.reading', { file: file.name }));
    const symbol = await csv.loadFile(file);
    symbolInput.value = symbol;
    const base = csv.baseTimeframe(symbol);
    active.setChart({ symbol, timeframe: TF_SECONDS[active.timeframe] < TF_SECONDS[base] ? base : active.timeframe });
    await active.load();
  } catch (err) {
    status.error(err);
  }
});

// Sources that need signing in (cTrader): signed in or out, every panel on one loads again.
const syncAccountUi = setupAccountButton($<HTMLButtonElement>('accountButton'), () => active.provider, status, () => {
  for (const p of shownPanelList()) if (p.provider.account) void p.load();
});

function syncProviderUi(): void {
  providerSelect.value = active.provider.id;
  symbolInput.value = active.symbol;
  symbolInput.disabled = !active.provider.freeSymbolInput;
  csvButton.classList.toggle('hidden', active.provider.id !== csv.id);
  providerSelect.title = active.provider.description ?? t('page.dataSource');
  syncAccountUi();
  syncSymbolIcon();
}

/** Opens a symbol on the active panel, switching the data source if needed. */
function selectSymbol(providerId: string, newSymbol: string): void {
  if (active.showing(providerId, newSymbol, active.timeframe)) {
    symbolInput.value = active.symbol;
    return;
  }
  const provider = providerId === active.provider.id ? active.provider : getProvider(providerId);
  settings.provider = provider.id;
  if (provider.freeSymbolInput) settings.symbols[provider.id] = newSymbol;
  saveSettings();
  active.setChart({ provider, symbol: newSymbol });
  syncProviderUi();
  void active.load();
  if (layout.links.symbol) followLinks({ provider, symbol: newSymbol });
}

/** The chart symbol's icon at the start of the symbol box. */
let symbolIconKey = '';
function syncSymbolIcon(): void {
  const { symbol, provider } = active;
  const key = symbol ? `${provider.id}:${symbol}` : '';
  if (key === symbolIconKey) return;
  symbolIconKey = key;
  symbolInput.parentElement!.querySelector('.sym-icon')?.remove();
  symbolInput.classList.toggle('with-icon', !!symbol);
  if (symbol) symbolInput.before(symbolIcon(symbol, provider.id));
}

// --- the Indicators button: the active panel's --------------------------------------------

const indicatorsDialog = setupIndicatorsDialog({
  button: $<HTMLButtonElement>('indicatorsButton'),
  manager: () => active.indicators,
  openSettings: (id) => active.indicatorLegend.openSettings(id),
  closeSettings: () => active.indicatorLegend.closeSettings(),
});

// --- left toolbar ------------------------------------------------------------------

const favorites = createFavorites();
const sidebar = setupSidebar($('sidebar'), drawings, () => active.symbol, favorites);
const favoritesBar = createFavoritesBar(chartWrap, drawings, favorites, (id) => sidebar.pickTool(id));

// --- alerts -------------------------------------------------------------------------

unlockAudioOnFirstInteraction();

const alertsPanel = createAlertsPanel({
  button: $<HTMLButtonElement>('alerts'),
  manager: alerts,
  context: () => ({ canAlert: !!active.provider.subscribe && active.cc.barCount > 0, price: active.cc.lastCandle?.close, format: (p) => active.cc.formatPrice(p) }),
  onAdd: (price) => active.chartAlerts.addAt(price),
  onSelect: (a) => {
    selectSymbol(a.providerId, a.symbol);
    mobileShell?.closeSheet();
  },
});

const syncStyleBar = createStyleBar(
  chartWrap,
  drawings,
  {
    supports: (d) => ALERTABLE.includes(d.type),
    has: (id) => active.chartAlerts.hasActive(id),
    toggle: (d) => active.chartAlerts.toggleOnDrawing(d),
  },
  // The phone's ⋯: the drawing's own menu (a finger has no right-click).
  { drawingMenu: (d, x, y, first) => active.chartMenu.openDrawing(d, x, y, first) },
);
makeDraggable($('styleBar'), chartWrap, 'chartdesk:styleBarPos');

const keepBarsClear = keepBarsClearOfLegend(chartWrap, () => active.legendEl, [$('styleBar'), document.getElementById('replayHint'), document.getElementById('orderTicket')]);
const keepFavoritesClear = keepBarClearOfLegends(chartWrap, favoritesBar, panels.map((p) => p.legendEl));
const keepFloatingBarsClear = (): void => {
  keepBarsClear();
  keepFavoritesClear();
};
for (const p of panels) p.indicators.onChange(() => requestAnimationFrame(keepFloatingBarsClear));

alerts.onChange(() => {
  for (const p of panels) p.alertsPrimitive.requestUpdate();
  alertsPanel.sync();
  syncStyleBar();
});

// --- drawings (the active panel's) ------------------------------------------------------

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
    const price = active.crosshairPrice ?? active.cc.lastCandle?.close;
    if (price !== undefined) active.chartAlerts.addAt(price);
    return;
  }
  const tool = TOOLS.find((d) => d.key === e.code);
  if (tool) {
    e.preventDefault();
    drawings.setTool(tool.id);
  }
});

// --- chart image ---------------------------------------------------------------------

function describePanel(p: ChartPanel): { symbol: string; timeframe: string; source: string } {
  return { symbol: p.symbol, timeframe: TF_LABELS[p.timeframe], source: shortSourceName(p.provider.id) };
}

const snapshotEntries = setupSnapshot({
  button: $<HTMLButtonElement>('snapshot'),
  cc,
  drawings,
  describe: () => describePanel(active),
  // A split layout is one image of every chart, as TradingView's is (one maximized chart: that one).
  layout: () => (maximized ? [] : shownPanelList().map((p) => ({ cc: p.cc, drawings: p.drawings, describe: () => describePanel(p) }))),
  gap: () => getComputedStyle(chartWrap).backgroundColor,
  report: (text) => status.set(text),
  fail: (err) => status.error(err),
});

// --- full screen and view shortcuts -------------------------------------------------------

/** Whether Esc has something to cancel before it may leave full screen. */
function escHasWork(): boolean {
  if (drawings.hasEscapable || replay.isSelecting) return true;
  const open = document.querySelector(
    '.context-menu, dialog[open], #alertsPanel:not(.hidden), .symbol-list:not(.hidden), .symbol-sheet-overlay:not(.hidden), .select-menu:not(.hidden), .palette:not(.hidden), .levels-menu:not(.hidden)',
  );
  if (open) return true;
  // A focused text box: Esc leaves the box first.
  const focused = document.activeElement as HTMLElement | null;
  if (focused && (focused.tagName === 'INPUT' || focused.tagName === 'TEXTAREA' || focused.tagName === 'SELECT')) {
    focused.blur();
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
    active.controls.toggleAutoScale();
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
  addProvider: () => (active.provider.searchSymbols && active.provider.watchQuotes ? active.provider : getProvider('binance')),
  search: (q, partial) => searchAll(q, active.provider.id, partial),
  current: () => ({ providerId: active.provider.id, symbol: active.symbol }),
  onSelect: (item) => {
    selectSymbol(item.providerId, item.symbol);
    // The phone shell: the watchlist is a sheet over the chart, which shows the symbol now.
    mobileShell?.closeSheet();
  },
});
const drawingsList = createDrawingsList({ drawings, formatPrice: (p) => active.cc.formatPrice(p), symbol: () => active.symbol });
const tradesButton = $<HTMLButtonElement>('tradesToggle');
tradesButton.innerHTML = ICONS.trades;
const tradesPanel = createTradesPanel({ trading, formatPrice: (p) => first.cc.formatPrice(p), replayActive: () => replay.active });
const rightPanel = createRightPanel(
  $('body'),
  [
    { id: 'watchlist', button: watchlistButton, ...watchlist },
    { id: 'drawings', button: drawingsListButton, ...drawingsList },
    { id: 'trades', button: tradesButton, ...tradesPanel },
  ],
  () => requestAnimationFrame(() => panels.forEach((p) => p.controls.sync())),
);

setupAboutDialogs();

// --- layouts ----------------------------------------------------------------------------

const layoutButton = $<HTMLButtonElement>('layoutButton');
layoutButton.title = t('app.layout');
const LAYOUT_NAMES: Record<LayoutKind, string> = { '1': t('app.layout1'), '2v': t('app.layout2v'), '2h': t('app.layout2h'), '4': t('app.layout4') };
const LAYOUT_ICONS: Record<LayoutKind, string> = { '1': ICONS.layout1, '2v': ICONS.layout2v, '2h': ICONS.layout2h, '4': ICONS.layout4 };
layoutButton.addEventListener('click', () => {
  if (menuJustClosedBy(layoutButton)) return; // a second click closes the menu
  const r = layoutButton.getBoundingClientRect();
  showContextMenu(r.left, r.bottom + 4, layoutEntries(), undefined, { opener: layoutButton });
});

/** The layout menu: one, two or four charts, maximize, and what the charts share. */
function layoutEntries(): MenuEntry[] {
  return [
    ...LAYOUT_KINDS.map((kind) => ({ label: LAYOUT_NAMES[kind], icon: LAYOUT_ICONS[kind], checked: kind === layout.kind, action: () => setLayoutKind(kind) })),
    null,
    {
      label: t(maximized ? 'app.restoreLayout' : 'app.maximizeChart'),
      icon: maximized ? ICONS.exitFullscreen : ICONS.fullscreen,
      shortcut: MAXIMIZE_KEYS,
      disabled: layout.kind === '1',
      action: toggleMaximize,
    },
    null,
    { heading: t('app.syncHeading') },
    ...LINKS.map(([link, label]) => ({
      label: t(label),
      icon: layout.links[link] ? ICONS.check : ICONS.blank,
      checked: layout.links[link],
      disabled: layout.kind === '1',
      action: () => setLink(link, !layout.links[link]),
    })),
  ];
}

const LINKS: [keyof LayoutLinks, 'app.syncCrosshair' | 'app.syncTime' | 'app.syncSymbol' | 'app.syncInterval'][] = [
  ['crosshair', 'app.syncCrosshair'],
  ['time', 'app.syncTime'],
  ['symbol', 'app.syncSymbol'],
  ['interval', 'app.syncInterval'],
];

/** Turns a link on or off; a symbol or timeframe link brings every panel to the active one's at once. */
function setLink(link: keyof LayoutLinks, on: boolean): void {
  saveLayout(withLink(layout, link, on));
  if (on && link === 'symbol') followLinks({ provider: active.provider, symbol: active.symbol });
  if (on && link === 'interval') followLinks({ timeframe: active.timeframe });
  const at = on && link === 'time' ? active.viewAnchor() : null;
  if (at) for (const p of shownPanelList()) if (p !== active) p.followView(at);
}

/** The other shown panels take a change made on the active one (by the symbol or timeframe link). */
function followLinks(change: { provider?: DataProvider; symbol?: string; timeframe?: Timeframe }): void {
  for (const p of shownPanelList()) {
    if (p === active) continue;
    const next = { provider: change.provider ?? p.provider, symbol: change.symbol ?? p.symbol, timeframe: change.timeframe ?? p.timeframe };
    if (!next.symbol || p.showing(next.provider.id, next.symbol, next.timeframe)) continue;
    p.setChart(next);
    void p.load();
  }
}

function setLayoutKind(kind: LayoutKind): void {
  if (kind === layout.kind) return;
  saveLayout(withKind(layout, kind));
  showLayout(layout);
}

/** The panels the layout shows now. */
function shownPanelList(): ChartPanel[] {
  return shownPanels(layout).map((i) => panels[i]);
}

/** Keeps the layout in the active tab (and on screen in the tab row). */
function saveLayout(next: TabLayout): void {
  if (sameLayout(next, layout)) return;
  layout = next;
  tabs = updateActiveLayout(tabs, layout);
  saveTabs(tabs);
  renderTabs(tabs);
}

/** A panel's chart changed (source, symbol, timeframe): kept in the tab; the top bar follows the active one. */
function panelChartChanged(p: ChartPanel): void {
  saveLayout(withChart(layout, p.index, p.panelChart));
  if (p !== active) return;
  syncSymbolIcon();
  syncTimeframeUi(p.timeframe);
  shellChanged();
}

/** Puts the panels of a layout in place, the others away (without loading anything). */
function arrangePanels(): void {
  const shown = shownPanels(layout);
  if (shown.length < 2) maximized = false;
  chartWrap.dataset.layout = layout.kind;
  chartWrap.classList.toggle('split', shown.length > 1 && !maximized);
  chartWrap.classList.toggle('maximized', maximized);
  chartWrap.style.gridTemplate = gridTemplate(maximized ? '1' : layout.kind, layout.sizes);
  for (const p of panels) {
    const on = shown.includes(p.index);
    p.el.classList.toggle('hidden', !on);
    if (!on) p.park();
  }
  setActivePanel(panels[layout.active]);
  // Maximized: only the active panel shows; the others keep their charts and live prices.
  for (const p of panels) p.el.classList.toggle('behind', maximized && p !== active);
  // A replay's bar goes with a maximized chart that follows it: the replay's own is hidden then.
  replay.showBarOn(maximized && active !== first ? active.el : null);
  layoutButton.innerHTML = LAYOUT_ICONS[layout.kind];
  splitters.sync();
}

/** One chart of a split layout over the whole space, or the layout back (not saved: a quick look). */
let maximized = false;

function toggleMaximize(): void {
  if (shownPanels(layout).length < 2 && !maximized) return;
  maximized = !maximized;
  arrangePanels();
}

const splitters = setupSplitters({
  wrap: chartWrap,
  layout: () => layout,
  away: () => maximized,
  preview: (sizes) => (chartWrap.style.gridTemplate = gridTemplate(layout.kind, sizes)),
  commit: (sizes) => {
    saveLayout(withSizes(layout, sizes));
    arrangePanels();
  },
});

window.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || !e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || isTyping(e.target)) return;
  e.preventDefault();
  toggleMaximize();
});

/** Shows a layout: its panels in place, each with its chart (loaded when it changed). */
function showLayout(next: TabLayout): void {
  // A replay ends when its chart goes away (another tab, say), not when panels come or go around it.
  const exiting = (replay.active || replay.isSelecting) && !first.showing(next.panels[0].provider, next.panels[0].symbol, next.panels[0].timeframe);
  if (exiting && replay.isSelecting) replay.cancelSelecting();
  const leaveReplay = exiting && replay.active;
  layout = next;
  maximized = false;
  arrangePanels();
  if (leaveReplay) {
    // The new charts first, then the replay ends: the first panel loads its chart then, and so
    // does every panel that followed the replay's clock (once: show() below skips a chart loading).
    for (const i of shownPanels(layout)) panels[i].show(layout.panels[i], { load: false });
    replay.exit();
  }
  for (const i of shownPanels(layout)) panels[i].show(layout.panels[i]);
  syncActiveUi();
}

/** Makes a panel the active one: the frame, the keyboard and the drawing tool go to it. */
function setActivePanel(p: ChartPanel): void {
  const before = active;
  active = p;
  for (const q of panels) q.setActive(q === p);
  if (before === p) return;
  const tool = before.drawings.currentTool;
  before.drawings.setTool('cursor');
  before.drawings.selectedId = null;
  before.drawings.redraw();
  if (p.drawings.magnetOn !== settings.magnet) p.drawings.setMagnet(settings.magnet);
  if (p.drawings.hidden !== settings.drawingsHidden) p.drawings.setHidden(settings.drawingsHidden);
  // Also tells the toolbar, the style bar and the undo buttons about this panel's drawings.
  p.drawings.setTool(tool);
}

/** The top bar and what else shows the active panel's chart. */
function syncActiveUi(): void {
  settings.provider = active.provider.id;
  settings.timeframe = active.timeframe;
  if (active.provider.freeSymbolInput && active.symbol) settings.symbols[active.provider.id] = active.symbol;
  saveSettings();
  syncProviderUi();
  syncTimeframeUi(active.timeframe);
  syncChartTypeUi();
  syncScaleModes();
  watchlist.sync();
  requestAnimationFrame(keepFloatingBarsClear);
  shellChanged();
}

/** A press in another panel makes it active (not while a replay's start bar is being picked). */
function activatePanel(p: ChartPanel): void {
  if (p === active || replay.isSelecting || !shownPanels(layout).includes(p.index)) return;
  setActivePanel(p);
  saveLayout(withActive(layout, p.index));
  // Another chart than the maximized one (the replay's, say): the layout comes back, so it shows.
  if (maximized) toggleMaximize();
  syncActiveUi();
}

// --- chart tabs -------------------------------------------------------------------------

const renderTabs = createTabStrip($<HTMLElement>('top'), {
  sourceName: shortSourceName,
  onSelect: (id) => setTabs({ ...tabs, active: id }),
  onAdd: () => newTab(),
  onDuplicate: (id) => setTabs(addTab(tabs, tabs.tabs.find((tab) => tab.id === id)!)),
  onClose: (id) => setTabs(closeTab(tabs, id)),
  onCloseOthers: (id) => setTabs({ tabs: tabs.tabs.filter((tab) => tab.id === id), active: id }),
  onMove: (id, index) => setTabs(moveTab(tabs, id, index)),
});

/** "+" in the tab row and ⌘T: a copy of the chart (and layout) on screen, then typing picks its symbol. */
function newTab(): void {
  setTabs(addTab(tabs, activeTab(tabs)));
  if (!symbolInput.disabled) symbolSheet.open();
}

// ⌘1…⌘9, Ctrl+Tab, ⌘T, ⌘W: desktop app only (in a browser these keys are the browser's).
if (IS_DESKTOP) {
  installTabKeys({
    count: () => tabs.tabs.length,
    activeIndex: () => tabs.tabs.findIndex((tab) => tab.id === tabs.active),
    select: (i) => {
      const id = tabs.tabs[i]?.id;
      if (id && id !== tabs.active) setTabs({ ...tabs, active: id });
    },
    add: newTab,
    close: () => setTabs(closeTab(tabs, tabs.active)),
  });
}

/** Saves and shows the tabs; when another tab (or layout) is now active, shows it. */
function setTabs(next: TabsState): void {
  const before = activeTab(tabs);
  tabs = next;
  saveTabs(tabs);
  renderTabs(tabs);
  const now = activeTab(tabs);
  const nowLayout = tabLayout(now);
  if (now.id !== before.id || !sameLayout(nowLayout, layout)) showLayout(nowLayout);
}

// --- the phone shell (phones, tablets either way up, narrow windows; src/mobile/) ---------------
// Its own header, tab bar, tool tray and sheets around the same charts, drawings, alerts and
// replay; the desktop's top bar, toolbar and panels are away (style.css hides them for
// `html.mobile`; a tablet keeps the drawing toolbar, #sidebar, as a rail, and the favorites bar). It is loaded only when needed, as a file of its own.

const shellListeners: (() => void)[] = [];
/** Tells the phone shell that the active chart, or what it shows, changed. */
function shellChanged(): void {
  for (const fn of shellListeners) fn();
}

const alertsPanelHome = alertsPanel.element.parentElement!;
const mobileHost: MobileHost = {
  chart: () => ({
    providerId: active.provider.id,
    symbol: active.symbol,
    timeframe: active.timeframe,
    chartType: active.chartType,
    canSearch: !symbolInput.disabled,
  }),
  cc,
  drawings,
  alerts,
  replay,
  statusEl: $('status'),
  onChange: (fn) => shellListeners.push(fn),
  pickTimeframe,
  startChart: (providerId, symbol, timeframe, indicator) => {
    const provider = getProvider(providerId);
    settings.provider = provider.id;
    if (provider.freeSymbolInput) settings.symbols[provider.id] = symbol;
    settings.timeframe = timeframe;
    saveSettings();
    active.setChart({ provider, symbol, timeframe });
    syncProviderUi();
    syncTimeframeUi(timeframe);
    void active.load();
    if (indicator && !active.indicators.list.some((c) => c.kind === indicator)) active.indicators.add(indicator);
    shellChanged();
  },
  setChartType: (type) => {
    active.setChartType(type);
    syncChartTypeUi();
    shellChanged();
  },
  openSymbolSearch: () => symbolSheet.open(),
  openIndicators: () => indicatorsDialog.open(),
  toggleReplay: () => replayButton.click(),
  lend: (view) => {
    if (view !== 'alerts') return rightPanel.lend(view);
    alertsPanel.element.classList.remove('hidden');
    alertsPanel.refresh();
    return {
      element: alertsPanel.element,
      done: () => {
        alertsPanel.element.classList.add('hidden');
        alertsPanelHome.append(alertsPanel.element);
      },
    };
  },
  more: moreModel,
  markets: {
    data: marketData,
    provider: (id) => PROVIDERS.find((p) => p.id === id),
    sourceName: shortSourceName,
    charts: () =>
      tabs.tabs
        .filter((tab) => tab.symbol)
        .map((tab) => ({ id: tab.id, providerId: tab.provider, symbol: tab.symbol, timeframe: tab.timeframe, timeframeLabel: TF_LABELS[tab.timeframe], active: tab.id === tabs.active })),
    openChart: (id) => setTabs({ ...tabs, active: id }),
    pick: (providerId, symbol) => {
      saveRecent({ providerId, symbol });
      selectSymbol(providerId, symbol);
    },
    recent: loadRecent,
    watchlist: {
      items: () => watchlist.items(),
      groupOf: (item) => watchlist.groupOf(item),
      add: (item, x, y, done) => watchlist.promptAdd(item, x, y, done),
      remove: (item) => watchlist.remove(item),
    },
  },
};

/** The phone shell's More: the tabs, vol / log / auto, and the rest of the top bar as an icon grid. */
function moreModel(): MoreModel {
  const fullscreenOk = !!(document.fullscreenEnabled ?? (document as Document & { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled);
  const scale = (id: 'volume' | 'log' | 'auto', label: string, title: string, on: boolean, act: () => void) => ({
    id,
    label,
    title,
    on,
    toggle: () => {
      act();
      syncScaleModes();
    },
  });
  const source = shortSourceName(active.provider.id);
  return {
    tabs: tabs.tabs.map((tab) => ({ id: tab.id, providerId: tab.provider, symbol: tab.symbol, timeframe: TF_LABELS[tab.timeframe], active: tab.id === tabs.active })),
    selectTab: (id) => setTabs({ ...tabs, active: id }),
    closeTab: (id) => setTabs(closeTab(tabs, id)),
    newTab,
    scales: [
      scale('volume', 'vol', t('page.scaleVolume'), active.cc.appearance.showVolume, () => {
        applyAppearance({ ...active.cc.appearance, showVolume: !active.cc.appearance.showVolume });
        settingsDialog.sync();
      }),
      scale('log', 'log', t('page.scaleLog'), active.cc.isLogScale(), () => active.controls.toggleLogScale()),
      scale('auto', 'auto', t('page.scaleAuto'), active.cc.isAutoScale(), () => active.controls.toggleAutoScale()),
    ],
    tiles: [
      { id: 'source', icon: ICONS.source, label: source, title: `${t('page.dataSource')}: ${source}`, action: () => moreMenu(sourceEntries()) },
      { id: 'layout', icon: LAYOUT_ICONS[layout.kind], label: t('app.layout'), title: `${t('app.layout')}: ${LAYOUT_NAMES[layout.kind]}`, action: () => moreMenu(layoutEntries()) },
      { id: 'drawings', icon: ICONS.layers, label: t('page.moreDrawings'), title: t('page.drawingsOnSymbol'), action: () => showLentView('drawings', t('page.drawingsOnSymbol')) },
      { id: 'trades', icon: ICONS.trades, label: t('page.moreTrades'), title: t('page.tradesInReplay'), action: () => showLentView('trades', t('page.tradesInReplay')) },
      { id: 'image', icon: ICONS.camera, label: t('page.moreImage'), title: t('page.chartImage'), action: () => moreMenu([{ heading: t('page.chartImage') }, ...snapshotEntries()]) },
      ...(fullscreenOk ? [{ id: 'fullscreen', icon: ICONS.fullscreen, label: t('page.fullScreen'), action: () => fullscreen.toggle() }] : []),
      { id: 'settings', icon: ICONS.settings, label: t('page.settings'), action: () => settingsDialog.open() },
      { id: 'about', icon: ICONS.info, label: t('page.about'), action: () => $('about').click() },
    ],
  };
}

/**
 * A menu from a More tile of the phone shell: it has no button of its own on screen (More's sheet
 * closes), so it shows where More was (mobile.css `from-more`: from the bottom on a phone, above
 * the More tab on a tablet).
 */
function moreMenu(entries: MenuEntry[]): void {
  showContextMenu(0, 0, entries, undefined, { className: 'from-more' });
}

/** The data sources, for the phone shell (its header leaves the source out). */
function sourceEntries(): MenuEntry[] {
  return [
    { heading: t('page.dataSource') },
    ...PROVIDERS.map((p) => ({
      label: shortSourceName(p.id),
      icon: p.id === active.provider.id ? ICONS.check : ICONS.blank,
      checked: p.id === active.provider.id,
      action: () => {
        if (p.id === providerSelect.value) return;
        providerSelect.value = p.id;
        providerSelect.dispatchEvent(new Event('change'));
      },
    })),
  ];
}

let mobileShell: MobileShell | null = null;
/** The drawings list and the trades, from More: shown in a sheet of the shell. */
function showLentView(view: 'drawings' | 'trades', title: string): void {
  mobileShell?.showView(view, title);
}

function syncMobile(on: boolean): void {
  if (on) {
    // The desktop's dropdowns and panels are away in the shell.
    rightPanel.close(false);
    alertsPanel.element.classList.add('hidden');
  }
  if (mobileShell) return mobileShell.setOn(on);
  if (!on) return;
  void import('./mobile/shell').then(({ createMobileShell }) => {
    mobileShell = createMobileShell(mobileHost);
    mobileShell.setOn(mobile.on);
    requestAnimationFrame(syncGlassTop);
    // The shell's stylesheet (with a tablet's --ui-s) is in now.
    requestAnimationFrame(syncTextScale);
  });
}
mobile.onChange(syncMobile);

/**
 * The chart's text a size larger where the UI is (a tablet, the desktop layout by finger: `--ui-s`,
 * style.css and mobile.css): the scales' numbers, the price labels and the drawings' labels keep in
 * step with the larger bars around the chart (maintainer, 2026-12-28). The legend's text follows by
 * CSS. Read again when the shell's stylesheet comes, the screen turns or the window changes size.
 */
function syncTextScale(): void {
  const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ui-s')) || 1;
  for (const p of panels) p.cc.setTextScale(scale);
}
window.addEventListener('resize', syncTextScale);
mobile.onChange(() => requestAnimationFrame(syncTextScale));
syncTextScale();
// The legends are short on a phone (ChartPanel.showLegend): drawn again when the shell comes or goes.
mobile.onChange(() => window.dispatchEvent(new Event('chartdesk:legend')));
syncMobile(mobile.on);

// --- start ----------------------------------------------------------------------------

openLinksInBrowser();
installTooltips();

renderTabs(tabs);
arrangePanels();
// The charts run under the glass tab strip and top bar.
const syncGlassTop = setupGlassTop($<HTMLElement>('top'), chartWrap, panels, () =>
  // The phone shell: its charts run under its glass header (maintainer, 2026-12-27).
  mobile.on ? document.getElementById('mobileHeader') : $<HTMLElement>('top'),
);
mobile.onChange(() => requestAnimationFrame(syncGlassTop));
syncProviderUi();
syncTimeframeUi(active.timeframe);
for (const p of panels) p.drawings.setTool('cursor');
// Desktop: the window appears now, with the theme, texts and layout in place (not as a white
// page with bare text); the chart's data comes after.
if (IS_DESKTOP) void desktopWindow.ready().catch(() => {});
// Drawings are read from the browser's database first, then the charts load.
void initDrawingStorage().then(() => {
  for (const i of shownPanels(layout)) panels[i].show(layout.panels[i]);
  syncActiveUi();
});

