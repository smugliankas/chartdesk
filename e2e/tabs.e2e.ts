import { expect, plotArea, test } from './market';

// Chart tabs: one chart per tab, kept between visits.

test('tabs keep their own chart, come back after a reload, and close', async ({ app }) => {
  const tabs = app.locator('#tabStrip .tab');
  const legend = app.locator('#legend');
  await expect(tabs).toHaveCount(1);
  await expect(tabs.first()).toHaveText('BTCUSDT1H');
  // The only tab can't be closed.
  await expect(tabs.first().locator('.tab-close')).toHaveCount(0);

  // "+" copies the chart into a new tab; picking a symbol and timeframe changes only that tab.
  await app.locator('#tabStrip .tab-add').click();
  await expect(tabs).toHaveCount(2);
  await expect(tabs.nth(1)).toHaveClass(/active/);
  await expect(app.locator('#symbol')).toBeFocused();
  const list = app.locator('#watchlist');
  if (!(await list.isVisible())) await app.locator('#watchlistToggle').click();
  await list.locator('.wl-row', { hasText: 'ETHUSDT' }).click();
  await app.locator('#timeframes button', { hasText: '4H' }).click();
  await expect(legend).toContainText('ETHUSDT · 4H');
  await expect(tabs.nth(1)).toHaveText(/ETHUSDT\s*4H/);
  await expect(tabs.nth(0)).toHaveText(/BTCUSDT\s*1H/);

  // Back to the first tab: its chart as it was.
  await tabs.nth(0).click();
  await expect(legend).toContainText('BTCUSDT · 1H');
  await expect(tabs.nth(0)).toHaveClass(/active/);

  // A reload brings back both tabs and the active one.
  await app.reload();
  await expect(legend).toContainText('BTCUSDT · 1H');
  await expect(tabs).toHaveCount(2);
  await expect(tabs.nth(1)).toHaveText(/ETHUSDT\s*4H/);

  // A replay belongs to its chart: another tab ends it.
  const area = await plotArea(app);
  await app.locator('#replay').click();
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  await expect(app.locator('#replayBar')).toBeVisible();
  await tabs.nth(1).click();
  await expect(legend).toContainText('ETHUSDT · 4H');
  await expect(app.locator('#replayBar')).toBeHidden();

  // Dragged to the front of the row.
  const first = await tabs.nth(0).boundingBox();
  const second = await tabs.nth(1).boundingBox();
  await app.mouse.move(second!.x + 30, second!.y + 14);
  await app.mouse.down();
  await app.mouse.move(first!.x + 5, first!.y + 14, { steps: 8 });
  await app.mouse.up();
  await expect(tabs.nth(0)).toHaveText(/ETHUSDT/);
  await expect(tabs.nth(0)).toHaveClass(/active/);

  // Closing the active tab opens the one next to it.
  await tabs.nth(0).locator('.tab-close').click();
  await expect(tabs).toHaveCount(1);
  await expect(legend).toContainText('BTCUSDT · 1H');
  await app.reload();
  await expect(tabs).toHaveCount(1);
});

test('a tab of a source this app lacks opens on the first source; a CSV tab shows no old chart', async ({ app }) => {
  // As a desktop backup restored in the browser leaves it: a cTrader tab next to a Binance one.
  await app.evaluate(() => {
    localStorage.setItem(
      'chartdesk:tabs',
      JSON.stringify({
        tabs: [
          { id: 'a', provider: 'binance', symbol: 'ETHUSDT', timeframe: '4h' },
          { id: 'b', provider: 'ctrader', symbol: 'EURUSD', timeframe: '1h' },
          { id: 'c', provider: 'csv', symbol: '', timeframe: '1h' },
        ],
        active: 'b',
      }),
    );
  });
  await app.reload();
  const tabs = app.locator('#tabStrip .tab');
  const legend = app.locator('#legend');
  await expect(legend).toContainText('BTCUSDT · 1H');
  await expect(tabs.nth(1)).toHaveText(/BTCUSDT\s*1H/);

  await tabs.nth(0).click();
  await expect(legend).toContainText('ETHUSDT · 4H');
  // The CSV tab, with no file opened: the Ethereum chart doesn't stay on screen.
  await tabs.nth(2).click();
  await expect(legend).not.toContainText('ETHUSDT');
  await expect(app.locator('#status')).toContainText('Open a CSV file');
});
