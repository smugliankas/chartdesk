import { afterEach, describe, expect, it, vi } from 'vitest';

// The window's resize events, sent by hand.
let resized: (() => void) | null = null;
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    onResized: async (cb: () => void) => {
      resized = cb;
      return () => {};
    },
  }),
}));

import { desktopWindow } from '../src/desktop';

describe('desktopWindow.onResized', () => {
  afterEach(() => vi.useRealTimers());

  it('looks again once the window has settled (leaving full screen on a Mac)', async () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    await desktopWindow.onResized(fn);
    resized!();
    expect(fn).toHaveBeenCalledTimes(1);
    // More resizes during the animation: the later looks wait for the last one.
    vi.advanceTimersByTime(100);
    resized!();
    expect(fn).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(200);
    expect(fn).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledTimes(3); // 250 ms after the last resize
    vi.advanceTimersByTime(2000);
    expect(fn).toHaveBeenCalledTimes(5); // and at 800 and 1500 ms
  });
});
