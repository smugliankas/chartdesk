import { expect, plotArea, test } from './market';

// Chart tabs: one chart per tab, kept between visits.

test('tabs keep their own chart, come back after a reload, and close', async ({ app }) => {
  const tabs = app.locator('#tabStrip .tab');
  const legend = app.locator('.chart-panel.active .legend');
  await expect(tabs).toHaveCount(1);
  await expect(tabs.first()).toHaveText('BTCUSDT1H');
  // The only tab can't be closed.
  await expect(tabs.first().locator('.tab-close')).toHaveCount(0);

  // "+" copies the chart into a new tab; picking a symbol and timeframe changes only that tab.
  await app.locator('#tabStrip .tab-add').click();
  await expect(tabs).toHaveCount(2);
  await expect(tabs.nth(1)).toHaveClass(/active/);
  // The symbol search opens for it; Esc leaves the chart as it was copied.
  await expect(app.locator('.symbol-sheet .ss-field input')).toBeFocused();
  await app.keyboard.press('Escape');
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

  // Dragged to the front of the row: it follows the mouse, the other tab slides aside, and on
  // release it settles into its place.
  const first = await tabs.nth(0).boundingBox();
  const second = await tabs.nth(1).boundingBox();
  await app.mouse.move(second!.x + 30, second!.y + 14);
  await app.mouse.down();
  await app.mouse.move(second!.x - 100, second!.y + 14, { steps: 6 });
  await expect.poll(async () => (await tabs.nth(1).boundingBox())!.x).toBeCloseTo(second!.x - 130, 0);
  await expect.poll(async () => (await tabs.nth(0).boundingBox())!.x).toBeGreaterThan(first!.x + 50);
  await app.mouse.move(first!.x + 5, first!.y + 14, { steps: 8 });
  // Kept inside the row: never left of where the first tab starts.
  await expect.poll(async () => (await tabs.nth(1).boundingBox())!.x).toBeCloseTo(first!.x, 0);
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
  const legend = app.locator('.chart-panel.active .legend');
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
  await app.keyboard.press('Escape');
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
  const legend = page.locator('.chart-panel.active .legend');
  await expect(legend).toContainText('BTCUSDT · 1H');
  await market.waitForStream('BTCUSDT', '1h');
  const tabs = page.locator('#tabStrip .tab');

  // ⌘T: a new tab (the symbol search opens, as with "+"); it gets ETHUSDT, typed and Enter at once.
  const field = page.locator('.symbol-sheet .ss-field input');
  await page.keyboard.press('ControlOrMeta+KeyT');
  await expect(tabs).toHaveCount(2);
  await expect(field).toBeFocused();
  await field.fill('ETHUSDT');
  await field.press('Enter');
  await expect(legend).toContainText('ETHUSDT · 1H');
  // A third tab, from the keyboard while the chart has the focus.
  await page.keyboard.press('ControlOrMeta+KeyT');
  await field.fill('SOLUSDT');
  await field.press('Enter');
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

/** The desktop app as the page sees it, on `platform`; window calls are recorded in __calls. */
async function fakeDesktop(page: import('@playwright/test').Page, platform: string, maximized = false) {
  await page.addInitScript(
    ({ platform, maximized }) => {
      Object.defineProperty(navigator, 'platform', { get: () => platform });
      const calls: string[] = [];
      const callbacks: ((e: unknown) => void)[] = [];
      const listeners: Record<string, number> = {};
      const w = window as unknown as Record<string, unknown>;
      w.__calls = calls;
      // An event from the Rust side, as Tauri delivers it.
      w.__emit = (event: string, payload: unknown) => callbacks[listeners[event]]?.({ event, id: 1, payload });
      w.__TAURI_INTERNALS__ = {
        invoke: (cmd: string, args?: { event?: string; handler?: number }) => {
          calls.push(cmd);
          if (cmd === 'plugin:window|is_maximized') return Promise.resolve(maximized);
          if (cmd === 'plugin:window|is_fullscreen') return Promise.resolve(false);
          if (cmd === 'plugin:event|listen') {
            if (args?.event !== undefined && args.handler !== undefined) listeners[args.event] = args.handler;
            return Promise.resolve(1);
          }
          if (cmd.startsWith('plugin:window|')) return Promise.resolve(null);
          return new Promise(() => {});
        },
        transformCallback: (cb: (e: unknown) => void) => callbacks.push(cb) - 1,
        metadata: { currentWindow: { label: 'main' }, currentWebview: { windowLabel: 'main', label: 'main' } },
      };
    },
    { platform, maximized },
  );
}

test('the tab row is the title bar: logo everywhere, window buttons only in the desktop app on Windows', async ({ page, market }) => {
  // In a browser: the logo, no window buttons, no drag region.
  await page.goto('./');
  await market.waitForStream('BTCUSDT', '1h');
  const strip = page.locator('#tabStrip');
  await expect(strip.locator('.app-logo svg')).toBeVisible();
  await expect(strip.locator('.window-controls')).toHaveCount(0);
  await expect(strip).not.toHaveAttribute('data-tauri-drag-region');
});

test('desktop app on a Mac: the row leaves room for the traffic lights and drags the window', async ({ page }) => {
  await fakeDesktop(page, 'MacIntel');
  await page.goto('./');
  const strip = page.locator('#tabStrip');
  await expect(strip).toHaveAttribute('data-tauri-drag-region', 'deep');
  await expect(strip.locator('.window-controls')).toHaveCount(0);
  // The logo starts after the traffic lights (about 68 px wide).
  // The window, created hidden, is shown once the page has its look (lib.rs window_ready).
  await expect.poll(() => page.evaluate(() => (window as unknown as { __calls: string[] }).__calls.includes('window_ready'))).toBe(true);
  const logoX = async () => (await strip.locator('.app-logo').boundingBox())!.x;
  expect(await logoX()).toBeGreaterThanOrEqual(80);
  // Full screen: no lights, no room. The room comes back as full screen starts to end
  // (fullscreen.rs's event), not when the window reports it has left.
  const emit = (full: boolean) =>
    page.evaluate((full) => (window as unknown as { __emit: (e: string, p: boolean) => void }).__emit('fullscreen-will-change', full), full);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __calls: string[] }).__calls.includes('plugin:event|listen'))).toBe(true);
  await emit(true);
  await expect.poll(logoX).toBeLessThan(20);
  await emit(false);
  await expect.poll(logoX).toBeGreaterThanOrEqual(80);
});

test('desktop app on Windows: our own minimize, maximize and close at the right of the row', async ({ page }) => {
  await fakeDesktop(page, 'Win32', true);
  await page.goto('./');
  const strip = page.locator('#tabStrip');
  await expect(strip).toHaveAttribute('data-tauri-drag-region', 'deep');
  const buttons = strip.locator('.window-controls button');
  await expect(buttons).toHaveCount(3);
  // A maximized window offers "Restore down".
  await expect(strip.locator('.window-maximize')).toHaveAttribute('aria-label', 'Restore down');
  // At the right edge, the row's full height.
  const close = (await strip.locator('.window-close').boundingBox())!;
  const row = (await strip.boundingBox())!;
  expect(Math.round(close.x + close.width)).toBe(Math.round(row.x + row.width));
  expect(Math.round(close.height)).toBe(Math.round(row.height));

  const calls = () => page.evaluate(() => (window as unknown as { __calls: string[] }).__calls);
  await strip.locator('.window-minimize').click();
  await strip.locator('.window-maximize').click();
  // Close asks the window to close, as the system's × does (Rust may keep it in the tray).
  await strip.locator('.window-close').click();
  await expect.poll(calls).toEqual(
    expect.arrayContaining(['plugin:window|minimize', 'plugin:window|toggle_maximize', 'plugin:window|close']),
  );
  // Never destroy: that would skip the tray for waiting alerts.
  expect(await calls()).not.toContain('plugin:window|destroy');
});
