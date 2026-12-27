import { test as base, expect, type Page, type WebSocketRoute } from '@playwright/test';

// A made-up Binance for the tests: the same REST answers and live stream the app gets from
// data-api.binance.vision, made from a formula, so a bar has the same prices on every page of
// history and in every run. Every other site is cut off: the tests never touch the network.

const REST = 'https://data-api.binance.vision/api/v3/';
const STREAM = /^wss:\/\/data-stream\.binance\.vision\//;

const INTERVALS: Record<string, number> = {
  '1m': 60,
  '3m': 180,
  '5m': 300,
  '15m': 900,
  '30m': 1800,
  '1h': 3600,
  '2h': 7200,
  '4h': 14_400,
  '6h': 21_600,
  '12h': 43_200,
  '1d': 86_400,
  '1w': 604_800,
  '1M': 2_592_000,
};

/** Symbols the made-up exchange lists, with a typical price and 24h change. */
export const SYMBOLS: Record<string, { price: number; change: number; volume: number }> = {
  BTCUSDT: { price: 92_000, change: 1.2, volume: 9e9 },
  ETHUSDT: { price: 3_100, change: -0.8, volume: 5e9 },
  SOLUSDT: { price: 150, change: 3.1, volume: 2e9 },
  XRPUSDT: { price: 2.2, change: -2.4, volume: 1e9 },
  BNBUSDT: { price: 900, change: 0.4, volume: 8e8 },
  DOGEUSDT: { price: 0.31, change: 5.6, volume: 6e8 },
};

/** Price at a moment: a slow wave and two faster ones around the symbol's price. */
export function priceAt(symbol: string, seconds: number): number {
  const base = SYMBOLS[symbol]?.price ?? 100;
  const day = seconds / 86_400;
  return base * (1 + 0.04 * Math.sin(day / 9) + 0.012 * Math.sin(day * 2.3) + 0.004 * Math.sin(day * 17));
}

export function bar(symbol: string, time: number, step: number): [number, string, string, string, string, string] {
  const open = priceAt(symbol, time);
  const close = priceAt(symbol, time + step);
  const mid = priceAt(symbol, time + step / 2);
  const wick = Math.abs(close - open) * 0.6 + open * 0.0008;
  const high = Math.max(open, close, mid) + wick;
  const low = Math.min(open, close, mid) - wick;
  const decimals = open < 10 ? 4 : 2;
  return [time * 1000, open.toFixed(decimals), high.toFixed(decimals), low.toFixed(decimals), close.toFixed(decimals), '123.456'];
}

function klines(url: URL): unknown[] {
  const symbol = url.searchParams.get('symbol') ?? 'BTCUSDT';
  const step = INTERVALS[url.searchParams.get('interval') ?? '1h'] ?? 3600;
  const limit = Math.min(1000, Number(url.searchParams.get('limit') ?? 500));
  const endMs = Number(url.searchParams.get('endTime') ?? Date.now());
  const last = Math.floor(endMs / 1000 / step) * step;
  const rows = [];
  for (let i = limit - 1; i >= 0; i--) rows.push(bar(symbol, last - i * step, step));
  return rows;
}

function miniTickers(url: URL): unknown[] {
  const only = url.searchParams.get('symbols');
  const wanted = only ? (JSON.parse(only) as string[]) : Object.keys(SYMBOLS);
  return wanted
    .filter((s) => SYMBOLS[s])
    .map((s) => {
      const { price, change, volume } = SYMBOLS[s];
      return { symbol: s, openPrice: String(price), lastPrice: String(price * (1 + change / 100)), quoteVolume: String(volume), count: 10 };
    });
}

function exchangeInfo(url: URL): unknown {
  const wanted = JSON.parse(url.searchParams.get('symbols') ?? '[]') as string[];
  return {
    symbols: wanted.map((s) => ({ symbol: s, filters: [{ filterType: 'PRICE_FILTER', tickSize: (SYMBOLS[s]?.price ?? 100) < 10 ? '0.00010000' : '0.01000000' }] })),
  };
}

/** The live side of the made-up exchange: the kline streams the chart has open. */
export class Market {
  private streams: { url: string; ws: WebSocketRoute }[] = [];

  /** Requests the app made for bars, in order ("BTCUSDT 1h"). */
  readonly klineRequests: string[] = [];
  /** How long the made-up exchange takes to answer a request for bars (a slow network). */
  klineDelayMs = 0;
  /** Requests for bars not answered yet. */
  pendingKlines = 0;

  async attach(page: Page): Promise<void> {
    await page.context().route(
      (url) => url.hostname !== '127.0.0.1' && url.hostname !== 'localhost',
      async (route) => {
        const url = new URL(route.request().url());
        if (!url.href.startsWith(REST)) return route.abort();
        const path = url.pathname.split('/').pop();
        let body: unknown;
        if (path === 'klines') {
          this.klineRequests.push(`${url.searchParams.get('symbol')} ${url.searchParams.get('interval')}`);
          body = klines(url);
          if (this.klineDelayMs > 0) {
            this.pendingKlines++;
            await new Promise((r) => setTimeout(r, this.klineDelayMs));
            this.pendingKlines--;
          }
        } else if (path === '24hr') body = miniTickers(url);
        else if (path === 'exchangeInfo') body = exchangeInfo(url);
        else return route.fulfill({ status: 404, body: '{}' });
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      },
    );
    // Binance's streams are answered here (and only speak when a test says so); any other
    // socket is closed at once, as if the site could not be reached.
    await page.routeWebSocket(/^wss?:\/\//, (ws) => {
      if (!STREAM.test(ws.url())) return void ws.close();
      this.streams.push({ url: ws.url(), ws });
      ws.onClose(() => (this.streams = this.streams.filter((s) => s.ws !== ws)));
    });
  }

  /** Waits for the chart's live stream of `symbol` on `tf` ("btcusdt@kline_1h"). */
  async waitForStream(symbol: string, tf: string): Promise<void> {
    const name = `${symbol.toLowerCase()}@kline_${tf}`;
    await expect.poll(() => this.streams.some((s) => s.url.endsWith(name)), { message: `stream ${name}` }).toBe(true);
  }

  /** Sends a live update of the forming bar with `close` as its latest price. */
  sendPrice(symbol: string, tf: string, close: number): void {
    const step = INTERVALS[tf];
    const time = Math.floor(Date.now() / 1000 / step) * step;
    const open = priceAt(symbol, time);
    const k = {
      t: time * 1000,
      o: String(open),
      h: String(Math.max(open, close)),
      l: String(Math.min(open, close)),
      c: String(close),
      v: '1',
    };
    const name = `${symbol.toLowerCase()}@kline_${tf}`;
    for (const s of this.streams) if (s.url.endsWith(name)) s.ws.send(JSON.stringify({ e: 'kline', s: symbol, k }));
  }
}

/**
 * The test with a `market` and an app that has loaded: a fresh browser profile (no drawings,
 * settings or watchlist), BTCUSDT 1h from the made-up Binance.
 */
export const test = base.extend<{ market: Market; app: Page }>({
  market: async ({ page }, use) => {
    const market = new Market();
    await market.attach(page);
    await use(market);
  },
  app: async ({ page, market }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // The web build carries the Content Security Policy: anything it blocks fails the test.
    page.on('console', (m) => {
      if (m.type() === 'error' && /Content Security Policy/.test(m.text())) errors.push(m.text());
    });
    await page.goto('./');
    await expect(page.locator('.chart-panel.active .legend')).toContainText('BTCUSDT · 1H');
    await market.waitForStream('BTCUSDT', '1h');
    await use(page);
    expect(errors, 'errors on the page').toEqual([]);
  },
});

export { expect };

/** The chart's drawing area on the page, for clicking at a spot on it. */
export async function plotArea(page: Page): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await page.locator('.chart-panel.active .chart').boundingBox();
  if (!box) throw new Error('no chart');
  // The chart runs under the glass top bar (the phone shell's header): the part to click starts below it.
  const bar = (await page.locator('#top').boundingBox()) ?? (await page.locator('#mobileHeader').boundingBox());
  const top = Math.max(box.y, bar ? bar.y + bar.height : 0);
  // Leave out the price scale (right) and the time scale (bottom).
  return { x: box.x, y: top, width: box.width - 90, height: box.y + box.height - top - 40 };
}
