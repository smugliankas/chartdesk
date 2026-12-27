import type { AlertManager } from '../alerts/AlertManager';
import type { ChartController } from '../chart/ChartController';
import type { ChartType } from '../chart/chartType';
import type { DrawingManager } from '../drawings/DrawingManager';
import type { Replay } from '../replay';
import type { Timeframe } from '../types';
import type { MenuEntry } from '../ui/contextMenu';

/** The active chart, as the phone shell's header shows it. */
export interface ShellChart {
  providerId: string;
  symbol: string;
  timeframe: Timeframe;
  chartType: ChartType;
  /** Whether a symbol can be searched for on this source (not for CSV files or a source signed out). */
  canSearch: boolean;
}

/** A view of the app shown in one of the shell's sheets for a while, then put back. */
export interface Lent {
  element: HTMLElement;
  done(): void;
}

/** A view the shell shows in a sheet: the watchlist, the drawings list, the replay's trades, the alerts. */
export type LentView = 'watchlist' | 'drawings' | 'trades' | 'alerts';

/**
 * What the phone and tablet shell needs of the app (src/main.ts puts it together): the active
 * chart, its drawings, the alerts and the replay, and the app's own views and actions. The
 * shell draws its own header, tab bar, tool tray and sheets around them, never the desktop's.
 */
export interface MobileHost {
  chart(): ShellChart;
  /** The active chart panel's chart and drawings (they follow the active panel). */
  cc: ChartController;
  drawings: DrawingManager;
  alerts: AlertManager;
  replay: Replay;
  /** The status line's element: the shell shows it under its header. */
  statusEl: HTMLElement;
  /** Called after the active chart changed, or what it shows (symbol, timeframe, type, tabs, layout, replay). */
  onChange(fn: () => void): void;
  pickTimeframe(tf: Timeframe): void;
  setChartType(type: ChartType): void;
  openSymbolSearch(): void;
  openIndicators(): void;
  /** Starts picking a replay's first bar (or says why it can't), or stops picking. */
  toggleReplay(): void;
  lend(view: LentView): Lent;
  /** More's entries: the tabs, the data source, the scale, the layout, the image, settings… */
  moreEntries(): MenuEntry[];
}
