import { cleanSymbol, symbolParts } from './parts';

/**
 * Which kind of market a symbol is, for the search's category chips: worked out from the same
 * parts as its icon (src/symbols/parts.ts), so the icon and the category always agree.
 */
export type Category = 'crypto' | 'forex' | 'indices' | 'commodities' | 'stocks' | 'other';

/** The chips, in order ('other' has none: those markets show under All only). */
export const CATEGORIES: readonly Exclude<Category, 'other'>[] = ['crypto', 'forex', 'indices', 'commodities', 'stocks'];

export function categoryOf(symbol: string, providerId = ''): Category {
  const p = symbolParts(symbol, providerId);
  switch (p.kind) {
    case 'coin':
      return 'crypto';
    case 'pair':
      return 'forex';
    case 'index':
      return 'indices';
    case 'metal':
    case 'oil':
    case 'gas':
    case 'commodity':
      return 'commodities';
    case 'stock':
      return 'stocks';
    case 'letter':
      // A crypto exchange lists only coins; elsewhere an unknown name stays unsorted.
      return providerId === 'binance' ? 'crypto' : 'other';
  }
}

/** Index names as brokers and exchanges write them, grouped by the index itself. */
const INDEX_FAMILIES: Record<string, string[]> = {
  nasdaq100: ['NAS100', 'USTEC', 'US100', 'NDX', 'NAS', 'XYZ100', 'USTECH', 'USA100'],
  sp500: ['US500', 'SPX500', 'SPX', 'SP500', 'USA500'],
  dow: ['US30', 'DJ30', 'WS30', 'DOW', 'DJI', 'USA30'],
  russell: ['US2000', 'RUSSELL', 'RTY'],
  dax: ['GER40', 'DE40', 'GER30', 'DE30', 'DAX', 'DAX40'],
  ftse: ['UK100', 'FTSE', 'FTSE100'],
  cac: ['FRA40', 'FR40', 'CAC40', 'F40'],
  stoxx50: ['EU50', 'EUSTX50', 'STOXX50', 'ESTX50', 'SX5E'],
  nikkei: ['JP225', 'JPN225', 'NIKKEI', 'NI225'],
  hangseng: ['HK50', 'HSI', 'HK33'],
  asx: ['AUS200', 'AU200', 'ASX200'],
  dollar: ['DXY', 'USDX', 'USDOLLAR'],
};
const OIL_FAMILIES: Record<string, string[]> = {
  wti: ['USOIL', 'WTI', 'XTIUSD', 'CL', 'USCRUDE', 'SPOTCRUDE', 'CRUDE', 'OIL'],
  brent: ['UKOIL', 'BRENT', 'XBRUSD', 'BZ', 'UKBRENT', 'BRENTOIL'],
};
const familyOf = (families: Record<string, string[]>) =>
  new Map(Object.entries(families).flatMap(([family, names]) => names.map((n) => [n, family] as const)));
const INDEX_OF = familyOf(INDEX_FAMILIES);
const OIL_OF = familyOf(OIL_FAMILIES);
const DOLLAR_QUOTE = /(USDT|USDC|FDUSD|USD)$/;

/**
 * What a symbol is a price of, whatever the source calls it: the same key for cTrader's
 * XAUUSD, Hyperliquid's XAUUSD and Binance's XAUUSDT ("metal:gold"), for NAS100 and USTEC
 * ("index:nasdaq100"). The search's detail pane lists a market's twins on other sources by it.
 * Null when nothing useful can be said (an unknown name).
 */
export function assetKey(symbol: string, providerId = ''): string | null {
  const p = symbolParts(symbol, providerId);
  const { name } = cleanSymbol(symbol);
  const bare = name.replace(DOLLAR_QUOTE, '');
  switch (p.kind) {
    case 'coin':
      return `coin:${p.coin}`;
    case 'pair':
      return `pair:${p.base}${p.quote}`;
    case 'metal':
      return `metal:${p.metal}`;
    case 'index': {
      const family = INDEX_OF.get(name) ?? INDEX_OF.get(bare);
      return family ? `index:${family}` : `index:${name}`;
    }
    case 'oil': {
      const family = OIL_OF.get(name) ?? OIL_OF.get(bare);
      return family ? `oil:${family}` : null;
    }
    case 'gas':
      return 'gas';
    case 'commodity':
      return `commodity:${bare}`;
    case 'stock':
      return bare ? `stock:${bare}` : null;
    case 'letter':
      return null;
  }
}
