import { describe, expect, it } from 'vitest';
import { quickTimeframes, withPicked } from '../src/mobile/quickTimeframes';

describe('the phone header’s quick timeframes', () => {
  it('start with 15m, 1H and 4H, the chart’s own among them', () => {
    expect(quickTimeframes([], '1h', 3)).toEqual(['15m', '1h', '4h']);
    // A chart on 1D: it takes the place of the oldest default.
    expect(quickTimeframes([], '1d', 3)).toEqual(['15m', '1h', '1d']);
  });

  it('keep the last picked, in the usual order so they keep their places', () => {
    let recent = withPicked([], '5m', 3);
    recent = withPicked(recent, '1h', 3);
    recent = withPicked(recent, '1m', 3);
    expect(recent).toEqual(['1m', '1h', '5m']);
    expect(quickTimeframes(recent, '1m', 3)).toEqual(['1m', '5m', '1h']);
    // Picking one already there changes nothing on screen.
    expect(quickTimeframes(withPicked(recent, '5m', 3), '5m', 3)).toEqual(['1m', '5m', '1h']);
    // A new one pushes out the one picked longest ago (5m was picked again, so 1h goes).
    expect(quickTimeframes(withPicked(withPicked(recent, '5m', 3), '4h', 3), '4h', 3)).toEqual(['1m', '5m', '4h']);
  });

  it('fill up from the defaults and leave out names they don’t know', () => {
    expect(quickTimeframes(['1w', 'x' as never], '1w', 5)).toEqual(['5m', '15m', '1h', '4h', '1w']);
  });
});
