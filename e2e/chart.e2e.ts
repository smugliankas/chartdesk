import { expect, test } from './market';

// The chart itself: loading, timeframes, symbols, the price scale and the right-click menu.

test('opens on BTCUSDT 1h with the last bar in the legend', async ({ app, market }) => {
  await expect(app.locator('#timeframes button.active')).toHaveText('1H');
  await expect(app.locator('#symbol')).toHaveValue('BTCUSDT');
  // O H L C of the last bar.
  await expect(app.locator('#legend span')).toHaveCount(4);
  await expect(app.locator('#status')).toHaveText('');
  expect(market.klineRequests[0]).toBe('BTCUSDT 1h');
});

test('a timeframe button loads that timeframe and is remembered', async ({ app, market }) => {
  await app.locator('#timeframes button', { hasText: /^4H$/ }).click();
  await expect(app.locator('#legend')).toContainText('BTCUSDT · 4H');
  await expect(app.locator('#timeframes button.active')).toHaveText('4H');
  expect(market.klineRequests).toContain('BTCUSDT 4h');
  await market.waitForStream('BTCUSDT', '4h');

  await app.reload();
  await expect(app.locator('#legend')).toContainText('BTCUSDT · 4H');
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
  await app.locator('#chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.type('eth');
  const search = app.locator('.quick-search');
  await expect(search).toBeVisible();
  await expect(search.locator('input')).toHaveValue(/^eth$/i);
  await expect(app.locator('.symbol-item .symbol-name').first()).toHaveText('ETHUSDT');
  await app.keyboard.press('Enter');
  await expect(search).toBeHidden();
  await expect(app.locator('#legend')).toContainText('ETHUSDT · 1H');
  await expect(app.locator('#symbol')).toHaveValue('ETHUSDT');
});

test('the symbol box searches and switches symbols', async ({ app }) => {
  const box = app.locator('#symbol');
  await box.click();
  await box.fill('sol');
  await app.locator('.symbol-item', { hasText: 'SOLUSDT' }).first().click();
  await expect(app.locator('#legend')).toContainText('SOLUSDT · 1H');
});

test('a live price moves the last bar in the legend', async ({ app, market }) => {
  market.sendPrice('BTCUSDT', '1h', 95_432.1);
  await expect(app.locator('#legend span').last()).toHaveText('95432.10');
});

test('auto-fit is off at first; Shift+A turns it on and that is remembered', async ({ app }) => {
  const auto = app.locator('#autoScale');
  await expect(auto).not.toHaveClass(/active/);
  await app.locator('#chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Shift+A');
  await expect(auto).toHaveClass(/active/);
  await app.reload();
  await expect(app.locator('#legend')).toContainText('BTCUSDT');
  await expect(auto).toHaveClass(/active/);
  await auto.click();
  await expect(auto).not.toHaveClass(/active/);
});

test('the right-click menu closes on Escape and on a click elsewhere', async ({ app }) => {
  const chart = app.locator('#chart');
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
