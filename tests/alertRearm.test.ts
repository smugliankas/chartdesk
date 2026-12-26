import { describe, expect, it, vi } from 'vitest';

// AlertManager subscribes to live prices for its alerts: a source with nothing to send.
vi.mock('../src/providers', () => ({
  getProvider: (id: string) => ({ id, name: 'Test', subscribe: () => () => {} }),
}));

const { AlertManager } = await import('../src/alerts/AlertManager');

describe('an alert turned on again (↻)', () => {

  const setUp = () => {
    const manager = new AlertManager();
    const fired: number[] = [];
    manager.onTrigger((_a, price) => fired.push(price));
    const see = (price: number) => manager.observe('test', 'BTCUSDT', price);
    return { manager, fired, see };
  };

  it('does not fire on the price it fired at: nothing watched the symbol since, the price may be anywhere now', () => {
    const { manager, fired, see } = setUp();
    const a = manager.add({ providerId: 'test', symbol: 'BTCUSDT', price: 100, priceText: '100.00', currentPrice: 99 });
    see(100.3); // crossed up
    expect(fired).toEqual([100.3]);
    // Hours later the price is back under the level; turned on again for the next cross up.
    manager.rearm(a.id);
    see(95);
    expect(fired).toEqual([100.3]);
    // The next cross fires.
    see(101);
    expect(fired).toEqual([100.3, 101]);
  });

  it('keeps the last price while another alert on the symbol still brings live prices', () => {
    const { manager, fired, see } = setUp();
    const a = manager.add({ providerId: 'test', symbol: 'BTCUSDT', price: 100, priceText: '100.00', currentPrice: 99 });
    manager.add({ providerId: 'test', symbol: 'BTCUSDT', price: 200, priceText: '200.00' });
    see(100.3);
    see(99.5); // back under, seen live
    manager.rearm(a.id);
    // The very next price crosses up again: it counts.
    see(100.2);
    expect(fired).toEqual([100.3, 100.2]);
  });
});
