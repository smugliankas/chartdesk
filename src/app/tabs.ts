import { TIMEFRAMES, type Timeframe } from '../types';

/**
 * Chart tabs, like TradingView's: each one a source, symbol and timeframe. One chart shows the
 * active tab; picking another loads its chart (drawings are kept per symbol, so they come along).
 * The list is saved and comes back when the app opens again.
 */
export interface ChartTab {
  id: string;
  provider: string;
  symbol: string;
  timeframe: Timeframe;
}

export interface TabsState {
  tabs: ChartTab[];
  /** The id of the tab on the chart. */
  active: string;
}

const STORAGE_KEY = 'chartdesk:tabs';

export function newTabId(): string {
  return `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function validTab(t: unknown): t is ChartTab {
  if (!t || typeof t !== 'object') return false;
  const x = t as Record<string, unknown>;
  return typeof x.id === 'string' && typeof x.provider === 'string' && typeof x.symbol === 'string' && TIMEFRAMES.includes(x.timeframe as Timeframe);
}

/**
 * The saved tabs, or one tab with `first` (the chart as it was before tabs existed). Damaged
 * entries are left out; an active id that is gone falls back to the first tab.
 */
export function loadTabs(first: Omit<ChartTab, 'id'>, storage: Storage = localStorage): TabsState {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) ?? 'null') as Partial<TabsState> | null;
    const tabs = Array.isArray(saved?.tabs) ? saved.tabs.filter(validTab) : [];
    if (tabs.length > 0) {
      const active = tabs.some((t) => t.id === saved!.active) ? saved!.active! : tabs[0].id;
      return { tabs, active };
    }
  } catch {
    /* damaged: start again */
  }
  const tab = { id: newTabId(), ...first };
  return { tabs: [tab], active: tab.id };
}

export function saveTabs(state: TabsState, storage: Storage = localStorage): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage full or unavailable: the tabs stay for this session */
  }
}

export function activeTab(state: TabsState): ChartTab {
  return state.tabs.find((t) => t.id === state.active) ?? state.tabs[0];
}

/** A new tab with the same chart as `from`, right after it, made active. */
export function addTab(state: TabsState, from: ChartTab): TabsState {
  const tab = { ...from, id: newTabId() };
  const i = state.tabs.findIndex((t) => t.id === from.id);
  const tabs = [...state.tabs];
  tabs.splice(i < 0 ? tabs.length : i + 1, 0, tab);
  return { tabs, active: tab.id };
}

/**
 * Closes a tab. The last one stays (there is always a chart). Closing the active tab makes
 * the one to its right active, or the one to its left at the end of the row.
 */
export function closeTab(state: TabsState, id: string): TabsState {
  if (state.tabs.length <= 1) return state;
  const i = state.tabs.findIndex((t) => t.id === id);
  if (i < 0) return state;
  const tabs = state.tabs.filter((t) => t.id !== id);
  const active = state.active === id ? tabs[Math.min(i, tabs.length - 1)].id : state.active;
  return { tabs, active };
}

/** Moves a tab to another place in the row. */
export function moveTab(state: TabsState, id: string, toIndex: number): TabsState {
  const from = state.tabs.findIndex((t) => t.id === id);
  if (from < 0) return state;
  const tabs = [...state.tabs];
  const [tab] = tabs.splice(from, 1);
  tabs.splice(Math.max(0, Math.min(toIndex, tabs.length)), 0, tab);
  return { ...state, tabs };
}

/** The active tab now showing this chart (after a symbol, source or timeframe change). */
export function updateActive(state: TabsState, chart: Omit<ChartTab, 'id'>): TabsState {
  return { ...state, tabs: state.tabs.map((t) => (t.id === state.active ? { ...t, ...chart } : t)) };
}
