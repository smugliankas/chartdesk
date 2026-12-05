import { TF_SECONDS, type Candle, type Timeframe } from '../types';
import { getJson, liveSocket, pctText } from './socket';
import type { DataProvider, Quote, SymbolInfo } from './types';

// Hyperliquid's public API: market data needs no account or key. Every query is a POST to
// /info; live data comes over one WebSocket.
const INFO_URL = 'https://api.hyperliquid.xyz/info';
const WS_URL = 'wss://api.hyperliquid.xyz/ws';

/** Hyperliquid keeps only this many bars per timeframe; older ones can't be loaded. */
export const MAX_BARS = 5000;

/**
 * The markets listed are trade.xyz's, one of Hyperliquid's HIP-3 markets: indices, forex,
 * metals, energy and stocks. Its coins are named "xyz:CODE". Hyperliquid's own crypto is left
 * out: Binance and Bybit have it, with longer history.
 */
const DEX = 'xyz';

/**
 * trade.xyz codes that have a better-known symbol, as brokers write them, and a plain name.
 * In this order at the top of the symbol list; the rest (stocks) keep their ticker.
 */
export const MARKETS: Record<string, { symbol?: string; name: string }> = {
  XYZ100: { symbol: 'NAS100', name: 'Nasdaq-100' },
  SP500: { symbol: 'US500', name: 'S&P 500' },
  GOLD: { symbol: 'XAUUSD', name: 'Gold' },
  EUR: { symbol: 'EURUSD', name: 'EUR / USD' },
  GBP: { symbol: 'GBPUSD', name: 'GBP / USD' },
  JPY: { symbol: 'USDJPY', name: 'USD / JPY' },
  SILVER: { symbol: 'XAGUSD', name: 'Silver' },
  PLATINUM: { symbol: 'XPTUSD', name: 'Platinum' },
  PALLADIUM: { symbol: 'XPDUSD', name: 'Palladium' },
  CL: { symbol: 'USOIL', name: 'WTI crude oil' },
  BRENTOIL: { symbol: 'UKOIL', name: 'Brent crude oil' },
  NATGAS: { name: 'Natural gas' },
  JP225: { symbol: 'JPN225', name: 'Nikkei 225' },
  KR200: { symbol: 'KOR200', name: 'KOSPI 200' },
  NIFTY: { symbol: 'IND50', name: 'Nifty 50' },
  IBOV: { name: 'Ibovespa' },
  VIX: { name: 'VIX volatility index' },
  DXY: { name: 'US Dollar Index' },
  KRW: { symbol: 'USDKRW', name: 'USD / KRW' },
  COPPER: { name: 'Copper' },
  ALUMINIUM: { name: 'Aluminium' },
  URANIUM: { name: 'Uranium' },
  HO: { name: 'Heating oil' },
  TTF: { name: 'Dutch TTF gas' },
  CORN: { name: 'Corn' },
  WHEAT: { name: 'Wheat' },
};

const CODE_OF = new Map(Object.entries(MARKETS).flatMap(([code, m]) => (m.symbol ? [[m.symbol, code] as const] : [])));
const ORDER = Object.keys(MARKETS);

/** The app's symbol for a trade.xyz code: "GOLD" → "XAUUSD", "AAPL" → "AAPL". */
export const symbolOf = (code: string): string => MARKETS[code]?.symbol ?? code;

/**
 * Hyperliquid's coin for an app symbol: "XAUUSD" → "xyz:GOLD", "aapl" → "xyz:AAPL". Also
 * takes the "XYZ:GOLD" form an unreleased build used.
 */
export function coinOf(symbol: string): string {
  const s = symbol.toUpperCase().replace(/^XYZ:/, '');
  return `${DEX}:${CODE_OF.get(s) ?? s}`;
}

interface Meta {
  universe: { name: string; szDecimals: number; isDelisted?: boolean }[];
}

interface AssetCtx {
  markPx?: string;
  midPx?: string | null;
  prevDayPx?: string;
  dayNtlVlm?: string;
}

interface Market {
  symbol: string;
  code: string;
  name?: string;
  szDecimals: number;
}

interface CandleRow {
  t: number;
  o: string;
  h: string;
  l: string;
  c: string;
  v: string;
}

/**
 * Decimals of a price: Hyperliquid quotes perpetuals with at most 5 significant figures and
 * at most 6 − szDecimals decimals.
 */
export function priceDecimals(price: number, szDecimals: number): number {
  const max = Math.max(0, 6 - szDecimals);
  if (!(price > 0)) return max;
  return Math.min(max, Math.max(0, 5 - (Math.floor(Math.log10(price)) + 1)));
}

const toCandle = (r: CandleRow): Candle => ({
  time: Math.floor(r.t / 1000),
  open: Number(r.o),
  high: Number(r.h),
  low: Number(r.l),
  close: Number(r.c),
  volume: Number(r.v),
});

const info = <T>(body: unknown) => getJson<T>(INFO_URL, 'Hyperliquid', body);
const codeOfCoin = (coin: string) => coin.slice(coin.indexOf(':') + 1);

/**
 * trade.xyz's perpetual futures on Hyperliquid: indices (Nasdaq-100, S&P 500), forex
 * (EUR/USD, GBP/USD, USD/JPY), gold, silver, oil and stocks, priced in USD.
 *
 * Futures prices, not a broker's quotes: they trade around the clock, weekends included, and
 * can sit a little away from the underlying market. Only the latest 5,000 bars of each
 * timeframe are kept, so 1-minute history goes back about three and a half days.
 */
export class HyperliquidProvider implements DataProvider {
  readonly id = 'hyperliquid';
  readonly name = 'Hyperliquid (indices, forex, gold, stocks)';
  readonly description =
    'trade.xyz perpetual futures on Hyperliquid: indices, forex, metals, oil and stocks. Futures prices, trading 24/7 (weekends too), so they can differ a little from your broker. Only the latest 5,000 bars of each timeframe are available.';
  readonly freeSymbolInput = true;
  readonly defaultSymbol = 'NAS100';

  private markets: Promise<Map<string, Market>> | null = null;
  private ctxs: { at: number; data: Promise<Map<string, AssetCtx>> } | null = null;

  /** The listed markets, by app symbol (once per session). */
  private loadMarkets(): Promise<Map<string, Market>> {
    this.markets ??= info<Meta>({ type: 'meta', dex: DEX })
      .then((meta) => {
        const map = new Map<string, Market>();
        for (const u of meta.universe) {
          if (u.isDelisted) continue;
          const code = codeOfCoin(u.name);
          map.set(symbolOf(code), { symbol: symbolOf(code), code, name: MARKETS[code]?.name, szDecimals: u.szDecimals });
        }
        return map;
      })
      .catch((err: unknown) => {
        this.markets = null;
        throw err;
      });
    return this.markets;
  }

  /** Prices, 24h change and volume of every market, by app symbol, kept for 30 seconds (search asks often). */
  private loadCtxs(): Promise<Map<string, AssetCtx>> {
    if (this.ctxs && Date.now() - this.ctxs.at < 30_000) return this.ctxs.data;
    const data = info<[Meta, AssetCtx[]]>({ type: 'metaAndAssetCtxs', dex: DEX }).then(([meta, ctxs]) => {
      const map = new Map<string, AssetCtx>();
      meta.universe.forEach((u, i) => ctxs[i] && map.set(symbolOf(codeOfCoin(u.name)), ctxs[i]));
      return map;
    });
    data.catch(() => (this.ctxs = null));
    this.ctxs = { at: Date.now(), data };
    return data;
  }

  getCandles(symbol: string, tf: Timeframe): Promise<Candle[]> {
    return this.candles(symbol, tf, Date.now());
  }

  getCandlesBefore(symbol: string, tf: Timeframe, beforeTime: number): Promise<Candle[]> {
    return this.candles(symbol, tf, beforeTime * 1000 - 1);
  }

  private async candles(symbol: string, tf: Timeframe, endTime: number): Promise<Candle[]> {
    const startTime = Math.max(0, endTime - MAX_BARS * TF_SECONDS[tf] * 1000);
    const rows = await info<CandleRow[]>({ type: 'candleSnapshot', req: { coin: coinOf(symbol), interval: tf, startTime, endTime } }).catch(
      async (err: unknown) => {
        // An unknown coin gets only "Internal Server Error": say what it means when the list confirms it.
        const known = await this.loadMarkets()
          .then((m) => m.has(symbolOf(codeOfCoin(coinOf(symbol)))))
          .catch(() => true);
        throw known ? err : new Error(`Hyperliquid has no market ${symbol.toUpperCase()}. Search for one with the symbol box.`);
      },
    );
    // Oldest first already; keep only bars that open before the end (the API includes the one it falls in).
    return rows.filter((r) => r.t <= endTime).map(toCandle);
  }

  async searchSymbols(query: string): Promise<SymbolInfo[]> {
    const [markets, ctxs] = await Promise.all([this.loadMarkets(), this.loadCtxs().catch(() => new Map<string, AssetCtx>())]);
    const q = query.trim().toUpperCase();
    const volume = (m: Market) => Number(ctxs.get(m.symbol)?.dayNtlVlm ?? 0);
    const rank = (m: Market) => (ORDER.includes(m.code) ? ORDER.indexOf(m.code) : ORDER.length);
    // Indices, forex and commodities first, in the order of MARKETS; then stocks, busiest first.
    const list = [...markets.values()].sort((a, b) => rank(a) - rank(b) || volume(b) - volume(a));
    // A market is found by its symbol, its trade.xyz code ("gold") or its name ("nasdaq").
    const starts = list.filter((m) => q && (m.symbol.startsWith(q) || m.code.startsWith(q)));
    const match = (m: Market) => !q || m.symbol.includes(q) || m.code.includes(q) || (m.name ?? '').toUpperCase().includes(q);
    const rest = list.filter((m) => match(m) && !starts.includes(m));
    return [...starts, ...rest].slice(0, 50).map((m) => {
      const c = ctxs.get(m.symbol);
      const prev = Number(c?.prevDayPx);
      const last = Number(c?.midPx ?? c?.markPx);
      return { symbol: m.symbol, name: m.name, detail: prev > 0 && last > 0 ? pctText((last / prev - 1) * 100) : undefined };
    });
  }

  watchQuotes(symbols: string[], onQuote: (q: Quote) => void): () => void {
    const list = [...new Set(symbols.map((s) => s.toUpperCase()))];
    if (list.length === 0) return () => {};
    const bySymbol = new Map(list.map((s) => [coinOf(s), s]));
    let markets = new Map<string, Market>();
    void this.loadMarkets()
      .then((m) => (markets = m))
      .catch(() => {});
    return liveSocket(WS_URL, {
      ping: JSON.stringify({ method: 'ping' }),
      onOpen: (ws) => {
        for (const coin of bySymbol.keys()) ws.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'activeAssetCtx', coin } }));
      },
      onMessage: (msg) => {
        const m = msg as { channel?: string; data?: { coin: string; ctx: AssetCtx } };
        if (m.channel !== 'activeAssetCtx' || !m.data) return;
        const symbol = bySymbol.get(m.data.coin);
        const price = Number(m.data.ctx.midPx ?? m.data.ctx.markPx);
        const prev = Number(m.data.ctx.prevDayPx);
        if (!symbol || !(price > 0)) return;
        const sz = markets.get(symbolOf(codeOfCoin(m.data.coin)))?.szDecimals;
        onQuote({
          symbol,
          price,
          changePct: prev > 0 ? (price / prev - 1) * 100 : 0,
          decimals: sz === undefined ? undefined : priceDecimals(price, sz),
        });
      },
    });
  }

  subscribe(symbol: string, tf: Timeframe, onCandle: (candle: Candle) => void): () => void {
    const coin = coinOf(symbol);
    return liveSocket(WS_URL, {
      ping: JSON.stringify({ method: 'ping' }),
      onOpen: (ws) => ws.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'candle', coin, interval: tf } })),
      onMessage: (msg) => {
        const m = msg as { channel?: string; data?: CandleRow & { s: string; i: string } };
        if (m.channel === 'candle' && m.data?.s === coin && m.data.i === tf) onCandle(toCandle(m.data));
      },
    });
  }
}
