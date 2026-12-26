import {
  customSeriesDefaultOptions,
  type CustomData,
  type CustomSeriesOptions,
  type CustomSeriesWhitespaceData,
  type ICustomSeriesPaneRenderer,
  type ICustomSeriesPaneView,
  type PaneRendererCustomData,
  type PriceToCoordinateConverter,
  type Time,
} from 'lightweight-charts';

/**
 * Heikin Ashi bars drawn as candles, as a custom series. A plain candlestick series would do the
 * drawing, but the chart would then read its HA prices: the last-price label and line would
 * show the HA close. Here the drawn bar is HA, and the only price the chart reads
 * (priceValueBuilder) is the real close, so the price scale stays on real prices like
 * everything else (maintainer, 2026-12-26). The magnet is ours (ChartController.snapCrosshair)
 * and snaps to the real bar. The drawing
 * follows lightweight-charts 5.3.0's own candles (PaneRendererCandlesticks) so HA candles look
 * exactly like candles: keep it in step when the library is updated.
 */
export interface HeikinAshiData extends CustomData<Time> {
  open: number;
  high: number;
  low: number;
  close: number;
  /** The real bar's close: what the chart reads. */
  real: number;
}

export interface HeikinAshiOptions extends CustomSeriesOptions {
  upColor: string;
  downColor: string;
  borderVisible: boolean;
  borderUpColor: string;
  borderDownColor: string;
  wickVisible: boolean;
  wickUpColor: string;
  wickDownColor: string;
}

type Target = Parameters<ICustomSeriesPaneRenderer['draw']>[0];

export class HeikinAshiSeries implements ICustomSeriesPaneView<Time, HeikinAshiData, HeikinAshiOptions> {
  private data: PaneRendererCustomData<Time, HeikinAshiData> | null = null;
  private options: HeikinAshiOptions = this.defaultOptions();

  renderer(): ICustomSeriesPaneRenderer {
    return { draw: (target, priceToY) => this.draw(target, priceToY) };
  }

  update(data: PaneRendererCustomData<Time, HeikinAshiData>, options: HeikinAshiOptions): void {
    this.data = data;
    this.options = options;
  }

  priceValueBuilder(row: HeikinAshiData): number[] {
    return [row.real];
  }

  isWhitespace(row: HeikinAshiData | CustomSeriesWhitespaceData<Time>): row is CustomSeriesWhitespaceData<Time> {
    return (row as Partial<HeikinAshiData>).close === undefined;
  }

  defaultOptions(): HeikinAshiOptions {
    return {
      ...customSeriesDefaultOptions,
      upColor: '#26a69a',
      downColor: '#ef5350',
      borderVisible: true,
      borderUpColor: '#26a69a',
      borderDownColor: '#ef5350',
      wickVisible: true,
      wickUpColor: '#26a69a',
      wickDownColor: '#ef5350',
    };
  }

  private draw(target: Target, priceToY: PriceToCoordinateConverter): void {
    const data = this.data;
    const range = data?.visibleRange;
    if (!data || !range || data.bars.length === 0) return;
    const o = this.options;
    target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio: hpr, verticalPixelRatio: vpr }) => {
      const spacing = data.barSpacing * data.conflationFactor;
      let barWidth = optimalCandlestickWidth(spacing, hpr);
      // Odd or even like the crosshair's line, so it sits in the middle of a candle.
      if (barWidth >= 2 && Math.floor(hpr) % 2 !== barWidth % 2) barWidth--;
      const bars: Bar[] = [];
      for (let i = range.from; i < range.to; i++) {
        const b = data.bars[i];
        const d = b?.originalData;
        if (!d || d.close === undefined) continue;
        const up = d.close >= d.open;
        bars.push({
          x: b.x,
          openY: priceToY(d.open) ?? 0,
          closeY: priceToY(d.close) ?? 0,
          highY: priceToY(d.high) ?? 0,
          lowY: priceToY(d.low) ?? 0,
          body: up ? o.upColor : o.downColor,
          border: up ? o.borderUpColor : o.borderDownColor,
          wick: up ? o.wickUpColor : o.wickDownColor,
        });
      }

      if (o.wickVisible) {
        let wickWidth = Math.min(Math.floor(hpr), Math.floor(spacing * hpr));
        wickWidth = Math.max(Math.floor(hpr), Math.min(wickWidth, barWidth));
        const offset = Math.floor(wickWidth * 0.5);
        let prevEdge: number | null = null;
        for (const bar of bars) {
          ctx.fillStyle = bar.wick;
          const top = Math.round(Math.min(bar.openY, bar.closeY) * vpr);
          const bottom = Math.round(Math.max(bar.openY, bar.closeY) * vpr);
          const high = Math.round(bar.highY * vpr);
          const low = Math.round(bar.lowY * vpr);
          let left = Math.round(hpr * bar.x) - offset;
          const right = left + wickWidth - 1;
          if (prevEdge !== null) left = Math.min(Math.max(prevEdge + 1, left), right);
          const width = right - left + 1;
          ctx.fillRect(left, high, width, top - high);
          ctx.fillRect(left, bottom + 1, width, low - bottom);
          prevEdge = right;
        }
      }

      const borderWidth = borderWidthFor(barWidth, hpr);
      if (o.borderVisible) {
        let prevEdge: number | null = null;
        for (const bar of bars) {
          ctx.fillStyle = bar.border;
          let left = Math.round(bar.x * hpr) - Math.floor(barWidth * 0.5);
          const right = left + barWidth - 1;
          const top = Math.round(Math.min(bar.openY, bar.closeY) * vpr);
          const bottom = Math.round(Math.max(bar.openY, bar.closeY) * vpr);
          if (prevEdge !== null) left = Math.min(Math.max(prevEdge + 1, left), right);
          if (spacing * hpr > 2 * borderWidth) fillRectInnerBorder(ctx, left, top, right - left + 1, bottom - top + 1, borderWidth);
          else ctx.fillRect(left, top, right - left + 1, bottom - top + 1);
          prevEdge = right;
        }
      }

      if (!o.borderVisible || barWidth > borderWidth * 2) {
        for (const bar of bars) {
          let top = Math.round(Math.min(bar.openY, bar.closeY) * vpr);
          let bottom = Math.round(Math.max(bar.openY, bar.closeY) * vpr);
          let left = Math.round(bar.x * hpr) - Math.floor(barWidth * 0.5);
          let right = left + barWidth - 1;
          ctx.fillStyle = bar.body;
          if (o.borderVisible) {
            left += borderWidth;
            top += borderWidth;
            right -= borderWidth;
            bottom -= borderWidth;
          }
          if (top > bottom) continue;
          ctx.fillRect(left, top, right - left + 1, bottom - top + 1);
        }
      }
    });
  }
}

interface Bar {
  x: number;
  openY: number;
  closeY: number;
  highY: number;
  lowY: number;
  body: string;
  border: string;
  wick: string;
}

/** The library's candle width for a bar spacing (in bitmap pixels). */
function optimalCandlestickWidth(barSpacing: number, pixelRatio: number): number {
  if (barSpacing >= 2.5 && barSpacing <= 4) return Math.floor(3 * pixelRatio);
  const coeff = 1 - (0.2 * Math.atan(Math.max(4, barSpacing) - 4)) / (Math.PI * 0.5);
  const res = Math.floor(barSpacing * coeff * pixelRatio);
  return Math.max(Math.floor(pixelRatio), Math.min(res, Math.floor(barSpacing * pixelRatio)));
}

function borderWidthFor(barWidth: number, pixelRatio: number): number {
  let width = Math.floor(pixelRatio);
  if (barWidth <= 2 * width) width = Math.floor((barWidth - 1) * 0.5);
  const res = Math.max(Math.floor(pixelRatio), width);
  return barWidth <= res * 2 ? Math.max(Math.floor(pixelRatio), Math.floor(pixelRatio)) : res;
}

function fillRectInnerBorder(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, border: number): void {
  ctx.fillRect(x + border, y, width - border * 2, border);
  ctx.fillRect(x + border, y + height - border, width - border * 2, border);
  ctx.fillRect(x, y, border, height);
  ctx.fillRect(x + width - border, y, border, height);
}
