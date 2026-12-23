import { describe, expect, it } from 'vitest';
import { assetKey, categoryOf } from '../src/symbols/category';

describe('symbol categories', () => {
  it('sorts markets into the search chips by what their icon shows', () => {
    expect(categoryOf('BTCUSDT', 'binance')).toBe('crypto');
    expect(categoryOf('PEPEUSDT', 'binance')).toBe('crypto'); // no icon, still a coin on a crypto exchange
    expect(categoryOf('EURUSD', 'ctrader')).toBe('forex');
    expect(categoryOf('NAS100', 'hyperliquid')).toBe('indices');
    expect(categoryOf('XAUUSD', 'ctrader')).toBe('commodities');
    expect(categoryOf('USOIL', 'hyperliquid')).toBe('commodities');
    expect(categoryOf('NVDA', 'hyperliquid')).toBe('stocks');
    expect(categoryOf('AAPL.US', 'ctrader')).toBe('stocks');
    expect(categoryOf('WEIRD', 'ctrader')).toBe('other');
  });

  it('knows the same market under each source’s name', () => {
    expect(assetKey('XAUUSD', 'ctrader')).toBe('metal:gold');
    expect(assetKey('XAUUSDT', 'binance-tradfi')).toBe('metal:gold');
    expect(assetKey('NAS100', 'hyperliquid')).toBe(assetKey('USTEC', 'ctrader'));
    expect(assetKey('US500', 'ctrader')).not.toBe(assetKey('NAS100', 'ctrader'));
    expect(assetKey('USOIL', 'hyperliquid')).toBe(assetKey('XTIUSD', 'ctrader'));
    expect(assetKey('UKOIL', 'ctrader')).not.toBe(assetKey('USOIL', 'ctrader'));
    expect(assetKey('EURUSD', 'ctrader')).toBe(assetKey('EURUSDT', 'binance'));
    expect(assetKey('BTCUSDT', 'binance')).toBe(assetKey('BTCUSD', 'ctrader'));
    expect(assetKey('NVDAUSDT', 'bybit-tradfi')).toBe(assetKey('NVDA', 'hyperliquid'));
    expect(assetKey('WEIRD', 'ctrader')).toBeNull();
  });
});
