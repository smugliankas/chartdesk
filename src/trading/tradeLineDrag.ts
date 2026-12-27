import type { ChartController } from '../chart/ChartController';
import type { ReplayTrading, TradeLevel } from './replayTrading';

interface Options {
  /** Element that holds the chart and overlays (#chartWrap). */
  host: HTMLElement;
  /** The chart's own element (#chart). */
  chartEl: HTMLElement;
  cc: ChartController;
  trading: ReplayTrading;
  /** Whether the cursor tool is active (drawing tools take precedence). */
  isCursor: () => boolean;
}

export interface TradeLineDrag {
  /** Whether a line is being dragged, or a press at this height (chart pixels) would drag one. */
  activeAt(y: number | null): boolean;
  /** The height of the line nearest (x, y) within `reach` (chart pixels), or null: a finger pressed there drags it. */
  lineNear(x: number, y: number, reach: number): number | null;
}

const TOLERANCE = 5;

/**
 * Makes the stop, target and pending-order lines of replay trades draggable, like
 * TradingView's: point at one and drag it up or down. The trade takes the new price when the
 * line is dropped; a price it can't take puts the line back and says why, on the chart.
 */
export function attachTradeLineDrag({ host, chartEl, cc, trading, isCursor }: Options): TradeLineDrag {
  let dragging: { level: TradeLevel; price: number } | null = null;

  // Why a drop was refused: by the line, in the middle of the chart, for a few seconds.
  const note = document.createElement('div');
  note.className = 'trade-note hidden';
  host.append(note);
  let noteTimer: ReturnType<typeof setTimeout> | undefined;
  const showNote = (text: string, price: number): void => {
    const y = cc.priceToY(price);
    const chart = chartEl.getBoundingClientRect();
    const box = host.getBoundingClientRect();
    note.textContent = text;
    note.classList.remove('hidden');
    const top = chart.top - box.top + (y ?? cc.paneSize().height / 2) + 10;
    note.style.top = `${Math.round(Math.min(top, chart.top - box.top + cc.paneSize().height - 34))}px`;
    note.style.left = `${Math.round(chart.left - box.left + cc.paneSize().width / 2 - note.offsetWidth / 2)}px`;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => note.classList.add('hidden'), 4000);
  };

  const local = (e: MouseEvent) => {
    const r = chartEl.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** The line nearest this point, within a few pixels (none while the ticket waits for a picked price). */
  const hitTest = (x: number, y: number, reach = TOLERANCE): TradeLevel | null => {
    const pane = cc.paneSize();
    if (!isCursor() || host.classList.contains('ot-picking')) return null;
    if (x < 0 || x > pane.width || y < 0 || y > pane.height) return null;
    let best: TradeLevel | null = null;
    let bestDist = reach + 1;
    for (const level of trading.levels) {
      const ly = cc.priceToY(level.price);
      if (ly === null) continue;
      const d = Math.abs(ly - y);
      if (d < bestDist) {
        best = level;
        bestDist = d;
      }
    }
    return best;
  };

  // After the drawings' own hover (on the chart element), so this cursor wins over a line.
  host.addEventListener('mousemove', (e) => {
    if (dragging || !chartEl.contains(e.target as Node)) return;
    const { x, y } = local(e);
    if (hitTest(x, y)) chartEl.style.cursor = 'ns-resize';
  });

  // Capture phase on the host: runs before the drawing tools and the chart's own panning.
  host.addEventListener(
    'mousedown',
    (e) => {
      if (e.defaultPrevented || e.button !== 0 || !chartEl.contains(e.target as Node)) return;
      const { x, y } = local(e);
      const hit = hitTest(x, y);
      if (!hit) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      dragging = { level: hit, price: hit.price };
      note.classList.add('hidden');
      chartEl.style.cursor = 'ns-resize';

      const onMove = (ev: MouseEvent) => {
        if (!dragging) return;
        const raw = cc.yToPrice(local(ev).y);
        if (raw === null) return;
        // At the market's own decimals, as the Trades view shows it.
        dragging.price = Number(cc.formatPrice(raw));
        trading.setPreview({ ...dragging.level, price: dragging.price });
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        const d = dragging;
        dragging = null;
        trading.setPreview(null);
        if (!d || d.price === d.level.price) return;
        try {
          trading.moveLevel(d.level.tradeId, d.level.field, d.price);
        } catch (err) {
          showNote(err instanceof Error ? err.message : String(err), d.level.price);
        }
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    true,
  );

  return {
    activeAt: (y) => dragging !== null || (y !== null && hitTest(0, y) !== null),
    lineNear: (x, y, reach) => {
      const level = hitTest(x, y, reach);
      return level ? cc.priceToY(level.price) : null;
    },
  };
}
