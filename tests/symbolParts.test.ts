import { describe, expect, it } from 'vitest';
// @ts-expect-error: Node's own module; the app's type check leaves out Node's types
import { readdirSync, readFileSync } from 'node:fs';
import { BUNDLED } from '../src/symbols/icon';
import { COINS, CURRENCY_FLAGS, INDICES, cleanSymbol, symbolParts } from '../src/symbols/parts';

const pair = (base: string, quote: string) => ({ kind: 'pair', base, quote });
const coin = (c: string) => ({ kind: 'coin', coin: c });
const stock = (text: string, ticker: string) => ({ kind: 'stock', text, ticker });
const letter = (text: string) => ({ kind: 'letter', text });
const index = (country: string) => ({ kind: 'index', country });

describe('symbol icon parts', () => {
  it('Binance (crypto): the coin, whatever it is quoted in', () => {
    expect(symbolParts('BTCUSDT', 'binance')).toEqual(coin('BTC'));
    expect(symbolParts('ETHBTC', 'binance')).toEqual(coin('ETH'));
    expect(symbolParts('SOLFDUSD', 'binance')).toEqual(coin('SOL'));
    expect(symbolParts('BNBEUR', 'binance')).toEqual(coin('BNB'));
    expect(symbolParts('POLUSDT', 'binance')).toEqual(coin('MATIC'));
    // No icon for the coin: a quiet letter, without the "1000" in front.
    expect(symbolParts('PEPEUSDT', 'binance')).toEqual(letter('P'));
    expect(symbolParts('1000SATSUSDT', 'binance')).toEqual(letter('S'));
    // Coins named like an index or gas are coins on a crypto exchange.
    expect(symbolParts('SPXUSDT', 'binance')).toEqual(letter('S'));
    expect(symbolParts('GASUSDT', 'binance')).toEqual(letter('G'));
    // The euro against a stablecoin: the euro against the dollar.
    expect(symbolParts('EURUSDT', 'binance')).toEqual(pair('EUR', 'USD'));
  });

  it('Binance TradFi: metals, energy and stocks quoted in USDT', () => {
    expect(symbolParts('XAUUSDT', 'binance-tradfi')).toEqual({ kind: 'metal', metal: 'gold', text: 'Au' });
    expect(symbolParts('XAGUSDT', 'binance-tradfi')).toEqual({ kind: 'metal', metal: 'silver', text: 'Ag' });
    expect(symbolParts('CLUSDT', 'binance-tradfi')).toEqual({ kind: 'oil' });
    expect(symbolParts('BZUSDT', 'binance-tradfi')).toEqual({ kind: 'oil' });
    expect(symbolParts('NATGASUSDT', 'binance-tradfi')).toEqual({ kind: 'gas' });
    expect(symbolParts('COPPERUSDT', 'binance-tradfi')).toEqual({ kind: 'commodity', text: 'Cu' });
    expect(symbolParts('NVDAUSDT', 'binance-tradfi')).toEqual(stock('N', 'NVDA'));
  });

  it('Bybit TradFi: forex quoted in USDT, metals, stocks', () => {
    expect(symbolParts('EURUSDUSDT', 'bybit-tradfi')).toEqual(pair('EUR', 'USD'));
    expect(symbolParts('USDJPYUSDT', 'bybit-tradfi')).toEqual(pair('USD', 'JPY'));
    expect(symbolParts('XAUUSDT', 'bybit-tradfi')).toEqual({ kind: 'metal', metal: 'gold', text: 'Au' });
    expect(symbolParts('TSLAUSDT', 'bybit-tradfi')).toEqual(stock('T', 'TSLA'));
  });

  it("Hyperliquid: the app's broker-style names and stock tickers", () => {
    expect(symbolParts('NAS100', 'hyperliquid')).toEqual(index('us'));
    expect(symbolParts('US500', 'hyperliquid')).toEqual(index('us'));
    expect(symbolParts('JPN225', 'hyperliquid')).toEqual(index('jp'));
    expect(symbolParts('KOR200', 'hyperliquid')).toEqual(index('kr'));
    expect(symbolParts('IND50', 'hyperliquid')).toEqual(index('in'));
    expect(symbolParts('IBOV', 'hyperliquid')).toEqual(index('br'));
    expect(symbolParts('DXY', 'hyperliquid')).toEqual(index('us'));
    expect(symbolParts('XAUUSD', 'hyperliquid')).toEqual({ kind: 'metal', metal: 'gold', text: 'Au' });
    expect(symbolParts('XPTUSD', 'hyperliquid')).toEqual({ kind: 'metal', metal: 'platinum', text: 'Pt' });
    expect(symbolParts('XPDUSD', 'hyperliquid')).toEqual({ kind: 'metal', metal: 'palladium', text: 'Pd' });
    expect(symbolParts('USOIL', 'hyperliquid')).toEqual({ kind: 'oil' });
    expect(symbolParts('UKOIL', 'hyperliquid')).toEqual({ kind: 'oil' });
    expect(symbolParts('NATGAS', 'hyperliquid')).toEqual({ kind: 'gas' });
    expect(symbolParts('EURUSD', 'hyperliquid')).toEqual(pair('EUR', 'USD'));
    expect(symbolParts('USDKRW', 'hyperliquid')).toEqual(pair('USD', 'KRW'));
    expect(symbolParts('CORN', 'hyperliquid')).toEqual({ kind: 'commodity', text: 'C' });
    expect(symbolParts('AAPL', 'hyperliquid')).toEqual(stock('A', 'AAPL'));
    // The trade.xyz code, as an older build saved it.
    expect(symbolParts('xyz:GOLD', 'hyperliquid')).toEqual({ kind: 'metal', metal: 'gold', text: 'Au' });
  });

  it("cTrader: a broker's names, suffixes included", () => {
    expect(symbolParts('EURUSD', 'ctrader')).toEqual(pair('EUR', 'USD'));
    expect(symbolParts('GBPJPY', 'ctrader')).toEqual(pair('GBP', 'JPY'));
    expect(symbolParts('USDTRY', 'ctrader')).toEqual(pair('USD', 'TRY'));
    expect(symbolParts('EURUSD.A', 'ctrader')).toEqual(pair('EUR', 'USD'));
    expect(symbolParts('EURUSDm', 'ctrader')).toEqual(pair('EUR', 'USD'));
    expect(symbolParts('XAUUSD', 'ctrader')).toEqual({ kind: 'metal', metal: 'gold', text: 'Au' });
    expect(symbolParts('XAUEUR', 'ctrader')).toEqual({ kind: 'metal', metal: 'gold', text: 'Au' });
    expect(symbolParts('US30', 'ctrader')).toEqual(index('us'));
    expect(symbolParts('USTEC', 'ctrader')).toEqual(index('us'));
    expect(symbolParts('GER40', 'ctrader')).toEqual(index('de'));
    expect(symbolParts('UK100', 'ctrader')).toEqual(index('gb'));
    expect(symbolParts('XTIUSD', 'ctrader')).toEqual({ kind: 'oil' });
    expect(symbolParts('XNGUSD', 'ctrader')).toEqual({ kind: 'gas' });
    expect(symbolParts('BTCUSD', 'ctrader')).toEqual(coin('BTC'));
    expect(symbolParts('AAPL.US', 'ctrader')).toEqual(stock('A', 'AAPL'));
    expect(symbolParts('#TSLA', 'ctrader')).toEqual(stock('T', 'TSLA'));
    // A name we can't tell: a quiet letter.
    expect(symbolParts('ZZTOP', 'ctrader')).toEqual(letter('Z'));
  });

  it('CSV files: the market in the file name', () => {
    expect(symbolParts('EURUSD_M1_202401', 'csv')).toEqual(pair('EUR', 'USD'));
    expect(symbolParts('eurusd', 'csv')).toEqual(pair('EUR', 'USD'));
    expect(symbolParts('XAUUSD-1h', 'csv')).toEqual({ kind: 'metal', metal: 'gold', text: 'Au' });
    expect(symbolParts('EUR_USD', 'csv')).toEqual(pair('EUR', 'USD'));
    expect(symbolParts('BTC-USD', 'csv')).toEqual(coin('BTC'));
    expect(symbolParts('NAS100 H1', 'csv')).toEqual(index('us'));
    expect(symbolParts('my export', 'csv')).toEqual(letter('M'));
    expect(symbolParts('', 'csv')).toEqual(letter('?'));
  });

  it('cleans names', () => {
    expect(cleanSymbol('EURUSD.pro')).toEqual({ name: 'EURUSD', stock: false });
    expect(cleanSymbol('AAPL.NAS')).toEqual({ name: 'AAPL', stock: true });
    expect(cleanSymbol('EUR/USD')).toEqual({ name: 'EURUSD', stock: false });
  });

  it('every flag and coin it can name is in the build', () => {
    expect(BUNDLED.flags.length).toBeGreaterThan(0);
    for (const f of Object.values(CURRENCY_FLAGS)) expect(BUNDLED.flags).toContain(f);
    for (const f of Object.values(INDICES)) expect(BUNDLED.flags).toContain(f);
    for (const c of COINS) expect(BUNDLED.coins).toContain(c.toLowerCase());
  });

  it('an index is its country\'s flag alone: no number, no other picture', () => {
    for (const [name, country] of Object.entries(INDICES)) {
      expect(symbolParts(name, 'ctrader')).toEqual(index(country));
    }
    expect(symbolParts('NAS100', 'hyperliquid')).toEqual(index('us'));
    expect(symbolParts('GER40', 'hyperliquid')).toEqual(index('de'));
    expect(symbolParts('UK100', 'ctrader')).toEqual(index('gb'));
  });
});

describe('our own flags', () => {
  const dir = new URL('../src/symbols/flags/', import.meta.url);
  const files: string[] = readdirSync(dir).filter((f: string) => f.endsWith('.svg'));
  const countries = new Set([...Object.values(CURRENCY_FLAGS), ...Object.values(INDICES)]);

  it('every currency and index country has a drawn flag, and every drawing is used', () => {
    for (const cc of countries) expect(files).toContain(`${cc}.svg`);
    for (const f of files) expect(countries).toContain(f.replace(/\.svg$/, ''));
  });

  it('are plain 24×24 drawings: no text, pictures, links or scripts', () => {
    for (const f of files) {
      const svg: string = readFileSync(new URL(f, dir), 'utf8');
      expect(svg, f).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24">/);
      expect(svg, f).not.toMatch(/<(text|image|use|script|foreignObject|style)\b|href=|url\(/i);
      expect(svg.length, f).toBeLessThan(2500);
    }
  });
});
