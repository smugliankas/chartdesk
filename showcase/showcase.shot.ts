import { expect, test, type Page } from '@playwright/test';
import { candles, openApp } from './market';
import { addIndicator, dayLevelsOnly, goldDrawings, outcome, replayTime, seed, settings, watchlist } from './setup';

// The README's screenshots. Run with `npm run showcase`; the images go to docs/showcase/.
// Everything on them is made up (showcase/market.ts): no real prices, no stock images.

const OUT = 'docs/showcase';

test('ICT setup on gold, with the watchlist', async ({ page }) => {
  await seed(page, {
    settings: settings('XAUUSD', '15m'),
    tabs: {
      tabs: [
        { id: 'a', provider: 'hyperliquid', symbol: 'XAUUSD', timeframe: '15m' },
        { id: 'b', provider: 'hyperliquid', symbol: 'NAS100', timeframe: '5m' },
        { id: 'c', provider: 'hyperliquid', symbol: 'EURUSD', timeframe: '1h' },
      ],
      active: 'a',
    },
    watchlist,
    panel: { open: true, view: 'watchlist', width: 280 },
    'drawings:hyperliquid:XAUUSD': goldDrawings(),
  });
  await openApp(page, 'XAUUSD');
  await addIndicator(page, 'ICT Killzones');
  await addIndicator(page, 'Previous Day');
  await dayLevelsOnly(page);
  await expect(page.getByText(/^PDH \d/)).toBeVisible();
  await expect(page.locator('.wl-row, [data-symbol]').first()).toBeVisible();
  await page.mouse.move(1200, 880);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/ict-gold.png` });
});

/** The chart's drawing area on the page (without the price and time scales). */
async function plot(page: Page) {
  const box = (await page.locator('.chart-panel.active .chart').boundingBox())!;
  return { x: box.x, y: box.y, width: box.width - 90, height: box.height - 40 };
}

test('trading in bar replay', async ({ page }) => {
  await seed(page, {
    settings: settings('NAS100', '15m'),
    watchlist,
    panel: { open: true, view: 'trades', width: 300 },
  });
  await openApp(page, 'NAS100');
  const area = await plot(page);
  await page.locator('#replay').click();
  await page.mouse.click(area.x + area.width * 0.3, area.y + area.height * 0.5);
  const ticket = page.locator('#orderTicket');
  await ticket.click();
  const panel = page.locator('#tradesPanel');
  if (!(await panel.isVisible())) await page.locator('#tradesToggle').click();
  const step = async (n: number) => {
    for (let i = 0; i < n; i++) await page.keyboard.press('Shift+ArrowRight');
  };
  // Made-up trades for a made-up market: each 1:2 with $200 at risk, the direction picked from
  // the bars ahead so the session reads like a decent one (three wins, one loss, one still open).
  const wanted = ['win', 'win', 'loss', 'win', 'open'];
  for (const want of wanted) {
    let placed = false;
    for (let tries = 0; tries < 40 && !placed; tries++) {
      const time = await replayTime(page);
      const bar = candles('NAS100', '15m').find((b) => b.time === time)!;
      const risk = Math.round(bar.close * 0.0012);
      const long = [true, false].find((l) => outcome('NAS100', '15m', time, l, bar.close, risk)?.result === (want === 'open' ? 'win' : want));
      if (long === undefined) {
        await step(2);
        continue;
      }
      await ticket.locator('input[data-field="sl"]').fill(String(long ? bar.close - risk : bar.close + risk));
      await ticket.locator('input[data-field="tp"]').fill(String(long ? bar.close + 2 * risk : bar.close - 2 * risk));
      await ticket.locator('input[data-field="risk"]').fill('200');
      await ticket.locator(long ? '.ot-buy' : '.ot-sell').click();
      await expect(panel.locator('.tp-row.live')).toHaveCount(1);
      placed = true;
    }
    expect(placed, `a trade that ends as a ${want}`).toBe(true);
    // The last one stays open, its stop and target on the chart.
    if (want === 'open') {
      await step(1);
      await expect(panel.locator('.tp-row.live')).toHaveCount(1);
      break;
    }
    for (let i = 0; i < 200 && (await panel.locator('.tp-row.live').count()) > 0; i++) await step(1);
    await step(8);
  }
  await page.mouse.move(area.x + area.width + 300, area.y + area.height + 300);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/replay-trading.png` });
});

test('indicators', async ({ page }) => {
  await seed(page, {
    settings: settings('NAS100', '1h'),
    watchlist,
    panel: { open: false, view: 'watchlist', width: 280 },
  });
  await openApp(page, 'NAS100');
  for (const name of ['Supertrend', 'Volume Profile', 'Relative Strength', 'MACD']) await addIndicator(page, name);
  await page.mouse.move(1000, 880);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/indicators.png` });
});

test('split layout', async ({ page }) => {
  const chart = (symbol: string, timeframe: string) => ({ provider: 'hyperliquid', symbol, timeframe });
  await seed(page, {
    settings: settings('XAUUSD', '15m'),
    tabs: {
      tabs: [
        {
          id: 'a',
          ...chart('XAUUSD', '15m'),
          // Top-down on gold (4h and 15m, the drawings in both), silver next to it for SMT.
          layout: { kind: '4', active: 1, links: { crosshair: true }, sizes: { col: 0.42, row: 0.5 }, panels: [chart('XAUUSD', '4h'), chart('XAUUSD', '15m'), chart('XAGUSD', '15m'), chart('NAS100', '1h')] },
        },
      ],
      active: 'a',
    },
    watchlist,
    panel: { open: false, view: 'watchlist', width: 280 },
    'drawings:hyperliquid:XAUUSD': goldDrawings(),
  });
  await openApp(page, 'XAUUSD');
  await addIndicator(page, 'ICT Killzones');
  await addIndicator(page, 'Previous Day');
  await dayLevelsOnly(page, 'chartdesk:indicators:2');
  await expect(page.locator('#chartWrap .chart-panel:not(.hidden) .legend').nth(3)).toContainText('NAS100');
  // The mouse on the 15m chart: every other chart shows the same moment.
  const box = (await page.locator('.chart-panel.active .chart').boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.45);
  await page.mouse.move(box.x + box.width * 0.64, box.y + box.height * 0.42);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}/split-layout.png` });
});
