/**
 * The tab strip and the top bar (#top) float over the charts as glass: the charts run up
 * underneath them. This keeps two things in step with #top's height:
 * - `--top-h` on the page, for what sits under it (the left toolbar, the right panel, the style
 *   bar) to start below it;
 * - each shown panel's inset: how much of its top the bar covers (a panel of the top row all of
 *   it, a lower one none), so its legend starts below the bar and its candles stay clear of it.
 */
export function setupGlassTop(
  top: HTMLElement,
  wrap: HTMLElement,
  panels: readonly { el: HTMLElement; setTopInset(px: number): void }[],
  /**
   * The bar the charts run under now, when not `top`: the phone shell's header (src/mobile/), or
   * null for none (the shell before it is loaded).
   */
  current: () => HTMLElement | null = () => top,
): () => void {
  let frame = 0;
  let watched: HTMLElement | null = top;
  const sync = (): void => {
    frame = 0;
    const bar = current();
    if (bar && bar !== watched) observer.observe(bar);
    watched = bar ?? watched;
    const bottom = bar && bar.offsetParent !== null ? bar.getBoundingClientRect().bottom : 0;
    document.documentElement.style.setProperty('--top-h', `${Math.round(bottom)}px`);
    for (const p of panels) {
      if (p.el.offsetParent === null) continue; // not shown
      p.setTopInset(Math.max(0, Math.round(bottom - p.el.getBoundingClientRect().top)));
    }
  };
  const soon = (): void => {
    if (!frame) frame = requestAnimationFrame(sync);
  };
  const observer = new ResizeObserver(soon);
  observer.observe(top);
  observer.observe(wrap);
  for (const p of panels) observer.observe(p.el);
  sync();
  return soon;
}
