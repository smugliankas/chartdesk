import { leave } from '../ui/motion';
import './mobile.css';
import { t } from '../i18n';
import { GRIP } from '../ui/draggable';
import { ICONS } from '../ui/tools';
import { createHeader } from './header';
import type { Lent, LentView, MobileHost } from './host';
import { moreContent } from './more';
import { createReplayBar } from './replayBar';
import { dragToMove } from './dragToMove';
import { closeSheet, openSheet } from './sheet';
import { createToolTray } from './toolTray';
import { trackVisualViewport } from './viewport';
import { marketsContent } from './markets';
import { markWelcomeSeen, showWelcome, welcomeSeen } from './welcome';
import { TABLET_QUERY } from './mode';

/** Three dots: "more". */
const DOTS_ICON =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
/** Four tiles, one with a line going up: "markets". */
const MARKETS_ICON =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><path d="M13.5 19l2.4-2.6 1.8 1.6 2.6-3"/></svg>';
/** A pen: "draw". */
const PEN_ICON =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13.5 6.5l4 4"/></svg>';

export interface MobileShell {
  /** Shows or hides the shell (the screen changed: a tablet turned, the window resized). */
  setOn(on: boolean): void;
  /** Closes the sheet open now (a symbol picked in the watchlist shows its chart). */
  closeSheet(): void;
  /** Shows a view of the app in a sheet over the chart's lower part (the drawings list, the trades, from More). */
  showView(view: LentView, title: string): void;
}

type TabId = 'draw' | 'markets' | 'watchlist' | 'alerts' | 'replay' | 'more';

/**
 * The phone and tablet shell (option A of three; maintainer, 2026-12-27): its own header (the
 * symbol with its price, the timeframe, the chart type, the indicators) and a tab bar at the
 * bottom, within the thumb's reach: Draw (the tool tray; on a tablet the drawing tools are a rail
 * at the left instead), Markets (a tall card over the chart:
 * markets.ts), Alerts (a sheet over the chart's lower part), Replay, More. Menus open as sheets from the bottom (mobile.css). It
 * shares the charts, drawings, alerts and replay with the desktop UI, which it hides.
 */
/** A phone on its side: the same query as mobile.css's slimmer bars. */
const SIDEWAYS = '(orientation: landscape) and (max-height: 499px)';

export function createMobileShell(host: MobileHost): MobileShell {
  // iOS Safari shows a button's :active (the press's give, style.css) only on a page that listens to touches.
  document.addEventListener('touchstart', () => undefined, { passive: true });
  const body = document.getElementById('body')!;
  const header = createHeader(host);
  const tray = createToolTray(host);
  const replayBar = createReplayBar(host);
  const tabsEl = document.createElement('nav');
  tabsEl.id = 'mobileTabs';
  tabsEl.className = 'm-tabs';
  tabsEl.setAttribute('aria-label', t('page.bottomBar'));
  body.before(header.el);
  body.after(tray.el, replayBar.el, tabsEl);
  // The magnet, undo and redo float over the chart's top; on a phone on its side, whose chart is
  // short, they go to the tray's tool row instead (mobile.css: a phone on its side).
  const chartWrap = document.getElementById('chartWrap')!;
  const sideways = window.matchMedia(SIDEWAYS);
  // A finger moves the pill where it is in the way least (maintainer, 2026-12-27): anywhere over
  // the chart, between the header and the tray, left of the price scale.
  // Six dots at its left, as on the desktop's floating bars: it can be moved.
  const grip = document.createElement('span');
  grip.className = 'm-grip';
  grip.setAttribute('aria-hidden', 'true');
  grip.innerHTML = GRIP;
  tray.actions.prepend(grip);
  const actionsDrag = dragToMove(
    tray.actions,
    chartWrap,
    'chartdesk:mobileActionsPos',
    () => !sideways.matches,
    () => {
      const wrap = chartWrap.getBoundingClientRect();
      const headerBottom = header.el.getBoundingClientRect().bottom - wrap.top;
      const trayTop = tray.el.offsetHeight ? tray.el.getBoundingClientRect().top - wrap.top : wrap.height;
      return { left: 4, right: wrap.width - host.cc.priceScaleWidth() - 4, top: Math.max(0, headerBottom) + 4, bottom: Math.min(wrap.height, trayTop) - 4 };
    },
  );
  const placeActions = (): void => {
    (sideways.matches ? tray.el : chartWrap).append(tray.actions);
    // Beside the price scale (mobile.css).
    chartWrap.style.setProperty('--m-scale-w', `${host.cc.priceScaleWidth()}px`);
    requestAnimationFrame(() => actionsDrag.apply());
  };
  placeActions();
  sideways.addEventListener('change', placeActions);

  // A tablet (either way up) draws from a rail at the left (the desktop's drawing toolbar,
  // mobile.css "a tablet"; maintainer, 2026-12-28: one tablet layout, of three looks A): no Draw
  // tab or tray, and undo and redo in the header, which has the room.
  const tablet = window.matchMedia(TABLET_QUERY);
  const history = document.createElement('div');
  history.className = 'm-history';
  const undoButton = tray.actions.querySelector<HTMLElement>('.m-undo')!;
  const redoButton = tray.actions.querySelector<HTMLElement>('.m-redo')!;
  const placeHistory = (): void => {
    if (tablet.matches) {
      if (toolsOpen) setToolsOpen(false);
      history.append(undoButton, redoButton);
      header.el.querySelector('.m-timeframes')!.before(history);
    } else if (history.isConnected) {
      tray.actions.append(undoButton, redoButton);
      history.remove();
    }
  };

  // The status line, under the header while it has something to say.
  const status = host.statusEl;
  const statusHome = { parent: status.parentElement!, next: status.nextSibling };

  let toolsOpen = false;
  let sheetOf: TabId | null = null;

  const setToolsOpen = (on: boolean): void => {
    const was = document.documentElement.classList.contains('m-tools-open');
    toolsOpen = on;
    if (on) placeActions();
    // Closing, the tray slides down (ui/motion.ts); opening, mobile.css slides it up.
    if (was && !on) leave([[tray.el, 'leave-tray']], () => document.documentElement.classList.toggle('m-tools-open', toolsOpen));
    else document.documentElement.classList.toggle('m-tools-open', on);
    // Closed: back to the cursor, so a tap on the chart doesn't draw (a tool picked on a tablet's
    // rail stays while a sheet opens).
    if (!on && was && host.drawings.currentTool !== 'cursor') host.drawings.setTool('cursor');
    syncTabs();
  };

  /** Shows a view of the app in a sheet above the tab bar, the tab marked while it shows. */
  const showView = (tab: TabId | null, view: LentView, title: string): void => {
    setToolsOpen(false);
    const lent: Lent = host.lend(view);
    sheetOf = tab;
    openSheet({
      title,
      content: lent.element,
      size: 'dock',
      className: `m-view-${view}`,
      onClose: () => {
        if (sheetOf === tab) sheetOf = null;
        lent.done();
        syncTabs();
      },
    });
    syncTabs();
  };

  const tabs: { id: TabId; icon: string; label: string; press: () => void; on: () => boolean }[] = [
    {
      id: 'draw',
      icon: PEN_ICON,
      label: t('page.draw'),
      press: () => {
        if (!toolsOpen) closeSheet();
        setToolsOpen(!toolsOpen);
      },
      on: () => toolsOpen,
    },
    {
      id: 'markets',
      icon: MARKETS_ICON,
      label: t('page.marketsTab'),
      press: () => (sheetOf === 'markets' || sheetOf === 'watchlist' ? closeSheet() : showMarkets(false)),
      // Its watchlist's editor (Edit) belongs to it.
      on: () => sheetOf === 'markets' || sheetOf === 'watchlist',
    },
    {
      id: 'alerts',
      icon: ICONS.bell,
      label: t('page.alertsTab'),
      press: () => (sheetOf === 'alerts' ? closeSheet() : showView('alerts', 'alerts', t('alerts.alerts'))),
      on: () => sheetOf === 'alerts',
    },
    {
      id: 'replay',
      icon: ICONS.replay,
      label: t('page.replayTab'),
      press: () => {
        closeSheet();
        setToolsOpen(false);
        host.toggleReplay();
      },
      on: () => host.replay.active || host.replay.isSelecting,
    },
    {
      id: 'more',
      icon: DOTS_ICON,
      label: t('page.more'),
      press: () => {
        if (sheetOf === 'more') return closeSheet();
        setToolsOpen(false);
        sheetOf = 'more';
        openSheet({
          title: t('page.more'),
          content: moreContent(host.more, closeSheet),
          size: 'fit',
          className: 'm-more-sheet',
          onClose: () => {
            if (sheetOf === 'more') sheetOf = null;
            syncTabs();
          },
        });
        syncTabs();
      },
      on: () => sheetOf === 'more',
    },
  ];
  /**
   * Markets (maintainer, 2026-12-28: B of three): a tall card over the chart, from under the header
   * to the tab bar; on a tablet a panel at the right. `first`: a phone's first visit, with a line
   * of tips and three charts to start from where the open charts go.
   */
  function showMarkets(first: boolean): void {
    setToolsOpen(false);
    sheetOf = 'markets';
    let content: ReturnType<typeof marketsContent> | null = null;
    content = marketsContent(
      host.markets,
      {
        close: () => closeSheet(),
        openSearch: () => {
          closeSheet();
          host.openSymbolSearch();
        },
        editWatchlist: () => showView('watchlist', 'watchlist', t('page.watchlist')),
        startChart: (providerId, symbol) => host.startChart(providerId, symbol, '15m', 'killzones'),
        showTips: () => showWelcome(host),
      },
      first,
    );
    openSheet({
      title: t('page.marketsTab'),
      head: content.head,
      content: content.body,
      size: 'dock',
      dim: true,
      className: 'm-markets-sheet',
      onClose: () => {
        content?.stop();
        if (first) markWelcomeSeen();
        if (sheetOf === 'markets') sheetOf = null;
        syncTabs();
      },
    });
    syncTabs();
  }

  // The tabs float in a capsule over the chart's own color (maintainer, 2026-12-27: of three
  // looks, A); a fill slides to the tab that is on, as the header's timeframe fill does.
  const capsule = document.createElement('div');
  capsule.className = 'm-capsule';
  const thumb = document.createElement('span');
  thumb.className = 'm-tab-thumb off';
  capsule.append(thumb);
  /** Whether a tab was on when the fill was last placed, and whether it is about to be placed. */
  let hadOn = false;
  let thumbQueued = false;
  tabsEl.append(capsule);
  const tabButtons = tabs.map((tab) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'm-tab';
    b.dataset.tab = tab.id;
    b.innerHTML = `<span class="m-tab-icon">${tab.icon}</span><span class="m-tab-label"></span>`;
    b.querySelector('.m-tab-label')!.textContent = tab.label;
    b.addEventListener('click', tab.press);
    capsule.append(b);
    return b;
  });
  const badge = document.createElement('span');
  badge.className = 'm-badge hidden';
  tabButtons[tabs.findIndex((tab) => tab.id === 'alerts')].querySelector('.m-tab-icon')!.append(badge);

  function syncTabs(): void {
    tabs.forEach((tab, i) => {
      const on = tab.on();
      tabButtons[i].classList.toggle('on', on);
      tabButtons[i].setAttribute('aria-pressed', String(on));
    });
    // Once the tap's changes are all made: going from Draw to Alerts passes through no tab on
    // (the tray closes before the sheet opens), and the fill should slide, not fade and come back.
    if (thumbQueued) return;
    thumbQueued = true;
    queueMicrotask(() => {
      thumbQueued = false;
      placeThumb(true);
    });
  }
  /** Puts the fill under the tab on (none: it fades where it was); `slide` eases it there. */
  function placeThumb(slide: boolean): void {
    const on = tabButtons.find((b) => b.classList.contains('on'));
    thumb.classList.toggle('off', !on);
    // From nothing on, it appears in place rather than sliding in from the last one.
    const from = hadOn;
    hadOn = !!on;
    if (!on || on.offsetWidth === 0) return;
    thumb.classList.toggle('moving', slide && from);
    thumb.style.transform = `translateX(${on.offsetLeft}px)`;
    thumb.style.width = `${on.offsetWidth}px`;
  }
  // Widths change when the phone turns (and the labels go or come).
  new ResizeObserver(() => placeThumb(false)).observe(capsule);
  const syncBadge = (): void => {
    const n = host.alerts.activeCount;
    badge.textContent = String(n);
    badge.classList.toggle('hidden', n === 0);
  };
  host.alerts.onChange(syncBadge);

  const sync = (): void => {
    header.sync();
    replayBar.sync();
    syncTabs();
  };
  host.onChange(sync);

  let on = false;
  const setOn = (next: boolean): void => {
    if (next === on) return;
    on = next;
    closeSheet();
    setToolsOpen(false);
    if (on) header.el.after(status);
    else statusHome.parent.insertBefore(status, statusHome.next);
    sync();
    // A first visit opens on Markets: a line of tips (the welcome card) and a chart to start from.
    if (on && !welcomeSeen()) showMarkets(true);
  };

  // The sheets keep above the keyboard (mobile.css).
  trackVisualViewport();
  placeHistory();
  tablet.addEventListener('change', placeHistory);

  syncBadge();
  sync();
  return { setOn, closeSheet, showView: (view, title) => showView(null, view, title) };
}
