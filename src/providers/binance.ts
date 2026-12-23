import type { Candle, Timeframe } from '../types';
import { liveSocket, reach } from './socket';
import type { DataProvider, MarketInfo, Quote, SymbolInfo } from './types';
import { t } from '../i18n';

// Binance's public market-data-only endpoints. No API key or account needed.
const REST_URL = 'https://data-api.binance.vision/api/v3';
const WS_URL = 'wss://data-stream.binance.vision/ws';
const PAGE_SIZE = 1000;

type KlineRow = [number, string, string, string, string, string, ...unknown[]];

interface KlineMessage {
  k?: { t: number; o: string; h: string; l: string; c: string; v: string };
}

interface MiniTicker {
  symbol: string;
  openPrice: string;
  lastPrice: string;
  quoteVolume: string;
  count: number;
}

export class BinanceProvider implements DataProvider {
  readonly id = 'binance';
  readonly name = t('providers.binanceName');
  readonly description = t('providers.binanceDescription');
  readonly freeSymbolInput = true;
  readonly defaultSymbol = 'BTCUSDT';

  private symbolList: Promise<{ symbol: string; change: number }[]> | null = null;
  private marketList: { at: number; data: Promise<MarketInfo[]> } | null = null;

  getCandles(symbol: string, tf: Timeframe): Promise<Candle[]> {
    return this.klines(symbol, tf);
  }

  getCandlesBefore(symbol: string, tf: Timeframe, beforeTime: number): Promise<Candle[]> {
    return this.klines(symbol, tf, beforeTime * 1000 - 1);
  }

  recentBars(symbol: string, tf: Timeframe, count: number): Promise<Candle[]> {
    return this.klines(symbol, tf, undefined, Math.min(PAGE_SIZE, count));
  }

  /** Every market that traded in the last 24 hours, busiest first, with its price and change (one request, kept a minute). */
  markets(): Promise<MarketInfo[]> {
    if (this.marketList && Date.now() - this.marketList.at < 60_000) return this.marketList.data;
    const data = getJson<MiniTicker[]>(`${REST_URL}/ticker/24hr?type=MINI`).then((rows) =>
      rows
        .filter((r) => r.count > 0)
        .sort((a, b) => Number(b.quoteVolume) - Number(a.quoteVolume))
        .map((r) => ({
          symbol: r.symbol,
          price: Number(r.lastPrice),
          changePct: Number(r.openPrice) > 0 ? (Number(r.lastPrice) / Number(r.openPrice) - 1) * 100 : undefined,
          volume: Number(r.quoteVolume),
          decimals: this.tickDecimals.get(r.symbol),
        })),
    );
    data.catch(() => (this.marketList = null));
    this.marketList = { at: Date.now(), data };
    return data;
  }

  private async klines(symbol: string, tf: Timeframe, endTimeMs?: number, limit = PAGE_SIZE): Promise<Candle[]> {
    let url = `${REST_URL}/klines?symbol=${encodeURIComponent(symbol.toUpperCase())}&interval=${tf}&limit=${limit}`;
    if (endTimeMs !== undefined) url += `&endTime=${endTimeMs}`;
    const rows = await getJson<KlineRow[]>(url);
    return rows.map((r) => ({
      time: Math.floor(r[0] / 1000),
      open: Number(r[1]),
      high: Number(r[2]),
      low: Number(r[3]),
      close: Number(r[4]),
      volume: Number(r[5]),
    }));
  }

  async searchSymbols(query: string): Promise<SymbolInfo[]> {
    // One request for the whole list (sorted by 24h volume), cached for the session.
    this.symbolList ??= getJson<MiniTicker[]>(`${REST_URL}/ticker/24hr?type=MINI`)
      .then((rows) =>
        rows
          .filter((r) => r.count > 0)
          .sort((a, b) => Number(b.quoteVolume) - Number(a.quoteVolume))
          .map((r) => ({
            symbol: r.symbol,
            change: Number(r.openPrice) > 0 ? (Number(r.lastPrice) / Number(r.openPrice) - 1) * 100 : 0,
          })),
      )
      .catch((err: unknown) => {
        this.symbolList = null; // try again next time
        throw err;
      });

    const list = await this.symbolList;
    const q = query.trim().toUpperCase();
    const starts = q ? list.filter((s) => s.symbol.startsWith(q)) : list;
    const contains = q ? list.filter((s) => !s.symbol.startsWith(q) && s.symbol.includes(q)) : [];
    return [...starts, ...contains].slice(0, 50).map((s) => ({
      symbol: s.symbol,
      detail: `${s.change >= 0 ? '+' : ''}${s.change.toFixed(2)}%`,
    }));
  }

  /** Price decimals per symbol, from the exchange's tick size ("0.01000000" → 2). */
  private tickDecimals = new Map<string, number>();

  private async loadTickDecimals(symbols: string[]): Promise<void> {
    const missing = symbols.filter((s) => !this.tickDecimals.has(s));
    if (missing.length === 0) return;
    try {
      const info = await getJson<ExchangeInfo>(
        `${REST_URL}/exchangeInfo?symbols=${encodeURIComponent(JSON.stringify(missing))}&showPermissionSets=false`,
      );
      for (const s of info.symbols ?? []) {
        const tick = s.filters?.find((f) => f.filterType === 'PRICE_FILTER')?.tickSize;
        if (tick) this.tickDecimals.set(s.symbol, decimalsOf(tick));
      }
    } catch {
      /* fall back to rounding by price size */
    }
  }

  watchQuotes(symbols: string[], onQuote: (q: Quote) => void): () => void {
    const list = [...new Set(symbols.map((s) => s.toUpperCase()))];
    if (list.length === 0) return () => {};
    const toQuote = (symbol: string, last: string, open: string): Quote => ({
      symbol,
      price: Number(last),
      changePct: Number(open) > 0 ? (Number(last) / Number(open) - 1) * 100 : 0,
      decimals: this.tickDecimals.get(symbol),
    });

    // Tick sizes and a snapshot first, so the list fills at once with the right decimals…
    const query = encodeURIComponent(JSON.stringify(list));
    this.loadTickDecimals(list)
      .then(() => getJson<MiniTicker[]>(`${REST_URL}/ticker/24hr?type=MINI&symbols=${query}`))
      .then((rows) => rows.forEach((r) => onQuote(toQuote(r.symbol, r.lastPrice, r.openPrice))))
      .catch(() => {
        /* the stream below still fills it */
      });

    // …then one combined stream of 24h mini tickers for all symbols.
    const streams = list.map((s) => `${s.toLowerCase()}@miniTicker`).join('/');
    return liveSocket(`${WS_URL.replace(/\/ws$/, '')}/stream?streams=${streams}`, {
      onMessage: (msg) => {
        const d = (msg as { data?: { s: string; c: string; o: string } }).data;
        if (d) onQuote(toQuote(d.s, d.c, d.o));
      },
    });
  }

  subscribe(symbol: string, tf: Timeframe, onCandle: (candle: Candle) => void): () => void {
    return liveSocket(`${WS_URL}/${symbol.toLowerCase()}@kline_${tf}`, {
      onMessage: (msg) => {
        const k = (msg as KlineMessage).k;
        if (!k) return;
        onCandle({
          time: Math.floor(k.t / 1000),
          open: Number(k.o),
          high: Number(k.h),
          low: Number(k.l),
          close: Number(k.c),
          volume: Number(k.v),
        });
      },
    });
  }
}

async function getJson<T>(url: string): Promise<T> {
  const res = await reach(url, 'Binance');
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const body = (await res.json()) as { msg?: string };
      if (body.msg) detail = body.msg;
    } catch {
      /* ignore */
    }
    throw new Error(`Binance: ${detail}`);
  }
  return (await res.json()) as T;
}

interface ExchangeInfo {
  symbols?: { symbol: string; filters?: { filterType: string; tickSize?: string }[] }[];
}

/** Decimals in a step like "0.00100000" (→ 3) or "1.00000000" (→ 0). */
export function decimalsOf(step: string): number {
  const frac = step.split('.')[1]?.replace(/0+$/, '') ?? '';
  return frac.length;
}
