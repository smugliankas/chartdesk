import { describe, expect, it } from 'vitest';
import { AIM_ABOVE, aimPoint, isTap, TAP_MS, TAP_SLOP } from '../src/drawings/touchAim';

describe('aiming with a finger', () => {
  const pane = { width: 300, height: 500 };

  it('aims straight above the finger', () => {
    expect(aimPoint({ x: 120, y: 300 }, pane)).toEqual({ x: 120, y: 300 - AIM_ABOVE });
  });

  it('stays on the pane: at its top edge for a finger near the top, inside for one past the sides or below', () => {
    expect(aimPoint({ x: 120, y: 20 }, pane)).toEqual({ x: 120, y: 0 });
    expect(aimPoint({ x: -15, y: 300 }, pane).x).toBe(0);
    expect(aimPoint({ x: 340, y: 300 }, pane).x).toBe(299);
    // A finger on the time scale under the chart still reaches the chart's lowest row.
    expect(aimPoint({ x: 120, y: 500 + AIM_ABOVE + 30 }, pane).y).toBe(499);
    expect(aimPoint({ x: 120, y: 500 + 10 }, pane).y).toBe(510 - AIM_ABOVE);
  });

  it('tells a tap from a drag and from a long press', () => {
    expect(isTap({ x: 10, y: 10 }, { x: 13, y: 14 }, 120)).toBe(true);
    expect(isTap({ x: 10, y: 10 }, { x: 10 + TAP_SLOP, y: 10 }, 120)).toBe(false);
    expect(isTap({ x: 10, y: 10 }, { x: 11, y: 10 }, TAP_MS)).toBe(false);
  });
});
