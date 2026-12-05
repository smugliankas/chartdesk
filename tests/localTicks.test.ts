import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localTickWeight } from '../src/chart/localTicks';

// Node reads TZ each time a date is made local, so a test can pick the time zone.
declare const process: { env: Record<string, string | undefined> };

const at = (iso: string) => Date.parse(iso) / 1000;
const DAY = 50;

describe('time scale labels by local time', () => {
  let saved: string | undefined;
  beforeEach(() => (saved = process.env.TZ));
  afterEach(() => (process.env.TZ = saved));

  it('starts a day at midnight in New York, not at 00:00 UTC', () => {
    process.env.TZ = 'America/New_York';
    // 00:00 in New York on 18 November (EST) is 05:00 UTC.
    expect(localTickWeight(at('2026-11-18T05:00:00Z'), at('2026-11-18T04:45:00Z'))).toBe(DAY);
    // 00:00 UTC is 19:00 in New York: an hour, not a new day.
    expect(localTickWeight(at('2026-11-18T00:00:00Z'), at('2026-11-17T23:45:00Z'))).toBe(30);
  });

  it('starts a day at midnight in Istanbul', () => {
    process.env.TZ = 'Europe/Istanbul';
    expect(localTickWeight(at('2026-11-17T21:00:00Z'), at('2026-11-17T20:00:00Z'))).toBe(DAY);
    expect(localTickWeight(at('2026-11-18T00:00:00Z'), at('2026-11-17T23:00:00Z'))).toBe(31);
  });

  it('gives month and year their own weights, and finer steps within a day', () => {
    process.env.TZ = 'UTC';
    expect(localTickWeight(at('2027-01-01T00:00:00Z'), at('2026-12-31T23:00:00Z'))).toBe(70);
    expect(localTickWeight(at('2026-12-01T00:00:00Z'), at('2026-11-30T23:00:00Z'))).toBe(60);
    expect(localTickWeight(at('2026-11-18T12:00:00Z'), at('2026-11-18T11:00:00Z'))).toBe(33);
    expect(localTickWeight(at('2026-11-18T11:05:00Z'), at('2026-11-18T11:00:00Z'))).toBe(21);
    expect(localTickWeight(at('2026-11-18T11:01:00Z'), at('2026-11-18T11:00:00Z'))).toBe(20);
  });

  it('marks whole local hours in a time zone half an hour off UTC', () => {
    process.env.TZ = 'Asia/Kolkata';
    // 10:00 in Kolkata is 04:30 UTC.
    expect(localTickWeight(at('2026-11-18T04:30:00Z'), at('2026-11-18T04:15:00Z'))).toBe(30);
    expect(localTickWeight(at('2026-11-18T05:00:00Z'), at('2026-11-18T04:45:00Z'))).toBe(22);
  });
});
