import { describe, expect, it } from 'vitest';
import { viewportInsets } from '../src/mobile/viewport';

describe('the visual viewport (the phone keyboard)', () => {
  it('leaves nothing out while the whole page is in sight', () => {
    expect(viewportInsets(852, { offsetTop: 0, height: 852 })).toEqual({ top: 0, bottom: 0 });
  });

  it('gives the keyboard’s height at the bottom', () => {
    expect(viewportInsets(852, { offsetTop: 0, height: 516 })).toEqual({ top: 0, bottom: 336 });
  });

  it('follows the page slid up under a keyboard (iOS brings the box into sight)', () => {
    expect(viewportInsets(852, { offsetTop: 120, height: 516 })).toEqual({ top: 120, bottom: 216 });
  });

  it('never goes below zero (a zoomed-out page, rounding)', () => {
    expect(viewportInsets(852, { offsetTop: -0.4, height: 852.6 })).toEqual({ top: 0, bottom: 0 });
  });
});
