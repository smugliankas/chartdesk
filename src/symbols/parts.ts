/**
 * What a symbol's icon shows, worked out from its name and data source. Every source names
 * markets its own way ("EURUSD", "EURUSDUSDT", "XAUUSDT", "GOLD", "NAS100", "AAPL.US",
 * "EURUSD_M1" from a CSV file); this turns them into the parts of one small picture:
 *
 * - a forex pair: the base and quote currencies' flags, split along a diagonal;
 * - an index: its country's flag (the index is told apart by the name written next to it);
 * - a crypto coin: the coin's own icon;
 * - a metal, oil, gas, another commodity or a stock: a solid tile of our own;
 * - anything else: a quiet tile with the symbol's first letter.
 *
 * Pure logic, no pictures: src/symbols/icon.ts draws the parts.
 */

export type IconParts =
  | { kind: 'pair'; base: string; quote: string }
  | { kind: 'coin'; coin: string }
  | { kind: 'metal'; metal: 'gold' | 'silver' | 'platinum' | 'palladium'; text: string }
  | { kind: 'index'; country: string }
  | { kind: 'oil' }
  | { kind: 'gas' }
  | { kind: 'commodity'; text: string }
  | { kind: 'stock'; text: string; ticker: string }
  | { kind: 'letter'; text: string };

/** Currencies with a flag, by ISO code: the flag's country (our own drawing, src/symbols/flags/<cc>.svg). */
export const CURRENCY_FLAGS: Record<string, string> = {
  USD: 'us',
  EUR: 'eu',
  GBP: 'gb',
  JPY: 'jp',
  CHF: 'ch',
  AUD: 'au',
  NZD: 'nz',
  CAD: 'ca',
  CNH: 'cn',
  CNY: 'cn',
  HKD: 'hk',
  SGD: 'sg',
  SEK: 'se',
  NOK: 'no',
  DKK: 'dk',
  PLN: 'pl',
  HUF: 'hu',
  CZK: 'cz',
  TRY: 'tr',
  ZAR: 'za',
  MXN: 'mx',
  BRL: 'br',
  KRW: 'kr',
  INR: 'in',
  ILS: 'il',
  THB: 'th',
  CLP: 'cl',
  COP: 'co',
  IDR: 'id',
  TWD: 'tw',
  PHP: 'ph',
  MYR: 'my',
  SAR: 'sa',
  AED: 'ae',
  RUB: 'ru',
};

/** Coins with an icon (cryptocurrency-icons' file names, upper case). */
export const COINS = new Set([
  'BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'ADA', 'TRX', 'AVAX', 'LINK', 'DOT', 'MATIC', 'LTC',
  'BCH', 'ATOM', 'XLM', 'ETC', 'FIL', 'UNI', 'AAVE', 'ICP', 'USDT', 'USDC', 'DAI', 'XMR', 'ZEC',
  'DASH', 'EOS', 'XTZ', 'ALGO', 'VET', 'SAND', 'MANA', 'GRT', 'CRV', 'MKR', 'COMP', 'SNX',
  'SUSHI', 'YFI', 'ZIL', 'KSM', 'BAT', 'ENJ', 'CHZ', 'STX', 'THETA', 'NEO', 'WAVES', 'ONE',
  'TUSD', 'PAXG', 'WBTC',
]);

/** Coins renamed since the icon set was made: the new name → the icon's. */
const COIN_ALIASES: Record<string, string> = { POL: 'MATIC' };

/** Quote currencies crypto markets use, longest first so "FDUSD" wins over "USD". */
const CRYPTO_QUOTES = ['FDUSD', 'USDT', 'USDC', 'TUSD', 'BUSD', 'USDE', 'DAI', 'USD', 'EUR', 'TRY', 'BRL', 'BTC', 'ETH', 'BNB', 'JPY', 'GBP', 'AUD'];

/** Quotes that stand for the US dollar (so EURUSDT is the euro against the dollar). */
const DOLLAR_QUOTES = new Set(['USDT', 'USDC', 'FDUSD', 'TUSD', 'BUSD', 'USDE', 'DAI', 'USD']);

const METALS: Record<string, { metal: 'gold' | 'silver' | 'platinum' | 'palladium'; text: string }> = {
  XAU: { metal: 'gold', text: 'Au' },
  GOLD: { metal: 'gold', text: 'Au' },
  XAG: { metal: 'silver', text: 'Ag' },
  SILVER: { metal: 'silver', text: 'Ag' },
  XPT: { metal: 'platinum', text: 'Pt' },
  PLATINUM: { metal: 'platinum', text: 'Pt' },
  XPD: { metal: 'palladium', text: 'Pd' },
  PALLADIUM: { metal: 'palladium', text: 'Pd' },
};

/** Stock indices as brokers and exchanges name them: the country whose flag is their icon. */
export const INDICES: Record<string, string> = {
  US30: 'us', DJ30: 'us', WS30: 'us', DOW: 'us', DJI: 'us', USA30: 'us',
  NAS100: 'us', USTEC: 'us', US100: 'us', NDX: 'us', NAS: 'us', XYZ100: 'us', USTECH: 'us', USA100: 'us',
  US500: 'us', SPX500: 'us', SPX: 'us', SP500: 'us', USA500: 'us',
  US2000: 'us', RUSSELL: 'us', RTY: 'us',
  VIX: 'us', DXY: 'us', USDX: 'us', USDOLLAR: 'us',
  GER40: 'de', DE40: 'de', GER30: 'de', DE30: 'de', DAX: 'de', DAX40: 'de',
  UK100: 'gb', FTSE: 'gb', FTSE100: 'gb',
  FRA40: 'fr', FR40: 'fr', CAC40: 'fr', F40: 'fr',
  EU50: 'eu', EUSTX50: 'eu', STOXX50: 'eu', ESTX50: 'eu', SX5E: 'eu',
  ESP35: 'es', SPA35: 'es', IBEX35: 'es',
  ITA40: 'it', IT40: 'it',
  NETH25: 'nl', NL25: 'nl', AEX: 'nl',
  SWI20: 'ch', CH20: 'ch', SMI: 'ch',
  JP225: 'jp', JPN225: 'jp', NIKKEI: 'jp', NI225: 'jp',
  HK50: 'hk', HSI: 'hk', HK33: 'hk',
  CHINA50: 'cn', CN50: 'cn', CHINAH: 'cn', CHINA300: 'cn',
  AUS200: 'au', AU200: 'au', ASX200: 'au',
  IND50: 'in', NIFTY: 'in', NIFTY50: 'in',
  KOR200: 'kr', KR200: 'kr', KOSPI: 'kr',
  IBOV: 'br', BRA50: 'br',
  SING30: 'sg', SG30: 'sg',
  SA40: 'za',
  TWN: 'tw', TW50: 'tw',
};

const OIL = new Set(['USOIL', 'UKOIL', 'WTI', 'BRENT', 'XTIUSD', 'XBRUSD', 'CL', 'BZ', 'CRUDE', 'SPOTCRUDE', 'OIL', 'USCRUDE', 'UKBRENT', 'HO', 'HEATOIL']);
const GAS = new Set(['NATGAS', 'NGAS', 'XNGUSD', 'NG', 'TTF', 'GAS', 'USGAS']);
/** Other commodities: a badge with a short name (the element's symbol for metals). */
const COMMODITIES: Record<string, string> = {
  COPPER: 'Cu', XCUUSD: 'Cu', HG: 'Cu',
  ALUMINIUM: 'Al', ALUMINUM: 'Al', XALUSD: 'Al',
  NICKEL: 'Ni', ZINC: 'Zn', LEAD: 'Pb',
  URANIUM: 'U',
  CORN: 'C', WHEAT: 'W', SOYBEAN: 'S', SOYBEANS: 'S', SUGAR: 'S', COFFEE: 'C', COCOA: 'C', COTTON: 'C',
};

/** Sources whose markets other than forex, metals and energy are stocks and ETFs. */
const STOCK_SOURCES = new Set(['hyperliquid', 'binance-tradfi', 'bybit-tradfi']);
/** Sources of crypto only. */
const CRYPTO_SOURCES = new Set(['binance']);

/** A pair of two currencies with flags: "EURUSD" → ["EUR", "USD"]. */
function fxPair(s: string): [string, string] | null {
  const m = /^([A-Z]{3})([A-Z]{3})$/.exec(s);
  return m && CURRENCY_FLAGS[m[1]] && CURRENCY_FLAGS[m[2]] && m[1] !== m[2] ? [m[1], m[2]] : null;
}

/** "BTCUSDT" → ["BTC", "USDT"]; null when no quote currency ends it. */
function splitQuote(s: string): [string, string] | null {
  for (const q of CRYPTO_QUOTES) {
    if (s.length > q.length && s.endsWith(q)) return [s.slice(0, -q.length), q];
  }
  return null;
}

/** A coin's icon name, without the "1000" some futures put in front ("1000PEPE"). */
function coinOf(base: string): string | null {
  const b = base.replace(/^1(000)+/, '');
  const c = COIN_ALIASES[b] ?? b;
  return COINS.has(c) ? c : null;
}

/** The first letter (or digit) to show on a badge. */
function letter(s: string): string {
  return (/[A-Z0-9]/.exec(s)?.[0] ?? '?').toUpperCase();
}

/**
 * Cleans up a broker's or file's name: "#AAPL" → "AAPL", "EURUSDm" → "EURUSD",
 * "EURUSD.a" → "EURUSD", "XAUUSD_M1_2024" → "XAUUSD", "xyz:GOLD" → "GOLD". Also says whether
 * a suffix marked it as a stock ("AAPL.US", "TSLA.NAS").
 */
export function cleanSymbol(raw: string): { name: string; stock: boolean } {
  let s = raw.trim().replace(/^xyz:/i, '');
  let stock = /^#/.test(s);
  s = s.replace(/^[#!]+/, '');
  // A lower-case broker suffix right after the name: "EURUSDm", "XAUUSDpro".
  s = s.replace(/^([A-Z0-9]{3,})[a-z]{1,3}$/, '$1');
  const [head, ...rest] = s.toUpperCase().split(/[.\-_\s/:]+/);
  const suffix = rest[0] ?? '';
  // "EUR/USD" and "EUR_USD": a slash or underscore between two currencies is still one pair.
  if (rest.length && /^[A-Z]{3}$/.test(head) && /^[A-Z]{3}$/.test(suffix) && fxPair(head + suffix)) return { name: head + suffix, stock: false };
  if (/^(US|NAS|NASDAQ|NYSE|N|O|OQ|ARCA|AMEX|UK|L|LSE|DE|XETRA|F|PA|AS|MI|MC|HK|T|TO|AX)$/.test(suffix) && /^[A-Z]{1,6}$/.test(head)) stock = true;
  return { name: head ?? '', stock };
}

/** The icon parts for a symbol from a data source (`providerId` as in src/providers). */
export function symbolParts(symbol: string, providerId = ''): IconParts {
  const { name, stock } = cleanSymbol(symbol);
  if (!name) return { kind: 'letter', text: '?' };

  const split = splitQuote(name);
  // A crypto exchange: only coins (SPXUSDT and GASUSDT are coins there, not an index or gas).
  if (CRYPTO_SOURCES.has(providerId)) {
    const base = split ? split[0] : name;
    const coin = coinOf(base);
    if (coin) return { kind: 'coin', coin };
    if (split && CURRENCY_FLAGS[base] && DOLLAR_QUOTES.has(split[1]) && base !== 'USD') return { kind: 'pair', base, quote: 'USD' };
    return { kind: 'letter', text: letter(base.replace(/^1(000)+/, '')) };
  }

  // The name as it is, then without a crypto quote ("XAUUSDT" → "XAU", "EURUSDUSDT" → "EURUSD").
  const candidates = split ? [name, split[0]] : [name];
  for (const n of candidates) {
    const metal = METALS[n] ?? METALS[n.slice(0, 3)];
    if (metal && (METALS[n] || /^(XAU|XAG|XPT|XPD)[A-Z]{3,4}$/.test(n))) return { kind: 'metal', ...metal };
    if (n in INDICES) return { kind: 'index', country: INDICES[n] };
    if (OIL.has(n)) return { kind: 'oil' };
    if (GAS.has(n)) return { kind: 'gas' };
    if (COMMODITIES[n]) return { kind: 'commodity', text: COMMODITIES[n] };
    const pair = fxPair(n);
    if (pair) return { kind: 'pair', base: pair[0], quote: pair[1] };
  }

  // A currency against a stablecoin (Binance's EURUSDT): the currency against the dollar.
  if (split && CURRENCY_FLAGS[split[0]] && DOLLAR_QUOTES.has(split[1]) && split[0] !== 'USD') return { kind: 'pair', base: split[0], quote: 'USD' };

  if (stock) return { kind: 'stock', text: letter(name), ticker: name };
  if (STOCK_SOURCES.has(providerId)) {
    // These sources quote stocks in USDT ("NVDAUSDT") or by ticker ("AAPL").
    const ticker = split && DOLLAR_QUOTES.has(split[1]) ? split[0] : name;
    return { kind: 'stock', text: letter(ticker), ticker };
  }

  // Crypto: the coin before its quote, or the whole name ("BTC" in a CSV file).
  const base = split ? split[0] : name;
  const coin = coinOf(base);
  if (coin) return { kind: 'coin', coin };
  return { kind: 'letter', text: letter(name) };
}
