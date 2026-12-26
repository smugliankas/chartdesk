import { expect, plotArea, test } from './market';
import type { Page } from '@playwright/test';
import { fingerTap, swipe, touch } from './touch';

// Phones and tablets: the compact layout (ui/compact.ts: a slim top bar, the tab bar at the
// bottom, menus as sheets) and drawing with a finger (drawings/touchAim.ts: the tool's point a
// little above the finger, placed when it lifts).

const PHONE = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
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

const tab = (app: Page, id: string) => app.locator(`#bottomBar .bottom-tab[data-tab="${id}"]`);

test.describe('on a phone', () => {
  test.use(PHONE);

  test('the chart takes the whole width; tools, watchlist, alerts and the rest are behind the tab bar at the bottom', async ({ app }) => {
    // Nothing wider than the screen (the top bar used to make the page 807 px wide and zoom it out).
    expect(await app.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth])).toEqual([393, 393]);
    const chart = (await app.locator('.chart-panel.active .chart').boundingBox())!;
    expect(chart.width).toBeGreaterThan(385);
    await expect(app.locator('#sidebar')).toBeHidden();
    await expect(app.locator('#rightPanel')).toBeHidden();
    await expect(app.locator('#tabStrip')).toBeHidden();
    await expect(app.locator('#bottomBar .bottom-tab')).toHaveText(['Draw', 'Watchlist', 'Alerts', 'Replay', 'More']);
    // The tab bar is at the bottom, under the chart.
    const bar = (await app.locator('#bottomBar').boundingBox())!;
    expect(bar.y + bar.height).toBeCloseTo(852, 0);
    expect(chart.y + chart.height).toBeLessThanOrEqual(bar.y + 1);

    // Draw: the tools in a strip under the chart, the chart above it.
    await tab(app, 'draw').tap();
    await expect(app.locator('#sidebar')).toBeVisible();
    await expect(tab(app, 'draw')).toHaveClass(/active/);
    const strip = (await app.locator('#sidebar').boundingBox())!;
    const shorter = (await app.locator('.chart-panel.active .chart').boundingBox())!;
    expect(strip.y).toBeGreaterThanOrEqual(shorter.y + shorter.height - 1);
    expect(strip.width).toBeGreaterThan(385);

    // Watchlist: a sheet under the chart; a symbol picked there shows its chart and the sheet goes.
    await tab(app, 'watchlist').tap();
    await expect(app.locator('#sidebar')).toBeHidden();
    await expect(app.locator('#watchlist')).toBeVisible();
    await expect(tab(app, 'watchlist')).toHaveClass(/active/);
    await app.locator('#watchlist .wl-row', { hasText: 'ETHUSDT' }).tap();
    await expect(app.locator('.chart-panel.active .legend')).toContainText('ETHUSDT · 1H');
    await expect(app.locator('#rightPanel')).toBeHidden();
    await expect(tab(app, 'watchlist')).not.toHaveClass(/active/);

    // Alerts: its panel as a sheet over the tab bar; the tab closes it again.
    await tab(app, 'alerts').tap();
    await expect(app.locator('#alertsPanel')).toBeVisible();
    await expect.poll(async () => Math.abs(((await app.locator('#alertsPanel').boundingBox())!.y + (await app.locator('#alertsPanel').boundingBox())!.height) - bar.y)).toBeLessThan(2);
    await tab(app, 'alerts').tap();
    await expect(app.locator('#alertsPanel')).toBeHidden();

    // The timeframe: one button in the top bar, its list a sheet of keys.
    await app.locator('#timeframeButton').tap();
    await app.locator('.context-menu.grid-menu').getByText('4H', { exact: true }).tap();
    await expect(app.locator('.chart-panel.active .legend')).toContainText('ETHUSDT · 4H');
    await expect(app.locator('#timeframeButton')).toHaveText('4H');

    // More: the rest of the top bar, the tabs among it; a menu opens as a sheet from the bottom.
    await tab(app, 'more').tap();
    const more = app.locator('.context-menu');
    await expect(more).toContainText('ETHUSDT · 4H');
    // (Polled: it slides up into place.)
    await expect.poll(async () => Math.round(((await more.boundingBox())!.y + (await more.boundingBox())!.height))).toBe(852);
    expect((await more.boundingBox())!.width).toBeCloseTo(393, 0);
    await more.getByText('Settings', { exact: true }).tap();
    await expect(app.locator('#settingsDialog')).toBeVisible();
  });

  test('a finger draws with the tool aiming above it: the crosshair there while it moves, the point placed where it lifts', async ({ app }) => {
    const area = await plotArea(app);
    await tab(app, 'draw').tap();
    await app.locator('#sidebar .tool-group').nth(1).locator('button.tool').tap(); // trend line
    const a: [number, number] = [area.x + 80, area.y + 420];
    const b: [number, number] = [area.x + 240, area.y + 300];

    // While the finger is down, the crosshair's lines cross above it.
    await touch(app, 'touchstart', [a[0] - 20, a[1] + 10]);
    await touch(app, 'touchmove', a);
    const lineY = async () => {
      const chart = (await app.locator('.chart-panel.active .chart').boundingBox())!;
      return app.locator('.chart-panel.active .crosshair-line.horizontal').evaluate((el, top) => el.getBoundingClientRect().top + 0.5 - top, chart.y);
    };
    await expect(app.locator('.chart-panel.active .crosshair-line.horizontal')).toBeVisible();
    const chartTop = (await app.locator('.chart-panel.active .chart').boundingBox())!.y;
    expect(Math.abs((await lineY()) - (a[1] - AIM - chartTop))).toBeLessThanOrEqual(1);
    await touch(app, 'touchend', a);
    await expect(app.locator('.chart-panel.active .crosshair-line.horizontal')).toBeHidden();
    await swipe(app, [b[0] + 15, b[1] + 15], b);

    await expect.poll(async () => (await savedDrawings(app)).filter((d) => d.type === 'trend').length).toBe(1);
    const trend = (await savedDrawings(app)).find((d) => d.type === 'trend')!;
    // Its ends are where the tool aimed, above the finger: the prices a mouse gets there.
    expect(trend.p1!.price).toBeCloseTo(await priceAt(app, a[0], a[1] - AIM), 6);
    expect(trend.p2!.price).toBeCloseTo(await priceAt(app, b[0], b[1] - AIM), 6);
    // The tool is done: back to the cursor.
    await expect(app.locator('#sidebar .tool-group').first().locator('button.tool')).toHaveClass(/active/);

    // The brush strokes above the finger as it moves.
    const brushGroup = app.locator('#sidebar .tool-group').nth(5).locator('button.tool');
    await brushGroup.tap();
    // A curve (a straight stroke keeps only its two ends).
    await touch(app, 'touchstart', [area.x + 100, area.y + 500]);
    for (let i = 1; i <= 12; i++) await touch(app, 'touchmove', [area.x + 100 + i * 14, area.y + 500 + 40 * Math.sin((i / 12) * Math.PI)]);
    await touch(app, 'touchend', [area.x + 268, area.y + 500]);
    await expect.poll(async () => (await savedDrawings(app)).filter((d) => d.type === 'brush').length).toBe(1);
    const stroke = (await savedDrawings(app)).find((d) => d.type === 'brush')!;
    expect(stroke.points!.length).toBeGreaterThan(2);
    expect(stroke.points![0].price).toBeCloseTo(await priceAt(app, area.x + 100, area.y + 500 - AIM), 6);
  });

  test('a tap selects a line within a finger’s reach; a finger on a selected handle moves it by its own distance; a tap elsewhere lets go', async ({ app }) => {
    const area = await plotArea(app);
    await tab(app, 'draw').tap();
    await app.locator('#sidebar .tool-group').nth(1).locator('button.tool').tap();
    const a: [number, number] = [area.x + 80, area.y + 420 + AIM];
    const b: [number, number] = [area.x + 280, area.y + 260 + AIM];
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

  test('bar replay: a tap on the chart picks the bar it starts from', async ({ app }) => {
    await tab(app, 'replay').tap();
    await expect(tab(app, 'replay')).toHaveClass(/active/);
    const area = await plotArea(app);
    await app.locator('.chart-panel.active .chart').tap({ position: { x: area.width * 0.4, y: area.height * 0.5 } });
    await expect(app.locator('#replayBar')).toBeVisible();
    await expect(app.locator('#status')).toHaveText('Replay');
  });
});

test.describe('on a tablet held sideways', () => {
  test.use(TABLET);

  test('the wide layout stays, and a finger draws there too', async ({ app }) => {
    await expect(app.locator('#bottomBar')).toBeHidden();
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

test('a mouse in a wide window: the compact layout stays away', async ({ app }) => {
  await expect(app.locator('#bottomBar')).toBeHidden();
  await expect(app.locator('#timeframeButton')).toBeHidden();
  await expect(app.locator('#tabStrip')).toBeVisible();
  expect(await app.evaluate(() => document.documentElement.classList.contains('compact') || document.documentElement.classList.contains('touch'))).toBe(false);
});
