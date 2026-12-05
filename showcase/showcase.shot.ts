import { expect, test, type Page } from '@playwright/test';
import { candles, NOW, openApp } from './market';

// The README's screenshots. Run with `npm run showcase`; the images go to docs/showcase/.
// Everything on them is made up (showcase/market.ts): no real prices, no stock images.

const OUT = 'docs/showcase';
const HOUR = 3600;
const now = NOW / 1000;
/** New York time (EST) of a moment, as "HH:MM", for picking bars of a session. */
const nyHour = (t: number) => new Date((t - 5 * HOUR) * 1000).getUTCHours() + new Date(t * 1000).getUTCMinutes() / 60;

/** Puts the app's saved state in place before it starts, as if it had been used. */
async function seed(page: Page, state: Record<string, unknown>): Promise<void> {
  const entries = Object.entries(state).map(([k, v]) => [`chartdesk:${k}`, JSON.stringify(v)]);
  await page.addInitScript((list) => {
    if (localStorage.getItem('showcase.seeded')) return;
    localStorage.clear();
    localStorage.setItem('showcase.seeded', '1');
    for (const [k, v] of list) localStorage.setItem(k, v);
  }, entries);
}

/** Changes the saved indicators (settings the dialog would take many clicks for), then reloads. */
async function editIndicators(page: Page, edit: (list: Record<string, unknown>[]) => void): Promise<void> {
  const list = JSON.parse((await page.evaluate(() => localStorage.getItem('chartdesk:indicators'))) ?? '[]') as Record<string, unknown>[];
  edit(list);
  await page.evaluate((v) => localStorage.setItem('chartdesk:indicators', v), JSON.stringify(list));
  await page.reload();
}

async function addIndicator(page: Page, name: string): Promise<void> {
  await page.locator('#chart').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('/');
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
}

const watchlist = {
  items: [
    { section: 'Metals', id: 'metals' },
    { providerId: 'hyperliquid', symbol: 'XAUUSD' },
    { providerId: 'hyperliquid', symbol: 'XAGUSD' },
    { section: 'Indices', id: 'indices' },
    { providerId: 'hyperliquid', symbol: 'NAS100' },
    { providerId: 'hyperliquid', symbol: 'US500' },
    { section: 'Forex', id: 'forex' },
    { providerId: 'hyperliquid', symbol: 'EURUSD' },
    { providerId: 'hyperliquid', symbol: 'GBPUSD' },
    { providerId: 'hyperliquid', symbol: 'USDJPY' },
    { section: 'Energy', id: 'energy' },
    { providerId: 'hyperliquid', symbol: 'USOIL' },
  ],
};

const settings = (symbol: string, timeframe: string) => ({
  provider: 'hyperliquid',
  timeframe,
  symbols: { hyperliquid: symbol },
  magnet: false,
  drawingsHidden: false,
  autoScale: false,
  toolGroups: {},
});

/** Gold's ICT setup on 15 minutes, marked up the way a trader would. */
function goldDrawings() {
  const bars = candles('XAUUSD', '15m');
  const today = bars.filter((b) => b.time >= now - 18 * HOUR);
  // Asia (20:00–00:00 New York) low, and the London bar that took it.
  const asia = today.filter((b) => nyHour(b.time) >= 20 || nyHour(b.time) < 0.01);
  const asiaLow = asia.reduce((a, b) => (b.low < a.low ? b : a));
  const london = today.filter((b) => b.time > asiaLow.time && nyHour(b.time) >= 2 && nyHour(b.time) < 5);
  const sweep = london.reduce((a, b) => (b.low < a.low ? b : a));
  // The first fair value gap up after the sweep: a bar whose low is above the high two bars back.
  const i = bars.findIndex((b, k) => b.time > sweep.time && k >= 2 && b.low > bars[k - 2].high);
  const gap = { top: bars[i].low, bottom: bars[i - 2].high, time: bars[i - 1].time };
  // New York's dip into it is the entry; the stop under the sweep, the target the previous day's high.
  const ny = bars.filter((b) => b.time > gap.time && nyHour(b.time) >= 7 && nyHour(b.time) < 10);
  const dip = ny.reduce((a, b) => (b.low < a.low ? b : a));
  const pdh = Math.max(...bars.filter((b) => b.time >= now - 40 * HOUR && b.time < Date.UTC(2026, 10, 18) / 1000).map((b) => b.high));
  return [
    {
      id: 'ssl',
      type: 'trend',
      p1: { time: asiaLow.time, price: asiaLow.low },
      p2: { time: sweep.time, price: asiaLow.low },
      color: '#ef5350',
      width: 1,
      lineStyle: 'dotted',
      label: 'SSL',
      labelPos: 'bottom-left',
    },
    {
      id: 'fvg',
      type: 'rect',
      p1: { time: gap.time, price: gap.top },
      p2: { time: dip.time, price: gap.bottom },
      color: '#2962ff',
      fillColor: '#2962ff',
      width: 1,
      lineStyle: 'dashed',
      label: 'FVG',
      labelPos: 'middle-center',
    },
    {
      id: 'long',
      type: 'long',
      entry: { time: dip.time, price: gap.top },
      sl: sweep.low - 1.5,
      tp: pdh,
      endTime: now + 4 * HOUR,
      color: '#787b86',
      width: 1,
    },
  ];
}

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
  // Only the previous day's high and low: the week's would crowd this picture.
  await editIndicators(page, (list) => {
    for (const c of list) if (c.kind === 'levels') for (const l of c.levels as { period: string; on: boolean }[]) l.on = l.period === 'day';
  });
  await expect(page.getByText(/^PDH \d/)).toBeVisible();
  await expect(page.locator('.wl-row, [data-symbol]').first()).toBeVisible();
  await page.mouse.move(1200, 880);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/ict-gold.png` });
});

/** The chart's drawing area on the page (without the price and time scales). */
async function plot(page: Page) {
  const box = (await page.locator('#chart').boundingBox())!;
  return { x: box.x, y: box.y, width: box.width - 90, height: box.height - 40 };
}

/**
 * How a trade from the close of the bar at `time` would end, read from the made-up bars ahead:
 * 'win' if the target is reached first, 'loss' if the stop is (or both in one bar), null if neither.
 */
function outcome(symbol: string, tf: string, time: number, long: boolean, entry: number, risk: number): 'win' | 'loss' | null {
  const ahead = candles(symbol, tf).filter((b) => b.time > time);
  const sl = long ? entry - risk : entry + risk;
  const tp = long ? entry + 2 * risk : entry - 2 * risk;
  for (const b of ahead) {
    const stop = long ? b.low <= sl : b.high >= sl;
    const target = long ? b.high >= tp : b.low <= tp;
    if (stop) return 'loss';
    if (target) return 'win';
  }
  return null;
}

/** The replay's bar time (seconds), from the date in the replay bar ("Tue 17 Nov 2026 13:30", New York time). */
async function replayTime(page: Page): Promise<number> {
  const text = (await page.locator('#replayBar').textContent()) ?? '';
  const m = /(\d{1,2}) (\w{3}) (\d{4})\s+(\d{2}):(\d{2})/.exec(text);
  if (!m) throw new Error(`no replay date in "${text}"`);
  const month = 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[2]) / 3;
  return Date.UTC(+m[3], month, +m[1], +m[4] + 5, +m[5]) / 1000;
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
      const long = [true, false].find((l) => outcome('NAS100', '15m', time, l, bar.close, risk) === (want === 'open' ? 'win' : want));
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
