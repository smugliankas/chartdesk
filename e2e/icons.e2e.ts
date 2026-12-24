import { expect, test } from './market';

// Symbol icons (src/symbols/icon.ts): our own simplified flags for indices and forex pairs,
// solid tiles for the rest. The watchlist draws an icon from the name alone, so cTrader's
// names (not signed in: no request is made) show every kind.
const ITEMS = ['NAS100', 'EURUSD', 'XAUUSD', 'AAPL.US', 'USOIL', 'ZZTOP'];

test('symbol icons: an index is its flag alone, a pair two flags, the rest solid tiles', async ({ page, market }) => {
  await page.addInitScript((items) => {
    if (localStorage.getItem('e2e.icons')) return;
    localStorage.setItem('e2e.icons', '1');
    localStorage.setItem('chartdesk:watchlist', JSON.stringify({ items: items.map((symbol) => ({ providerId: 'ctrader', symbol })) }));
    localStorage.setItem('chartdesk:panel', JSON.stringify({ open: true, view: 'watchlist', width: 280 }));
  }, ITEMS);
  await page.goto('./');
  await expect(page.locator('.chart-panel.active .legend')).toContainText('BTCUSDT · 1H');
  await market.waitForStream('BTCUSDT', '1h');

  const icon = (symbol: string) => page.locator('.wl-label', { hasText: symbol }).locator('.sym-icon');
  for (const s of ITEMS) await expect(icon(s)).toHaveCount(1);

  // An index: the country's flag fills the tile, nothing else on it (no arrow, no corner flag).
  const nas = icon('NAS100');
  await expect(nas).toHaveClass(/\bindex\b/);
  await expect(nas.locator('img')).toHaveCount(1);
  await expect(nas.locator('img')).toHaveAttribute('src', /\/us[-.][\w.-]*svg$/);
  await expect(nas.locator('svg, span')).toHaveCount(0);

  // A pair: two of our flags, the quote's cut along the diagonal, a light line between them.
  const eurusd = icon('EURUSD');
  await expect(eurusd.locator('img')).toHaveCount(2);
  await expect(eurusd.locator('img.base')).toHaveAttribute('src', /\/eu[-.][\w.-]*svg$/);
  await expect(eurusd.locator('img.quote')).toHaveAttribute('src', /\/us[-.][\w.-]*svg$/);
  const look = await eurusd.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      radius: parseFloat(s.borderTopLeftRadius),
      size: el.getBoundingClientRect().width,
      edge: getComputedStyle(el, '::after').boxShadow,
      line: getComputedStyle(el, '::before').backgroundImage,
    };
  });
  // Corners in proportion to the size; a thin edge in the theme's tone (dark here).
  expect(look.radius).toBeCloseTo(look.size * 0.27, 1);
  expect(look.edge).toContain('rgba(255, 255, 255, 0.16)');
  expect(look.line).toContain('rgba(255, 255, 255, 0.85)');

  // Every flag drawn is loaded (a broken file would have no size).
  for (const img of await page.locator('.wl-label .sym-icon img').all()) {
    await expect.poll(() => img.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }

  // Gold, oil: solid tiles, no gradient.
  for (const [s, color] of [['XAUUSD', 'rgb(212, 169, 69)'], ['USOIL', 'rgb(38, 42, 49)']]) {
    const bg = await icon(s).evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).backgroundImage]);
    expect(bg).toEqual([color, 'none']);
  }
  await expect(icon('XAUUSD')).toHaveText('Au');

  // A stock: its letter on a small tile, the whole ticker once the tile is 28 px (search rows).
  const stock = icon('AAPL.US');
  await expect(stock.locator('.small')).toBeVisible();
  await expect(stock.locator('.small')).toHaveText('A');
  await expect(stock.locator('.big')).toBeHidden();
  await stock.evaluate((el) => el.style.setProperty('--size', '28px'));
  await expect(stock.locator('.big')).toBeVisible();
  await expect(stock.locator('.big')).toHaveText('AAPL');
  await expect(stock.locator('.small')).toBeHidden();

  // A name we can't tell: a quiet letter.
  await expect(icon('ZZTOP')).toHaveClass(/\bletter\b/);
  await expect(icon('ZZTOP')).toHaveText('Z');

  // On a light page the edge turns dark, so a white flag (Japan) keeps its shape.
  await page.evaluate(() => document.body.classList.add('light'));
  const edge = await eurusd.evaluate((el) => getComputedStyle(el, '::after').boxShadow);
  expect(edge).toContain('rgba(0, 0, 0, 0.14)');
});
