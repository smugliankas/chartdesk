import { onWake } from './wake';
import { t } from '../i18n';

/**
 * A WebSocket that reconnects on its own (backoff 1 s, 2 s, 4 s … up to 30 s) until stopped.
 * `onOpen` runs on every (re)connect, for sending subscriptions. With `ping`, that message is
 * sent every `pingMs` to keep the connection alive (Bybit closes quiet connections).
 * After a wake from sleep or when the network comes back (src/providers/wake.ts) it connects
 * again at once, since the old connection may be dead without having closed.
 */
export function liveSocket(
  url: string,
  handlers: { onOpen?: (ws: WebSocket) => void; onMessage: (data: unknown) => void; ping?: string; pingMs?: number },
): () => void {
  let ws: WebSocket | null = null;
  let stopped = false;
  let attempt = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let pingTimer: ReturnType<typeof setInterval> | undefined;

  const connect = () => {
    ws = new WebSocket(url);
    ws.onopen = () => {
      handlers.onOpen?.(ws!);
      if (handlers.ping) {
        clearInterval(pingTimer);
        pingTimer = setInterval(() => ws?.readyState === WebSocket.OPEN && ws.send(handlers.ping!), handlers.pingMs ?? 20_000);
      }
    };
    ws.onmessage = (ev) => {
      attempt = 0;
      let data: unknown;
      try {
        data = JSON.parse(String(ev.data));
      } catch {
        return;
      }
      handlers.onMessage(data);
    };
    ws.onclose = () => {
      clearInterval(pingTimer);
      if (!stopped) retryTimer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempt++));
    };
  };

  /** Drops the connection that may be dead and opens a new one now. */
  const renew = () => {
    if (stopped) return;
    clearTimeout(retryTimer);
    clearInterval(pingTimer);
    const old = ws;
    if (old) {
      old.onclose = null;
      old.onmessage = null;
      old.close();
    }
    attempt = 0;
    connect();
  };

  connect();
  const stopWake = onWake(renew);
  return () => {
    stopped = true;
    stopWake();
    clearTimeout(retryTimer);
    clearInterval(pingTimer);
    ws?.close();
  };
}

/**
 * fetch(), but when the request never gets an answer (offline, or a school or office network
 * blocking the exchange) the error says which site could not be reached.
 */
export async function reach(url: string, source: string, init?: RequestInit): Promise<Response> {
  try {
    return await (init ? fetch(url, init) : fetch(url));
  } catch {
    throw new Error(t('providers.unreachable', { source, host: new URL(url).host }));
  }
}

/**
 * GET a JSON document (or POST `body` as JSON, for APIs like Hyperliquid's that take queries
 * that way); errors carry the source's name and its own message when it has one.
 */
export async function getJson<T>(url: string, source: string, body?: unknown): Promise<T> {
  const init = body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  const res = await reach(url, source, init);
  if (!res.ok) {
    let detail = res.statusText || `HTTP ${res.status}`;
    try {
      const body = (await res.json()) as { msg?: string; retMsg?: string };
      detail = body.msg || body.retMsg || detail;
    } catch {
      /* ignore */
    }
    throw new Error(`${source}: ${detail}`);
  }
  return (await res.json()) as T;
}

/** Decimals in a step like "0.00100000" (→ 3) or "1.00000000" (→ 0). */
export function stepDecimals(step: string): number {
  return (step.split('.')[1]?.replace(/0+$/, '') ?? '').length;
}

/** "+1.23%" */
export const pctText = (p: number) => `${p >= 0 ? '+' : ''}${p.toFixed(2)}%`;

/** Plain names for the commodities; the exchange only gives codes. */
export const COMMODITY_NAMES: Record<string, string> = {
  XAU: t('markets.gold'),
  XAG: t('markets.silver'),
  XPT: t('markets.platinum'),
  XPD: t('markets.palladium'),
  COPPER: t('markets.copper'),
  CL: t('markets.wti'),
  BZ: t('markets.brent'),
  NATGAS: t('markets.natgas'),
};
