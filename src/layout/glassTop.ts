/**
 * The tab strip and the top bar (#top) float over the charts as glass: the charts run up
 * underneath them. This keeps two things in step with #top's height:
 * - `--top-h` on the page, for what sits under it (the left toolbar, the right panel, the style
 *   bar) to start below it;
 * - each shown panel's inset: how much of its top the bar covers (a panel of the top row all of
 *   it, a lower one none), so its legend starts below the bar and its candles stay clear of it.
 */
export function setupGlassTop(top: HTMLElement, wrap: HTMLElement, panels: readonly { el: HTMLElement; setTopInset(px: number): void }[]): () => void {
  let frame = 0;
  const sync = (): void => {
    frame = 0;
    const bottom = top.getBoundingClientRect().bottom;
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
