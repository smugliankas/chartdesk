import { expect, type Page, type WebSocketRoute } from '@playwright/test';

// A made-up Hyperliquid for the README's screenshots: gold, indices and forex whose prices look
// like a real market (a random walk, quieter in Asia and busier in London and New York, slower
// at weekends), the same in every run. The last day and a half of gold is scripted to show an
// ICT setup: an Asia range, London sweeping its low, a displacement up leaving a fair value
// gap, New York coming back into it. No other site is reached.

const INFO = 'https://api.hyperliquid.xyz/info';
const WS = /^wss:\/\/api\.hyperliquid\.xyz\/ws/;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** The moment the screenshots are taken: Wednesday 18 November 2026, 11:15 in New York (EST). */
export const NOW = Date.UTC(2026, 10, 18, 16, 15);
/** Midnight in New York (EST, UTC−5) at the start of a day, `days` from NOW's day. */
const nyMidnight = (days: number) => Date.UTC(2026, 10, 18 + days, 5, 0);

const HISTORY_DAYS = 420;

interface Spec {
  /** trade.xyz's code (the coin is "xyz:CODE"). */
  code: string;
  /** The last price. */
  price: number;
  /** Typical daily move, as a fraction. */
  dailyVol: number;
  /** 24h change shown in the watchlist, in percent. */
  change: number;
  szDecimals: number;
  seed: number;
}

/** By the app's symbol. */
export const MARKETS: Record<string, Spec> = {
  XAUUSD: { code: 'GOLD', price: 4182.4, dailyVol: 0.011, change: 0.42, szDecimals: 4, seed: 11 },
  XAGUSD: { code: 'SILVER', price: 52.84, dailyVol: 0.02, change: 1.18, szDecimals: 2, seed: 12 },
  NAS100: { code: 'XYZ100', price: 25_412, dailyVol: 0.013, change: -0.36, szDecimals: 4, seed: 13 },
  US500: { code: 'SP500', price: 6_874.5, dailyVol: 0.01, change: -0.21, szDecimals: 3, seed: 14 },
  EURUSD: { code: 'EUR', price: 1.16245, dailyVol: 0.0045, change: 0.12, szDecimals: 0, seed: 15 },
  GBPUSD: { code: 'GBP', price: 1.33918, dailyVol: 0.005, change: -0.08, szDecimals: 0, seed: 16 },
  USDJPY: { code: 'JPY', price: 154.37, dailyVol: 0.0055, change: 0.27, szDecimals: 1, seed: 17 },
  USOIL: { code: 'CL', price: 61.42, dailyVol: 0.02, change: -1.34, szDecimals: 2, seed: 18 },
};

const SYMBOL_OF_CODE = new Map(Object.entries(MARKETS).map(([symbol, s]) => [s.code, symbol]));

/**
 * Gold's script, from Monday 18:00 New York: [hours from then, move from the price then in %].
 * Tuesday's high (+0.85) is the previous day's high on Wednesday, the liquidity above.
 */
const GOLD_SCRIPT: [number, number][] = [
  [0, 0],
  [2, 0.1],
  [4, -0.05],
  [6, 0.08],
  [8.5, 0.35],
  [10, 0.55],
  [14.5, 0.4],
  [16, 0.85],
  [19, 0.5],
  [22, 0.3],
  // Wednesday's Asia range, about +0.28 to +0.44.
  [26, 0.43],
  [28, 0.29],
  [30, 0.38],
  // London: below the Asia low, then a fast move up that leaves a gap.
  [32, 0.33],
  [32.75, 0.17],
  [33.1, 0.2],
  [33.85, 0.7],
  [34.5, 0.63],
  [36, 0.71],
  [37.5, 0.6],
  // New York: back into the gap, then up toward the high.
  [38.75, 0.47],
  [39.5, 0.51],
  [40.5, 0.73],
  [41.25, 0.78],
];
const SCRIPT_START = nyMidnight(-2) + 18 * HOUR;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand: () => number): () => number {
  return () => {
    const u = Math.max(rand(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  };
}

/** How busy the market is at a moment (1 on average): by the hour in New York and the weekday. */
function activity(ms: number): number {
  const ny = new Date(ms - 5 * HOUR);
  const h = ny.getUTCHours() + ny.getUTCMinutes() / 60;
  const day = ny.getUTCDay();
  // Friday 17:00 to Sunday 18:00 New York: the underlying market is shut, the futures drift.
  const weekend = (day === 5 && h >= 17) || day === 6 || (day === 0 && h < 18);
  if (weekend) return 0.5;
  if (h >= 8 && h < 11) return 1.7;
  if (h >= 2 && h < 5) return 1.4;
  if (h >= 11 && h < 16) return 1.1;
  if (h >= 5 && h < 8) return 0.9;
  if (h >= 16 && h < 18) return 0.5;
  return 0.6;
}

interface Minutes {
  start: number;
  /** Price at the end of each minute. */
  close: Float64Array;
  high: Float64Array;
  low: Float64Array;
  volume: Float64Array;
}

const cache = new Map<string, Minutes>();

/** One price a minute for the whole history, ending at NOW. */
function minutes(symbol: string): Minutes {
  const hit = cache.get(symbol);
  if (hit) return hit;
  const spec = MARKETS[symbol];
  const rand = mulberry32(spec.seed);
  const z = gaussian(rand);
  const n = HISTORY_DAYS * 24 * 60;
  const start = NOW - n * MIN;
  const sigma = spec.dailyVol / Math.sqrt(24 * 60);
  const logp = new Float64Array(n + 1);
  const act = new Float64Array(n + 1);
  // Busier and quieter weeks: a slowly wandering factor on the size of the moves.
  let mood = 0;
  // A slow drift, so the chart has trends and not only noise.
  let drift = 0;
  for (let i = 1; i <= n; i++) {
    const t = start + i * MIN;
    mood += -mood / (3 * 24 * 60) + 0.004 * z();
    drift += -drift / (5 * 24 * 60) + 0.0002 * sigma * z();
    act[i] = activity(t);
    logp[i] = logp[i - 1] + drift * act[i] + sigma * act[i] * Math.exp(mood) * z();
  }
  if (symbol === 'XAUUSD') script(logp, act, start, sigma, z);
  // End at the symbol's price.
  const shift = Math.log(spec.price) - logp[n];
  const close = new Float64Array(n + 1);
  const high = new Float64Array(n + 1);
  const low = new Float64Array(n + 1);
  const volume = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) {
    close[i] = Math.exp(logp[i] + shift);
    const prev = i > 0 ? close[i - 1] : close[i];
    // Within the minute the price wanders a little past both ends.
    const reach = sigma * (act[i] || 1) * 0.6;
    high[i] = Math.max(prev, close[i]) * (1 + reach * Math.abs(z()));
    low[i] = Math.min(prev, close[i]) * (1 - reach * Math.abs(z()));
    volume[i] = (act[i] || 1) * (0.5 + Math.abs(z())) * (1 + Math.abs(Math.log(close[i] / prev)) / sigma);
  }
  const m = { start, close, high, low, volume };
  cache.set(symbol, m);
  return m;
}

/** Puts gold's script over the end of its history: straight lines between its points, plus a quiet random wobble that meets each point. */
function script(logp: Float64Array, act: Float64Array, start: number, sigma: number, z: () => number): void {
  const at = (ms: number) => Math.round((ms - start) / MIN);
  const base = logp[at(SCRIPT_START)];
  for (let k = 0; k + 1 < GOLD_SCRIPT.length; k++) {
    const [h0, p0] = GOLD_SCRIPT[k];
    const [h1, p1] = GOLD_SCRIPT[k + 1];
    const i0 = at(SCRIPT_START + h0 * HOUR);
    const i1 = Math.min(at(SCRIPT_START + h1 * HOUR), logp.length - 1);
    const steps = i1 - i0;
    // The fast leg moves cleanly; the rest wobbles at a third of the usual size.
    const fast = Math.abs(p1 - p0) / (h1 - h0) > 0.4;
    const walk = [0];
    for (let s = 1; s <= steps; s++) walk.push(walk[s - 1] + sigma * act[i0 + s] * (fast ? 0.15 : 0.35) * z());
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      logp[i0 + s] = base + Math.log(1 + (p0 + (p1 - p0) * f) / 100) + walk[s] - f * walk[steps];
    }
  }
}

const STEP: Record<string, number> = {
  '1m': MIN,
  '3m': 3 * MIN,
  '5m': 5 * MIN,
  '15m': 15 * MIN,
  '30m': 30 * MIN,
  '1h': HOUR,
  '2h': 2 * HOUR,
  '4h': 4 * HOUR,
  '8h': 8 * HOUR,
  '12h': 12 * HOUR,
  '1d': DAY,
};

/** The start of the bar a moment falls in. */
function barStart(ms: number, tf: string): number {
  if (STEP[tf]) return Math.floor(ms / STEP[tf]) * STEP[tf];
  const d = new Date(ms);
  if (tf === '1w') {
    const day = Math.floor(ms / DAY) * DAY;
    return day - ((d.getUTCDay() + 6) % 7) * DAY;
  }
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
}

export interface Row {
  t: number;
  T: number;
  s: string;
  i: string;
  o: string;
  c: string;
  h: string;
  l: string;
  v: string;
  n: number;
}

const barCache = new Map<string, Row[]>();

/** Every bar of a timeframe, oldest first; the last one is still forming. */
export function bars(symbol: string, tf: string): Row[] {
  const key = `${symbol} ${tf}`;
  const hit = barCache.get(key);
  if (hit) return hit;
  const m = minutes(symbol);
  const coin = `xyz:${MARKETS[symbol].code}`;
  const out: Row[] = [];
  let cur: { t: number; o: number; h: number; l: number; c: number; v: number } | null = null;
  const fmt = (p: number) => p.toPrecision(6);
  const push = () => {
    if (!cur) return;
    out.push({ t: cur.t, T: cur.t, s: coin, i: tf, o: fmt(cur.o), h: fmt(cur.h), l: fmt(cur.l), c: fmt(cur.c), v: cur.v.toFixed(2), n: 1 });
  };
  for (let i = 1; i < m.close.length; i++) {
    // Minute i runs from start + (i−1) min to start + i min.
    const t = barStart(m.start + (i - 1) * MIN, tf);
    if (!cur || cur.t !== t) {
      push();
      cur = { t, o: m.close[i - 1], h: m.high[i], l: m.low[i], c: m.close[i], v: 0 };
    }
    cur.h = Math.max(cur.h, m.high[i]);
    cur.l = Math.min(cur.l, m.low[i]);
    cur.c = m.close[i];
    cur.v += m.volume[i];
  }
  push();
  // The first bar may have started before the history did: leave it out.
  if (out.length > 1) out.shift();
  barCache.set(key, out);
  return out;
}

/** Bars as the chart gets them, as numbers. */
export function candles(symbol: string, tf: string): { time: number; open: number; high: number; low: number; close: number }[] {
  return bars(symbol, tf).map((r) => ({ time: r.t / 1000, open: +r.o, high: +r.h, low: +r.l, close: +r.c }));
}

function ctx(symbol: string) {
  const spec = MARKETS[symbol];
  const price = minutes(symbol).close.at(-1)!;
  return {
    markPx: String(price),
    midPx: String(price),
    prevDayPx: String(price / (1 + spec.change / 100)),
    dayNtlVlm: String(1e8 * spec.dailyVol),
  };
}

const universe = () => ({ universe: Object.values(MARKETS).map((s) => ({ name: `xyz:${s.code}`, szDecimals: s.szDecimals })) });

function answer(body: { type: string; req?: { coin: string; interval: string; startTime: number; endTime: number } }): unknown {
  if (body.type === 'meta') return universe();
  if (body.type === 'metaAndAssetCtxs') return [universe(), Object.keys(MARKETS).map(ctx)];
  if (body.type === 'candleSnapshot' && body.req) {
    const symbol = SYMBOL_OF_CODE.get(body.req.coin.replace(/^xyz:/, ''));
    if (!symbol) return null;
    const { interval, startTime, endTime } = body.req;
    return bars(symbol, interval)
      .filter((r) => r.t >= startTime && r.t <= endTime)
      .slice(-5000);
  }
  return null;
}

/** Serves the made-up Hyperliquid to the page and cuts off every other site. */
export async function attachMarket(page: Page): Promise<void> {
  await page.context().route(
    (url) => url.hostname !== '127.0.0.1' && url.hostname !== 'localhost',
    async (route) => {
      const req = route.request();
      if (req.url() !== INFO || req.method() !== 'POST') return route.abort();
      const body = answer(req.postDataJSON());
      if (body === null) return route.fulfill({ status: 500, body: 'Internal Server Error' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    },
  );
  const sockets: WebSocketRoute[] = [];
  await page.routeWebSocket(/^wss?:\/\//, (ws) => {
    if (!WS.test(ws.url())) return void ws.close();
    sockets.push(ws);
    ws.onMessage((raw) => {
      const msg = JSON.parse(String(raw)) as { method: string; subscription?: { type: string; coin: string } };
      if (msg.method === 'ping') return ws.send(JSON.stringify({ channel: 'pong' }));
      const sub = msg.subscription;
      const symbol = sub && SYMBOL_OF_CODE.get(sub.coin.replace(/^xyz:/, ''));
      if (sub?.type !== 'activeAssetCtx' || !symbol) return;
      // Again a moment later, as a live feed would: the first can come before the app knows the market's decimals.
      const send = () => ws.send(JSON.stringify({ channel: 'activeAssetCtx', data: { coin: sub.coin, ctx: ctx(symbol) } }));
      send();
      setTimeout(send, 400);
    });
  });
}

/** Opens the app with the clock at NOW and waits for the chart's legend to show `legend`. */
export async function openApp(page: Page, legend: string): Promise<void> {
  await page.clock.setFixedTime(NOW);
  await attachMarket(page);
  await page.goto('./');
  await expect(page.locator('.chart-panel.active .legend')).toContainText(legend);
}
