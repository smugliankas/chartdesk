import { describe, expect, it } from 'vitest';
import { formatDateTime } from '../src/format';

describe('date and time', () => {
  it('shows the weekday with the date', () => {
    // Local time, as the chart shows it: 4 December 2026 was a Friday.
    const t = new Date(2026, 11, 4, 3, 0).getTime() / 1000;
    expect(formatDateTime(t)).toBe('Fri 4 Dec 2026  03:00');
    expect(formatDateTime(t + 3 * 86400).startsWith('Mon 7 Dec')).toBe(true);
  });
});
