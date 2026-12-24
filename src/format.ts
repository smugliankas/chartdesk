/*
 * Dates and numbers in the app's language (src/i18n), the same on every computer, instead of
 * the system's language: an English UI on a Turkish Mac would otherwise show "25 Kas 2026"
 * next to English text. Times are in the local time zone.
 */

import { locale, t } from './i18n';

export const MONTHS = t('format.months').split(' ');

export const pad2 = (n: number) => String(n).padStart(2, '0');

export const WEEKDAYS = t('format.weekdays').split(' ');

/** "Wed 25 Nov 2026  14:05" from UNIX seconds: the weekday too, as traders go by it. */
export function formatDateTime(seconds: number): string {
  const d = new Date(seconds * 1000);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}  ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** "14:05" from UNIX seconds. */
export function formatClockTime(seconds: number): string {
  const d = new Date(seconds * 1000);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** How long a span of `ms` is, short and rounded down: "5 min", "3 h", "2 d" (at least "1 min"). */
export function formatAge(ms: number): string {
  const minutes = Math.max(1, Math.floor(ms / 60_000));
  if (minutes < 60) return t('format.ageMinutes', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('format.ageHours', { n: hours });
  return t('format.ageDays', { n: Math.floor(hours / 24) });
}

/** "1,000" (Turkish "1.000") */
export function formatCount(n: number): string {
  return n.toLocaleString(locale());
}

/** A sum of money or a size, at most two decimals: "1,234.5" (Turkish "1.234,5"). */
export function formatAmount(n: number): string {
  return n.toLocaleString(locale(), { maximumFractionDigits: 2 });
}

/** The date and time now, in the UI's language: "Dec 6, 2026, 2:05 PM". */
export function formatNow(): string {
  return new Date().toLocaleString(locale(), { dateStyle: 'medium', timeStyle: 'short' });
}
