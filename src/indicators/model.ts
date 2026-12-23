import type { Source } from './math';
import { DEFAULT_LEVELS, type LevelDef, type LevelLineStyle } from './levels';
import { DEFAULT_SESSION_ZONE, DEFAULT_SESSIONS, type SessionDef } from './sessions';
import { t } from '../i18n';

export type IndicatorKind = 'ma' | 'bb' | 'vwap' | 'vp' | 'svp' | 'supertrend' | 'rsi' | 'stoch' | 'macd' | 'atr' | 'sessions' | 'killzones' | 'levels';

/** Where a session's name goes: above its box, inside at its top or bottom, or below it. */
export type SessionLabelPlace = 'above' | 'top' | 'bottom' | 'below';
export type SessionLabelAlign = 'left' | 'center' | 'right';

/** One line of the Moving Averages indicator: a simple (MA) or exponential (EMA) average. */
export interface MaLine {
  type: 'sma' | 'ema';
  length: number;
  color: string;
  /** Drawn or not: turned on and off in the settings. */
  on: boolean;
}

/** The lines a new Moving Averages indicator comes with; EMA 20, MA 20 and MA 50 are on. */
export const DEFAULT_MA_LINES: readonly MaLine[] = [
  { type: 'ema', length: 9, color: '#26c6da', on: false },
  { type: 'ema', length: 20, color: '#f5a623', on: true },
  { type: 'ema', length: 50, color: '#4f8cff', on: false },
  { type: 'sma', length: 20, color: '#cddc39', on: true },
  { type: 'sma', length: 50, color: '#ff7043', on: true },
  { type: 'sma', length: 100, color: '#ec407a', on: false },
  { type: 'sma', length: 200, color: '#b0bec5', on: false },
];

export function maLineName(l: MaLine): string {
  return `${l.type === 'ema' ? 'EMA' : 'MA'} ${l.length}`;
}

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
  /** Moving Averages: its lines. */
  lines?: MaLine[];
  /** Sessions, ICT Killzones and Session Volume Profile: their sessions, the time zone their hours are in, their names. */
  sessions?: SessionDef[];
  zone?: string;
  /** Saved before killzones became their own indicator (moved there when loading). */
  killzones?: boolean;
  showNames?: boolean;
  namePlace?: SessionLabelPlace;
  nameAlign?: SessionLabelAlign;
  nameSize?: number;
  /** Previous day/week/month high and low: the periods, their line style, and past periods too. */
  levels?: LevelDef[];
  lineStyle?: LevelLineStyle;
  history?: boolean;
  /** MACD: the slow EMA's length (`length` is the fast one) and the signal line's. */
  slow?: number;
  signal?: number;
  /** Stochastic: bars %K is averaged over (`length` is %K's own), and %D's. */
  kSmooth?: number;
  dSmooth?: number;
  /** The second line's color: MACD's signal, the Stochastic's %D, Supertrend's downtrend, the volume profile's down volume. */
  color2?: string;
  /** The volume profile's point of control line. */
  color3?: string;
  /**
   * Volume profiles (`length` is the number of rows): the value area's share of the volume, and
   * the profile's width in percent (of the chart, or of each session's width).
   */
  valueArea?: number;
  widthPct?: number;
}

/** A number setting of an indicator besides its length. */
export type NumberField = 'slow' | 'signal' | 'kSmooth' | 'dSmooth' | 'valueArea' | 'widthPct';

/** The groups the Indicators dialog lists them under. */
export const INDICATOR_GROUPS = ['Trend', 'Oscillators', 'Volatility', 'Volume', 'Sessions & levels'] as const;
export type IndicatorGroup = (typeof INDICATOR_GROUPS)[number];

/** A group's name in the UI's language ("All" too). */
export function groupName(g: IndicatorGroup | 'All'): string {
  const keys = {
    All: 'indicators.groupAll',
    Trend: 'indicators.groupTrend',
    Oscillators: 'indicators.groupOscillators',
    Volatility: 'indicators.groupVolatility',
    Volume: 'indicators.groupVolume',
    'Sessions & levels': 'indicators.groupSessions',
  } as const;
  return t(keys[g]);
}

export interface IndicatorInfo {
  name: string;
  group: IndicatorGroup;
  /** Short name in the legend. */
  short: string;
  description: string;
  /** Drawn over the candles, or in its own pane below them. */
  pane: 'main' | 'own';
  /** Lengths to start with: the first indicator of this kind gets the first one, the next the second… */
  lengths: number[];
  /** Which settings it has. */
  fields: ('length' | 'source' | 'mult' | NumberField)[];
  /** What the settings call them, where not just "Length". */
  labels?: Partial<Record<'length' | 'mult' | NumberField, string>>;
  /** In its own pane: from 0 to 100 (RSI, Stochastic), its scale showing only its guide lines. */
  percent?: boolean;
  /** In its own pane: lines across it at these values (70 and 30 for the RSI). */
  guides?: number[];
}

export const INDICATORS: Record<IndicatorKind, IndicatorInfo> = {
  ma: {
    name: t('indicators.nameMa'),
    group: 'Trend',
    short: 'MA',
    description: t('indicators.descMa'),
    pane: 'main',
    lengths: [0],
    fields: ['source'],
  },
  bb: {
    name: t('indicators.nameBb'),
    group: 'Volatility',
    short: 'BB',
    description: t('indicators.descBb'),
    pane: 'main',
    lengths: [20],
    fields: ['length', 'source', 'mult'],
  },
  vwap: {
    name: t('indicators.nameVwap'),
    group: 'Volume',
    short: 'VWAP',
    description: t('indicators.descVwap'),
    pane: 'main',
    lengths: [1],
    fields: ['source'],
  },
  vp: {
    name: t('indicators.nameVp'),
    group: 'Volume',
    short: 'VRVP',
    description: t('indicators.descVp'),
    pane: 'main',
    lengths: [24],
    fields: ['length', 'valueArea', 'widthPct'],
    labels: { length: t('indicators.rows'), valueArea: t('indicators.valueArea'), widthPct: t('indicators.widthPct') },
  },
  svp: {
    name: t('indicators.nameSvp'),
    group: 'Volume',
    short: 'SVP',
    description: t('indicators.descSvp'),
    pane: 'main',
    lengths: [24],
    fields: ['length', 'valueArea', 'widthPct'],
    labels: { length: t('indicators.rows'), valueArea: t('indicators.valueArea'), widthPct: t('indicators.widthPct') },
  },
  supertrend: {
    name: t('indicators.nameSupertrend'),
    group: 'Trend',
    short: 'Supertrend',
    description: t('indicators.descSupertrend'),
    pane: 'main',
    lengths: [10],
    fields: ['length', 'mult'],
    labels: { length: t('indicators.atrLength'), mult: t('indicators.factor') },
  },
  sessions: {
    name: t('indicators.nameSessions'),
    group: 'Sessions & levels',
    short: t('indicators.shortSessions'),
    description: t('indicators.descSessions'),
    pane: 'main',
    lengths: [0],
    fields: [],
  },
  killzones: {
    name: t('indicators.nameKillzones'),
    group: 'Sessions & levels',
    short: 'Killzones',
    description: t('indicators.descKillzones'),
    pane: 'main',
    lengths: [0],
    fields: [],
  },
  levels: {
    name: t('indicators.nameLevels'),
    group: 'Sessions & levels',
    short: 'PDH/PDL',
    description: t('indicators.descLevels'),
    pane: 'main',
    lengths: [0],
    fields: [],
  },
  rsi: {
    name: t('indicators.nameRsi'),
    group: 'Oscillators',
    short: 'RSI',
    description: t('indicators.descRsi'),
    pane: 'own',
    lengths: [14],
    fields: ['length', 'source'],
    percent: true,
    guides: [70, 50, 30],
  },
  stoch: {
    name: t('indicators.nameStoch'),
    group: 'Oscillators',
    short: 'Stoch',
    description: t('indicators.descStoch'),
    pane: 'own',
    lengths: [14],
    fields: ['length', 'kSmooth', 'dSmooth'],
    labels: { length: t('indicators.kLength'), kSmooth: t('indicators.kSmoothing'), dSmooth: t('indicators.dSmoothing') },
    percent: true,
    guides: [80, 50, 20],
  },
  macd: {
    name: t('indicators.nameMacd'),
    group: 'Oscillators',
    short: 'MACD',
    description: t('indicators.descMacd'),
    pane: 'own',
    lengths: [12],
    fields: ['length', 'slow', 'source', 'signal'],
    labels: { length: t('indicators.fastLength'), slow: t('indicators.slowLength'), signal: t('indicators.signalLength') },
    guides: [0],
  },
  atr: {
    name: t('indicators.nameAtr'),
    group: 'Volatility',
    short: 'ATR',
    description: t('indicators.descAtr'),
    pane: 'own',
    lengths: [14],
    fields: ['length'],
  },
};

export const INDICATOR_KINDS = Object.keys(INDICATORS) as IndicatorKind[];

/** Colors new indicators take in turn (no purple: it reads poorly on the default themes). */
export const INDICATOR_COLORS: readonly string[] = ['#f5a623', '#4f8cff', '#26c6da', '#cddc39', '#ff7043', '#ec407a', '#ef5350', '#8a8a8a'];

/** The legend's name for an indicator, e.g. "Moving Averages close", "BB 20 close 2" or "VWAP hlc3". */
export function indicatorTitle(c: IndicatorConfig): string {
  const info = INDICATORS[c.kind];
  const parts = [c.kind === 'ma' || c.kind === 'sessions' || c.kind === 'killzones' ? info.name : info.short];
  if (c.kind === 'levels') return levelsTitle(c);
  // In the order of the settings, as TradingView writes them: "MACD 12 26 close 9", "Stoch 14 1 3".
  for (const f of info.fields) parts.push(f === 'source' ? c.source : String(f === 'length' ? c.length : f === 'mult' ? c.mult : (c[f] ?? NUMBER_DEFAULTS[f])));
  return parts.join(' ');
}

export function defaultSource(kind: IndicatorKind): IndicatorConfig['source'] {
  return kind === 'vwap' ? 'hlc3' : 'close';
}

/** "PDH/PDL PWH/PWL": the periods turned on. */
function levelsTitle(c: IndicatorConfig): string {
  const names = { day: 'PDH/PDL', week: 'PWH/PWL', month: 'PMH/PML' };
  const on = (c.levels ?? []).filter((l) => l.on).map((l) => names[l.period]);
  return on.length ? on.join(' ') : t('indicators.previousHighLow');
}

/**
 * The Session Volume Profile's sessions, in New York time: the Sessions indicator's, cut where
 * the next one starts (London at 03:00, New York at 08:00), so that each bar is in one profile
 * and the profiles sit side by side rather than over each other.
 */
export const SESSION_PROFILE_SESSIONS: readonly SessionDef[] = DEFAULT_SESSIONS.filter((x) => !x.killzone).map((x) =>
  x.name === 'Asia' ? { ...x, end: '03:00' } : x.name === 'London' ? { ...x, end: '08:00' } : x,
);

/** An indicator's settings as remembered for its kind: everything but its id, kind and eye. */
export type RememberedSettings = Omit<IndicatorConfig, 'id' | 'kind' | 'hidden'>;
export type IndicatorDefaults = Partial<Record<IndicatorKind, RememberedSettings>>;

/** What is remembered of an indicator's settings (a copy: nothing shared with the indicator). */
export function rememberedSettings(c: IndicatorConfig): RememberedSettings {
  const { id: _id, kind: _kind, hidden: _hidden, ...rest } = c;
  return JSON.parse(JSON.stringify(rest)) as RememberedSettings;
}

/** The remembered settings without this kind's: what "Reset to defaults" leaves. */
export function forgetSettings(defaults: IndicatorDefaults, kind: IndicatorKind): IndicatorDefaults {
  const { [kind]: _forgotten, ...rest } = defaults;
  return rest;
}

/**
 * A new indicator of this kind. With `remembered` (the settings last set on one of this kind),
 * it comes back as it was set; otherwise with the built-in defaults. Either way, when one of
 * this kind is already on the chart, it gets a length and color that one doesn't use.
 */
export function newIndicator(kind: IndicatorKind, existing: readonly IndicatorConfig[], id: string, remembered?: RememberedSettings): IndicatorConfig {
  const built = builtInIndicator(kind, existing, id);
  if (!remembered) return built;
  // Over the built-in defaults, so settings added in a later version get their default.
  const config: IndicatorConfig = { ...built, ...(JSON.parse(JSON.stringify(remembered)) as RememberedSettings), id, kind };
  if (existing.some((c) => c.kind === kind && c.length === config.length)) config.length = built.length;
  return config;
}

/** A new indicator of this kind with the built-in defaults, and a length and color that the ones already there don't use. */
function builtInIndicator(kind: IndicatorKind, existing: readonly IndicatorConfig[], id: string): IndicatorConfig {
  const info = INDICATORS[kind];
  const sameKind = existing.filter((c) => c.kind === kind);
  const taken = (l: number) => sameKind.some((c) => c.length === l);
  // The usual lengths first, then other common ones, then the next free one after the longest.
  const length =
    [...info.lengths, ...MORE_LENGTHS].find((l) => !taken(l)) ?? Math.max(...sameKind.map((c) => c.length)) + 1;
  const used = new Set(existing.map((c) => c.color.toLowerCase()));
  const color = INDICATOR_COLORS.find((c) => !used.has(c)) ?? INDICATOR_COLORS[existing.length % INDICATOR_COLORS.length];
  const config: IndicatorConfig = { id, kind, length, source: defaultSource(kind), mult: 2, color, width: kind === 'bb' ? 1 : 2 };
  if (kind === 'ma') config.lines = DEFAULT_MA_LINES.map((l) => ({ ...l }));
  // Two lines, in TradingView's blue and orange.
  if (kind === 'macd') Object.assign(config, { slow: NUMBER_DEFAULTS.slow, signal: NUMBER_DEFAULTS.signal, color: '#2962ff', color2: '#ff6d00', width: 1 });
  if (kind === 'supertrend') Object.assign(config, { mult: 3, color: '#4caf50', color2: '#ff5252', width: 2 });
  // TradingView's look: up volume blue, down volume yellow, the point of control red.
  if (kind === 'vp') Object.assign(config, { valueArea: NUMBER_DEFAULTS.valueArea, widthPct: NUMBER_DEFAULTS.widthPct, color: '#2962ff', color2: '#fbc02d', color3: '#ff5252', width: 1 });
  // The same colors; each session's profile takes up to half of the session's width.
  if (kind === 'svp') {
    Object.assign(config, { valueArea: NUMBER_DEFAULTS.valueArea, widthPct: 50, color: '#2962ff', color2: '#fbc02d', color3: '#ff5252', width: 1 });
    Object.assign(config, { sessions: SESSION_PROFILE_SESSIONS.map((x) => ({ ...x })), zone: DEFAULT_SESSION_ZONE });
  }
  if (kind === 'stoch') Object.assign(config, { kSmooth: NUMBER_DEFAULTS.kSmooth, dSmooth: NUMBER_DEFAULTS.dSmooth, color: '#2962ff', color2: '#ff6d00', width: 1 });
  if (kind === 'levels') Object.assign(config, { levels: DEFAULT_LEVELS.map((l) => ({ ...l })), lineStyle: 'dashed', history: false, showNames: true, width: 1 });
  if (kind === 'sessions' || kind === 'killzones') {
    const killzones = kind === 'killzones';
    Object.assign(config, {
      sessions: DEFAULT_SESSIONS.filter((x) => x.killzone === killzones).map((x) => ({ ...x })),
      zone: DEFAULT_SESSION_ZONE,
      showNames: true,
      // Killzones' names under their boxes, the sessions' above theirs: they don't meet.
      namePlace: killzones ? 'below' : 'above',
      nameAlign: 'left',
      nameSize: 11,
    });
  }
  return config;
}

/**
 * A MACD histogram bar's color, as TradingView has them: green above zero, red below, each
 * paler while the bars shrink back toward zero.
 */
export function macdBarColor(value: number, previous: number | null): string {
  const growing = previous === null || Math.abs(value) >= Math.abs(previous);
  return value >= 0 ? (growing ? '#26a69a' : '#b2dfdb') : growing ? '#ff5252' : '#ffcdd2';
}

/** The other numbers' usual values (TradingView's). */
export const NUMBER_DEFAULTS: Record<NumberField, number> = { slow: 26, signal: 9, kSmooth: 1, dSmooth: 3, valueArea: 70, widthPct: 30 };

/** The values a number setting can take, where not 1 to 500. */
export const NUMBER_RANGES: Partial<Record<NumberField, [number, number]>> = { valueArea: [1, 100], widthPct: [5, 100] };

/** Lengths traders often use, for when the usual ones of a kind are all on the chart. */
const MORE_LENGTHS = [9, 10, 21, 30, 34, 55, 89, 144, 150, 233, 300];

const STORAGE_KEY = 'chartdesk:indicators';

/**
 * Where a chart panel's indicators are saved. Each panel of a split layout has its own, by its
 * place (the first panel's are the single chart's, as before layouts); every tab shares them.
 */
export function indicatorsKey(panel: number): string {
  return panel === 0 ? STORAGE_KEY : `${STORAGE_KEY}:${panel + 1}`;
}

export function loadIndicators(storage: Storage = localStorage, key = STORAGE_KEY): IndicatorConfig[] {
  try {
    const list = JSON.parse(storage.getItem(key) ?? '[]') as (Omit<IndicatorConfig, 'kind'> & { kind: string })[];
    return Array.isArray(list) ? splitKillzones(mergeMovingAverages(list)) : [];
  } catch {
    return [];
  }
}

/**
 * Killzones used to live inside Sessions: they move to an ICT Killzones indicator of their own
 * (right after it, with its time zone and names), if they were turned on there.
 */
function splitKillzones(list: IndicatorConfig[]): IndicatorConfig[] {
  const out: IndicatorConfig[] = [];
  for (const c of list) {
    if (c.kind !== 'sessions' || !c.sessions?.some((x) => x.killzone)) {
      out.push(c);
      continue;
    }
    const { killzones: on, ...rest } = c;
    out.push({ ...rest, sessions: c.sessions.filter((x) => !x.killzone) });
    if (on && !list.some((x) => x.kind === 'killzones')) {
      out.push({ ...rest, id: `${c.id}-kz`, kind: 'killzones', sessions: c.sessions.filter((x) => x.killzone), namePlace: 'below' });
    }
  }
  return out;
}

/**
 * Separate MA and EMA indicators (saved before they became one) turn into the lines of one
 * Moving Averages indicator, where the first of them was; the usual lines they don't cover
 * are there too, turned off.
 */
function mergeMovingAverages(list: (Omit<IndicatorConfig, 'kind'> & { kind: string })[]): IndicatorConfig[] {
  const old = list.filter((c) => c && (c.kind === 'sma' || c.kind === 'ema'));
  const out: IndicatorConfig[] = [];
  for (const c of list) {
    if (!c) continue;
    if (c.kind === 'sma' || c.kind === 'ema') {
      if (c !== old[0]) continue;
      const lines = DEFAULT_MA_LINES.map((l) => ({ ...l, on: false }));
      for (const o of old) {
        const type = o.kind as MaLine['type'];
        const same = lines.find((l) => l.type === type && l.length === o.length);
        if (same) Object.assign(same, { on: !o.hidden, color: o.color });
        else lines.push({ type, length: o.length, color: o.color, on: !o.hidden });
      }
      out.push({ ...(c as IndicatorConfig), kind: 'ma', hidden: false, lines });
    } else if (c.kind in INDICATORS) out.push(c as IndicatorConfig);
  }
  return out;
}

const DEFAULTS_KEY = 'chartdesk:indicatorDefaults';

/** The settings last set per kind (backups carry them: they are settings, not sign-ins). */
export function loadIndicatorDefaults(storage: Storage = localStorage): IndicatorDefaults {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(DEFAULTS_KEY) ?? '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: IndicatorDefaults = {};
    for (const [kind, value] of Object.entries(parsed)) {
      if (kind in INDICATORS && value && typeof value === 'object') out[kind as IndicatorKind] = value as RememberedSettings;
    }
    return out;
  } catch {
    return {};
  }
}

export function saveIndicatorDefaults(defaults: IndicatorDefaults, storage: Storage = localStorage): void {
  try {
    storage.setItem(DEFAULTS_KEY, JSON.stringify(defaults));
  } catch {
    /* storage full or unavailable: remembered for this session only */
  }
}

export function saveIndicators(list: readonly IndicatorConfig[], storage: Storage = localStorage, key = STORAGE_KEY): void {
  try {
    storage.setItem(key, JSON.stringify(list));
  } catch {
    /* storage full or unavailable: the indicators stay for this session */
  }
}
