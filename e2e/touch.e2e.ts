import { expect, plotArea, test } from './market';
import type { Page } from '@playwright/test';
import { fingerTap, swipe, touch } from './touch';

// Phones and tablets: the phone shell (src/mobile/: its own header, a tab bar at the bottom, the
// drawing tools in a tray, sheets) and drawing with a finger (drawings/touchAim.ts: the tool's
// point a little above the finger, placed when it lifts).

const PHONE = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const PHONE_SIDEWAYS = { viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const TABLET_UPRIGHT = { viewport: { width: 834, height: 1194 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const TABLET = { viewport: { width: 1194, height: 834 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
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
    await expect(app.locator('#mobileHeader .m-timeframe')).toHaveText('1H');
    await expect(app.locator('#mobileTabs .m-tab-label')).toHaveText(['Draw', 'Watchlist', 'Alerts', 'Replay', 'More']);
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
    await expect(app.locator('#mobileHeader .m-timeframe')).toHaveText('4H');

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

    // The watchlist's sheet open, the same tap: the sheet goes, nothing opens.
    await tab(app, 'watchlist').tap();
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

    // The watchlist's and alerts' sheets: under half the screen.
    await tab(app, 'watchlist').tap();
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

  test('Watchlist and Alerts open sheets over the chart’s lower part; a symbol picked shows its chart', async ({ app }) => {
    await tab(app, 'watchlist').tap();
    const sheet = app.locator('.m-sheet.dock');
    await expect(sheet.locator('#watchlist')).toBeVisible();
    await expect(tab(app, 'watchlist')).toHaveClass(/\bon\b/);
    // A card above the tab bar, the chart's upper part still in sight.
    await expectCard(app, '.m-sheet.dock');
    expect((await sheet.boundingBox())!.y).toBeGreaterThan(250);
    await sheet.locator('.wl-row', { hasText: 'ETHUSDT' }).tap();
    await expect(app.locator('.chart-panel.active .legend')).toContainText('ETHUSDT · 1H');
    await expect(app.locator('#mobileHeader .m-symbol')).toContainText('ETHUSDT');
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    await expect(tab(app, 'watchlist')).not.toHaveClass(/\bon\b/);
    // The watchlist went back to its place (hidden with the desktop's panel).
    await expect(app.locator('#rightPanel > #watchlist')).toHaveCount(1);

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

test.describe('on a phone held sideways', () => {
  test.use(PHONE_SIDEWAYS);

  test('the shell stays, slimmer: the tabs are icons only and the chart keeps most of the height', async ({ app }) => {
    await expect(app.locator('#mobileHeader')).toBeVisible();
    await expect(app.locator('#mobileTabs .m-tab-label').first()).toBeHidden();
    expect((await app.locator('#mobileTabs').boundingBox())!.height).toBeLessThanOrEqual(45);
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

  test('held upright it has the shell; turned sideways the desktop layout, used by finger; and back', async ({ app }) => {
    await expect(app.locator('#mobileHeader')).toBeVisible();
    await expect(app.locator('#top')).toBeHidden();
    await tab(app, 'draw').tap();
    await app.setViewportSize(TABLET.viewport);
    await expect(app.locator('#mobileHeader')).toBeHidden();
    await expect(app.locator('#mobileTabs')).toBeHidden();
    await expect(app.locator('#mobileTools')).toBeHidden();
    await expect(app.locator('#top')).toBeVisible();
    await expect(app.locator('#sidebar')).toBeVisible();
    await expect(app.locator('#status')).toHaveCount(1);
    expect(await app.locator('#status').evaluate((el) => !!el.closest('.toolbar'))).toBe(true);
    await app.setViewportSize(TABLET_UPRIGHT.viewport);
    await expect(app.locator('#mobileHeader')).toBeVisible();
    await expect(app.locator('#top')).toBeHidden();
  });
});

test.describe('on a tablet held sideways', () => {
  test.use(TABLET);

  test('the wide layout stays, and a finger draws there too', async ({ app }) => {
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
});

test('a mouse in a wide window: no shell, not even loaded', async ({ app }) => {
  await expect(app.locator('#tabStrip')).toBeVisible();
  await expect(app.locator('#mobileHeader')).toHaveCount(0);
  expect(await app.evaluate(() => document.documentElement.classList.contains('mobile') || document.documentElement.classList.contains('touch'))).toBe(false);
  expect(await app.evaluate(() => performance.getEntriesByType('resource').some((r) => /\/shell-[\w-]+\.js$/.test(r.name)))).toBe(false);
});
