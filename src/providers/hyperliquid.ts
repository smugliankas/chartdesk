import { TF_SECONDS, type Candle, type Timeframe } from '../types';
import { COMMODITY_NAMES, getJson, liveSocket, pctText } from './socket';
import type { DataProvider, Quote, SymbolInfo } from './types';

// Hyperliquid's public API: market data needs no account or key. Every query is a POST to
// /info; live data comes over one WebSocket.
const INFO_URL = 'https://api.hyperliquid.xyz/info';
const WS_URL = 'wss://api.hyperliquid.xyz/ws';

/** Hyperliquid keeps only this many bars per timeframe; older ones can't be loaded. */
export const MAX_BARS = 5000;

/**
 * The markets listed: trade.xyz's (indices, commodities, forex, stocks, under "xyz:"), then
 * Hyperliquid's own crypto perpetuals ('' is the main market). Other HIP-3 markets are small
 * and mostly repeat these.
 */
const DEXES = ['xyz', ''] as const;

/** Plain names for trade.xyz markets that have only a code. Stocks keep their ticker. */
const XYZ_NAMES: Record<string, string> = {
  XYZ100: 'Nasdaq-100',
  SP500: 'S&P 500',
  JP225: 'Nikkei 225',
  KR200: 'KOSPI 200',
  NIFTY: 'Nifty 50',
  IBOV: 'Ibovespa',
  VIX: 'VIX volatility index',
  DXY: 'US Dollar Index',
  EUR: 'EUR / USD',
  GBP: 'GBP / USD',
  JPY: 'USD / JPY',
  KRW: 'USD / KRW',
  GOLD: 'Gold',
  SILVER: 'Silver',
  PLATINUM: 'Platinum',
  PALLADIUM: 'Palladium',
  COPPER: 'Copper',
  ALUMINIUM: 'Aluminium',
  BRENTOIL: 'Brent crude oil',
  HO: 'Heating oil',
  TTF: 'Dutch TTF gas',
  URANIUM: 'Uranium',
  CORN: 'Corn',
  WHEAT: 'Wheat',
};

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
  /** Hyperliquid's own name, e.g. "xyz:GOLD" or "kPEPE". */
  coin: string;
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
 * The app's symbol for a market: Hyperliquid's name in capitals ("XYZ:GOLD"), since the
 * symbol box and the watchlist write symbols in capitals. `coinOf` maps it back.
 */
const symbolOf = (coin: string) => coin.toUpperCase();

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

/**
 * Hyperliquid perpetual futures: trade.xyz's markets on indices (Nasdaq-100, S&P 500),
 * gold, silver, oil, forex (EUR/USD, GBP/USD, USD/JPY) and stocks, and crypto, priced in USD.
 *
 * Futures prices, not a broker's quotes: they trade around the clock, weekends included, and
 * can sit a little away from the underlying market. Only the latest 5,000 bars of each
 * timeframe are kept, so 1-minute history goes back about three and a half days.
 */
export class HyperliquidProvider implements DataProvider {
  readonly id = 'hyperliquid';
  readonly name = 'Hyperliquid (indices, gold, forex, stocks)';
  readonly description =
    'Hyperliquid perpetual futures, with trade.xyz markets on indices, commodities, forex and stocks. Futures prices, trading 24/7 (weekends too), so they can differ a little from your broker. Only the latest 5,000 bars of each timeframe are available.';
  readonly freeSymbolInput = true;
  readonly defaultSymbol = 'XYZ:XYZ100';

  private markets: Promise<Map<string, Market>> | null = null;
  private ctxs: { at: number; data: Promise<Map<string, AssetCtx>> } | null = null;

  /** The listed markets, by app symbol (once per session). */
  private loadMarkets(): Promise<Map<string, Market>> {
    this.markets ??= Promise.all(DEXES.map((dex) => info<Meta>({ type: 'meta', dex })))
      .then((metas) => {
        const map = new Map<string, Market>();
        for (const meta of metas) {
          for (const u of meta.universe) {
            if (u.isDelisted) continue;
            const [dex, code] = u.name.includes(':') ? u.name.split(':') : ['', u.name];
            const name = dex === 'xyz' ? (XYZ_NAMES[code] ?? COMMODITY_NAMES[code]) : undefined;
            map.set(symbolOf(u.name), { coin: u.name, name, szDecimals: u.szDecimals });
          }
        }
        return map;
      })
      .catch((err: unknown) => {
        this.markets = null;
        throw err;
      });
    return this.markets;
  }

  /** Prices, 24h change and volume of every market, kept for 30 seconds (search asks often). */
  private loadCtxs(): Promise<Map<string, AssetCtx>> {
    if (this.ctxs && Date.now() - this.ctxs.at < 30_000) return this.ctxs.data;
    const data = Promise.all(DEXES.map((dex) => info<[Meta, AssetCtx[]]>({ type: 'metaAndAssetCtxs', dex }))).then((all) => {
      const map = new Map<string, AssetCtx>();
      for (const [meta, ctxs] of all) meta.universe.forEach((u, i) => ctxs[i] && map.set(symbolOf(u.name), ctxs[i]));
      return map;
    });
    data.catch(() => (this.ctxs = null));
    this.ctxs = { at: Date.now(), data };
    return data;
  }

  /**
   * Hyperliquid's name for an app symbol. Names are case-sensitive ("xyz:GOLD", "kPEPE"), so
   * look it up; without the list, guess: the market prefix in small letters, the rest as is.
   */
  private async coinOf(symbol: string): Promise<string> {
    const known = await this.loadMarkets()
      .then((m) => m.get(symbol.toUpperCase())?.coin)
      .catch(() => undefined);
    if (known) return known;
    const i = symbol.indexOf(':');
    return i < 0 ? symbol : `${symbol.slice(0, i).toLowerCase()}:${symbol.slice(i + 1)}`;
  }

  getCandles(symbol: string, tf: Timeframe): Promise<Candle[]> {
    return this.candles(symbol, tf, Date.now());
  }

  getCandlesBefore(symbol: string, tf: Timeframe, beforeTime: number): Promise<Candle[]> {
    return this.candles(symbol, tf, beforeTime * 1000 - 1);
  }

  private async candles(symbol: string, tf: Timeframe, endTime: number): Promise<Candle[]> {
    const coin = await this.coinOf(symbol);
    const startTime = Math.max(0, endTime - MAX_BARS * TF_SECONDS[tf] * 1000);
    const rows = await info<CandleRow[]>({ type: 'candleSnapshot', req: { coin, interval: tf, startTime, endTime } });
    // Oldest first already; keep only bars that open before the end (the API includes the one it falls in).
    return rows.filter((r) => r.t <= endTime).map(toCandle);
  }

  async searchSymbols(query: string): Promise<SymbolInfo[]> {
    const [markets, ctxs] = await Promise.all([this.loadMarkets(), this.loadCtxs().catch(() => new Map<string, AssetCtx>())]);
    const q = query.trim().toUpperCase();
    const volume = (s: string) => Number(ctxs.get(s)?.dayNtlVlm ?? 0);
    const isXyz = (s: string) => s.startsWith('XYZ:');
    // trade.xyz's markets first, then crypto; busiest first within each.
    const list = [...markets.keys()].sort((a, b) => Number(isXyz(b)) - Number(isXyz(a)) || volume(b) - volume(a));
    const code = (s: string) => s.slice(s.indexOf(':') + 1);
    const match = (s: string) => !q || s.includes(q) || (markets.get(s)?.name ?? '').toUpperCase().includes(q);
    // "gold" finds XYZ:GOLD first, as if the prefix weren't there.
    const starts = list.filter((s) => q && (s.startsWith(q) || code(s).startsWith(q)));
    const rest = list.filter((s) => match(s) && !starts.includes(s));
    return [...starts, ...rest].slice(0, 50).map((s) => {
      const c = ctxs.get(s);
      const prev = Number(c?.prevDayPx);
      const last = Number(c?.midPx ?? c?.markPx);
      return { symbol: s, name: markets.get(s)?.name, detail: prev > 0 && last > 0 ? pctText((last / prev - 1) * 100) : undefined };
    });
  }

  watchQuotes(symbols: string[], onQuote: (q: Quote) => void): () => void {
    const list = [...new Set(symbols.map((s) => s.toUpperCase()))];
    if (list.length === 0) return () => {};
    return this.whenCoins(list, (coins) => {
      const bySymbol = new Map(coins.map((c, i) => [c, list[i]]));
      let markets = new Map<string, Market>();
      void this.loadMarkets().then((m) => (markets = m)).catch(() => {});
      return liveSocket(WS_URL, {
        ping: JSON.stringify({ method: 'ping' }),
        onOpen: (ws) => {
          for (const coin of coins) ws.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'activeAssetCtx', coin } }));
        },
        onMessage: (msg) => {
          const m = msg as { channel?: string; data?: { coin: string; ctx: AssetCtx } };
          if (m.channel !== 'activeAssetCtx' || !m.data) return;
          const symbol = bySymbol.get(m.data.coin);
          const price = Number(m.data.ctx.midPx ?? m.data.ctx.markPx);
          const prev = Number(m.data.ctx.prevDayPx);
          if (!symbol || !(price > 0)) return;
          const sz = markets.get(symbol)?.szDecimals;
          onQuote({
            symbol,
            price,
            changePct: prev > 0 ? (price / prev - 1) * 100 : 0,
            decimals: sz === undefined ? undefined : priceDecimals(price, sz),
          });
        },
      });
    });
  }

  subscribe(symbol: string, tf: Timeframe, onCandle: (candle: Candle) => void): () => void {
    return this.whenCoins([symbol], ([coin]) =>
      liveSocket(WS_URL, {
        ping: JSON.stringify({ method: 'ping' }),
        onOpen: (ws) => ws.send(JSON.stringify({ method: 'subscribe', subscription: { type: 'candle', coin, interval: tf } })),
        onMessage: (msg) => {
          const m = msg as { channel?: string; data?: CandleRow & { s: string; i: string } };
          if (m.channel === 'candle' && m.data?.s === coin && m.data.i === tf) onCandle(toCandle(m.data));
        },
      }),
    );
  }

  /** Starts `open` once the symbols' Hyperliquid names are known; the returned function stops it either way. */
  private whenCoins(symbols: string[], open: (coins: string[]) => () => void): () => void {
    let stop: (() => void) | null = null;
    let stopped = false;
    void Promise.all(symbols.map((s) => this.coinOf(s))).then((coins) => {
      if (!stopped) stop = open(coins);
    });
    return () => {
      stopped = true;
      stop?.();
    };
  }
}
