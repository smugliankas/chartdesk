import type { ToolId } from '../drawings/model';
import type { Timeframe } from '../types';

/** What the app remembers between visits (the chart's look is kept apart, in appearance.ts). */
export interface Settings {
  provider: string;
  timeframe: Timeframe;
  symbols: Record<string, string>;
  magnet: boolean;
  drawingsHidden: boolean;
  /** Auto-fit of the price scale; off unless the person turns it on. */
  autoScale: boolean;
  /** The tool each toolbar group shows, by the group's first tool. */
  toolGroups: Partial<Record<ToolId, ToolId>>;
  /** The drawing tools starred for the favorites bar (ui/favoriteTools.ts). */
  favoriteTools: ToolId[];
  /** Whether the favorites bar shows (it never does with nothing starred). */
  favoritesBar: boolean;
}

const SETTINGS_KEY = 'chartdesk:settings';
const OLD_SETTINGS_KEY = 'chart-app:settings'; // before the project was named ChartDesk

function loadSettings(): Settings {
  const fallback: Settings = {
    provider: 'binance',
    timeframe: '1h',
    symbols: { binance: 'BTCUSDT' },
    magnet: false,
    drawingsHidden: false,
    autoScale: false,
    toolGroups: {},
    favoriteTools: [],
    favoritesBar: true,
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY) ?? localStorage.getItem(OLD_SETTINGS_KEY);
    return raw ? { ...fallback, ...(JSON.parse(raw) as Partial<Settings>) } : fallback;
  } catch {
    return fallback;
  }
}

/** The settings, read once at start. Change a field, then call saveSettings(). */
export const settings: Settings = loadSettings();

export function saveSettings(): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    localStorage.removeItem(OLD_SETTINGS_KEY);
  } catch {
    /* ignore */
  }
}
