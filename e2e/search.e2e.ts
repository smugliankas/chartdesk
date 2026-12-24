import { expect, test } from './market';

// The symbol search (src/ui/symbolSheet.ts) over the made-up Binance (e2e/market.ts): six coins
// with known 24h changes; every other source is cut off.

const sheet = (app: import('@playwright/test').Page) => app.locator('.symbol-sheet');

test('the search lists markets by category, moves with the keys, shows the highlighted one and opens it', async ({ app }) => {
  await app.locator('#symbol').click();
  const s = sheet(app);
  await expect(s).toBeVisible();
  await expect(s.locator('.ss-field input')).toBeFocused();
  // An empty box: the busiest markets first, with a price and the 24h change.
  const names = s.locator('.ss-row .nm b');
  await expect(names.first()).toHaveText('BTCUSDT');
  await expect(names).toHaveCount(6);
  await expect(s.locator('.ss-row').first().locator('.px small')).toHaveText('+1.20%');
  await expect(s.locator('.ss-row').first().locator('.nm small')).toHaveText('Crypto');
  // Sources out of reach say so in the browse column.
  await expect(s.locator('.ss-nav[data-view="source:binance"] .n')).toHaveText('6');
  await expect(s.locator('.ss-nav[data-view="source:hyperliquid"] .n')).toHaveText('Out of reach');

  // Chips: Forex has none of these; Crypto all of them.
  await s.locator('.ss-chip[data-category="forex"]').click();
  await expect(s.locator('.ss-message')).toHaveText('No matches');
  await s.locator('.ss-chip[data-category="crypto"]').click();
  await expect(s.locator('.ss-chip.on')).toHaveText('Crypto');
  await expect(names).toHaveCount(6);
  await expect(s.locator('.ss-field input')).toBeFocused();

  // ↓ moves the highlight; the detail pane follows, with its changes filled in from bars.
  await app.keyboard.press('ArrowDown');
  await expect(s.locator('.ss-row.on .nm b')).toHaveText('ETHUSDT');
  const detail = s.locator('.ss-detail');
  await expect(detail.locator('.ss-dhead b')).toHaveText('ETHUSDT');
  await expect(detail.locator('.ss-dprice span')).toHaveText('-0.80%');
  await expect(detail.locator('.ss-changes span')).toHaveText([/%$/, /%$/, '-0.80%', /%$/]);
  await expect(detail.locator('.ss-week polyline')).toHaveCount(1);
  await expect(s.locator('.ss-row.on .ss-spark polyline')).toHaveCount(1);

  await app.keyboard.press('Enter');
  await expect(s).toBeHidden();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('ETHUSDT · 1H');

  // Esc closes without a change; the pick shows under Recent next time.
  await app.locator('#symbol').click();
  await app.keyboard.press('Escape');
  await expect(s).toBeHidden();
  await app.locator('#symbol').click();
  await s.locator('.ss-nav[data-view="recent"]').click();
  await expect(names).toHaveText(['ETHUSDT']);
});

test('top gainers and losers across sources, over a window that is remembered', async ({ app, market }) => {
  await app.locator('#symbol').click();
  const s = sheet(app);
  const names = s.locator('.ss-row .nm b');
  await s.locator('.ss-nav[data-view="gainers"]').click();
  await expect(s.locator('.ss-listhead h3')).toHaveText('Top gainers');
  // 24h: straight from the exchange's list, largest rise first, rises only.
  await expect(s.locator('.ss-seg button.on')).toHaveText('24h');
  await expect(names).toHaveText(['DOGEUSDT', 'SOLUSDT', 'BTCUSDT', 'BNBUSDT']);
  await expect(s.locator('.ss-row').first().locator('.rank')).toHaveText('1');
  await expect(s.locator('.ss-row').first().locator('.px small')).toHaveText('+5.60%');
  await s.locator('.ss-nav[data-view="losers"]').click();
  await expect(names).toHaveText(['XRPUSDT', 'ETHUSDT']);
  // Typing narrows the ranking.
  await app.keyboard.type('xrp');
  await expect(names).toHaveText(['XRPUSDT']);
  await app.keyboard.press('ControlOrMeta+a');
  await app.keyboard.press('Backspace');

  // An hour: from each market's 5-minute bars (some already fetched for the detail pane).
  await s.locator('.ss-seg button[data-window="1h"]').click();
  await expect(s.locator('.ss-seg button.on')).toHaveText('1h');
  await expect.poll(() => new Set(market.klineRequests.filter((r) => r.endsWith(' 5m'))).size).toBe(6);
  await expect(s.locator('.ss-row, .ss-message').first()).toBeVisible();

  await app.keyboard.press('Escape');
  await app.locator('#symbol').click();
  await s.locator('.ss-nav[data-view="gainers"]').click();
  await expect(s.locator('.ss-seg button.on')).toHaveText('1h');
});

test('the star adds a market to the watchlist and takes it out again', async ({ app }) => {
  await app.locator('#symbol').click();
  const s = sheet(app);
  await s.locator('.ss-field input').fill('sol');
  const row = s.locator('.ss-row', { hasText: 'SOLUSDT' }).first();
  const starred = row.locator('.ss-star');
  const wasIn = (await starred.getAttribute('class'))!.includes(' in');
  if (wasIn) await starred.click(); // start from not in the watchlist
  await expect(starred).not.toHaveClass(/\bin\b/);
  await starred.click();
  await expect(starred).toHaveClass(/\bin\b/);
  await expect(s.locator('.ss-detail .ss-star')).toHaveClass(/\bin\b/);
  // The Watchlist view lists it (the box still says "sol").
  await s.locator('.ss-nav[data-view="watchlist"]').click();
  await expect(s.locator('.ss-row .nm b')).toHaveText(['SOLUSDT']);
  await s.locator('.ss-row .ss-star').click();
  await expect(s.locator('.ss-row .ss-star')).not.toHaveClass(/\bin\b/);
  await app.keyboard.press('Escape');
  const list = app.locator('#watchlist');
  if (!(await list.isVisible())) await app.locator('#watchlistToggle').click();
  await expect(list.locator('.wl-symbol', { hasText: /^SOLUSDT$/ })).toHaveCount(0);
});

/** A made-up Hyperliquid with gold, the Nasdaq and silver (the search's lists; no bars). */
async function hyperliquid(app: import('@playwright/test').Page): Promise<void> {
  const universe = { universe: ['GOLD', 'XYZ100', 'SILVER'].map((code) => ({ name: `xyz:${code}`, szDecimals: 2 })) };
  const ctx = { markPx: '2650.5', midPx: '2650.5', prevDayPx: '2600', dayNtlVlm: '1000000' };
  await app.route('https://api.hyperliquid.xyz/info', async (route) => {
    const body = route.request().postDataJSON() as { type: string };
    const answer = body.type === 'meta' ? universe : body.type === 'metaAndAssetCtxs' ? [universe, universe.universe.map(() => ctx)] : [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(answer) });
  });
}

test('what is typed in the search comes out in capitals, the caret staying where it was', async ({ app }) => {
  await app.locator('#symbol').click();
  const s = sheet(app);
  const box = s.locator('.ss-field input');
  await app.keyboard.type('eth');
  await expect(box).toHaveValue('ETH');
  await expect(s.locator('.ss-row .nm b').first()).toHaveText('ETHUSDT');
  await expect(s.locator('.ss-row').first().locator('mark')).toHaveText('ETH');
  // A letter typed in the middle: in capitals, and the caret right after it.
  await app.keyboard.press('ArrowLeft');
  await app.keyboard.press('ArrowLeft');
  await app.keyboard.type('x');
  await expect(box).toHaveValue('EXTH');
  expect(await box.evaluate((i: HTMLInputElement) => [i.selectionStart, i.selectionEnd])).toEqual([2, 2]);
  // The placeholder is left as it is written.
  await app.keyboard.press('ControlOrMeta+a');
  await app.keyboard.press('Backspace');
  await expect(box).toHaveAttribute('placeholder', 'Search markets: gold, BTC, NAS100…');
  await app.keyboard.press('Escape');

  // A letter typed on the chart opens the search with it, in capitals, and the rest follow.
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.type('sol');
  await expect(s).toBeVisible();
  await expect(box).toHaveValue('SOL');
  await expect(s.locator('.ss-row .nm b').first()).toHaveText('SOLUSDT');
});

test('a plain name in lower case finds its market: "gold" finds gold, "nasdaq" the Nasdaq', async ({ app }) => {
  await hyperliquid(app);
  await app.locator('#symbol').click();
  const s = sheet(app);
  const box = s.locator('.ss-field input');
  await app.keyboard.type('gold');
  await expect(box).toHaveValue('GOLD');
  await expect(s.locator('.ss-row .nm b').first()).toHaveText('XAUUSD');
  await app.keyboard.press('ControlOrMeta+a');
  await app.keyboard.type('nasdaq');
  await expect(box).toHaveValue('NASDAQ');
  await expect(s.locator('.ss-row .nm b')).toHaveText(['NAS100']);
});

test.describe('in Turkish', () => {
  test.use({ locale: 'tr-TR' });

  test('"altın" in lower case finds gold, and a dotted capital İ counts as I', async ({ app }) => {
    await hyperliquid(app);
    await app.locator('#symbol').click();
    const s = sheet(app);
    const box = s.locator('.ss-field input');
    await app.keyboard.type('altın');
    await expect(box).toHaveValue('ALTIN');
    await expect(s.locator('.ss-row .nm b').first()).toHaveText('XAUUSD');
    // A Turkish keyboard's i with Caps Lock gives İ: still "SILVER", which finds silver.
    await app.keyboard.press('ControlOrMeta+a');
    await app.keyboard.type('sİlver');
    await expect(box).toHaveValue('SILVER');
    await expect(s.locator('.ss-row .nm b')).toHaveText(['XAGUSD']);
  });
});

test("the watchlist's add box takes what is typed in capitals too", async ({ app }) => {
  const list = app.locator('#watchlist');
  if (!(await list.isVisible())) await app.locator('#watchlistToggle').click();
  const box = list.locator('.wl-add input');
  await box.click();
  await app.keyboard.type('xrp');
  await expect(box).toHaveValue('XRP');
  const item = list.locator('.symbol-list .symbol-item').first();
  await expect(item.locator('.symbol-name')).toContainText('XRPUSDT');
  await expect(item.locator('mark')).toHaveText('XRP');
  await expect(box).toHaveAttribute('placeholder', /\S/);
  await app.keyboard.press('Escape');
});
