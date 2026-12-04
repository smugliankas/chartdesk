import { TF_LABELS, TIMEFRAMES, type Timeframe } from '../types';

/**
 * The timeframe buttons in the top bar. In a narrow window they scroll sideways (a plain mouse
 * wheel does that too), with the cut edges faded and the chosen one kept in sight.
 * Returns a function that marks the chosen timeframe.
 */
export function createTimeframeBar(group: HTMLElement, onPick: (tf: Timeframe) => void): (current: Timeframe) => void {
  group.addEventListener(
    'wheel',
    (e) => {
      if (group.scrollWidth <= group.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      group.scrollLeft += e.deltaY;
    },
    { passive: false },
  );
  const syncEdges = () => {
    group.classList.toggle('more-left', group.scrollLeft > 1);
    group.classList.toggle('more-right', group.scrollLeft + group.clientWidth < group.scrollWidth - 1);
  };
  const syncOverflow = (): void => {
    const active = group.querySelector<HTMLElement>('button.active');
    if (active && group.scrollWidth > group.clientWidth) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    syncEdges();
  };
  group.addEventListener('scroll', syncEdges);
  new ResizeObserver(syncOverflow).observe(group);

  const buttons = new Map<Timeframe, HTMLButtonElement>();
  for (const tf of TIMEFRAMES) {
    const b = document.createElement('button');
    b.textContent = TF_LABELS[tf];
    b.addEventListener('click', () => onPick(tf));
    buttons.set(tf, b);
    group.append(b);
  }

  return (current) => {
    for (const [tf, b] of buttons) b.classList.toggle('active', tf === current);
    syncOverflow();
  };
}
