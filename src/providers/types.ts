import type { Candle, Timeframe } from '../types';

/** Latest price and 24-hour change of a symbol, for the watchlist. */
export interface Quote {
  symbol: string;
  price: number;
  /** Change over the last 24 hours, in percent. */
  changePct: number;
  /** Decimals the market quotes this symbol with (from its tick size), when known. */
  decimals?: number;
}

/** One entry in the symbol search list. */
export interface SymbolInfo {
  symbol: string;
  /** Plain name, e.g. "Gold" or "Apple", shown after the symbol. */
  name?: string;
  /** Short extra text shown next to the symbol (e.g. 24h change). */
  detail?: string;
  /** In a search across sources: the source the symbol comes from, and its label. */
  providerId?: string;
  source?: string;
}

/** A market in a source's full list (the search's lists and its top gainers and losers). */
export interface MarketInfo {
  symbol: string;
  /** Plain name, e.g. "Gold" or "Apple". */
  name?: string;
  /** Latest price and change over the last 24 hours (percent), where the list gives them. */
  price?: number;
  changePct?: number;
  /** Traded over 24 hours, in the quote currency: the busiest markets come first. */
  volume?: number;
  /** Decimals the market quotes with, when known. */
  decimals?: number;
}

/** A source that needs the person to sign in to their own account first (e.g. cTrader). */
export interface BrokerAccount {
  isConnected(): boolean;
  /** Which account is in use, e.g. "Pepperstone 5123456 (demo)"; null before signing in. */
  label(): string | null;
  /** Signs in (in the browser) and picks an account. */
  connect(): Promise<void>;
  disconnect(): void;
  /** Called when the account signs in or out, also on its own (an expired sign-in). */
  onChange(fn: () => void): void;
}

/** What a getCandles call is for. */
export interface CandleOptions {
  /**
   * Left out: a new chart on screen. 'levels': the chart's previous day's, week's and month's
   * highs and lows. 'alert': an indicator alert's own bars, whatever the chart shows.
   * 'refresh': the latest bars of the chart already on screen, again (after a wake from sleep or
   * a gap in the live feed). A source that drops a replaced chart's waiting requests (cTrader)
   * treats them differently: levels are dropped only when the chart moves to another symbol, an
   * alert's never; the chart's own requests (a refresh too) go ahead of both, and none of them
   * replaces the chart.
   */
  for?: 'levels' | 'alert' | 'refresh';
  /**
   * Which chart panel asks (0 to 3, left out: the first). A new chart in one panel drops only
   * that panel's waiting requests, never another panel's.
   */
  panel?: number;
}

/**
 * A source of candle data.
 *
 * To add a new data source (a broker, an exchange, a local file format…),
 * implement this interface and register it in `providers/index.ts`.
 * Everything runs on the user's own machine: each user brings their own data,
 * nothing is redistributed through a server.
 */
export interface DataProvider {
  /** Stable id, used in storage keys (e.g. "binance"). */
  readonly id: string;
  /** Name shown in the UI. */
  readonly name: string;
  /** One or two sentences about the data, shown as a tooltip on the source. */
  readonly description?: string;
  /** Whether the user types a symbol (true) or the provider supplies it (e.g. a loaded file). */
  readonly freeSymbolInput: boolean;
  /** Symbol opened the first time this source is picked. */
  readonly defaultSymbol?: string;

  /** The most recent candles, oldest first. */
  getCandles(symbol: string, tf: Timeframe, opts?: CandleOptions): Promise<Candle[]>;

  /**
   * Optional: older candles that end before `beforeTime` (UNIX seconds), oldest first.
   * Called when the user scrolls to the left edge. Return an empty array when there is no more history.
   */
  getCandlesBefore?(symbol: string, tf: Timeframe, beforeTime: number, opts?: Pick<CandleOptions, 'panel'>): Promise<Candle[]>;

  /**
   * Optional live updates. `onCandle` receives the latest (possibly still forming) bar.
   * Returns a function that stops the subscription.
   */
  subscribe?(symbol: string, tf: Timeframe, onCandle: (candle: Candle) => void): () => void;

  /** Present when the source needs the person to sign in first. */
  readonly account?: BrokerAccount;

  /** Optional symbol search for the symbol box. Best matches first. */
  searchSymbols?(query: string): Promise<SymbolInfo[]>;

  /**
   * Optional: every market the source lists, busiest first, with its price and 24h change where
   * one request gives them all (the search's lists and its top gainers and losers).
   */
  markets?(): Promise<MarketInfo[]>;

  /**
   * Optional: the latest `count` bars of `tf`, oldest first, in one small request (the search's
   * sparklines, changes and top movers). Never ahead of a chart's own requests; a source with a
   * request queue (cTrader) drops it when `keep` turns false before its turn.
   */
  recentBars?(symbol: string, tf: Timeframe, count: number, opts?: { keep?: () => boolean }): Promise<Candle[]>;

  /** Optional live quotes for several symbols at once (watchlist). Returns a function that stops it. */
  watchQuotes?(symbols: string[], onQuote: (q: Quote) => void): () => void;
}
