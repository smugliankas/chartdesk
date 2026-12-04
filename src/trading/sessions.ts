import { profit, rMultiple, type Trade } from './engine';

/** One replay run with trades: a symbol from a start bar, until the replay ends or moves away. */
export interface TradingSession {
  id: string;
  providerId: string;
  symbol: string;
  /** The timeframe it started on. */
  timeframe: string;
  /** Market time of the start bar's close (UNIX seconds). */
  from: number;
  /** Market time the session reached. */
  to: number;
  /** When it was played (ms since 1970). */
  playedAt: number;
  trades: Trade[];
}

export interface Stats {
  trades: number;
  wins: number;
  losses: number;
  /** Share of trades that made money, 0–1 (0 with no trades). */
  winRate: number;
  /** Total in dollars. */
  profit: number;
  /** Total in R, and per trade. */
  totalR: number;
  averageR: number;
  /** Money made ÷ money lost (Infinity with no losing trade, 0 with no trade). */
  profitFactor: number;
  /** Largest fall of the running total from a high, in dollars (0 or more). */
  maxDrawdown: number;
  bestR: number;
  worstR: number;
}

/** Figures over closed trades, in the order they closed. */
export function stats(trades: readonly Trade[]): Stats {
  const done = trades.filter((t) => t.status === 'closed').sort((a, b) => (a.exitTime ?? 0) - (b.exitTime ?? 0));
  let total = 0;
  let peak = 0;
  let maxDrawdown = 0;
  let won = 0;
  let lost = 0;
  let wins = 0;
  let losses = 0;
  let totalR = 0;
  let bestR = -Infinity;
  let worstR = Infinity;
  for (const t of done) {
    const p = profit(t);
    const r = rMultiple(t);
    total += p;
    totalR += r;
    peak = Math.max(peak, total);
    maxDrawdown = Math.max(maxDrawdown, peak - total);
    if (p > 0) {
      wins++;
      won += p;
    } else if (p < 0) {
      losses++;
      lost -= p;
    }
    bestR = Math.max(bestR, r);
    worstR = Math.min(worstR, r);
  }
  const n = done.length;
  return {
    trades: n,
    wins,
    losses,
    winRate: n ? wins / n : 0,
    profit: total,
    totalR,
    averageR: n ? totalR / n : 0,
    profitFactor: lost ? won / lost : won ? Infinity : 0,
    maxDrawdown,
    bestR: n ? bestR : 0,
    worstR: n ? worstR : 0,
  };
}

const KEY = 'chartdesk:replayTrading';
/** Older sessions beyond this many are dropped, oldest first. */
const MAX_SESSIONS = 300;

export interface TradingStore {
  sessions: TradingSession[];
  /** Dollars risked per trade, as last entered. */
  risk: number;
}

export function loadTrading(): TradingStore {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<TradingStore> | null;
    return { sessions: Array.isArray(raw?.sessions) ? raw.sessions : [], risk: typeof raw?.risk === 'number' && raw.risk > 0 ? raw.risk : 100 };
  } catch {
    return { sessions: [], risk: 100 };
  }
}

export function saveTrading(store: TradingStore): void {
  try {
    const sessions = store.sessions.slice(-MAX_SESSIONS);
    localStorage.setItem(KEY, JSON.stringify({ sessions, risk: store.risk }));
  } catch {
    /* full or unavailable */
  }
}
