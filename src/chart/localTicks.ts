import { defaultHorzScaleBehavior, type ChartOptions, type InternalHorzScaleItem, type TimeScalePoint } from 'lightweight-charts';

/*
 * The time scale's labels are written in the computer's time zone (formatTick in
 * ChartController), but lightweight-charts picks which bars get a label by UTC: a new day
 * starts at 00:00 UTC. So in New York the day's label sat at 19:00 under the day before's date,
 * and in Istanbul at 03:00. Here the same choice is made by local time, as TradingView does: a
 * day's label at local midnight, hours at whole local hours.
 */

// lightweight-charts' tick weights (its TickMarkWeight values).
const YEAR = 70;
const MONTH = 60;
const DAY = 50;
const MINUTE = 60;
const HOUR = 3600;
const INTRADAY: readonly [number, number][] = [
  [1, 10],
  [MINUTE, 20],
  [5 * MINUTE, 21],
  [30 * MINUTE, 22],
  [HOUR, 30],
  [3 * HOUR, 31],
  [6 * HOUR, 32],
  [12 * HOUR, 33],
];

/** Seconds since 1970 as the local clock reads them (so whole hours fall on local whole hours). */
const localSeconds = (time: number) => time - new Date(time * 1000).getTimezoneOffset() * 60;

/** How strong a label the bar at `time` gets, after the bar at `prev`: its library weight, by local time. */
export function localTickWeight(time: number, prev: number): number {
  const a = new Date(time * 1000);
  const b = new Date(prev * 1000);
  if (a.getFullYear() !== b.getFullYear()) return YEAR;
  if (a.getMonth() !== b.getMonth()) return MONTH;
  if (a.getDate() !== b.getDate()) return DAY;
  const la = localSeconds(time);
  const lb = localSeconds(prev);
  for (let i = INTRADAY.length - 1; i >= 0; i--) {
    const [step, weight] = INTRADAY[i];
    if (Math.floor(la / step) !== Math.floor(lb / step)) return weight;
  }
  return 0;
}

type Point = { time: InternalHorzScaleItem; timeWeight: number };

/** lightweight-charts' usual time scale, with labels placed by local time. */
export class LocalTimeScaleBehavior extends defaultHorzScaleBehavior() {
  /** The usual chart's options (typed so createChartEx takes them). */
  options(): ChartOptions {
    return super.options() as ChartOptions;
  }

  fillWeightsForPoints(sortedTimePoints: readonly TimeScalePoint[], startIndex = 0): void {
    const points = sortedTimePoints as unknown as Point[];
    if (points.length === 0) return;
    const time = (i: number) => this.key(points[i].time) as number;
    for (let i = Math.max(startIndex, 1); i < points.length; i++) points[i].timeWeight = localTickWeight(time(i), time(i - 1));
    if (startIndex === 0 && points.length > 1) {
      // The first bar has none before it: as the library does, guess one an average step back.
      const step = Math.ceil((time(points.length - 1) - time(0)) / (points.length - 1));
      points[0].timeWeight = localTickWeight(time(0), time(0) - step);
    }
  }
}
