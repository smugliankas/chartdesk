import type { Page } from '@playwright/test';
import { candles, NOW } from './market';

// What the README's screenshots and animations share: the app's saved state, the indicators,
// and gold's ICT setup in the made-up market (showcase/market.ts).

export const HOUR = 3600;
const now = NOW / 1000;
/** New York time (EST) of a moment, as hours, for picking bars of a session. */
const nyHour = (t: number) => new Date((t - 5 * HOUR) * 1000).getUTCHours() + new Date(t * 1000).getUTCMinutes() / 60;

/** Puts the app's saved state in place before it starts, as if it had been used. */
export async function seed(page: Page, state: Record<string, unknown>): Promise<void> {
  const entries = Object.entries(state).map(([k, v]) => [`chartdesk:${k}`, JSON.stringify(v)]);
  await page.addInitScript((list) => {
    if (localStorage.getItem('showcase.seeded')) return;
    localStorage.clear();
    localStorage.setItem('showcase.seeded', '1');
    for (const [k, v] of list) localStorage.setItem(k, v);
  }, entries);
}

/**
 * Changes the saved indicators (settings the dialog would take many clicks for), then reloads.
 * `key`: another chart panel's (chartdesk:indicators:2 for the second of a split layout).
 */
export async function editIndicators(page: Page, edit: (list: Record<string, unknown>[]) => void, key = 'chartdesk:indicators'): Promise<void> {
  const list = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? '[]') as Record<string, unknown>[];
  edit(list);
  await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(list)]);
  await page.reload();
}

/** Only the previous day's high and low: the week's would crowd the picture. */
export async function dayLevelsOnly(page: Page, key?: string): Promise<void> {
  await editIndicators(
    page,
    (list) => {
      for (const c of list) if (c.kind === 'levels') for (const l of c.levels as { period: string; on: boolean }[]) l.on = l.period === 'day';
    },
    key,
  );
}

export async function addIndicator(page: Page, name: string): Promise<void> {
  // Below the glass top bar, which covers the chart's top.
  await page.locator('.chart-panel.active .chart').click({ position: { x: 5, y: 140 } });
  await page.keyboard.press('/');
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
}

export const watchlist = {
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

export const settings = (symbol: string, timeframe: string, autoScale = false) => ({
  provider: 'hyperliquid',
  timeframe,
  symbols: { hyperliquid: symbol },
  magnet: false,
  drawingsHidden: false,
  autoScale,
  toolGroups: {},
});

/** The points of gold's ICT setup on 15 minutes (times in seconds). */
export function goldSetup() {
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
  return { asiaLow, sweep, gap, dip, pdh, stop: sweep.low - 1.5, end: now + 4 * HOUR };
}

/** The sell-side liquidity line under Asia's low, swept by London. */
export function sslLine() {
  const { asiaLow, sweep } = goldSetup();
  return {
    id: 'ssl',
    type: 'trend',
    p1: { time: asiaLow.time, price: asiaLow.low },
    p2: { time: sweep.time, price: asiaLow.low },
    color: '#ef5350',
    width: 1,
    lineStyle: 'dotted',
    label: 'SSL',
    labelPos: 'bottom-left',
  };
}

/** Gold's ICT setup on 15 minutes, marked up the way a trader would. */
export function goldDrawings() {
  const { gap, dip, pdh, stop, end } = goldSetup();
  return [
    sslLine(),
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
      sl: stop,
      tp: pdh,
      endTime: end,
      color: '#787b86',
      width: 1,
    },
  ];
}

/**
 * How a 1:2 trade from the close of the bar at `time` would end, read from the made-up bars
 * ahead: 'win' if the target is reached first, 'loss' if the stop is (or both in one bar), and
 * after how many bars; null if neither.
 */
export function outcome(
  symbol: string,
  tf: string,
  time: number,
  long: boolean,
  entry: number,
  risk: number,
): { result: 'win' | 'loss'; bars: number } | null {
  const ahead = candles(symbol, tf).filter((b) => b.time > time);
  const sl = long ? entry - risk : entry + risk;
  const tp = long ? entry + 2 * risk : entry - 2 * risk;
  for (const [i, b] of ahead.entries()) {
    const stop = long ? b.low <= sl : b.high >= sl;
    const target = long ? b.high >= tp : b.low <= tp;
    if (stop) return { result: 'loss', bars: i + 1 };
    if (target) return { result: 'win', bars: i + 1 };
  }
  return null;
}

/** The replay's bar time (seconds), from the date in the replay bar ("Tue 17 Nov 2026 13:30", New York time). */
export async function replayTime(page: Page): Promise<number> {
  const text = (await page.locator('#replayBar').textContent()) ?? '';
  const m = /(\d{1,2}) (\w{3}) (\d{4})\s+(\d{2}):(\d{2})/.exec(text);
  if (!m) throw new Error(`no replay date in "${text}"`);
  const month = 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[2]) / 3;
  return Date.UTC(+m[3], month, +m[1], +m[4] + 5, +m[5]) / 1000;
}
