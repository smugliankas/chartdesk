import { describe, expect, it } from 'vitest';
import { scrolls } from '../src/ui/scrollbars';

describe('scrolls', () => {
  it('is a list that can scroll and has more than it shows', () => {
    expect(scrolls('hidden', 'auto', 200, 200, 900, 400)).toBe(true);
    expect(scrolls('scroll', 'hidden', 900, 200, 400, 400)).toBe(true);
  });

  it('is not one that shows everything, or can not scroll', () => {
    expect(scrolls('hidden', 'auto', 200, 200, 400, 400)).toBe(false);
    // A pixel's rounding is not something to scroll.
    expect(scrolls('hidden', 'auto', 200, 200, 401, 400)).toBe(false);
    expect(scrolls('visible', 'hidden', 900, 200, 900, 400)).toBe(false);
  });
});
