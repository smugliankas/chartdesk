import type { ChartController } from '../chart/ChartController';
import { effectiveTextColor, readable } from '../chart/appearance';
import { saveFile } from '../desktop';
import type { DrawingManager } from '../drawings/DrawingManager';
import { IS_MAC, modifierHeld } from '../platform';
import { menuJustClosedBy, showContextMenu, type MenuEntry } from './contextMenu';
import { canvasToBlob, copyImage, renderLayoutSnapshot, renderSnapshot, snapshotFileName } from './snapshot';
import { ICONS } from './tools';
import { t } from '../i18n';

export const SNAPSHOT_DOWNLOAD_KEYS = IS_MAC ? '⌥⌘S' : 'Ctrl+Alt+S';
export const SNAPSHOT_COPY_KEYS = IS_MAC ? '⇧⌘S' : 'Ctrl+Shift+S';

/** One chart: its controller, drawings and what it shows (symbol, timeframe label, data source). */
export interface SnapshotChart {
  cc: ChartController;
  drawings: DrawingManager;
  describe: () => { symbol: string; timeframe: string; source: string };
}

interface SnapshotOptions extends SnapshotChart {
  button: HTMLButtonElement;
  /** In a split layout, every chart on screen: the image shows them all, as they are placed. */
  layout: () => SnapshotChart[];
  /** The color between the panels of a split layout. */
  gap: () => string;
  /** Says how it went on the status line. */
  report: (text: string) => void;
  /** Says what went wrong on the status line. */
  fail: (err: unknown) => void;
}

/** The camera button and its shortcuts: the chart as an image, downloaded or copied. */
/** Returns the menu's entries (download, copy), for the phone shell's More. */
export function setupSnapshot({ button, cc, drawings, describe, layout, gap, report, fail }: SnapshotOptions): () => MenuEntry[] {
  const make = (): HTMLCanvasElement => {
    const charts = layout();
    if (charts.length < 2) return shoot({ cc, drawings, describe });
    return renderLayoutSnapshot(
      charts.map((c) => ({ image: shoot(c), rect: c.cc.chart.chartElement().getBoundingClientRect() })),
      gap(),
    );
  };
  const shoot = ({ cc, drawings, describe }: SnapshotChart): HTMLCanvasElement => {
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

  const entries = (): MenuEntry[] => [
    { label: t('app.downloadImage'), shortcut: SNAPSHOT_DOWNLOAD_KEYS, disabled: cc.barCount === 0, action: () => void download() },
    { label: t('app.copyImage'), shortcut: SNAPSHOT_COPY_KEYS, disabled: cc.barCount === 0, action: () => void copy() },
  ];
  button.innerHTML = ICONS.camera;
  button.addEventListener('click', () => {
    if (menuJustClosedBy(button)) return; // a second click closes the menu
    const r = button.getBoundingClientRect();
    showContextMenu(r.left, r.bottom + 4, entries(), undefined, { opener: button });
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
  return entries;
}
