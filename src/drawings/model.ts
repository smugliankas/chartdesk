import { APP_FONT } from '../chart/appearance';
import type { Timeframe } from '../types';
import { t } from '../i18n';
/** A point on the chart in real time (UNIX seconds) and price. */
export interface Point {
  time: number;
  price: number;
}

export type LineStyle = 'solid' | 'dashed' | 'dotted';

/** Where a drawing's text sits: above, on or below the line (or the top, middle or bottom of a box), at its start, middle or end. */
export type LabelPos =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'middle-center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export const LABEL_POSITIONS: readonly LabelPos[] = [
  'top-left',
  'top-center',
  'top-right',
  'middle-left',
  'middle-center',
  'middle-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];
export const DEFAULT_LABEL_POS: LabelPos = 'top-center';
export const DEFAULT_LABEL_SIZE = 12;

interface Base {
  id: string;
  color: string;
  /** Line width in pixels. Missing in drawings saved before styles existed: use DEFAULT_WIDTH. */
  width?: number;
  lineStyle?: LineStyle;
  /** Locked drawings can be selected but not moved or reshaped. */
  locked?: boolean;
  /** Hidden from the chart (shown again from the drawings list). */
  hidden?: boolean;
  /** Timeframes the drawing is shown on. Missing: all of them. */
  timeframes?: Timeframe[];
  /** Text shown on a line or in a box (e.g. "FVG"), where, and how big. */
  label?: string;
  labelPos?: LabelPos;
  labelSize?: number;
}

/** `info`: the line's figures beside its end (price change, %, bars, time, angle), TradingView's info line. */
export type TrendLine = Base & { type: 'trend'; p1: Point; p2: Point; info?: boolean };
/** Starts at p1, passes through p2 and continues to the edge of the chart. */
export type Ray = Base & { type: 'ray'; p1: Point; p2: Point; info?: boolean };
/** Passes through p1 and p2 and continues in both directions. */
export type ExtendedLine = Base & { type: 'extended'; p1: Point; p2: Point; info?: boolean };
/**
 * `fillColor`: the inside; without one the inside follows the border color. `midLine`: a dashed
 * line across the middle (the box's half, the 50% of a range or an FVG).
 */
export type Rectangle = Base & { type: 'rect'; p1: Point; p2: Point; fillColor?: string; midLine?: boolean };
/** `levels`: the levels shown (all when missing). `trendLine`: the dashed diagonal (shown unless false). */
export type FibRetracement = Base & { type: 'fib'; p1: Point; p2: Point; levels?: number[]; trendLine?: boolean };
/**
 * Trend-based Fibonacci extension: the move p1→p2, measured again from p3. Level 0 is at p3,
 * level 1 one whole move from it, 1.618 the golden extension.
 */
export type FibExtension = Base & { type: 'fibext'; p1: Point; p2: Point; p3: Point; levels?: number[]; trendLine?: boolean };
export type HorizontalLine = Base & { type: 'hline'; price: number };
/** Starts at `p` and continues to the right edge, at `p.price`. */
export type HorizontalRay = Base & { type: 'hray'; p: Point };
/** A horizontal and a vertical line crossing at `p`. */
export type CrossLine = Base & { type: 'cross'; p: Point };
/** A trend line with an arrowhead at p2. */
export type Arrow = Base & { type: 'arrow'; p1: Point; p2: Point; info?: boolean };
/** An expected price path: straight lines through the points, clicked one by one, with an arrowhead at the last (unless `arrowEnd` is false). */
export type PathDrawing = Base & { type: 'path'; points: Point[]; arrowEnd?: boolean };
/** Base line p1→p2 and a parallel line `offset` above it (below when negative), with a dashed middle line. */
export type ParallelChannel = Base & { type: 'channel'; p1: Point; p2: Point; offset: number; fillColor?: string };
/** Measures the price distance from p1 to p2. */
export type PriceRange = Base & { type: 'pricerange'; p1: Point; p2: Point };
/** Measures the time (bars) from p1 to p2. */
export type DateRange = Base & { type: 'daterange'; p1: Point; p2: Point };
/** Measures both: price change and %, bars and time, volume, from p1 to p2. */
export type DatePriceRange = Base & { type: 'dprange'; p1: Point; p2: Point };
/**
 * Fixed range volume profile: the volume of the bars from p1's time to p2's, row by row in
 * price, drawn over that range (TradingView's tool of the same name). Only the times pick the
 * bars; the points' prices are where the handles sit. `color` is the point of control's.
 */
export type VolumeProfileDrawing = Base & {
  type: 'vprofile';
  p1: Point;
  p2: Point;
  /** Number of price rows. */
  rows?: number;
  /** The value area's share of the volume, in percent. */
  valueArea?: number;
  /** How far the longest row reaches, in percent of the range's width. */
  widthPct?: number;
  upColor?: string;
  downColor?: string;
};
/**
 * Anchored volume profile: like the fixed range one, but from the bar at `p`'s time to the
 * latest bar, so it grows as new bars come. `p.price` is only where its handle sits.
 */
export type AnchoredProfileDrawing = Base & {
  type: 'avprofile';
  p: Point;
  rows?: number;
  valueArea?: number;
  widthPct?: number;
  upColor?: string;
  downColor?: string;
};
export type ProfileDrawing = VolumeProfileDrawing | AnchoredProfileDrawing;
/**
 * Anchored VWAP: the volume-weighted average price (of each bar's hlc3) from the bar at `p`'s
 * time to the latest. `bands`: the standard deviation multipliers drawn above and below it
 * (none when missing or empty). The handle sits on the line's first point, not at `p.price`.
 */
export type AnchoredVwap = Base & { type: 'avwap'; p: Point; bands?: number[] };
/** A freehand line. Times can fall between bars. */
export type Brush = Base & { type: 'brush'; points: Point[] };
/** A thick, see-through freehand stroke over the chart, to mark an area. */
export type Highlighter = Base & { type: 'highlighter'; points: Point[] };
/**
 * An arrow on a candle, for a sweep or a break of structure: `p` is the price its tip points
 * at (a bar's low for the up arrow, its high for the down one, when placed), the arrow standing
 * a few pixels off it. Its `label` is written at the arrow's tail.
 */
export type ArrowMark = Base & { type: 'arrowup' | 'arrowdown'; p: Point };
/** A pin on the chart; its text shows while it is pointed at or selected. */
export type Note = Base & { type: 'note'; p: Point; text: string; fontSize?: number };
/** A text box (its top left corner at p2) with a tail pointing at p1. */
export type Callout = Base & { type: 'callout'; p1: Point; p2: Point; text: string; fontSize?: number };
/** A label showing the price at `p`, standing above and right of it with a tail to it. */
export type PriceLabel = Base & { type: 'pricelabel'; p: Point; fontSize?: number };
/**
 * Where a pitchfork's median line starts: at A (Andrews' original), halfway from A to B in price
 * at A's time (Schiff), or halfway from A to B in time and price (modified Schiff).
 */
export type PitchforkVariant = 'original' | 'schiff' | 'modified';
export const PITCHFORK_VARIANTS: readonly PitchforkVariant[] = ['original', 'schiff', 'modified'];
/**
 * Andrews' pitchfork: points A, B, C. The median line runs from its start (see PitchforkVariant)
 * through the middle of B–C; each level k is a line parallel to it through the points k of the
 * way from that middle to B and to C (level 1 through B and C themselves).
 */
export type Pitchfork = Base & { type: 'pitchfork'; points: Point[]; variant?: PitchforkVariant; levels?: number[]; fillColor?: string };
/** Linear regression of the closes from p1's bar to p2's, with lines REGRESSION_DEVIATION standard deviations above and below. Only the times pick the bars. */
export type RegressionTrend = Base & { type: 'regression'; p1: Point; p2: Point; fillColor?: string };
/** Fibonacci channel: base line p1→p2 and lines parallel to it at the levels of `offset` (the price distance at p1 to level 1). */
export type FibChannel = Base & { type: 'fibchannel'; p1: Point; p2: Point; offset: number; levels?: number[] };
/** Fibonacci time zones: vertical lines from p1 at the levels (0, 1, 2, 3, 5, 8…) times the bars from p1 to p2. */
export type FibTimeZone = Base & { type: 'fibtime'; p1: Point; p2: Point; levels?: number[]; trendLine?: boolean };
/** Trend-based Fibonacci time: points [p1, p2, p3]; vertical lines from p3 at the levels times the bars from p1 to p2. */
export type FibTimeExtension = Base & { type: 'fibtimeext'; points: Point[]; levels?: number[]; trendLine?: boolean };
/** A circle around p1 through p2 (round on screen at any zoom). */
export type Circle = Base & { type: 'circle'; p1: Point; p2: Point; fillColor?: string };
/** An ellipse inside the box from p1 to p2. */
export type Ellipse = Base & { type: 'ellipse'; p1: Point; p2: Point; fillColor?: string };
/** A triangle through its three points. */
export type Triangle = Base & { type: 'triangle'; points: Point[]; fillColor?: string };
/** A rectangle at any angle: points [a, b, c]; a→b is one side, c sets how wide it is across. */
export type RotatedRectangle = Base & { type: 'rotrect'; points: Point[]; fillColor?: string };
/**
 * Labelled waves and harmonic patterns, clicked point by point: an Elliott impulse (0, 1–5),
 * an Elliott correction (0, A, B, C), XABCD and ABCD (with their legs' ratios).
 */
export type PatternDrawing = Base & { type: 'elliottimpulse' | 'elliottcorrection' | 'xabcd' | 'abcd'; points: Point[]; fontSize?: number };
export type VerticalLine = Base & { type: 'vline'; time: number };
export type TextNote = Base & { type: 'text'; p: Point; text: string; fontSize?: number };
/** Long or short position: entry, take-profit and stop-loss prices, drawn from entry time to `endTime`. */
export type Position = Base & {
  type: 'long' | 'short';
  entry: Point;
  tp: number;
  sl: number;
  endTime: number;
  /** Colors of the target (profit) and stop (loss) zones. */
  profitColor?: string;
  lossColor?: string;
};

export type Drawing =
  | TrendLine
  | Ray
  | ExtendedLine
  | Rectangle
  | FibRetracement
  | FibExtension
  | HorizontalLine
  | HorizontalRay
  | CrossLine
  | VerticalLine
  | Arrow
  | ParallelChannel
  | PriceRange
  | DateRange
  | Brush
  | TextNote
  | Position
  | VolumeProfileDrawing
  | PathDrawing
  | DatePriceRange
  | AnchoredProfileDrawing
  | AnchoredVwap
  | Highlighter
  | ArrowMark
  | Note
  | Callout
  | PriceLabel
  | Pitchfork
  | RegressionTrend
  | FibChannel
  | FibTimeZone
  | FibTimeExtension
  | Circle
  | Ellipse
  | Triangle
  | RotatedRectangle
  | PatternDrawing;

export type DrawingType = Drawing['type'];
/** Drawn with two clicks and reshaped by two handles, p1 and p2. */
export type TwoPointDrawing =
  | TrendLine
  | Ray
  | ExtendedLine
  | Arrow
  | Rectangle
  | FibRetracement
  | PriceRange
  | DateRange
  | DatePriceRange
  | VolumeProfileDrawing
  | RegressionTrend
  | FibTimeZone
  | Circle
  | Ellipse;
export type TwoPointType = TwoPointDrawing['type'];

/** `measure` is a temporary ruler; it is never saved. */
export type ToolId = 'cursor' | 'measure' | DrawingType;

export const TWO_POINT_TYPES: readonly TwoPointType[] = ['trend', 'ray', 'extended', 'arrow', 'rect', 'fib', 'pricerange', 'daterange', 'dprange', 'vprofile', 'regression', 'fibtime', 'circle', 'ellipse'];

/** Drawings clicked out point by point, a fixed number of them, kept in `points`. */
export type MultiPointDrawing = Pitchfork | FibTimeExtension | Triangle | RotatedRectangle | PatternDrawing;
export type MultiPointType = MultiPointDrawing['type'];

/**
 * Drawings whose points mean a bar (where an average or profile starts, a count of bars, a
 * trade's entry bar, a mark on a candle): their points snap to the nearest bar in time. Every
 * other drawing's points stay right under the mouse, between bars too, unless the magnet is on.
 */
const BAR_BOUND: ReadonlySet<string> = new Set([
  'vline', 'avwap', 'avprofile', 'vprofile', 'regression', 'dprange', 'long', 'short',
  'arrowup', 'arrowdown', 'fibtime', 'fibtimeext', 'measure',
]);

export function snapsToBars(type: ToolId | 'measure'): boolean {
  return BAR_BOUND.has(type);
}

/** How many points each of them takes. */
export const POINT_COUNTS: Readonly<Record<MultiPointType, number>> = {
  pitchfork: 3,
  fibtimeext: 3,
  triangle: 3,
  rotrect: 3,
  elliottimpulse: 6,
  elliottcorrection: 4,
  xabcd: 5,
  abcd: 4,
};

export function isMultiPointType(t: ToolId): t is MultiPointType {
  return t in POINT_COUNTS;
}

export function isMultiPoint(d: Drawing): d is MultiPointDrawing {
  return isMultiPointType(d.type);
}

export function isPattern(d: Drawing): d is PatternDrawing {
  return d.type === 'elliottimpulse' || d.type === 'elliottcorrection' || d.type === 'xabcd' || d.type === 'abcd';
}

/** Standard deviations between a regression trend's middle line and its outer lines. */
export const REGRESSION_DEVIATION = 2;

export function isTwoPointType(t: ToolId): t is TwoPointType {
  return (TWO_POINT_TYPES as readonly string[]).includes(t);
}

/** Lines that Shift can keep horizontal, vertical or at 45°. */
export function isStraightLineType(t: ToolId): t is 'trend' | 'ray' | 'extended' | 'arrow' {
  return t === 'trend' || t === 'ray' || t === 'extended' || t === 'arrow';
}

/** Drawings placed with one click at a point. */
export function isOnePointType(t: ToolId): t is 'hray' | 'cross' | 'avwap' | 'avprofile' | 'pricelabel' {
  return t === 'hray' || t === 'cross' || t === 'avwap' || t === 'avprofile' || t === 'pricelabel';
}

/** Lines that can show their figures (TradingView's info line). */
export function hasInfoOption(t: DrawingType): t is 'trend' | 'ray' | 'extended' | 'arrow' {
  return t === 'trend' || t === 'ray' || t === 'extended' || t === 'arrow';
}

/** Freehand tools: they stay on from stroke to stroke. */
export function isStrokeType(t: ToolId): t is 'brush' | 'highlighter' {
  return t === 'brush' || t === 'highlighter';
}

export function isProfile(d: Drawing): d is ProfileDrawing {
  return d.type === 'vprofile' || d.type === 'avprofile';
}

/** Drawings with text typed into them on the chart. */
export function isTextual(d: Drawing): d is TextNote | Note | Callout {
  return d.type === 'text' || d.type === 'note' || d.type === 'callout';
}

export function isTwoPoint(d: Drawing): d is TwoPointDrawing {
  return isTwoPointType(d.type);
}

export const DEFAULT_COLORS: Record<DrawingType, string> = {
  trend: '#4f8cff',
  ray: '#4f8cff',
  extended: '#4f8cff',
  arrow: '#4f8cff',
  hline: '#f5a623',
  hray: '#f5a623',
  cross: '#f5a623',
  vline: '#f5a623',
  channel: '#4f8cff',
  pricerange: '#4f8cff',
  daterange: '#4f8cff',
  brush: '#ff7043',
  rect: '#b07cff',
  fib: '#2ecc71',
  fibext: '#2ecc71',
  text: '#e6e9ef',
  long: '#26a69a',
  short: '#ef5350',
  vprofile: '#ff5252',
  avprofile: '#ff5252',
  path: '#4f8cff',
  dprange: '#4f8cff',
  avwap: '#4f8cff',
  highlighter: '#f5d742',
  arrowup: '#26a69a',
  arrowdown: '#ef5350',
  note: '#f5a623',
  callout: '#4f8cff',
  pricelabel: '#4f8cff',
  pitchfork: '#4f8cff',
  regression: '#4f8cff',
  fibchannel: '#2ecc71',
  fibtime: '#2ecc71',
  fibtimeext: '#2ecc71',
  circle: '#b07cff',
  ellipse: '#b07cff',
  triangle: '#b07cff',
  rotrect: '#b07cff',
  elliottimpulse: '#4f8cff',
  elliottcorrection: '#ef5350',
  xabcd: '#4f8cff',
  abcd: '#4f8cff',
};

/** A highlighter's widths (a brush's are LINE_WIDTHS), and a new one's. */
export const HIGHLIGHTER_WIDTHS: readonly number[] = [8, 12, 16, 24];
export const HIGHLIGHTER_WIDTH = 12;
/** How see-through a highlighter stroke is. */
export const HIGHLIGHTER_ALPHA = 0.35;

/** An anchored VWAP's band multipliers to pick from (standard deviations). */
export const VWAP_BANDS: readonly number[] = [1, 2, 3];

/** A new fixed range volume profile's settings, as the Volume Profile indicators have them. */
export const PROFILE_DEFAULTS = { rows: 24, valueArea: 70, widthPct: 30, upColor: '#2962ff', downColor: '#fbc02d' } as const;
/** What the settings may be set to. */
export const PROFILE_RANGES = { rows: [1, 500], valueArea: [1, 100], widthPct: [5, 100] } as const;

/** The style properties a user can change. */
export interface DrawingStyle {
  color?: string;
  width?: number;
  lineStyle?: LineStyle;
  fontSize?: number;
  profitColor?: string;
  lossColor?: string;
  /** Inside color of boxes (rectangle, channel). */
  fillColor?: string;
  levels?: number[];
  trendLine?: boolean;
  /** Rectangle: the dashed middle line. */
  midLine?: boolean;
  label?: string;
  labelPos?: LabelPos;
  labelSize?: number;
  /** Fixed range volume profile: its settings and the colors of up and down volume. */
  rows?: number;
  valueArea?: number;
  widthPct?: number;
  upColor?: string;
  downColor?: string;
  /** Lines: their figures beside the end (info line). */
  info?: boolean;
  /** Path: the arrowhead at its end. */
  arrowEnd?: boolean;
  /** Anchored VWAP: the bands' multipliers. */
  bands?: number[];
  /** Pitchfork: where its median line starts. */
  variant?: PitchforkVariant;
}

/** A named style for one kind of drawing (e.g. a dashed rectangle called "FVG"), kept for reuse. */
export interface DrawingTemplate {
  name: string;
  style: DrawingStyle;
}

export const DEFAULT_PROFIT_COLOR = '#26a69a';
export const DEFAULT_LOSS_COLOR = '#ef5350';

export const DEFAULT_WIDTH = 1;
export const DEFAULT_FONT_SIZE = 13;
export const LINE_WIDTHS: readonly number[] = [1, 2, 3, 4];
export const LINE_STYLES: readonly LineStyle[] = ['solid', 'dashed', 'dotted'];
export const FONT_SIZES: readonly number[] = [10, 12, 13, 14, 16, 18, 20, 24, 28, 32];

export const PALETTE: readonly string[] = [
  '#e6e9ef', '#8a8a8a', '#4f8cff', '#00bcd4', '#26a69a', '#2ecc71',
  '#cddc39', '#f5d742', '#f5a623', '#ff7043', '#ef5350', '#ec407a',
  '#b07cff', '#7e57c2', '#795548', '#000000',
];

export interface StyleSupport {
  color: boolean;
  line: boolean;
  font: boolean;
  /** Target/stop zone colors (positions). */
  zones: boolean;
  /** Separate border and inside colors (rectangle, channel). */
  fill: boolean;
  /** Level toggles and trend line (Fibonacci). */
  fib: boolean;
  /** Text on the drawing, with a position. */
  label: boolean;
  /** Volume profile: up and down colors, rows, value area, width. */
  profile: boolean;
  /** A highlighter's thick widths instead of line widths and styles. */
  thick?: boolean;
  /** The text has one place (arrow marks): no position to pick. */
  fixedLabel?: boolean;
}

/** Which style controls apply to a drawing type. */
export function styleSupport(type: DrawingType): StyleSupport {
  switch (type) {
    case 'long':
    case 'short':
      return { color: false, line: false, font: false, zones: true, fill: false, fib: false, label: false, profile: false };
    case 'text':
    case 'note':
    case 'callout':
    case 'pricelabel':
      return { color: true, line: false, font: true, zones: false, fill: false, fib: false, label: false, profile: false };
    case 'arrowup':
    case 'arrowdown':
      return { color: true, line: false, font: false, zones: false, fill: false, fib: false, label: true, profile: false, fixedLabel: true };
    case 'highlighter':
      return { color: true, line: false, font: false, zones: false, fill: false, fib: false, label: false, profile: false, thick: true };
    case 'path':
    case 'avwap':
      return { color: true, line: true, font: false, zones: false, fill: false, fib: false, label: false, profile: false };
    case 'fib':
    case 'fibext':
    case 'fibchannel':
    case 'fibtime':
    case 'fibtimeext':
      return { color: true, line: true, font: false, zones: false, fill: false, fib: true, label: false, profile: false };
    case 'pitchfork':
      return { color: true, line: true, font: false, zones: false, fill: true, fib: true, label: false, profile: false };
    case 'regression':
    case 'circle':
    case 'ellipse':
    case 'triangle':
    case 'rotrect':
      return { color: true, line: true, font: false, zones: false, fill: true, fib: false, label: false, profile: false };
    case 'elliottimpulse':
    case 'elliottcorrection':
    case 'xabcd':
    case 'abcd':
      return { color: true, line: true, font: true, zones: false, fill: false, fib: false, label: false, profile: false };
    case 'pricerange':
    case 'daterange':
    case 'dprange':
      return { color: true, line: false, font: false, zones: false, fill: false, fib: false, label: false, profile: false };
    case 'vprofile':
    case 'avprofile':
      // The color and line are the point of control's.
      return { color: true, line: true, font: false, zones: false, fill: false, fib: false, label: false, profile: true };
    case 'brush':
      return { color: true, line: true, font: false, zones: false, fill: false, fib: false, label: false, profile: false };
    case 'rect':
    case 'channel':
      return { color: true, line: true, font: false, zones: false, fill: true, fib: false, label: true, profile: false };
    default:
      // Lines, rays, arrows, horizontal and vertical lines, cross lines.
      return { color: true, line: true, font: false, zones: false, fill: false, fib: false, label: true, profile: false };
  }
}

export const FIB_LEVELS: readonly number[] = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

/** The extension's levels to choose from, as TradingView offers them. */
export const FIB_EXT_LEVELS: readonly number[] = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.414, 1.618, 2, 2.618, 3.618, 4.236];
/** The ones a new extension shows. */
export const FIB_EXT_DEFAULT_LEVELS: readonly number[] = [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618];

/** The ones a new Fibonacci channel shows. */
export const FIB_CHANNEL_LEVELS: readonly number[] = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618, 2.618, 3.618, 4.236];
export const FIB_CHANNEL_DEFAULT_LEVELS: readonly number[] = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618];
/** Fibonacci time zones: the Fibonacci numbers. */
export const FIB_TIME_LEVELS: readonly number[] = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144];
export const FIB_TIME_DEFAULT_LEVELS: readonly number[] = [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
/** Trend-based Fibonacci time, as TradingView offers it. */
export const FIB_TIME_EXT_LEVELS: readonly number[] = [0, 0.382, 0.5, 0.618, 1, 1.382, 1.618, 2, 2.382, 2.618, 3, 3.618, 4.236];
export const FIB_TIME_EXT_DEFAULT_LEVELS: readonly number[] = [0, 0.382, 0.618, 1, 1.382, 1.618, 2, 2.618];
/** A pitchfork's lines besides the median: 1 passes through B and C. */
export const PITCHFORK_LEVELS: readonly number[] = [0.25, 0.382, 0.5, 0.618, 0.75, 1, 1.5, 1.75, 2];
export const PITCHFORK_DEFAULT_LEVELS: readonly number[] = [0.5, 1];

/** The price-based Fibonacci tools (their levels are prices: fibPrice). */
export type FibDrawing = FibRetracement | FibExtension;
/** Every drawing with a list of levels to pick from. */
export type LeveledDrawing = FibDrawing | FibChannel | FibTimeZone | FibTimeExtension | Pitchfork;

export function isFib(d: Drawing): d is FibDrawing {
  return d.type === 'fib' || d.type === 'fibext';
}

export function hasLevels(d: Drawing): d is LeveledDrawing {
  return isFib(d) || d.type === 'fibchannel' || d.type === 'fibtime' || d.type === 'fibtimeext' || d.type === 'pitchfork';
}

/** Whether the levels come with a dashed trend line through the drawing's points (an option). */
export function hasTrendLineOption(type: DrawingType): boolean {
  return type === 'fib' || type === 'fibext' || type === 'fibtime' || type === 'fibtimeext';
}

/** The levels a kind of drawing can show. */
export function fibChoices(type: LeveledDrawing['type']): readonly number[] {
  switch (type) {
    case 'fibext': return FIB_EXT_LEVELS;
    case 'fibchannel': return FIB_CHANNEL_LEVELS;
    case 'fibtime': return FIB_TIME_LEVELS;
    case 'fibtimeext': return FIB_TIME_EXT_LEVELS;
    case 'pitchfork': return PITCHFORK_LEVELS;
    default: return FIB_LEVELS;
  }
}

/** The levels a new drawing of this kind shows. */
export function fibDefaultLevels(type: LeveledDrawing['type']): readonly number[] {
  switch (type) {
    case 'fibext': return FIB_EXT_DEFAULT_LEVELS;
    case 'fibchannel': return FIB_CHANNEL_DEFAULT_LEVELS;
    case 'fibtime': return FIB_TIME_DEFAULT_LEVELS;
    case 'fibtimeext': return FIB_TIME_EXT_DEFAULT_LEVELS;
    case 'pitchfork': return PITCHFORK_DEFAULT_LEVELS;
    default: return FIB_LEVELS;
  }
}

export function fibLevelsOf(d: LeveledDrawing): readonly number[] {
  return d.levels ?? fibDefaultLevels(d.type);
}

export function fibShowsTrendLine(d: FibDrawing | FibTimeZone | FibTimeExtension): boolean {
  return d.trendLine !== false;
}

/**
 * Price at a Fibonacci level. Retracement: level 0 at the end point (p2), 1 at the start (p1).
 * Extension: level 0 at p3, and each level that many times the move p1→p2 from there.
 */
export function fibPrice(d: FibDrawing, level: number): number {
  if (d.type === 'fibext') return d.p3.price + (d.p2.price - d.p1.price) * level;
  return d.p2.price + (d.p1.price - d.p2.price) * level;
}

/**
 * Where an extension's level lines run: from p3 to the right, as far as the move p1→p2 is
 * long (TradingView's look), so they stand clear of the move itself.
 */
export function fibExtSpan(d: FibExtension): { from: number; to: number } {
  return { from: d.p3.time, to: d.p3.time + Math.abs(d.p2.time - d.p1.time) };
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

// --- text measuring (shared by rendering and hit testing) ------------------------

export const TEXT_PADDING = 4;

export function textFont(size: number = DEFAULT_FONT_SIZE): string {
  return `${size}px ${APP_FONT}`;
}

export function textLineHeight(size: number = DEFAULT_FONT_SIZE): number {
  return Math.round(size * 1.3);
}

let measureCtx: CanvasRenderingContext2D | null = null;

/** Width and height of a (possibly multi-line) text note, including padding. */
export function measureText(text: string, size: number = DEFAULT_FONT_SIZE): { width: number; height: number } {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  const lines = text.split('\n');
  let width = 0;
  if (measureCtx) {
    measureCtx.font = textFont(size);
    for (const l of lines) width = Math.max(width, measureCtx.measureText(l).width);
  } else {
    width = Math.max(...lines.map((l) => l.length * size * 0.55));
  }
  return { width: width + TEXT_PADDING * 2, height: lines.length * textLineHeight(size) + TEXT_PADDING * 2 };
}

// --- formatting helpers ---------------------------------------------------------

export function formatDuration(seconds: number): string {
  const s = Math.abs(Math.round(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const days = t('drawings.days', { n: d });
  const hours = t('drawings.hours', { n: h });
  const minutes = t('drawings.minutes', { n: m });
  if (d > 0) return h ? `${days} ${hours}` : days;
  if (h > 0) return m ? `${hours} ${minutes}` : hours;
  return minutes;
}

/** Compact volume: 950, 12.3K, 4.56M, 1.2B. */
export function formatVolume(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e4) return `${(v / 1e3).toFixed(1)}K`;
  return `${Math.round(v)}`;
}

/** Whether a drawing is shown on a timeframe (all timeframes unless limited). */
export function shownOn(d: { timeframes?: Timeframe[] }, tf: Timeframe | null): boolean {
  return !tf || !d.timeframes || d.timeframes.includes(tf);
}
