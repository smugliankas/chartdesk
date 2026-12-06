import { levelSegments, PERIOD_NAMES, periodShownOn, segmentAt, type LevelPeriod } from '../indicators/levels';
import { LiveIndicator } from '../indicators/live';
import { INDICATORS, indicatorTitle, maLineName, type IndicatorConfig, type IndicatorKind } from '../indicators/model';
import { TF_LABELS, TF_SECONDS, type Candle, type Timeframe } from '../types';
import { t, type Key } from '../i18n';

/**
 * Alerts on indicators, like TradingView's: price crossing a line (an EMA, VWAP, a Bollinger
 * band, Supertrend, the previous day's high…), a line crossing a value (RSI 70, MACD 0), or one
 * line crossing another (MACD and its signal, %K and %D).
 *
 * An alert keeps a copy of the indicator's settings, with the symbol's timeframe: it works on
 * its own bars, whatever the chart shows later, and changing or removing the indicator does not
 * change it.
 */

/** One side of a condition: the price (the close), one of the indicator's lines, or a number. */
export type Operand = { kind: 'price' } | { kind: 'line'; line: number } | { kind: 'value'; value: number };

export type CrossOp = 'cross' | 'crossUp' | 'crossDown';

export interface IndicatorAlertSpec {
  config: IndicatorConfig;
  timeframe: Timeframe;
  left: Operand;
  op: CrossOp;
  right: Operand;
  /** Checked when a bar closes (the closed bar against the one before), not on every price. */
  onClose: boolean;
  /** Decimals the values are written with. */
  decimals: number;
}

/** Indicators an alert can be set on: the ones with lines (not boxes or a volume profile). */
export const ALERT_KINDS: readonly IndicatorKind[] = ['ma', 'bb', 'vwap', 'supertrend', 'levels', 'rsi', 'stoch', 'macd', 'atr'];

export const OP_NAMES: Record<CrossOp, [now: Key, past: Key]> = {
  cross: ['alerts.crossing', 'alerts.crossed'],
  crossUp: ['alerts.crossingUp', 'alerts.crossedUp'],
  crossDown: ['alerts.crossingDown', 'alerts.crossedDown'],
};

/** The previous-period levels an alert can use: the periods turned on that show on this timeframe. */
function levelLines(config: IndicatorConfig, timeframe: Timeframe): { period: LevelPeriod; side: 'high' | 'low' }[] {
  const out: { period: LevelPeriod; side: 'high' | 'low' }[] = [];
  for (const l of config.levels ?? []) {
    if (!l.on || !periodShownOn(l.period, TF_SECONDS[timeframe])) continue;
    out.push({ period: l.period, side: 'high' }, { period: l.period, side: 'low' });
  }
  return out;
}

/** The previous-period bars a levels alert needs. */
export function alertPeriods(spec: IndicatorAlertSpec): LevelPeriod[] {
  if (spec.config.kind !== 'levels') return [];
  return [...new Set(levelLines(spec.config, spec.timeframe).map((l) => l.period))];
}

/**
 * The names of the lines an alert can use, in order (an operand's `line` is the index here):
 * "EMA 20", "BB upper", "MACD", "Signal", "PDH"…
 */
export function alertLineNames(config: IndicatorConfig, timeframe: Timeframe): string[] {
  const title = indicatorTitle(config);
  switch (config.kind) {
    case 'ma':
      return (config.lines ?? []).filter((l) => l.on).map(maLineName);
    case 'bb':
      return [t('alerts.bbBasis'), t('alerts.bbUpper'), t('alerts.bbLower')];
    case 'macd':
      return ['MACD', t('alerts.macdSignal'), t('alerts.macdHistogram')];
    case 'stoch':
      return ['Stoch %K', 'Stoch %D'];
    case 'supertrend':
      return ['Supertrend'];
    case 'levels':
      return levelLines(config, timeframe).map((l) => PERIOD_NAMES[l.period][l.side]);
    default:
      // RSI 14, ATR 14, VWAP: the indicator's own name.
      return [config.kind === 'vwap' ? 'VWAP' : title];
  }
}

/**
 * The values of the lines `alertLineNames` lists, one per bar. Levels need the source's bars of
 * their periods (sorted); a period not fetched yet has no values.
 */
export function alertLineValues(
  config: IndicatorConfig,
  timeframe: Timeframe,
  candles: readonly Candle[],
  periodBars?: ReadonlyMap<LevelPeriod, readonly Candle[]>,
): (number | null)[][] {
  if (config.kind === 'levels') {
    const last = candles[candles.length - 1]?.time ?? 0;
    const segments = new Map<LevelPeriod, ReturnType<typeof levelSegments>>();
    return levelLines(config, timeframe).map(({ period, side }) => {
      if (!segments.has(period)) segments.set(period, levelSegments(periodBars?.get(period) ?? [], last));
      const s = segments.get(period)!;
      return candles.map((c) => segmentAt(s, c.time)?.[side] ?? null);
    });
  }
  const lines = new LiveIndicator(config).full(candles);
  switch (config.kind) {
    case 'ma':
      return (config.lines ?? []).map((l, k) => (l.on ? lines[k] : null)).filter((l): l is (number | null)[] => l !== null);
    case 'macd':
      return [lines[1], lines[2], lines[0]];
    case 'supertrend':
      // The line in effect: under the price in an uptrend, over it in a downtrend.
      return [lines[0].map((up, i) => up ?? lines[1][i])];
    default:
      return lines;
  }
}

/** An operand's value at bar `i`. */
export function operandAt(op: Operand, i: number, candles: readonly Candle[], lines: readonly (readonly (number | null)[])[]): number | null {
  if (op.kind === 'price') return candles[i]?.close ?? null;
  if (op.kind === 'value') return op.value;
  return lines[op.line]?.[i] ?? null;
}

/**
 * Whether the left side crossed the right, from `before` (left less right, earlier) to `now`.
 * Like the price alerts: from under to at-or-over is crossing up, from over to at-or-under down.
 */
export function crossed(op: CrossOp, before: number, now: number): boolean {
  const up = before < 0 && now >= 0;
  const down = before > 0 && now <= 0;
  return op === 'crossUp' ? up : op === 'crossDown' ? down : up || down;
}

/** An operand's name: "Price", "EMA 20", "30". */
export function operandName(spec: IndicatorAlertSpec, op: Operand): string {
  if (op.kind === 'price') return t('alerts.price');
  if (op.kind === 'value') return formatValue(spec, op.value);
  return alertLineNames(spec.config, spec.timeframe)[op.line] ?? t('alerts.line');
}

export function formatValue(spec: Pick<IndicatorAlertSpec, 'config' | 'decimals'>, v: number): string {
  // RSI and the Stochastic in two decimals at most, as typed (70, not 70.00).
  if (INDICATORS[spec.config.kind].percent) return String(Math.round(v * 100) / 100);
  return v.toFixed(spec.decimals);
}

/** "Price crossing up EMA 20 · 4H", or "…crossed up…" once it has; "at bar close" when it waits for one. */
export function describeCondition(spec: IndicatorAlertSpec, past = false): string {
  return t('alerts.condition', {
    left: operandName(spec, spec.left),
    op: t(OP_NAMES[spec.op][past ? 1 : 0]),
    right: operandName(spec, spec.right),
    timeframe: TF_LABELS[spec.timeframe],
    when: spec.onClose ? t('alerts.barClose') : '',
  });
}
