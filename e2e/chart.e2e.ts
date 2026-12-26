import { expect, plotArea, test } from './market';

// The chart itself: loading, timeframes, symbols, the price scale and the right-click menu.

test('opens on BTCUSDT 1h with the last bar in the legend', async ({ app, market }) => {
  await expect(app.locator('#timeframes button.active')).toHaveText('1H');
  await expect(app.locator('#symbol')).toHaveValue('BTCUSDT');
  // O H L C of the last bar.
  await expect(app.locator('.chart-panel.active .legend span')).toHaveCount(4);
  await expect(app.locator('#status')).toHaveText('');
  expect(market.klineRequests[0]).toBe('BTCUSDT 1h');
});

test('a timeframe button loads that timeframe and is remembered', async ({ app, market }) => {
  await app.locator('#timeframes button', { hasText: /^4H$/ }).click();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT · 4H');
  await expect(app.locator('#timeframes button.active')).toHaveText('4H');
  expect(market.klineRequests).toContain('BTCUSDT 4h');
  await market.waitForStream('BTCUSDT', '4h');

  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT · 4H');
});

test('picking the timeframe or symbol already on the chart loads nothing again', async ({ app, market }) => {
  const requests = market.klineRequests.length;
  await app.locator('#timeframes button', { hasText: /^1H$/ }).click();
  const list = app.locator('#watchlist');
  if (!(await list.isVisible())) await app.locator('#watchlistToggle').click();
  await list.locator('.wl-row', { hasText: 'BTCUSDT' }).click();
  await app.waitForTimeout(300);
  expect(market.klineRequests.length).toBe(requests);
  // Another one does load.
  await app.locator('#timeframes button', { hasText: /^4H$/ }).click();
  await expect.poll(() => market.klineRequests.length).toBe(requests + 1);
});

test('typing on the chart opens the symbol search; Enter opens the first result', async ({ app }) => {
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.type('eth');
  const search = app.locator('.symbol-sheet-overlay');
  await expect(search).toBeVisible();
  await expect(search.locator('.ss-field input')).toHaveValue(/^eth$/i);
  await expect(app.locator('.ss-row .nm b').first()).toHaveText('ETHUSDT');
  await app.keyboard.press('Enter');
  await expect(search).toBeHidden();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('ETHUSDT · 1H');
  await expect(app.locator('#symbol')).toHaveValue('ETHUSDT');
});

test('the symbol box opens the search, which switches symbols', async ({ app }) => {
  await app.locator('#symbol').click();
  await app.locator('.symbol-sheet .ss-field input').fill('sol');
  await app.locator('.ss-row', { hasText: 'SOLUSDT' }).first().click();
  await expect(app.locator('.symbol-sheet-overlay')).toBeHidden();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('SOLUSDT · 1H');
});

test('a live price moves the last bar in the legend', async ({ app, market }) => {
  market.sendPrice('BTCUSDT', '1h', 95_432.1);
  await expect(app.locator('.chart-panel.active .legend span').last()).toHaveText('95432.10');
});

test('auto-fit is off at first; Shift+A turns it on and that is remembered', async ({ app }) => {
  const auto = app.locator('.chart-panel.active .auto-scale');
  await expect(auto).not.toHaveClass(/active/);
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Shift+A');
  await expect(auto).toHaveClass(/active/);
  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  await expect(auto).toHaveClass(/active/);
  await auto.click();
  await expect(auto).not.toHaveClass(/active/);
});

test('the chart control is one group of three: vol, log and auto; log leaves auto-fit as it was', async ({ app }) => {
  const controls = app.locator('.chart-panel.active .chart-controls');
  await expect(controls.locator('button:not(.to-latest)')).toHaveText(['vol', 'log', 'auto']);
  const group = controls.locator('.scale-modes');
  await expect(group.locator('button')).toHaveCount(3);
  const [volume, log, auto] = [group.locator('.volume'), group.locator('.log-scale'), group.locator('.auto-scale')];
  await expect(volume).toHaveClass(/active/);
  await expect(auto).not.toHaveClass(/active/);
  await log.click();
  await expect(log).toHaveClass(/active/);
  // The mode change fits the scale once (the candles stay on screen) and leaves auto-fit off.
  await app.waitForTimeout(200);
  await expect(auto).not.toHaveClass(/active/);
  await log.click();
  await expect(log).not.toHaveClass(/active/);
});

test('the right-click menu closes on Escape and on a click elsewhere', async ({ app }) => {
  const chart = app.locator('.chart-panel.active .chart');
  await chart.click({ button: 'right', position: { x: 400, y: 300 } });
  const menu = app.locator('.context-menu');
  await expect(menu).toBeVisible();
  await expect(menu).toContainText('Reset chart view');
  await app.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  await chart.click({ button: 'right', position: { x: 400, y: 300 } });
  await expect(menu).toBeVisible();
  await chart.click({ position: { x: 200, y: 200 } });
  await expect(menu).toHaveCount(0);
});

test('Settings: on/off settings are switches in titled cards; a click anywhere on the row flips one', async ({ app }) => {
  await app.locator('#settings').click();
  const dialog = app.locator('#settingsDialog');
  // Opened with the mouse: the dialog itself has the focus, no tab shows a focus ring.
  await expect(dialog).toBeFocused();
  await dialog.locator('.settings-tab', { hasText: 'Chart' }).click();
  const page = dialog.locator('.settings-page:not(.hidden)');
  // No plain check boxes left: every one is a switch.
  await expect(page.locator('input[type="checkbox"]:not([role="switch"])')).toHaveCount(0);
  await expect(page.locator('input[role="switch"]')).toHaveCount(8);
  await expect(page.locator('.settings-group')).toHaveCount(7); // Candles, Line and area, Background, Grid, Price scale, Volume, Motion

  // The row's name flips the switch, and the chart follows (the volume pane goes).
  const volume = page.locator('input[data-field="showVolume"]');
  await expect(volume).toBeChecked();
  await page.locator('.setting', { hasText: 'Show volume' }).locator('.setting-label').click();
  await expect(volume).not.toBeChecked();
  await expect(app.locator('.chart-panel.active .chart-controls .volume')).not.toHaveClass(/active/);
  // Borders off: their colors can't be picked.
  await page.locator('input[data-field="borders"]').click();
  await expect(page.locator('input[data-field="borderUpColor"]')).toBeDisabled();
  await page.locator('input[data-field="borders"]').click();
  await expect(page.locator('input[data-field="borderUpColor"]')).toBeEnabled();
});

test('Settings: a preview of the chart beside the look settings shows each change at once', async ({ app }) => {
  await app.locator('#settings').click();
  const dialog = app.locator('#settingsDialog');
  const preview = dialog.locator('.settings-preview');
  await expect(preview).toBeVisible(); // Appearance
  await expect(preview).toHaveAttribute('aria-label', 'A preview of the chart with these settings');
  /** How many of the preview's pixels are (nearly) this color. */
  const pixels = (hex: string) =>
    preview.locator('canvas').evaluate((canvas: HTMLCanvasElement, color) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
      const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
      let n = 0;
      for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i] - r) + Math.abs(data[i + 1] - g) + Math.abs(data[i + 2] - b) < 12) n++;
      return n;
    }, hex);
  const setColor = (field: string, hex: string) =>
    dialog.locator(`input[data-field="${field}"]`).evaluate((input: HTMLInputElement, v) => {
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }, hex);

  await dialog.locator('.settings-tab', { hasText: 'Chart' }).click();
  await expect(preview).toBeVisible();
  // The up candles' bodies take the new color right away.
  expect(await pixels('#ff00ff')).toBe(0);
  await setColor('upColor', '#ff00ff');
  await setColor('borderUpColor', '#ff00ff');
  await expect.poll(() => pixels('#ff00ff')).toBeGreaterThan(200);
  // The background too.
  await setColor('background', '#203040');
  await expect.poll(() => pixels('#203040')).toBeGreaterThan(20_000);
  // The line color's row: the preview draws the line chart type while the mouse is on it.
  await setColor('lineColor', '#00ff00');
  expect(await pixels('#00ff00')).toBe(0);
  await dialog.locator('.setting', { has: app.locator('input[data-field="lineColor"]') }).hover();
  await expect.poll(() => pixels('#00ff00')).toBeGreaterThan(100);
  expect(await pixels('#ff00ff')).toBe(0);
  await dialog.locator('.setting', { hasText: 'Show volume' }).hover();
  await expect.poll(() => pixels('#ff00ff')).toBeGreaterThan(200);
  // Pages that don't change the look give the preview's room to their settings.
  await dialog.locator('.settings-tab', { hasText: 'Backup' }).click();
  await expect(preview).toBeHidden();
});

test('smooth scrolling is on in Settings; the wheel and trackpad still move and zoom the chart, with it on or off', async ({ app }) => {
  await app.locator('#settings').click();
  await app.locator('.settings-tab', { hasText: 'Chart' }).click();
  const toggle = app.locator('input[data-field="smoothScroll"]');
  await expect(toggle).toBeVisible();
  await expect(toggle).toBeChecked();
  await app.keyboard.press('Escape');

  const legend = app.locator('.chart-panel.active .legend');
  /** The bar under the mouse at the chart's middle, read from the legend. */
  const barUnderMouse = async () => {
    await app.mouse.move(700, 450);
    await app.mouse.move(701, 450);
    return legend.textContent();
  };
  const before = await barUnderMouse();
  // A trackpad swipe sideways: many small events.
  for (let i = 0; i < 20; i++) await app.mouse.wheel(-15, 0);
  await expect.poll(barUnderMouse).not.toBe(before);
  await app.waitForTimeout(500); // the glide comes to rest

  // A wheel's click zooms in around the mouse: the bar under it stays, the others move apart.
  const under = await barUnderMouse();
  await app.mouse.wheel(0, -100);
  await app.waitForTimeout(600);
  expect(await barUnderMouse()).toBe(under);
  // Zooming out around the middle brings another bar under x = 400.
  await app.mouse.move(400, 450);
  const left = await legend.textContent();
  await app.mouse.move(700, 450);
  await app.mouse.wheel(0, 300);
  await expect.poll(async () => (await app.mouse.move(400, 451), legend.textContent())).not.toBe(left);

  // Off: the library's own wheel handling moves the chart as before.
  await app.locator('#settings').click();
  await app.locator('.settings-tab', { hasText: 'Chart' }).click();
  await toggle.uncheck();
  await app.keyboard.press('Escape');
  const off = await barUnderMouse();
  for (let i = 0; i < 20; i++) await app.mouse.wheel(-15, 0);
  await expect.poll(barUnderMouse).not.toBe(off);
});

test('the wheel over the price scale scales the prices, not the bars, and turns auto-fit off; Shift+A brings it back', async ({ app, market, browserName }) => {
  // The prices at the mouse come from the bell, which needs the library's crosshair moves:
  // headless WebKit sends none for Playwright's mouse.
  test.skip(browserName === 'webkit', 'no crosshair moves from the mouse in headless WebKit');
  await market.waitForStream('BTCUSDT', '1h');
  const area = await plotArea(app);
  const box = (await app.locator('.chart-panel.active .chart').boundingBox())!;
  const legend = app.locator('.chart-panel.active .legend');
  const bell = app.locator('.chart-panel.active [aria-label^="Add alert at"]');
  const x = area.x + area.width * 0.5;
  const [y1, y2] = [area.y + area.height * 0.3, area.y + area.height * 0.7];
  const priceAt = async (y: number) => {
    await app.mouse.move(x, y);
    await app.mouse.move(x + 1, y);
    await expect(bell).toBeVisible();
    return Number((await bell.getAttribute('aria-label'))!.replace('Add alert at ', '').replace(/,/g, ''));
  };
  /** The prices between the two heights, and the bar under the mouse. */
  const read = async () => {
    const spread = (await priceAt(y1)) - (await priceAt(y2));
    return { spread, bar: await legend.textContent() };
  };
  const auto = app.locator('.chart-panel.active .auto-scale');
  await app.keyboard.press('Shift+A');
  await expect(auto).toHaveClass(/active/);
  await app.waitForTimeout(400);
  const fitted = await read();
  expect(fitted.spread).toBeGreaterThan(0);

  const overScale = async (dy: number, times: number) => {
    await app.mouse.move(box.x + box.width - 30, (y1 + y2) / 2);
    for (let i = 0; i < times; i++) await app.mouse.wheel(0, dy);
    await app.waitForTimeout(700); // the easing comes to rest
  };
  // Up: the prices spread out, the bars stay where they were.
  await overScale(-100, 3);
  await expect(auto).not.toHaveClass(/active/);
  const closer = await read();
  expect(closer.spread).toBeLessThan(fitted.spread * 0.8);
  expect(closer.bar).toBe(fitted.bar);
  // Down, a trackpad's small steps: packed in again, further than auto-fit had them.
  await overScale(30, 6);
  const further = await read();
  expect(further.spread).toBeGreaterThan(fitted.spread * 1.2);
  expect(further.bar).toBe(fitted.bar);

  // Auto-fit back: the prices as they were.
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Shift+A');
  await expect(auto).toHaveClass(/active/);
  await app.waitForTimeout(600);
  expect(Math.abs((await read()).spread / fitted.spread - 1)).toBeLessThan(0.02);

  // With smooth scrolling off too (the library's own wheel would zoom the bars there).
  await app.locator('#settings').click();
  await app.locator('.settings-tab', { hasText: 'Chart' }).click();
  await app.locator('input[data-field="smoothScroll"]').uncheck();
  await app.keyboard.press('Escape');
  await overScale(-100, 2);
  const direct = await read();
  expect(direct.spread).toBeLessThan(fitted.spread * 0.85);
  expect(direct.bar).toBe(fitted.bar);
});

test('the wheel over an indicator pane scales that pane only', async ({ app, market, browserName }) => {
  test.skip(browserName === 'webkit', 'no crosshair moves from the mouse in headless WebKit');
  await market.waitForStream('BTCUSDT', '1h');
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('/');
  await app.keyboard.type('RSI');
  await app.keyboard.press('Enter');
  await app.keyboard.press('Escape');
  await expect(app.locator('.chart-panel.active .indicator-title')).toHaveText(['RSI 14 close']);
  const area = await plotArea(app);
  const box = (await app.locator('.chart-panel.active .chart').boundingBox())!;
  const bell = app.locator('.chart-panel.active [aria-label^="Add alert at"]');
  const legend = app.locator('.chart-panel.active .legend');
  const priceAt = async (y: number) => {
    await app.mouse.move(area.x + 300, y);
    await app.mouse.move(area.x + 301, y);
    await expect(bell).toBeVisible();
    return (await bell.getAttribute('aria-label'))! + (await legend.textContent());
  };
  const y = area.y + 120;
  const before = await priceAt(y);
  // Near the bottom of the chart: the RSI pane's scale, just above the time scale.
  const rsiScale = { x: box.x + box.width - 70, y: box.y + box.height - 130, width: 70, height: 100 };
  const numbersBefore = await app.screenshot({ clip: rsiScale });
  await app.mouse.move(box.x + box.width - 30, box.y + box.height - 60);
  for (let i = 0; i < 3; i++) await app.mouse.wheel(0, -100);
  await app.waitForTimeout(700);
  // Its numbers moved apart; the candles' prices and bars are as they were.
  await app.mouse.move(area.x + 300, y);
  expect((await app.screenshot({ clip: rsiScale })).equals(numbersBefore)).toBe(false);
  expect(await priceAt(y)).toBe(before);
});

test('a dragged chart stops where a slow drag lets go, and glides only a little after a fast one', async ({ app }) => {
  const legend = app.locator('.chart-panel.active .legend');
  const barAt = async (x: number) => {
    await app.mouse.move(x, 450);
    await app.mouse.move(x + 1, 450);
    return legend.textContent();
  };
  /** Drags the chart right (back in time, away from the empty space after the last bar) by `px` in `ms`. */
  const drag = async (px: number, ms: number) => {
    await app.mouse.move(400, 450);
    await app.mouse.down();
    const steps = Math.max(2, Math.round(ms / 8));
    for (let i = 1; i <= steps; i++) {
      await app.mouse.move(400 + (px * i) / steps, 450);
      await app.waitForTimeout(ms / steps);
    }
    await app.mouse.up();
  };

  // Slow: no glide at all.
  await drag(200, 800);
  const slow = await barAt(700);
  await app.waitForTimeout(400);
  expect(await barAt(700)).toBe(slow);

  // Fast: it glides on, and has come to rest well within half a second.
  await drag(300, 80);
  await app.waitForTimeout(500);
  const rest = await barAt(700);
  await app.waitForTimeout(600);
  expect(await barAt(700)).toBe(rest);
});

test('the loading bar shows just below the glass top bar, in the chart\'s own text color, not blue', async ({ app, market }) => {
  const bar = app.locator('.chart-panel.active .loading-bar');
  await market.waitForStream('BTCUSDT', '1h');
  await expect(bar).not.toHaveClass(/active/);
  market.klineDelayMs = 3000;
  await app.locator('#timeframes button', { hasText: /^4H$/ }).click();
  await expect(bar).toHaveClass(/active/);
  const look = await bar.evaluate((el) => {
    const top = document.querySelector('#top')!.getBoundingClientRect().bottom;
    const box = el.getBoundingClientRect();
    const probe = document.createElement('div');
    probe.style.color = 'var(--chart-text)';
    document.body.append(probe);
    const text = getComputedStyle(probe).color;
    probe.remove();
    const slider = getComputedStyle(el, '::before');
    return { top, barTop: box.top, height: box.height, fill: slider.backgroundColor, text, name: slider.animationName, second: getComputedStyle(el, '::after').animationName };
  });
  // Under the glass bar it was out of sight.
  expect(look.barTop).toBeGreaterThanOrEqual(look.top - 1);
  expect(look.height).toBeGreaterThan(0);
  expect(look.fill).toBe(look.text);
  // Two flowing bars, each head and tail on its own curve (a stepping inchworm felt jerky).
  expect(look.name).toBe('loading-a-head, loading-a-tail');
  expect(look.second).toBe('loading-b-head, loading-b-tail');
  await market.waitForStream('BTCUSDT', '4h');
  await expect(bar).not.toHaveClass(/active/);
});

test('cached bars saved long ago are shown dimmed with their age and the loading bar until the source answers; recent ones as they are, without it', async ({ page, market }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // The page's clock is Playwright's, so it can jump three hours ahead.
  await page.clock.install();
  await page.goto('./');
  const legend = page.locator('.chart-panel.active .legend');
  const chart = page.locator('.chart-panel.active .chart');
  const note = page.locator('.chart-panel.active .stale-note');
  const bar = page.locator('.chart-panel.active .loading-bar');
  const box = page.locator('#symbol');
  const field = page.locator('.symbol-sheet .ss-field input');
  const open = async (symbol: string, query: string) => {
    await box.click();
    await field.fill(query);
    await page.locator('.ss-row', { hasText: symbol }).first().click();
  };
  await expect(legend).toContainText('BTCUSDT · 1H');
  await market.waitForStream('BTCUSDT', '1h');
  await expect(note).toBeHidden();

  // BTCUSDT goes into the cache as it is left; three hours later it is opened again.
  await open('ETHUSDT', 'eth');
  await expect(legend).toContainText('ETHUSDT · 1H');
  await market.waitForStream('ETHUSDT', '1h');
  const now = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(now + 3 * 3600_000);
  await market.waitForStream('ETHUSDT', '1h');
  await page.mouse.move(5, 5); // off the chart: the legend shows the last bar
  market.sendPrice('ETHUSDT', '1h', 3_456.7); // ETHUSDT's bars are current as of now
  await expect(legend.locator('span').last()).toHaveText('3456.70');

  market.klineDelayMs = 3000;
  await open('BTCUSDT', 'btc');
  await expect(legend).toContainText('BTCUSDT · 1H', { timeout: 1500 });
  expect(market.pendingKlines, 'the source has not answered yet').toBeGreaterThan(0); // the chart's, and the search's sparklines
  await expect(note).toBeVisible();
  await expect(note).toHaveText('Updating · bars from 3 h ago');
  await expect(chart).toHaveClass(/\bstale\b/);
  await expect(bar).toHaveClass(/\bactive\b/);
  // The source's bars (3 s later): shown as usual. (Other requests may still wait: the jump of
  // the clock looks like a wake from sleep, which refreshes the charts.)
  await expect(note).toBeHidden({ timeout: 6000 });
  await expect(chart).not.toHaveClass(/\bstale\b/);

  // ETHUSDT was current when it was left a moment ago: drawn from the cache as it is.
  await open('ETHUSDT', 'eth');
  await expect(legend).toContainText('ETHUSDT · 1H', { timeout: 1500 });
  expect(market.pendingKlines).toBeGreaterThan(0);
  await expect(note).toBeHidden();
  await expect(chart).not.toHaveClass(/\bstale\b/);
  // Nothing to wait for on screen: no loading bar while the source catches up (read at once:
  // a waiting check would pass once the source has answered).
  expect(await bar.getAttribute('class')).not.toMatch(/\bactive\b/);
  expect(market.pendingKlines).toBeGreaterThan(0);
  expect(errors, 'errors on the page').toEqual([]);
});

test('a chart opened before appears from the candle cache before its source answers; fresh bars and live prices follow', async ({ app, market }) => {
  const legend = app.locator('.chart-panel.active .legend');
  const box = app.locator('#symbol');
  const field = app.locator('.symbol-sheet .ss-field input');
  // ETHUSDT once, so BTCUSDT (on screen at start) and ETHUSDT are both in the cache.
  await box.click();
  await field.fill('eth');
  await app.locator('.ss-row', { hasText: 'ETHUSDT' }).first().click();
  await expect(legend).toContainText('ETHUSDT · 1H');
  await market.waitForStream('ETHUSDT', '1h');

  // A slow network: bars take 3 s to come.
  market.klineDelayMs = 3000;
  await box.click();
  await field.fill('btc');
  const btc = app.locator('.ss-row', { hasText: 'BTCUSDT' }).first();
  await expect(btc).toBeVisible();
  const started = Date.now();
  await btc.click();
  await expect(legend).toContainText('BTCUSDT · 1H', { timeout: 1500 });
  await expect(legend.locator('span')).toHaveCount(4); // O H L C of a bar: drawn, not empty
  const drawnAfter = Date.now() - started;
  expect(market.pendingKlines, 'the source has not answered yet').toBe(1);
  expect(drawnAfter).toBeLessThan(1500);

  // The fresh bars come, then the live feed as before.
  await expect.poll(() => market.pendingKlines, { timeout: 5000 }).toBe(0);
  await market.waitForStream('BTCUSDT', '1h');
  await expect(app.locator('#status')).toHaveText('');
  await app.mouse.move(5, 5); // off the chart: the legend shows the last bar, not one under the mouse
  market.sendPrice('BTCUSDT', '1h', 95_432.1);
  await expect(legend.locator('span').last()).toHaveText('95432.10');

  // Starting the app again: the chart is there before the source answers.
  await app.reload();
  await expect(legend).toContainText('BTCUSDT · 1H', { timeout: 1500 });
  await expect(legend.locator('span')).toHaveCount(4);
  expect(market.pendingKlines).toBe(1);
  await expect.poll(() => market.pendingKlines, { timeout: 5000 }).toBe(0);
  await market.waitForStream('BTCUSDT', '1h');

  // Settings → Backup shows what the cache holds; Clear empties it.
  market.klineDelayMs = 0;
  await app.locator('#settings').click();
  await app.locator('.settings-tab', { hasText: 'Backup' }).click();
  const row = app.locator('.setting', { hasText: 'Recent bars on this computer' });
  await expect(row).toContainText('2 charts');
  await row.locator('button', { hasText: 'Clear' }).click();
  await expect(row).toContainText('0 charts');
  await expect(row.locator('button')).toBeDisabled();
});

test('the time scale numbers fade in after a zoom instead of appearing at once, and settle as the library places them', async ({ page, market, browserName }) => {
  void market;
  // Headless WebKit shows the scale's canvas unchanged while Playwright's clock is paused (the
  // labels' fading there was checked by reading their alpha on a running clock).
  test.skip(browserName === 'webkit', 'the paused clock freezes what WebKit shows');
  // Zooming at once (no smooth scrolling), on Playwright's clock, so frames can be stepped.
  await page.addInitScript(() => localStorage.setItem('chartdesk:appearance', JSON.stringify({ smoothScroll: false })));
  await page.clock.install();
  await page.goto('./');
  await expect(page.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  const area = await plotArea(page);
  const at = { x: area.x + area.width / 2, y: area.y + area.height + 12 };
  /** How much text the time scale shows: the brightness over its background, added up. */
  const ink = () =>
    page.evaluate((at) => {
      let n = 0;
      for (const c of document.querySelectorAll<HTMLCanvasElement>('.chart-panel.active .chart canvas')) {
        const r = c.getBoundingClientRect();
        if (at.x < r.left || at.x > r.right || at.y < r.top || at.y > r.bottom || !c.width) continue;
        const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
        for (let i = 0; i < d.length; i += 4) n += Math.max(0, Math.max(d[i], d[i + 1], d[i + 2]) - 40);
      }
      return n;
    }, at);
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.clock.runFor(500);
  await page.mouse.move(area.x + area.width * 0.7, area.y + area.height / 2);
  await page.mouse.wheel(0, -400);
  const frames: number[] = [];
  for (let k = 0; k < 14; k++) {
    await page.clock.runFor(20);
    frames.push(await ink());
  }
  // New labels come in over a few frames (the old ones were there at once), then hold.
  expect(new Set(frames.slice(0, 6)).size).toBeGreaterThan(3);
  expect(frames[12]).toBe(frames[13]);
  expect(frames[0]).not.toBe(frames[13]);
});

/** A picture of the chart's bars (below the legend, left of the price scale), once it has stopped moving. */
async function settledBars(app: import('@playwright/test').Page): Promise<Awaited<ReturnType<import('@playwright/test').Page['screenshot']>>> {
  const area = await plotArea(app);
  const clip = { x: area.x + 10, y: area.y + 70, width: area.width - 20, height: area.height - 80 };
  let before = await app.screenshot({ clip });
  for (let i = 0; i < 40; i++) {
    await app.waitForTimeout(100);
    const now = await app.screenshot({ clip });
    if (now.equals(before)) return now;
    before = now;
  }
  throw new Error('the chart kept moving');
}

async function pickChartType(app: import('@playwright/test').Page, name: string): Promise<void> {
  await app.locator('#chartTypeButton').click();
  await app.locator('.context-menu .context-item', { hasText: name }).click();
  await app.mouse.move(5, 5); // off the chart: no crosshair, and the legend shows the last bar
}

test('chart types: Heikin Ashi, bars, line and area from the top bar, kept through live prices, a replay and a reload', async ({ app, market }) => {
  const button = app.locator('#chartTypeButton');
  await expect(button).toHaveAttribute('data-type', 'candles');
  await market.waitForStream('BTCUSDT', '1h');
  const area = await plotArea(app);
  // The mouse off the chart: no crosshair in the pictures.
  await app.mouse.move(5, 5);
  const candles = await settledBars(app);

  // Each type draws the bars its own way.
  const seen = [candles];
  for (const [name, type] of [['Heikin Ashi', 'heikinashi'], ['Bars', 'bars'], ['Line', 'line'], ['Area', 'area']] as const) {
    await pickChartType(app, name);
    await expect(button).toHaveAttribute('data-type', type);
    const picture = await settledBars(app);
    for (const other of seen) expect(picture.equals(other), `${name} looks like another type`).toBe(false);
    seen.push(picture);
  }

  // Heikin Ashi through live prices: the last HA bar worked out price by price draws the same
  // as all bars worked out again (switching back and forth).
  await pickChartType(app, 'Heikin Ashi');
  const last = Number(await app.locator('.chart-panel.active .legend span').last().textContent());
  market.sendPrice('BTCUSDT', '1h', last * 1.004);
  market.sendPrice('BTCUSDT', '1h', last * 1.008);
  await expect(app.locator('.chart-panel.active .legend span').last()).toHaveText((last * 1.008).toFixed(2));
  const live = await settledBars(app);
  await pickChartType(app, 'Candles');
  await settledBars(app);
  await pickChartType(app, 'Heikin Ashi');
  expect((await settledBars(app)).equals(live)).toBe(true);
  // The menu marks the type on the chart.
  await button.click();
  await expect(app.locator('.context-menu .context-item.checked')).toHaveText('Heikin Ashi');
  await app.keyboard.press('Escape');

  // Kept after a reload, and still drawn as Heikin Ashi (not as candles).
  await app.reload();
  await expect(button).toHaveAttribute('data-type', 'heikinashi');
  await app.mouse.move(5, 5);
  const reloaded = await settledBars(app);
  await pickChartType(app, 'Candles');
  expect((await settledBars(app)).equals(reloaded)).toBe(false);
  await pickChartType(app, 'Heikin Ashi');

  // In a replay too.
  await app.locator('#replay').click();
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await expect(app.locator('#replayBar')).toBeVisible();
  await app.mouse.move(5, 5);
  await expect(button).toHaveAttribute('data-type', 'heikinashi');
  const replayHa = await settledBars(app);
  await pickChartType(app, 'Candles');
  expect((await settledBars(app)).equals(replayHa)).toBe(false);
});

test('the replay button on an empty chart says it needs a chart, instead of doing nothing', async ({ app }) => {
  // A CSV tab with no file opened: no bars to pick a start from.
  await app.evaluate(() => {
    localStorage.setItem('chartdesk:tabs', JSON.stringify({ tabs: [{ id: 'c', provider: 'csv', symbol: '', timeframe: '1h' }], active: 'c' }));
  });
  await app.reload();
  await expect(app.locator('#status')).toContainText('Open a CSV file');
  await app.locator('#replay').click();
  await expect(app.locator('#status')).toHaveText('Bar replay needs a chart: open one first.');
  await expect(app.locator('#replay')).not.toHaveClass(/active/);
});

test('a CSV file opened once is there again after a reload: its tab shows its bars, not an empty chart', async ({ app }) => {
  await app.evaluate(() => {
    localStorage.setItem('chartdesk:tabs', JSON.stringify({ tabs: [{ id: 'c', provider: 'csv', symbol: '', timeframe: '1h' }], active: 'c' }));
  });
  await app.reload();
  const rows = ['time,open,high,low,close,volume'];
  for (let i = 0; i < 300; i++) rows.push(`${Date.UTC(2026, 10, 2) / 1000 + i * 3600},${100 + i},${102 + i},${99 + i},${101 + i},5`);
  // As if picked in the file dialog.
  await app.locator('#csvFile').evaluate((input: HTMLInputElement, text) => {
    const files = new DataTransfer();
    files.items.add(new File([text], 'MYDATA.csv', { type: 'text/csv' }));
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
  }, rows.join('\n'));
  const legend = app.locator('.chart-panel.active .legend');
  await expect(legend).toContainText('MYDATA · 1H');
  await expect(legend).toContainText('C 400.00');
  // Kept in the browser's own database (written in the background).
  await expect
    .poll(() =>
      app.evaluate(
        () =>
          new Promise<number>((resolve) => {
            const r = indexedDB.open('chartdesk-csv');
            r.onsuccess = () => {
              const db = r.result;
              if (!db.objectStoreNames.contains('bars')) return resolve(0);
              const count = db.transaction('bars').objectStore('bars').count();
              count.onsuccess = () => resolve(count.result);
            };
            r.onerror = () => resolve(0);
          }),
      ),
    )
    .toBe(1);

  await app.reload();
  await expect(legend).toContainText('MYDATA · 1H');
  await expect(legend).toContainText('C 400.00');
  await expect(app.locator('#status')).not.toContainText('Open a CSV file');
  // Another timeframe is built from it as before.
  await app.locator('#timeframes button', { hasText: '4H' }).click();
  await expect(legend).toContainText('MYDATA · 4H');
});
