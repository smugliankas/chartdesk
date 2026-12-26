import { expect, plotArea, test } from './market';
import type { Page } from '@playwright/test';
// @ts-expect-error: Node's own module; the app's type check leaves out Node's types
import { readFileSync } from 'node:fs';

// Split layouts: two or four charts in one window, each with its own chart and indicators.

const shown = (app: Page) => app.locator('#chartWrap .chart-panel:not(.hidden)');

async function pickLayout(app: Page, name: string): Promise<void> {
  await app.locator('#layoutButton').click();
  await app.locator('.context-menu').getByText(name, { exact: true }).click();
}

test('four charts: each panel keeps its own timeframe, the top bar follows the active one, and the layout comes back', async ({ app }) => {
  await expect(shown(app)).toHaveCount(1);
  await pickLayout(app, 'Four charts');
  await expect(shown(app)).toHaveCount(4);
  // New panels show a copy of the chart; the first stays active.
  const legends = shown(app).locator('.legend');
  for (let i = 0; i < 4; i++) await expect(legends.nth(i)).toContainText('BTCUSDT · 1H');
  await expect(shown(app).nth(0)).toHaveClass(/active/);

  // A click in the second panel makes it active; the timeframe picked goes to it alone.
  await shown(app).nth(1).locator('.chart').click({ position: { x: 150, y: 150 } });
  await expect(shown(app).nth(1)).toHaveClass(/active/);
  await app.locator('#timeframes button', { hasText: '4H' }).click();
  await expect(legends.nth(1)).toContainText('BTCUSDT · 4H');
  await expect(legends.nth(0)).toContainText('BTCUSDT · 1H');
  await expect(app.locator('#timeframes button.active')).toHaveText('4H');

  // Another symbol in the fourth panel.
  await shown(app).nth(3).locator('.chart').click({ position: { x: 150, y: 150 } });
  await expect(app.locator('#timeframes button.active')).toHaveText('1H');
  const list = app.locator('#watchlist');
  if (!(await list.isVisible())) await app.locator('#watchlistToggle').click();
  await list.locator('.wl-row', { hasText: 'ETHUSDT' }).click();
  await expect(legends.nth(3)).toContainText('ETHUSDT · 1H');
  await expect(app.locator('#symbol')).toHaveValue('ETHUSDT');
  // The tab is named after the active panel.
  await expect(app.locator('#tabStrip .tab').first()).toHaveText(/ETHUSDT\s*1H/);

  // A reload brings back the layout, every panel's chart and the active panel.
  await app.reload();
  await expect(shown(app)).toHaveCount(4);
  await expect(legends.nth(1)).toContainText('BTCUSDT · 4H');
  await expect(legends.nth(3)).toContainText('ETHUSDT · 1H');
  await expect(shown(app).nth(3)).toHaveClass(/active/);
  await expect(app.locator('#symbol')).toHaveValue('ETHUSDT');

  // Two side by side: the first two panels; back to four brings the others back as they were.
  await pickLayout(app, 'Two charts side by side');
  await expect(shown(app)).toHaveCount(2);
  await expect(shown(app).nth(0)).toHaveClass(/active/);
  await pickLayout(app, 'Four charts');
  await expect(legends.nth(3)).toContainText('ETHUSDT · 1H');

  // Each tab has its own layout: a new tab copies it, one chart there leaves this tab's four.
  await app.locator('#tabStrip .tab-add').click();
  await app.keyboard.press('Escape'); // the symbol search opens for a new tab
  await expect(shown(app)).toHaveCount(4);
  await pickLayout(app, 'One chart');
  await expect(shown(app)).toHaveCount(1);
  await app.locator('#tabStrip .tab').first().click();
  await expect(shown(app)).toHaveCount(4);
});

test('each panel has its own indicators; drawings on one symbol show in every panel of it', async ({ app }) => {
  await pickLayout(app, 'Two charts side by side');
  const panels = shown(app);
  await expect(panels).toHaveCount(2);

  // Sessions on the left panel only.
  await panels.nth(0).locator('.chart').click({ position: { x: 150, y: 150 } });
  await app.keyboard.press('/');
  await app.keyboard.type('Sessions');
  await app.keyboard.press('Enter');
  await app.keyboard.press('Escape');
  await expect(panels.nth(0).locator('.indicator-title')).toHaveText(['Sessions']);
  await expect(panels.nth(1).locator('.indicator-title')).toHaveCount(0);

  // The right panel, 15m: a horizontal line drawn there is on the left (1h, same symbol) too.
  await panels.nth(1).locator('.chart').click({ position: { x: 150, y: 150 } });
  await app.locator('#timeframes button', { hasText: '15m' }).click();
  await expect(panels.nth(1).locator('.legend')).toContainText('BTCUSDT · 15m');
  const area = await plotArea(app);
  await app.keyboard.press('Alt+H');
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  if (!(await app.locator('#drawingsList').isVisible())) await app.locator('#drawingsToggle').click();
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(1);
  await panels.nth(0).locator('.chart').click({ position: { x: 150, y: 150 } });
  await expect(panels.nth(0)).toHaveClass(/active/);
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(1);

  // Undo is the active panel's (the left one has nothing to undo); in the right one it removes the line everywhere.
  await expect(app.locator('#undo')).toBeDisabled();
  await panels.nth(1).locator('.chart').click({ position: { x: 150, y: 150 } });
  await app.locator('#undo').click();
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(0);
  await panels.nth(0).locator('.chart').click({ position: { x: 150, y: 150 } });
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(0);

  // After a reload the indicators are still each panel's own.
  await app.reload();
  await expect(panels.nth(0).locator('.indicator-title')).toHaveText(['Sessions']);
  await expect(panels.nth(1).locator('.indicator-title')).toHaveCount(0);
});

test('bar replay runs on the first panel and every other panel follows its clock', async ({ app }) => {
  await pickLayout(app, 'Two charts stacked');
  const panels = shown(app);
  const top = panels.nth(0);
  const bottom = panels.nth(1);
  // Top 15m (the replay's), bottom 1h of the same symbol.
  await top.locator('.chart').click({ position: { x: 150, y: 100 } });
  await app.locator('#timeframes button', { hasText: /^15m$/ }).click();
  await expect(top.locator('.legend')).toContainText('BTCUSDT · 15m');
  await bottom.locator('.chart').click({ position: { x: 150, y: 100 } });
  await expect(bottom).toHaveClass(/active/);
  await app.mouse.move(10, 10); // off the charts: the legends show their last bars
  const close = async (panel: typeof top) => (await panel.locator('.legend').textContent())!.match(/C ([\d.]+)/)![1];
  const liveClose = await close(bottom);

  await app.locator('#replay').click();
  await expect(top).toHaveClass(/active/);
  const area = await plotArea(app);
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await expect(app.locator('#replayBar')).toBeVisible();
  await app.mouse.move(10, 10);
  // The 1h panel stops at the replay's time: its forming bar closes where the 15m bar does.
  await expect.poll(() => close(bottom)).toBe(await close(top));
  expect(await close(bottom)).not.toBe(liveClose);
  for (let i = 0; i < 5; i++) await app.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => close(bottom)).toBe(await close(top));

  // The other panel can be made active in a replay (to draw on it, say); the replay stays on the first.
  await bottom.locator('.chart').click({ position: { x: 150, y: 100 } });
  await expect(bottom).toHaveClass(/active/);
  await app.mouse.move(10, 10);
  await app.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => close(bottom)).toBe(await close(top));

  // Out of the replay, the 1h panel is live again.
  await app.locator('#replayBar .rp-exit').click();
  await app.mouse.move(10, 10);
  await expect.poll(() => close(bottom)).toBe(liveClose);
});

test('the crosshair shows the same time in every panel; symbol and timeframe can be linked', async ({ app }) => {
  await pickLayout(app, 'Two charts side by side');
  const panels = shown(app);
  const left = panels.nth(0);
  const right = panels.nth(1);
  await right.locator('.chart').click({ position: { x: 150, y: 150 } });
  await app.locator('#timeframes button', { hasText: '4H' }).click();
  await expect(right.locator('.legend')).toContainText('BTCUSDT · 4H');
  const rightV = right.locator('.crosshair-line.vertical');
  const rightH = right.locator('.crosshair-line.horizontal');
  const lastBar = await right.locator('.legend').textContent();

  // The mouse in the left panel, three days back: the right one shows its 4h bar of that time.
  const box = (await left.locator('.chart').boundingBox())!;
  await app.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await app.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.45);
  await expect(rightV).toBeVisible();
  await expect(rightH).toBeVisible(); // same symbol: the price too
  await expect(right.locator('.legend')).not.toHaveText(lastBar!);
  // Gone when the mouse leaves.
  await app.mouse.move(box.x + box.width * 0.45, 10);
  await expect(rightV).toBeHidden();
  await expect(right.locator('.legend')).toHaveText(lastBar!);

  // Another symbol on the right: only the time (its prices are another market's).
  const list = app.locator('#watchlist');
  if (!(await list.isVisible())) await app.locator('#watchlistToggle').click();
  await list.locator('.wl-row', { hasText: 'ETHUSDT' }).click();
  await expect(right.locator('.legend')).toContainText('ETHUSDT · 4H');
  await app.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.45);
  await expect(rightV).toBeVisible();
  await expect(rightH).toBeHidden();
  await app.mouse.move(box.x + box.width * 0.45, 10);

  // Crosshair sync off: the other panel stays still.
  await app.locator('#layoutButton').click();
  await app.locator('.context-menu').getByText('Crosshair', { exact: true }).click();
  await app.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await app.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.45);
  await expect(left.locator('.crosshair-line.vertical')).toBeVisible();
  await expect(rightV).toBeHidden();

  // Symbol link: every panel takes the active one's symbol, now and on the next pick.
  await app.locator('#layoutButton').click();
  await app.locator('.context-menu').getByText('Symbol', { exact: true }).click();
  await expect(left.locator('.legend')).toContainText('ETHUSDT · 1H');
  await left.locator('.chart').click({ position: { x: 150, y: 150 } });
  await list.locator('.wl-row', { hasText: 'BTCUSDT' }).click();
  await expect(left.locator('.legend')).toContainText('BTCUSDT · 1H');
  await expect(right.locator('.legend')).toContainText('BTCUSDT · 4H');

  // Timeframe link: every panel on the active one's timeframe; the links come back after a reload.
  await app.locator('#layoutButton').click();
  await app.locator('.context-menu').getByText('Timeframe', { exact: true }).click();
  await expect(right.locator('.legend')).toContainText('BTCUSDT · 1H');
  await app.reload();
  await app.locator('#timeframes button', { hasText: '15m' }).click();
  await expect(left.locator('.legend')).toContainText('BTCUSDT · 15m');
  await expect(right.locator('.legend')).toContainText('BTCUSDT · 15m');
});

test('with the time link, scrolling one panel brings the others to the same time', async ({ app }) => {
  await pickLayout(app, 'Two charts side by side');
  const panels = shown(app);
  const left = panels.nth(0);
  const right = panels.nth(1);
  await right.locator('.chart').click({ position: { x: 150, y: 150 } });
  await app.locator('#timeframes button', { hasText: /^4H$/ }).click();
  await expect(right.locator('.legend')).toContainText('BTCUSDT · 4H');
  const box = (await left.locator('.chart').boundingBox())!;
  const drag = async () => {
    await app.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
    await app.mouse.down();
    for (let i = 1; i <= 10; i++) await app.mouse.move(box.x + box.width * (0.3 + i * 0.04), box.y + box.height * 0.5);
    await app.mouse.up();
  };

  // Without it the other panel stays at its latest bar.
  await drag();
  await expect(left.locator('.to-latest')).toBeVisible();
  await expect(right.locator('.to-latest')).toBeHidden();
  await left.locator('.to-latest').click();

  await app.locator('#layoutButton').click();
  await app.locator('.context-menu').getByText('Time', { exact: true }).click();
  await drag();
  await expect(right.locator('.to-latest')).toBeVisible();
  // The time at the left panel's right edge is at the right panel's right edge too.
  const rightBox = (await right.locator('.chart').boundingBox())!;
  const scale = await right.locator('.chart').evaluate((el) => el.querySelector('table td:last-child')?.getBoundingClientRect().width ?? 0);
  await app.mouse.move(box.x + box.width - scale - 5, box.y + box.height * 0.5);
  await expect(right.locator('.crosshair-line.vertical')).toBeVisible();
  const x = await right.locator('.crosshair-line.vertical').evaluate((el) => el.getBoundingClientRect().left);
  expect(x - rightBox.x).toBeGreaterThan((rightBox.width - scale) * 0.9);
  // Back to the latest bar: the other panel too.
  await left.locator('.to-latest').click();
  await expect(right.locator('.to-latest')).toBeHidden();
});

test('splitters resize the panels and are kept; one chart can be maximized; the image shows the whole layout', async ({ app }) => {
  await pickLayout(app, 'Four charts');
  const panels = shown(app);
  const wrap = (await app.locator('#chartWrap').boundingBox())!;
  const width = async (i: number) => (await panels.nth(i).boundingBox())!.width;
  const height = async (i: number) => (await panels.nth(i).boundingBox())!.height;

  // Drag the line between the columns to 70%, the one between the rows to 30%.
  const col = app.locator('#chartWrap .splitter.col');
  const row = app.locator('#chartWrap .splitter.row');
  const drag = async (el: typeof col, x: number, y: number) => {
    const b = (await el.boundingBox())!;
    // Off the middle, where the two lines cross.
    await app.mouse.move(b.x + b.width * (b.width > b.height ? 0.25 : 0.5), b.y + b.height * (b.width > b.height ? 0.5 : 0.25));
    await app.mouse.down();
    await app.mouse.move(x, y, { steps: 5 });
    await app.mouse.up();
  };
  await drag(col, wrap.x + wrap.width * 0.7, wrap.y + wrap.height * 0.6);
  await drag(row, wrap.x + wrap.width * 0.2, wrap.y + wrap.height * 0.3);
  expect((await width(0)) / wrap.width).toBeCloseTo(0.7, 1);
  expect((await width(1)) / wrap.width).toBeCloseTo(0.3, 1);
  expect((await height(0)) / wrap.height).toBeCloseTo(0.3, 1);
  // Not past the edge: every chart keeps some room.
  await drag(col, wrap.x + wrap.width - 2, wrap.y + wrap.height * 0.6);
  expect((await width(1)) / wrap.width).toBeCloseTo(0.15, 1);
  await drag(col, wrap.x + wrap.width * 0.7, wrap.y + wrap.height * 0.6);

  // Kept with the tab.
  await app.reload();
  expect((await width(0)) / wrap.width).toBeCloseTo(0.7, 1);
  expect((await height(0)) / wrap.height).toBeCloseTo(0.3, 1);

  // The image: every chart where it is, each with its own title line (34 px) above it.
  const download = app.waitForEvent('download');
  await app.keyboard.press('ControlOrMeta+Alt+s');
  const bytes = readFileSync(await (await download).path());
  const png = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength); // width and height at 16 and 20
  const dpr = await app.evaluate(() => window.devicePixelRatio);
  expect(png.getUint32(16) / dpr).toBeCloseTo(wrap.width, -1);
  expect(png.getUint32(20) / dpr).toBeCloseTo(wrap.height + 2 * 34, -1);

  // A double-click puts a line back in the middle.
  const cb = (await col.boundingBox())!;
  await app.mouse.dblclick(cb.x + cb.width / 2, cb.y + cb.height * 0.25);
  expect((await width(0)) / wrap.width).toBeCloseTo(0.5, 1);

  // Maximize the active chart (the second): it takes the whole space, the others wait behind.
  await panels.nth(1).locator('.chart').click({ position: { x: 100, y: 100 } });
  await app.keyboard.press('Alt+Enter');
  await expect(app.locator('#chartWrap .chart-panel:not(.hidden):not(.behind)')).toHaveCount(1);
  expect((await panels.nth(1).boundingBox())!.width).toBeCloseTo(wrap.width, -1);
  await expect(col).toBeHidden();
  // And back, from the layout menu.
  await app.locator('#layoutButton').click();
  await app.locator('.context-menu').getByText('Restore layout', { exact: true }).click();
  await expect(app.locator('#chartWrap .chart-panel:not(.hidden):not(.behind)')).toHaveCount(4);
  await expect(col).toBeVisible();
});

test('undo in one panel never takes away a drawing made in another panel on the same symbol', async ({ app }) => {
  await pickLayout(app, 'Two charts side by side');
  const panels = shown(app);
  if (!(await app.locator('#drawingsList').isVisible())) await app.locator('#drawingsToggle').click();
  const rows = app.locator('#drawingsList .dl-name');
  const drawLine = async (i: number, at: number) => {
    await panels.nth(i).locator('.chart').click({ position: { x: 150, y: 250 } });
    const area = await plotArea(app);
    await app.keyboard.press('Alt+H');
    await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * at);
  };
  // A line in the right panel, then one in the left.
  await drawLine(1, 0.3);
  await expect(rows).toHaveCount(1);
  await drawLine(0, 0.6);
  await expect(rows).toHaveCount(2);
  // Undo in the right panel: its own history is from before the left one's line, which must stay.
  await panels.nth(1).locator('.chart').click({ position: { x: 150, y: 250 } });
  await app.keyboard.press('Escape');
  await app.keyboard.press('ControlOrMeta+z');
  await expect(rows).toHaveCount(2);
  // Undo in the left panel takes back its own line.
  await panels.nth(0).locator('.chart').click({ position: { x: 150, y: 250 } });
  await app.keyboard.press('Escape');
  await app.keyboard.press('ControlOrMeta+z');
  await expect(rows).toHaveCount(1);
});

test('a panel taken away during a bar replay shows its drawings again once the replay is over', async ({ app }) => {
  await pickLayout(app, 'Two charts side by side');
  const panels = shown(app);
  await panels.nth(0).locator('.chart').click({ position: { x: 150, y: 150 } });
  const area = await plotArea(app);
  await app.keyboard.press('Alt+H');
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.4);
  if (!(await app.locator('#drawingsList').isVisible())) await app.locator('#drawingsToggle').click();
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(1);

  await app.locator('#replay').click();
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await expect(app.locator('#replayBar')).toBeVisible();
  await expect(rows).toHaveCount(0); // the line was there before the replay: hidden
  // One chart while the replay runs, the replay ends, then two charts again.
  await pickLayout(app, 'One chart');
  await app.locator('#replayBar .rp-exit').click();
  await expect(rows).toHaveCount(1);
  await pickLayout(app, 'Two charts side by side');
  await expect(panels).toHaveCount(2);
  await panels.nth(1).locator('.chart').click({ position: { x: 150, y: 150 } });
  await expect(panels.nth(1)).toHaveClass(/active/);
  await expect(rows).toHaveCount(1);
});

test('bar replay from a maximized chart puts the layout back, so the replay chart shows', async ({ app }) => {
  await pickLayout(app, 'Two charts side by side');
  const panels = shown(app);
  await panels.nth(1).locator('.chart').click({ position: { x: 150, y: 150 } });
  await app.keyboard.press('Alt+Enter');
  const visible = app.locator('#chartWrap .chart-panel:not(.hidden):not(.behind)');
  await expect(visible).toHaveCount(1);
  await app.locator('#replay').click();
  await expect(panels.nth(0)).toHaveClass(/active/);
  await expect(visible).toHaveCount(2);
  await expect(panels.nth(0)).toBeVisible();
});

test('in a replay, the keys and the bell of another panel are that panel\'s: Shift+→ moves its drawing, its indicator gets no alert', async ({ app }) => {
  await pickLayout(app, 'Two charts stacked');
  const panels = shown(app);
  const top = panels.nth(0);
  const bottom = panels.nth(1);
  // Moving averages on the bottom panel.
  await bottom.locator('.chart').click({ position: { x: 150, y: 100 } });
  await app.keyboard.press('/');
  await app.keyboard.type('moving averages');
  await app.keyboard.press('Enter');
  await app.keyboard.press('Escape');
  await expect(bottom.locator('.indicator-row')).toHaveCount(1);

  await app.locator('#replay').click();
  const topArea = await plotArea(app);
  await app.mouse.click(topArea.x + topArea.width * 0.5, topArea.y + topArea.height * 0.5);
  await expect(app.locator('#replayBar')).toBeVisible();

  // A line on the bottom panel, selected: Shift+→ moves it, and the replay stays where it is.
  await bottom.locator('.chart').click({ position: { x: 150, y: 100 } });
  const area = await plotArea(app);
  await app.keyboard.press('Alt+H');
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await app.mouse.move(10, 10);
  const legend = await top.locator('.legend').textContent();
  await app.keyboard.press('Shift+ArrowRight');
  await app.waitForTimeout(300);
  await expect(top.locator('.legend')).toHaveText(legend!);

  // The bell on the bottom panel's moving averages: its bars are the past too.
  await bottom.locator('.indicator-row').hover();
  await bottom.locator('.indicator-row .ind-alert').click();
  await expect(app.locator('#status')).toContainText('Alerts are not set during a bar replay.');
  await expect(app.locator('dialog[open]')).toHaveCount(0);
});

test('a panel following a replay keeps its bars while its new timeframe loads', async ({ app, market }) => {
  await pickLayout(app, 'Two charts stacked');
  const panels = shown(app);
  const top = panels.nth(0);
  const bottom = panels.nth(1);
  await top.locator('.chart').click({ position: { x: 150, y: 100 } });
  await app.locator('#timeframes button', { hasText: /^15m$/ }).click();
  await expect(top.locator('.legend')).toContainText('BTCUSDT · 15m');
  await app.locator('#replay').click();
  const area = await plotArea(app);
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await expect(app.locator('#replayBar')).toBeVisible();
  await app.mouse.move(10, 10);
  const close = async (panel: typeof top) => (await panel.locator('.legend').textContent())!.match(/C ([\d.]+)/)![1];
  await expect.poll(() => close(bottom)).toBe(await close(top));
  const before = await close(bottom);

  // The bottom panel to 4h while its source is slow; a replay step meanwhile leaves its bars alone.
  market.klineDelayMs = 2000;
  await bottom.locator('.chart').click({ position: { x: 150, y: 100 } });
  await app.locator('#timeframes button', { hasText: /^4H$/ }).click();
  await app.mouse.move(10, 10);
  await app.keyboard.press('Shift+ArrowRight');
  await app.waitForTimeout(300);
  expect(await close(bottom)).toBe(before);
  // Loaded: the 4h panel at the replay's clock.
  await expect.poll(() => close(bottom), { timeout: 8000 }).toBe(await close(top));
});

test('a line width picked in one panel is the next line’s width in the other panel too', async ({ app }) => {
  await pickLayout(app, 'Two charts side by side');
  await expect(shown(app)).toHaveCount(2);
  const drawLine = async (i: number) => {
    const box = (await shown(app).nth(i).locator('.chart').boundingBox())!;
    await shown(app).nth(i).locator('.chart').click({ position: { x: 100, y: box.height / 2 } });
    await app.keyboard.press('Alt+H');
    await app.mouse.click(box.x + 120, box.y + box.height * 0.5);
  };
  const width = (w: number) => app.locator(`#styleBar .sb-button[data-tip="${w}px"], #styleBar .sb-button[title="${w}px"]`);
  await drawLine(0);
  await expect(app.locator('#styleBar')).toBeVisible();
  await width(4).click();
  await expect(width(4)).toHaveClass(/active/);
  await app.keyboard.press('Escape');
  // The second panel's new line starts at 4 px (each panel used to keep its own copy).
  await drawLine(1);
  await expect(shown(app).nth(1)).toHaveClass(/active/);
  await expect(app.locator('#styleBar')).toBeVisible();
  await expect(width(4)).toHaveClass(/active/);
});

test('the favorites bar keeps clear of every chart’s legend and picks the tool for the active panel', async ({ app }) => {
  await app.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('chartdesk:settings') ?? '{}');
    localStorage.setItem('chartdesk:settings', JSON.stringify({ ...s, favoriteTools: ['hline', 'rect', 'long'] }));
  });
  await app.reload();
  const bar = app.locator('#favoritesBar');
  await expect(bar).toBeVisible();
  // One chart: half way down its left edge.
  const one = (await bar.boundingBox())!;
  const chart = (await shown(app).first().locator('.chart').boundingBox())!;
  const top = (await app.locator('#top').boundingBox())!;
  expect(Math.abs(one.y + one.height / 2 - (top.height + (chart.y + chart.height - top.height) / 2))).toBeLessThan(4);

  await pickLayout(app, 'Four charts');
  await expect(shown(app)).toHaveCount(4);
  // The lower left chart's legend begins half way down: the bar goes below it, whichever panel is active.
  const lowerLegend = shown(app).nth(2).locator('.legend');
  for (const i of [0, 2]) {
    await shown(app).nth(i).locator('.chart').click({ position: { x: 300, y: 150 } });
    await expect(shown(app).nth(i)).toHaveClass(/active/);
    await expect
      .poll(async () => {
        const b = (await bar.boundingBox())!;
        const l = (await lowerLegend.boundingBox())!;
        return b.y >= l.y + l.height;
      })
      .toBe(true);
  }

  // The tool is the active panel's: a rectangle drawn in the lower left chart.
  const rect = bar.locator('.fav-tool[data-tool="rect"]');
  await rect.click();
  await expect(rect).toHaveClass(/active/);
  const c = (await shown(app).nth(2).locator('.chart').boundingBox())!;
  await app.mouse.click(c.x + c.width * 0.4, c.y + c.height * 0.4);
  await app.mouse.click(c.x + c.width * 0.6, c.y + c.height * 0.6);
  await expect(rect).not.toHaveClass(/active/);
  await expect(shown(app).nth(2)).toHaveClass(/active/);
});

test('each panel has its own chart type, kept after a reload; the top bar shows the active panel’s', async ({ app }) => {
  const button = app.locator('#chartTypeButton');
  await pickLayout(app, 'Two charts side by side');
  await expect(shown(app)).toHaveCount(2);
  await button.click();
  await app.locator('.context-menu .context-item', { hasText: 'Heikin Ashi' }).click();
  await expect(button).toHaveAttribute('data-type', 'heikinashi');

  // The second panel is still candles; its own pick leaves the first alone.
  await shown(app).nth(1).locator('.chart').click({ position: { x: 150, y: 150 } });
  await expect(shown(app).nth(1)).toHaveClass(/active/);
  await expect(button).toHaveAttribute('data-type', 'candles');
  await button.click();
  await app.locator('.context-menu .context-item', { hasText: 'Line' }).click();
  await expect(button).toHaveAttribute('data-type', 'line');

  await app.reload();
  await expect(shown(app)).toHaveCount(2);
  await expect(shown(app).nth(1)).toHaveClass(/active/);
  await expect(button).toHaveAttribute('data-type', 'line');
  await shown(app).nth(0).locator('.chart').click({ position: { x: 150, y: 150 } });
  await expect(button).toHaveAttribute('data-type', 'heikinashi');
});

/** Two tabs of two charts each, the first tab shown. */
async function twoTabsOfTwo(app: Page): Promise<void> {
  await app.evaluate(() => {
    const tab = (id: string, a: [string, string], b: [string, string]) => ({
      id,
      provider: 'binance',
      symbol: a[0],
      timeframe: a[1],
      layout: { kind: '2v', active: 0, panels: [a, b].map(([symbol, timeframe]) => ({ provider: 'binance', symbol, timeframe })) },
    });
    localStorage.setItem('chartdesk:tabs', JSON.stringify({ tabs: [tab('a', ['BTCUSDT', '1h'], ['BTCUSDT', '4h']), tab('b', ['ETHUSDT', '1h'], ['SOLUSDT', '4h'])], active: 'a' }));
  });
  await app.reload();
  await expect(shown(app)).toHaveCount(2);
  await expect(shown(app).nth(1).locator('.legend')).toContainText('BTCUSDT · 4H');
}

test('leaving a replay by a tab switch loads each of the new tab’s charts once', async ({ app, market }) => {
  await twoTabsOfTwo(app);
  await app.locator('#replay').click();
  await shown(app).nth(0).locator('.chart').click({ position: { x: 400, y: 300 } });
  await expect(app.locator('#replayBar')).toBeVisible();
  // The second panel follows the replay's clock.
  await expect.poll(() => shown(app).nth(1).locator('.legend').textContent()).toContain('BTCUSDT · 4H');
  await app.waitForTimeout(300);

  market.klineRequests.length = 0;
  await app.locator('#tabStrip .tab').nth(1).click();
  await expect(shown(app).nth(0).locator('.legend')).toContainText('ETHUSDT · 1H');
  await expect(shown(app).nth(1).locator('.legend')).toContainText('SOLUSDT · 4H');
  await expect(app.locator('#replayBar')).toBeHidden();
  await app.waitForTimeout(800);
  // The old code loaded the second chart twice: once following the replay, again when it ended.
  expect(market.klineRequests.sort()).toEqual(['ETHUSDT 1h', 'SOLUSDT 4h']);
});

test('in a replay, a maximized panel that follows it gets the replay bar, and steps from there move it', async ({ app }) => {
  await app.evaluate(() => {
    const panels = [
      { provider: 'binance', symbol: 'BTCUSDT', timeframe: '1h' },
      { provider: 'binance', symbol: 'BTCUSDT', timeframe: '4h' },
    ];
    localStorage.setItem('chartdesk:tabs', JSON.stringify({ tabs: [{ id: 'a', provider: 'binance', symbol: 'BTCUSDT', timeframe: '1h', layout: { kind: '2v', active: 0, panels } }], active: 'a' }));
  });
  await app.reload();
  await expect(shown(app)).toHaveCount(2);
  await expect(shown(app).nth(1).locator('.legend')).toContainText('BTCUSDT · 4H');
  await app.locator('#replay').click();
  await shown(app).nth(0).locator('.chart').click({ position: { x: 400, y: 300 } });
  const bar = app.locator('#replayBar');
  await expect(bar).toBeVisible();

  // The 4h panel maximized: the replay's own panel is hidden, its bar comes along.
  const follower = shown(app).nth(1);
  await follower.locator('.chart').click({ position: { x: 200, y: 300 } });
  await app.keyboard.press('Alt+Enter');
  await expect(shown(app).nth(0)).toBeHidden();
  await expect(bar).toBeVisible();
  await expect(follower.locator('#replayBar')).toHaveCount(1);
  // Four steps of an hour move the 4h chart's forming bar on.
  const legend = follower.locator('.legend');
  const before = await legend.textContent();
  const step = bar.locator('button').nth(2);
  for (let i = 0; i < 4; i++) await step.click();
  await expect.poll(() => legend.textContent()).not.toBe(before);

  // Back to the layout: the bar is on the replay's panel again.
  await app.keyboard.press('Alt+Enter');
  await expect(shown(app).nth(0)).toBeVisible();
  await expect(shown(app).nth(0).locator('#replayBar')).toHaveCount(1);
  await expect(bar).toBeVisible();
});

test('vol / log / auto sit in the top bar, off the charts, and follow the active chart', async ({ app, browserName }) => {
  // Nothing of theirs is on a chart any more, so the price alert bell never meets them.
  await expect(app.locator('#chartWrap .volume, #chartWrap .log-scale, #chartWrap .auto-scale')).toHaveCount(0);
  const group = app.locator('#top #scaleModes');
  const [log, auto] = [group.locator('.log-scale'), group.locator('.auto-scale')];
  await pickLayout(app, 'Two charts side by side');
  await expect(shown(app)).toHaveCount(2);
  // Log and auto-fit on for the first chart only.
  await log.click();
  await auto.click();
  await expect(log).toHaveClass(/active/);
  await expect(auto).toHaveClass(/active/);
  // The second chart active: the group shows its own (off), and a click acts on it.
  await shown(app).nth(1).locator('.chart').click({ position: { x: 150, y: 150 } });
  await expect(shown(app).nth(1)).toHaveClass(/active/);
  await expect(log).not.toHaveClass(/active/);
  await expect(auto).not.toHaveClass(/active/);
  await auto.click();
  await expect(auto).toHaveClass(/active/);
  // Back to the first: as it was left.
  await shown(app).nth(0).locator('.chart').click({ position: { x: 150, y: 150 } });
  await expect(log).toHaveClass(/active/);
  await expect(auto).toHaveClass(/active/);
  if (browserName === 'webkit') return; // the bell needs crosshair moves, which headless WebKit doesn't send
  // The bell at the chart's bottom right, where vol / log / auto used to be: on nothing.
  const area = await plotArea(app);
  const bell = app.locator('.chart-panel.active [aria-label^="Add alert at"]');
  await app.mouse.move(area.x + area.width / 4, area.y + area.height - 14);
  await app.mouse.move(area.x + area.width / 4 + 1, area.y + area.height - 14);
  await expect(bell).toBeVisible();
});
