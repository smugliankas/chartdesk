# ChartDesk

[![Latest release](https://img.shields.io/github/v/release/smugliankas/chartdesk)](https://github.com/smugliankas/chartdesk/releases/latest)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)

> Free, open-source charts for traders: **unlimited drawings**, ICT tools, and a bar replay
> you can trade in. No account, no subscription, no server: everything stays on your computer.

<p>
  <a href="https://smugliankas.github.io/chartdesk/"><img src="docs/buttons/open-in-browser.svg" alt="Open in your browser" height="44"></a>
  &nbsp;
  <a href="https://github.com/smugliankas/chartdesk/releases/latest"><img src="docs/buttons/download.svg" alt="Download for macOS and Windows" height="44"></a>
</p>

Nothing to install in the browser; the desktop app adds cTrader and alerts with the window closed.

![ChartDesk: gold on 15 minutes with ICT killzones, the previous day's high and low, a fair value gap and a long position, next to a watchlist](docs/showcase/ict-gold.png)

Tired of drawing limits, indicator caps and paywalls on your charting platform? ChartDesk gives
you candlestick charts, drawing tools and indicators with no limits. It is made for traders who
work with ICT and Smart Money concepts (killzones, the previous day's high and low, fair value
gaps, liquidity), and it follows TradingView's habits, so it feels familiar from the first click.

## What it does

### Markets and data

- Crypto, forex, gold, silver, oil, stock indices (NAS100, US500, JPN225) and stocks with **no
  account**: Binance, Hyperliquid, and Bybit's and Binance's futures on traditional markets.
  Live prices.
- **Your own broker's prices through cTrader** (desktop app): every forex pair, metal and index
  your broker offers, live. A free demo account is enough.
- Your own files: MetaTrader 5 exports and other CSVs.
- One symbol search across every source, with plain names ("gold", "nasdaq"): filter by crypto,
  forex, indices, commodities or stocks, browse a source or your watchlist, and see each market's
  price, 24h change, a small chart and the same market on your other sources before you open it.
- **Top gainers and losers** over the last hour, 4 hours, day or week, across every source
  (cTrader included, filled in quietly in the background without slowing your charts).
- Timeframes from 1 minute to 1 month; older history loads as you scroll left.
- Candles, Heikin Ashi, bars, a line or an area, per chart. Only the drawing changes: prices,
  indicators, alerts and replay trades stay on the real bars.
- Charts you opened before appear at once, from a small store of their latest bars on your
  computer (at most 40 MB, see Settings → Backup); the newest bars follow a moment later.
- Chart tabs, and a watchlist with live prices and 24h change, in sections of your own.
- **Two or four charts side by side** in one tab: one symbol from 4h down to 1m, or gold next to
  silver for SMT. Each chart has its own indicators; drawings follow the symbol into every chart
  of it. The crosshair, the time, the symbol and the timeframe can be linked; the lines between
  the charts drag; one chart can be maximized for a moment (`Alt/⌥` + `Enter`).
- Every symbol with a small icon: an index's flag, a forex pair's two flags, a coin's logo, and
  tiles of our own for gold, silver, oil, gas and stocks (the ticker where there is room).
- In the desktop app, tabs from the keyboard: `⌘1`…`⌘9`, `Ctrl+Tab`, `⌘T`, `⌘W` (`Ctrl` on Windows).

### Drawing

- **No limit on the number of drawings** (tested with tens of thousands). They are kept per
  symbol and stay in place when you switch timeframes.
- Trend line (with an info option: price change, bars, time and angle), ray, extended line,
  arrow, path (an expected route, click by click), horizontal line and ray, vertical and cross
  line, Fibonacci retracement and trend-based extension, parallel channel, rectangle, brush,
  highlighter, long/short position, price, date, and date and price range, **fixed range and
  anchored volume profile** (the volume of the bars between two points you pick, or from a bar
  to the latest, with its POC and value area), **anchored VWAP** with standard deviation bands,
  text, notes, callouts, price labels, and arrow marks on a candle (for a sweep or a BOS).
- Templates (a dashed "FVG" box, a dotted "Liquidity" line), text on lines and boxes, and a
  magnet that snaps to a bar's open, high, low or close.
- Show a drawing only on the timeframes you choose (for example 4H and above).
- Select several, copy, paste, lock, hide, undo and redo; a list of every drawing on a symbol;
  a measure tool (`Shift` + click).

### Indicators

- **ICT Killzones** and **Sessions** (Asia, London, New York) in a time zone you choose; the
  previous day's, week's and month's **high and low** (PDH/PDL, PWH/PWL, PMH/PML); a
  **Session Volume Profile** for each Asia, London and New York session, with its POC and
  value area.
- Moving averages (MA and EMA), Bollinger Bands, VWAP, Supertrend and Volume Profile (visible
  range) on the chart; RSI, MACD, Stochastic and ATR in their own panes.
- Worked out like TradingView's, so the values match side by side.

### Bar replay and trading

- Pick a bar and play the chart forward from it, at your speed or bar by bar.
- In a split layout every chart follows the replay's clock: the 4h bar forms as the 15m plays.
- **Trade while the past plays**: at the market or at a price, with a stop loss and a target you
  can drag on the chart, sized by the dollars you risk. A long or short position drawing becomes
  an order from its right-click menu.
- Results in dollars and R, with win rate, profit factor and the deepest fall; every session is
  kept to look back on.

### Alerts

- Price alerts with sound, desktop notification and an on-screen message: from the bell, on a
  horizontal or sloped line, or with `Alt/⌥` + `A`.
- **Indicator alerts**: price crossing an EMA, VWAP, Supertrend or the previous day's high or
  low, RSI crossing 70 or 30, MACD crossing its signal…, as it happens or at bar close.
- To Telegram too, through a bot of your own.
- In the desktop app they keep working with the window closed.

### On a phone or a tablet

- The browser version has a layout made for a finger. On a phone (and a tablet held upright) the
  chart gets the whole width: a header with the symbol, its price and the day's change, the
  timeframe, chart type and indicators, and a tab bar at the bottom: Draw (the tools in a tray,
  by group and by name), Watchlist, Alerts, Replay and More. Lists open as sheets over the chart's
  lower part, menus from the bottom, within the thumb's reach. Turned sideways, a tablet shows
  the desktop layout, used by finger.
- **Drawing with a finger**, as in TradingView's app: the tool's crosshair sits a little above
  your finger, so you see where the point goes; lift the finger to place it. Tap a drawing to
  select it, then drag it or its handles. Pinch and swipe move the chart.
- Everything else comes along: alerts, bar replay with its order ticket, two or four charts.

### Your data stays yours

- Drawings, alerts, watchlist and settings are kept on your computer only. Back them all up to
  one file and restore it on another computer (sign-ins and the Telegram bot token are never
  in it).
- Chart images: download as PNG or copy to paste anywhere (a split layout as one image).
- Dark and light themes; candle, background, grid and text colors; text size; a countdown to the
  bar's close. Settings shows a preview of the chart beside them, changing as you pick.
- In English or Turkish (Settings → Appearance → Language); the first start follows your
  computer's language.

### Screenshots

Marking up a setup: a fair value gap after London's sweep, and a long from it with the target
at the previous day's high:

![Drawing a rectangle over a fair value gap on gold, then placing a long position at its top and dragging the target to the previous day's high and the stop under the sweep](docs/showcase/drawing.webp)

Smooth scrolling and zooming, with a mouse wheel or a trackpad; the price scale follows:

![Gold on 15 minutes zooming out, scrolling back a day and returning, the price scale easing along](docs/showcase/smooth-zoom.webp)

Trading in bar replay: an order from the ticket, then the bars play until the target is hit:

![Bar replay on NAS100: a short placed from the order ticket, bars playing at 10x until the target is hit for +2R](docs/showcase/replay.webp)

Every trade in R and dollars:

![Bar replay on NAS100 with four closed trades, one open with its stop and target on the chart, and the Trades view](docs/showcase/replay-trading.png)

Four charts in one tab: gold on 4h and 15m (the same drawings in both), silver and NAS100 next
to them, the crosshair on the same moment in every chart:

![A split layout of four charts: gold on 4 hours and on 15 minutes with killzones and a fair value gap, silver on 15 minutes and NAS100 hourly, the crosshair at the same time in each](docs/showcase/split-layout.png)

Supertrend and Volume Profile on the chart, RSI and MACD in their own panes:

![NAS100 hourly chart with Supertrend, Volume Profile, RSI and MACD](docs/showcase/indicators.png)

The prices in these pictures are made up.

### Keyboard shortcuts

Press `?` in the app for the list.

<details>
<summary>All shortcuts</summary>

| Keys | Action |
| --- | --- |
| `Alt/⌥` + `T` `H` `J` `V` `C` | Trend line, horizontal line, horizontal ray, vertical line, cross line |
| `Alt/⌥` + `R` `F` `L` `S` `N` `M` `B` | Rectangle, Fibonacci, long, short, text, measure, brush |
| `Alt/⌥` + `P` `W` `U` `D` | Path, anchored VWAP, arrow mark up, arrow mark down |
| `Enter`, or a click on the last point | End a path |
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
| `Alt/⌥` + `Enter` | Maximize the chart in a split layout, and back |
| `⇧A` / `Shift` + `A` | Auto-fit the price scale on / off |
| Wheel over the price scale | Scale the prices (as dragging it does; auto-fit goes off) |
| `Space` | Replay: play / pause |
| `⇧→` / `Shift` + `→` | Replay: next bar |
| `Del` / `Backspace` | Delete the selected drawings |
| `⌘/Ctrl` + `Z`, `⌘/Ctrl` + `Shift` + `Z` | Undo, redo |
| Double-click a text note | Edit it |
| Type a letter or digit on the chart | Symbol search |
| `?` | The list of shortcuts |
| `⌘/Ctrl` + `1` … `8` | Desktop app: go to that tab |
| `⌘/Ctrl` + `9` | Desktop app: the last tab |
| `Ctrl` + `Tab`, `Ctrl` + `Shift` + `Tab` | Desktop app: next, previous tab |
| `⌘/Ctrl` + `T`, `⌘/Ctrl` + `W` | Desktop app: new tab, close the tab (the last one stays) |

</details>

## Data sources

| Source | Markets | Notes |
| --- | --- | --- |
| **Binance (crypto)** | Crypto | Spot market. Public data, no account or API key. Live updates. |
| **cTrader** (desktop app) | Whatever your broker offers: forex, metals, indices, commodities | Your own broker's prices, live. Sign in with your cTrader ID (a free demo account works). Read-only. |
| **Hyperliquid** | Indices (NAS100, US500, JPN225), forex (EURUSD, GBPUSD, USDJPY), gold, silver, oil, US and Asian stocks | trade.xyz perpetual futures, named as brokers do (XAUUSD, USOIL). Public data, no account. Live updates. Only the latest 5,000 bars of each timeframe (1 minute: about 3½ days; 1 hour: about 7 months). |
| **Bybit TradFi** | Forex (EUR/USD, GBP/USD, USD/JPY…), gold, silver, oil, US stocks and ETFs | Perpetual futures. Public data, no account. Live updates. |
| **Binance TradFi** | Gold, silver, oil, US, Hong Kong and Korean stocks | Perpetual futures. Public data, no account. Live updates. |
| **CSV file** | Anything | MetaTrader 5 exports and most generic OHLC CSVs. Higher timeframes are built from the file. |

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

## Desktop app

ChartDesk also runs as an app on macOS and Windows: the same app in its own window, with a
native full screen, a real "Save as" dialog, cTrader, and alerts that keep working with the
window closed. Installers are on the [Releases](https://github.com/smugliankas/chartdesk/releases/latest)
page: a `.dmg` for macOS (Apple Silicon and Intel), an `.msi` or `.exe` for Windows.

The builds are not signed yet (see [Code signing policy](#code-signing-policy)), so the system
warns the first time you open them:

- **macOS:** open ChartDesk once and close the warning. Then go to **System Settings →
  Privacy & Security**, scroll down to "ChartDesk was blocked" and click **Open Anyway**.
  If macOS says the app "is damaged", run `xattr -dr com.apple.quarantine /Applications/ChartDesk.app`
  in Terminal once.
- **Windows:** on "Windows protected your PC", click **More info**, then **Run anyway**.

**Updates:** the desktop app looks for a new version when it starts (and every hour). When
there is one, a card offers to install it; the app restarts with the new version, and your
drawings and settings stay. Settings → Updates shows the version, checks by hand and
installs what it finds. Updates are signed, and the app installs only ones signed with
ChartDesk's own key.

**Alerts with the window closed:** ChartDesk checks alerts itself, on the live prices it
receives, so they work while it runs. With alerts waiting, closing the window leaves the app
running in the menu bar (macOS) or the notification area (Windows); its icon opens it again or
quits it. Fired alerts still sound, show and go to Telegram. Settings → Alerts turns this off.
(The web version watches alerts only while its tab is open.)

## Roadmap

Recently released:

- **v0.11**: Session Volume Profile · Fixed range volume profile
- **v0.10**: symbol icons (flags, coins, badges) · tabs from the keyboard · a smooth brush
- **v0.9**: Hyperliquid (stock indices, gold and forex with no account) · day labels on the time
  scale at your own midnight
- **v0.8**: MACD · Stochastic · ATR · Supertrend · Volume Profile · indicator alerts
- **v0.7**: chart tabs · previous day/week/month high and low · Fibonacci extension · dragging a
  replay trade's stop and target on the chart
- **v0.6**: trading in bar replay · alerts with the desktop window closed

Next: more interface languages after Turkish, and signed installers. What changed in each version:
[CHANGELOG.md](CHANGELOG.md).

## Privacy

ChartDesk has no server and collects no data about you. Your drawings, alerts, watchlist and
settings stay on your own computer, and so do the latest bars of the charts you opened (kept
only so they appear at once).

The app talks only to:

- the market data services you choose to use, to load prices: Binance, Bybit, Hyperliquid and,
  in the desktop app, cTrader. Signing in to cTrader happens on cTrader's own page; the sign-in
  token is kept on your computer and sent only to cTrader;
- Telegram, only if you set up alerts to your own bot;
- GitHub, where the desktop app looks for updates.

This program will not transfer any other information to other networked systems unless
specifically requested by the user.

## Contributing and security

To run ChartDesk from its source code, build the desktop app or add a data source, see
[CONTRIBUTING.md](CONTRIBUTING.md). Pull requests are welcome.

No release goes out with a known security problem or a dependency whose license doesn't fit
the AGPL: every push and every release build is checked (details in
[CONTRIBUTING.md](CONTRIBUTING.md#security-and-license-checks)). Found a security problem?
Please report it privately through GitHub (Security → Report a vulnerability), not in a public
issue; see [SECURITY.md](SECURITY.md).

## License

Copyright © 2026 smugliankas

ChartDesk is free software, licensed under the **GNU Affero General Public License v3.0**
(`AGPL-3.0-only`). See [LICENSE](LICENSE).

In short: you can use, study, change and share it. If you share a modified version, or run one
as a website or service for other people, you must make your source code available under the
same license. ChartDesk stays free, and so does every version built on it.

### The name and the logo

The license covers the code, not the name: "ChartDesk" and its logo stay smugliankas's
(AGPL section 7, terms c and e). A modified version you share or run for others goes under a
name and logo of its own and does not present itself as ChartDesk; it says it is based on
ChartDesk and keeps the copyright notice. Using ChartDesk unchanged, and saying so, is always
fine.

## Code signing policy

The macOS and Windows builds are not signed yet. Signing for Windows will be asked of the
[SignPath Foundation](https://signpath.org) again once ChartDesk has more users; when it is
signed, these rules apply:

- Only the installers built by the [Desktop app](.github/workflows/desktop.yml) workflow on
  GitHub Actions, from this repository's own source code, are signed. Nothing built on a
  personal computer is.
- Committers and reviewers: [smugliankas](https://github.com/smugliankas)
- Approvers: [smugliankas](https://github.com/smugliankas)

## Credits

ChartDesk was designed and is maintained by [smugliankas](https://github.com/smugliankas), and built with the help of Claude
(Anthropic), an AI assistant.

Charts are rendered with [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/)
(Apache 2.0).

TradingView Lightweight Charts™ Copyright © 2025 TradingView, Inc. https://www.tradingview.com/

The attribution and link are also shown in the app's **About** dialog (ⓘ button), as the library's license requires.

Icons from [Remix Icon](https://remixicon.com/) 4.6.0 (Apache 2.0, see `LICENSES/RemixIcon.txt`);
the [Roboto](https://fonts.google.com/specimen/Roboto) font (SIL Open Font License 1.1);
coin icons from [cryptocurrency-icons](https://github.com/spothq/cryptocurrency-icons) (CC0);
the simplified flags and the tiles for metals, energy and stocks are our own.
Every other package and its license: `public/THIRD_PARTY_LICENSES.txt`.

This project is not affiliated with or endorsed by TradingView.
