import { describe, expect, it } from 'vitest';
import { placeIn, shareOf } from '../src/mobile/dragToMove';

const room = { left: 4, right: 304, top: 60, bottom: 560 };

describe('the pill a finger moves', () => {
  it('goes to its share of the room, kept inside it', () => {
    // 100×40 in 300×500: 200 by 460 free.
    expect(placeIn(room, 100, 40, { x: 0, y: 0 })).toEqual({ left: 4, top: 60 });
    expect(placeIn(room, 100, 40, { x: 1, y: 1 })).toEqual({ left: 204, top: 520 });
    expect(placeIn(room, 100, 40, { x: 0.5, y: 0.5 })).toEqual({ left: 104, top: 290 });
    expect(placeIn(room, 100, 40, { x: 2, y: -1 })).toEqual({ left: 204, top: 60 });
  });

  it('keeps the share of where it was let go, clamped to the room', () => {
    expect(shareOf(room, 100, 40, 104, 290)).toEqual({ x: 0.5, y: 0.5 });
    expect(shareOf(room, 100, 40, -50, 900)).toEqual({ x: 0, y: 1 });
    // No room to move in: stays at the start.
    expect(shareOf({ left: 0, right: 100, top: 0, bottom: 40 }, 100, 40, 30, 30)).toEqual({ x: 0, y: 0 });
  });

  it('keeps its place when the room changes size (the screen turned)', () => {
    const share = shareOf(room, 100, 40, 154, 175);
    expect(placeIn({ left: 4, right: 604, top: 60, bottom: 300 }, 100, 40, share)).toEqual({ left: 379, top: 110 });
  });
});
