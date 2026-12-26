import { describe, expect, it, vi } from 'vitest';

// AlertManager subscribes to live prices for its alerts: a source with nothing to send.
vi.mock('../src/providers', () => ({
  getProvider: (id: string) => ({ id, name: 'Test', subscribe: () => () => {} }),
}));

const { AlertManager, alertDescription } = await import('../src/alerts/AlertManager');
const { entersZone, insideZone, zoneOf } = await import('../src/alerts/zone');

const zone = { top: 110, bottom: 100 };

describe('entering a zone', () => {
  it('fires on a touch of either edge from outside', () => {
    expect(entersZone(95, 100, zone)).toBe(true); // up to the bottom edge
    expect(entersZone(115, 110, zone)).toBe(true); // down to the top edge
    expect(entersZone(99.99, 99.995, zone)).toBe(false); // close, not in
  });

  it('fires going into it from below and from above', () => {
    expect(entersZone(90, 104, zone)).toBe(true);
    expect(entersZone(120, 106, zone)).toBe(true);
  });

  it('fires when the price jumps over the whole zone in one move', () => {
    expect(entersZone(90, 120, zone)).toBe(true);
    expect(entersZone(120, 90, zone)).toBe(true);
  });

  it('does not fire while the price stays outside, moves inside, or leaves', () => {
    expect(entersZone(80, 95, zone)).toBe(false);
    expect(entersZone(130, 111, zone)).toBe(false);
    expect(entersZone(102, 108, zone)).toBe(false);
    expect(entersZone(100, 110, zone)).toBe(false); // edge to edge: it was in already
    expect(entersZone(105, 120, zone)).toBe(false);
    expect(entersZone(105, 90, zone)).toBe(false);
  });

  it("takes a rectangle's top and bottom whichever corner came first", () => {
    expect(zoneOf({ p1: { time: 0, price: 100 }, p2: { time: 9, price: 110 } })).toEqual(zone);
    expect(zoneOf({ p1: { time: 9, price: 110 }, p2: { time: 0, price: 100 } })).toEqual(zone);
    expect(insideZone(100, zone) && insideZone(110, zone) && !insideZone(110.01, zone)).toBe(true);
  });
});

describe('a zone alert', () => {
  const setUp = (currentPrice: number) => {
    const manager = new AlertManager();
    const fired: number[] = [];
    manager.onTrigger((_a, price) => fired.push(price));
    const a = manager.add({
      providerId: 'test',
      symbol: 'BTCUSDT',
      price: 110,
      priceText: '110.00',
      currentPrice,
      drawingId: 'r1',
      zone: { ...zone, topText: '110.00', bottomText: '100.00' },
    });
    const see = (price: number) => manager.observe('test', 'BTCUSDT', price);
    const state = () => manager.all.find((x) => x.id === a.id)!;
    return { manager, fired, see, state };
  };

  it('fires once, when the price comes into the zone from below (under its top)', () => {
    const { fired, see, state } = setUp(95);
    see(98);
    expect(fired).toEqual([]);
    see(101);
    expect(fired).toEqual([101]);
    expect(state().triggeredAt).toBeDefined();
    // Once: in and out and in again fires nothing more.
    see(95);
    see(104);
    expect(fired).toEqual([101]);
    expect(alertDescription(state())).toBe('Entering the zone 100.00 – 110.00');
  });

  it('set while the price is inside, it waits for the price to leave and come back', () => {
    const { fired, see } = setUp(105);
    see(107);
    see(112);
    expect(fired).toEqual([]);
    see(109);
    expect(fired).toEqual([109]);
  });

  it('turned on again after firing, it waits for the next entry', () => {
    const { manager, fired, see, state } = setUp(120);
    see(108);
    manager.rearm(state().id);
    see(106);
    expect(fired).toEqual([108]);
    see(99);
    see(100);
    expect(fired).toEqual([108, 100]);
  });

  it('follows its rectangle: a zone moved under the price does not fire, the next entry does', () => {
    const { manager, fired, see, state } = setUp(150);
    manager.update(state().id, { price: 155, priceText: '155.00', zone: { top: 155, bottom: 145, topText: '155.00', bottomText: '145.00' } });
    see(151);
    expect(fired).toEqual([]);
    see(160);
    see(154);
    expect(fired).toEqual([154]);
  });
});
