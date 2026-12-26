import { APP_FONT, VOLUME_ALPHA, contrastText, effectiveTextColor, withAlpha, type Appearance } from '../chart/appearance';

/**
 * A small picture of the chart in Settings, drawn from the appearance being edited: candles
 * (bodies, borders, wicks), the background, the grid, the scales' text in its color and size,
 * volume, the last price with its countdown. Every change in Settings redraws it at once, so a
 * color is seen on a chart before the dialog is closed. `line` draws the line chart type instead
 * (its color is picked in the same page).
 *
 * The bars are made up (a fixed walk), the same every time.
 */

export interface PreviewBar {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** `n` made-up bars, the same on every call: a gentle walk up with a pullback, around 93,000. */
export function previewBars(n: number): PreviewBar[] {
  const bars: PreviewBar[] = [];
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let close = 92_400;
  for (let i = 0; i < n; i++) {
    const open = close;
    // Up for the first two thirds, a pullback, then up again at the end.
    const drift = i < n * 0.6 ? 70 : i < n * 0.8 ? -110 : 120;
    close = open + drift + (rand() - 0.5) * 420;
    const high = Math.max(open, close) + rand() * 160;
    const low = Math.min(open, close) - rand() * 160;
    bars.push({ open, high, low, close, volume: 400 + rand() * 900 + (Math.abs(close - open) > 200 ? 500 : 0) });
  }
  return bars;
}

/** About `count` round prices between `lo` and `hi` (steps of 1, 2, 2.5 or 5 times a power of ten). */
export function niceTicks(lo: number, hi: number, count: number): number[] {
  if (!(hi > lo) || count < 1) return [];
  const raw = (hi - lo) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? 10 * power;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) ticks.push(Number(v.toFixed(6)));
  return ticks;
}

const BARS = previewBars(26);
/** Empty bars' room after the last one, as the chart's right offset. */
const RIGHT_OFFSET = 3;

export type PreviewMode = 'candles' | 'line';

export interface SettingsPreview {
  readonly el: HTMLElement;
  /** Draws it again from the appearance (call after every change). */
  draw(): void;
  /** Candles, or the line chart type while its color is being picked. */
  setMode(mode: PreviewMode): void;
}

export function createSettingsPreview(get: () => Appearance, label: string): SettingsPreview {
  const el = document.createElement('div');
  el.className = 'settings-preview';
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  const canvas = document.createElement('canvas');
  el.append(canvas);
  let mode: PreviewMode = 'candles';
  let frame = 0;

  const draw = (): void => {
    frame = 0;
    const width = el.clientWidth;
    const height = el.clientHeight;
    if (width <= 0 || height <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint(ctx, width, height, get(), mode, dpr);
  };
  const schedule = (): void => {
    if (!frame) frame = requestAnimationFrame(draw);
  };
  new ResizeObserver(schedule).observe(el);

  return {
    el,
    draw,
    setMode(m) {
      if (m === mode) return;
      mode = m;
      draw();
    },
  };
}

function paint(ctx: CanvasRenderingContext2D, width: number, height: number, a: Appearance, mode: PreviewMode, dpr: number): void {
  const text = effectiveTextColor(a);
  const font = `${a.fontSize}px ${APP_FONT}`;
  ctx.font = font;
  const scaleWidth = Math.ceil(ctx.measureText('00000.00').width) + 18;
  const timeHeight = a.fontSize + 14;
  const plotWidth = width - scaleWidth;
  const plotHeight = height - timeHeight;
  // Sharp 1-px lines: on the device's pixel grid.
  const crisp = (v: number) => (Math.round(v * dpr) + 0.5) / dpr;

  ctx.fillStyle = a.background;
  ctx.fillRect(0, 0, width, height);

  let lo = Infinity;
  let hi = -Infinity;
  for (const b of BARS) {
    lo = Math.min(lo, b.low);
    hi = Math.max(hi, b.high);
  }
  // The chart's own margins: 20% at the top, 10% at the bottom (more under volume).
  const top = plotHeight * 0.2;
  const bottom = plotHeight * (a.showVolume ? 0.22 : 0.1);
  const y = (p: number) => top + ((hi - p) / (hi - lo)) * (plotHeight - top - bottom);
  const spacing = plotWidth / (BARS.length + RIGHT_OFFSET);
  const x = (i: number) => (i + 0.5) * spacing;

  // Grid: a line at each round price, and one every 8 bars.
  const ticks = niceTicks(lo - (hi - lo) * 0.3, hi + (hi - lo) * 0.3, 5).filter((p) => y(p) > 4 && y(p) < plotHeight - 4);
  ctx.lineWidth = 1 / dpr;
  ctx.strokeStyle = a.gridColor;
  ctx.beginPath();
  if (a.gridHorz) {
    for (const p of ticks) {
      ctx.moveTo(0, crisp(y(p)));
      ctx.lineTo(plotWidth, crisp(y(p)));
    }
  }
  const dayStarts = BARS.map((_, i) => i).filter((i) => i % 8 === 4);
  if (a.gridVert) {
    for (const i of dayStarts) {
      ctx.moveTo(crisp(x(i)), 0);
      ctx.lineTo(crisp(x(i)), plotHeight);
    }
  }
  ctx.stroke();

  if (a.showVolume) {
    let most = 0;
    for (const b of BARS) most = Math.max(most, b.volume);
    const room = plotHeight * 0.15;
    const w = Math.max(1, Math.round(spacing * 0.8));
    BARS.forEach((b, i) => {
      ctx.fillStyle = withAlpha(b.close >= b.open ? a.upColor : a.downColor, VOLUME_ALPHA);
      const h = (b.volume / most) * room;
      ctx.fillRect(Math.round(x(i) - w / 2), plotHeight - h, w, h);
    });
  }

  if (mode === 'line') {
    ctx.strokeStyle = a.lineColor;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    BARS.forEach((b, i) => (i ? ctx.lineTo(x(i), y(b.close)) : ctx.moveTo(x(i), y(b.close))));
    ctx.stroke();
  } else {
    const body = Math.max(1, Math.round(spacing * 0.68));
    BARS.forEach((b, i) => {
      const up = b.close >= b.open;
      const cx = crisp(x(i));
      if (a.wicks) {
        ctx.strokeStyle = up ? a.wickUpColor : a.wickDownColor;
        ctx.lineWidth = 1 / dpr;
        ctx.beginPath();
        ctx.moveTo(cx, y(b.high));
        ctx.lineTo(cx, y(b.low));
        ctx.stroke();
      }
      const left = Math.round(x(i) - body / 2);
      const t = Math.round(y(Math.max(b.open, b.close)));
      const h = Math.max(1, Math.round(y(Math.min(b.open, b.close))) - t);
      ctx.fillStyle = up ? a.upColor : a.downColor;
      ctx.fillRect(left, t, body, h);
      if (a.borders && body > 2) {
        ctx.strokeStyle = up ? a.borderUpColor : a.borderDownColor;
        ctx.lineWidth = 1;
        ctx.strokeRect(left + 0.5, t + 0.5, body - 1, Math.max(0, h - 1));
      }
    });
  }

  const last = BARS[BARS.length - 1];
  const lastColor = mode === 'line' ? a.lineColor : last.close >= last.open ? a.upColor : a.downColor;
  // The last price's dotted line across the chart.
  ctx.strokeStyle = lastColor;
  ctx.lineWidth = 1;
  ctx.setLineDash([1, 2]);
  ctx.beginPath();
  ctx.moveTo(0, crisp(y(last.close)));
  ctx.lineTo(plotWidth, crisp(y(last.close)));
  ctx.stroke();
  ctx.setLineDash([]);

  // The price scale's numbers, and the time scale's.
  ctx.font = font;
  ctx.fillStyle = text;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  // Not under the last price's label (the chart leaves those out too).
  const near = (a.fontSize + 3) * (a.countdown ? 1.6 : 1) + 4;
  for (const p of ticks) if (Math.abs(y(p) - y(last.close)) > near) ctx.fillText(p.toFixed(2), plotWidth + 9, y(p));
  ctx.textAlign = 'center';
  dayStarts.forEach((i, k) => ctx.fillText(String(21 + k), x(i), plotHeight + timeHeight / 2));

  // The last price's label, with the countdown under it.
  const lines = a.countdown ? [last.close.toFixed(2), '42:17'] : [last.close.toFixed(2)];
  const lineHeight = a.fontSize + 3;
  const boxHeight = lines.length * lineHeight + 6;
  const boxTop = Math.min(plotHeight - boxHeight, Math.max(0, y(last.close) - (a.countdown ? lineHeight / 2 + 3 : boxHeight / 2)));
  ctx.fillStyle = lastColor;
  ctx.fillRect(plotWidth, boxTop, scaleWidth, boxHeight);
  ctx.fillStyle = contrastText(lastColor);
  ctx.textAlign = 'left';
  lines.forEach((line, k) => ctx.fillText(line, plotWidth + 9, boxTop + 3 + lineHeight * (k + 0.5)));

  // The legend: the symbol in the text color, the last bar's prices in its color.
  const legendSize = Math.max(11, a.fontSize);
  ctx.font = `600 ${legendSize}px ${APP_FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = text;
  const name = 'BTCUSDT · 1H';
  ctx.fillText(name, 10, 14);
  let lx = 10 + ctx.measureText(name).width + 8;
  ctx.font = `${legendSize}px ${APP_FONT}`;
  for (const [k, v] of [['O', last.open], ['H', last.high], ['L', last.low], ['C', last.close]] as const) {
    if (lx > plotWidth - 40) break;
    ctx.fillStyle = text;
    ctx.fillText(k, lx, 14);
    lx += ctx.measureText(k).width + 3;
    ctx.fillStyle = lastColor;
    const value = v.toFixed(2);
    ctx.fillText(value, lx, 14);
    lx += ctx.measureText(value).width + 7;
  }
}

