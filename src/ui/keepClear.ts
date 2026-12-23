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
