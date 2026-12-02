import { describe, expect, it } from 'vitest';
import { convertTime, offsetLabel, sessionBoxes, sessionZones, toMinutes, zoneOffset, type SessionDef } from '../src/indicators/sessions';
import { loadIndicators, newIndicator } from '../src/indicators/model';
import type { Candle } from '../src/types';

const utc = (s: string) => Date.parse(s) / 1000;
const session = (start: string, end: string): SessionDef => ({ name: 'S', start, end, on: true, killzone: false, border: '#fff', fill: '#fff', opacity: 10 });
/** Hourly bars from `from` (UTC), each bar's high and low its index. */
function hourly(from: string, hours: number): Candle[] {
  const t0 = utc(from);
  return Array.from({ length: hours }, (_, i) => ({ time: t0 + i * 3600, open: i, high: i + 0.5, low: i - 0.5, close: i }));
}

describe('sessions', () => {
  it('knows time zone offsets, daylight saving included', () => {
    expect(zoneOffset('America/New_York', utc('2026-01-15T12:00:00Z'))).toBe(-300);
    expect(zoneOffset('America/New_York', utc('2026-07-15T12:00:00Z'))).toBe(-240);
    expect(zoneOffset('Europe/London', utc('2026-07-15T12:00:00Z'))).toBe(60);
    expect(zoneOffset('Europe/Istanbul', utc('2026-01-15T12:00:00Z'))).toBe(180);
    expect(zoneOffset('UTC', utc('2026-01-15T12:00:00Z'))).toBe(0);
  });

  it('boxes the bars of a session, from its high to its low', () => {
    // 08:00–17:00 New York in winter is 13:00–22:00 UTC.
    const bars = hourly('2026-01-15T10:00:00Z', 15);
    const [box, ...rest] = sessionBoxes(bars, [session('08:00', '17:00')], 'America/New_York');
    expect(rest).toEqual([]);
    expect(box.from).toBe(utc('2026-01-15T13:00:00Z'));
    expect(box.to).toBe(utc('2026-01-15T21:00:00Z'));
    expect([box.low, box.high]).toEqual([2.5, 11.5]);
  });

  it('follows daylight saving: the same New York hours are an hour earlier in UTC in summer', () => {
    const box = sessionBoxes(hourly('2026-07-15T10:00:00Z', 15), [session('08:00', '17:00')], 'America/New_York')[0];
    expect(box.from).toBe(utc('2026-07-15T12:00:00Z'));
  });

  it('keeps a session past midnight in one box, one box a day', () => {
    // Asia 19:00–04:00 New York (00:00–09:00 UTC in winter), over two days.
    const boxes = sessionBoxes(hourly('2026-01-14T22:00:00Z', 48), [session('19:00', '04:00')], 'America/New_York');
    expect(boxes.map((b) => [new Date(b.from * 1000).toISOString(), new Date(b.to * 1000).toISOString()])).toEqual([
      ['2026-01-15T00:00:00.000Z', '2026-01-15T08:00:00.000Z'],
      ['2026-01-16T00:00:00.000Z', '2026-01-16T08:00:00.000Z'],
    ]);
  });

  it('skips sessions turned off', () => {
    expect(sessionBoxes(hourly('2026-01-15T10:00:00Z', 15), [{ ...session('08:00', '17:00'), on: false }], 'UTC')).toEqual([]);
  });

  it('turns a time into another zone keeping the real hour', () => {
    const winter = utc('2026-01-15T12:00:00Z');
    expect(convertTime('08:00', 'America/New_York', 'Europe/Istanbul', winter)).toBe('16:00');
    expect(convertTime('19:00', 'America/New_York', 'UTC', winter)).toBe('00:00');
    expect(convertTime('16:00', 'Europe/Istanbul', 'America/New_York', winter)).toBe('08:00');
    expect(toMinutes('13:30')).toBe(810);
  });

  it('lists time zones as TradingView does, by their offset that day', () => {
    expect(offsetLabel(180)).toBe('UTC+3');
    expect(offsetLabel(-300)).toBe('UTC-5');
    expect(offsetLabel(330)).toBe('UTC+5:30');
    const winter = sessionZones(utc('2026-01-15T12:00:00Z')).map((z) => z.label);
    expect(winter).toContain('(UTC-5) New York');
    expect(winter).toContain('(UTC+3) Istanbul');
    expect(winter).toContain('UTC');
    expect(winter.indexOf('(UTC-5) New York')).toBeLessThan(winter.indexOf('UTC'));
    expect(winter.at(-1)).toMatch(/This computer$/);
    expect(sessionZones(utc('2026-07-15T12:00:00Z')).map((z) => z.label)).toContain('(UTC-4) New York');
  });
});

describe('Sessions and ICT Killzones indicators', () => {
  it('come with their own lists: three sessions, five killzones', () => {
    expect(newIndicator('sessions', [], 's').sessions!.map((x) => x.name)).toEqual(['Asia', 'London', 'New York']);
    const kz = newIndicator('killzones', [], 'k');
    expect(kz.sessions!.map((x) => [x.name, x.on])).toEqual([
      ['Asia KZ', true],
      ['London KZ', true],
      ['NY AM KZ', true],
      ['London Close KZ', false],
      ['NY PM KZ', false],
    ]);
    expect(kz.namePlace).toBe('below');
  });

  it('moves killzones saved inside Sessions to an indicator of their own, when they were on', () => {
    const old = { ...newIndicator('sessions', [], 's'), sessions: [...newIndicator('sessions', [], 'a').sessions!, ...newIndicator('killzones', [], 'b').sessions!] };
    const load = (killzones: boolean) => loadIndicators({ getItem: () => JSON.stringify([{ ...old, killzones }]) } as unknown as Storage);
    const on = load(true);
    expect(on.map((c) => c.kind)).toEqual(['sessions', 'killzones']);
    expect(on[0].sessions!.length).toBe(3);
    expect(on[1].sessions!.length).toBe(5);
    const off = load(false);
    expect(off.map((c) => c.kind)).toEqual(['sessions']);
    expect(off[0].sessions!.length).toBe(3);
  });
});
