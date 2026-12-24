import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CTraderProvider, maxRangeMs, normalizeSymbol, PERIODS, PT, toCandle } from '../src/providers/ctrader';

/** A stand-in for cTrader's JSON WebSocket server: answers the messages the provider sends. */
class FakeServer {
  sent: { payloadType: number; payload: Record<string, unknown> }[] = [];
  sockets: FakeSocket[] = [];
  accounts = [{ ctidTraderAccountId: 77, isLive: false, traderLogin: 5123456, brokerTitleShort: 'Pepperstone' }];
  symbols = [
    { symbolId: 1, symbolName: 'EURUSD', enabled: true, description: 'Euro vs US Dollar', sortingNumber: 1 },
    { symbolId: 41, symbolName: 'XAUUSD', enabled: true, description: 'Gold vs US Dollar', sortingNumber: 5 },
    { symbolId: 9, symbolName: 'OLD', enabled: false },
  ];
  /** Bars per symbol; trendbar requests get the ones inside their time range. */
  bars = new Map<number, { utcTimestampInMinutes: number; low: number; deltaOpen: number; deltaHigh: number; deltaClose: number; volume: number }[]>();
  /** Bars of one period ("symbolId:period"), used before `bars` when set. */
  barsOf = new Map<string, { utcTimestampInMinutes: number; low: number; deltaOpen: number; deltaHigh: number; deltaClose: number; volume: number }[]>();
  fail: Partial<Record<number, string>> = {};

  socket(url: string): FakeSocket {
    const s = new FakeSocket(url, this);
    this.sockets.push(s);
    return s;
  }

  answer(socket: FakeSocket, msg: { clientMsgId?: string; payloadType: number; payload: Record<string, unknown> }): void {
    this.sent.push({ payloadType: msg.payloadType, payload: msg.payload });
    const reply = (payloadType: number, payload: object) => socket.receive({ clientMsgId: msg.clientMsgId, payloadType, payload });
    if (this.fail[msg.payloadType]) return reply(PT.OA_ERROR, { errorCode: this.fail[msg.payloadType], description: 'nope' });
    const p = msg.payload;
    switch (msg.payloadType) {
      case PT.APP_AUTH_REQ:
        return reply(PT.APP_AUTH_RES, {});
      case PT.ACCOUNTS_BY_TOKEN_REQ:
        return reply(PT.ACCOUNTS_BY_TOKEN_RES, { accessToken: p.accessToken, ctidTraderAccount: this.accounts });
      case PT.ACCOUNT_AUTH_REQ:
        return reply(PT.ACCOUNT_AUTH_RES, { ctidTraderAccountId: p.ctidTraderAccountId });
      case PT.REFRESH_TOKEN_REQ:
        return reply(PT.REFRESH_TOKEN_RES, { accessToken: 'new-access', refreshToken: 'new-refresh', tokenType: 'bearer', expiresIn: 2_628_000 });
      case PT.SYMBOLS_LIST_REQ:
        return reply(PT.SYMBOLS_LIST_RES, { ctidTraderAccountId: 77, symbol: this.symbols });
      case PT.SYMBOL_BY_ID_REQ:
        return reply(PT.SYMBOL_BY_ID_RES, {
          symbol: (p.symbolId as number[]).map((id) => ({ symbolId: id, digits: id === 41 ? 2 : 5, pipPosition: 4 })),
        });
      case PT.GET_TRENDBARS_REQ: {
        const all = this.barsOf.get(`${p.symbolId}:${p.period}`) ?? this.bars.get(p.symbolId as number) ?? [];
        const inRange = all.filter((b) => b.utcTimestampInMinutes * 60000 >= (p.fromTimestamp as number) && b.utcTimestampInMinutes * 60000 <= (p.toTimestamp as number));
        return reply(PT.GET_TRENDBARS_RES, { period: p.period, trendbar: inRange.slice(-(p.count as number)) });
      }
      case PT.SUBSCRIBE_SPOTS_REQ:
        return reply(PT.SUBSCRIBE_SPOTS_RES, {});
      case PT.SUBSCRIBE_LIVE_TRENDBAR_REQ:
        return reply(PT.SUBSCRIBE_LIVE_TRENDBAR_RES, {});
      case PT.UNSUBSCRIBE_SPOTS_REQ:
        return reply(PT.UNSUBSCRIBE_SPOTS_RES, {});
      case PT.UNSUBSCRIBE_LIVE_TRENDBAR_REQ:
        return reply(PT.UNSUBSCRIBE_LIVE_TRENDBAR_RES, {});
    }
  }

  types(): number[] {
    return this.sent.map((m) => m.payloadType).filter((t) => t !== PT.HEARTBEAT);
  }

  spot(event: object): void {
    this.sockets.at(-1)!.receive({ payloadType: PT.SPOT_EVENT, payload: event });
  }
}

class FakeSocket {
  readyState = 0;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;

  constructor(
    readonly url: string,
    private readonly server: FakeServer,
  ) {
    setTimeout(() => {
      this.readyState = 1;
      this.onopen?.();
    }, 0);
  }

  /** A connection that died without closing: what is sent goes nowhere, nothing comes back. */
  dead = false;

  send(text: string): void {
    if (this.dead) return;
    const msg = JSON.parse(text);
    setTimeout(() => this.server.answer(this, msg), 0);
  }

  receive(msg: object): void {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }

  close(): void {
    this.readyState = 3;
    this.onclose?.();
  }
}

function memoryStorage(initial?: object) {
  const data = new Map<string, string>(initial ? [['chartdesk:ctrader', JSON.stringify(initial)]] : []);
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    get saved() {
      return JSON.parse(data.get('chartdesk:ctrader') ?? 'null');
    },
  };
}

function setup(stored?: object) {
  const server = new FakeServer();
  const storage = memoryStorage(stored);
  const provider = new CTraderProvider({
    app: async () => ({ clientId: 'id', clientSecret: 'secret' }),
    login: async () => ({ accessToken: 'access', refreshToken: 'refresh', expiresIn: 2_628_000 }),
    createSocket: (url) => server.socket(url) as unknown as WebSocket,
    storage,
    hosts: { demo: 'wss://demo.test:5036', live: 'wss://live.test:5036' },
  });
  return { server, storage, provider };
}

const tick = () => new Promise((r) => setTimeout(r, 5));
/** Waits (up to a second) until `ok()` holds: steadier than a fixed number of ticks on a busy machine. */
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 200 && !ok(); i++) await tick();
};

describe('cTrader helpers', () => {
  it('turns a trendbar (low + deltas in 1/100000) into a candle', () => {
    const c = toCandle({ utcTimestampInMinutes: 29_926_740, low: 109_465, deltaOpen: 12, deltaHigh: 40, deltaClose: 30, volume: 812 }, 5);
    expect(c).toEqual({ time: 29_926_740 * 60, open: 1.09477, high: 1.09505, low: 1.09465, close: 1.09495, volume: 812 });
  });

  it('maps timeframes to cTrader periods and knows how far one request may reach', () => {
    expect(PERIODS['1h']).toBe(9);
    expect(PERIODS['1M']).toBe(14);
    expect(maxRangeMs(PERIODS['1m'])).toBe(302_400_000);
    expect(maxRangeMs(PERIODS['1w'])).toBe(158_112_000_000);
  });

  it('matches symbols however the broker writes them', () => {
    expect(normalizeSymbol('eur/usd')).toBe('EURUSD');
    expect(normalizeSymbol('US500.cash')).toBe('US500.CASH');
  });
});

describe('cTrader provider', () => {
  // A fixed clock in the middle of an hour: the tests build "this hour's" bar from minutes that
  // must already have passed, which fails in the first minute of every real hour.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-03T10:30:00Z'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('needs signing in first', async () => {
    const { provider } = setup();
    expect(provider.account.isConnected()).toBe(false);
    await expect(provider.getCandles('EURUSD', '1h')).rejects.toThrow(/Connect your cTrader account/);
    await expect(provider.searchSymbols('eur')).rejects.toThrow(/Connect/);
  });

  it('signs in, picks the demo account and remembers it', async () => {
    const { provider, server, storage } = setup();
    server.accounts = [
      { ctidTraderAccountId: 90, isLive: true, traderLogin: 1, brokerTitleShort: 'Pepperstone' },
      { ctidTraderAccountId: 77, isLive: false, traderLogin: 5123456, brokerTitleShort: 'Pepperstone' },
    ];
    await provider.account.connect();
    expect(server.sockets[0].url).toBe('wss://demo.test:5036');
    expect(server.types()).toEqual([PT.APP_AUTH_REQ, PT.ACCOUNTS_BY_TOKEN_REQ, PT.ACCOUNT_AUTH_REQ]);
    expect(server.sent[0].payload).toEqual({ clientId: 'id', clientSecret: 'secret' });
    expect(storage.saved).toMatchObject({ accessToken: 'access', accountId: 77, isLive: false, broker: 'Pepperstone', login: 5123456 });
    expect(provider.account.label()).toBe('Pepperstone 5123456 (demo)');
  });

  it('moves to the live server for a live account', async () => {
    const { provider, server } = setup();
    server.accounts = [{ ctidTraderAccountId: 90, isLive: true, traderLogin: 1, brokerTitleShort: 'IC Markets' }];
    await provider.account.connect();
    expect(server.sockets.map((s) => s.url)).toEqual(['wss://demo.test:5036', 'wss://live.test:5036']);
    expect(provider.account.label()).toBe('IC Markets 1');
  });

  it('refreshes an access token that is about to run out', async () => {
    const { provider, server, storage } = setup({ accessToken: 'old', refreshToken: 'r', expiresAt: Date.now() + 3600_000, accountId: 77, isLive: false });
    await provider.searchSymbols('');
    expect(server.types().slice(0, 3)).toEqual([PT.APP_AUTH_REQ, PT.REFRESH_TOKEN_REQ, PT.ACCOUNT_AUTH_REQ]);
    expect(storage.saved.accessToken).toBe('new-access');
    expect(server.sent[2].payload).toEqual({ ctidTraderAccountId: 77, accessToken: 'new-access' });
  });

  it('lists the enabled symbols with their names, best matches first', async () => {
    const { provider } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    expect(await provider.searchSymbols('')).toEqual([
      { symbol: 'EURUSD', name: 'Euro vs US Dollar' },
      { symbol: 'XAUUSD', name: 'Gold vs US Dollar' },
    ]);
    expect((await provider.searchSymbols('gold')).map((s) => s.symbol)).toEqual(['XAUUSD']);
  });

  it('loads candles oldest first, with the symbol’s decimals, and steps back over a weekend', async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const now = Math.floor(Date.now() / 60000);
    // Gold M1 bars that ended five days ago: the first request (3.5 days back) finds nothing.
    const end = now - 5 * 1440;
    server.bars.set(41, [
      { utcTimestampInMinutes: end - 1, low: 350_012_000, deltaOpen: 1000, deltaHigh: 5000, deltaClose: 3000, volume: 5 },
      { utcTimestampInMinutes: end - 2, low: 350_000_000, deltaOpen: 0, deltaHigh: 900, deltaClose: 800, volume: 7 },
    ]);
    const candles = await provider.getCandles('xauusd', '1m');
    expect(candles.map((c) => c.time)).toEqual([(end - 2) * 60, (end - 1) * 60]);
    expect(candles[1]).toMatchObject({ open: 3500.13, high: 3500.17, low: 3500.12, close: 3500.15 });
    const requests = server.sent.filter((m) => m.payloadType === PT.GET_TRENDBARS_REQ);
    expect(requests).toHaveLength(2);
    expect(requests[0].payload).toMatchObject({ ctidTraderAccountId: 77, symbolId: 41, period: 1, count: 1000 });
    // Older bars: up to just before the first bar shown.
    expect(await provider.getCandlesBefore('XAUUSD', '1m', candles[0].time)).toEqual([]);
    const older = server.sent.filter((m) => m.payloadType === PT.GET_TRENDBARS_REQ).slice(2);
    expect(older[0].payload.toTimestamp).toBe(candles[0].time * 1000 - 1);
    expect(older).toHaveLength(6); // gave up after six empty ranges: no more history
  });

  it('says so when the broker has no such symbol', async () => {
    const { provider } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    await expect(provider.getCandles('BTCUSDT', '1h')).rejects.toThrow(/no symbol BTCUSDT/);
  });

  it('streams the live bar and stops cleanly', async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const got: number[] = [];
    const stop = provider.subscribe('EURUSD', '1h', (c) => got.push(c.close));
    await until(() => server.types().includes(PT.SUBSCRIBE_LIVE_TRENDBAR_REQ));
    expect(server.types()).toContain(PT.SUBSCRIBE_SPOTS_REQ);
    expect(server.sent.find((m) => m.payloadType === PT.SUBSCRIBE_LIVE_TRENDBAR_REQ)?.payload).toMatchObject({ symbolId: 1, period: 9 });
    server.spot({
      symbolId: 1,
      bid: 109_500,
      trendbar: [
        { period: 1, utcTimestampInMinutes: 1, low: 100_000, deltaClose: 1, volume: 1 },
        { period: 9, utcTimestampInMinutes: 60, low: 109_400, deltaClose: 100, volume: 3 },
      ],
    });
    server.spot({ symbolId: 41, trendbar: [{ period: 9, utcTimestampInMinutes: 60, low: 1, volume: 1 }] });
    expect(got).toEqual([1.095]);
    stop();
    await until(() => server.types().includes(PT.UNSUBSCRIBE_SPOTS_REQ));
    expect(server.types().slice(-2)).toEqual([PT.UNSUBSCRIBE_LIVE_TRENDBAR_REQ, PT.UNSUBSCRIBE_SPOTS_REQ]);
  });

  it('builds the live bar like cTrader sends it: period by name, no close, bids in between', async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60; // this hour, in minutes
    const got: { time: number; open: number; high: number; low: number; close: number }[] = [];
    const stop = provider.subscribe('EURUSD', '1h', (c) => got.push(c));
    await tick();
    await tick();
    // The bar as it opens: period "H1", low and deltas, but no deltaClose.
    server.spot({ symbolId: 1, bid: 109_450, trendbar: [{ period: 'H1', utcTimestampInMinutes: hour, low: 109_400, deltaOpen: 20, deltaHigh: 80, volume: 3 }] });
    expect(got.at(-1)).toMatchObject({ time: hour * 60, open: 1.0942, high: 1.0948, low: 1.094, close: 1.0945 });
    // Bids alone move the close, and the high or low when they pass them.
    server.spot({ symbolId: 1, bid: 109_510 });
    expect(got.at(-1)).toMatchObject({ high: 1.0951, close: 1.0951 });
    server.spot({ symbolId: 1, bid: 109_300 });
    expect(got.at(-1)).toMatchObject({ high: 1.0951, low: 1.093, close: 1.093 });
    // The same bar sent again keeps the extremes the bids reached.
    server.spot({ symbolId: 1, bid: 109_350, trendbar: [{ period: 'H1', utcTimestampInMinutes: hour, low: 109_400, deltaOpen: 20, deltaHigh: 80, volume: 4 }] });
    expect(got.at(-1)).toMatchObject({ high: 1.0951, low: 1.093, close: 1.0935 });
    stop();
  });

  it('adds the bar being made to the history, built from 1-minute bars', async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60;
    server.barsOf.set('1:9', [
      { utcTimestampInMinutes: hour - 120, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 },
      { utcTimestampInMinutes: hour - 60, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 },
    ]);
    server.barsOf.set('1:1', [
      { utcTimestampInMinutes: hour - 1, low: 108_000, deltaOpen: 0, deltaHigh: 0, deltaClose: 0, volume: 1 }, // last hour: left out
      { utcTimestampInMinutes: hour, low: 109_100, deltaOpen: 10, deltaHigh: 30, deltaClose: 20, volume: 2 },
      { utcTimestampInMinutes: hour + 1, low: 109_050, deltaOpen: 20, deltaHigh: 90, deltaClose: 60, volume: 3 },
    ]);
    const candles = await provider.getCandles('EURUSD', '1h');
    expect(candles).toHaveLength(3);
    expect(candles.at(-1)).toEqual({ time: hour * 60, open: 1.0911, high: 1.0914, low: 1.0905, close: 1.0911, volume: 5 });
  });

  it('asks once for the bar being made when the market is quiet (no finished minutes in it yet)', async () => {
    vi.setSystemTime(new Date('2026-06-03T10:37:00Z'));
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const quarter = Math.floor(Date.now() / 900_000) * 15; // 10:30 UTC, in minutes
    const bar = (minutes: number) => ({ utcTimestampInMinutes: minutes, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 });
    // The last 15-minute bar ended an hour ago; no minute since.
    server.barsOf.set('1:7', [bar(quarter - 90), bar(quarter - 75)]);
    server.barsOf.set('1:1', [bar(quarter - 61)]);
    const candles = await provider.getCandles('EURUSD', '15m');
    expect(candles).toHaveLength(2);
    const trendbars = server.sent.filter((m) => m.payloadType === PT.GET_TRENDBARS_REQ).map((m) => m.payload.period);
    expect(trendbars).toEqual([PERIODS['15m'], PERIODS['1m']]);
  });

  it("asks for the bar being made on the broker's own 4-hour grid once one load has shown it", async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const now = Math.floor(Date.now() / 60_000); // 10:30 UTC, in minutes
    const bar = (minutes: number) => ({ utcTimestampInMinutes: minutes, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 });
    const day = Math.floor(now / 1440) * 1440;
    // This broker's 4-hour bars start at 02:00, 06:00, 10:00… UTC: the one being made started at 10:00.
    server.barsOf.set('1:10', [bar(day - 1440 + 22 * 60), bar(day + 120), bar(day + 360)]);
    server.barsOf.set('1:1', [bar(day + 600), bar(day + 601), bar(now - 1)]);
    const periods = () => server.sent.filter((m) => m.payloadType === PT.GET_TRENDBARS_REQ).map((m) => m.payload.period);

    const first = await provider.getCandles('EURUSD', '4h');
    expect(first.at(-1)!.time).toBe((day + 600) * 60);
    // The first time the guess is on UTC's grid (08:00), wrong for this broker: asked again at 10:00.
    expect(periods()).toEqual([PERIODS['4h'], PERIODS['1m'], PERIODS['1m']]);

    server.sent.length = 0;
    const again = await provider.getCandles('EURUSD', '4h');
    expect(again.at(-1)).toEqual(first.at(-1));
    expect(periods()).toEqual([PERIODS['4h'], PERIODS['1m']]);
  });

  it('moves the bar the chart got with its history while no live bar has come yet', async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60;
    server.bars.set(1, [
      { utcTimestampInMinutes: hour - 60, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 },
      { utcTimestampInMinutes: hour, low: 109_100, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 2 },
    ]);
    server.barsOf.set('1:1', [{ utcTimestampInMinutes: hour, low: 109_100, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 2 }]);
    await provider.getCandles('EURUSD', '1h');
    const got: { time: number; close: number; high: number }[] = [];
    const stop = provider.subscribe('EURUSD', '1h', (c) => got.push(c));
    await tick();
    await tick();
    server.spot({ symbolId: 1, bid: 109_200 });
    for (let i = 0; i < 4; i++) await tick();
    expect(got.at(-1)).toMatchObject({ time: hour * 60, close: 1.092, high: 1.092 });
    stop();
  });

  it('waits and asks again when cTrader says there were too many history requests', async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60;
    server.bars.set(1, [{ utcTimestampInMinutes: hour - 60, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 }]);
    let refusals = 1;
    const answer = server.answer.bind(server);
    server.answer = (socket, msg) => {
      if (msg.payloadType === PT.GET_TRENDBARS_REQ && refusals-- > 0) {
        server.sent.push({ payloadType: msg.payloadType, payload: msg.payload });
        return socket.receive({ clientMsgId: msg.clientMsgId, payloadType: PT.OA_ERROR, payload: { errorCode: 'REQUEST_FREQUENCY_EXCEEDED', description: 'You are being rate limited' } });
      }
      return answer(socket, msg);
    };
    const candles = await provider.getCandles('EURUSD', '1m');
    expect(candles).toHaveLength(1);
    expect(server.sent.filter((m) => m.payloadType === PT.GET_TRENDBARS_REQ)).toHaveLength(2);
  }, 10_000);

  it("drops an older chart's history requests that have not gone yet", async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60;
    server.bars.set(1, [{ utcTimestampInMinutes: hour - 60, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 }]);
    const first = provider.getCandles('EURUSD', '1h');
    const second = provider.getCandles('EURUSD', '4h');
    await expect(first).rejects.toThrow(/newer chart/);
    await expect(second).resolves.toBeDefined();
    const periods = server.sent.filter((m) => m.payloadType === PT.GET_TRENDBARS_REQ).map((m) => m.payload.period);
    expect(periods).not.toContain(9);
  });

  it("gets the previous day's, week's and month's bars asked for back to back, the chart's own requests first", async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const day = Math.floor(Date.now() / 86_400_000) * 1440; // today, in minutes
    const bar = (minutes: number) => ({ utcTimestampInMinutes: minutes, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 });
    server.barsOf.set('1:1', [bar(day + 500)]);
    server.barsOf.set('1:10', [bar(day + 240)]);
    server.barsOf.set('1:12', [bar(day - 1440)]);
    server.barsOf.set('1:13', [bar(day - 9 * 1440)]);
    server.barsOf.set('1:14', [bar(day - 60 * 1440)]);
    await provider.getCandles('EURUSD', '1m');
    const levels = (['1d', '1w', '1M'] as const).map((tf) => provider.getCandles('EURUSD', tf, { for: 'levels' }));
    await tick();
    // Another timeframe of the same symbol meanwhile: the levels are still wanted.
    const chart = provider.getCandles('EURUSD', '4h');
    const [d, w, m] = await Promise.all(levels);
    expect(d[0].time).toBe((day - 1440) * 60);
    expect(w[0].time).toBe((day - 9 * 1440) * 60);
    expect(m[0].time).toBe((day - 60 * 1440) * 60);
    expect((await chart)[0].time).toBe((day + 240) * 60);
    const periods = server.sent.filter((msg) => msg.payloadType === PT.GET_TRENDBARS_REQ).map((msg) => msg.payload.period);
    // The new chart's bars went ahead of the week's and month's, which were waiting.
    expect(periods.indexOf(10)).toBeLessThan(periods.indexOf(13));
    expect(periods.indexOf(10)).toBeLessThan(periods.indexOf(14));
  }, 15_000);

  it("drops the levels' bars once another symbol is asked for", async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60;
    server.bars.set(1, [{ utcTimestampInMinutes: hour - 60, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 }]);
    server.bars.set(41, [{ utcTimestampInMinutes: hour - 60, low: 400_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 }]);
    await provider.getCandles('EURUSD', '1m');
    const day = provider.getCandles('EURUSD', '1d', { for: 'levels' });
    const week = provider.getCandles('EURUSD', '1w', { for: 'levels' });
    await tick();
    const gold = provider.getCandles('XAUUSD', '1m');
    await expect(day).rejects.toThrow(/another symbol/i);
    await expect(week).rejects.toThrow(/another symbol/i);
    await expect(gold).resolves.toHaveLength(1);
    const periods = server.sent.filter((msg) => msg.payloadType === PT.GET_TRENDBARS_REQ).map((msg) => msg.payload.period);
    expect(periods).not.toContain(12);
    expect(periods).not.toContain(13);
  });

  it("a new chart in one panel drops only that panel's waiting requests, never another panel's", async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60;
    server.bars.set(1, [{ utcTimestampInMinutes: hour - 60, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 }]);
    server.bars.set(41, [{ utcTimestampInMinutes: hour - 60, low: 400_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 }]);
    // Two panels open at once (gold next to the euro), then the second one changes its chart.
    const left = provider.getCandles('EURUSD', '1m', { panel: 0 });
    const right = provider.getCandles('XAUUSD', '1m', { panel: 1 });
    const rightAgain = provider.getCandles('XAUUSD', '1m', { panel: 1 });
    await expect(left).resolves.toHaveLength(1);
    await expect(right).rejects.toThrow(/newer chart/);
    await expect(rightAgain).resolves.toHaveLength(1);
    // Each panel's levels stay while another panel moves to another symbol.
    const leftDay = provider.getCandles('EURUSD', '1d', { for: 'levels', panel: 0 });
    await tick();
    const other = provider.getCandles('XAUUSD', '1m', { panel: 1 });
    await expect(leftDay).resolves.toBeDefined();
    await expect(other).resolves.toHaveLength(1);
    // And older bars of one panel's chart are kept through another panel's new chart.
    const older = provider.getCandlesBefore('EURUSD', '1m', hour * 60, { panel: 0 });
    const moved = provider.getCandles('XAUUSD', '1m', { panel: 1 });
    await expect(older).resolves.toBeDefined();
    await expect(moved).resolves.toHaveLength(1);
  }, 15_000);

  it("a refresh of a chart's latest bars keeps its older bars still waiting", async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60;
    server.bars.set(1, [{ utcTimestampInMinutes: hour - 60, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 }]);
    await provider.getCandles('EURUSD', '1m', { panel: 1 });
    // Scrolled back (older bars on their way), then the live feed skipped a bar: a refresh.
    const older = provider.getCandlesBefore('EURUSD', '1m', hour * 60, { panel: 1 });
    const refresh = provider.getCandles('EURUSD', '1m', { panel: 1, for: 'refresh' });
    await expect(older).resolves.toBeDefined();
    await expect(refresh).resolves.toHaveLength(1);
    // A new chart in that panel still drops a refresh that has not gone yet.
    const stale = provider.getCandles('EURUSD', '1m', { panel: 1, for: 'refresh' });
    const next = provider.getCandles('EURUSD', '5m', { panel: 1 });
    await expect(stale).rejects.toThrow(/newer chart/);
    await expect(next).resolves.toBeDefined();
  }, 10_000);

  it("keeps an alert's bars through a change of chart, and they don't drop the chart's", async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60;
    server.bars.set(1, [{ utcTimestampInMinutes: hour - 60, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 }]);
    server.bars.set(41, [{ utcTimestampInMinutes: hour - 60, low: 400_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 }]);
    const chart = provider.getCandles('EURUSD', '1m');
    const alert = provider.getCandles('XAUUSD', '1m', { for: 'alert' });
    const alertDay = provider.getCandles('XAUUSD', '1d', { for: 'alert' });
    await expect(chart).resolves.toHaveLength(1);
    // Another chart while the alert's bars still wait: they are fetched all the same.
    const next = provider.getCandles('EURUSD', '1m');
    await expect(alert).resolves.toHaveLength(1);
    await expect(alertDay).resolves.toBeDefined();
    await expect(next).resolves.toHaveLength(1);
  }, 10_000);

  it("asks for the search's bars only after every chart's, levels' and alert's request, and drops them once the search moves on", async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60;
    const bar = (minutes: number, low = 109_000) => ({ utcTimestampInMinutes: minutes, low, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 });
    server.barsOf.set('41:9', [bar(hour - 120, 400_000), bar(hour - 60, 400_000)]);
    server.barsOf.set('41:5', [bar(hour - 10, 400_000), bar(hour - 5, 400_000)]);
    server.barsOf.set('1:1', [bar(hour - 1)]);
    server.barsOf.set('1:12', [bar(hour - 1440)]);
    server.barsOf.set('41:12', [bar(hour - 1440, 400_000)]);
    await provider.getCandles('EURUSD', '1m');
    // The search fills in (gold's hourly and 5-minute bars), then a level, an alert and a chart are asked for.
    let wanted = true;
    const searchHour = provider.recentBars('XAUUSD', '1h', 26, { keep: () => wanted });
    const searchMinutes = provider.recentBars('XAUUSD', '5m', 52, { keep: () => wanted });
    const level = provider.getCandles('EURUSD', '1d', { for: 'levels' });
    const alert = provider.getCandles('XAUUSD', '1d', { for: 'alert' });
    const chart = provider.getCandles('EURUSD', '1m');
    const got = await searchHour;
    expect(got.map((c) => c.time)).toEqual([(hour - 120) * 60, (hour - 60) * 60]);
    expect(got[0].close).toBe(4); // 4.0002 at gold's two decimals
    await Promise.all([level, alert, chart]);
    const sent = server.sent.filter((m) => m.payloadType === PT.GET_TRENDBARS_REQ).map((m) => `${m.payload.symbolId}:${m.payload.period}`);
    const at = (key: string) => sent.lastIndexOf(key);
    // The chart, its level and the alert all went before the search's first request.
    expect(at('1:1')).toBeLessThan(at('41:9'));
    expect(at('1:12')).toBeLessThan(at('41:9'));
    expect(at('41:12')).toBeLessThan(at('41:9'));
    // The search moved on before its second request's turn: dropped, never sent.
    wanted = false;
    await expect(searchMinutes).rejects.toThrow(/search no longer needs it/);
    expect(sent).not.toContain('41:5');
  }, 15_000);

  it('lists its markets for the search in the broker’s order, with their names', async () => {
    const { provider } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    expect(await provider.markets()).toEqual([
      { symbol: 'EURUSD', name: 'Euro vs US Dollar', decimals: undefined },
      { symbol: 'XAUUSD', name: 'Gold vs US Dollar', decimals: undefined },
    ]);
  });

  it('builds the current week from finished days, hours and minutes after the last finished week', async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const now = Date.now() / 60_000; // 10:30 UTC, in minutes
    const day = Math.floor(now / 1440) * 1440; // today, in minutes
    const hour = Math.floor(now / 60) * 60;
    const weekStart = day - 2 * 1440;
    server.barsOf.set('1:13', [{ utcTimestampInMinutes: weekStart - 7 * 1440, low: 108_000, deltaOpen: 10, deltaHigh: 500, deltaClose: 300, volume: 50 }]);
    server.barsOf.set('1:12', [
      { utcTimestampInMinutes: weekStart - 1440, low: 107_000, deltaOpen: 0, deltaHigh: 0, deltaClose: 0, volume: 1 }, // last week: left out
      { utcTimestampInMinutes: weekStart, low: 108_200, deltaOpen: 100, deltaHigh: 300, deltaClose: 200, volume: 10 },
      { utcTimestampInMinutes: weekStart + 1440, low: 108_300, deltaOpen: 100, deltaHigh: 200, deltaClose: 100, volume: 10 },
      { utcTimestampInMinutes: day, low: 100_000, deltaOpen: 0, deltaHigh: 0, deltaClose: 0, volume: 99 }, // today, still being made: not used
    ]);
    server.barsOf.set('1:9', [
      { utcTimestampInMinutes: day, low: 108_350, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 3 },
      { utcTimestampInMinutes: hour - 60, low: 108_000, deltaOpen: 200, deltaHigh: 900, deltaClose: 600, volume: 4 }, // the day's high: 1.089
    ]);
    server.barsOf.set('1:1', [
      { utcTimestampInMinutes: hour, low: 108_500, deltaOpen: 0, deltaHigh: 20, deltaClose: 10, volume: 1 },
      { utcTimestampInMinutes: hour + 29, low: 107_900, deltaOpen: 50, deltaHigh: 60, deltaClose: 40, volume: 2 }, // the week's low and the close
    ]);
    const candles = await provider.getCandles('EURUSD', '1w');
    expect(candles).toHaveLength(2);
    expect(candles[1]).toEqual({ time: weekStart * 60, open: 1.083, high: 1.089, low: 1.079, close: 1.0794, volume: 30 });
  });

  it("starts the day's bar where the broker's days start (here 21:00 UTC), not at midnight", async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const now = Date.now() / 60_000; // 10:30 UTC, in minutes
    const evening = Math.floor(now / 1440) * 1440 - 180; // yesterday 21:00
    const hour = Math.floor(now / 60) * 60;
    server.barsOf.set('1:12', [
      { utcTimestampInMinutes: evening - 2 * 1440, low: 108_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 },
      { utcTimestampInMinutes: evening - 1440, low: 108_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 },
    ]);
    server.barsOf.set('1:9', [
      { utcTimestampInMinutes: evening - 60, low: 100_000, deltaOpen: 0, deltaHigh: 0, deltaClose: 0, volume: 1 }, // the day before: left out
      { utcTimestampInMinutes: evening, low: 108_100, deltaOpen: 10, deltaHigh: 40, deltaClose: 30, volume: 2 },
      { utcTimestampInMinutes: hour - 60, low: 108_050, deltaOpen: 20, deltaHigh: 90, deltaClose: 60, volume: 3 },
    ]);
    server.barsOf.set('1:1', [{ utcTimestampInMinutes: hour + 5, low: 108_120, deltaOpen: 0, deltaHigh: 10, deltaClose: 5, volume: 1 }]);
    const candles = await provider.getCandles('EURUSD', '1d');
    expect(candles).toHaveLength(3);
    expect(candles[2]).toEqual({ time: evening * 60, open: 1.0811, high: 1.0814, low: 1.0805, close: 1.08125, volume: 6 });
  });

  it('gives watchlist quotes with the change since the last session close', async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const quotes: { symbol: string; price: number; changePct: number; decimals?: number }[] = [];
    const stop = provider.watchQuotes(['EURUSD', 'NOPE', 'XAUUSD'], (q) => quotes.push(q));
    for (let i = 0; i < 6; i++) await tick();
    server.spot({ symbolId: 41, bid: 352_000_000, sessionClose: 350_000_000 });
    server.spot({ symbolId: 41, ask: 352_010_000 }); // no new bid: the last one stands
    expect(quotes).toHaveLength(2);
    expect(quotes[0]).toEqual({ symbol: 'XAUUSD', price: 3520, changePct: expect.closeTo(0.5714, 3), decimals: 2 });
    stop();
  });

  it('finds a connection that died without closing and asks again on a new one, long before the 30 s timeout', async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60;
    server.barsOf.set('1:9', [{ utcTimestampInMinutes: hour - 60, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 }]);
    await provider.getCandles('EURUSD', '1h');
    expect(server.sockets).toHaveLength(1);
    // The network changes: the socket stays "open" but nothing gets through any more.
    server.sockets[0].dead = true;
    vi.setSystemTime(Date.now() + 1000); // a second on (more would look like a wake from sleep)
    const started = performance.now();
    const candles = await provider.getCandles('EURUSD', '1h');
    expect(candles[0].time).toBe((hour - 60) * 60);
    expect(server.sockets).toHaveLength(2);
    expect(server.sockets[0].readyState).toBe(3);
    // Found dead in about 5 s (2.5 s unanswered, then 2.5 s for the check), not after 30.
    expect(performance.now() - started).toBeLessThan(8000);
  }, 10_000);

  it('a slow answer on a live connection is waited for, the connection kept', async () => {
    const { provider, server } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    const hour = Math.floor(Date.now() / 3_600_000) * 60;
    server.barsOf.set('1:9', [{ utcTimestampInMinutes: hour - 60, low: 109_000, deltaOpen: 10, deltaHigh: 50, deltaClose: 20, volume: 9 }]);
    await provider.getCandles('EURUSD', '1h');
    vi.setSystemTime(Date.now() + 1000); // a second on (more would look like a wake from sleep)
    // Trendbars take 3 s; the version check is answered at once.
    const answer = server.answer.bind(server);
    server.answer = (socket, msg) => {
      if (msg.payloadType === PT.GET_TRENDBARS_REQ) setTimeout(() => answer(socket, msg), 3000);
      else if (msg.payloadType === PT.VERSION_REQ) socket.receive({ clientMsgId: msg.clientMsgId, payloadType: 2105, payload: { version: '100' } });
      else answer(socket, msg);
    };
    const candles = await provider.getCandles('EURUSD', '1h');
    expect(candles[0].time).toBe((hour - 60) * 60);
    expect(server.sockets).toHaveLength(1);
  }, 15_000);

  it('forgets a sign-in cTrader no longer accepts', async () => {
    const { provider, server, storage } = setup({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 30 * 86400_000, accountId: 77 });
    server.fail[PT.ACCOUNT_AUTH_REQ] = 'CH_ACCESS_TOKEN_INVALID';
    let changed = 0;
    provider.account.onChange(() => changed++);
    await expect(provider.getCandles('EURUSD', '1h')).rejects.toThrow(/nope/);
    await tick();
    expect(storage.saved).toBeNull();
    expect(provider.account.isConnected()).toBe(false);
    expect(changed).toBe(1);
  });
});
