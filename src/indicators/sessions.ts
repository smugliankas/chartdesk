/**
 * Trading sessions (Asia, London, New York) and ICT killzones: which bars fall in each, and the
 * box each day's session makes (from its first bar to its last, its high to its low).
 *
 * Times are "HH:MM" in one time zone chosen for the whole indicator, so daylight saving is
 * handled by that zone's own rules.
 */

import type { Candle } from '../types';

export interface SessionDef {
  name: string;
  /** "HH:MM", in the indicator's time zone. An end before the start runs past midnight. */
  start: string;
  end: string;
  on: boolean;
  /** One of the killzones (shown in the settings only when killzones are turned on). */
  killzone: boolean;
  /** Top and bottom lines. */
  border: string;
  fill: string;
  /** Of the fill, 0–100. */
  opacity: number;
}

/** "local" stands for the computer's own time zone. */
export const SESSION_ZONES: readonly { id: string; label: string }[] = [
  { id: 'America/New_York', label: 'New York' },
  { id: 'Europe/London', label: 'London' },
  { id: 'Europe/Istanbul', label: 'Istanbul' },
  { id: 'Asia/Tokyo', label: 'Tokyo' },
  { id: 'UTC', label: 'UTC' },
  { id: 'local', label: 'This computer' },
];

/** New York time, as ICT gives them. */
export const DEFAULT_SESSION_ZONE = 'America/New_York';

export const DEFAULT_SESSIONS: readonly SessionDef[] = [
  { name: 'Asia', start: '19:00', end: '04:00', on: true, killzone: false, border: '#26c6da', fill: '#26c6da', opacity: 8 },
  { name: 'London', start: '03:00', end: '12:00', on: true, killzone: false, border: '#4f8cff', fill: '#4f8cff', opacity: 8 },
  { name: 'New York', start: '08:00', end: '17:00', on: true, killzone: false, border: '#f5a623', fill: '#f5a623', opacity: 8 },
  { name: 'Asia KZ', start: '20:00', end: '00:00', on: true, killzone: true, border: '#26a69a', fill: '#26a69a', opacity: 12 },
  { name: 'London KZ', start: '02:00', end: '05:00', on: true, killzone: true, border: '#5c6bc0', fill: '#5c6bc0', opacity: 12 },
  { name: 'NY AM KZ', start: '07:00', end: '10:00', on: true, killzone: true, border: '#ff7043', fill: '#ff7043', opacity: 12 },
  { name: 'London Close KZ', start: '10:00', end: '12:00', on: false, killzone: true, border: '#ec407a', fill: '#ec407a', opacity: 12 },
  { name: 'NY PM KZ', start: '13:30', end: '16:00', on: false, killzone: true, border: '#cddc39', fill: '#cddc39', opacity: 12 },
];

export interface SessionBox {
  /** Index into the session list. */
  session: number;
  /** First and last bar's time (seconds). */
  from: number;
  to: number;
  high: number;
  low: number;
}

/** The actual zone name for "local". */
export function zoneName(zone: string): string {
  return zone === 'local' ? Intl.DateTimeFormat().resolvedOptions().timeZone : zone;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
const offsets = new Map<string, number>();

/** How many minutes a zone is ahead of UTC at a moment (seconds), e.g. 180 for Istanbul. */
export function zoneOffset(zone: string, time: number): number {
  const name = zoneName(zone);
  // Offsets change on the hour at most: one lookup per zone and hour.
  const key = `${name}|${Math.floor(time / 3600)}`;
  const cached = offsets.get(key);
  if (cached !== undefined) return cached;
  let f = formatters.get(name);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: name,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    });
    formatters.set(name, f);
  }
  const hourStart = Math.floor(time / 3600) * 3600;
  const parts = Object.fromEntries(f.formatToParts(new Date(hourStart * 1000)).map((p) => [p.type, Number(p.value)]));
  const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) / 1000;
  const offset = Math.round((asUtc - hourStart) / 60);
  if (offsets.size > 50_000) offsets.clear();
  offsets.set(key, offset);
  return offset;
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (((h || 0) * 60 + (m || 0)) % 1440 + 1440) % 1440;
}

export function fromMinutes(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/**
 * The boxes of the sessions turned on: for each day a session runs, the bars that open within
 * it. A session ending at or before its start runs past midnight and belongs to the day it
 * started.
 */
export function sessionBoxes(candles: readonly Candle[], sessions: readonly SessionDef[], zone: string): SessionBox[] {
  const boxes: SessionBox[] = [];
  const active = sessions.map((s, i) => ({ i, s, start: toMinutes(s.start), end: toMinutes(s.end) })).filter((x) => x.s.on);
  if (active.length === 0) return boxes;
  /** The box each session is filling, and the day it belongs to. */
  const open = new Map<number, { day: number; box: SessionBox }>();
  for (const c of candles) {
    const local = c.time / 60 + zoneOffset(zone, c.time);
    const minute = ((local % 1440) + 1440) % 1440;
    const day = Math.floor(local / 1440);
    for (const { i, start, end } of active) {
      const overnight = end <= start;
      const inside = overnight ? minute >= start || minute < end : minute >= start && minute < end;
      if (!inside) {
        open.delete(i);
        continue;
      }
      const sessionDay = overnight && minute < end ? day - 1 : day;
      const current = open.get(i);
      if (current && current.day === sessionDay) {
        current.box.to = c.time;
        current.box.high = Math.max(current.box.high, c.high);
        current.box.low = Math.min(current.box.low, c.low);
      } else {
        const box = { session: i, from: c.time, to: c.time, high: c.high, low: c.low };
        boxes.push(box);
        open.set(i, { day: sessionDay, box });
      }
    }
  }
  return boxes;
}

/**
 * The same moment of the day in another time zone (as of `at`), for when the indicator's zone
 * changes: the sessions keep their real hours.
 */
export function convertTime(hhmm: string, fromZone: string, toZone: string, at = Date.now() / 1000): string {
  const minutes = toMinutes(hhmm);
  // That clock time today in the old zone, as a moment…
  const fromOffset = zoneOffset(fromZone, at);
  const localDay = Math.floor((at / 60 + fromOffset) / 1440);
  const moment = (localDay * 1440 + minutes - fromOffset) * 60;
  // …and that moment's clock time in the new zone.
  return fromMinutes(moment / 60 + zoneOffset(toZone, moment));
}
