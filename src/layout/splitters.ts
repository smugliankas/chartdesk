import { t } from '../i18n';
import { IS_MAC } from '../platform';

/** Maximizes the active chart of a split layout, and puts the layout back. */
export const MAXIMIZE_KEYS = IS_MAC ? '⌥↩' : 'Alt+Enter';
import { clampShare, DEFAULT_SIZES, type LayoutSizes, type TabLayout } from './layouts';

interface SplitterOptions {
  /** The element holding the panels (#chartWrap). */
  wrap: HTMLElement;
  layout: () => TabLayout;
  /** Whether the splitters are away (one panel maximized). */
  away: () => boolean;
  /** While dragging: the panels at these sizes, not saved yet. */
  preview: (sizes: LayoutSizes) => void;
  /** Let go (or double-clicked back to the middle): the sizes to keep. */
  commit: (sizes: LayoutSizes) => void;
}

/**
 * The splitters between the panels: one between the columns, one between the rows. Dragged, they
 * move the line between the panels; a double-click puts it back in the middle.
 */
export function setupSplitters(o: SplitterOptions): { sync: (sizes?: LayoutSizes) => void } {
  const make = (axis: 'col' | 'row'): HTMLDivElement => {
    const el = document.createElement('div');
    el.className = `splitter ${axis}`;
    el.setAttribute('role', 'separator');
    el.setAttribute('aria-orientation', axis === 'col' ? 'vertical' : 'horizontal');
    el.setAttribute('aria-label', t('app.splitter'));
    let sizes: LayoutSizes | null = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
      sizes = { ...o.layout().sizes };
    });
    el.addEventListener('pointermove', (e) => {
      if (!sizes) return;
      const r = o.wrap.getBoundingClientRect();
      const share = axis === 'col' ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
      sizes = { ...sizes, [axis]: clampShare(share) };
      o.preview(sizes);
      sync(sizes);
    });
    const end = (): void => {
      if (!sizes) return;
      el.classList.remove('dragging');
      const done = sizes;
      sizes = null;
      o.commit(done);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('dblclick', () => o.commit({ ...o.layout().sizes, [axis]: DEFAULT_SIZES[axis] }));
    o.wrap.append(el);
    return el;
  };
  const col = make('col');
  const row = make('row');

  /** Puts the splitters on the lines between the panels (or away). */
  const sync = (sizes = o.layout().sizes): void => {
    const { kind } = o.layout();
    const away = o.away();
    col.classList.toggle('hidden', away || (kind !== '2v' && kind !== '4'));
    row.classList.toggle('hidden', away || (kind !== '2h' && kind !== '4'));
    col.style.left = `${sizes.col * 100}%`;
    row.style.top = `${sizes.row * 100}%`;
  };
  return { sync };
}
