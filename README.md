# ChartDesk

[![CI](https://github.com/smugliankas/chartdesk/actions/workflows/ci.yml/badge.svg)](https://github.com/smugliankas/chartdesk/actions/workflows/ci.yml)

> A free, open-source charting app with **unlimited drawings**.
> Runs on your own computer, and you bring your own data.

**[Open ChartDesk in your browser →](https://smugliankas.github.io/chartdesk/)** Nothing to install.

![ChartDesk: gold on 15 minutes with ICT killzones, the previous day's high and low, a fair value gap and a long position, next to a watchlist](docs/showcase/ict-gold.png)

Tired of drawing limits, indicator caps and paywalls on your charting platform? This app
gives you candlestick charts and drawing tools with no limits, and your drawings stay on
your machine.

## Features

- Candlestick chart with volume; timeframes 1m, 5m, 15m, 30m, 1H, 4H, 1D, 1W and 1M
- Older history loads automatically as you scroll left
- Indicators: Moving Averages (MA and EMA lines in one, each turned on or off in its settings),
  Bollinger Bands, VWAP, Volume Profile (visible range), Supertrend, RSI, MACD, Stochastic and ATR (each in its own pane), Sessions (Asia, London and New York boxes) and
  ICT Killzones, in a time zone of your choice, and the previous day's, week's and month's high
  and low (PDH/PDL, PWH/PWL, PMH/PML), each with its own settings. Values show next
  to the chart and follow the crosshair; worked out like TradingView's, so they match side by side
- Crypto, forex, gold, oil, stock indices (Nasdaq-100, S&P 500) and stocks with no account:
  Binance, plus Bybit, Binance and Hyperliquid perpetual futures on traditional markets; one symbol search across all sources (picking
  a result switches the source), plain names, live updates
- Chart tabs, like TradingView's: one symbol and timeframe each, in any order, back when you
  reopen the app
- Watchlist with live prices and 24h change, mixing symbols from several sources; click a
  symbol to open it
- Price alerts with sound, desktop notification and on-screen message; set from the bell menu,
  the bell next to the price scale (it opens a small menu, so a stray click sets nothing),
  `Alt/⌥` + `A`, or on a horizontal or sloped line. Watched for all symbols while ChartDesk is open
- Indicator alerts from the bell on an indicator's row: price crossing an EMA, VWAP, Supertrend
  or PDH/PDL, RSI crossing 70 or 30, MACD crossing its signal…, as it happens or at bar close
- Alerts to Telegram too, through a bot of your own (Settings → Telegram)
- Countdown to bar close in the last-price label (can be turned off in the settings)
- Drawing tools: trend line, ray, extended line, arrow, horizontal line and ray, vertical line,
  cross line, Fibonacci retracement and trend-based extension, parallel channel, rectangle, brush, long/short position,
  price range, date range, text notes. Grouped in the toolbar like TradingView
- Drawings list: see every drawing on a symbol; select, hide, lock or delete it
- Measure tool (`Shift` + click): price change, %, bars and time between two points
- **No limit on the number of drawings** (stored in the browser's database, tested with tens of thousands)
- Bar replay: pick a bar and play the chart forward from it, at your speed or bar by bar
- Trading in replay: buy and sell while the past plays (at the market or at a price, with a
  stop loss and an optional target, both draggable on the chart), sized by the dollars you risk; results in dollars and R,
  with win rate, profit factor and the deepest fall, and every session kept to look back on.
  A long or short position drawing becomes an order from its right-click menu
- Show a drawing only on the timeframes you choose (e.g. 4H and above)
- Drawing styles: color, line width, solid/dashed/dotted lines, text size. Each tool remembers the last style you used
- Drawing templates (e.g. a dashed "FVG" box, a dotted "Liquidity" line) and text on lines and boxes, placed above, on or below, at the start, middle or end
- Magnet mode: snap points to a bar's open, high, low or close
- Undo / redo, select, drag (whole drawing or one handle), delete with `Del`
- Right-click menu, copy / paste / duplicate, lock drawings, hide all drawings
- Chart image: download as PNG or copy to paste anywhere
- Backup and restore of drawings, alerts, watchlist, indicators, chart tabs and settings (never sign-ins or the Telegram bot token)
- Nudge with the arrow keys; `Shift` keeps lines horizontal, vertical or at 45°
- Drawings are saved per symbol and stay in place when you switch timeframes
- Log scale, auto-fit and "scroll to latest bar" controls; show/hide volume
- Chart settings: dark and light themes, candle colors, borders and wicks, background, grid lines,
  scale text color and size
- Times shown in your local time zone

### Screenshots

Trading in bar replay, with results in R and dollars:

![Bar replay on NAS100 with four closed trades, one open with its stop and target on the chart, and the Trades view](docs/showcase/replay-trading.png)

Supertrend and Volume Profile on the chart, RSI and MACD in their own panes:

![NAS100 hourly chart with Supertrend, Volume Profile, RSI and MACD](docs/showcase/indicators.png)

The prices in these pictures are made up (`npm run showcase` makes them again).

### Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `Alt/⌥` + `T` `H` `J` `V` `C` | Trend line, horizontal line, horizontal ray, vertical line, cross line |
| `Alt/⌥` + `R` `F` `L` `S` `N` `M` `B` | Rectangle, Fibonacci, long, short, text, measure, brush |
| `/` | Indicators: search and add one |
| `Alt/⌥` + `A` | Alert at the cursor price |
| Hold `⌘` (Mac) / `Ctrl` | Magnet while drawing: drawing points snap to open/high/low/close |
| `⌘/Ctrl` + click | Add a drawing to the selection, or take it out |
| `⌘/Ctrl` + drag | Select every drawing in an area |
| `⌘/Ctrl` + `A` | Select all drawings |
| `Shift` + click | Measure |
| Hold `Shift` while drawing a line | Horizontal, vertical or 45° |
| `⌘/Ctrl` + `C` / `V` / `D` | Copy, paste, duplicate the selected drawing |
| Arrow keys (`Shift` for ×10) | Move the selected drawings |
| Right-click | Drawing or chart menu |
| `⌥⌘S` / `Ctrl` + `Alt` + `S` | Download chart image |
| `⇧⌘S` / `Ctrl` + `Shift` + `S` | Copy chart image |
| `Esc` | Cursor / cancel (in full screen: exits when there is nothing to cancel) |
| `⇧F` / `Shift` + `F` | Full screen |
| `⇧A` / `Shift` + `A` | Auto-fit the price scale on / off |
| `Space` | Replay: play / pause |
| `⇧→` / `Shift` + `→` | Replay: next bar |
| `Del` / `Backspace` | Delete the selected drawings |
| `⌘/Ctrl` + `Z`, `⌘/Ctrl` + `Shift` + `Z` | Undo, redo |
| Double-click a text note | Edit it |
| Type a letter or digit on the chart | Symbol search |
| `?` | The list of shortcuts |

## Data sources

| Source | Markets | Notes |
| --- | --- | --- |
| **Binance (crypto)** | Crypto | Spot market. Public data, no account or API key. Live updates. |
| **cTrader** (desktop app) | Whatever your broker offers: forex, metals, indices, commodities | Your own broker's prices, live. Sign in with your cTrader ID (a free demo account works). Read-only. |
| **Hyperliquid** | Indices (NAS100, US500, JPN225), forex (EURUSD, GBPUSD, USDJPY), gold, silver, oil, US and Asian stocks | trade.xyz perpetual futures, named as brokers do (XAUUSD, USOIL). Public data, no account. Live updates. Only the latest 5,000 bars of each timeframe (1 minute: about 3½ days; 1 hour: about 7 months). |
| **Bybit TradFi** | Forex (EUR/USD, GBP/USD, USD/JPY…), gold, silver, oil, US stocks and ETFs | Perpetual futures. Public data, no account. Live updates. |
| **Binance TradFi** | Gold, silver, oil, US, Hong Kong and Korean stocks | Perpetual futures. Public data, no account. Live updates. |
| **CSV file** | Anything | MetaTrader 5 exports and most generic OHLC CSVs. Higher timeframes are built from the file. |
| FOREX.com | Forex, indices, metals | Planned (needs your own FOREX.com account). |

The TradFi sources and Hyperliquid show perpetual futures that follow the real market, not the market
itself. They trade around the clock, so there are candles at night and on weekends when the
real market is closed, and the price can be a little off the broker quote (for EUR/USD,
about 10 to 20 pips while we tested).

### Getting a CSV from MetaTrader 5

1. In MT5, open **View → Symbols** (`Ctrl+U`).
2. Go to the **Bars** tab, choose the symbol, timeframe and date range, and click **Request**.
3. Click **Export Bars** and save the file.
4. In the app, choose **CSV file → Open CSV…**.

Other CSVs work too if the first row is a header with a date/time column plus
`open`, `high`, `low`, `close` (and optionally `volume`). Times without a time zone are read as UTC.

## Quick start

The easiest way is the hosted version: **https://smugliankas.github.io/chartdesk/**. It runs
entirely in your browser; market data comes straight from the source to you, and your drawings
are saved in your browser (export a backup from ⚙ Settings now and then).

To run it from the source code instead (requires [Node.js](https://nodejs.org) 20 or newer):

```bash
npm install
npm run dev
```

Then open the address shown in the terminal (usually http://localhost:5173).

To run the checks that also run on GitHub:

```bash
npm run typecheck
npm test        # unit tests
npm run e2e     # click-through tests in a real browser, with made-up market data (no network)
```

The click-through tests need Playwright's browser once: `npx playwright install chromium`.

## Desktop app

ChartDesk also runs as an app on macOS and Windows: the same app in its own window, with
a native full screen and a real "Save as" dialog for chart images and backups. Installers are
on the [Releases](https://github.com/smugliankas/chartdesk/releases) page (a `.dmg` for macOS,
Apple Silicon and Intel; an `.msi` or `.exe` for Windows).

The builds are not signed yet (Windows signing through the SignPath Foundation is on its way,
see [Code signing policy](#code-signing-policy)), so the system warns the first time you open them:

- **macOS:** open ChartDesk once and close the warning. Then go to **System Settings →
  Privacy & Security**, scroll down to "ChartDesk was blocked" and click **Open Anyway**.
  If macOS says the app "is damaged", run `xattr -dr com.apple.quarantine /Applications/ChartDesk.app`
  in Terminal once.
- **Windows:** on "Windows protected your PC", click **More info**, then **Run anyway**.

**Updates:** the desktop app looks for a new version when it starts (and every few hours). When
there is one, a card offers to install it; the app restarts with the new version, and your
drawings and settings stay. Settings → Updates shows the version and checks by hand. Updates
are signed, and the app installs only ones signed with ChartDesk's own key.

**Alerts with the window closed:** ChartDesk checks alerts itself, on the live prices it
receives, so they work while it runs. With alerts waiting, closing the window leaves the app
running in the menu bar (macOS) or the notification area (Windows); its icon opens it again or
quits it. Fired alerts still sound, show and go to Telegram. Settings → Alerts turns this off.
(The web version watches alerts only while its tab is open.)

To run the desktop app from the source code, install [Rust](https://rustup.rs) once, then:

```bash
npm install
npm run desktop          # opens the app; changes to the code show up right away
npm run desktop:build    # makes the installer for this computer (in src-tauri/target/release/bundle)
```

Installers for both systems are built on GitHub: push a version tag (`git tag v0.3.0 && git push --tags`)
and they appear in a draft release, or run **Actions → Desktop app → Run workflow** for a test build.
Publishing the release makes it the update for every installed app. The build signs the updates
with the key in the `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
repository secrets (made once with `npx tauri signer generate`); building installers on your
own computer needs the same two as environment variables.

### cTrader in your own build

The cTrader source needs a cTrader Open API app ([openapi.ctrader.com](https://openapi.ctrader.com/apps),
redirect URL `http://localhost:5174/callback`). Its id and secret are built into the desktop app but
never kept in the repository: put them in `src-tauri/.ctrader.env` (git ignores it),

```
CTRADER_CLIENT_ID=...
CTRADER_CLIENT_SECRET=...
```

or, for the installers built on GitHub, in the repository's secrets `CTRADER_CLIENT_ID` and
`CTRADER_CLIENT_SECRET` (Settings → Secrets and variables → Actions). Without them the app works
as before and cTrader says it isn't set up.

## Adding a data source

Every data source implements one small interface, `DataProvider` in
[`src/providers/types.ts`](src/providers/types.ts):

```ts
interface DataProvider {
  id: string;
  name: string;
  freeSymbolInput: boolean;
  getCandles(symbol: string, tf: Timeframe): Promise<Candle[]>;
  getCandlesBefore?(symbol: string, tf: Timeframe, beforeTime: number): Promise<Candle[]>; // older history
  subscribe?(symbol: string, tf: Timeframe, onCandle: (c: Candle) => void): () => void;   // live updates
  searchSymbols?(query: string): Promise<SymbolInfo[]>;                                    // symbol search
  watchQuotes?(symbols: string[], onQuote: (q: Quote) => void): () => void;              // watchlist prices
}
```

Implement it, register it in [`src/providers/index.ts`](src/providers/index.ts), and it shows up in the UI.
Pull requests for new sources are welcome.

Data always goes from the source straight to your own machine. This project does not
run a server or redistribute anyone's market data.

## Project structure

```
src/
  main.ts                    puts the app together: chart, top bar, loading data
  app/                       settings, status line, small DOM helpers
  chart/ChartController.ts   chart, series, time ↔ bar-index mapping
  drawings/                  drawing tools (model, geometry, rendering, mouse handling, storage)
  providers/                 data sources (Binance, Bybit, Hyperliquid, cTrader, CSV)
  alerts/                    price and indicator alerts (checking, drawing on the chart, notifications)
  ui/                        toolbar, symbol search, watchlist, menus and dialogs
tests/                       unit tests (npm test)
e2e/                         click-through tests in a browser (npm run e2e)
src-tauri/                   desktop app (Tauri): window, installers, save dialog
```

## Roadmap

Done:

- [x] Forex, gold and stocks without an account (Bybit and Binance perpetual futures)
- [x] Stock indices (Nasdaq-100, S&P 500) without an account (Hyperliquid, v0.9)
- [x] Export/import drawings (Settings → Backup)
- [x] cTrader: your own broker's prices (desktop app)
- [x] Desktop app (Tauri) for Windows and macOS, with automatic updates
- [x] Alerts to Telegram, through your own bot
- [x] Trading in bar replay, with results in R and dollars and every session kept (v0.6)
- [x] Alerts that keep working with the desktop window closed (v0.6)
- [x] Click-through tests on every push; one scale of text sizes (v0.6)

Next, release by release (each one passes the security and license checks first):

- **v0.7** (released): chart tabs · previous day/week/month high and low ·
  Fibonacci extension · dragging a replay trade's stop and target on the chart
- **v0.8** (released): MACD · Stochastic · ATR · Supertrend · Volume Profile · indicator alerts
- **v0.9** (released): Hyperliquid (indices, gold, forex with no account) · a README showcase
- **Launch**: telling traders about ChartDesk
- Later: Turkish · signed installers

## Code signing policy

Windows releases are to be signed with free code signing provided by
[SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org)
(application in progress; until then the builds are unsigned).

- Only the installers built by the [Desktop app](.github/workflows/desktop.yml) workflow on
  GitHub Actions, from this repository's own source code, are signed. Nothing built on a
  personal computer is.
- Committers and reviewers: [smugliankas](https://github.com/smugliankas)
- Approvers: [smugliankas](https://github.com/smugliankas)

## Privacy

ChartDesk has no server and collects no data about you. Your drawings, alerts, watchlist and
settings stay on your own computer.

The app talks only to the market data services you choose to use, to load prices: Binance,
Bybit, Hyperliquid and, in the desktop app, cTrader. Signing in to cTrader happens on cTrader's own page;
the sign-in token is kept on your computer and sent only to cTrader. This program will not
transfer any other information to other networked systems unless specifically requested by
the user.

## License

Copyright © 2026 smugliankas

ChartDesk is free software, licensed under the **GNU Affero General Public License v3.0**
(`AGPL-3.0-only`). See [LICENSE](LICENSE).

In short: you can use, study, change and share it. If you share a modified version, or run one
as a website or service for other people, you must make your source code available under the
same license. ChartDesk stays free, and so does every version built on it.

## Security and licenses

No release goes out with a known security problem or a license that doesn't fit the AGPL.
`.github/workflows/security.yml` checks, on every push, every Monday and before each release
build (the desktop build waits for it):

- the JavaScript packages with `npm audit` (any level fails, development tools included);
- the desktop app's Rust crates with [cargo-deny](https://github.com/EmbarkStudios/cargo-deny):
  RustSec security advisories, licenses, and where crates come from (`deny.toml`);
- that every package going into the app has an allowed license, and that
  `public/THIRD_PARTY_LICENSES.txt` is up to date.

`public/THIRD_PARTY_LICENSES.txt` lists every package the app is built with (JavaScript, and Rust
for macOS and Windows) with its license text, as MIT, Apache and BSD ask; the app shows it under
**About → Third-party licenses**. After changing dependencies, run `npm run licenses` and commit
the file. For a quick local look at the Rust advisories: `python3 scripts/audit-rust.py`.

The app runs under a Content Security Policy: it loads only its own code, fonts and styles,
and connects only to the market data sources (and Telegram). The policy is kept in
`src-tauri/tauri.conf.json`; the web build gets the same as a `<meta>` tag (`vite.config.ts`),
and the click-through tests fail on anything it blocks. A new data source has to be added there.

Found a security problem? Please report it privately through GitHub (Security → Report a
vulnerability) rather than in a public issue.

## Credits

ChartDesk was designed and is maintained by [smugliankas](https://github.com/smugliankas), and built with the help of Claude
(Anthropic), an AI assistant.

Charts are rendered with [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/)
(Apache 2.0).

TradingView Lightweight Charts™ Copyright © 2025 TradingView, Inc. https://www.tradingview.com/

The attribution and link are also shown in the app's **About** dialog (ⓘ button), as the library's license requires.

Icons from [Remix Icon](https://remixicon.com/) 4.6.0 (Apache 2.0, see `LICENSES/RemixIcon.txt`);
the [Roboto](https://fonts.google.com/specimen/Roboto) font (SIL Open Font License 1.1).
Every other package and its license: `public/THIRD_PARTY_LICENSES.txt`.

This project is not affiliated with or endorsed by TradingView.
