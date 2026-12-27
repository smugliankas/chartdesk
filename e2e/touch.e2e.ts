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
    expect(chart.y).toBeGreaterThanOrEqual(header.y + header.height - 1);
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
    // The search as a sheet over the whole screen, its own × to leave it.
    expect((await app.locator('.symbol-sheet').boundingBox())!.width).toBeCloseTo(393, 0);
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

  test('Watchlist and Alerts open sheets over the chart’s lower part; a symbol picked shows its chart', async ({ app }) => {
    await tab(app, 'watchlist').tap();
    const sheet = app.locator('.m-sheet.dock');
    await expect(sheet.locator('#watchlist')).toBeVisible();
    await expect(tab(app, 'watchlist')).toHaveClass(/\bon\b/);
    // Above the tab bar, the chart's upper part still in sight.
    const bar = (await app.locator('#mobileTabs').boundingBox())!;
    // Polled: it slides up into place.
    await expect.poll(async () => Math.abs((await sheet.boundingBox())!.y + (await sheet.boundingBox())!.height - bar.y)).toBeLessThanOrEqual(1);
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

  test('More: the tabs, the source, the scale, the layout, settings', async ({ app }) => {
    await tab(app, 'more').tap();
    const more = app.locator('.context-menu');
    await expect(more).toContainText('BTCUSDT · 1H');
    // A sheet from the bottom over the whole width (polled: it slides up into place).
    await expect.poll(async () => Math.round((await more.boundingBox())!.y + (await more.boundingBox())!.height)).toBe(852);
    expect((await more.boundingBox())!.width).toBeCloseTo(393, 0);
    await more.getByText('Layout', { exact: true }).tap();
    await app.locator('.context-menu').getByText('Two charts stacked').tap();
    await expect(app.locator('.chart-panel:not(.hidden)')).toHaveCount(2);
    await tab(app, 'more').tap();
    await app.locator('.context-menu').getByText('Settings', { exact: true }).tap();
    await expect(app.locator('#settingsDialog')).toBeVisible();
  });

  test('a finger draws with a tool from the tray, aiming above it: the crosshair there while it moves, the point placed where it lifts', async ({ app }) => {
    const before = await chartBox(app);
    await tab(app, 'draw').tap();
    // The tray sits above the tab bar; the chart gives it the room.
    const tray = (await app.locator('#mobileTools').boundingBox())!;
    const chart = await chartBox(app);
    expect(chart.height).toBeLessThan(before.height - 60);
    expect(tray.y).toBeGreaterThanOrEqual(chart.y + chart.height - 1);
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
    const chart = await chartBox(app);
    expect(actions.y).toBeGreaterThanOrEqual(chart.y + chart.height);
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
