/**
 * One object for the parts of the app made for one chart (the left toolbar, the style bar, the
 * drawings list, the chart image …) that stands for the active chart panel's: every property
 * and method is that of `pick(active())` at the moment it is used. Subscriptions named in
 * `events` (onChange …) are made on every panel and heard only while that panel is active; the
 * app calls what it needs when another panel becomes active.
 */
export function followActive<P, T extends object>(panels: readonly P[], active: () => P, pick: (panel: P) => T, events: readonly string[] = []): T {
  return new Proxy({} as T, {
    get(_, key) {
      if (typeof key === 'string' && events.includes(key)) {
        return (fn: (...args: unknown[]) => void) => {
          for (const panel of panels) {
            const subscribe = Reflect.get(pick(panel), key) as (listener: (...args: unknown[]) => void) => void;
            subscribe.call(pick(panel), (...args: unknown[]) => {
              if (active() === panel) fn(...args);
            });
          }
        };
      }
      const target = pick(active());
      const value: unknown = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(_, key, value) {
      return Reflect.set(pick(active()), key, value);
    },
  });
}
