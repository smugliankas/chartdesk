import { TIMEFRAMES, type Timeframe } from '../types';

/**
 * Split layouts, like TradingView's: one chart, two side by side, two stacked, or four. Each tab
 * keeps its own layout (see ChartTab.layout), with the chart of every panel and which panel is
 * active (the one the top bar shows and changes).
 */
export type LayoutKind = '1' | '2v' | '2h' | '4';

export const LAYOUT_KINDS: readonly LayoutKind[] = ['1', '2v', '2h', '4'];

/** The most panels a layout has. */
export const MAX_PANELS = 4;

/** What one panel shows. */
export interface PanelChart {
  provider: string;
  symbol: string;
  timeframe: Timeframe;
}

/**
 * What the panels share (TradingView's "Sync in layout"): the crosshair (on the same time in
 * every panel), the time (scrolling one panel scrolls the others to the same time), the symbol
 * (top-down: one symbol on several timeframes) and the timeframe (SMT: several symbols on one
 * timeframe).
 */
export interface LayoutLinks {
  crosshair: boolean;
  time: boolean;
  symbol: boolean;
  interval: boolean;
}

export const DEFAULT_LINKS: LayoutLinks = { crosshair: true, time: false, symbol: false, interval: false };

/**
 * Where the splitters are: the left column's share of the width (two side by side, four) and
 * the top row's share of the height (two stacked, four).
 */
export interface LayoutSizes {
  col: number;
  row: number;
}

export const DEFAULT_SIZES: LayoutSizes = { col: 0.5, row: 0.5 };

/** No panel narrower or lower than this share of the window. */
export const MIN_SHARE = 0.15;

/** A share kept between MIN_SHARE and 1 − MIN_SHARE. */
export function clampShare(share: number): number {
  return Math.min(1 - MIN_SHARE, Math.max(MIN_SHARE, share));
}

export interface TabLayout {
  kind: LayoutKind;
  links: LayoutLinks;
  sizes: LayoutSizes;
  /** The panel the top bar shows, 0 to 3. */
  active: number;
  /**
   * The panels' charts, in order (left to right, then top to bottom). It may hold more than the
   * layout shows: going back from two panels to four brings the last two back as they were.
   */
  panels: PanelChart[];
}

export function panelCount(kind: LayoutKind): number {
  return kind === '1' ? 1 : kind === '4' ? 4 : 2;
}

/** The panels a layout shows, by their place in `panels`: the first one, two or four. */
export function shownPanels(layout: TabLayout): number[] {
  return Array.from({ length: panelCount(layout.kind) }, (_, i) => i);
}

/** Only the chart of something that has one (a tab, say). */
export function chartOf(x: PanelChart): PanelChart {
  return { provider: x.provider, symbol: x.symbol, timeframe: x.timeframe };
}

function validChart(x: unknown): x is PanelChart {
  if (!x || typeof x !== 'object') return false;
  const c = x as Record<string, unknown>;
  return typeof c.provider === 'string' && typeof c.symbol === 'string' && TIMEFRAMES.includes(c.timeframe as Timeframe);
}

/**
 * A tab's layout, from what was saved with it (or nothing: a tab from before layouts, one chart).
 * `chart` is the tab's own chart, which is always the active panel's: it wins over the saved copy.
 */
export function readLayout(saved: unknown, chart: PanelChart): TabLayout {
  const x = saved && typeof saved === 'object' ? (saved as Record<string, unknown>) : {};
  const kind = LAYOUT_KINDS.includes(x.kind as LayoutKind) ? (x.kind as LayoutKind) : '1';
  const panels = (Array.isArray(x.panels) ? x.panels.filter(validChart) : []).slice(0, MAX_PANELS).map(chartOf);
  const active = Number.isInteger(x.active) && (x.active as number) >= 0 && (x.active as number) < MAX_PANELS ? (x.active as number) : 0;
  // Every panel up to the active one and all the layout shows have a chart: missing ones copy the tab's.
  const needed = Math.max(active + 1, panelCount(kind));
  while (panels.length < needed) panels.push(chartOf(chart));
  const savedLinks = x.links && typeof x.links === 'object' ? (x.links as Record<string, unknown>) : {};
  const links = { ...DEFAULT_LINKS };
  for (const k of Object.keys(links) as (keyof LayoutLinks)[]) {
    const v = savedLinks[k];
    if (typeof v === 'boolean') links[k] = v;
  }
  const savedSizes = x.sizes && typeof x.sizes === 'object' ? (x.sizes as Record<string, unknown>) : {};
  const sizes = { ...DEFAULT_SIZES };
  for (const k of Object.keys(sizes) as (keyof LayoutSizes)[]) {
    const v = savedSizes[k];
    if (typeof v === 'number' && Number.isFinite(v)) sizes[k] = clampShare(v);
  }
  const layout = { kind, links, sizes, active, panels };
  if (!shownPanels(layout).includes(active)) layout.active = 0;
  layout.panels[layout.active] = chartOf(chart);
  return layout;
}

/**
 * Another layout. New panels show a copy of the active chart (as in TradingView); panels kept
 * from before come back as they were. When the active panel is no longer shown, the first is.
 */
export function withKind(layout: TabLayout, kind: LayoutKind): TabLayout {
  const panels = layout.panels.map(chartOf);
  const next: TabLayout = { kind, links: { ...layout.links }, sizes: { ...layout.sizes }, active: layout.active, panels };
  if (!shownPanels(next).includes(next.active)) next.active = 0;
  while (panels.length < panelCount(kind)) panels.push(chartOf(layout.panels[layout.active]));
  return next;
}

/** The layout with another chart in one panel. */
export function withChart(layout: TabLayout, index: number, chart: PanelChart): TabLayout {
  const panels = layout.panels.map((c, i) => chartOf(i === index ? chart : c));
  return { ...layout, panels };
}

/** The layout with another panel active (only one it shows). */
export function withActive(layout: TabLayout, index: number): TabLayout {
  if (index === layout.active || !shownPanels(layout).includes(index)) return layout;
  return { ...layout, active: index };
}

/** The layout with one link on or off. */
export function withLink(layout: TabLayout, link: keyof LayoutLinks, on: boolean): TabLayout {
  return { ...layout, links: { ...layout.links, [link]: on } };
}

/** The grid of a layout (CSS grid-template), with its splitters where they are. */
export function gridTemplate(kind: LayoutKind, sizes: LayoutSizes): string {
  const split = (share: number) => `minmax(0, ${round(share)}fr) minmax(0, ${round(1 - share)}fr)`;
  const whole = 'minmax(0, 1fr)';
  const rows = kind === '2h' || kind === '4' ? split(sizes.row) : whole;
  const cols = kind === '2v' || kind === '4' ? split(sizes.col) : whole;
  return `${rows} / ${cols}`;
}

const round = (n: number) => Math.round(n * 10_000) / 10_000;

/** The layout with a splitter moved (or put back in the middle). */
export function withSizes(layout: TabLayout, sizes: Partial<LayoutSizes>): TabLayout {
  const next = { ...layout.sizes, ...sizes };
  return { ...layout, sizes: { col: clampShare(next.col), row: clampShare(next.row) } };
}

/** Whether the links are the usual ones (a tab saves none then). */
export function defaultLinks(links: LayoutLinks): boolean {
  return (Object.keys(DEFAULT_LINKS) as (keyof LayoutLinks)[]).every((k) => links[k] === DEFAULT_LINKS[k]);
}

/** Whether two layouts show the same: same kind, links, panels and charts. */
export function sameLayout(a: TabLayout, b: TabLayout): boolean {
  return (
    a.kind === b.kind &&
    a.active === b.active &&
    JSON.stringify(a.links) === JSON.stringify(b.links) &&
    JSON.stringify(a.sizes) === JSON.stringify(b.sizes) &&
    JSON.stringify(a.panels) === JSON.stringify(b.panels)
  );
}
