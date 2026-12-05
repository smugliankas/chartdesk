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

test('in a browser the tab shortcuts are left to the browser', async ({ app }) => {
  const tabs = app.locator('#tabStrip .tab');
  await app.locator('#tabStrip .tab-add').click();
  await app.locator('#symbol').blur();
  await expect(tabs.nth(1)).toHaveClass(/active/);
  await app.keyboard.press('ControlOrMeta+Digit1');
  await expect(tabs.nth(1)).toHaveClass(/active/);
});

test('desktop app: tab shortcuts (⌘ on a Mac, Ctrl elsewhere)', async ({ page, market }) => {
  // As the desktop app looks to the page (src/desktop.ts IS_DESKTOP); its calls into Rust never answer.
  await page.addInitScript(() => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
      invoke: () => new Promise(() => {}),
      transformCallback: () => 0,
      metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
    };
  });
  await page.goto('./');
  const legend = page.locator('#legend');
  await expect(legend).toContainText('BTCUSDT · 1H');
  await market.waitForStream('BTCUSDT', '1h');
  const tabs = page.locator('#tabStrip .tab');

  // ⌘T: a new tab (the symbol box takes the focus, as with "+"); it gets ETHUSDT.
  await page.keyboard.press('ControlOrMeta+KeyT');
  await expect(tabs).toHaveCount(2);
  await expect(page.locator('#symbol')).toBeFocused();
  await page.locator('#symbol').fill('ETHUSDT');
  await page.locator('#symbol').press('Enter');
  await expect(legend).toContainText('ETHUSDT · 1H');
  // A third tab, from the keyboard while the chart has the focus.
  await page.keyboard.press('ControlOrMeta+KeyT');
  await page.locator('#symbol').fill('SOLUSDT');
  await page.locator('#symbol').press('Enter');
  await expect(legend).toContainText('SOLUSDT · 1H');
  await expect(tabs).toHaveCount(3);

  // ⌘1 the first tab, ⌘9 the last; a number past the last tab does nothing.
  await page.keyboard.press('ControlOrMeta+Digit1');
  await expect(legend).toContainText('BTCUSDT · 1H');
  await page.keyboard.press('ControlOrMeta+Digit9');
  await expect(legend).toContainText('SOLUSDT · 1H');
  await page.keyboard.press('ControlOrMeta+Digit2');
  await expect(legend).toContainText('ETHUSDT · 1H');
  await page.keyboard.press('ControlOrMeta+Digit5');
  await expect(tabs.nth(1)).toHaveClass(/active/);

  // Ctrl+Tab and Ctrl+Shift+Tab go round.
  await page.keyboard.press('Control+Tab');
  await expect(legend).toContainText('SOLUSDT · 1H');
  await page.keyboard.press('Control+Tab');
  await expect(legend).toContainText('BTCUSDT · 1H');
  await page.keyboard.press('Control+Shift+Tab');
  await expect(legend).toContainText('SOLUSDT · 1H');

  // ⌘W closes the tab, down to the last one, which stays.
  await page.keyboard.press('ControlOrMeta+KeyW');
  await expect(tabs).toHaveCount(2);
  await page.keyboard.press('ControlOrMeta+KeyW');
  await expect(tabs).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+KeyW');
  await expect(tabs).toHaveCount(1);
  await expect(legend).toContainText(/USDT · 1H/);

  // Bare digits stay free.
  await page.keyboard.press('Digit1');
  await expect(tabs).toHaveCount(1);
});
