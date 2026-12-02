import type { Source } from './math';

export type IndicatorKind = 'sma' | 'ema' | 'bb' | 'vwap' | 'rsi';

/** One indicator on the chart, as the user set it up. Kept for every symbol, like TradingView's layout. */
export interface IndicatorConfig {
  id: string;
  kind: IndicatorKind;
  /** Bars it looks back over (not used by VWAP). */
  length: number;
  source: Source;
  /** Bollinger Bands: standard deviations from the middle line. */
  mult: number;
  color: string;
  width: number;
  hidden?: boolean;
}

export interface IndicatorInfo {
  name: string;
  /** Short name in the legend. */
  short: string;
  description: string;
  /** Drawn over the candles, or in its own pane below them. */
  pane: 'main' | 'own';
  /** Lengths to start with: the first indicator of this kind gets the first one, the next the second… */
  lengths: number[];
  /** Which settings it has. */
  fields: ('length' | 'source' | 'mult')[];
}

export const INDICATORS: Record<IndicatorKind, IndicatorInfo> = {
  sma: {
    name: 'Moving Average',
    short: 'MA',
    description: 'The average price over the last bars.',
    pane: 'main',
    lengths: [20, 50, 100, 200],
    fields: ['length', 'source'],
  },
  ema: {
    name: 'Exponential Moving Average',
    short: 'EMA',
    description: 'A moving average that weighs recent bars more, so it turns sooner.',
    pane: 'main',
    lengths: [20, 50, 100, 200],
    fields: ['length', 'source'],
  },
  bb: {
    name: 'Bollinger Bands',
    short: 'BB',
    description: 'A moving average with bands two standard deviations above and below it.',
    pane: 'main',
    lengths: [20],
    fields: ['length', 'source', 'mult'],
  },
  vwap: {
    name: 'VWAP',
    short: 'VWAP',
    description: 'The average price weighted by volume, starting over each day.',
    pane: 'main',
    lengths: [1],
    fields: ['source'],
  },
  rsi: {
    name: 'Relative Strength Index',
    short: 'RSI',
    description: 'Momentum from 0 to 100, in its own pane; 70 and 30 mark the usual extremes.',
    pane: 'own',
    lengths: [14],
    fields: ['length', 'source'],
  },
};

export const INDICATOR_KINDS = Object.keys(INDICATORS) as IndicatorKind[];

/** Colors new indicators take in turn (no purple: it reads poorly on the default themes). */
export const INDICATOR_COLORS: readonly string[] = ['#f5a623', '#4f8cff', '#26c6da', '#cddc39', '#ff7043', '#ec407a', '#ef5350', '#8a8a8a'];

/** The legend's name for an indicator, e.g. "EMA 20 close", "BB 20 close 2" or "VWAP hlc3". */
export function indicatorTitle(c: IndicatorConfig): string {
  const info = INDICATORS[c.kind];
  const parts = [info.short];
  if (info.fields.includes('length')) parts.push(String(c.length));
  if (info.fields.includes('source')) parts.push(c.source);
  if (info.fields.includes('mult')) parts.push(String(c.mult));
  return parts.join(' ');
}

export function defaultSource(kind: IndicatorKind): IndicatorConfig['source'] {
  return kind === 'vwap' ? 'hlc3' : 'close';
}

/** A new indicator of this kind, with a length and color that the ones already there don't use. */
export function newIndicator(kind: IndicatorKind, existing: readonly IndicatorConfig[], id: string): IndicatorConfig {
  const info = INDICATORS[kind];
  const sameKind = existing.filter((c) => c.kind === kind);
  const taken = (l: number) => sameKind.some((c) => c.length === l);
  // The usual lengths first, then other common ones, then the next free one after the longest.
  const length =
    [...info.lengths, ...MORE_LENGTHS].find((l) => !taken(l)) ?? Math.max(...sameKind.map((c) => c.length)) + 1;
  const used = new Set(existing.map((c) => c.color.toLowerCase()));
  const color = INDICATOR_COLORS.find((c) => !used.has(c)) ?? INDICATOR_COLORS[existing.length % INDICATOR_COLORS.length];
  return { id, kind, length, source: defaultSource(kind), mult: 2, color, width: kind === 'bb' ? 1 : 2 };
}

/** Lengths traders often use, for when the usual ones of a kind are all on the chart. */
const MORE_LENGTHS = [9, 10, 21, 30, 34, 55, 89, 144, 150, 233, 300];

const STORAGE_KEY = 'chartdesk:indicators';

export function loadIndicators(storage: Storage = localStorage): IndicatorConfig[] {
  try {
    const list = JSON.parse(storage.getItem(STORAGE_KEY) ?? '[]') as IndicatorConfig[];
    return Array.isArray(list) ? list.filter((c) => c && c.kind in INDICATORS) : [];
  } catch {
    return [];
  }
}

export function saveIndicators(list: readonly IndicatorConfig[], storage: Storage = localStorage): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* storage full or unavailable: the indicators stay for this session */
  }
}
