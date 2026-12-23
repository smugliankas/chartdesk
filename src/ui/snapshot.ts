import { APP_FONT } from '../chart/appearance';
import { formatDateTime } from '../format';
import type { IChartApi } from 'lightweight-charts';
import type { Candle } from '../types';
import { t } from '../i18n';

export interface SnapshotInfo {
  /** "BTCUSDT · 1H · Binance" */
  title: string;
  candle: Candle | undefined;
  formatPrice: (p: number) => string;
  background: string;
  text: string;
  up: string;
  down: string;
}

const HEADER = 34;
const FONT = APP_FONT;

/**
 * The chart as an image, with a header line: symbol and timeframe, the last bar's OHLC,
 * and a small "ChartDesk" mark with the date on the right.
 */
export function renderSnapshot(chart: IChartApi, info: SnapshotInfo): HTMLCanvasElement {
  const shot = chart.takeScreenshot(true, false);
  const cssWidth = chart.chartElement().clientWidth || shot.width;
  const scale = shot.width / cssWidth;

  const out = document.createElement('canvas');
  out.width = shot.width;
  out.height = shot.height + Math.round(HEADER * scale);
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = info.background;
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(shot, 0, Math.round(HEADER * scale));

  ctx.save();
  ctx.scale(scale, scale);
  ctx.textBaseline = 'middle';
  const y = HEADER / 2 + 1;
  let x = 12;

  ctx.font = `600 13px ${FONT}`;
  ctx.fillStyle = info.text;
  ctx.fillText(info.title, x, y);
  x += ctx.measureText(info.title).width + 14;

  const right = cssWidth - 12;
  const c = info.candle;
  if (c) {
    const color = c.close >= c.open ? info.up : info.down;
    ctx.font = `12px ${FONT}`;
    for (const [label, value] of [
      ['O', c.open],
      ['H', c.high],
      ['L', c.low],
      ['C', c.close],
    ] as const) {
      const text = info.formatPrice(value);
      // A narrow chart (a split layout's): what doesn't fit is left out, never drawn over.
      if (x + ctx.measureText(`${label} ${text}`).width > right) break;
      ctx.fillStyle = info.text;
      ctx.fillText(label, x, y);
      x += ctx.measureText(label).width + 4;
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
      x += ctx.measureText(text).width + 10;
    }
  }

  // Right side: the app name and when the image was made, where there is room for them.
  const when = formatDateTime(Date.now() / 1000);
  ctx.font = `12px ${FONT}`;
  const whenWidth = ctx.measureText(when).width;
  ctx.font = `600 12px ${FONT}`;
  const markWidth = ctx.measureText('ChartDesk').width;
  ctx.textAlign = 'right';
  ctx.globalAlpha = 0.65;
  ctx.fillStyle = info.text;
  if (right - whenWidth - 10 - markWidth >= x + 6) {
    ctx.font = `12px ${FONT}`;
    ctx.fillText(when, right, y);
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText('ChartDesk', right - whenWidth - 10, y);
  } else if (right - markWidth >= x + 6) {
    ctx.fillText('ChartDesk', right, y);
  }
  ctx.restore();

  return out;
}

/** One panel's image (from renderSnapshot) and where its chart is on screen. */
export interface LayoutShot {
  image: HTMLCanvasElement;
  rect: { left: number; top: number; width: number; height: number };
}

/**
 * A split layout as one image: each panel's image (its header over its chart) where the panel
 * is, the rows moved down by the headers above them, on `gap` (the hairlines between panels).
 */
export function renderLayoutSnapshot(shots: LayoutShot[], gap: string): HTMLCanvasElement {
  const left = Math.min(...shots.map((s) => s.rect.left));
  const top = Math.min(...shots.map((s) => s.rect.top));
  const right = Math.max(...shots.map((s) => s.rect.left + s.rect.width));
  const bottom = Math.max(...shots.map((s) => s.rect.top + s.rect.height));
  const rows = [...new Set(shots.map((s) => Math.round(s.rect.top)))].sort((a, b) => a - b);
  const scale = shots[0].image.width / shots[0].rect.width;

  const out = document.createElement('canvas');
  out.width = Math.round((right - left) * scale);
  out.height = Math.round((bottom - top + HEADER * rows.length) * scale);
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = gap;
  ctx.fillRect(0, 0, out.width, out.height);
  for (const s of shots) {
    const row = rows.indexOf(Math.round(s.rect.top));
    const x = (s.rect.left - left) * scale;
    const y = (s.rect.top - top + HEADER * row) * scale;
    ctx.drawImage(s.image, Math.round(x), Math.round(y));
  }
  return out;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error(t('app.imageFailed')))), 'image/png'),
  );
}

/**
 * Copies an image to the clipboard. The blob is passed as a promise, which Safari needs
 * to keep the click's permission while the image is being made.
 */
export async function copyImage(blob: Promise<Blob>): Promise<void> {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
    throw new Error(t('app.cannotCopy'));
  }
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

/** "BTCUSDT_1H_2026-11-25_0412.png" */
export function snapshotFileName(symbol: string, tfLabel: string, now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;
  const safe = symbol.replace(/[^\w.-]+/g, '_') || 'chart';
  return `${safe}_${tfLabel}_${stamp}.png`;
}
