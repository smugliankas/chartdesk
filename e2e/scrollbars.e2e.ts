import { expect, test } from './market';

// Scroll bars off the Mac (ui/scrollbars.ts): drawn by the app like the Mac's. Playwright's
// Chromium hides every scroll bar unless told not to.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

const MANY = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', ...Array.from({ length: 35 }, (_, i) => `COIN${i}USDT`)];

async function openAs(app: import('@playwright/test').Page, platform: string) {
  await app.addInitScript((p) => Object.defineProperty(navigator, 'platform', { get: () => p }), platform);
  await app.evaluate((symbols) => {
    localStorage.setItem('chartdesk:watchlist', JSON.stringify({ items: symbols.map((symbol) => ({ providerId: 'binance', symbol })) }));
  }, MANY);
  await app.reload();
  await expect(app.locator('.wl-row')).toHaveCount(MANY.length);
}

test('off the Mac, the watchlist scroll bar is a thin pill shown while the mouse is on the list or it scrolls', async ({ app, browserName }) => {
  test.skip(browserName === 'webkit', 'the Mac keeps its own scroll bars');
  await openAs(app, 'Win32');
  await expect(app.locator('html')).toHaveClass(/custom-scrollbars/);
  const rows = app.locator('.wl-rows');
  const box = (await rows.boundingBox())!;
  // The bar's strip, at the list's right edge.
  const bar = { x: box.x + box.width - 10, y: box.y, width: 10, height: 200 };
  await app.mouse.move(700, 450);
  const rest = await app.screenshot({ clip: bar });

  // The mouse on the list: the bar shows.
  await app.mouse.move(box.x + 60, box.y + 100);
  await expect(rows).toHaveClass(/scroll-shown/);
  expect((await app.screenshot({ clip: bar })).equals(rest)).toBe(false);
  // Gone with the mouse, a moment after the list last scrolled.
  await app.mouse.wheel(0, 120);
  await app.mouse.move(700, 450);
  await expect(rows).toHaveClass(/scroll-shown/);
  await expect(rows).not.toHaveClass(/scroll-shown/);
  // Back at the top (that is a scroll too), the strip is as it was.
  await rows.evaluate((el) => (el.scrollTop = 0));
  await expect(rows).toHaveClass(/scroll-shown/);
  await expect(rows).not.toHaveClass(/scroll-shown/);
  expect((await app.screenshot({ clip: bar })).equals(rest)).toBe(true);
  // A list that doesn't scroll has no bar to show.
  await app.locator('#settings').hover();
  await expect(app.locator('.scroll-shown')).toHaveCount(0);
});

test('on the Mac the system keeps its own scroll bars', async ({ app }) => {
  await openAs(app, 'MacIntel');
  await expect(app.locator('html')).not.toHaveClass(/custom-scrollbars/);
  await app.locator('.wl-rows').hover();
  await expect(app.locator('.scroll-shown')).toHaveCount(0);
});
