import { expect, plotArea, test as base } from './market';
import type { Page } from '@playwright/test';
import { fingerTap, swipe, touch } from './touch';

/** A phone's first visit shows the welcome card (mobile/welcome.ts): left out unless a test asks for it. */
const test = base.extend<{ welcome: boolean }>({
  welcome: [false, { option: true }],
  page: async ({ page, welcome }, use) => {
    if (!welcome) await page.addInitScript(() => localStorage.setItem('chartdesk:mobileWelcome', '1'));
    await use(page);
  },
});
// Measured and tapped as soon as things show, so without the animations (as for someone who asks
// for less motion): e2e/motion.e2e.ts tests the motion itself.
test.use({ reducedMotion: 'reduce' });

// Phones and tablets: the phone shell (src/mobile/: its own header, a tab bar at the bottom, the
// drawing tools in a tray, sheets) and drawing with a finger (drawings/touchAim.ts: the tool's
// point a little above the finger, placed when it lifts).

const PHONE = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const PHONE_SIDEWAYS = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const TABLET_UPRIGHT = { viewport: { width: 834, height: 1194 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const TABLET = { viewport: { width: 1194, height: 834 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
/** A touch screen wider than a tablet (a touch monitor): the desktop layout, used by finger. */
const TOUCH_SCREEN = { viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
/** How far above the finger a drawing tool aims (touchAim.ts AIM_ABOVE). */
const AIM = 56;

type Saved = { type: string; price?: number; p1?: { time: number; price: number }; p2?: { time: number; price: number }; points?: { time: number; price: number }[] };

/** The drawings saved for the chart on screen, from IndexedDB. */
async function savedDrawings(app: Page): Promise<Saved[]> {
  return app.evaluate(
    () =>
      new Promise<Saved[]>((resolve) => {
        const r = indexedDB.open('chartdesk', 1);
        r.onsuccess = () => {
          const all = r.result.transaction('drawings', 'readonly').objectStore('drawings').getAll();
          all.onsuccess = () => resolve((all.result as Saved[][]).flat());
        };
      }),
  );
}

/** The price a horizontal line put by a mouse click at a page point has: what a tool aiming there gives. */
async function priceAt(app: Page, x: number, y: number): Promise<number> {
  const before = new Set((await savedDrawings(app)).map((d) => JSON.stringify(d)));
  await app.keyboard.press('Alt+H');
  await app.mouse.click(x, y);
  await expect.poll(async () => (await savedDrawings(app)).length).toBe(before.size + 1);
  return (await savedDrawings(app)).find((d) => d.type === 'hline' && !before.has(JSON.stringify(d)))!.price!;
}

const tab = (app: Page, id: string) => app.locator(`#mobileTabs .m-tab[data-tab="${id}"]`);
const chartBox = async (app: Page) => (await app.locator('.chart-panel.active .chart').boundingBox())!;

/**
 * A menu or sheet as a whole card (maintainer, 2026-12-27: sheets cut off by the screen's bottom
 * looked unfinished): clear of the sides, just above the tab bar (or `bottom`), every corner round.
 */
async function expectCard(app: Page, selector: string, bottom?: number): Promise<void> {
  const card = app.locator(selector).first();
  const above = bottom ?? (await app.locator('#mobileTabs').boundingBox())!.y;
  // Polled: it slides up into place.
  const gap = async () => Math.round(above - ((await card.boundingBox())!.y + (await card.boundingBox())!.height));
  await expect.poll(gap).toBeGreaterThanOrEqual(6);
  expect(await gap()).toBeLessThanOrEqual(10);
  const box = (await card.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(6);
  expect(box.x + box.width).toBeLessThanOrEqual(393 - 6);
  const radii = await card.evaluate((el) => {
    const style = getComputedStyle(el);
    return [style.borderTopLeftRadius, style.borderBottomLeftRadius, style.borderBottomRightRadius].map(parseFloat);
  });
  expect(radii.every((r) => r >= 10)).toBe(true);
}

/** Draw: the tray, then a tool from it (by its group's chip and its own button). */
async function pickTool(app: Page, group: string, tool: string): Promise<void> {
  if (!(await app.locator('#mobileTools').isVisible())) await tab(app, 'draw').tap();
  await app.locator('#mobileTools .m-chip', { hasText: group }).tap();
  await app.locator(`#mobileTools .m-tool[data-tool="${tool}"]`).tap();
}

test.describe('on a phone', () => {
  test.use(PHONE);

  test('the shell: its own header and tab bar around a chart as wide as the screen; the desktop top bar is away', async ({ app }) => {
    await expect(app.locator('#mobileHeader')).toBeVisible();
    await expect(app.locator('#mobileHeader .m-symbol')).toContainText('BTCUSDT');
    // The last price with the day's change.
    await expect(app.locator('#mobileHeader .m-symbol small')).toHaveText(/^\d[\d.]* · [+−]\d+\.\d\d%$/);
    // The timeframes picked last as buttons of their own, the chart's own on.
    await expect(app.locator('#mobileHeader .m-tf')).toHaveText(['15m', '1H', '4H']);
    await expect(app.locator('#mobileHeader .m-tf.on')).toHaveText('1H');
    await expect(app.locator('#mobileTabs .m-tab-label')).toHaveText(['Draw', 'Markets', 'Alerts', 'Replay', 'More']);
    for (const id of ['#top', '#sidebar', '#rightPanel']) await expect(app.locator(id)).toBeHidden();
    const chart = await chartBox(app);
    expect(chart.width).toBeGreaterThan(385);
    const header = (await app.locator('#mobileHeader').boundingBox())!;
    const bar = (await app.locator('#mobileTabs').boundingBox())!;
    // The chart runs up under the glass header, as the desktop's under its top bar; its legend
    // and candles stay below the header.
    expect(chart.y).toBeLessThanOrEqual(1);
    expect((await app.locator('.chart-panel.active .legend').boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(chart.y + chart.height).toBeLessThanOrEqual(bar.y + 1);
    expect(bar.y + bar.height).toBeCloseTo(852, 0);

    // The page is pinned to the screen: something wider than it can't widen it or slide it aside.
    await app.evaluate(() => {
      const wide = document.createElement('div');
      wide.style.cssText = 'width: 2000px; height: 10px';
      document.body.append(wide);
      window.scrollTo(500, 0);
    });
    expect(await app.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth, window.scrollX])).toEqual([393, 393, 0]);
  });

  test('the header: timeframe keys, chart types, the symbol search with a way out, the indicators without a keyboard', async ({ app }) => {
    await app.locator('#mobileHeader .m-timeframe').tap();
    await app.locator('.context-menu.grid-menu').getByText('4H', { exact: true }).tap();
    await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT · 4H');
    await expect(app.locator('#mobileHeader .m-tf.on')).toHaveText('4H');

    await app.locator('#mobileHeader .m-chart-type').tap();
    await app.locator('.context-menu .context-item', { hasText: 'Line' }).tap();
    await expect(app.locator('#mobileHeader .m-chart-type')).toHaveAttribute('data-type', 'line');

    await app.locator('#mobileHeader .m-symbol').tap();
    await expect(app.locator('.symbol-sheet')).toBeVisible();
    // The search as a card above the tab bar, its own × to leave it.
    await expectCard(app, '.symbol-sheet');
    await app.locator('.symbol-sheet .ss-close').tap();
    await expect(app.locator('.symbol-sheet')).toBeHidden();

    await app.locator('#mobileHeader .m-indicators').tap();
    await expect(app.locator('.indicator-dialog-box')).toBeVisible();
    // A finger browses: no keyboard popping up over half the list.
    expect(await app.evaluate(() => document.activeElement?.classList.contains('indicator-search') ?? false)).toBe(false);
    await app.locator('.indicator-item', { hasText: 'Relative Strength Index' }).tap();
    await app.locator('.indicator-dialog-close').tap();
    await expect(app.locator('.chart-panel.active .indicator-row', { hasText: 'RSI' })).toHaveCount(1);
  });

  test('a tap outside an open menu, sheet or search only closes it: nothing under the finger gets it', async ({ app }) => {
    const header = (await app.locator('#mobileHeader .m-symbol').boundingBox())!;
    const onSymbol = [header.x + 40, header.y + header.height / 2] as const;
    // More open, the header's symbol tapped: More closes, the search stays shut.
    await tab(app, 'more').tap();
    await expect(app.locator('.m-sheet .m-more')).toBeVisible();
    await app.touchscreen.tap(...onSymbol);
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    await app.waitForTimeout(500);
    await expect(app.locator('.symbol-sheet-overlay')).toBeHidden();

    // Markets open, the same tap (the header is not dimmed, but covered): the card goes, nothing opens.
    await tab(app, 'markets').tap();
    await expect(app.locator('.m-sheet.dock')).toBeVisible();
    await app.touchscreen.tap(...onSymbol);
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    await app.waitForTimeout(500);
    await expect(app.locator('.symbol-sheet-overlay')).toBeHidden();

    // A selected line stays selected when a tap on the chart closes the timeframes.
    await pickTool(app, 'Lines', 'trend');
    const area = await plotArea(app);
    await fingerTap(app, [area.x + 80, area.y + 300 + AIM]);
    await fingerTap(app, [area.x + 260, area.y + 180 + AIM]);
    await expect(app.locator('#styleBar')).toBeVisible();
    await tab(app, 'draw').tap();
    await app.locator('#mobileHeader .m-timeframe').tap();
    await expect(app.locator('.context-menu.grid-menu')).toBeVisible();
    await app.touchscreen.tap(area.x + 30, area.y + 120);
    await expect(app.locator('.context-menu')).toHaveCount(0);
    await app.waitForTimeout(500);
    await expect(app.locator('#styleBar')).toBeVisible();

    // The search open, a tap above it (where the header's timeframe is): it closes, no timeframes open.
    const tf = (await app.locator('#mobileHeader .m-timeframe').boundingBox())!;
    await app.locator('#mobileHeader .m-symbol').tap();
    await expect(app.locator('.symbol-sheet')).toBeVisible();
    expect((await app.locator('.symbol-sheet').boundingBox())!.y).toBeGreaterThan(tf.y + tf.height / 2);
    await app.touchscreen.tap(tf.x + tf.width / 2, tf.y + tf.height / 2);
    await expect(app.locator('.symbol-sheet-overlay')).toBeHidden();
    await app.waitForTimeout(500);
    await expect(app.locator('.context-menu')).toHaveCount(0);
  });

  test('the symbol search scrolls its list and takes only part of the screen; menus and sheets stay small', async ({ app }) => {
    await app.locator('#mobileHeader .m-symbol').tap();
    const sheet = app.locator('.symbol-sheet');
    const rows = sheet.locator('.ss-rows');
    await expect(sheet.locator('.ss-row').nth(5)).toBeVisible();
    // The chart stays in sight above it.
    const box = (await sheet.boundingBox())!;
    expect(box.height).toBeLessThan(852 * 0.66);
    // A long list (a real source has hundreds; the made-up one 6): it ends inside the sheet and
    // scrolls there (the sheet used to clip it, unscrollable).
    await rows.evaluate((el) => {
      const row = el.querySelector('.ss-row')!;
      for (let i = 0; i < 30; i++) el.append(row.cloneNode(true));
    });
    const list = (await rows.boundingBox())!;
    expect(list.y + list.height).toBeLessThanOrEqual(box.y + box.height + 1);
    expect(await rows.evaluate((el) => el.scrollHeight > el.clientHeight + 40)).toBe(true);
    expect(await rows.evaluate((el) => ((el.scrollTop = 300), el.scrollTop))).toBeGreaterThan(0);
    // Rows a finger can still hit, but no taller than needed.
    expect((await sheet.locator('.ss-row').first().boundingBox())!.height).toBeLessThanOrEqual(46);
    await sheet.locator('.ss-close').tap();

    // A menu: about as tall as its content, its rows compact.
    await app.locator('#mobileHeader .m-chart-type').tap();
    const menu = app.locator('.context-menu');
    await expect(menu).toBeVisible();
    expect((await menu.locator('.context-item').first().boundingBox())!.height).toBeLessThanOrEqual(42);
    expect((await menu.boundingBox())!.height).toBeLessThan(852 * 0.4);
    // Whole: a card above the tab bar, not a sheet cut off by the screen's bottom.
    await expectCard(app, '.context-menu');
    await app.touchscreen.tap(200, 300);
    await expect(menu).toHaveCount(0);

    // The indicators leave the chart's top in sight too.
    await app.locator('#mobileHeader .m-indicators').tap();
    await expect(app.locator('.indicator-dialog-box')).toBeVisible();
    expect((await app.locator('.indicator-dialog-box').boundingBox())!.height).toBeLessThan(852 * 0.72);
    await expectCard(app, '.indicator-dialog-box');
    // Its groups are chips, the one shown inverted, with no bar stuck to its left.
    const group = app.locator('.indicator-group.selected');
    expect(await group.evaluate((el) => getComputedStyle(el, '::before').display)).toBe('none');
    expect(await group.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
      await app.evaluate(() => {
        const probe = document.createElement('div');
        probe.style.background = 'var(--selected-bg)';
        document.body.append(probe);
        const color = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return color;
      }),
    );
    await app.locator('.indicator-dialog-close').tap();

    // The alerts' sheet: under half the screen.
    await tab(app, 'alerts').tap();
    await expect(app.locator('.m-sheet.dock')).toBeVisible();
    expect((await app.locator('.m-sheet.dock').boundingBox())!.height).toBeLessThan(852 * 0.5);
  });

  test('the keyboard comes only when a text box itself is tapped; the search then ends above it', async ({ app }) => {
    const typing = () => app.evaluate(() => document.activeElement instanceof HTMLInputElement);
    await app.locator('#mobileHeader .m-symbol').tap();
    const sheet = app.locator('.symbol-sheet');
    await expect(sheet.locator('.ss-row').first()).toBeVisible();
    expect(await typing()).toBe(false);
    await expectCard(app, '.symbol-sheet');
    const restingTop = (await sheet.boundingBox())!.y;
    // A keyboard 336 px high (what iOS gives the visual viewport): the sheet ends above it.
    await app.evaluate(() => {
      const vv = window.visualViewport!;
      Object.defineProperty(vv, 'height', { configurable: true, get: () => 852 - 336 });
      vv.dispatchEvent(new Event('resize'));
    });
    await expectCard(app, '.symbol-sheet', 852 - 336);
    // It grows up to keep room for its list above the keyboard.
    expect((await sheet.boundingBox())!.y).toBeLessThan(restingTop);
    await expect(sheet.locator('.ss-row').first()).toBeInViewport();
    await sheet.locator('.ss-field input').tap();
    expect(await typing()).toBe(true);
    await sheet.locator('.ss-close').tap();

    // Elsewhere neither: the indicators' groups, the watchlist, the alerts.
    await app.locator('#mobileHeader .m-indicators').tap();
    await app.locator('.indicator-group').nth(1).tap();
    expect(await typing()).toBe(false);
    await app.locator('.indicator-dialog-close').tap();
    await tab(app, 'alerts').tap();
    await expect(app.locator('.m-sheet #alertsPanel')).toBeVisible();
    expect(await typing()).toBe(false);
  });

  test('Markets is a tall card over the chart: the open chart, the watchlist, the day’s movers; a market picked shows its chart', async ({ app }) => {
    await tab(app, 'markets').tap();
    const sheet = app.locator('.m-sheet.m-markets-sheet');
    await expect(sheet).toBeVisible();
    await expect(tab(app, 'markets')).toHaveClass(/\bon\b/);
    // From just under the header to just above the tab bar (maintainer, 2026-12-28: B of three).
    await expectCard(app, '.m-sheet.m-markets-sheet');
    const header = (await app.locator('#mobileHeader').boundingBox())!;
    const top = (await sheet.boundingBox())!.y - (header.y + header.height);
    expect(top).toBeGreaterThanOrEqual(4);
    expect(top).toBeLessThanOrEqual(12);
    // Where you left off: the tab's chart, the one on screen.
    await expect(sheet.locator('.m-mk-card')).toHaveCount(1);
    await expect(sheet.locator('.m-mk-card.on')).toContainText('BTCUSDT');
    await expect(sheet.locator('.m-mk-card.on')).toContainText('1H');
    await expect(sheet.locator('.m-mk-card.on .m-mk-candles g')).toHaveCount(30);
    // The watchlist with the sources' prices and the day's change.
    const watch = sheet.locator('.m-mk-watch .m-mk-row');
    await expect(watch).toHaveCount(5);
    await expect(sheet.locator('.m-mk-watch .m-mk-h small')).toHaveText('5');
    await expect(watch.filter({ hasText: 'ETHUSDT' }).locator('.m-mk-px')).toHaveText('3,075.20-0.80%');
    await expect(watch.filter({ hasText: 'ETHUSDT' }).locator('.m-mk-spark polyline')).toHaveCount(1);
    // Top movers over the day: gainers, then losers.
    const movers = sheet.locator('.m-mk-movers .m-mk-row');
    await expect(movers.first()).toContainText('DOGEUSDT');
    await expect(movers.first().locator('.m-mk-chg')).toHaveText('+5.60%');
    await sheet.locator('.m-mk-seg button[data-dir="losers"]').tap();
    await expect(movers.first()).toContainText('XRPUSDT');
    await expect(movers).toHaveCount(2);
    await sheet.locator('.m-mk-seg button[data-dir="gainers"]').tap();
    // A star adds a mover to the watchlist.
    const doge = movers.filter({ hasText: 'DOGEUSDT' });
    await expect(doge.locator('.m-mk-star')).toHaveAttribute('aria-pressed', 'false');
    await doge.locator('.m-mk-star').tap();
    await expect(doge.locator('.m-mk-star')).toHaveAttribute('aria-pressed', 'true');
    await expect(watch).toHaveCount(6);
    await expect(sheet.locator('.m-mk-watch .m-mk-h small')).toHaveText('6');
    expect(await app.evaluate(() => JSON.parse(localStorage.getItem('chartdesk:watchlist')!).items.map((i: { symbol: string }) => i.symbol))).toContain('DOGEUSDT');
    // A row opens its market: the card goes, the pick is kept among the recent ones.
    await watch.filter({ hasText: 'ETHUSDT' }).tap();
    await expect(app.locator('.chart-panel.active .legend')).toContainText('ETHUSDT · 1H');
    await expect(app.locator('#mobileHeader .m-symbol')).toContainText('ETHUSDT');
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    await expect(tab(app, 'markets')).not.toHaveClass(/\bon\b/);
    await tab(app, 'markets').tap();
    await expect(sheet.locator('.m-mk-card.on')).toContainText('ETHUSDT');
    await expect(sheet.locator('.m-mk-recent .m-mk-chip')).toHaveText(['ETHUSDT']);
    // Edit: the watchlist as on the desktop (sections, order, removing), Markets' tab still on.
    await sheet.locator('.m-mk-edit').tap();
    const list = app.locator('.m-sheet.dock #watchlist');
    await expect(list).toBeVisible();
    await expect(tab(app, 'markets')).toHaveClass(/\bon\b/);
    await list.locator('.wl-row', { hasText: 'SOLUSDT' }).tap();
    await expect(app.locator('.chart-panel.active .legend')).toContainText('SOLUSDT · 1H');
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    // The watchlist went back to its place (hidden with the desktop's panel).
    await expect(app.locator('#rightPanel > #watchlist')).toHaveCount(1);
    // Its search field opens the symbol search in its place.
    await tab(app, 'markets').tap();
    await sheet.locator('.m-mk-search').tap();
    await expect(app.locator('.symbol-sheet .ss-row').first()).toBeVisible();
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    await app.locator('.symbol-sheet .ss-close').tap();
    // Its ×, as any sheet's.
    await tab(app, 'markets').tap();
    await sheet.locator('.m-mk-close').tap();
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    await expect(tab(app, 'markets')).not.toHaveClass(/\bon\b/);
  });

  test('Markets shows each tab’s chart as a card; a card opens its tab', async ({ app }) => {
    // A second tab, from More's +.
    await tab(app, 'more').tap();
    await app.locator('.m-more .m-cards button[aria-label="New tab"]').tap();
    await expect(app.locator('.symbol-sheet .ss-row').first()).toBeVisible();
    await app.locator('.symbol-sheet .ss-row', { hasText: 'SOLUSDT' }).tap();
    await expect(app.locator('#mobileHeader .m-symbol')).toContainText('SOLUSDT');
    await tab(app, 'markets').tap();
    const cards = app.locator('.m-markets-sheet .m-mk-card');
    await expect(cards).toHaveCount(2);
    await expect(cards.nth(0)).toContainText('BTCUSDT');
    await expect(cards.nth(1)).toHaveClass(/\bon\b/);
    await expect(cards.nth(1)).toContainText('SOLUSDT');
    await cards.nth(0).tap();
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    await expect(app.locator('#mobileHeader .m-symbol')).toContainText('BTCUSDT');
    await tab(app, 'more').tap();
    await expect(app.locator('.m-more .m-card.on')).toContainText('BTCUSDT');
  });

  test('Markets dims the chart behind it, not the header', async ({ app }) => {
    await tab(app, 'markets').tap();
    await expect(app.locator('.m-markets-sheet')).toBeVisible();
    const dim = await app.evaluate(() => {
      const shade = document.querySelector('.press-layer.m-shade.dock.dim')!;
      const after = getComputedStyle(shade, '::after');
      const header = document.getElementById('mobileHeader')!.getBoundingClientRect();
      return { color: after.backgroundColor, top: parseFloat(after.top), header: header.bottom };
    });
    expect(dim.color).toBe('rgba(0, 0, 0, 0.35)');
    expect(dim.top).toBeCloseTo(dim.header, 0);
  });

  test('Alerts opens a sheet over the chart’s lower part', async ({ app }) => {
    await tab(app, 'alerts').tap();
    const alerts = app.locator('.m-sheet.dock #alertsPanel');
    await expect(alerts).toBeVisible();
    await alerts.locator('.alert-add input').fill('150000');
    await alerts.locator('.alert-add button').tap();
    await expect(alerts.locator('.alert-row')).toHaveCount(1);
    await expect(tab(app, 'alerts').locator('.m-badge')).toHaveText('1');
    // Swiped down by its top, the sheet goes.
    const head = (await app.locator('.m-sheet .m-sheet-head').boundingBox())!;
    await app.mouse.move(head.x + 40, head.y + 10);
    await app.mouse.down();
    await app.mouse.move(head.x + 40, head.y + 160, { steps: 6 });
    await app.mouse.up();
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    await expect(app.locator('#alertsPanel')).toBeHidden();
  });

  test('More: the tabs as cards with × and +, vol / log / auto in one row, the rest as an icon grid', async ({ app }) => {
    await tab(app, 'more').tap();
    const sheet = app.locator('.m-sheet.fit');
    const more = sheet.locator('.m-more');
    await expect(tab(app, 'more')).toHaveClass(/\bon\b/);
    // A whole card above the tab bar.
    await expectCard(app, '.m-sheet.fit');
    await expect(more.locator('.m-card')).toHaveCount(1);
    await expect(more.locator('.m-card.on')).toContainText('BTCUSDT');
    await expect(more.locator('.m-card.on')).toContainText('1H');
    // The last tab stays: no × on it.
    await expect(more.locator('.m-card-close')).toHaveCount(0);

    // "+": a new tab, whose symbol the search picks.
    await more.locator('.m-card-add').tap();
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    await app.locator('.symbol-sheet .ss-row', { hasText: 'ETHUSDT' }).tap();
    await expect(app.locator('#mobileHeader .m-symbol')).toContainText('ETHUSDT');
    await tab(app, 'more').tap();
    await expect(more.locator('.m-card')).toHaveCount(2);
    await expect(more.locator('.m-card.on')).toContainText('ETHUSDT');
    // A card picks its tab; its × closes it and the sheet stays.
    await more.locator('.m-card', { hasText: 'BTCUSDT' }).locator('.m-card-pick').tap();
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    await expect(app.locator('#mobileHeader .m-symbol')).toContainText('BTCUSDT');
    await tab(app, 'more').tap();
    await more.locator('.m-card', { hasText: 'ETHUSDT' }).locator('.m-card-close').tap();
    await expect(more.locator('.m-card')).toHaveCount(1);
    await expect(sheet).toBeVisible();

    // vol / log / auto: one row.
    const scales = more.locator('.m-scale');
    await expect(scales).toHaveText(['vol', 'log', 'auto']);
    const ys = await scales.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(new Set(ys).size).toBe(1);
    await expect(more.locator('.m-scale[data-scale="log"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(more.locator('.m-scale[data-scale="auto"]')).toHaveAttribute('aria-pressed', 'false');
    await more.locator('.m-scale[data-scale="log"]').tap();
    await expect(more.locator('.m-scale[data-scale="log"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(app.locator('#scaleModes .log-scale')).toHaveClass(/\bactive\b/);
    // "log" alone: auto-fit stays off, in the sheet and on the chart (it showed on with log).
    await expect(more.locator('.m-scale[data-scale="auto"]')).toHaveAttribute('aria-pressed', 'false');
    await app.waitForTimeout(200);
    await expect(app.locator('#scaleModes .auto-scale')).not.toHaveClass(/\bactive\b/);

    // The rest: an icon grid, four to a row.
    const tiles = more.locator('.m-tile');
    expect(await tiles.count()).toBeGreaterThanOrEqual(7);
    const rows = await tiles.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
    expect(rows.slice(0, 4).every((y) => y === rows[0])).toBe(true);
    expect(rows[4]).toBeGreaterThan(rows[0]);
    await expect(more.locator('.m-tile[data-tile="source"]')).toHaveText('Binance');
    await more.locator('.m-tile[data-tile="layout"]').tap();
    await app.locator('.context-menu').getByText('Two charts stacked').tap();
    await expect(app.locator('.chart-panel:not(.hidden)')).toHaveCount(2);
    await tab(app, 'more').tap();
    await more.locator('.m-tile[data-tile="settings"]').tap();
    await expect(app.locator('#settingsDialog')).toBeVisible();
  });

  test('a finger draws with a tool from the tray, aiming above it: the crosshair there while it moves, the point placed where it lifts', async ({ app }) => {
    const before = await chartBox(app);
    await tab(app, 'draw').tap();
    // The tray floats over the chart's lower part, just above the tab bar: the chart keeps its
    // size (no rescale when Draw opens).
    const tray = (await app.locator('#mobileTools').boundingBox())!;
    const chart = await chartBox(app);
    expect(chart.height).toBeCloseTo(before.height, 0);
    expect(tray.y).toBeLessThan(chart.y + chart.height - 60);
    expect(Math.abs(tray.y + tray.height - (await app.locator('#mobileTabs').boundingBox())!.y)).toBeLessThanOrEqual(1);
    // The magnet, undo and redo: a small pill of icons at the chart's top right, below the header.
    const actions = (await app.locator('#mobileToolActions').boundingBox())!;
    expect(actions.width).toBeLessThan(140);
    expect(actions.x + actions.width).toBeGreaterThan(393 - 140);
    expect(actions.y).toBeGreaterThan((await app.locator('#mobileHeader').boundingBox())!.height);
    await expect(app.locator('#mobileToolActions')).toBeVisible();
    await expect(app.locator('#mobileTools .m-chip.on')).toHaveText('Lines');
    await app.locator('#mobileTools .m-tool[data-tool="trend"]').tap();
    await expect(app.locator('#mobileTools .m-tool[data-tool="trend"]')).toHaveClass(/\bon\b/);

    const area = await plotArea(app);
    const a: [number, number] = [area.x + 80, area.y + 300];
    const b: [number, number] = [area.x + 240, area.y + 200];
    // While the finger is down, the crosshair's lines cross above it.
    await touch(app, 'touchstart', [a[0] - 20, a[1] + 10]);
    await touch(app, 'touchmove', a);
    const line = app.locator('.chart-panel.active .crosshair-line.horizontal');
    await expect(line).toBeVisible();
    const lineY = await line.evaluate((el, top) => el.getBoundingClientRect().top + 0.5 - top, chart.y);
    expect(Math.abs(lineY - (a[1] - AIM - chart.y))).toBeLessThanOrEqual(1);
    await touch(app, 'touchend', a);
    await expect(line).toBeHidden();
    await swipe(app, [b[0] + 15, b[1] + 15], b);

    await expect.poll(async () => (await savedDrawings(app)).filter((d) => d.type === 'trend').length).toBe(1);
    const trend = (await savedDrawings(app)).find((d) => d.type === 'trend')!;
    // Its ends are where the tool aimed, above the finger: the prices a mouse gets there.
    expect(trend.p1!.price).toBeCloseTo(await priceAt(app, a[0], a[1] - AIM), 6);
    expect(trend.p2!.price).toBeCloseTo(await priceAt(app, b[0], b[1] - AIM), 6);
    await expect(app.locator('#mobileTools .m-tool.on')).toHaveCount(0);

    // Undo from the floating actions takes the line away.
    await pickTool(app, 'Brushes', 'brush');
    await touch(app, 'touchstart', [area.x + 100, area.y + 360]);
    for (let i = 1; i <= 12; i++) await touch(app, 'touchmove', [area.x + 100 + i * 14, area.y + 360 + 40 * Math.sin((i / 12) * Math.PI)]);
    await touch(app, 'touchend', [area.x + 268, area.y + 360]);
    await expect.poll(async () => (await savedDrawings(app)).filter((d) => d.type === 'brush').length).toBe(1);
    const stroke = (await savedDrawings(app)).find((d) => d.type === 'brush')!;
    expect(stroke.points!.length).toBeGreaterThan(2);
    await app.locator('#mobileToolActions .m-undo').tap();
    await expect.poll(async () => (await savedDrawings(app)).filter((d) => d.type === 'brush').length).toBe(0);

    // The magnet from there too; Draw again closes the tray and puts the cursor back.
    await app.locator('#mobileToolActions .m-magnet').tap();
    await expect(app.locator('#mobileToolActions .m-magnet')).toHaveAttribute('aria-pressed', 'true');
    await pickTool(app, 'Lines', 'hline');
    await tab(app, 'draw').tap();
    await expect(app.locator('#mobileTools')).toBeHidden();
    expect((await chartBox(app)).height).toBeCloseTo(before.height, 0);
    await pickTool(app, 'Lines', 'trend');
    await expect(app.locator('#mobileTools .m-tool.on')).toHaveAttribute('data-tool', 'trend');
  });

  test('the magnet, undo and redo pill moves where a finger drags it and stays there; a tap still works its buttons', async ({ app }) => {
    await tab(app, 'draw').tap();
    const pill = app.locator('#mobileToolActions');
    const magnet = pill.locator('.m-magnet');
    await expect(pill).toBeVisible();
    const was = await magnet.evaluate((el) => el.classList.contains('on'));
    const before = (await pill.boundingBox())!;
    // Pressed on the magnet itself and carried 150 px left, 200 px down.
    const from = { x: before.x + 35, y: before.y + before.height / 2 };
    await app.mouse.move(from.x, from.y);
    await app.mouse.down();
    for (let i = 1; i <= 8; i++) await app.mouse.move(from.x - (150 * i) / 8, from.y + (200 * i) / 8);
    await app.mouse.up();
    await app.waitForTimeout(300); // lifted while carried: settles back to its size
    const after = (await pill.boundingBox())!;
    expect(after.x).toBeCloseTo(before.x - 150, -1);
    expect(after.y).toBeCloseTo(before.y + 200, -1);
    // The drag was no tap: the magnet is as it was.
    expect(await magnet.evaluate((el) => el.classList.contains('on'))).toBe(was);
    await magnet.tap();
    expect(await magnet.evaluate((el) => el.classList.contains('on'))).toBe(!was);

    // Dragged far off: it stays over the chart, below the header and above the tray.
    const at = (await pill.boundingBox())!;
    await app.mouse.move(at.x + 17, at.y + 10);
    await app.mouse.down();
    for (let i = 1; i <= 8; i++) await app.mouse.move(at.x + 17 - 60 * i, at.y + 10 + 120 * i);
    await app.mouse.up();
    await app.waitForTimeout(300);
    const low = (await pill.boundingBox())!;
    expect(low.x).toBeGreaterThanOrEqual(0);
    expect(low.y + low.height).toBeLessThanOrEqual((await app.locator('#mobileTools').boundingBox())!.y);

    // Kept across a reload.
    await app.reload();
    await tab(app, 'draw').tap();
    await expect.poll(async () => Math.round((await pill.boundingBox())!.x)).toBe(Math.round(low.x));
  });

  test('a tap selects a line within a finger’s reach; a finger on a selected handle moves it by its own distance; a tap elsewhere lets go', async ({ app }) => {
    await pickTool(app, 'Lines', 'trend');
    const area = await plotArea(app);
    const a: [number, number] = [area.x + 80, area.y + 300 + AIM];
    const b: [number, number] = [area.x + 280, area.y + 160 + AIM];
    await fingerTap(app, a);
    await fingerTap(app, b);
    await expect.poll(async () => (await savedDrawings(app)).length).toBe(1);
    const trendEnd = (await savedDrawings(app))[0].p2!.price;
    // Placed at the aim: the line runs from a to b, AIM above the taps.
    const end: [number, number] = [b[0], b[1] - AIM];
    await expect(app.locator('#styleBar')).toBeVisible(); // selected as it was made
    await fingerTap(app, [area.x + 20, area.y + 120]);
    await expect(app.locator('#styleBar')).toBeHidden();

    // A tap 12 px off the line still picks it.
    const mid: [number, number] = [(a[0] + end[0]) / 2, (a[1] - AIM + end[1]) / 2 + 12];
    await fingerTap(app, mid);
    await expect(app.locator('#styleBar')).toBeVisible();

    // A finger 10 px beside the second handle takes it; the handle keeps that 10 px to the finger.
    const from: [number, number] = [end[0] + 10, end[1] + 6];
    await swipe(app, from, [from[0] - 60, from[1] + 40]);
    await expect.poll(async () => (await savedDrawings(app)).find((d) => d.type === 'trend')!.p2!.price).not.toBe(trendEnd);
    const moved = (await savedDrawings(app)).find((d) => d.type === 'trend')!.p2!.price;
    const want = await priceAt(app, end[0] - 60, end[1] + 40);
    // Within 2 px of where the handle went by the finger's distance (not under the finger, 6 px lower).
    const perPixel = Math.abs((await priceAt(app, end[0] - 60, end[1] + 50)) - want) / 10;
    expect(Math.abs(moved - want)).toBeLessThan(2 * perPixel);
  });

  test('a long press puts the dashed crosshair lines under the finger; a drag moves them, a tap takes them away; “+” opens the chart’s menu', async ({ app }) => {
    const area = await plotArea(app);
    const chart = await chartBox(app);
    const lineH = app.locator('.chart-panel.active .crosshair-line.horizontal');
    const lineV = app.locator('.chart-panel.active .crosshair-line.vertical');
    const at = (el: typeof lineH, side: 'top' | 'left') => el.evaluate((e, s) => e.getBoundingClientRect()[s as 'top' | 'left'] + 0.5, side);
    const legendBefore = await app.locator('.chart-panel.active .legend').textContent();
    const p: [number, number] = [area.x + 120, area.y + 260];
    // A short tap shows nothing.
    await fingerTap(app, p);
    await app.waitForTimeout(350);
    await expect(lineH).toBeHidden();
    // Held: the lines right under the finger (not above it, as a drawing tool aims).
    await touch(app, 'touchstart', p);
    await app.waitForTimeout(400);
    await expect(lineH).toBeVisible();
    expect(Math.abs((await at(lineH, 'top')) - p[1])).toBeLessThanOrEqual(1.5);
    // The vertical line on the bar under the finger: within half a bar.
    expect(Math.abs((await at(lineV, 'left')) - p[0])).toBeLessThanOrEqual(6);
    // The legend shows that bar; the "+" sits beside the price scale at the line.
    await expect(app.locator('.chart-panel.active .legend')).not.toHaveText(legendBefore!);
    const plus = app.locator('.chart-panel.active .touch-plus');
    await expect(plus).toBeVisible();
    const pb = (await plus.boundingBox())!;
    expect(Math.abs(pb.y + pb.height / 2 - p[1])).toBeLessThanOrEqual(1.5);
    expect(pb.x + pb.width).toBeGreaterThan(chart.x + chart.width - 120);
    // Dragged, they follow; lifted, they stay.
    for (let i = 1; i <= 5; i++) await touch(app, 'touchmove', [p[0] - i * 8, p[1] + i * 12]);
    await touch(app, 'touchend', [p[0] - 40, p[1] + 60]);
    await app.waitForTimeout(100);
    await expect(lineH).toBeVisible();
    expect(Math.abs((await at(lineH, 'top')) - (p[1] + 60))).toBeLessThanOrEqual(1.5);
    // "+": the chart's menu, an alert at that price first.
    await plus.tap();
    const first = app.locator('.context-menu .context-item').first();
    await expect(first).toHaveText(/^Add alert at \d/);
    await first.tap();
    await expect(tab(app, 'alerts').locator('.m-badge')).toHaveText('1');
    // One tap takes the lines away, and does nothing else.
    await fingerTap(app, [area.x + 60, area.y + 140]);
    await expect(lineH).toBeHidden();
    await expect(plus).toBeHidden();
    await expect(app.locator('#styleBar')).toBeHidden();
  });

  test('a selected drawing’s style bar fits a phone: color, width, line style, delete and ⋯ with the drawing’s menu', async ({ app }) => {
    await pickTool(app, 'Lines', 'trend');
    const area = await plotArea(app);
    await fingerTap(app, [area.x + 80, area.y + 300 + AIM]);
    await fingerTap(app, [area.x + 260, area.y + 180 + AIM]);
    const bar = app.locator('#styleBar');
    await expect(bar).toBeVisible();
    // Short: no sideways scrolling, well inside the screen.
    expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    expect((await bar.boundingBox())!.width).toBeLessThan(393 - 32);
    const shown = await bar.locator('button').evaluateAll((els) => els.filter((el) => (el as HTMLElement).offsetParent !== null).length);
    expect(shown).toBeLessThanOrEqual(6);
    await expect(bar.locator('.sb-pick')).toHaveCount(2);

    // Width and line style: one button each, a menu of choices.
    await bar.locator('.sb-pick').first().tap();
    await app.locator('.context-menu .context-item', { hasText: '3px' }).tap();
    await expect.poll(async () => (await savedDrawings(app)).find((d) => d.type === 'trend') as unknown as { width?: number }).toMatchObject({ width: 3 });
    await bar.locator('.sb-pick').nth(1).tap();
    await app.locator('.context-menu .context-item', { hasText: 'Dashed' }).tap();
    await expect.poll(async () => (await savedDrawings(app)).find((d) => d.type === 'trend') as unknown as { lineStyle?: string }).toMatchObject({ lineStyle: 'dashed' });

    // ⋯: the drawing's own menu (a finger has no right-click), the rest of the bar first.
    await bar.locator('.sb-more').tap();
    const menu = app.locator('.context-menu');
    await expect(menu.locator('.context-item').first()).toHaveText('All style options');
    await expect(menu).toContainText('Duplicate');
    await expect(menu).toContainText('Bring to front');
    await menu.locator('.context-item', { hasText: 'Duplicate' }).tap();
    await expect.poll(async () => (await savedDrawings(app)).filter((d) => d.type === 'trend').length).toBe(2);
    await bar.locator('.sb-more').tap();
    await menu.locator('.context-item', { hasText: 'All style options' }).tap();
    await expect(bar).toHaveClass(/\bexpanded\b/);
    await expect(bar.locator('.sb-pick').first()).toBeHidden();
    await expect(bar.locator('.sb-more')).toBeVisible();
  });

  test('bar replay: Replay says to tap a bar; the shell’s own controls play it, change its speed and leave it', async ({ app }) => {
    await tab(app, 'replay').tap();
    await expect(tab(app, 'replay')).toHaveClass(/\bon\b/);
    const bar = app.locator('#mobileReplay');
    await expect(bar).toHaveText(/Tap the bar to start from/);
    const area = await plotArea(app);
    await app.locator('.chart-panel.active .chart').tap({ position: { x: area.width * 0.4, y: area.height * 0.5 } });
    await expect(bar.locator('.m-replay-clock b')).toHaveText(/\d{4}/);
    // The desktop's floating bar stays away.
    await expect(app.locator('#replayBar')).toBeHidden();
    const clock = await bar.locator('.m-replay-clock b').textContent();
    await bar.locator('.m-replay-step').tap();
    await expect(bar.locator('.m-replay-clock b')).not.toHaveText(clock!);

    await bar.locator('.m-replay-speed').tap();
    await app.locator('.context-menu.grid-menu').getByText('3×', { exact: true }).tap();
    await expect(bar.locator('.m-replay-speed')).toHaveText('3×');
    await bar.locator('.m-replay-play').tap();
    await expect(bar.locator('.m-replay-play')).toHaveAttribute('aria-label', 'Pause');
    await bar.locator('.m-replay-play').tap();
    await expect(bar.locator('.m-replay-play')).toHaveAttribute('aria-label', 'Play');

    await bar.locator('.m-replay-exit').tap();
    await expect(bar).toBeHidden();
    await expect(tab(app, 'replay')).not.toHaveClass(/\bon\b/);
  });
});

/** Where the lines a finger can drag are (alert, stop, target), from the chart's top: the heights where a mouse turns to ns-resize. */
async function dragLineYs(app: Page): Promise<number[]> {
  return app.evaluate(() => {
    const chart = document.querySelector<HTMLElement>('.chart-panel.active .chart')!;
    const r = chart.getBoundingClientRect();
    const found: number[] = [];
    for (let y = 2; y < r.height - 30; y++) {
      chart.style.cursor = '';
      chart.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: r.left + r.width / 3, clientY: r.top + y }));
      if (chart.style.cursor === 'ns-resize' && (found.length === 0 || y - found[found.length - 1] > 12)) found.push(y + 5);
    }
    return found;
  });
}

/** Starts a replay from a bar in the chart's middle. */
async function startReplay(app: Page): Promise<void> {
  await tab(app, 'replay').tap();
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').tap({ position: { x: area.width * 0.4, y: area.height * 0.5 } });
  await expect(app.locator('#mobileReplay .m-replay-clock b')).toHaveText(/\d{4}/);
}

test.describe('on a phone, round four', () => {
  test.use(PHONE);

  test('the bars are solid: a blue line under the tray, the header or the tab bar does not glow through', async ({ app }) => {
    await tab(app, 'draw').tap();
    for (const id of ['#mobileTools', '#mobileHeader', '#mobileTabs', '#mobileToolActions']) {
      const look = await app.locator(id).evaluate((el) => {
        const style = getComputedStyle(el);
        return { filter: style.backdropFilter || style.getPropertyValue('-webkit-backdrop-filter'), bg: style.backgroundColor };
      });
      expect(look.filter, id).toMatch(/^(none|)$/);
      // An opaque fill: rgb(…), not rgba(…, 0.68).
      expect(look.bg, id).toMatch(/^rgb\(/);
    }
    // The cards (menus, sheets) stay frosted, without the saturation that turned blue into a glow.
    await tab(app, 'more').tap();
    const filter = await app.locator('.m-sheet').evaluate((el) => getComputedStyle(el).backdropFilter || getComputedStyle(el).getPropertyValue('-webkit-backdrop-filter'));
    expect(filter).toContain('blur');
    expect(filter).not.toContain('saturate');
  });

  test('in a replay Draw’s tray sits above its controls; no “Replay” pill over the chart; the order ticket keeps below the header and the legend', async ({ app }) => {
    await startReplay(app);
    await expect(app.locator('#status')).toBeHidden();
    await tab(app, 'draw').tap();
    const tray = (await app.locator('#mobileTools').boundingBox())!;
    const replay = (await app.locator('#mobileReplay').boundingBox())!;
    expect(tray.y + tray.height).toBeLessThanOrEqual(replay.y + 1);
    // Its tools take taps.
    const trend = (await app.locator('#mobileTools .m-tool[data-tool="trend"]').boundingBox())!;
    expect(await app.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.m-tool')?.getAttribute('data-tool'), [trend.x + trend.width / 2, trend.y + trend.height / 2])).toBe('trend');
    // The ticket: below the header and the legend, left of the magnet pill.
    const ticket = (await app.locator('#orderTicket').boundingBox())!;
    const header = (await app.locator('#mobileHeader').boundingBox())!;
    const legend = (await app.locator('.chart-panel.active .legend').boundingBox())!;
    const pill = (await app.locator('#mobileToolActions').boundingBox())!;
    expect(ticket.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(ticket.y).toBeGreaterThanOrEqual(legend.y + legend.height);
    expect(ticket.x + ticket.width).toBeLessThan(pill.x);
  });

  test('a drawing tool picked while the long press’s crosshair shows takes it away, “+” too', async ({ app }) => {
    const area = await plotArea(app);
    const p: [number, number] = [area.x + 120, area.y + 260];
    await touch(app, 'touchstart', p);
    await app.waitForTimeout(400);
    await touch(app, 'touchend', p);
    const plus = app.locator('.chart-panel.active .touch-plus');
    await expect(plus).toBeVisible();
    await pickTool(app, 'Lines', 'trend');
    await expect(plus).toBeHidden();
    await expect(app.locator('.chart-panel.active .crosshair-line.horizontal')).toBeHidden();
    // It draws as ever.
    await fingerTap(app, [area.x + 60, area.y + 300 + AIM]);
    await fingerTap(app, [area.x + 200, area.y + 200 + AIM]);
    await expect.poll(async () => (await savedDrawings(app)).filter((d) => d.type === 'trend').length).toBe(1);
    await expect(plus).toBeHidden();
  });

  test('the legend is short (the close and the change) on one line; a tap shows the open, high, low and close, kept after a reload', async ({ app, market }) => {
    const legend = app.locator('.chart-panel.active .legend');
    await expect(legend).toHaveText(/^BTCUSDT · 1H\d[\d.]* [+−]\d+\.\d\d%$/);
    const one = async () => {
      const box = (await legend.boundingBox())!;
      const lineH = await legend.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight) || 20);
      return box.height <= lineH * 1.5;
    };
    expect(await one()).toBe(true);
    await legend.tap();
    await expect(legend).toContainText(/O \d.*H \d.*L \d.*C \d/);
    await app.reload();
    await market.waitForStream('BTCUSDT', '1h');
    await expect(legend).toContainText(/O \d.*H \d.*L \d.*C \d/);
    await legend.tap();
    await expect(legend).toHaveText(/^BTCUSDT · 1H\d[\d.]* [+−]\d+\.\d\d%$/);

    // Four charts: every legend on one line, clear of its price scale.
    await tab(app, 'more').tap();
    await app.locator('.m-tile[data-tile="layout"]').tap();
    await app.locator('.context-menu .context-item', { hasText: 'Four charts' }).tap();
    const panels = app.locator('.chart-panel:not(.hidden)');
    await expect(panels).toHaveCount(4);
    for (const panel of await panels.all()) {
      const l = (await panel.locator('.legend').boundingBox())!;
      const box = (await panel.boundingBox())!;
      expect(l.height).toBeLessThan(28);
      expect(l.x + l.width).toBeLessThan(box.x + box.width - 50);
    }
  });

  test('a finger drags an alert line by pressing near it; the chart stays still', async ({ app }) => {
    const area = await plotArea(app);
    const p: [number, number] = [area.x + 120, area.y + 260];
    await touch(app, 'touchstart', p);
    await app.waitForTimeout(400);
    await touch(app, 'touchend', p);
    await app.locator('.chart-panel.active .touch-plus').tap();
    await app.locator('.context-menu .context-item').first().tap();
    await fingerTap(app, [area.x + 60, area.y + 120]);
    const alerts = () => app.evaluate(() => JSON.parse(localStorage.getItem('chartdesk:alerts') ?? '[]') as { price: number }[]);
    await expect.poll(async () => (await alerts()).length).toBe(1);
    const before = (await alerts())[0].price;
    const chartTop = (await chartBox(app)).y;
    const [lineY] = await dragLineYs(app);
    expect(Math.abs(chartTop + lineY - p[1])).toBeLessThanOrEqual(6);
    const range = await app.evaluate(() => document.querySelector('.chart-panel.active .chart')!.getBoundingClientRect().width);
    // Pressed a little below the line (a finger's reach), moved down.
    await swipe(app, [area.x + 150, p[1] + 10], [area.x + 150, p[1] + 90], 8);
    await expect.poll(async () => (await alerts())[0].price).toBeLessThan(before);
    const [after] = await dragLineYs(app);
    // The line went down by the finger's own distance.
    expect(Math.abs(after - lineY - 80)).toBeLessThanOrEqual(8);
    expect(range).toBeGreaterThan(0);
  });

  test('in a replay a finger drags a trade’s stop line', async ({ app }) => {
    await startReplay(app);
    const ticket = app.locator('#orderTicket');
    await ticket.tap();
    await expect(ticket.locator('.ot-buy')).toBeVisible();
    const price = await app.evaluate(() => Number(document.querySelector('#mobileHeader .m-symbol small')!.textContent!.split(' ')[0]));
    await ticket.locator('input[data-field="sl"]').fill((price - 500).toFixed(2));
    await ticket.locator('input[data-field="tp"]').fill((price + 500).toFixed(2));
    await ticket.locator('.ot-buy').tap();
    await ticket.locator('.ot-fold').tap();
    const area = await plotArea(app);
    const chartTop = (await chartBox(app)).y;
    await expect.poll(async () => (await dragLineYs(app)).length).toBe(2);
    const [tpY, slY] = await dragLineYs(app);
    expect(slY).toBeGreaterThan(tpY);
    await swipe(app, [area.x + 150, chartTop + slY + 10], [area.x + 150, chartTop + slY - 30], 8);
    // The stop moved up with the finger; the target stayed (the chart itself did not move).
    await expect.poll(async () => (await dragLineYs(app))[1]).toBeLessThan(slY - 25);
    expect(Math.abs((await dragLineYs(app))[0] - tpY)).toBeLessThanOrEqual(2);
  });

  test('every tool’s whole name shows in the tray', async ({ app }) => {
    await tab(app, 'draw').tap();
    const chips = app.locator('#mobileTools .m-chip');
    for (let i = 0; i < (await chips.count()); i++) {
      await chips.nth(i).tap();
      const cut = await app.locator('#mobileTools .m-tool span').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent));
      expect(cut).toEqual([]);
    }
  });

  test('the header’s quick timeframes: one tap each; one picked from all of them joins them, kept after a reload', async ({ app, market }) => {
    const quick = app.locator('#mobileHeader .m-tf');
    await app.locator('#mobileHeader .m-tf[data-tf="15m"]').tap();
    await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT · 15m');
    await expect(app.locator('#mobileHeader .m-tf.on')).toHaveText('15m');
    await app.locator('#mobileHeader .m-timeframe').tap();
    await app.locator('.context-menu.grid-menu').getByText('1D', { exact: true }).tap();
    await expect(quick).toHaveText(['15m', '1H', '1D']);
    await expect(app.locator('#mobileHeader .m-tf.on')).toHaveText('1D');
    await app.reload();
    await market.waitForStream('BTCUSDT', '1d');
    await expect(quick).toHaveText(['15m', '1H', '1D']);
  });

  test('the page can be added to the home screen: a manifest with our icons', async ({ app }) => {
    const manifest = await app.evaluate(async () => {
      const href = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href;
      const m = (await (await fetch(href)).json()) as { display: string; start_url: string; icons: { src: string; sizes: string; purpose: string }[] };
      const icons = await Promise.all(m.icons.map(async (i) => {
        const r = await fetch(new URL(i.src, href));
        const img = await createImageBitmap(await r.blob());
        return { sizes: i.sizes, purpose: i.purpose, type: r.headers.get('content-type'), size: `${img.width}x${img.height}` };
      }));
      return { display: m.display, start: m.start_url, icons };
    });
    expect(manifest.display).toBe('standalone');
    expect(manifest.start).toBe('./');
    for (const icon of manifest.icons) {
      expect(icon.type).toBe('image/png');
      expect(icon.size).toBe(icon.sizes);
    }
    expect(manifest.icons.map((i) => i.purpose).sort()).toEqual(['any', 'any', 'maskable']);
    await expect(app.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  });
});

test.describe('on a phone in Turkish', () => {
  test.use({ ...PHONE, locale: 'tr-TR' });

  test('every tool’s whole name shows in the tray (Turkish names are longer)', async ({ app }) => {
    await tab(app, 'draw').tap();
    const chips = app.locator('#mobileTools .m-chip');
    for (let i = 0; i < (await chips.count()); i++) {
      await chips.nth(i).tap();
      const cut = await app.locator('#mobileTools .m-tool span').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent));
      expect(cut).toEqual([]);
    }
  });
});

test.describe('on a phone, the tab bar', () => {
  test.use(PHONE);

  test('is a capsule floating on the chart’s color, clear of the screen’s sides and bottom; the chart’s time scale ends above it; Draw’s tray is a card over it', async ({ app }) => {
    const capsule = (await app.locator('#mobileTabs .m-capsule').boundingBox())!;
    const strip = (await app.locator('#mobileTabs').boundingBox())!;
    expect(capsule.x).toBeGreaterThanOrEqual(12);
    expect(393 - (capsule.x + capsule.width)).toBeGreaterThanOrEqual(12);
    expect(852 - (capsule.y + capsule.height)).toBeGreaterThanOrEqual(10);
    expect(await app.locator('#mobileTabs .m-capsule').evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(capsule.height / 2 - 1);
    // Around it the chart's own background, not a bar of its own.
    const colors = await app.evaluate(() => [getComputedStyle(document.getElementById('mobileTabs')!).backgroundColor, getComputedStyle(document.body).getPropertyValue('--chart-bg').trim()]);
    expect(colors[0]).toBe(await app.evaluate((c) => {
      const probe = document.createElement('i');
      probe.style.color = c;
      document.body.append(probe);
      const rgb = getComputedStyle(probe).color;
      probe.remove();
      return rgb;
    }, colors[1]));
    const chart = await chartBox(app);
    expect(chart.y + chart.height).toBeLessThanOrEqual(strip.y + 1);
    // The tabs take taps, the one on has the fill under it.
    await tab(app, 'draw').tap();
    const tray = (await app.locator('#mobileTools').boundingBox())!;
    expect(tray.x).toBeGreaterThanOrEqual(8);
    expect(393 - (tray.x + tray.width)).toBeGreaterThanOrEqual(8);
    expect(await app.locator('#mobileTools').evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThan(10);
    const thumb = (await app.locator('#mobileTabs .m-tab-thumb').boundingBox())!;
    const draw = (await tab(app, 'draw').boundingBox())!;
    expect(Math.abs(thumb.x - draw.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(thumb.width - draw.width)).toBeLessThanOrEqual(1);
    await tab(app, 'draw').tap();
    await expect(app.locator('#mobileTabs .m-tab-thumb')).toHaveClass(/\boff\b/);
  });
});

test.describe('on a phone’s first visit', () => {
  test.use({ ...PHONE, welcome: true });

  test('opens on Markets: a line of tips and three charts to start from; it does not open by itself again', async ({ app }) => {
    const sheet = app.locator('.m-sheet.m-markets-sheet');
    await expect(sheet).toBeVisible();
    await expect(tab(app, 'markets')).toHaveClass(/\bon\b/);
    await expect(sheet.locator('.m-mk-tips')).toContainText('New here?');
    await expect(sheet.locator('.m-mk-left h3')).toHaveText('Start with');
    await expect(sheet.locator('.m-mk-card')).toHaveText([/BTCUSDT\s*15m.*Killzones/, /XAUUSD\s*15m.*Killzones/, /NAS100\s*15m.*Killzones/]);
    await expect(app.locator('.m-sheet.m-welcome-sheet')).toHaveCount(0);
    await sheet.locator('.m-mk-card[data-symbol="BTCUSDT"]').tap();
    await expect(sheet).toBeHidden();
    await expect(app.locator('#mobileHeader .m-tf.on')).toHaveText('15m');
    await expect(app.locator('.chart-panel.active .indicator-row')).toContainText(['Killzones']);
    await app.reload();
    await expect(app.locator('#mobileHeader .m-tf.on')).toHaveText('15m');
    await app.waitForTimeout(500);
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    // Opened again by hand: where you left off.
    await tab(app, 'markets').tap();
    await expect(sheet.locator('.m-mk-tips')).toHaveCount(0);
    await expect(sheet.locator('.m-mk-left h3')).toHaveText('Where you left off');
  });

  test('Markets’ tips open the welcome card: the gestures, the home screen, a market to start from; not shown again', async ({ app }) => {
    // A made-up Hyperliquid (gold's bars).
    await app.route('https://api.hyperliquid.xyz/info', async (route) => {
      const body = route.request().postDataJSON() as { type: string; req?: { startTime: number; endTime: number } };
      if (body.type !== 'candleSnapshot') return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
      const end = Math.floor(Date.now() / 900_000) * 900_000;
      const bars = Array.from({ length: 200 }, (_, i) => {
        const t = end - (199 - i) * 900_000;
        const c = 2650 + Math.sin(i / 9) * 12;
        return { t, T: t + 899_999, s: 'xyz:GOLD', i: '15m', o: String(c - 1), c: String(c), h: String(c + 3), l: String(c - 3), v: '10', n: 5 };
      });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(bars) });
    });
    await app.locator('.m-markets-sheet .m-mk-tips-more').tap();
    const card = app.locator('.m-sheet.m-welcome-sheet');
    await expect(card).toBeVisible();
    await expect(app.locator('.m-markets-sheet')).toHaveCount(0);
    await expect(card.locator('h2')).toHaveText('Welcome to ChartDesk');
    await expect(card.locator('.m-welcome-tips b')).toHaveText(['Press and hold', 'Draw', 'Replay', 'Add to Home Screen']);
    await expectCard(app, '.m-sheet.m-welcome-sheet');
    // A small card with room inside (maintainer, 2026-12-28: it filled its card edge to edge).
    const box = (await card.boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(344);
    expect(box.height).toBeLessThan(600);
    for (const part of ['.m-welcome-tips', '.m-welcome-charts', '.m-welcome-go']) {
      const b = (await card.locator(part).boundingBox())!;
      expect(b.x - box.x).toBeGreaterThanOrEqual(20);
      expect(box.x + box.width - (b.x + b.width)).toBeGreaterThanOrEqual(20);
    }
    await card.locator('.m-welcome-chart[data-chart="gold"]').tap();
    await expect(card.locator('.m-welcome-chart[data-chart="gold"]')).toHaveAttribute('aria-checked', 'true');
    await card.locator('.m-welcome-go').tap();
    await expect(card).toBeHidden();
    await expect(app.locator('#mobileHeader .m-symbol')).toContainText('XAUUSD');
    await expect(app.locator('#mobileHeader .m-tf.on')).toHaveText('15m');
    await expect(app.locator('.chart-panel.active .indicator-row')).toContainText(['Killzones']);
    await app.reload();
    await expect(app.locator('#mobileHeader .m-symbol')).toContainText('XAUUSD');
    await app.waitForTimeout(500);
    await expect(card).toHaveCount(0);
  });
});

/** Android's Chrome (a Pixel 7: its screen, user agent and touch): the shell and a finger work there as on an iPhone. */
test.describe('on an Android phone', () => {
  test.use({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' });

  test('the shell, a finger drawing a line, the long press and a sheet', async ({ app }) => {
    await expect(app.locator('#mobileHeader')).toBeVisible();
    await pickTool(app, 'Lines', 'trend');
    const area = await plotArea(app);
    await fingerTap(app, [area.x + 80, area.y + 300 + AIM]);
    await fingerTap(app, [area.x + 260, area.y + 180 + AIM]);
    await expect.poll(async () => (await savedDrawings(app)).filter((d) => d.type === 'trend').length).toBe(1);
    await tab(app, 'draw').tap();
    // Away from the selected line (a press near it takes hold of the line).
    const p: [number, number] = [area.x + 120, area.y + 420];
    await touch(app, 'touchstart', p);
    await app.waitForTimeout(400);
    await touch(app, 'touchend', p);
    await expect(app.locator('.chart-panel.active .touch-plus')).toBeVisible();
    await tab(app, 'alerts').tap();
    await expect(app.locator('.m-sheet.dock')).toBeVisible();
    expect(await app.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth])).toEqual([412, 412]);
  });
});

test.describe('on a phone held sideways', () => {
  test.use(PHONE_SIDEWAYS);

  test('the shell stays, slimmer: the tabs are icons only and the chart keeps most of the height', async ({ app }) => {
    await expect(app.locator('#mobileHeader')).toBeVisible();
    await expect(app.locator('#mobileTabs .m-tab-label').first()).toBeHidden();
    // The capsule 44 px high, with a few px of the chart's color above and below it.
    expect((await app.locator('#mobileTabs .m-capsule').boundingBox())!.height).toBeLessThanOrEqual(44);
    expect((await app.locator('#mobileTabs').boundingBox())!.height).toBeLessThanOrEqual(52);
    expect((await chartBox(app)).height).toBeGreaterThan(290);
    // Drawing: the magnet, undo and redo go to the tool row's end, off the short chart.
    await tab(app, 'draw').tap();
    const actions = (await app.locator('#mobileToolActions').boundingBox())!;
    const tray = (await app.locator('#mobileTools').boundingBox())!;
    expect(actions.y).toBeGreaterThanOrEqual(tray.y);
    expect(actions.y + actions.height).toBeLessThanOrEqual(tray.y + tray.height);
    await app.locator('#mobileToolActions .m-magnet').tap();
    await expect(app.locator('#mobileToolActions .m-magnet')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('on a tablet', () => {
  test.use(TABLET_UPRIGHT);

  test('Markets is a panel at the right, between the header and the tab bar, the chart beside it undimmed', async ({ app }) => {
    await tab(app, 'markets').tap();
    const panel = app.locator('.m-sheet.m-markets-sheet');
    await expect(panel.locator('.m-mk-watch .m-mk-row').first()).toBeVisible();
    const box = (await panel.boundingBox())!;
    const header = (await app.locator('#mobileHeader').boundingBox())!;
    const bar = (await app.locator('#mobileTabs').boundingBox())!;
    expect(834 - box.x - box.width).toBeLessThanOrEqual(16);
    expect(box.x).toBeGreaterThan(834 * 0.4);
    expect(box.y).toBeGreaterThan(header.y + header.height);
    expect(box.y - (header.y + header.height)).toBeLessThan(30);
    expect(bar.y - (box.y + box.height)).toBeGreaterThanOrEqual(6);
    expect(bar.y - (box.y + box.height)).toBeLessThan(20);
    expect(await app.evaluate(() => getComputedStyle(document.querySelector('.press-layer.m-shade.dock.dim')!, '::after').content)).toBe('none');
  });

  test('turned sideways it keeps one layout: the tool rail, the header and the tab bar stay where they were; and back', async ({ app }) => {
    // Maintainer, 2026-12-28 (of three looks, A): until then sideways was the desktop layout by finger.
    const expectLayout = async () => {
      const { width, height } = app.viewportSize()!;
      await expect(app.locator('#top')).toBeHidden();
      await expect(tab(app, 'draw')).toBeHidden();
      const header = (await app.locator('#mobileHeader').boundingBox())!;
      const rail = (await app.locator('#sidebar').boundingBox())!;
      const capsule = (await app.locator('#mobileTabs .m-capsule').boundingBox())!;
      expect(header.y).toBeLessThanOrEqual(1);
      expect(header.width).toBeGreaterThanOrEqual(width - 1);
      expect(rail.x).toBeLessThanOrEqual(1);
      expect(rail.width).toBeLessThan(80);
      expect(rail.y + rail.height).toBeLessThanOrEqual(capsule.y);
      expect(Math.abs(capsule.x - (width - capsule.x - capsule.width))).toBeLessThanOrEqual(2);
      expect(height - capsule.y - capsule.height).toBeLessThanOrEqual(20);
      expect(await app.locator('#mobileHeader .m-history .m-undo').isVisible()).toBe(true);
    };
    await expectLayout();
    // A tool picked on the rail stays picked through the turn.
    await app.locator('#sidebar .tool-group:not(.single)').first().locator('button.tool').tap();
    await app.locator('.context-menu').getByText('Ray', { exact: true }).tap();
    await expect(app.locator('#sidebar .tool.active')).toHaveCount(1);
    await app.setViewportSize(TABLET.viewport);
    await expectLayout();
    await expect(app.locator('#sidebar .tool.active')).toHaveCount(1);
    await app.setViewportSize(TABLET_UPRIGHT.viewport);
    await expectLayout();
  });
});

// One scale on every screen (maintainer, 2026-12-28: "whatever the device, the app as a whole one
// standard"; of three looks, C): a tablet draws the phone's parts a size class larger and lays its
// cards out as a tablet's: popovers by their button, form sheets in the middle, a panel at the right.
const W = TABLET_UPRIGHT.viewport.width;
const H = TABLET_UPRIGHT.viewport.height;

test.describe('on a tablet held upright, one scale', () => {
  test.use(TABLET_UPRIGHT);

  test('the header, the tab bar and the tool rail are a size class larger than a phone’s', async ({ app }) => {
    // A phone's: header 52 px, capsule 58 px, symbol 15 px text (mobile.css).
    expect((await app.locator('#mobileHeader').boundingBox())!.height).toBeGreaterThanOrEqual(52 * 1.15);
    expect((await app.locator('#mobileTabs .m-capsule').boundingBox())!.height).toBeGreaterThanOrEqual(58 * 1.15);
    expect((await app.locator('#mobileHeader .m-symbol-text b').boundingBox())!.height).toBeGreaterThanOrEqual(15 * 1.15);
    // The chart keeps its own size: it is not zoomed, and its legend starts under the header.
    expect(await app.locator('.chart-panel.active .chart').evaluate((el) => getComputedStyle(el).zoom)).toBe('1');
    expect((await app.locator('.chart-panel.active .legend').boundingBox())!.y).toBeGreaterThanOrEqual((await app.locator('#mobileHeader').boundingBox())!.height);
    // The drawing tools: a rail at the left (no Draw tab, no tray), a finger's buttons; a tap on a
    // group opens its tools beside it, a tool picked there is on and stays on while a sheet opens.
    await expect(tab(app, 'draw')).toBeHidden();
    const group = app.locator('#sidebar .tool-group:not(.single)').first();
    const button = (await group.locator('button.tool').boundingBox())!;
    expect(button.height).toBeGreaterThanOrEqual(44);
    expect(button.width).toBeGreaterThanOrEqual(44);
    await group.locator('button.tool').tap();
    const menu = app.locator('.context-menu');
    const box = (await menu.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(button.x + button.width);
    expect(Math.abs(box.y - button.y)).toBeLessThanOrEqual(12);
    expect((await menu.locator('.context-item').first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await menu.locator('.context-item', { hasText: 'Horizontal line' }).tap();
    await expect(menu).toHaveCount(0);
    await expect(group).toHaveClass(/\btool-group\b/);
    await expect(group.locator('button.tool.active')).toHaveCount(1);
    await expect(app.locator('#mobileTools')).toBeHidden();
    await tab(app, 'alerts').tap();
    await expect(app.locator('.m-sheet.dock')).toBeVisible();
    await expect(group.locator('button.tool.active')).toHaveCount(1);
    // A second tap on the group, its menu open, only closes it.
    await app.locator('.m-sheet .m-sheet-close').tap();
    await group.locator('button.tool').tap();
    await expect(menu).toBeVisible();
    await app.touchscreen.tap(button.x + button.width / 2, button.y + button.height / 2);
    await expect(menu).toHaveCount(0);
    await app.waitForTimeout(500);
    await expect(menu).toHaveCount(0);
  });

  test('a menu is a popover by its button, whose items a finger picks', async ({ app }) => {
    const button = (await app.locator('#mobileHeader .m-chart-type').boundingBox())!;
    await app.locator('#mobileHeader .m-chart-type').tap();
    const menu = app.locator('.context-menu');
    const box = (await menu.boundingBox())!;
    // Just under its button, not a card from the bottom.
    expect(box.y).toBeGreaterThanOrEqual(button.y + button.height);
    expect(box.y).toBeLessThanOrEqual(button.y + button.height + 12);
    expect(box.x + box.width).toBeLessThanOrEqual(W - 4);
    expect(box.width).toBeLessThan(W * 0.45);
    expect((await menu.locator('.context-item').first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await menu.locator('.context-item', { hasText: 'Line' }).tap();
    await expect(app.locator('#mobileHeader .m-chart-type')).toHaveAttribute('data-type', 'line');

    // A More tile's menu shows where More was: above the More tab, at the right.
    await tab(app, 'more').tap();
    await app.locator('.m-tile[data-tile="layout"]').tap();
    const more = (await menu.boundingBox())!;
    const bar = (await app.locator('#mobileTabs').boundingBox())!;
    expect(more.y + more.height).toBeGreaterThan(bar.y - 20);
    expect(more.y + more.height).toBeLessThanOrEqual(bar.y);
    expect(more.x).toBeGreaterThan(W / 2);
  });

  test('the symbol search, the indicators and Settings are form sheets in the middle; Settings lists its pages at the left', async ({ app }) => {
    const centered = async (selector: string, minShare: number) => {
      const box = (await app.locator(selector).boundingBox())!;
      expect(Math.abs(box.x - (W - box.x - box.width)), selector).toBeLessThanOrEqual(2);
      expect(box.width / W, selector).toBeGreaterThanOrEqual(minShare);
      expect(box.width / W, selector).toBeLessThanOrEqual(0.93);
      expect(box.y, selector).toBeGreaterThanOrEqual((await app.locator('#mobileHeader').boundingBox())!.height);
      return box;
    };
    await app.locator('#mobileHeader .m-symbol').tap();
    await expect(app.locator('.symbol-sheet .ss-row').first()).toBeVisible();
    await centered('.symbol-sheet', 0.75);
    // Rows a size class taller than a phone's 44 px.
    expect((await app.locator('.symbol-sheet .ss-row').first().boundingBox())!.height).toBeGreaterThanOrEqual(44 * 1.15);
    await app.locator('.symbol-sheet .ss-close').tap();

    await app.locator('#mobileHeader .m-indicators').tap();
    await centered('.indicator-dialog-box', 0.75);
    await app.locator('.indicator-dialog-close').tap();

    await tab(app, 'more').tap();
    await app.locator('.m-tile[data-tile="settings"]').tap();
    const dialog = await centered('#settingsDialog', 0.75);
    expect(dialog.y + dialog.height).toBeLessThanOrEqual(H);
    const tabs = app.locator('#settingsDialog .settings-tab');
    const [first, second] = [(await tabs.nth(0).boundingBox())!, (await tabs.nth(1).boundingBox())!];
    expect(second.x).toBeCloseTo(first.x, 0);
    expect(second.y).toBeGreaterThanOrEqual(first.y + first.height - 1);
  });

  test('the alerts and More are a panel at the right above the tab bar; a swipe down still closes it', async ({ app }) => {
    await tab(app, 'alerts').tap();
    const sheet = app.locator('.m-sheet.dock');
    const box = (await sheet.boundingBox())!;
    const bar = (await app.locator('#mobileTabs').boundingBox())!;
    expect(box.x).toBeGreaterThan(W * 0.4);
    expect(W - box.x - box.width).toBeLessThanOrEqual(16);
    expect(bar.y - box.y - box.height).toBeGreaterThanOrEqual(6);
    expect(bar.y - box.y - box.height).toBeLessThanOrEqual(14);
    // As tall as its rows, not half the screen.
    expect(box.height).toBeLessThan(H * 0.5);
    // Its head follows the finger as far as it goes (the sheet is zoomed: ui/zoom.ts).
    const head = (await app.locator('.m-sheet .m-sheet-head').boundingBox())!;
    await app.mouse.move(head.x + 60, head.y + 10);
    await app.mouse.down();
    await app.mouse.move(head.x + 60, head.y + 50, { steps: 4 });
    expect((await sheet.boundingBox())!.y).toBeCloseTo(box.y + 40, 0);
    await app.mouse.move(head.x + 60, head.y + 160, { steps: 4 });
    await app.mouse.up();
    await expect(app.locator('.m-sheet')).toHaveCount(0);

    await tab(app, 'more').tap();
    expect((await app.locator('.m-sheet.fit').boundingBox())!.x).toBeGreaterThan(W * 0.4);
  });

  test.describe('on a first visit', () => {
    test.use({ welcome: true });

    test('the welcome card is a form sheet in the middle, about as large in its screen as on a phone', async ({ app }) => {
      // A first visit opens on Markets; its tips open the welcome card.
      await app.locator('.m-markets-sheet .m-mk-tips-more').tap();
      await expect(app.locator('.m-welcome-sheet')).toBeVisible();
      await app.waitForTimeout(400);
      const card = (await app.locator('.m-welcome-sheet').boundingBox())!;
      expect(Math.abs(card.x - (W - card.x - card.width))).toBeLessThanOrEqual(2);
      expect(Math.abs(card.y - (H - card.y - card.height))).toBeLessThanOrEqual(2);
      // A phone's is 344 of 393 px; on the tablet it was 344 of 834.
      expect(card.width / W).toBeGreaterThanOrEqual(0.6);
      await app.locator('.m-welcome-sheet .m-sheet-close').tap();
      await expect(app.locator('.m-welcome-sheet')).toHaveCount(0);
    });
  });
});

test.describe('on a phone, one scale', () => {
  test.use(PHONE);

  test('the shell is drawn at its own size: no zoom, the header 52 px', async ({ app }) => {
    expect(await app.locator('#mobileHeader').evaluate((el) => getComputedStyle(el).zoom)).toBe('1');
    expect((await app.locator('#mobileHeader').boundingBox())!.height).toBeCloseTo(52, 0);
    expect(await app.evaluate(() => document.documentElement.classList.contains('tablet'))).toBe(false);
  });
});

test.describe('on a phone held sideways, one scale', () => {
  test.use(PHONE_SIDEWAYS);

  test('Settings fits the short screen: its Done button in sight', async ({ app }) => {
    await tab(app, 'more').tap();
    await app.locator('.m-tile[data-tile="settings"]').tap();
    const done = (await app.locator('#settingsDialog button.primary[value="close"]').boundingBox())!;
    expect(done.y + done.height).toBeLessThanOrEqual(PHONE_SIDEWAYS.viewport.height);
  });
});

test.describe('on a touch screen wider than a tablet, one scale', () => {
  test.use(TOUCH_SCREEN);

  test('the desktop layout is drawn larger for a finger: the top bar’s buttons, menu rows; the timeframes still fit', async ({ app }) => {
    expect((await app.locator('#settings').boundingBox())!.height).toBeGreaterThanOrEqual(28 * 1.1);
    // Most of the timeframes in sight, as with a mouse.
    const strip = (await app.locator('#timeframes').boundingBox())!;
    const shown = await app.locator('#timeframes button').evaluateAll((els, right) => els.filter((el) => el.getBoundingClientRect().right <= right).length, strip.x + strip.width);
    expect(shown).toBeGreaterThanOrEqual(6);
    await app.locator('#chartTypeButton').tap();
    const menu = app.locator('.context-menu');
    expect((await menu.locator('.context-item').first().boundingBox())!.height).toBeGreaterThanOrEqual(40);
    // Just under its button.
    const button = (await app.locator('#chartTypeButton').boundingBox())!;
    expect((await menu.boundingBox())!.y).toBeLessThanOrEqual(button.y + button.height + 12);
    await menu.locator('.context-item', { hasText: 'Line' }).tap();
    await expect(app.locator('#chartTypeButton')).toHaveAttribute('data-type', 'line');
  });
});

test.describe('opened from the home screen', () => {
  test.describe('on a tablet held sideways', () => {
    test.use(TABLET);

    test('the shell keeps clear of the status bar and the home indicator', async ({ app, page, browserName }) => {
      test.skip(browserName !== 'chromium', 'safe areas are set through Chromium’s DevTools protocol');
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 24, bottom: 20, left: 0, right: 0 } } as never);
      await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
      await page.reload();
      await expect(app.locator('#mobileHeader')).toBeVisible();
      expect((await app.locator('#mobileHeader .m-symbol').boundingBox())!.y).toBeGreaterThanOrEqual(24);
      expect((await app.locator('#sidebar .tool').first().boundingBox())!.y).toBeGreaterThanOrEqual(24);
      const capsule = (await app.locator('#mobileTabs .m-capsule').boundingBox())!;
      expect(capsule.y + capsule.height).toBeLessThanOrEqual(834 - 20);
    });
  });

  test.describe('on a touch screen wider than a tablet', () => {
    test.use(TOUCH_SCREEN);

    test('the desktop layout keeps clear of the status bar and the home indicator', async ({ app, page, browserName }) => {
      test.skip(browserName !== 'chromium', 'safe areas are set through Chromium’s DevTools protocol');
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setSafeAreaInsetsOverride' as never, { insets: { top: 24, bottom: 20, left: 0, right: 0 } } as never);
      await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
      await page.reload();
      await expect(app.locator('#top')).toBeVisible();
      expect((await app.locator('#top').boundingBox())!.y).toBeGreaterThanOrEqual(24);
      const chart = await chartBox(app);
      expect(chart.y + chart.height).toBeLessThanOrEqual(1000 - 20);
    });
  });

  test.describe('on a phone', () => {
    test.use(PHONE);

    test('the status bar takes the app bars’ color, light in the light theme', async ({ app, page }) => {
      const color = () => app.evaluate(() => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content);
      expect(await color()).toBe(await app.evaluate(() => getComputedStyle(document.body).getPropertyValue('--panel').trim()));
      await page.evaluate(() => localStorage.setItem('chartdesk:appearance', JSON.stringify({ theme: 'light' })));
      await page.reload();
      await expect(app.locator('#mobileHeader')).toBeVisible();
      expect(await color()).toMatch(/^#fff(fff)?$/);
    });
  });
});

test.describe('on a tablet held sideways', () => {
  test.use(TABLET);

  test('the shell with the tool rail: a finger draws with a tool from it; undo and redo are in the header', async ({ app }) => {
    await expect(app.locator('#mobileHeader')).toBeVisible();
    await expect(app.locator('#top')).toBeHidden();
    const area = await plotArea(app);
    // Right of the rail.
    expect(area.x).toBeGreaterThanOrEqual((await app.locator('#sidebar').boundingBox())!.width - 1);
    await app.locator('#sidebar .tool-group:not(.single)').first().locator('button.tool').tap();
    await app.locator('.context-menu .context-item', { hasText: 'Trend line' }).tap();
    await swipe(app, [area.x + 200, area.y + 420], [area.x + 220, area.y + 440]);
    await swipe(app, [area.x + 500, area.y + 300], [area.x + 520, area.y + 320]);
    await expect.poll(async () => (await savedDrawings(app)).filter((d) => d.type === 'trend').length).toBe(1);
    const trend = (await savedDrawings(app)).find((d) => d.type === 'trend')!;
    expect(trend.p2!.price).toBeCloseTo(await priceAt(app, area.x + 520, area.y + 320 - AIM), 6);
    // Undo takes the line and the price's line away, redo brings the last back.
    const history = app.locator('#mobileHeader .m-history');
    await history.locator('.m-undo').tap();
    await history.locator('.m-undo').tap();
    await expect.poll(async () => (await savedDrawings(app)).length).toBe(0);
    await history.locator('.m-redo').tap();
    await expect.poll(async () => (await savedDrawings(app)).filter((d) => d.type === 'trend').length).toBe(1);
  });

  test('a tool starred in the rail’s menu shows in the favorites bar beside it, a finger’s size; a tap there picks it', async ({ app }) => {
    await app.locator('#sidebar .tool-group:not(.single)').first().locator('button.tool').tap();
    await app.locator('.context-menu .context-row').filter({ has: app.getByText('Ray', { exact: true }) }).locator('.context-star').tap();
    // The star keeps the menu open; a tap outside closes it.
    await app.touchscreen.tap(700, 400);
    await expect(app.locator('.context-menu')).toHaveCount(0);
    const bar = app.locator('#favoritesBar');
    await expect(bar).toBeVisible();
    const tool = bar.locator('.fav-tool[data-tool="ray"]');
    const box = (await tool.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(40);
    expect((await bar.boundingBox())!.x).toBeGreaterThanOrEqual((await app.locator('#sidebar').boundingBox())!.width);
    await tool.tap();
    await expect(tool).toHaveClass(/\bactive\b/);
  });
});

test.describe('on a touch screen wider than a tablet', () => {
  test.use(TOUCH_SCREEN);

  test('the desktop layout stays, and a finger draws there too', async ({ app }) => {
    await expect(app.locator('#mobileHeader')).toHaveCount(0);
    await expect(app.locator('#sidebar')).toBeVisible();
    await expect(app.locator('#timeframes')).toBeVisible();
    const area = await plotArea(app);
    await app.locator('#sidebar .tool-group').nth(1).locator('button.tool').tap();
    await swipe(app, [area.x + 200, area.y + 420], [area.x + 220, area.y + 440]);
    await swipe(app, [area.x + 500, area.y + 300], [area.x + 520, area.y + 320]);
    await expect.poll(async () => (await savedDrawings(app)).filter((d) => d.type === 'trend').length).toBe(1);
    const trend = (await savedDrawings(app)).find((d) => d.type === 'trend')!;
    expect(trend.p2!.price).toBeCloseTo(await priceAt(app, area.x + 520, area.y + 320 - AIM), 6);
  });

  test('a tap on a button shows no tooltip (a finger never leaves it, so it would stay over the buttons)', async ({ app }) => {
    // After a tap iOS keeps a "mouse" where the finger was: when the page's layout changes under
    // it (full screen: the window grows), WebKit sends a mouseover and mousemove there with no
    // mousedown after them. Playwright's tap sends none, so they are sent here as WebKit does.
    // Full screen first, as the maintainer saw it ("Exit full screen" stayed under the button).
    for (const sel of ['#fullscreen', '#timeframes button:not(.active)']) {
      await app.locator(sel).first().evaluate((el) => {
        const r = el.getBoundingClientRect();
        const at = { bubbles: true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
        const pointer = { ...at, pointerType: 'touch', isPrimary: true, pointerId: 7 };
        for (const type of ['pointerover', 'pointerdown', 'pointerup', 'pointerout']) el.dispatchEvent(new PointerEvent(type, pointer));
        for (const type of ['mouseover', 'mousemove']) el.dispatchEvent(new MouseEvent(type, at));
      });
      await app.waitForTimeout(1000);
      await expect(app.locator('#tooltip.visible'), sel).toHaveCount(0);
    }
  });
});

test('a mouse in a wide window: no shell, not even loaded', async ({ app }) => {
  await expect(app.locator('#tabStrip')).toBeVisible();
  await expect(app.locator('#mobileHeader')).toHaveCount(0);
  expect(await app.evaluate(() => document.documentElement.classList.contains('mobile') || document.documentElement.classList.contains('touch'))).toBe(false);
  expect(await app.evaluate(() => performance.getEntriesByType('resource').some((r) => /\/shell-[\w-]+\.js$/.test(r.name)))).toBe(false);
});

test('a mouse resting on a button still gets its tooltip', async ({ app }) => {
  const box = (await app.locator('#fullscreen').boundingBox())!;
  await app.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 3 });
  await expect(app.locator('#tooltip.visible')).toHaveText(/Full screen/);
  await app.mouse.move(box.x - 300, box.y + 300, { steps: 3 });
  await expect(app.locator('#tooltip.visible')).toHaveCount(0);
});
