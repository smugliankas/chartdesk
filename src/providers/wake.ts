/**
 * Tells live connections when the computer woke from sleep or the network came back.
 *
 * A WebSocket can go quiet without ever closing after a Mac sleeps or the Wi-Fi changes: the
 * connection is dead, but no `close` comes for minutes, so prices stop and alerts stay silent.
 * Sleep is seen as a jump of the clock between two ticks of a timer (timers stop while the
 * computer sleeps); the network coming back as the window's `online` event.
 */

const TICK_MS = 5_000;
/** A tick this late means the computer was asleep (or the page frozen) in between. */
const JUMP_MS = 20_000;

type Listener = () => void;
const listeners = new Set<Listener>();
let timer: ReturnType<typeof setInterval> | undefined;
let lastTick = 0;

function fire(): void {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch {
      /* one listener's error does not stop the others */
    }
  }
}

function onOnline(): void {
  fire();
}

function start(): void {
  lastTick = Date.now();
  timer = setInterval(() => {
    const now = Date.now();
    const late = now - lastTick > JUMP_MS;
    lastTick = now;
    if (late) fire();
  }, TICK_MS);
  if (typeof window !== 'undefined') window.addEventListener('online', onOnline);
}

function stop(): void {
  clearInterval(timer);
  timer = undefined;
  if (typeof window !== 'undefined') window.removeEventListener('online', onOnline);
}

/** Calls `fn` after a wake from sleep or when the network comes back. Returns a function that stops it. */
export function onWake(fn: Listener): () => void {
  listeners.add(fn);
  if (!timer) start();
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) stop();
  };
}
