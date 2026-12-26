import type { Page } from '@playwright/test';
import { expect, plotArea, test } from './market';

/** Shows the drawings list in the right panel (the button closes it when it is already open). */
async function showDrawingsList(app: Page): Promise<void> {
  if (!(await app.locator('#drawingsList').isVisible())) await app.locator('#drawingsToggle').click();
}

// Drawings, the watchlist, alerts, indicators, replay and the app's dialogs.

test('the brush bar deletes the stroke just drawn, and so does Delete', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+B');
  const trash = app.locator('#styleBar .sb-button.danger');
  // Nothing drawn yet: only the brush's look.
  await expect(app.locator('#styleBar')).toBeVisible();
  await expect(trash).toBeHidden();
  const stroke = async (y: number) => {
    await app.mouse.move(area.x + area.width * 0.3, area.y + y);
    await app.mouse.down();
    for (let i = 1; i <= 20; i++) await app.mouse.move(area.x + area.width * (0.3 + i * 0.01), area.y + y + i * 3);
    await app.mouse.up();
  };
  await stroke(150);
  await stroke(300);
  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(2);
  await expect(trash).toBeVisible();
  await trash.click();
  await expect(rows).toHaveCount(1);
  // Only the last stroke; the brush stays on for the next one.
  await expect(trash).toBeHidden();
  await stroke(450);
  await expect(rows).toHaveCount(2);
  await app.keyboard.press('Delete');
  await expect(rows).toHaveCount(1);
  await app.locator('#undo').click();
  await expect(rows).toHaveCount(2);
});

test('⌘/Ctrl with the brush on goes back to the cursor to select strokes', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+B');
  const stroke = async (y: number) => {
    await app.mouse.move(area.x + area.width * 0.3, area.y + y);
    await app.mouse.down();
    for (let i = 1; i <= 20; i++) await app.mouse.move(area.x + area.width * (0.3 + i * 0.01), area.y + y + i * 3);
    await app.mouse.up();
  };
  await stroke(150);
  await stroke(300);
  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(2);
  // A box drawn with ⌘/Ctrl held selects both strokes instead of drawing a third. Holding it,
  // the crosshair stays on the mouse: no magnet with the brush.
  await app.keyboard.down('ControlOrMeta');
  await app.mouse.move(area.x + area.width * 0.2, area.y + 100);
  const lineY = async () => app.locator('.chart-panel.active .crosshair-line.horizontal').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
  const chartTop = await app.locator('.chart-panel.active .chart').evaluate((el) => el.getBoundingClientRect().top);
  for (const y of [100, 137, 171]) {
    await app.mouse.move(area.x + area.width * 0.2, area.y + y);
    // While the mouse moves the line runs a little ahead of it; once it stops, it is on it.
    await expect.poll(async () => Math.abs((await lineY()) - (area.y + y - chartTop))).toBeLessThanOrEqual(1);
  }
  await app.mouse.down();
  await app.mouse.move(area.x + area.width * 0.6, area.y + 420, { steps: 5 });
  await app.mouse.up();
  await app.keyboard.up('ControlOrMeta');
  await expect(rows).toHaveCount(2);
  await app.keyboard.press('Delete');
  await expect(rows).toHaveCount(0);
  // ⌘/Ctrl+A from the brush selects them all too.
  await app.keyboard.press('Alt+B');
  await stroke(150);
  await stroke(300);
  await expect(rows).toHaveCount(2);
  await app.keyboard.press('ControlOrMeta+KeyA');
  await app.keyboard.press('Delete');
  await expect(rows).toHaveCount(0);
});

test('draws a trend line, undoes and redoes it, and keeps it after a reload', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+T');
  await app.mouse.click(area.x + area.width * 0.4, area.y + area.height * 0.6);
  await app.mouse.click(area.x + area.width * 0.7, area.y + area.height * 0.3);

  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Trend line');

  await app.locator('#undo').click();
  await expect(rows).toHaveCount(0);
  await app.locator('#redo').click();
  await expect(rows).toHaveCount(1);

  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await showDrawingsList(app);
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(1);
});

test('a right-click while a line is being drawn opens no menu, and the line goes on', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+T');
  await app.mouse.click(area.x + area.width * 0.4, area.y + area.height * 0.6);
  await app.mouse.move(area.x + area.width * 0.5, area.y + area.height * 0.5, { steps: 4 });
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5, { button: 'right' });
  await expect(app.locator('.context-menu')).toHaveCount(0);
  await app.mouse.move(area.x + area.width * 0.7, area.y + area.height * 0.3, { steps: 4 });
  await app.mouse.click(area.x + area.width * 0.7, area.y + area.height * 0.3);
  await showDrawingsList(app);
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(1);
  // With no drawing in progress the menu opens as before.
  await app.mouse.click(area.x + area.width * 0.2, area.y + area.height * 0.8, { button: 'right' });
  await expect(app.locator('.context-menu')).toBeVisible();
});

test('removing all drawings asks first', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+H');
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await showDrawingsList(app);
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(1);

  await app.locator('#sidebar button.danger').click();
  const dialog = app.locator('dialog.confirm-dialog');
  await expect(dialog).toContainText('Remove all drawings on BTCUSDT?');
  await dialog.locator('button.confirm-danger').click();
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(0);
});

test('the watchlist opens a symbol, and the search adds one to it', async ({ app }) => {
  const list = app.locator('#watchlist');
  // The watchlist is open on a first visit; the button would close it.
  if (!(await list.isVisible())) await app.locator('#watchlistToggle').click();
  await expect(list.locator('.wl-symbol')).toHaveText(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT']);
  await expect(list.locator('.wl-row.current .wl-symbol')).toHaveText('BTCUSDT');

  await list.locator('.wl-row', { hasText: 'ETHUSDT' }).click();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('ETHUSDT');
  await expect(list.locator('.wl-row.current .wl-symbol')).toHaveText('ETHUSDT');

  // The star on a search result adds it; then it is filled.
  await app.locator('#symbol').click();
  await app.locator('.symbol-sheet .ss-field input').fill('doge');
  const result = app.locator('.ss-row', { hasText: 'DOGEUSDT' }).first();
  await result.locator('.ss-star').click();
  await expect(list.locator('.wl-symbol')).toContainText(['DOGEUSDT']);
  await expect(result.locator('.ss-star')).toHaveClass(/\bin\b/);
});

test('an alert fires when the live price crosses it', async ({ app, market }) => {
  await app.locator('#alerts').click();
  const panel = app.locator('#alertsPanel');
  await expect(panel).toBeVisible();
  await panel.locator('.alert-add input').fill('150000');
  await panel.locator('.alert-add button').click();
  await expect(panel.locator('.alert-row')).toHaveCount(1);
  await expect(panel.locator('.alert-row')).toContainText('Active');

  market.sendPrice('BTCUSDT', '1h', 151_000);
  await expect(app.locator('.toast')).toContainText('BTCUSDT crossed');
  await app.locator('#alerts').click();
  await expect(app.locator('#alertsPanel .alert-row')).toContainText('Fired');
});

test('an alert on a rectangle fires when the price enters the zone, follows the rectangle, and goes with it', async ({ app, market }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+R');
  // Above the latest price (the made-up BTCUSDT ends lower than its high early on the screen).
  await app.mouse.click(area.x + area.width * 0.42, area.y + area.height * 0.06);
  await app.mouse.click(area.x + area.width * 0.6, area.y + area.height * 0.14);
  const bell = app.locator('#styleBar .sb-button[data-tip="Alert when price enters this zone"]');
  await expect(bell).toBeVisible();
  await bell.click();
  await expect(bell).toHaveClass(/active/);

  type Zone = { top: number; bottom: number };
  const zoneAlert = () =>
    app.evaluate(() => (JSON.parse(localStorage.getItem('chartdesk:alerts') ?? '[]') as { zone?: Zone; triggeredAt?: number }[]).find((a) => a.zone));
  const first = (await zoneAlert())!;
  expect(first.zone!.top).toBeGreaterThan(first.zone!.bottom);
  // The legend shows the latest bar once the mouse is off the candles (here on the time scale).
  await app.mouse.move(area.x + area.width / 2, area.y + area.height + 12);
  const close = Number((await app.locator('.chart-panel.active .legend').textContent())!.match(/C ([\d.]+)/)![1]);
  expect(close).toBeLessThan(first.zone!.bottom);

  // Moved up by its body, the alert's zone moves with it.
  const middle = { x: area.x + area.width * 0.51, y: area.y + area.height * 0.1 };
  await app.mouse.move(middle.x, middle.y);
  await app.mouse.down();
  await app.mouse.move(middle.x, middle.y - 30, { steps: 5 });
  await app.mouse.up();
  await expect.poll(async () => (await zoneAlert())!.zone!.top).toBeGreaterThan(first.zone!.top);
  const { zone } = (await zoneAlert())!;

  await app.locator('#alerts').click();
  const row = app.locator('#alertsPanel .alert-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Entering the zone');
  await app.locator('#alerts').click();

  // Up to just under the zone (nothing), then into it from below without reaching its top
  // (an alert at a price level would wait for its top).
  market.sendPrice('BTCUSDT', '1h', zone!.bottom - 50);
  await app.mouse.move(area.x + area.width / 2, area.y + area.height + 12);
  await expect(app.locator('.chart-panel.active .legend')).toContainText(`C ${(zone!.bottom - 50).toFixed(2)}`);
  await expect(app.locator('.toast')).toHaveCount(0);
  market.sendPrice('BTCUSDT', '1h', zone!.bottom + (zone!.top - zone!.bottom) * 0.25);
  await expect(app.locator('.toast')).toContainText('BTCUSDT entered the zone');
  await app.locator('#alerts').click();
  await expect(row).toContainText('Fired');
  await row.locator('button[title="Turn on again"]').click();
  await expect(row).toContainText('Active');
  await app.locator('#alerts').click();

  // Deleting the rectangle deletes its alert.
  await app.mouse.click(middle.x, middle.y - 30);
  await expect(bell).toBeVisible();
  await app.keyboard.press('Delete');
  await expect.poll(zoneAlert).toBeUndefined();
});

test('adds RSI in a pane of its own and removes it', async ({ app }) => {
  await app.locator('#indicatorsButton').click();
  await app.locator('.indicator-item', { hasText: 'Relative Strength Index' }).click();
  await app.keyboard.press('Escape');
  const row = app.locator('.indicator-row', { hasText: 'RSI' });
  await expect(row).toHaveCount(1);
  await expect(row.locator('.indicator-values')).not.toBeEmpty();
  await row.hover();
  await row.locator('.ind-remove').click();
  await expect(app.locator('.indicator-row')).toHaveCount(0);
});

test('the Indicators dialog: opened with /, searched, grouped, picked with Enter', async ({ app }) => {
  const dialog = app.locator('.indicator-dialog');
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('/');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.indicator-search')).toBeFocused();
  // A search goes over every group.
  await app.keyboard.type('macd');
  await expect(dialog.locator('.indicator-item:visible')).toHaveCount(1);
  await app.keyboard.press('Enter');
  await expect(app.locator('.indicator-row', { hasText: 'MACD 12 26 close 9' })).toHaveCount(1);
  await expect(dialog.locator('.indicator-item', { hasText: 'MACD' })).toContainText('On chart');
  // A group shows only its own.
  await app.locator('.indicator-search').fill('');
  await dialog.locator('.indicator-group', { hasText: 'Oscillators' }).click();
  await expect(dialog.locator('.indicator-item:visible')).toHaveText([/Relative Strength/, /Stochastic/, /MACD/]);
  // Browsing a group marks no row as picked; the arrow keys do.
  await expect(dialog.locator('.indicator-item.highlight')).toHaveCount(0);
  await app.keyboard.press('ArrowDown');
  await expect(dialog.locator('.indicator-item.highlight')).toHaveText(/Relative Strength/);
  await app.locator('.indicator-search').fill('nothing like it');
  await expect(dialog.locator('.indicator-empty')).toBeVisible();
  await app.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  // The button opens and closes it too.
  await app.locator('#indicatorsButton').click();
  await expect(dialog).toBeVisible();
  await dialog.locator('.indicator-dialog-close').click();
  await expect(dialog).toBeHidden();
});

test('adds Supertrend over the candles, with its ATR length and factor', async ({ app }) => {
  await app.keyboard.press('/');
  await app.keyboard.type('supertrend');
  await app.keyboard.press('Enter');
  await app.keyboard.press('Escape');
  const row = app.locator('.indicator-legend:not(.in-pane) .indicator-row', { hasText: 'Supertrend' });
  await expect(row).toHaveCount(1);
  await expect(row.locator('.indicator-title')).toHaveText('Supertrend 10 3');
  await app.mouse.move(700, 895);
  // One value: the line of the trend at the last bar.
  await expect(row.locator('.indicator-values span')).toHaveCount(1);
  await expect(row.locator('.indicator-values')).not.toContainText('–');
  await row.dblclick();
  const factor = app.locator('.chart-panel.active .indicator-settings .indicator-field', { hasText: 'Factor' }).locator('input');
  await factor.fill('2');
  await factor.press('Enter');
  await expect(row.locator('.indicator-title')).toHaveText('Supertrend 10 2');
});

test('an alert on an indicator fires when the price crosses its line', async ({ app, market }) => {
  await app.keyboard.press('/');
  await app.keyboard.type('moving averages');
  await app.keyboard.press('Enter');
  await app.keyboard.press('Escape');
  const row = app.locator('.indicator-row', { hasText: 'Moving Averages' });
  await row.hover();
  await row.locator('.ind-alert').click();
  const dialog = app.locator('.indicator-alert-dialog');
  await expect(dialog).toContainText('BTCUSDT · 1H · Moving Averages close');
  await expect(dialog.locator('.alert-preview')).toHaveText('Price crossing EMA 20 · 1H');
  // Crossing down: whichever side of the line the made-up price is on today (it moves with the
  // clock), a price far over the line and then one far under it is one crossing down.
  await dialog.locator('.select-button', { hasText: 'Crossing' }).click();
  await dialog.locator('.select-item', { hasText: 'Crossing down' }).click();
  await expect(dialog.locator('.alert-preview')).toHaveText('Price crossing down EMA 20 · 1H');
  await dialog.locator('.create').click();
  await expect(dialog).toHaveCount(0);
  await app.locator('#alerts').click();
  await expect(app.locator('#alertsPanel .alert-row')).toContainText('Price crossing down EMA 20 · 1H');
  await expect(app.locator('#alertsPanel .alert-row')).toContainText('Active');
  await app.locator('#alerts').click();
  // The alert follows its own stream of the bars: once it is open, over the line, then under.
  const toast = app.locator('.toast');
  await expect(async () => {
    market.sendPrice('BTCUSDT', '1h', 200_000);
    await app.waitForTimeout(100);
    market.sendPrice('BTCUSDT', '1h', 50_000);
    await expect(toast).toContainText('BTCUSDT: Price crossed down EMA 20 · 1H', { timeout: 500 });
  }).toPass();
  await expect(toast).toContainText('Price is now 50000.00');
  await app.locator('#alerts').click();
  await expect(app.locator('#alertsPanel .alert-row')).toContainText('Fired');
});

test("removing an indicator deletes its alerts", async ({ app }) => {
  await app.keyboard.press('/');
  await app.keyboard.type('rsi');
  await app.keyboard.press('Enter');
  await app.keyboard.press('Escape');
  const row = app.locator('.indicator-row', { hasText: 'RSI' });
  await row.hover();
  await row.locator('.ind-alert').click();
  await app.locator('.indicator-alert-dialog .create').click();
  await app.locator('#alerts').click();
  await expect(app.locator('#alertsPanel .alert-row')).toHaveCount(1);
  await app.locator('#alerts').click();
  await row.hover();
  await row.locator('.ind-remove').click();
  await expect(app.locator('#status')).toHaveText("Deleted the indicator's alert with it.");
  await app.locator('#alerts').click();
  await expect(app.locator('#alertsPanel .alert-row')).toHaveCount(0);
});

test('an alert on an oscillator is set against a value; not on a volume profile', async ({ app }) => {
  await app.keyboard.press('/');
  await app.keyboard.type('rsi');
  await app.keyboard.press('Enter');
  await app.keyboard.press('Escape');
  const row = app.locator('.indicator-row', { hasText: 'RSI' });
  await row.hover();
  await row.locator('.ind-alert').click();
  const dialog = app.locator('.indicator-alert-dialog');
  const value = dialog.locator('.alert-right input');
  await expect(value).toHaveValue('70');
  await value.fill('');
  await expect(dialog.locator('.create')).toBeDisabled();
  await value.fill('30');
  await expect(dialog.locator('.alert-preview')).toHaveText('RSI 14 close crossing 30 · 1H');
  await dialog.locator('.cancel').click();
  await expect(dialog).toHaveCount(0);
  // Sessions and the volume profile have no lines to set one on.
  await app.keyboard.press('/');
  await app.keyboard.type('volume profile');
  await app.keyboard.press('Enter');
  await app.keyboard.press('Escape');
  await expect(app.locator('.indicator-row', { hasText: 'VRVP' }).locator('.ind-alert')).toHaveCount(0);
});

test('adds a volume profile of the bars on screen, which follows the view', async ({ app }) => {
  await app.keyboard.press('/');
  await app.keyboard.type('volume profile');
  await app.keyboard.press('Enter');
  await app.keyboard.press('Escape');
  const row = app.locator('.indicator-legend:not(.in-pane) .indicator-row', { hasText: 'VRVP' });
  await expect(row.locator('.indicator-title')).toHaveText('VRVP 24 70 30');
  const values = row.locator('.indicator-values');
  await expect(values.locator('span')).toHaveText([/^POC \d/, /^VAH \d/, /^VAL \d/]);
  // Moving the chart: other bars on screen, another profile.
  const before = await values.textContent();
  const area = await plotArea(app);
  await app.mouse.move(area.x + area.width * 0.3, area.y + area.height / 2);
  await app.mouse.down();
  await app.mouse.move(area.x + area.width * 0.9, area.y + area.height / 2, { steps: 8 });
  await app.mouse.up();
  await expect(values).not.toHaveText(before!);
  await row.dblclick();
  const rows = app.locator('.chart-panel.active .indicator-settings .indicator-field', { hasText: 'Rows' }).locator('input');
  await rows.fill('12');
  await rows.press('Enter');
  await expect(row.locator('.indicator-title')).toHaveText('VRVP 12 70 30');
  // A value area of more than 100% is not taken.
  const area2 = app.locator('.chart-panel.active .indicator-settings .indicator-field', { hasText: 'Value area' }).locator('input');
  await area2.fill('150');
  await area2.press('Enter');
  await expect(row.locator('.indicator-title')).toHaveText('VRVP 12 70 30');
});

test('adds a session volume profile, with the POC and value area of the session under the crosshair', async ({ app }) => {
  await app.locator('#indicatorsButton').click();
  await app.locator('.indicator-item', { hasText: 'Session Volume Profile' }).click();
  await app.keyboard.press('Escape');
  const row = app.locator('.indicator-legend:not(.in-pane) .indicator-row', { hasText: 'SVP' });
  await expect(row.locator('.indicator-title')).toHaveText('SVP 24 70 50');
  const values = row.locator('.indicator-values');
  await expect(values.locator('span')).toHaveText([/^POC \d/, /^VAH \d/, /^VAL \d/]);
  // Another session under the crosshair: other values.
  const before = await values.textContent();
  const area = await plotArea(app);
  await app.mouse.move(area.x + area.width * 0.2, area.y + area.height / 2);
  await expect(values).not.toHaveText(before!);

  // Its settings: rows, value area, colors, and the sessions with their hours (no box colors).
  await row.dblclick();
  const settings = app.locator('.chart-panel.active .indicator-settings');
  const names = settings.locator('.session-row input[type="text"]:not(.session-time)');
  await expect(names).toHaveCount(3);
  expect(await names.evaluateAll((list) => list.map((x) => (x as HTMLInputElement).value))).toEqual(['Asia', 'London', 'New York']);
  await expect(settings.locator('.session-row input[type="color"]')).toHaveCount(0);
  await expect(settings.locator('.indicator-field', { hasText: 'Time zone' })).toContainText('New York');
  const rows = settings.locator('.indicator-field', { hasText: 'Rows' }).locator('input');
  await rows.fill('12');
  await rows.press('Enter');
  await expect(row.locator('.indicator-title')).toHaveText('SVP 12 70 50');
  // Every session turned off: no profiles, no values.
  for (const box of await settings.locator('.session-row input[type="checkbox"]').all()) await box.uncheck();
  await app.mouse.move(area.x + area.width * 0.9, area.y + area.height / 2);
  await expect(values.locator('span')).toHaveCount(0);
});

test('adds the Stochastic, MACD and ATR, each in a pane of its own', async ({ app }) => {
  for (const [item, title, values] of [
    ['Stochastic', 'Stoch 14 1 3', 2],
    ['MACD', 'MACD 12 26 close 9', 3],
    ['Average True Range', 'ATR 14', 1],
  ] as const) {
    await app.locator('#indicatorsButton').click();
    await app.locator('.indicator-item', { hasText: item }).click();
    await app.keyboard.press('Escape');
    const row = app.locator('.indicator-legend.in-pane .indicator-row', { hasText: title });
    await expect(row).toHaveCount(1);
    // A value per line (MACD: histogram, MACD, signal), all worked out.
    await app.mouse.move(700, 895);
    await expect(row.locator('.indicator-values span')).toHaveCount(values);
    await expect(row.locator('.indicator-values')).not.toContainText('–');
  }
  await expect(app.locator('.indicator-legend.in-pane')).toHaveCount(3);

  // MACD's settings: the slow length changes its name.
  const macdRow = app.locator('.indicator-row', { hasText: 'MACD' });
  await macdRow.dblclick();
  const slow = app.locator('.chart-panel.active .indicator-settings .indicator-field', { hasText: 'Slow length' }).locator('input');
  await slow.fill('30');
  await slow.press('Enter');
  await expect(macdRow.locator('.indicator-title')).toHaveText('MACD 12 30 close 9');
});

test('bar replay hides the drawings made before it, and shows them again after', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+H');
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.4);
  await showDrawingsList(app);
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(1);

  await app.locator('#replay').click();
  await app.mouse.click(area.x + area.width * 0.6, area.y + area.height * 0.5);
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(0);
  await expect(app.locator('#drawingsList')).toContainText('1 drawing from before the replay is hidden until it ends.');
  // One made during the replay shows.
  await app.keyboard.press('Alt+H');
  await app.mouse.click(area.x + area.width * 0.3, area.y + area.height * 0.6);
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(1);

  await app.locator('#replayBar .rp-exit').click();
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(2);
});

test('bar replay starts at a picked bar and steps forward', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('#replay').click();
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await expect(app.locator('#status')).toHaveText(/^Replay/);
  await expect(app.locator('#replayBar')).toBeVisible();
  const before = await app.locator('.chart-panel.active .legend').textContent();
  await app.keyboard.press('Shift+ArrowRight');
  await expect(app.locator('.chart-panel.active .legend')).not.toHaveText(before ?? '');

  await app.locator('#replayBar .rp-exit').click();
  await expect(app.locator('#replayBar')).toBeHidden();
  await expect(app.locator('#status')).toHaveText('');
});

test('the light theme applies and is remembered', async ({ app }) => {
  await app.locator('#settings').click();
  await app.locator('[data-field="theme"] button[value="light"]').click();
  await expect(app.locator('body')).toHaveClass(/light/);
  await app.keyboard.press('Escape');
  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await expect(app.locator('body')).toHaveClass(/light/);
});

test('"?" lists the shortcuts; About shows the third-party licenses', async ({ app }) => {
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('?');
  const shortcuts = app.locator('#shortcutsDialog');
  await expect(shortcuts).toBeVisible();
  await expect(shortcuts).toContainText('Auto-fit the price scale on / off');
  await app.keyboard.press('Escape');
  await expect(shortcuts).toBeHidden();

  await app.locator('#about').click();
  await app.locator('#openLicenses').click();
  await expect(app.locator('#licensesText')).toContainText('lightweight-charts');
});

test('an alert line shows its price in the middle, and dragging there moves it', async ({ app }) => {
  const area = await plotArea(app);
  const y = area.y + area.height * 0.3;
  await app.mouse.move(area.x + area.width * 0.2, y);
  await app.keyboard.press('Alt+A');
  await app.locator('#alerts').click();
  const row = app.locator('#alertsPanel .alert-row');
  await expect(row).toHaveCount(1);
  const before = await row.textContent();
  await app.keyboard.press('Escape');
  await app.locator('#alerts').click();

  // Hover the line in the middle: its price tag shows there.
  await app.mouse.move(area.x + area.width * 0.5 - 40, y);
  const tag = app.locator('.chart-panel.active .alert-tag');
  await expect(tag).toBeVisible();
  const box = (await tag.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - (area.x + (area.width + 90) / 2))).toBeLessThan(60);

  // Drag from the tag itself, near its top edge (away from the line).
  await app.mouse.move(box.x + 30, box.y + 3);
  await app.mouse.down();
  await app.mouse.move(box.x + 30, box.y + 83, { steps: 5 });
  await app.mouse.up();
  await app.locator('#alerts').click();
  await expect(row).not.toHaveText(before ?? '');
});

test("a tool group's menu closes when its arrow is clicked again", async ({ app }) => {
  const more = app.locator('.tool-more').first();
  const menu = app.locator('.context-menu');
  await more.click();
  await expect(menu).toBeVisible();
  await expect(more).toHaveClass(/open/);
  await more.click();
  await expect(menu).toHaveCount(0);
  await expect(more).not.toHaveClass(/open/);
  await more.click();
  await expect(menu).toBeVisible();
  // Another button's menu still opens with one click while this one is open.
  await app.locator('#snapshot').click();
  await expect(menu).toContainText('Download image');
  await app.locator('#snapshot').click();
  await expect(menu).toHaveCount(0);
});

test('draws a Fibonacci extension with three clicks and picks its levels', async ({ app }) => {
  const area = await plotArea(app);
  // From the Fibonacci group's menu.
  const group = app.locator('#sidebar .tool-group').filter({ has: app.locator('[data-tip^="Fibonacci retracement"]') });
  await group.locator('.tool-more').click();
  await app.locator('.context-menu .context-item', { hasText: 'Trend-based Fibonacci extension' }).click();

  // The move up, the pullback, then where the levels are measured from.
  await app.mouse.click(area.x + area.width * 0.3, area.y + area.height * 0.7);
  await app.mouse.click(area.x + area.width * 0.45, area.y + area.height * 0.35);
  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(0); // two clicks are not enough
  await app.mouse.click(area.x + area.width * 0.55, area.y + area.height * 0.55);
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Trend-based Fibonacci extension');
  // The group's button now shows the extension, for the next time.
  await expect(app.locator('#sidebar .tool[data-tip^="Trend-based Fibonacci extension"]')).toHaveCount(1);

  // The tooltips move a button's title to data-tip once it has been pointed at.
  const levelsButton = app.locator('#styleBar .sb-button[title="Levels and trend line"], #styleBar .sb-button[data-tip="Levels and trend line"]');
  // Its levels (it is selected once drawn): the extension's own list (1.618, 4.236…), not the retracement's.
  await expect(app.locator('#styleBar')).toBeVisible();
  await levelsButton.click();
  const menu = app.locator('#styleBar .levels-menu');
  const level = (v: string) => menu.locator('label:not(.hidden)', { hasText: new RegExp(`^${v.replace('.', '\\.')}$`) }).locator('input');
  await expect(level('1.618')).toBeChecked();
  await expect(level('4.236')).not.toBeChecked();
  await level('4.236').check();
  await expect(level('4.236')).toBeChecked();
  await app.keyboard.press('Escape');

  // Undo takes the level back off.
  await app.locator('#undo').click();
  if (!(await app.locator('#styleBar').isVisible())) await rows.first().click();
  await levelsButton.click();
  await expect(level('4.236')).not.toBeChecked();
  await expect(level('1.618')).toBeChecked();
});

test('draws a fixed range volume profile, sets its rows, and keeps it after a reload', async ({ app }) => {
  const area = await plotArea(app);
  // From the measuring tools' group (long, short, ranges), as in TradingView.
  const group = app.locator('#sidebar .tool-group').filter({ has: app.locator('[data-tip^="Long position"]') });
  await group.locator('.tool-more').click();
  await app.locator('.context-menu .context-item', { hasText: 'Fixed range volume profile' }).click();
  await app.mouse.click(area.x + area.width * 0.3, area.y + area.height * 0.5);
  await app.mouse.click(area.x + area.width * 0.6, area.y + area.height * 0.5);

  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Fixed range volume profile');

  // Selected once drawn: its colors and settings in the style bar, not a text or font.
  const bar = app.locator('#styleBar');
  await expect(bar).toBeVisible();
  const tip = (t: string) => bar.locator(`.sb-button[title="${t}"], .sb-button[data-tip="${t}"]`);
  await expect(tip('Up volume color')).toBeVisible();
  await expect(tip('Down volume color')).toBeVisible();
  await expect(tip('Text on the drawing')).toBeHidden();
  await tip('Rows, value area and width').click();
  const field = (name: string) => bar.locator(`.profile-menu input[name="${name}"]`);
  await expect(field('rows')).toHaveValue('24');
  await expect(field('valueArea')).toHaveValue('70');
  await expect(field('widthPct')).toHaveValue('30');
  await field('rows').fill('12');
  await field('rows').press('Enter');
  // More than 100% is brought back to 100.
  await tip('Rows, value area and width').click();
  await field('valueArea').fill('150');
  await field('valueArea').press('Enter');
  await tip('Rows, value area and width').click();
  await expect(field('rows')).toHaveValue('12');
  await expect(field('valueArea')).toHaveValue('100');

  // Undo takes the value area back, then the rows.
  await app.keyboard.press('Escape');
  await rows.first().click();
  await app.keyboard.press('ControlOrMeta+KeyZ');
  await app.keyboard.press('ControlOrMeta+KeyZ');
  if (!(await bar.isVisible())) await rows.first().click();
  await tip('Rows, value area and width').click();
  await expect(field('rows')).toHaveValue('24');
  await expect(field('valueArea')).toHaveValue('70');
  await app.keyboard.press('ControlOrMeta+Shift+KeyZ');
  await app.keyboard.press('Escape');

  // Saved with the symbol's drawings, settings included.
  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await showDrawingsList(app);
  await expect(rows).toHaveCount(1);
  await rows.first().click();
  await tip('Rows, value area and width').click();
  await expect(field('rows')).toHaveValue('12');
  await app.keyboard.press('Escape');
  await rows.first().click();
  await app.keyboard.press('Delete');
  await expect(rows).toHaveCount(0);
});

test('a rectangle gets a middle line from its bar, kept after a reload', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+R');
  await app.mouse.click(area.x + area.width * 0.3, area.y + area.height * 0.3);
  await app.mouse.click(area.x + area.width * 0.6, area.y + area.height * 0.6);

  const bar = app.locator('#styleBar');
  await expect(bar).toBeVisible();
  const mid = bar.locator('.sb-button[title="Middle line"], .sb-button[data-tip="Middle line"]');
  await expect(mid).toBeVisible();
  await expect(mid).not.toHaveClass(/active/);
  await mid.click();
  await expect(mid).toHaveClass(/active/);

  // Not offered on other drawings: a trend line's bar has no middle line.
  await app.keyboard.press('Escape');
  await app.keyboard.press('Alt+T');
  await app.mouse.click(area.x + area.width * 0.2, area.y + area.height * 0.8);
  await app.mouse.click(area.x + area.width * 0.25, area.y + area.height * 0.7);
  await expect(bar).toBeVisible();
  await expect(mid).toBeHidden();

  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await showDrawingsList(app);
  await app.locator('#drawingsList .dl-name', { hasText: 'Rectangle' }).click();
  await expect(mid).toHaveClass(/active/);
});

test('a rectangle is reshaped from its corners and the middle of each side', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+R');
  const left = area.x + area.width * 0.3;
  const right = area.x + area.width * 0.6;
  const top = area.y + area.height * 0.3;
  const bottom = area.y + area.height * 0.6;
  await app.mouse.click(left, top);
  await app.mouse.click(right, bottom);
  await expect(app.locator('#styleBar')).toBeVisible();

  const chart = app.locator('.chart-panel.active .chart');
  const cursorAt = async (x: number, y: number) => {
    await app.mouse.move(x, y);
    return chart.evaluate((el) => el.style.cursor);
  };
  const midY = (top + bottom) / 2;
  // The right side's middle: a left-right resize; the top's middle: up-down; a corner: a hand.
  expect(await cursorAt(right, midY)).toBe('ew-resize');
  expect(await cursorAt((left + right) / 2, top)).toBe('ns-resize');
  expect(await cursorAt(right, top)).toBe('pointer');

  // Dragging the right side's middle moves only that side: the box gets wider, not taller.
  await app.mouse.move(right, midY);
  await app.mouse.down();
  const wider = right + 120;
  await app.mouse.move(wider, midY + 40, { steps: 6 });
  await app.mouse.up();
  await expect.poll(() => cursorAt(wider, midY)).toBe('ew-resize');
  expect(await cursorAt(wider, top)).toBe('pointer');
  expect(await cursorAt(wider, bottom)).toBe('pointer');

  // Dragging the top-right corner (not one of the two placed points) moves the top and the right.
  await app.mouse.move(wider, top);
  await app.mouse.down();
  await app.mouse.move(wider - 60, top - 50, { steps: 6 });
  await app.mouse.up();
  expect(await cursorAt(wider - 60, top - 50)).toBe('pointer');
  expect(await cursorAt(left, top - 50)).toBe('pointer');
  expect(await cursorAt(wider - 60, bottom)).toBe('pointer');
});

test('a small rectangle has only its corner handles and is moved from its side', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+R');
  const left = area.x + area.width * 0.4;
  const top = area.y + area.height * 0.4;
  await app.mouse.click(left, top);
  await app.mouse.click(left + 30, top + 30);
  await expect(app.locator('#styleBar')).toBeVisible();
  const chart = app.locator('.chart-panel.active .chart');
  // The middle of the left side: no handle there on a 30 px box, so it moves the box.
  await app.mouse.move(left, top + 15);
  await expect.poll(() => chart.evaluate((el) => el.style.cursor)).toBe('move');
  await app.mouse.move(left + 30, top + 30);
  await expect.poll(() => chart.evaluate((el) => el.style.cursor)).toBe('pointer');
});

test('with the magnet the crosshair lines snap onto a candle, and the cross stays on the mouse', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+T');
  const chartTop = await app.locator('.chart-panel.active .chart').evaluate((el) => el.getBoundingClientRect().top);
  const lineY = async () => app.locator('.chart-panel.active .crosshair-line.horizontal').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
  const y = area.y + 40;
  await app.mouse.move(area.x + area.width * 0.5, y);
  await app.mouse.move(area.x + area.width * 0.5 + 1, y);
  await expect.poll(async () => Math.abs((await lineY()) - (y - chartTop))).toBeLessThanOrEqual(1);
  const cursor = await app.locator('.chart-panel.active .chart').evaluate((el) => getComputedStyle(el).cursor);

  // ⌘/Ctrl held: the magnet. Far above the candles the line jumps down onto the nearest high,
  // at once (no mouse move needed); the pointer stays the cross on the mouse.
  await app.keyboard.down('ControlOrMeta');
  await expect.poll(async () => (await lineY()) - (y - chartTop)).toBeGreaterThan(5);
  expect(await app.locator('.chart-panel.active .chart').evaluate((el) => getComputedStyle(el).cursor)).toBe(cursor);
  await app.keyboard.up('ControlOrMeta');
  await expect.poll(async () => Math.abs((await lineY()) - (y - chartTop))).toBeLessThanOrEqual(1);
  await app.keyboard.press('Escape');
});

test('a removed indicator comes back with its own settings; Reset to defaults brings the built-in ones', async ({ app }) => {
  const addSessions = async () => {
    await app.keyboard.press('/');
    await app.keyboard.type('sessions');
    await app.keyboard.press('Enter');
    await app.keyboard.press('Escape');
  };
  const row = app.locator('.indicator-row', { hasText: 'Sessions' });
  const settings = app.locator('.chart-panel.active .indicator-settings');
  const colors = settings.locator('.session-row input[type="color"]');
  const values = () => colors.evaluateAll((list) => list.map((x) => (x as HTMLInputElement).value));
  await addSessions();
  await row.dblclick();
  const builtIn = await values();
  // Own colors on the first session's lines and fill.
  await colors.nth(0).fill('#123456');
  await colors.nth(1).fill('#abcdef');
  const mine = await values();
  expect(mine.slice(0, 2)).toEqual(['#123456', '#abcdef']);
  // Removed by mistake, added again: as it was.
  await row.hover();
  await row.locator('.ind-remove').click();
  await expect(row).toHaveCount(0);
  await addSessions();
  await row.dblclick();
  expect(await values()).toEqual(mine);
  // Also after a reload.
  await app.reload();
  await row.hover();
  await row.locator('.ind-remove').click();
  await addSessions();
  await row.dblclick();
  expect(await values()).toEqual(mine);
  // The reset: the built-in colors on the chart, and on the next one added.
  await settings.getByRole('button', { name: 'Reset to defaults' }).click();
  await expect(settings).toBeVisible();
  expect(await values()).toEqual(builtIn);
  await row.hover();
  await row.locator('.ind-remove').click();
  await addSessions();
  await row.dblclick();
  expect(await values()).toEqual(builtIn);
});

test('indicator settings come in titled cards, with switches for on and off', async ({ app }) => {
  for (const q of ['moving averages', 'killzones', 'previous day']) {
    await app.keyboard.press('/');
    await app.keyboard.type(q);
    await app.keyboard.press('Enter');
    await app.keyboard.press('Escape');
  }
  const panel = app.locator('.chart-panel.active .indicator-settings');
  const open = async (name: string) => {
    await app.locator('.indicator-legend:not(.in-pane) .indicator-row', { hasText: name }).first().dblclick();
    await expect(panel).toBeVisible();
  };
  await open('Moving Averages');
  await expect(panel.locator('h3')).toHaveText(['Inputs', 'Style', 'Lines']);
  await expect(panel.locator('input[type="checkbox"]:not([role="switch"])')).toHaveCount(0);
  // A line's switch turns it off.
  const first = panel.locator('.ma-line').nth(1);
  await expect(first.locator('input.switch')).toBeChecked();
  await first.locator('input.switch').click();
  await expect(first).toHaveClass(/off/);
  await app.keyboard.press('Escape');

  await open('Killzones');
  await expect(panel.locator('h3')).toHaveText(['Killzones']);
  await expect(panel.locator('input[type="checkbox"]:not([role="switch"])')).toHaveCount(0);
  await app.keyboard.press('Escape');

  await open('PDH');
  await expect(panel.locator('h3')).toHaveText(['Periods', 'Style']);
  await expect(panel.locator('.setting', { hasText: 'Past periods' }).locator('input.switch')).not.toBeChecked();
});

// --- group 1 of TradingView's drawing tools -----------------------------------------------

/** Picks a tool from its group's menu; groups by their place in the toolbar (TOOL_GROUPS). */
async function pickFromGroup(app: Page, group: 'fib' | 'patterns' | 'shapes' | 'brush' | 'measure' | 'notes', name: string): Promise<void> {
  const index = { fib: 2, patterns: 3, shapes: 4, brush: 5, measure: 6, notes: 7 }[group];
  await app.locator('#sidebar .tool-group').nth(index).locator('.tool-more').click();
  // The name as the menu starts it ("Rectangle" is not "Rotated rectangle").
  await app.locator('.context-menu .context-item', { hasText: new RegExp(`^${name}`) }).first().click();
}

/** A style bar button by its name (the tooltips move a title to data-tip once pointed at). */
const barButton = (app: Page, name: string) => app.locator(`#styleBar .sb-button[title="${name}"], #styleBar .sb-button[data-tip="${name}"]`);

test('draws a path click by click, ended by a click on its last point, with or without its arrow', async ({ app }) => {
  const area = await plotArea(app);
  const at = (fx: number, fy: number) => [area.x + area.width * fx, area.y + area.height * fy] as const;
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+P');
  await app.mouse.click(...at(0.3, 0.6));
  await app.mouse.click(...at(0.4, 0.4));
  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(0); // still being drawn
  await app.mouse.click(...at(0.5, 0.5));
  await app.mouse.click(...at(0.5, 0.5)); // the last point again: done
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Path');

  // Selected once drawn: the arrowhead is on, and can be turned off.
  const arrow = barButton(app, 'Arrow at the end');
  await expect(arrow).toHaveClass(/active/);
  await arrow.click();
  await expect(arrow).not.toHaveClass(/active/);
  await app.locator('#undo').click();
  await expect(arrow).toHaveClass(/active/);

  // Enter ends one too; Esc drops one being drawn.
  await app.keyboard.press('Alt+P');
  await app.mouse.click(...at(0.6, 0.6));
  await app.mouse.click(...at(0.7, 0.4));
  await app.keyboard.press('Enter');
  await expect(rows).toHaveCount(2);
  await app.keyboard.press('Alt+P');
  await app.mouse.click(...at(0.6, 0.3));
  await app.mouse.click(...at(0.7, 0.2));
  await app.keyboard.press('Escape');
  await expect(rows).toHaveCount(2);

  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await showDrawingsList(app);
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(2);
});

test('an anchored VWAP from a picked bar, with bands kept after a reload', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+W');
  await app.mouse.click(area.x + area.width * 0.4, area.y + area.height * 0.5);
  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Anchored VWAP');

  await barButton(app, 'Bands (standard deviations)').click();
  const band = (k: number) => app.locator(`#styleBar .bands-menu input[name="band${k}"]`);
  await expect(band(1)).not.toBeChecked();
  await band(1).check();
  await band(2).check();
  await app.keyboard.press('Escape');

  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await showDrawingsList(app);
  await app.locator('#drawingsList .dl-name').first().click();
  await barButton(app, 'Bands (standard deviations)').click();
  await expect(band(1)).toBeChecked();
  await expect(band(2)).toBeChecked();
  await expect(band(3)).not.toBeChecked();
});

test('the date and price range and the anchored volume profile come from the measuring group', async ({ app }) => {
  const area = await plotArea(app);
  await pickFromGroup(app, 'measure', 'Date and price range');
  await app.mouse.click(area.x + area.width * 0.3, area.y + area.height * 0.6);
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.4);
  await pickFromGroup(app, 'measure', 'Anchored volume profile');
  await app.mouse.click(area.x + area.width * 0.6, area.y + area.height * 0.5);

  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Anchored volume profile'); // front first
  await expect(rows.nth(1)).toContainText('Date and price range');
  // The anchored profile has the fixed range one's settings.
  await expect(barButton(app, 'Rows, value area and width')).toBeVisible();
  await expect(barButton(app, 'Up volume color')).toBeVisible();
});

test('the highlighter draws thick strokes one after another, with its own widths', async ({ app }) => {
  const area = await plotArea(app);
  await pickFromGroup(app, 'brush', 'Highlighter');
  const stroke = async (y: number) => {
    await app.mouse.move(area.x + area.width * 0.3, area.y + area.height * y);
    await app.mouse.down();
    for (let i = 1; i <= 10; i++) await app.mouse.move(area.x + area.width * 0.3 + i * 12, area.y + area.height * y + (i % 3) * 4);
    await app.mouse.up();
  };
  // Its widths, not the line widths, before the first stroke.
  await expect(barButton(app, '12px')).toHaveClass(/active/);
  await expect(barButton(app, '1px')).toBeHidden();
  await barButton(app, '16px').click();
  await stroke(0.4);
  await stroke(0.6);
  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Highlighter');
  // Delete takes the last stroke away; the highlighter stays on.
  await app.keyboard.press('Delete');
  await expect(rows).toHaveCount(1);
  await app.keyboard.press('Escape');
  await rows.first().click();
  await expect(barButton(app, '16px')).toHaveClass(/active/);
});

test('arrow marks stand on a candle, with a word at their tail', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+U');
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.2);
  await app.keyboard.press('Alt+D');
  await app.mouse.click(area.x + area.width * 0.6, area.y + area.height * 0.9);
  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText('Arrow mark down');
  await expect(rows.nth(1)).toContainText('Arrow mark up');

  // Its text: no place to pick (it goes at the tail).
  await barButton(app, 'Text on the drawing').click();
  await expect(app.locator('#styleBar .label-grid')).toBeHidden();
  await app.locator('#styleBar .label-menu input[type="text"]').fill('BOS');
  await app.keyboard.press('Enter');
  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await showDrawingsList(app);
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(2);
  await app.locator('#drawingsList .dl-name').nth(0).click();
  await barButton(app, 'Text on the drawing').click();
  await expect(app.locator('#styleBar .label-menu input[type="text"]')).toHaveValue('BOS');
});

test('a note, a callout and a price label: typed in place, kept after a reload', async ({ app }) => {
  const area = await plotArea(app);
  const editor = app.locator('.text-editor');
  await pickFromGroup(app, 'notes', 'Note');
  await app.mouse.click(area.x + area.width * 0.3, area.y + area.height * 0.4);
  await expect(editor).toBeFocused();
  await app.keyboard.type('Asia high taken');
  await app.keyboard.press('Enter');

  await pickFromGroup(app, 'notes', 'Callout');
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await expect(editor).toHaveCount(0); // the second click places the box
  await app.mouse.click(area.x + area.width * 0.55, area.y + area.height * 0.3);
  await expect(editor).toBeFocused();
  await app.keyboard.type('London sweep');
  await app.keyboard.press('Enter');

  await pickFromGroup(app, 'notes', 'Price label');
  await app.mouse.click(area.x + area.width * 0.7, area.y + area.height * 0.6);

  // A note or callout left empty is not kept.
  await pickFromGroup(app, 'notes', 'Note');
  await app.mouse.click(area.x + area.width * 0.2, area.y + area.height * 0.7);
  await expect(editor).toBeFocused();
  await app.keyboard.press('Enter');

  await showDrawingsList(app);
  const details = app.locator('#drawingsList .dl-detail');
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(3);
  await expect(details.nth(2)).toHaveText('Asia high taken');
  await expect(details.nth(1)).toHaveText('London sweep');
  await expect(details.nth(0)).toHaveText(/^\d[\d,.]*$/); // the price

  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await showDrawingsList(app);
  await expect(app.locator('#drawingsList .dl-detail').nth(1)).toHaveText('London sweep');
});

test('a trend line shows its figures with the info option, kept after a reload', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+T');
  await app.mouse.click(area.x + area.width * 0.3, area.y + area.height * 0.7);
  await app.mouse.click(area.x + area.width * 0.6, area.y + area.height * 0.3);
  const info = barButton(app, 'Info: price change, bars, time and angle');
  await expect(info).not.toHaveClass(/active/);
  await info.click();
  await expect(info).toHaveClass(/active/);
  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await showDrawingsList(app);
  await app.locator('#drawingsList .dl-name').first().click();
  await expect(barButton(app, 'Info: price change, bars, time and angle')).toHaveClass(/active/);
  // Not on a horizontal line.
  await app.keyboard.press('Escape');
  await app.keyboard.press('Alt+H');
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await expect(app.locator('#styleBar')).toBeVisible();
  await expect(barButton(app, 'Info: price change, bars, time and angle')).toBeHidden();
});

test('a tool starred in its menu shows in the favorites bar, a click there picks it, and it stays after a reload', async ({ app }) => {
  const bar = app.locator('#favoritesBar');
  const favorite = (id: string) => bar.locator(`.fav-tool[data-tool="${id}"]`);
  const toggle = app.locator('#sidebar .favorites-toggle');
  // Nothing starred: no bar, and the toolbar's star says how to add one.
  await expect(bar).toBeHidden();
  await expect(toggle).toHaveAttribute('data-tip', /star a tool/);

  // The lines menu: the star leaves the menu open and the tool not picked.
  await app.locator('#sidebar .tool-group').nth(1).locator('.tool-more').click();
  const row = app.locator('.context-row', { hasText: 'Horizontal line' });
  await row.hover();
  await row.locator('.context-star').click();
  await expect(row.locator('.context-star')).toHaveAttribute('aria-pressed', 'true');
  await expect(app.locator('.context-menu')).toBeVisible();
  await app.keyboard.press('Escape');
  await expect(bar).toBeVisible();
  await expect(bar.locator('.fav-tool')).toHaveCount(1);

  // The shapes' group (the rectangle's) is starred from its right-click menu too.
  await app.locator('#sidebar .tool-group').nth(4).click({ button: 'right' });
  await app.locator('.context-row', { hasText: /^Rectangle/ }).locator('.context-star').click();
  await app.keyboard.press('Escape');
  // In the toolbar's order.
  await expect(bar.locator('.fav-tool')).toHaveCount(2);
  expect(await bar.locator('.fav-tool').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.tool))).toEqual(['hline', 'rect']);

  // One click picks the tool (the toolbar's button too); a second goes back to the cursor.
  await favorite('rect').click();
  await expect(favorite('rect')).toHaveClass(/active/);
  await expect(app.locator('#sidebar .tool-group').nth(4).locator('.tool')).toHaveClass(/active/);
  const area = await plotArea(app);
  await app.mouse.click(area.x + area.width * 0.3, area.y + area.height * 0.3);
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await showDrawingsList(app);
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(1);
  await app.keyboard.press('Escape');
  await favorite('hline').click();
  await expect(favorite('hline')).toHaveClass(/active/);
  await favorite('hline').click();
  await expect(favorite('hline')).not.toHaveClass(/active/);
  await expect(app.locator('#sidebar .tool-group').first().locator('.tool')).toHaveClass(/active/);

  // Kept after a reload.
  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await expect(bar.locator('.fav-tool')).toHaveCount(2);

  // The toolbar's star hides and shows the bar; hidden is remembered too.
  await toggle.click();
  await expect(bar).toBeHidden();
  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await expect(bar).toBeHidden();
  await toggle.click();
  await expect(bar).toBeVisible();

  // A right-click on a favorite takes it off.
  await favorite('rect').click({ button: 'right' });
  await app.locator('.context-menu').getByText('Remove from favorites').click();
  await expect(bar.locator('.fav-tool')).toHaveCount(1);
  // Unstarring the last one in its menu leaves no bar.
  await app.locator('#sidebar .tool-group').nth(1).locator('.tool-more').click();
  await app.locator('.context-row', { hasText: 'Horizontal line' }).locator('.context-star').click();
  await app.keyboard.press('Escape');
  await expect(bar).toBeHidden();
});

// --- drawing tools, group 2 ---------------------------------------------------------------

/** Clicks at shares of the chart's plot area. */
async function clickAt(app: Page, ...points: [number, number][]): Promise<void> {
  const area = await plotArea(app);
  for (const [fx, fy] of points) await app.mouse.click(area.x + area.width * fx, area.y + area.height * fy);
}

test('a pitchfork from three clicks: its style switched to Schiff and its levels picked, kept after a reload', async ({ app }) => {
  await pickFromGroup(app, 'fib', 'Pitchfork');
  await clickAt(app, [0.2, 0.7], [0.35, 0.3]);
  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(0); // two clicks are not enough
  await clickAt(app, [0.45, 0.6]);
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Pitchfork');
  await expect(app.locator('#drawingsList .dl-row').first()).toContainText('Original (Andrews)');

  // Selected once drawn: its style, and its levels (no trend line to turn off).
  const style = app.locator('#styleBar .select-box:has(select[name="variant"]) .select-button');
  await expect(style).toHaveText('Original (Andrews)');
  await style.click();
  await app.getByRole('option', { name: 'Schiff', exact: true }).click();
  await expect(style).toHaveText('Schiff');
  await expect(app.locator('#drawingsList .dl-row').first()).toContainText('Schiff');
  await barButton(app, 'Levels').click();
  const menu = app.locator('#styleBar .levels-menu');
  const level = (v: string) => menu.locator('label:not(.hidden)', { hasText: new RegExp(`^${v.replace('.', '\\.')}$`) }).locator('input');
  await expect(level('0.5')).toBeChecked();
  await expect(level('1')).toBeChecked();
  await expect(level('0.25')).not.toBeChecked();
  await expect(menu.locator('.levels-trend')).toBeHidden();
  await level('0.25').check();
  await app.keyboard.press('Escape');

  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await showDrawingsList(app);
  await expect(app.locator('#drawingsList .dl-row').first()).toContainText('Schiff');
  await app.locator('#drawingsList .dl-name').first().click();
  await barButton(app, 'Levels').click();
  await expect(level('0.25')).toBeChecked();
});

test('the regression trend, Fibonacci channel, time zones and trend-based time from the Fibonacci group', async ({ app }) => {
  await pickFromGroup(app, 'fib', 'Regression trend');
  await clickAt(app, [0.2, 0.5], [0.45, 0.5]);
  await pickFromGroup(app, 'fib', 'Fibonacci channel');
  await clickAt(app, [0.5, 0.7], [0.7, 0.6], [0.7, 0.4]);
  await pickFromGroup(app, 'fib', 'Fibonacci time zones');
  await clickAt(app, [0.1, 0.2], [0.14, 0.2]);
  // Its levels are the Fibonacci numbers, with the trend line between its points.
  await barButton(app, 'Levels and trend line').click();
  const menu = app.locator('#styleBar .levels-menu');
  await expect(menu.locator('label:not(.hidden)', { hasText: /^13$/ }).locator('input')).toBeChecked();
  await expect(menu.locator('.levels-trend')).toBeVisible();
  await app.keyboard.press('Escape');
  await pickFromGroup(app, 'fib', 'Trend-based Fibonacci time');
  await clickAt(app, [0.6, 0.2], [0.65, 0.1]);
  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(3);
  await clickAt(app, [0.68, 0.25]);
  await expect(rows).toHaveCount(4);
  expect(await rows.allTextContents()).toEqual(['Trend-based Fibonacci time', 'Fibonacci time zones', 'Fibonacci channel', 'Regression trend']);

  // A Fibonacci channel's levels have no trend line; the regression trend has a fill.
  await rows.nth(2).click();
  await barButton(app, 'Levels').click();
  await expect(menu.locator('label:not(.hidden)', { hasText: /^4\.236$/ })).toHaveCount(1);
  await expect(menu.locator('.levels-trend')).toBeHidden();
  await app.keyboard.press('Escape');
  await rows.nth(3).click();
  await expect(barButton(app, 'Fill color')).toBeVisible();
});

test('shapes from the rectangle group: rotated rectangle, circle, ellipse, triangle, each picked by a click inside', async ({ app }) => {
  await pickFromGroup(app, 'shapes', 'Rotated rectangle');
  await clickAt(app, [0.1, 0.6], [0.25, 0.3], [0.28, 0.38]);
  await pickFromGroup(app, 'shapes', 'Circle');
  await clickAt(app, [0.42, 0.5], [0.48, 0.5]);
  await pickFromGroup(app, 'shapes', 'Ellipse');
  await clickAt(app, [0.55, 0.3], [0.7, 0.6]);
  await pickFromGroup(app, 'shapes', 'Triangle');
  await clickAt(app, [0.75, 0.7], [0.85, 0.3]);
  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(3); // the triangle needs a third click
  await clickAt(app, [0.95, 0.7]);
  await expect(rows).toHaveCount(4);
  // The group's button shows the triangle now, for the next time.
  await expect(app.locator('#sidebar .tool[data-tip^="Triangle"]')).toHaveCount(1);

  // A click inside each selects it (its row lights up), with its border and fill colors.
  const selected = app.locator('#drawingsList .dl-row.current .dl-name');
  for (const [at, name] of [
    [[0.2, 0.45], 'Rotated rectangle'],
    [[0.44, 0.5], 'Circle'],
    [[0.62, 0.45], 'Ellipse'],
    [[0.85, 0.6], 'Triangle'],
  ] as [[number, number], string][]) {
    await app.keyboard.press('Escape');
    await clickAt(app, at);
    await expect(selected).toHaveText(name);
    await expect(barButton(app, 'Fill color')).toBeVisible();
  }
  // Outside them, nothing.
  await clickAt(app, [0.35, 0.9]);
  await expect(selected).toHaveCount(0);
});

test('Elliott waves and harmonic patterns are clicked out point by point; Esc drops one half drawn', async ({ app }) => {
  // Each has a star in its menu, for the favorites bar.
  await app.locator('#sidebar .tool-group').nth(3).locator('.tool-more').click();
  await expect(app.locator('.context-menu .context-star')).toHaveCount(4);
  await app.keyboard.press('Escape');

  await pickFromGroup(app, 'patterns', 'XABCD pattern');
  await clickAt(app, [0.05, 0.8], [0.12, 0.3], [0.17, 0.6], [0.22, 0.4]);
  await showDrawingsList(app);
  const rows = app.locator('#drawingsList .dl-name');
  await expect(rows).toHaveCount(0);
  await clickAt(app, [0.28, 0.75]);
  await expect(rows).toHaveCount(1);
  await pickFromGroup(app, 'patterns', 'ABCD pattern');
  await clickAt(app, [0.33, 0.3], [0.4, 0.7], [0.45, 0.5], [0.52, 0.85]);
  await pickFromGroup(app, 'patterns', 'Elliott impulse wave');
  await clickAt(app, [0.56, 0.85], [0.6, 0.6], [0.64, 0.72], [0.72, 0.25], [0.76, 0.45]);
  await expect(rows).toHaveCount(2);
  await clickAt(app, [0.82, 0.15]);
  await expect(rows).toHaveCount(3);
  // The labels' size is the style bar's font size.
  await expect(app.locator('#styleBar .select-box:has(select[title="Font size"])')).toBeVisible();

  await pickFromGroup(app, 'patterns', 'Elliott correction wave');
  await clickAt(app, [0.82, 0.15], [0.88, 0.5]);
  await app.keyboard.press('Escape');
  await expect(rows).toHaveCount(3);
  await pickFromGroup(app, 'patterns', 'Elliott correction wave');
  await clickAt(app, [0.82, 0.15], [0.88, 0.5], [0.92, 0.35], [0.97, 0.7]);
  await expect(rows).toHaveCount(4);
  expect(await rows.allTextContents()).toEqual(['Elliott correction wave (A-B-C)', 'Elliott impulse wave (1-2-3-4-5)', 'ABCD pattern', 'XABCD pattern']);

  // Picked again by a click on a leg, and kept after a reload.
  await app.keyboard.press('Escape');
  await clickAt(app, [0.085, 0.55]); // on X–A
  await expect(app.locator('#drawingsList .dl-row.current .dl-name')).toHaveText('XABCD pattern');
  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await showDrawingsList(app);
  await expect(app.locator('#drawingsList .dl-name')).toHaveCount(4);
});

/** The drawings saved for the chart on screen (the made-up BTCUSDT), from IndexedDB. */
type Saved = { type: string; time?: number; p1?: { time: number }; p2?: { time: number }; points?: { time: number }[] };

async function savedDrawings(app: Page): Promise<Saved[]> {
  return app.evaluate(
    () =>
      new Promise<Saved[]>((resolve) => {
        const r = indexedDB.open('chartdesk', 1);
        r.onsuccess = () => {
          const tx = r.result.transaction('drawings', 'readonly');
          const all = tx.objectStore('drawings').getAll();
          all.onsuccess = () => resolve((all.result as Saved[][]).flat());
        };
      }),
  );
}

test('drawing points stay under the mouse between bars; bar-bound tools and the magnet snap to a bar', async ({ app }) => {
  const area = await plotArea(app);
  const at = (fx: number, fy: number) => [area.x + area.width * fx, area.y + area.height * fy] as const;
  const onBar = (time: number) => time % 3600 === 0; // the made-up market's 1h bars
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });

  await pickFromGroup(app, 'patterns', 'ABCD pattern');
  await clickAt(app, [0.301, 0.3], [0.413, 0.7], [0.527, 0.5], [0.639, 0.8]);
  await app.keyboard.press('Alt+T');
  await app.mouse.click(...at(0.211, 0.4));
  await app.mouse.click(...at(0.287, 0.6));
  await app.keyboard.press('Alt+V');
  await app.mouse.click(...at(0.733, 0.5));
  await expect.poll(async () => (await savedDrawings(app)).length).toBe(3);

  const saved = await savedDrawings(app);
  const abcd = saved.find((d) => d.type === 'abcd')!;
  const trend = saved.find((d) => d.type === 'trend')!;
  const vline = saved.find((d) => d.type === 'vline')!;
  // The old code put every point on a bar's time, a jump of up to half a bar from the mouse.
  expect(abcd.points!.filter((p) => onBar(p.time))).toEqual([]);
  expect([trend.p1!.time, trend.p2!.time].filter(onBar)).toEqual([]);
  expect(onBar(vline.time!)).toBe(true);

  // With the magnet on, points go to a bar (its O/H/L/C) again.
  await app.locator('#sidebar button[title^="Magnet"], #sidebar button[data-tip^="Magnet"]').click();
  await app.keyboard.press('Alt+T');
  await app.mouse.click(...at(0.351, 0.45));
  await app.mouse.click(...at(0.447, 0.55));
  await expect.poll(async () => (await savedDrawings(app)).length).toBe(4);
  const trends = (await savedDrawings(app)).filter((d) => d.type === 'trend');
  const snapped = trends.find((d) => d.p1!.time !== trend.p1!.time)!;
  expect(onBar(snapped.p1!.time) && onBar(snapped.p2!.time)).toBe(true);
});

/** How many pixels of a color (within a little) the chart's canvases hold around a point on the page. */
async function colorPixels(app: Page, at: { x: number; y: number }, rgb: [number, number, number]): Promise<number> {
  return app.evaluate(
    ({ at, rgb }) => {
      let n = 0;
      for (const c of document.querySelectorAll<HTMLCanvasElement>('.chart-panel.active .chart canvas')) {
        const r = c.getBoundingClientRect();
        if (at.x < r.left || at.x > r.right || at.y < r.top || at.y > r.bottom || !c.width || !c.height) continue;
        const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        for (let i = 0; i < data.length; i += 4) {
          if (Math.abs(data[i] - rgb[0]) < 6 && Math.abs(data[i + 1] - rgb[1]) < 6 && Math.abs(data[i + 2] - rgb[2]) < 6 && data[i + 3] > 200) n++;
        }
      }
      return n;
    },
    { at, rgb },
  );
}

test('a long position shows its target, entry and stop on the price scale; selected, its span and times on the scales', async ({ app }) => {
  const area = await plotArea(app);
  const priceScale = { x: area.x + area.width + 20, y: area.y + area.height / 2 };
  const timeScale = { x: area.x + area.width / 2, y: area.y + area.height + 12 };
  const stopRed: [number, number, number] = [0xef, 0x53, 0x50];
  const blue: [number, number, number] = [0x29, 0x62, 0xff];
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  const redBefore = await colorPixels(app, priceScale, stopRed);
  expect(await colorPixels(app, timeScale, blue)).toBe(0);

  await app.keyboard.press('Alt+L');
  await app.mouse.click(area.x + area.width * 0.45, area.y + area.height * 0.55);
  await app.mouse.move(area.x + area.width * 0.2, area.y + area.height * 0.2);
  // Selected (as placed): the stop's label on the price scale, the start and end times in blue.
  await expect.poll(() => colorPixels(app, priceScale, stopRed)).toBeGreaterThan(redBefore + 200);
  await expect.poll(() => colorPixels(app, timeScale, blue)).toBeGreaterThan(500);

  // Not selected: the prices stay, the times go.
  await app.keyboard.press('Escape');
  await app.mouse.click(area.x + area.width * 0.9, area.y + area.height * 0.95);
  await app.mouse.move(area.x + area.width * 0.2, area.y + area.height * 0.2);
  await expect.poll(() => colorPixels(app, timeScale, blue)).toBe(0);
  expect(await colorPixels(app, priceScale, stopRed)).toBeGreaterThan(redBefore + 200);
});

test('a selected rectangle shows its top and bottom on the price scale and its start and end on the time scale, in blue', async ({ app }) => {
  const area = await plotArea(app);
  const priceScale = { x: area.x + area.width + 20, y: area.y + area.height / 2 };
  const timeScale = { x: area.x + area.width / 2, y: area.y + area.height + 12 };
  const blue: [number, number, number] = [0x29, 0x62, 0xff];
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  expect(await colorPixels(app, priceScale, blue)).toBe(0);
  expect(await colorPixels(app, timeScale, blue)).toBe(0);

  await app.keyboard.press('Alt+R');
  await app.mouse.click(area.x + area.width * 0.45, area.y + area.height * 0.35);
  await app.mouse.click(area.x + area.width * 0.6, area.y + area.height * 0.5);
  await app.mouse.move(area.x + area.width * 0.2, area.y + area.height * 0.8);
  // Selected (as placed): two price labels and two time labels in the selection's blue.
  await expect.poll(() => colorPixels(app, priceScale, blue)).toBeGreaterThan(1000);
  await expect.poll(() => colorPixels(app, timeScale, blue)).toBeGreaterThan(500);

  // Not selected: nothing on the scales (its prices are not levels like a horizontal line's).
  await app.keyboard.press('Escape');
  await app.mouse.click(area.x + area.width * 0.9, area.y + area.height * 0.95);
  await app.mouse.move(area.x + area.width * 0.2, area.y + area.height * 0.8);
  await expect.poll(() => colorPixels(app, priceScale, blue)).toBe(0);
  await expect.poll(() => colorPixels(app, timeScale, blue)).toBe(0);
});

test('a live price while the mouse rests on the chart keeps ⌥A and the bell at the mouse', async ({ app, market, browserName }) => {
  // Headless WebKit passes Playwright's mouse to the library without crosshair moves, so no
  // bell shows there at all (why "an alert line shows its price…" fails there too).
  test.skip(browserName === 'webkit', 'no crosshair moves from the mouse in headless WebKit');
  // The bell shows only once prices come live.
  await market.waitForStream('BTCUSDT', '1h');
  const area = await plotArea(app);
  const x = area.x + area.width * 0.2;
  const y = area.y + area.height * 0.3;
  await app.mouse.move(x, y);
  await app.mouse.move(x + 1, y);
  const bell = app.locator('.chart-panel.active [aria-label^="Add alert at"]');
  await expect(bell).toBeVisible();
  const atMouse = (await bell.getAttribute('aria-label'))!.replace('Add alert at ', '');

  // The library reports the crosshair again after a new price, with no mouse event: the old
  // code took that as the mouse gone, so ⌥A set the alert at the last price instead.
  market.sendPrice('BTCUSDT', '1h', 95_432.1);
  await app.waitForTimeout(400);
  await expect(bell).toBeVisible();
  await app.keyboard.press('Alt+A');
  await app.locator('#alerts').click();
  await expect(app.locator('#alertsPanel .alert-row')).toContainText(atMouse);
});

test('with the magnet the price label on the scale snaps where the crosshair line does: onto the candle, never onto an indicator line', async ({ app, browserName }) => {
  test.skip(browserName === 'webkit', 'headless WebKit gives the library no crosshair moves from Playwright’s mouse');
  // Moving averages on the chart: the library's own magnet also snapped its label to their lines.
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('/');
  await app.keyboard.type('moving averages');
  await app.keyboard.press('Enter');
  await app.keyboard.press('Escape');
  await expect(app.locator('.chart-panel.active .indicator-row')).toHaveCount(1);
  await app.keyboard.press('Alt+T');
  await app.keyboard.down('ControlOrMeta');

  const area = await plotArea(app);
  const chart = app.locator('.chart-panel.active .chart');
  const chartTop = await chart.evaluate((el) => el.getBoundingClientRect().top);
  const lineY = () => crosshairLineY(app);
  const labelY = () => crosshairLabelY(app, area.x + area.width);

  const off: string[] = [];
  let compared = 0;
  for (const share of [0.35, 0.7]) {
    const x = area.x + area.width * share;
    for (let y = area.y + 20; y < area.y + area.height - 20; y += 7) {
      await app.mouse.move(x, y);
      const [line, label] = [await lineY(), await labelY()];
      if (label === null) continue;
      compared++;
      if (Math.abs(line - label) > 2) off.push(`x ${share} y ${Math.round(y - chartTop)}: line ${line}, label ${label.toFixed(1)}`);
    }
  }
  await app.keyboard.up('ControlOrMeta');
  expect(compared).toBeGreaterThan(60);
  expect(off).toEqual([]);
});

/** Where the horizontal crosshair line is, from the chart's top. */
function crosshairLineY(app: Page): Promise<number> {
  return app.locator('.chart-panel.active .crosshair-line.horizontal').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42);
}

/** The middle of the crosshair's price label (the library's, #131722) on the price scale, from the chart's top. */
function crosshairLabelY(app: Page, plotRight: number): Promise<number | null> {
  return app.locator('.chart-panel.active .chart').evaluate(async (el, plotRight) => {
    // The library draws at its next frame.
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    const top = el.getBoundingClientRect().top;
    const rows: number[] = [];
    for (const c of el.querySelectorAll('canvas')) {
      const r = c.getBoundingClientRect();
      // The price scale's canvases: right of the plot, narrow.
      if (r.left < plotRight - 20 || r.width > 200 || !c.width) continue;
      const k = c.width / r.width;
      const x = Math.round(6 * k);
      const d = c.getContext('2d')!.getImageData(x, 0, 1, c.height).data;
      for (let i = 0; i < c.height; i++) {
        const [red, g, b] = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
        if (Math.abs(red - 0x13) <= 3 && Math.abs(g - 0x17) <= 3 && Math.abs(b - 0x22) <= 3 && d[i * 4 + 3] > 200) rows.push(r.top - top + i / k);
      }
    }
    return rows.length ? (rows[0] + rows[rows.length - 1]) / 2 : null;
  }, plotRight);
}

test('with the magnet, a new price that moves the scale under a resting mouse takes the crosshair and its label along with the candle', async ({ app, market, browserName }) => {
  test.skip(browserName === 'webkit', 'headless WebKit gives the library no crosshair moves from Playwright’s mouse');
  // Auto-fit on: a new high far above moves every candle down the screen.
  await app.locator('.chart-panel.active .auto-scale').click();
  await market.waitForStream('BTCUSDT', '1h');
  const area = await plotArea(app);
  await app.mouse.move(5, 5);
  const last = Number(await app.locator('.chart-panel.active .legend span').last().textContent());
  // Drawing a trend line, the magnet held, the mouse resting on a candle low on the chart.
  await app.keyboard.press('Alt+T');
  await app.keyboard.down('ControlOrMeta');
  const x = area.x + area.width * 0.7;
  const y = area.y + area.height - 30;
  await app.mouse.move(x, y);
  await app.mouse.move(x + 1, y);
  const before = await crosshairLineY(app);

  market.sendPrice('BTCUSDT', '1h', last * 1.06);
  await app.waitForTimeout(1200);
  const line = await crosshairLineY(app);
  const label = await crosshairLabelY(app, area.x + area.width);
  // Where a mouse move puts them, snapping afresh: the old code left them where they were until then.
  await app.mouse.move(x, y);
  await app.waitForTimeout(200);
  const fresh = await crosshairLineY(app);
  await app.keyboard.up('ControlOrMeta');
  expect(Math.abs(fresh - before)).toBeGreaterThan(50);
  expect(line).toBe(fresh);
  expect(label).not.toBeNull();
  expect(Math.abs(label! - fresh)).toBeLessThanOrEqual(2);
});

test('vol / log / auto step aside for the price alert bell at their height, and stay while the mouse is on them', async ({ app, browserName }) => {
  test.skip(browserName === 'webkit', 'no crosshair moves from the mouse in headless WebKit');
  const controls = app.locator('.chart-panel.active .chart-controls');
  const bell = app.locator('.chart-panel.active [aria-label^="Add alert at"]');
  const home = (await controls.boundingBox())!;
  const y = home.y + home.height / 2;
  const overlaps = async () => {
    const [b, c] = [(await bell.boundingBox())!, (await controls.boundingBox())!];
    return b.x < c.x + c.width && b.x + b.width > c.x && b.y < c.y + c.height && b.y + b.height > c.y;
  };
  // The mouse on the chart at their height: the bell shows, beside them, not on them.
  await app.mouse.move(home.x - 200, y);
  await app.mouse.move(home.x - 199, y);
  await expect(bell).toBeVisible();
  await expect(controls).toHaveClass(/make-room/);
  await expect.poll(overlaps).toBe(false);
  await app.waitForTimeout(300); // the slide ends
  // On to them (the bell goes): they stay where they are, under the mouse.
  const moved = (await controls.boundingBox())!;
  await app.mouse.move(moved.x + moved.width - 15, y, { steps: 5 });
  await app.waitForTimeout(700);
  expect(Math.abs((await controls.boundingBox())!.x - moved.x)).toBeLessThan(1);
  expect(moved.x).toBeLessThan(home.x - 20);
  // The mouse away up the chart: back in their place.
  await app.mouse.move(home.x - 200, y - 200, { steps: 5 });
  await expect(controls).not.toHaveClass(/make-room/);
  await expect.poll(async () => Math.abs((await controls.boundingBox())!.x - home.x)).toBeLessThan(1);
});
