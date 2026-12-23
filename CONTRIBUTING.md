# Contributing to ChartDesk

How to run ChartDesk from its source code, test it, build the desktop app and add a data
source. For what the app does, see the [README](README.md). Pull requests are welcome, new
data sources especially (only ones whose terms allow an app like this to show their data).

## Running it

To run ChartDesk from the source code (requires [Node.js](https://nodejs.org) 20 or newer):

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

The screenshots and short animations in the README are made the same way, from made-up prices
(`showcase/market.ts`), into `docs/showcase/`: run `npm run showcase` after a change that
shows on them. The animations (animated WebP, `showcase/motion.shot.ts`) need `img2webp` from
libwebp (`brew install webp` on a Mac); without it they are skipped.

## The desktop app

To run the desktop app from the source code, install [Rust](https://rustup.rs) once, then:

```bash
npm install
npm run desktop          # opens the app; changes to the code show up right away
npm run desktop:build    # makes the installer for this computer (in src-tauri/target/release/bundle)
```

Installers for both systems are built on GitHub: push a version tag (`git tag vX.Y.Z && git push origin vX.Y.Z`)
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
  markets?(): Promise<MarketInfo[]>;                                                     // the search's lists, busiest first
  recentBars?(symbol: string, tf: Timeframe, count: number, opts?: { keep?: () => boolean }): Promise<Candle[]>;
}
```

`markets` and `recentBars` feed the symbol search ([`src/search/`](src/search/marketData.ts)):
the list of markets (with price and 24h change where one request gives them all), and a few
latest bars for the small charts, the 1h/4h/7d changes and the top gainers and losers. A source
that answers one request at a time should check `keep()` before a request's turn and drop it
when false: the search no longer needs it (cTrader runs them after every chart request).

Implement it, register it in [`src/providers/index.ts`](src/providers/index.ts), and it shows up in the UI.
Pull requests for new sources are welcome.

A source needs nothing for charts to appear at once: the app keeps the latest bars of each chart
`getCandles` gave it ([`src/providers/candleCache.ts`](src/providers/candleCache.ts), its own
IndexedDB database, at most 5,000 bars a chart and 40 MB in all), draws a chart opened before
from there, and merges the fresh `getCandles` bars over it when they reach back to the cached
ones (otherwise they replace them).

Data always goes from the source straight to your own machine. This project does not
run a server or redistribute anyone's market data.

## Translating

Every text in the interface comes from `t('area.key', { name })` in
[`src/i18n/`](src/i18n/index.ts). English is the source: one file per area in `src/i18n/en/`
(settings, drawings, indicators, alerts, trading…). Each other language has the same files in
its own folder (`src/i18n/tr/`), typed against English, so `npm run typecheck` fails on a
missing or extra key, and `tests/i18n.test.ts` fails when a translation drops or adds a
`{placeholder}`. A new language: copy `src/i18n/tr/` to its code, translate, add it to
`LANGUAGES`, `DICTIONARIES` and `LOCALES` in `src/i18n/index.ts`. `index.html` names its
texts with `data-i18n` attributes.

## Project structure

```
src/
  main.ts                    puts the app together: chart, top bar, loading data
  app/                       settings, status line, small DOM helpers
  chart/ChartController.ts   chart, series, time ↔ bar-index mapping
  drawings/                  drawing tools (model, geometry, rendering, mouse handling, storage)
  providers/                 data sources (Binance, Bybit, Hyperliquid, cTrader, CSV)
  alerts/                    price and indicator alerts (checking, drawing on the chart, notifications)
  i18n/                      the interface's texts: English, and each translation
  search/                    the symbol search's data: market lists, changes, top gainers and losers
  ui/                        toolbar, symbol search, watchlist, menus and dialogs
tests/                       unit tests (npm test)
e2e/                         click-through tests in a browser (npm run e2e)
showcase/                    the README's screenshots and animations, from made-up prices (npm run showcase)
src-tauri/                   desktop app (Tauri): window, installers, save dialog
```

## Security and license checks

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
