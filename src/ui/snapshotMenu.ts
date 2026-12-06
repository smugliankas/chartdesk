import type { ChartController } from '../chart/ChartController';
import { effectiveTextColor, readable } from '../chart/appearance';
import { saveFile } from '../desktop';
import type { DrawingManager } from '../drawings/DrawingManager';
import { IS_MAC, modifierHeld } from '../platform';
import { menuJustClosedBy, showContextMenu } from './contextMenu';
import { canvasToBlob, copyImage, renderSnapshot, snapshotFileName } from './snapshot';
import { ICONS } from './tools';
import { t } from '../i18n';

export const SNAPSHOT_DOWNLOAD_KEYS = IS_MAC ? '⌥⌘S' : 'Ctrl+Alt+S';
export const SNAPSHOT_COPY_KEYS = IS_MAC ? '⇧⌘S' : 'Ctrl+Shift+S';

interface SnapshotOptions {
  button: HTMLButtonElement;
  cc: ChartController;
  drawings: DrawingManager;
  /** What the chart shows: symbol, timeframe label and data source, for the title and file name. */
  describe: () => { symbol: string; timeframe: string; source: string };
  /** Says how it went on the status line. */
  report: (text: string) => void;
  /** Says what went wrong on the status line. */
  fail: (err: unknown) => void;
}

/** The camera button and its shortcuts: the chart as an image, downloaded or copied. */
export function setupSnapshot({ button, cc, drawings, describe, report, fail }: SnapshotOptions): void {
  const make = (): HTMLCanvasElement => {
    const a = cc.appearance;
    const text = effectiveTextColor(a);
    const { symbol, timeframe, source } = describe();
    return drawings.whileUnselected(() =>
      renderSnapshot(cc.chart, {
        title: `${symbol} · ${timeframe} · ${source}`,
        candle: cc.lastCandle,
        formatPrice: (p) => cc.formatPrice(p),
        background: a.background,
        text,
        up: readable(a.upColor, a.background, text),
        down: readable(a.downColor, a.background, text),
      }),
    );
  };
  const download = async (): Promise<void> => {
    if (cc.barCount === 0) return;
    try {
      const { symbol, timeframe } = describe();
      if (await saveFile(await canvasToBlob(make()), snapshotFileName(symbol, timeframe))) report(t('app.imageSaved'));
    } catch (err) {
      fail(err);
    }
  };

  const copy = async (): Promise<void> => {
    if (cc.barCount === 0) return;
    try {
      await copyImage(canvasToBlob(make()));
      report(t('app.imageCopied'));
    } catch (err) {
      fail(err);
    }
  };

  button.innerHTML = ICONS.camera;
  button.addEventListener('click', () => {
    if (menuJustClosedBy(button)) return; // a second click closes the menu
    const r = button.getBoundingClientRect();
    showContextMenu(r.left, r.bottom + 4, [
      { label: t('app.downloadImage'), shortcut: SNAPSHOT_DOWNLOAD_KEYS, disabled: cc.barCount === 0, action: () => void download() },
      { label: t('app.copyImage'), shortcut: SNAPSHOT_COPY_KEYS, disabled: cc.barCount === 0, action: () => void copy() },
    ], undefined, { opener: button });
  });

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyS' || !modifierHeld(e)) return;
    if (e.altKey && !e.shiftKey) {
      e.preventDefault();
      void download();
    } else if (e.shiftKey && !e.altKey) {
      e.preventDefault();
      void copy();
    }
  });
}
