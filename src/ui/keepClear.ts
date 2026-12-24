/**
 * The style bar and the replay hint open at the top middle of the chart; where the legend (and
 * the indicator rows under it) reaches that far, they move down below it rather than cover the
 * prices. A bar the user moved stays where it was put.
 *
 * Returns a function to call when the legend may have grown (an indicator added, say).
 */
export function keepBarsClearOfLegend(wrap: HTMLElement, legend: () => HTMLElement, bars: (HTMLElement | null)[]): () => void {
  const keepClear = (el: HTMLElement | null): void => {
    if (!el || el.classList.contains('hidden') || el.classList.contains('moved')) return;
    el.style.top = '';
    const box = wrap.getBoundingClientRect();
    let right = -Infinity;
    let bottom = -Infinity;
    // The active chart panel's legend and indicator rows (`legend` gives its legend).
    const panel = legend();
    const host = panel.parentElement ?? wrap;
    for (const b of [panel, ...host.querySelectorAll<HTMLElement>('.indicator-legend:not(.in-pane) > *')]) {
      const r = b.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      right = Math.max(right, r.right);
      bottom = Math.max(bottom, r.bottom);
    }
    const r = el.getBoundingClientRect();
    if (r.left < right + 8 && r.top < bottom + 4) el.style.top = `${Math.round(bottom - box.top + 6)}px`;
  };
  const all = () => bars.forEach(keepClear);
  // When a bar shows (its class changes) or the room changes.
  const observer = new MutationObserver(all);
  for (const el of bars) if (el) observer.observe(el, { attributes: true, attributeFilter: ['class'] });
  new ResizeObserver(all).observe(wrap);
  return all;
}

/**
 * The favorites bar opens half way down the charts' left edge: in stacked layouts that is where
 * the lower charts' legends begin. It moves down below any shown panel's legend (or indicator
 * rows) it would cover, whichever panel is active, so it stays put while panels are clicked.
 * A bar the user moved stays where it was put.
 */
export function keepBarClearOfLegends(wrap: HTMLElement, bar: HTMLElement, legends: readonly HTMLElement[]): () => void {
  const keepClear = (): void => {
    if (bar.classList.contains('hidden') || bar.classList.contains('moved')) return;
    bar.style.top = '';
    const box = wrap.getBoundingClientRect();
    const items = [...wrap.querySelectorAll<HTMLElement>('.chart-panel:not(.hidden):not(.behind) :is(.legend, .indicator-legend:not(.in-pane) > *)')]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.width > 0 && r.height > 0)
      .sort((a, b) => a.top - b.top);
    const r = bar.getBoundingClientRect();
    // Its top in CSS less where it shows (centered by translateY(-50%)).
    const shift = r.top - box.top - (parseFloat(getComputedStyle(bar).top) || 0);
    let moved = 0;
    for (const it of items) {
      const top = r.top + moved;
      const bottom = r.bottom + moved;
      if (r.left < it.right + 8 && r.right > it.left - 8 && top < it.bottom + 4 && bottom > it.top - 4) moved = it.bottom + 6 - r.top;
    }
    if (moved) bar.style.top = `${Math.round(r.top + moved - box.top - shift)}px`;
  };
  new MutationObserver(keepClear).observe(bar, { attributes: true, attributeFilter: ['class'] });
  new ResizeObserver(keepClear).observe(wrap);
  // A legend fills in once its chart has loaded. Only a change of height matters: its width
  // follows the prices under the mouse.
  const heights = new WeakMap<Element, number>();
  const legendSizes = new ResizeObserver((entries) => {
    let taller = false;
    for (const e of entries) {
      if (heights.get(e.target) !== e.contentRect.height) taller = true;
      heights.set(e.target, e.contentRect.height);
    }
    if (taller) keepClear();
  });
  for (const el of legends) legendSizes.observe(el);
  return keepClear;
}
