# Changelog

## Unreleased

- **Phones and tablets**: the browser version has a layout of its own for a finger. On a phone,
  a tablet or a window narrower than 900 px: a header with the symbol, its last
  price and the day's change (a tap opens the symbol search, full screen with a × to leave it),
  the timeframe, the chart type and the indicators; the chart over the whole width; and a tab bar
  at the bottom: Draw (the tools in a tray above the tab bar, by group, each with its name; the
  magnet, undo and redo float over the chart), Watchlist and Alerts (sheets over the chart's
  lower part; swipe one down or tap the chart to close it; the bell's tab counts the alerts
  waiting), Replay (tap a bar to start; play, step, speed and exit in a bar of its own above the
  tabs) and More (the tabs, the data source, vol / log / auto, two or four charts, the drawings
  list, trades, chart image, full screen, settings, about). Menus and dialogs open as sheets from
  the bottom; boxes you type in are big enough that iOS Safari does not zoom the page into them,
  and the page is pinned to the screen, so nothing can slide it aside. Held sideways, a phone
  keeps it with slimmer bars and icon-only tabs; a tablet keeps it either way up (see "One tablet
  layout" below). The desktop app never shows it, and a desktop browser never loads it.
- **Phones, polished** (after a first try on an iPhone): a tap outside an open menu, sheet or
  search only closes it, and never reaches the chart, tab or button under it. The keyboard opens
  only when you tap a text box itself (the text tools still ask for one), and the symbol search
  ends above the keyboard instead of under it. Bars and buttons are the desktop app's glass. The
  chart runs up under the glass header, as on the desktop, and the Draw tray floats over its lower
  part, so opening it no longer rescales the chart. More is a sheet: your tabs as cards (tap one
  to switch, × to close, + for a new one), vol / log / auto in one row and the rest as a grid of
  icons. The magnet, undo and redo are a small pill of icons at the chart's top right. A long press
  on the chart puts dashed crosshair lines right under the finger, with the price and time on the
  scales; drag to move them, tap to take them away, and a + beside the price opens the chart's
  menu with "Add alert at" that price first. A selected drawing's style bar fits a phone: color,
  width, line style, delete and ⋯ for the drawing's menu and the rest of its style options.
  After a second try on an iPhone: the symbol search's list scrolls (it was cut off at the
  sheet's edge), the search takes the lower 60% of the screen (and grows above the keyboard while
  you type), rows, menus, the indicators and the Watchlist and Alerts sheets are smaller so the
  chart stays in sight, the magnet / undo / redo pill can be pressed and dragged anywhere over
  the chart (it stays there), and the indicators' and settings' groups are chips like the
  search's, without the bar at their left. Then menus and sheets became whole cards: clear of
  the screen's sides, just above the tab bar (or the keyboard), every corner round, small enough
  to fit, rather than sheets cut off by the screen's bottom; the pill shows a six-dot grip at its
  left; and turning on "log" no longer shows "auto" as on.
- **Phones, round four** (a check-up of the phone layout): the header, tab bar, Draw tray, the
  replay controls and the magnet / undo / redo pill are solid now, not glass: a selected line's
  blue span on the time scale used to glow through the tray, smeared and brightened by the
  frosting. Menus and sheets stay frosted, without the color boost. In a replay the Draw tray
  sits above the replay controls instead of under them, the "Replay" note no longer hangs over
  the chart, and the order ticket keeps below the header and the legend. A drawing tool picked
  while the long-press crosshair shows takes it (and its +) away. Tool names in the tray show
  whole, on more lines where needed. The legend is short on a phone (the close and its change), on one line clear of the price scale, also with
  four charts; tap it for the open, high, low and close (kept). Alert lines and a replay trade's
  stop and target lines can be dragged by a finger, pressed within a finger's reach. The header
  has the timeframes you picked last as buttons of their own (one tap), the arrow beside them
  opens all of them. A first visit on a phone shows a short welcome card: press and hold, draw,
  replay, adding the page to the home screen, and where to start (Bitcoin, gold or the Nasdaq,
  15-minute chart with the killzones). The page can be added to the home screen (iOS and
  Android), where it opens without the browser's bars, with our own icon. Tried on Android's
  screen size and Chrome too.
- **Phones and tablets from the home screen.** Opened from its home-screen icon, the app now
  fills the screen to the bottom: iOS 26 used to lay it out a status bar short, leaving an empty
  strip under the tab bar. The status bar takes the app's colors (light in the light theme, from
  the next start), and on an iPad held sideways the desktop layout keeps clear of the status bar
  and the home indicator. Checked on an iPhone and an iPad (upright and sideways) in the iOS
  Simulator.
- **A smaller welcome card** with room around its parts and shorter tips.
- **Phones: a floating tab bar.** The bottom bar is a capsule floating over the chart's own
  color, clear of the screen's sides and bottom, with a fill that slides to the tab that is on.
  The Draw tray and the replay controls float above it as cards to match. Sideways the capsule
  is slimmer and shows icons only.
- **Closing a menu or a sheet on a phone or tablet is clean**: Safari pictured the leaving card
  together with the blurred chart behind it, so a dark, smeared box the size of the card stayed
  over the chart for a moment (on a busy phone a second or two) and then vanished at once. The
  card now leaves without its blur, and no leaving picture stays longer than 0.4 s.
- **Phones, in motion**: what leaves the screen animates out instead of vanishing: a sheet or a
  menu's card slides down and fades, the dim behind it fades, the Draw tray and the replay
  controls slide down, the symbol search and the indicators fade away; the page itself has
  changed at once, so the chart under a leaving card takes a tap right away. Coming in, the tray
  and the replay controls rise, a group's tools slide in one after the other, sheets come up on
  a softer curve (and spring back when let go before far enough), the welcome card's tips come
  in one by one, the long press's + pops in, the tab on grows its fill, and the header's
  timeframe fill slides to the one you pick. Buttons give a little under the finger on iOS too.
  Someone who asks their phone for less motion gets none of it. The desktop keeps its menus as
  they were (they go at once, as in TradingView).
- **No tooltip stuck after a tap** (an iPad in the wide layout: "Exit full screen" stayed under
  the button over the others): tooltips show only for a mouse (or an iPad's trackpad) resting on
  a button, never after a finger's tap, and they go when the window changes size.
- **One scale on every screen**: a tablet no longer shows the phone's parts at a phone's size.
  On an iPad held upright the header, tab bar, Draw tray, menus, sheets and dialogs are drawn a
  size larger (a step more on the bigger iPads) and laid out as a tablet app's: a menu opens as a
  popover just under its button; the welcome card, the symbol search, the indicators and an
  indicator's settings are cards in the middle; Settings lists its pages at the left; the
  watchlist, alerts and More are a panel at the right, above the tab bar, as tall as what they
  hold. Held sideways, the desktop layout is drawn a size larger too, with menu rows a finger's
  height. The chart keeps its own size. Phones are as before, but Settings on a phone held
  sideways now fits the screen (its buttons were below the edge).
- **Markets, on phones and tablets**: the Watchlist tab is now Markets, one card over the chart
  from under the header to the tab bar (a panel at the right on a tablet, the chart beside it).
  At its top a search field opening the symbol search; then where you left off, your tabs' charts
  as cards with their last bars, price and day's change (the one on screen outlined; tap one to
  switch to it); your watchlist with each market's price, day's change and a line of its day;
  the day's top gainers or losers, with a star to add one to the watchlist; and the markets you
  opened last. Edit opens the watchlist as before (sections, order, removing). The app still
  opens on the chart you left; on a first visit it opens on Markets, with a line of tips (Tips
  opens the welcome card) and three charts to start from: Bitcoin, gold and the Nasdaq on 15
  minutes with the killzones.
- **Phones and tablets, after a try on a real iPad and iPhone**: the page itself no longer zooms
  (a pinch on the bars, a double tap, Ctrl and the wheel); a pinch on a chart still zooms that
  chart, in every chart of a split layout. For larger text there is Settings → Appearance → Text
  size. A tapped button no longer keeps its hover look (also on an iPad with a trackpad, where
  the trackpad still shows it). Focus rings show only when you use the keyboard, so the About
  dialog's Close (and every button in a dialog) has no grey ring after a tap. Opened from an
  iPad's home screen, the status bar takes the header's color instead of a darker band. On a
  tablet the chart's own text (the scales' numbers, the legend, the indicators' names) is a size
  larger, like the bars around it. The welcome card says, as a note under the start charts, that
  they open on a 15-minute chart with the killzones.
- **One tablet layout, either way up**: a tablet held sideways no longer switches to the desktop
  layout (made for a mouse: small buttons, hover and right-click), so turning an iPad moves no
  button. Upright and sideways it has the header, the tab bar at the bottom (Markets, Alerts,
  Replay, More) and the drawing tools as a rail at the left, as on the desktop but a finger's
  size: tap a group to open its tools beside it, star one to put it in the favorites bar. Undo
  and redo are in the header. Two or four charts as before, from More. A touch screen wider than
  a large tablet (a touch monitor) keeps the desktop layout; a phone keeps the Draw tray.
- **Drawing with a finger**, as in TradingView's app, on phones and tablets: with a tool on, its
  crosshair sits a little above the finger, so the finger never hides where the point goes; lift
  it to place the point. The brush draws above the finger too. With the cursor, a tap selects a
  drawing (a finger's reach, not a mouse's), a finger on a selected drawing or one of its handles
  moves it, and anything else pinches and moves the chart as before. A tap on the chart also
  picks a replay's start bar, which a finger could not do before.
- **The wheel over the price scale scales the prices**, as dragging the scale does and as in
  TradingView: up spreads the prices out, down packs them in, around the scale's middle. A
  trackpad's swipe and pinch work too, with the same easing as the chart's own zoom (Settings →
  Chart → Smooth scrolling). Auto-fit goes off, as with a drag; `Shift+A` or "auto" brings it
  back. Over an indicator pane's scale it scales that pane. Over the chart and the time scale
  the wheel moves and zooms the bars as before.
- **Settings shows the chart**: on the Appearance and Chart pages, a preview of the chart sits
  beside the settings (candles, background, grid, the scales' text, volume, the last price and
  its countdown) and changes the moment a color, a size or a switch does. With the mouse on the
  line and area color, the preview draws the line chart. The dialog is wider for it; other pages
  give its room to their settings.
- **Scroll bars like the Mac's on Windows**: the watchlist, menus, dialogs and every other list
  get a thin pill in the theme's color, no track or arrows, shown while the mouse is on the list
  or it scrolls, wider and clearer under the mouse. The Mac keeps its own scroll bars, which
  already look and behave this way.
- **vol / log / auto moved to the top bar**, one group beside the timeframes and the chart type,
  for the active chart (each chart keeps its own log scale and auto-fit). Nothing of theirs is on
  the chart any more, so the price alert bell never covers them. "Back to the latest bar" stays
  on the chart, left of where the bell passes.

## v0.19.0

Zone alerts on rectangles, chart types (Heikin Ashi, bars, line, area), a selected drawing's span on the scales, CSV files kept across restarts, and fixes from a general check-up.

- **Zone alerts**: an alert on a rectangle (an FVG, an order block) that fires when the price
  enters the zone, as TradingView's "Entering" alert does.
  - Set it from the bell in the rectangle's style bar, or with "Add alert on entering this
    zone" in its right-click menu.
  - It fires once, the moment the price touches the zone from above or below (or jumps over it),
    with the same sound, notification, Telegram message and tray watch as every other alert.
    Turned on again from the Alerts panel, it waits for the next entry.
  - Only the zone's top and bottom count: the zone reaches right past the end of the box,
    shown by faint dashed lines from the box to a bell at the right edge, with the top and
    bottom on the price scale.
  - Set while the price is already inside, it waits for the price to leave and come back (the
    status line says so).
  - The alert moves with its rectangle when it is moved or resized, and goes when the rectangle
    is deleted.
- **Chart types**, as in TradingView: candles, **Heikin Ashi**, **bars** (OHLC), a **line**
  and an **area** of the closes, picked from the new button next to the timeframes.
  - Only the bars' drawing changes. The price scale's last price, the legend's OHLC, the
    magnet, indicators, alerts and trading in bar replay all keep reading the real prices
    (TradingView too fills orders at real prices).
  - Each chart of a split layout has its own type (Heikin Ashi on 15m next to candles on 4h),
    remembered for its place like its indicators, and kept through live prices, replays and
    restarts.
  - The line and the area have their own color in Settings → Chart → Line and area.
- With the magnet on, the crosshair's price on the scale could jump onto a moving average (or
  another indicator line on the chart) while the crosshair line itself stayed on the candle.
  The price label now always shows the candle's open, high, low or close the line snapped to.
- A price alert turned on again (↻ in the Alerts panel) could fire at once, though the price had
  not crossed its level again: it compared the first new price with the one it had fired at,
  maybe hours before. It now waits for a real crossing.
- Switching to another tab while a bar replay ran loaded the new tab's other charts twice (more
  requests, slower to show, and with cTrader a longer queue). Each chart loads once now.
- While drawing with the magnet on and the mouse resting, a new price that moved the price scale
  left the crosshair and its price label off the candle until the mouse moved; they now move
  with the candle's open, high, low or close.
- A CSV file opened once is there again after a reload or a restart: its tab shows its bars
  (and its other timeframes) instead of an empty chart asking for the file. Its bars are kept
  in the browser's own storage, never in backups.
- The replay button on an empty chart (no CSV file opened, an account not connected) did
  nothing; it now says that a replay needs a chart.
- In a bar replay on a split layout, maximizing a chart that follows the replay (⌥Enter) hid
  the replay bar. The bar now comes along onto the maximized chart, and goes back when the
  layout does.
- A selected rectangle shows its top and bottom on the price scale and its start and end on
  the time scale, with the span shaded on both, in blue, as TradingView does and as a selected
  long or short already did. The same for Fibonacci retracements, price, date and date-and-price
  ranges, fixed range volume profiles, trend lines and parallel channels.

## v0.18.0

Thirteen more drawing tools, drawings that stay under the mouse, long/short prices on the scales and fading scale numbers.

- More of TradingView's drawing tools (group 2):
  - **Pitchfork**: three clicks. The style bar picks the kind: Original (Andrews), Schiff or
    Modified Schiff. Lines can be added at the usual levels (0.25 to 2; 0.5 and 1 shown at
    first), and the outer ones are lightly filled.
  - **Regression trend**: the least-squares line through the closes of the picked bars, with
    lines two standard deviations above and below it. It is redrawn as the bars change.
  - **Fibonacci channel**: placed like the parallel channel, with lines at the Fibonacci levels.
  - **Fibonacci time zones**: vertical lines at 1, 2, 3, 5, 8, 13… times the first span.
  - **Trend-based Fibonacci time**: three clicks; the first move's length is projected from the
    third point.
  - **Shapes**: circle, ellipse, triangle and rotated rectangle, filled like the rectangle and
    grouped with it.
  - **Patterns**, a new toolbar button: Elliott impulse (1-2-3-4-5), Elliott correction
    (A-B-C), XABCD and ABCD.
    - Each click places the next point; Esc drops a pattern that is not finished.
    - The harmonics show their ratios (AB/XA, BC/AB, CD/BC, AD/XA) on dashed lines, and XABCD's
      two triangles are lightly filled.
  - Every new tool can be starred into the favorites bar and keeps its last-used look.
  - The Fibonacci tools are in the Fibonacci group; the pitchfork and the regression trend sit
    next to the parallel channel.
  - TradingView's "Inside" pitchfork is left out: its own documents describe it the same way as
    Modified Schiff.
- While drawing and dragging, a drawing's points stay right under the mouse, between bars
  too; before, they jumped to the nearest bar, so the end ran a little ahead of the mouse or
  behind it. With the magnet on (or ⌘/Ctrl held) they still snap to a bar's
  open/high/low/close. Tools whose points mean a bar still snap to one: the vertical line,
  Anchored VWAP, the volume profiles, the regression trend, the date and price range, long and
  short positions, the arrow marks, the Fibonacci time tools and the ruler.
- Long and short positions show their target, entry and stop prices on the price scale, in
  the target's, the entry line's and the stop's colors, as in TradingView. A selected position
  also shades its span on the price and time scales and shows its start and end times there.
- The numbers on the price and time scales fade in and out as the chart scrolls and zooms,
  instead of popping in and vanishing at once. They stay exactly where they were, on the grid
  lines.
- With the mouse resting on the chart, a new live price no longer made the chart forget where
  the mouse was. ⌥A set the alert at the last price instead of the price under the mouse, and
  the bell beside the price scale hid for a moment.
- The UI texts of every language are now a file of their own, so the app's main script stays
  small.

## v0.17.0

Favorite drawing tools, our own flag icons, and charts that no longer pass old prices off as live.

- Favorite drawing tools, as in TradingView: every tool in the toolbar's menus has a star (it
  shows when the mouse is on the row, and stays on a starred tool). Starred tools gather in a
  small upright bar at the charts' left edge, half way down: one click picks the tool, a second
  goes back to the cursor. The bar is moved by its grip and remembers its place (a double-click
  on the grip puts it back), steps below the charts' legends in a split layout, and works on the
  active chart. The star at the bottom of the toolbar hides and shows it; a right-click on a
  tool in the bar takes it off. The rectangle, alone in its group, is starred from its
  right-click menu.
- In a split layout, a drawing's look changed in one chart (color, width, line style, a saved
  template) is now the next drawing's look in the other charts too; each chart used to keep its
  own copy, and a change in one could undo another's.
- The loading bar shows again while a chart loads: since the top bar turned to glass it ran
  underneath it, out of sight. It now sits just below the top bar, in the chart's own text color
  on a faint track instead of blue. It flows like the loading bars of Android and Google apps:
  two bars one after the other, each stretching as it leaves and shrinking as it arrives.
  It shows only while what is on screen is not current yet (no bars, older bars dimmed, another
  chart's bars, older history coming in): a chart opened a moment ago is drawn from the cache as it
  is and brought up to date quietly.
- The symbol search and the watchlist's "Add symbol" box write what you type in capitals,
  whatever Caps Lock or Shift is doing, since every market's name is in capitals ("gold",
  "nasdaq" and "altın" still find gold and the Nasdaq-100).
- New symbol icons. Flags are our own simplified drawings, clear even at tab size. An index
  shows its country's flag across the whole icon (the old blue square with an arrow is gone);
  a forex pair's two flags are split by a thin light line. Every icon has a thin edge, so white
  flags such as Japan's keep their shape on the light theme, and its corners grow with its size.
  Gold, silver, oil, gas and stocks are solid tiles without gradients; a stock shows its whole
  ticker (AAPL) where there is room, in the search and its details.
- A chart opened from bars saved on this computer no longer passes old prices off as live.
  When those bars are more than two minutes old, the chart is dimmed and says how old they are
  ("Updating · bars from 3 h ago") until the source's latest bars come; before, it looked
  current for a moment and then suddenly changed into a different chart, and on a slow
  connection a broken level could stay hidden for many seconds. Bars from the last two minutes
  are shown as they are.
- cTrader charts come quicker: 15 min to 4 h charts need two requests instead of three (a quiet
  market's bar in the making is no longer asked for twice, and the broker's own 4-hour hours are
  remembered). A connection that died without closing (after a network change, say) is found in
  about five seconds and the chart is asked for again on a new one; before, it waited 30 seconds
  and failed.

## v0.16.0

A new symbol search with top gainers and losers, and a calmer frosted-glass look.

- A new symbol search, in one frosted panel over the chart (click the symbol box, type on the
  chart, or open a new tab). Chips for crypto, forex, indices, commodities and stocks; on the
  left, all markets, your watchlist, recently opened ones and each source; each row shows the
  market's icon, name, source, a one-day line, price and 24h change, with a star to add it to the
  watchlist. On the right, the highlighted market: its last week, its change over 1 hour, 4
  hours, a day and a week, and where else you can open the same market (gold on cTrader and
  Hyperliquid, say). Arrow keys move, `Enter` opens, `Esc` closes.
- Top gainers and top losers over 1 hour, 4 hours, 24 hours or 7 days, across every source, among
  the 300 busiest markets of each. cTrader's are filled in one by one after every chart request,
  so they never slow a chart down.
- A calmer new look. The tab row and the top bar are frosted glass over the chart: the chart
  runs up underneath them and its colors show through, blurred, as it scrolls. The newest
  candles and the top of the price scale stay clear of the bar. Menus, dialogs, the symbol
  search, the drawing style bar, the replay bar and tooltips are frosted glass too.
  Selected buttons (timeframes, tools, toggles) are inverted, a light chip with dark text (dark
  text on light in the light theme), with no blue glow. Blue is kept for main actions.
- The buttons at the bottom right of the chart, `vol | log | auto`, are one control.
- Softer corners on buttons, menus, cards and dialogs: drawn as superellipses, the continuous
  corners Apple uses, so a side flows into its corner without a visible bend; pill buttons and
  circles stay round.

## v0.15.1

New drawing tools: anchored VWAP, anchored volume profile, path, highlighter, notes and arrow marks.

- New drawing tools, TradingView's most used ones (group 1 of the plan):
  - Anchored VWAP (`Alt/⌥+W`, in the measuring group): the volume-weighted average price from a
    picked bar to the latest, growing with every new bar, its latest value on the price scale;
    bands at 1, 2 and 3 standard deviations, each on or off.
  - Anchored volume profile: like the fixed range one, from a picked bar to the latest.
  - Date and price range: price change and %, bars, time and volume in one box that stays.
  - Path (`Alt/⌥+P`, with the lines): an expected route, click by click, with an arrowhead at
    the end (turn it off for a plain polyline). A click on the last point or `Enter` ends it.
  - Highlighter (with the brush): a broad see-through stroke, 8 to 24 px.
  - Arrow mark up and down (`Alt/⌥+U`, `Alt/⌥+D`): an arrow under a candle's low or over its high,
    for a sweep or a BOS, with a word at its tail.
  - Note (a pin whose text shows when pointed at), callout (a text box pointing at a spot) and
    price label, in the text group.
- The info line, as an option of the trend line, ray, extended line and arrow (a new button in
  the style bar): price change and %, bars, time and the angle beside the line's end.

## v0.15.0

Split layouts with up to four linked charts, charts that appear at once, and cTrader fixes.

- Split layouts: one chart, two side by side, two stacked, or four, picked with the new
  layout button in the top bar. Each panel has its own symbol, timeframe and indicators (say,
  15m with sessions next to a clean 4h); drawings belong to the symbol, so one pair on 5m and
  15m shows the same lines in both. A click in a panel makes it the active one (a thin blue
  frame): the top bar, the Indicators button, the drawing tools and the keyboard work on it.
  Every tab keeps its own layout, and it comes back after a restart. Bar replay runs in the
  first panel for now. Undo is the active panel's own: it never takes back a drawing made in
  another panel.
- Panels linked like TradingView's "Sync in layout" (in the layout menu, saved per tab): the
  crosshair (on by default) shows the same time in every panel, with that bar's prices in each
  legend, so highs and lows can be compared side by side; on the same symbol the price line
  too. Symbol (one symbol on every panel, for top-down analysis) and Timeframe (every panel on
  one timeframe, for SMT) are off until turned on. Time (off until turned on): scrolling or
  zooming one panel brings the others to the same time, each keeping its own zoom.
- Bar replay in a split layout: the other panels follow the replay's clock, showing only what
  had happened by then. On the same symbol at a longer timeframe the bar still forming is built
  from the replay's bars, as it would have looked. The other panels can be made active during a
  replay (to draw on the 4h while replaying the 15m); drawings made in one show in the others.
- The lines between the charts of a split layout can be dragged (kept with the tab; a
  double-click makes the charts equal again). Alt/⌥ + Enter, or "Maximize chart" in the layout
  menu, gives the active chart the whole space for a moment, and puts the layout back (so does
  starting a bar replay, which runs on the first chart).
- A chart image of a split layout shows every chart, as they are placed, each with its own title
  line. A narrow chart's title line leaves out what doesn't fit instead of drawing over it.
- Charts appear at once. A chart you opened before (on a symbol pick, a tab switch, another
  timeframe or at start) is drawn right away from its latest bars kept on this computer, and
  the newest bars from its source are put over it a moment later. With cTrader the chart is
  there while ChartDesk is still connecting. Only the bars of one load are kept per chart
  (about 240 KB at most) and 40 MB in all, the charts opened longest ago going first; it is no
  history archive and is never in backups. Settings → Backup shows the space it takes and has
  a Clear button. Bar replay, live prices and alerts work as before.
- A right-click while drawing (a line after its first point, a brush stroke, the ruler) no
  longer opens the menu and leaves the line stuck halfway: the drawing simply goes on.
- cTrader: previous day, week and month highs and lows (PDH/PDL with several periods) all
  show at once. Asking for them one after another used to cancel all but the last, which then
  showed only minutes later; they no longer get in each other's way or hold up the chart's own
  bars, and are dropped only when you pick another symbol.
- cTrader: when the latest bars are fetched again (after the computer wakes, or when the live
  prices skipped a bar), older bars still loading after a scroll back are no longer cancelled
  with "A newer chart was asked for".
- cTrader: an alert on an indicator no longer gets in the way of the chart. Its bars, fetched
  in the background, used to cancel the bars of a chart you had just picked, and picking a
  chart could cancel the alert's; the alert then began watching only a minute later.

## v0.14.0

The tabs are the window's title bar; Settings and indicator settings in cards with switches.

- The tabs are the window's title bar: the separate title bar above them is gone, so the app is
  one piece from the top edge down, with the ChartDesk sign at the far left. The tabs are
  taller and wider (and their text bigger), so they are easier to click. On a Mac the
  traffic lights sit in the tab row; on Windows and Linux the row has its own minimize,
  maximize and close buttons at the right. Drag the empty part of the row to move the window;
  double-click it to maximize. Closing the window with alerts waiting still leaves ChartDesk
  running in the tray.
- Settings looks cleaner: each group is a card with a title, every setting is a row with its
  name on the left and its control on the right, and on/off settings are switches instead of
  check boxes. A click anywhere on a switch's row flips it.
- Indicator settings look the same way: Inputs, Style and the indicator's own lines, periods
  or sessions each in a card, with switches to turn lines, periods and sessions on or off. So
  does the indicator alert dialog.
- Color picks, number fields and check boxes (such as the Fibonacci levels) look the same
  everywhere in the app; the Fibonacci "Trend line" is a switch.
- Dragging a tab to a new place is smooth: the tab follows the mouse, the others slide aside
  to make room, and on release it glides into its place (before, it jumped from one place to
  the next).
- Opening Settings no longer draws a focus ring around its first page's name.
- The desktop app no longer flashes a white window with bare text as it starts: the window
  appears once the app has its look.
- Mac: after leaving full screen, the window buttons no longer overlap the logo and the first
  tab; in full screen the tabs start at the left edge.

## v0.13.5

Indicators remember their settings, and no more hitch where a dragged chart is let go.

- Indicators remember their settings: change an indicator's colors, lengths, sessions or other
  settings, remove it (on purpose or by mistake), add the same kind again, and it comes back as
  you had set it, not with the defaults. Backups carry these settings too.
- "Reset to defaults" at the bottom of every indicator's settings puts its built-in settings
  back, and new ones of that kind start from those again.
- In the Turkish UI, searching the Indicators for "rsi" (or any name with a capital I) found
  nothing; it does now, whichever i is typed.
- Letting go of a dragged chart no longer hitches: the chart stood still for a frame (two on a
  144 Hz screen) before its short glide began, which felt like a small shake where it was let
  go. The glide now starts in the very next frame.

## v0.13.4

Dashed crosshair lines that stay on the mouse; the magnet moves only the lines.

- The crosshair lines are dashed, as in TradingView.
- With the magnet (or ⌘/Ctrl held while drawing) only the crosshair lines snap to the candle;
  the cross stays on the mouse (v0.13.3 moved the cross onto the candle too).
- The crosshair lines no longer leap past the cross when the mouse stops or turns: v0.13.3
  drew them a little ahead of the mouse, where it was heading, and that guess was wrong on every
  stop and turn. They now stay exactly where the mouse is, as in TradingView.

## v0.13.3

An even mouse wheel, and crosshair lines that keep up with the cross.

- A mouse wheel that clicks moves the chart evenly while it turns: each click carries on from
  the speed of the one before, instead of the chart speeding up at every click and slowing down
  before the next (it felt like bumps in the road). Shift + wheel (sideways) gets the same
  glide; it was treated like a trackpad before.
- On Windows and Linux, mice whose wheel turns in fine steps (they look like a trackpad to the
  app, but send far fewer events) get the same even glide.
- The crosshair lines keep up with the cross: they are drawn a frame ahead, where the mouse is
  heading, and settle exactly on it when it stops.
- With the magnet (or ⌘/Ctrl held while drawing) pulling the lines onto a candle's open, high,
  low or close, the cross now sits where the lines meet, as in TradingView, instead of staying
  on the mouse apart from them.

## v0.13.2

An even shorter, softer settle after a drag.

- The glide after a drag is shorter still: a soft settle of a few dozen pixels at most, over
  about a tenth of a second, so the chart stays where you let go without stopping like a wall.

## v0.13.1

A short glide after a drag, instead of a long slide.

- A dragged chart no longer slides on and on after you let go. Let go while still moving fast
  and it glides a short way (at most an eighth of the chart's width, at rest in about a quarter
  of a second); let go slowly, or after holding still, and it stops right there.

## v0.13.0

Smooth scrolling and zooming, and a cross cursor that keeps up with the mouse.

- Smooth scrolling (Settings → Chart → Motion, on by default). The trackpad's swipes and
  pinches and the mouse wheel glide to where they point instead of jumping event by event;
  zooming stays anchored at the mouse. A trackpad swipe does one thing, scroll or zoom, by the
  way it started, so a slightly diagonal swipe no longer does both. A wheel that clicks
  (Windows, most mice) zooms a step per click and glides into it. A dragged chart keeps going
  for a moment after the mouse lets go. With auto-fit on, the price scale eases to its new
  range as bars come in and out of view, instead of jumping each frame.
- The mouse no longer feels heavy over the chart. The cross on the mouse was drawn by the page
  and came a frame or more behind the pointer; it is now the system's own pointer with a cross
  picture (the same cross, in the chart's colors), which follows the mouse at once.

## v0.12.3

Long/short positions show where the trade went; smaller drawing handles.

- Long and short positions show where the trade went, as in TradingView. The trade opens on
  the first bar whose price reaches the entry (a position drawn away from the price shows
  nothing until it does). From there, the part of the zone the price reached is darker, up to
  the bar where the target or the stop was hit (the whole zone then), or up to the last bar and
  its close while neither has been, and a dashed line runs from the entry to that point. When
  one bar touches both, it counts as the stop.
- Drawing handles are smaller, and a click takes the closest one. A rectangle's side handles
  show only on sides long enough for them, so a small box keeps room to be grabbed and moved.

## v0.12.2

Rectangles reshaped from every corner and side.

- Rectangle: reshaped from all four corners and from the middle of each side, as in
  TradingView. A corner moves its two sides; a side's middle moves only that side, so the box
  gets wider without getting taller, or taller without getting wider. The mouse shows which
  way a side moves.

## v0.12.1

The v0.12.0 release, built this time: its installers and update were held back by an out-of-date
list of third-party licenses. Everything in v0.12.0 below comes with this version.

## v0.12.0

ChartDesk in Turkish, live prices that come back after sleep, and a middle line for rectangles.

- ChartDesk speaks Turkish: Settings → Appearance → Language. The first start follows the
  computer's language (Turkish on a Turkish system), else English; a change applies after a
  restart (the "Restart now" button). Dates, numbers and the time scale's months follow the
  language. Indicator and level names (RSI, MACD, EMA, VWAP, POC, PDH…), symbols, keys and the
  trading terms traders keep in English (long/short, stop loss, take profit, killzone) stay as
  they are. The choice goes into backups like the other settings. More languages can follow.
- Rectangle: a middle line, from the new button on its bar (a dashed line across the box's
  middle, for the 50% of a range or a fair value gap). Kept in templates like its other looks.
- Live prices come back by themselves after the computer sleeps or the network changes. A
  connection could die quietly then, without closing, so prices stood still and alerts
  stayed silent until the chart was reloaded. Bars missed while away are fetched and filled
  in, so the chart has no hole.
- Desktop app: an alert's sound plays even before anything in the window was clicked (after
  the app starts with its window closed, for example). Alerts that fire together sound once
  instead of over each other.

## v0.11.0

Volume profiles per session and over a range you pick, and a calmer brush with ⌘/Ctrl held.

- Session Volume Profile (Indicators → Volume): a volume profile for each Asia, London and New
  York session, drawn over that session's own bars, with its point of control (POC) as a line
  across the session and the value area's top and bottom (VAH, VAL) dotted. The legend shows
  the POC, VAH and VAL of the session under the crosshair. Settings: rows, value area %, width
  (a share of the session's width), the up and down volume and POC colors, and which sessions,
  with their hours in a time zone you choose (New York time to start: Asia 19:00–03:00, London
  03:00–08:00, New York 08:00–17:00, one after another so the profiles don't overlap). Shown on
  charts of an hour a bar or less, like the sessions.
- Fixed range volume profile (drawing tools, in the group with long/short position and the
  price and date ranges): click where the range starts and where it ends, and the volume of the
  bars between them is drawn over that range, row by row in price, with its point of control
  (POC) as a line across it and the value area's top and bottom (VAH, VAL) dotted, as in
  TradingView. Like any drawing it is kept with the symbol, can be moved, reshaped from its two
  ends, locked, hidden, deleted and undone, and follows a new bar when its range reaches the
  last one. Its bar sets the up and down volume colors, the POC's color, width and style, and
  (the gear) the rows, value area % and width (a share of the range's width). The profile is
  drawn under the candles, so they stay readable.
- Setting a drawing's style to what it already has (Enter in a box, then leaving it) no longer
  adds an undo step that changes nothing.
- The app's script is split in two (the chart library on its own), so neither goes over 500 kB
  and an update of the app alone leaves the library's file in the cache.
- Brush: holding ⌘/Ctrl no longer makes the crosshair jump to the candles' open, high, low
  and close (the magnet). The brush never used the magnet, but the jumping crosshair looked as
  if the stroke would snap to the candles. The magnet setting does not move it either.

## v0.10.1

A smooth brush, a delete button for the stroke just drawn, and ⌘/Ctrl to select from the brush.

- The brush draws exactly where the mouse goes. Its points used to snap sideways to the nearest
  candle, so strokes came out stepped and blocky where candles are wide (most visible with a
  mouse on Windows); now they are smooth.
- While the brush is on, its bar has a delete button for the stroke just drawn (Delete does the
  same; undo brings it back).
- ⌘/Ctrl with the brush on goes back to the cursor: ⌘/Ctrl-click or drag a box to select
  strokes instead of drawing another one (Ctrl on Windows). ⌘/Ctrl+A selects every drawing from
  any tool, ready for Delete.

## v0.10.0

Symbol icons everywhere a symbol is named (flags, coins, our own badges), and tabs from the
keyboard in the desktop app.

- Symbol icons in the symbol search, the watchlist, the chart tabs and the symbol box: a forex
  pair shows its two flags split along a diagonal (EUR/USD: the euro's flag top left, the
  dollar's bottom right), a coin its own icon, and gold, silver, platinum, palladium, indices
  (with their country's flag in the corner), oil, gas, other commodities and stocks a badge of
  our own. Names from every source are understood: EURUSD, EURUSDUSDT, XAUUSDT, GOLD, NAS100,
  US30, GER40, USOIL, XTIUSD, AAPL.US, EURUSD.a, CSV file names like EURUSD_M1. A symbol it
  can't tell gets a quiet letter. The icons come with the app (no download; flags from
  flag-icons, MIT; coins from cryptocurrency-icons, CC0).
- Desktop app: tabs from the keyboard. ⌘1…⌘8 go to that tab, ⌘9 to the last one, Ctrl+Tab /
  Ctrl+Shift+Tab to the next and previous, ⌘T opens a new tab, ⌘W closes the tab (the last tab
  stays; ⌘W never closes the window). On Windows, Ctrl instead of ⌘. On the Mac, "Close Window"
  moved to ⇧⌘W in the menu. In the "?" list under Tabs. The web version leaves these keys to the
  browser.

## v0.9.1

Fewer and calmer tooltips, updates installed right from Settings and found sooner, one look
for every button.

- Tooltips wait a moment (like TradingView) before they show, and the ones that only repeat
  what is plain are gone: chart tabs, a tab's ×, the + for a new tab, the × of the Indicators
  dialog and of notifications, the color names on the drawing palette.
- Settings → Updates: when a newer version is found, "Update and restart" is right there, with
  the download's progress; no need to close Settings and look for the card.
- Updates are found sooner: the app looks every hour, counted by the clock, and again when you
  come back to the window. Before, it looked every 6 hours by a timer that stops while the
  computer sleeps, so a new version could show up a day or more late.
- Every button has the same thin outer line as the theme toggle; filled ones (Done, Update and
  restart) no longer look like they float.
- README rewritten for traders: what ChartDesk does, grouped, with buttons at the top to open
  it in the browser or download it, and the privacy section naming GitHub (updates) and
  Telegram too. Running from source, building and adding a data source moved to
  CONTRIBUTING.md.

## v0.9.0

Hyperliquid as a data source: stock indices, gold and forex with no account; screenshots in
the README; day labels on the time scale at your own midnight.

- README: screenshots of an ICT setup on gold, trading in bar replay and the indicators, made
  with made-up prices by `npm run showcase` (showcase/), so they can be made again after a change.
- New data source: **Hyperliquid**, public data with no account. Stock indices for the first
  time (NAS100, US500, JPN225), plus EURUSD, GBPUSD, USDJPY, gold, silver, oil and stocks,
  with live updates, the watchlist and symbol search. These are trade.xyz's perpetual futures,
  named the way brokers name them (XAUUSD, USOIL); "gold" or "nasdaq" finds them too.
  Hyperliquid keeps only the latest 5,000 bars of each timeframe.
  It comes right after cTrader in the list of sources; Bybit and Binance TradFi, which keep
  longer history on small timeframes, follow it.
- Removing an indicator deletes the alerts set on it (they stayed in the Alerts list). Alerts
  left from indicators removed earlier are cleared when the app opens.
- The time scale marks a new day at midnight in your own time zone, as TradingView does. It
  used UTC's midnight: in New York the day's date stood at 19:00 the evening before, in
  Istanbul at 03:00; hours were counted from UTC too.
- Drop-down buttons no longer shrink while pressed: the wide ones in the indicator alert
  dialog visibly jumped.
- The loading line over the chart no longer animates while it is hidden: it kept the page
  redrawing all the time, costing battery.

## v0.8.0

MACD, Stochastic, ATR, Supertrend and a volume profile; alerts on indicators (PDH/PDL too);
indicators picked from a dialog with search and groups.

- New indicators, each in a pane of its own, worked out like TradingView's: **MACD** (fast and
  slow EMA, signal line, and a histogram green above zero and red below, paler as it shrinks),
  **Stochastic** (%K and %D, with 80, 50 and 20 marked) and **Average True Range**. Each has
  its own lengths and colors in its settings.
- **Supertrend** over the candles, like TradingView's: green under the price in an uptrend,
  red over it in a downtrend, the line breaking where the trend turns. ATR length and factor
  (10 and 3 to start with) in its settings.
- **Volume Profile (Visible Range)**, like TradingView's VRVP: the volume traded at each price
  over the bars on screen, as bars from the chart's right edge (up volume blue, down volume
  yellow), worked out again as you scroll and zoom. The point of control is a red line with its
  price on the scale; the value area (70% of the volume) is drawn stronger, and the legend shows
  POC, VAH and VAL. Rows, value area, width and colors in its settings. Each bar's volume is
  spread over its own range (TradingView reads finer bars for this).
- **Alerts on indicators**: the bell on an indicator's row sets one, like TradingView's. The
  price crossing a line (an EMA, VWAP, a Bollinger band, Supertrend, PDH/PDL, PWH/PWL…), a
  line crossing a value (RSI 70 or 30, MACD 0) or one line crossing another (MACD and its
  signal, %K and %D); up, down or either way; as it happens or when the bar closes. An alert
  keeps its own copy of the indicator on the chart's symbol and timeframe, so it keeps working
  when the chart shows something else, the indicator changes, or the window is closed (desktop).
- Indicators open in a dialog in the middle of the screen, like the symbol search: a search
  box, groups (Trend, Oscillators, Volatility, Volume, Sessions & levels) and the list, which
  no longer runs off the screen. `/` opens it, as in TradingView; arrow keys and Enter pick one.
- Indicator panes keep their heights when another one is added; the room comes from the
  candles. MACD and ATR show their own scale numbers.

## v0.7.1

Fixes cTrader in the desktop app, which got no data in v0.7.0; Tauri 2.13.

- Fixed: cTrader showed no data in the desktop app since v0.7.0. The new security policy didn't
  allow its connection, which uses its own port (5036); a test now checks every data source's
  address against the policy.
- Updated Tauri to 2.13 (the desktop app's framework) and Vite to 8.4; the desktop app now needs
  Rust 1.92 or later to build from source.

## v0.7.0

Chart tabs, previous day/week/month highs and lows, the Fibonacci extension, draggable replay
trade lines, and a Content Security Policy.

- Security: the app now runs under a Content Security Policy, in the desktop app and in the
  browser. It may load only its own code, fonts and styles and connect only to the market data
  sources and Telegram: a script slipped into the page would not run, and nothing could be
  sent anywhere else.
- Dates show the weekday: "Wed 2 Dec 2026  04:00" under the crosshair, in bar replay and in
  the Trades view.
- **Chart tabs**, like TradingView's: a row of tabs above the top bar, each with its own
  symbol, source and timeframe. Picking a tab opens its chart (with that symbol's drawings);
  changing the symbol or timeframe changes the tab you are on. "+" opens a new tab with the
  chart on screen and puts the cursor in the symbol box; × or a middle click closes one (the
  last tab stays), and tabs can be dragged into any order. A right-click offers Duplicate,
  Close and Close other tabs. The tabs and the one you were on come back when ChartDesk opens
  again, and are in backups. A bar replay ends when you switch to another tab's chart.
- New drawing tool, **Trend-based Fibonacci extension** (in the Fibonacci group of the
  toolbar): three clicks, for the move's start and end and the point the levels are measured
  from (a pullback). Level 0 is at the third point and each level that many moves from it, so
  1.618 is the golden extension. The move shows as a dashed line, the levels run to the right
  of the third point with their prices. Levels 0, 0.382, 0.618, 1, 1.272, 1.618, 2 and 2.618
  to start; 0.236, 0.5, 0.786, 1.414, 3.618 and 4.236 can be turned on from the style bar.
  Each point has its handle; color, width, line style, templates and timeframes work as for
  the retracement.
- New indicator, **Previous Day/Week/Month High & Low**: yesterday's, last week's and last
  month's high and low (PDH, PDL, PWH, PWL, PMH, PML). Each line starts with a dot at the bar
  that made the high or low and ends a little after the last bar, with its name at the end and
  its price on the price scale.
  The levels come from the source's own daily, weekly and monthly bars, so they are right on a
  1-minute chart too and follow the broker's day (cTrader's often starts at 21:00 UTC). The day
  and week are on to start, the month can be turned on; each has its color, and the lines their
  width and style. "Past periods" shows the earlier days and weeks the same way, fainter: each
  line from its bar to the end of the day or week it was the previous high or low of. The legend shows the levels at the bar under the mouse. A period's levels hide on
  its own timeframe and longer ones (no PDH on the daily chart). In a bar replay the levels are
  those of the replay's day, never later ones. When a new day starts, the levels move on.
- Bar replay: the stop loss and take profit lines of a trade, and the price line of a pending
  order, can be dragged up or down on the chart, like TradingView's. The trade takes the new
  price when the line is dropped; a price it can't take (a stop past the current price) puts
  the line back and says why, under the line, for a few seconds. The alert bell keeps away
  from these lines, so a press on one drags it.
- For developers: the example Telegram bot token in the tests is built when they run, so
  GitHub's secret scanning no longer sees one in the code.

## v0.6.0

Trading in bar replay, alerts that keep working with the desktop window closed, and a round of polish.

- **Trading in bar replay.** While the past plays, buy and sell from the order ticket on the
  chart: at the market, or at a price (it becomes a limit or a stop from where the price is),
  with a stop loss and an optional take profit, typed or picked with a click on the chart.
  You enter the dollars to risk; the size follows from the stop, so every result is in
  dollars and in R. Several positions can be open at once. A long or short position drawing
  becomes an order from its right-click menu (entry, stop and target from the drawing).
  - The ticket starts folded, as a small "Order" button; open it when you want it (it stays
    the way you left it).
  - The chart shows each order and position as lines (entry, stop, target). Each trade gets a
    triangle where it got in and, once closed, a dashed line to where it got out with its
    result on a green or red label (R and dollars). Stops and targets can be moved in the
    Trades view.
  - The drawings made before the replay are hidden while it runs (they could give away what
    happens next) and come back when it ends; drawings made during the replay show.
  - Inside a bar, price is taken to reach the low first on a rising bar and the high first on
    a falling one; a gap fills at the open (better for a limit, worse for a stop).
  - The new Trades view (right panel) shows the session's result, win rate, average R, profit
    factor, deepest fall and best/worst trade, the open and pending orders, and the closed
    trades. Each session is kept: leaving the replay, picking another start bar or another
    symbol ends it (positions closed at the last price), and past sessions are listed with
    their figures. They are in backups too.
- Desktop app: **alerts keep working with the window closed.** With alerts waiting, closing
  the window leaves ChartDesk running in the menu bar (macOS) or the notification area
  (Windows), so alerts still fire, sound and go to Telegram. On macOS its icon opens a menu
  with Open and Quit (the Dock icon opens the window too); on Windows a click opens the window
  and a right-click has Quit. With no alert waiting, closing quits as before. The computer
  must stay awake and online for alerts to come in.
  Settings → Alerts turns it off.
- Hovering an alert line shows its price (and × to delete it) in the middle of the chart, like
  TradingView's, instead of at the right edge behind the latest bars. The line can be dragged
  from that price tag too: before, the tag got in the way and the line could not be moved
  there.
- One scale of text sizes for the whole app (seven steps, from badges to dialog titles), so
  the same kind of text looks the same everywhere: group labels in Settings now match those in
  menus, and the Watchlist, Alerts and Search titles have one size.
- Selected icon buttons (the right panel's views, replay) have the same soft blue look as the
  selected timeframe; they were only outlined.
- Text in the timeframe buttons and the other small pills sits in the middle: it was a pixel
  high.
- A second click on a menu's button now closes the menu instead of opening it again: the
  arrows of the drawing tool groups (which now turn to point back while their menu is open),
  the chart image button and the alert bell.
- Clicking the timeframe that is already on the chart (or the symbol in the watchlist or
  search) no longer loads it all again. After a failed load, clicking it tries again.
- Drawings made just before closing or reloading the app are no longer lost now and then:
  changes not yet written to the browser's database when the page closes are kept and saved
  at the next start.
- The drawings list (right panel) had lost its look: rows are back to tidy lines with the
  selected drawing marked, and hide/lock/delete buttons on hover.
- For developers: click-through tests (`npm run e2e`) open the app in a real browser with
  made-up market data and try the main things a person does: symbols, timeframes, drawings,
  undo, the watchlist, alerts, indicators, replay, settings. They run on every push, and the
  site is only published when they pass. `main.ts` is split into smaller parts (left toolbar,
  alerts on the chart, the alert bell, crosshair, right-click menu, chart image, dialogs…).

## v0.5.2

A new logo, and two everyday fixes: the price scale keeps still and the desktop window fits the screen.

- New logo and app icon: a seven-winged sun in a ring (the Borjgali, Borçgali in Laz: the
  Georgian and Laz sun symbol of the Eastern Black Sea), white on black. On Windows and Linux
  the icon fills its square like other apps' (it looked small in the taskbar); on macOS it
  follows Apple's icon grid. Small sizes have bolder lines of their own. The web version's
  tab icon also comes as PNG, for browsers that don't show SVG icons. Sources in design/logo/.
- Auto-fit of the price scale is off when the app opens, so the scale stays where you put it.
  A new symbol or timeframe is still framed once when it loads. If you turn auto-fit on (the
  auto button, or ⇧A / Shift+A), that is remembered.
- Reset chart view brings back the latest bars and frames them, leaving auto-fit as it was.
- Desktop app: on a screen smaller than the window (such as a Windows laptop at 125% scaling)
  it opens inside the screen, centered above the taskbar, instead of running under it.

## v0.5.1

Alerts to Telegram, and a safety fix for restoring backups.

- Alerts to Telegram (Settings → Telegram): fired alerts also arrive as a Telegram message,
  through a bot of your own made with @BotFather. "Find my chat" fills in the chat id once you
  have messaged the bot, "Send a test" checks it all. The desktop app sends the messages itself;
  in a browser the page does, if Telegram lets it. The bot's token stays on your computer: it
  is checked before use, goes only to api.telegram.org, never shows in an error, and is not in
  backups. Alerts that fire together are sent one by one, about a second apart.
- Restoring a backup no longer writes sign-ins or secrets (cTrader, Telegram) even if the file
  has them, so a file made to look like a backup can't swap in someone else's account or bot.
- The roadmap in the README lists the plan for v0.6 to v0.9.
- Credits (README and About): built with the help of Claude (Anthropic).

## v0.5.0

A new look and a smoother daily workflow: a fresh theme, watchlist sections, styling several
drawings at once, symbol search by just typing, faster live indicators, a steady last bar on
cTrader's longer timeframes, and security and license checks before every release.

- New look: a theme built on the shadcn/ui preset b1au7ZfQu (Rhea style, Neutral base, Blue).
  Neutral grays, blue for the main actions, rounder corners (pill-shaped buttons and fields,
  rounder menus and dialogs) and the Roboto font, bundled with the app so it works offline.
  The main button of a dialog is now a solid blue pill.
- Switching between the dark and light theme now changes the chart's background, grid and
  text too, unless you picked your own colors for them. Before, the chart stayed dark in the
  light theme.
- Watchlist sections: the new button next to "Watchlist" adds a section (type its name;
  double-click a name to rename it). Click a section's header to fold or unfold it; × on the
  header removes the section and keeps its symbols.
- Drag symbols in the watchlist to put them in any order or move them into another section;
  drag a section's header to move the whole section.
- Symbols in no section form the "Default" group, with its own header once there are
  sections (it folds like a section and goes away when empty). With sections, adding a symbol
  asks where it goes: Default or one of the sections.
- The symbol on the chart is shown in the watchlist with a quiet filled row and a short blue
  bar on its left instead of the blue stripe; rows have round corners.
- Drop-down lists and menus mark the chosen item with a blue check, like the symbol search,
  instead of a blue gradient row; an open drop-down is gray instead of blue-edged.
- The price scale is as wide as TradingView's, so it is easier to grab without landing on the
  chart (and on the alert bell next to it).
- Several drawings selected (Ctrl/⌘ + click): the style bar shows too, with every setting any
  of them has. A change goes to each drawing it fits (a color to all, a line width to the
  lines), in one undo step; lock, timeframes and delete work on all of them. Text, alerts and
  Fibonacci levels stay single-drawing settings; templates show when all are the same kind.
- Just start typing on the chart, like on TradingView: a letter or digit opens a symbol search
  in the middle of the screen with it already typed. Enter opens the first result (or the one
  picked with the arrow keys); Esc or a click outside closes it.
- Symbol search results (the box at the top left and the one that opens as you type) have a
  "+" at the end that adds the symbol to the watchlist, asking for the section when there are
  sections; symbols already in the watchlist show a check instead (its tooltip names the
  section). The list stays open, so several can be added in a row.
- Menus (and the symbol search's list) close with a click anywhere else, the chart included;
  in the desktop app on a Mac a click on the chart left them open. The section menu opened
  from a search result closes on its own first (a click outside or Esc), leaving the search
  open, and that click does nothing else. Esc on any menu closes just the menu.
- Faster live prices with indicators on: a new price now works out only the last bar's values
  (and the bar before it when a new bar starts) instead of every bar on the chart; the legend
  redraws at most once a frame, and the session boxes at most once a second while only the last
  bar moves.
- Keyboard shortcuts have a window of their own, in groups (press ?, or the link in About);
  About no longer runs off the screen.
- Settings are on tabs: Appearance, Chart, Backup (and Updates in the desktop app).
- The top bar stays on one line in a narrow window: the Indicators button keeps only its icon,
  and the timeframes scroll sideways when they don't fit (their cut edge fades out).
- The style bar and the replay hint open below the legend when they would cover it.
- The status line is empty once the chart has loaded (the legend names the symbol); it still
  shows loading, errors and replay.
- The left toolbar has one bin, "Remove all drawings"; the selected ones are deleted from the
  style bar, the right-click menu or Del.
- The "More tools" tooltip no longer covers the first item of the menu it opens.
- RSI's scale shows its levels (70, 50, 30) instead of round numbers.
- Settings → Chart → Price scale: "Indicator values" turns the indicators' value labels on the
  price scale off.
- Volume bars are lower and lighter, so they sit behind the candles.
- Icons from Remix Icon (4.6.0, Apache License 2.0) across the app; the drawing tool icons are
  drawn to match.
- The indicator rows under the legend move with it when it changes height (they could sit on
  top of it right after the chart loaded).
- cTrader, longer timeframes: the bar being made shows at once and doesn't jump when the live
  prices start. It is now built from finished days, hours and minutes (only the current minute
  is missing), where before a week or month left out today and a day left out the last few
  minutes. Days, weeks and months start where the broker's do (e.g. 21:00 UTC, not midnight);
  before, a broker whose days start in the evening got no bar until the first live price. A
  live price after a bar's end opens the next one on 4-hour, daily and weekly charts too.
- About → Third-party licenses: every package ChartDesk is built with (JavaScript, and Rust in
  the desktop app), with its license text (public/THIRD_PARTY_LICENSES.txt, made by
  `npm run licenses`).
- Security and license checks on GitHub (security.yml): npm audit, cargo-deny (RustSec
  advisories, licenses, sources) and the licenses file, on every push, every Monday and before
  each release build; a release isn't built while one fails.
- Rust crates sha2 and pin-project-lite moved off versions crates.io has withdrawn ("yanked"),
  found by the new checks.
- The indicator list's hover highlight follows the item's shape instead of a stretched oval.

## v0.4.0

Indicators (Moving Averages, Bollinger Bands, VWAP, RSI, Sessions and ICT Killzones), a
smoother brush and a safer alert bell.

- Indicators (the new Indicators button): Moving Averages, Bollinger Bands, VWAP and RSI.
  Moving Averages is one indicator with several lines: EMA 9, 20, 50 and MA 20, 50, 100, 200,
  with EMA 20, MA 20 and MA 50 on to start. Its settings turn each line on or off, switch it
  between MA and EMA, change its length and color, and add or take out lines. Every indicator
  has its price source, line width and (where it applies) length and color: double-click its
  name or use the gear. Values show under the symbol's legend (each moving average with its
  name) and follow the crosshair; RSI gets its own pane below the chart, its name at the pane's
  top left, and the pane can be resized by dragging its border. The math is TradingView's
  (Pine's ta.sma, ta.ema, ta.rsi…), so the values match. The same indicators stay on every
  symbol and timeframe, and are kept in backups. The list stays open after adding one and shows
  what is on the chart; each indicator is there once, and picking one already on the chart
  opens its settings. Changing or adding an indicator only touches its own lines, so the RSI
  pane keeps the height it has.
- Sessions and ICT Killzones indicators: Asia, London and New York (and the killzones: Asia,
  London, NY AM, London Close, NY PM) as boxes over their hours, from each day's high to its
  low, the name above, inside or below (left, center or right). Each session has its hours,
  line color, fill color and fill opacity, and can be turned off. The boxes sit over the grid
  and under the candles, the names over both. The hours are in a time zone of your choice,
  listed as TradingView does ("(UTC-5) New York", "(UTC+3) Istanbul"…, New York to start);
  changing it turns the hours into the new zone, and daylight saving follows that zone. Shown
  on charts of an hour a bar or less.
- Brush: its own button in the toolbar (no longer under the rectangle), a brush icon, and
  `Alt/⌥` + `B`. Strokes are smooth curves, catching every mouse move instead of joining
  points with straight lines, and the brush stays on after a stroke for the next one (Esc or
  the cursor button leaves it). While it is on, the style bar shows the brush's color, width,
  line style and templates, for the next strokes.
- The alert bell beside the price scale opens a small menu ("Add alert at …", "Horizontal line
  at …") instead of setting an alert at once, as TradingView's does: a stray click near the last
  bars no longer leaves alerts everywhere. `Alt/⌥` + `A` still sets one straight away.

## v0.3.4

- Templates bring back the whole look: a template saved with a thin solid line puts the line
  back to thin and solid, not only the text. Templates saved earlier fill in what they lack
  with the defaults.

## v0.3.3

- cTrader: charts no longer hit cTrader's limit on history requests ("You are being rate
  limited") when switching timeframes quickly. History requests go one at a time, spaced out,
  and are asked again after a pause if cTrader still refuses; those of a chart already left are
  dropped. The newest candle no longer shows up late because of it.
- cTrader: on weekly and monthly charts the newest candle is there at once too, built from the
  daily bars since the broker's last finished week or month.

## v0.3.2

- Desktop app updates itself: it looks for a new version when it starts and every few hours,
  and a card offers "Update and restart" (with download progress). Settings → Updates shows the
  version and checks by hand. Updates are signed; only ones signed with ChartDesk's key install.

## v0.3.1

- cTrader: the live candle now moves with every price. cTrader sends the forming bar without a
  close (the close is the latest bid) and names its timeframe ("H1"); the chart used to stay at
  the price it was loaded with, so each timeframe showed a different last price.
- cTrader: the newest candle is there as soon as the chart opens. cTrader's history stops at the
  last finished bar, so the one being made is built from the 1-minute bars under it (5-minute
  for days) instead of waiting for the first live message.

## v0.3.0

cTrader (desktop app), drawing templates and labels, multi-select, a smoother crosshair,
and the desktop app for macOS and Windows.

- Drawing templates: save a drawing's look as a named template, e.g. a dashed rectangle
  called "FVG" or a dotted line called "Liquidity", and give it to any other drawing of that
  kind with one click (bookmark button in the style bar). New drawings of that kind take the
  template's look; templates are kept in backups.
- Text on lines and boxes (A button in the style bar): type a word like "FVG" and pick one of
  nine places: above, on or below a line at its start, middle or end (turned along the line),
  or the top, middle or bottom of a box, left, center or right. With its own size.
- The alert bell beside the price scale is back to its old size.
- The alert bell next to the price scale is a little bigger and disappears the moment the
  mouse reaches the price scale, like TradingView's.
- Smoother, calmer crosshair: thin solid lines in the theme's text color, mostly see-through,
  that follow every mouse move as it happens (the chart library's lines lagged and jumped from
  bar to bar). The cursor over the chart is a cross sitting right on the mouse; with the
  magnet on, the lines jump to the nearest open, high, low or close while the cross stays with
  the mouse.
- Softer alert lines: short, see-through dashes.
- cTrader as a data source in the desktop app: prices straight from your own broker
  (Pepperstone, IC Markets and other cTrader brokers), live and without delay, with history.
  Click **Connect cTrader**, sign in with your cTrader ID in the browser, and the app uses
  your account (a free demo account works). Symbols from cTrader also show up in the search
  across all sources. Read-only: ChartDesk never places orders.
- Select several drawings at once, like TradingView: ⌘/Ctrl + click adds a drawing to the
  selection (or takes it out), ⌘/Ctrl + drag selects every drawing in an area, ⌘/Ctrl + A
  selects them all. Delete removes them, dragging one moves them all, the arrow keys move
  them, and one undo brings them back.
- Desktop app for macOS and Windows (Tauri): the same app in its own window. Full screen is
  the window's own; chart images and backups are saved through a real "Save as" dialog; links
  open in your browser. Installers are built on GitHub (Actions → Desktop app), not signed yet.
- Rectangles and parallel channels have separate border and fill colors (two swatches in the
  style bar); templates keep both.
- Long/short positions show their target, stop and R:R labels only while pointed at or
  selected; the R:R label sits just under the entry line so the line stays visible; the
  target and width handles are squares, as in TradingView.
- Lines held at 45° with ⇧ (Shift) no longer wobble: the end snaps to a bar first and the
  height follows it exactly.
- A selected drawing keeps its look and shows its handles (the dots at its points), instead of
  turning thicker.
- The magnet (and holding ⌘/Ctrl) acts only while drawing or moving a drawing. With the plain
  cursor the crosshair moves freely, so ⌘/Ctrl shortcuts don't make it jump to the candles.
- "Remove all drawings" and "Restore backup" ask in the app's own dialog instead of the
  browser's box at the top of the window.
- Tooltips use the theme's colors (dark on the dark theme) instead of a white bubble.
- The alert bell next to the price scale glides with the mouse: before, it stood still while
  the mouse was on it and then jumped (a couple of dollars at a time on gold), so some prices
  couldn't be picked.
- "Alert set: …" in the status line is a short confirmation now: it goes away after a few
  seconds, and at once if that alert is deleted or moved.
- One symbol search for every source: type "xau", "eur" or "btc" and the list shows matches
  from Binance, Bybit TradFi and Binance TradFi together, each with its source on the right.
  Picking one switches the chart to that source on its own; no need to change the data source
  first. The watchlist's add box searches the same way.
- Drop-down menus (data source, replay speed, font sizes) are now the app's own, so they look
  the same on Windows as on a Mac. The data source menu shows what each source covers.
- When a data source can't be reached, the message says which site (for example, a school or
  office network blocking Binance) instead of a general "Network error".
- With "reduce motion" on (on Windows: Settings → Accessibility → Visual effects → Animation
  effects off), menus fade in instead of sliding; colors and fades no longer switch abruptly.
- Forex, gold, oil and stocks with no account: two new data sources, **Bybit TradFi**
  (EUR/USD, GBP/USD, USD/JPY, gold, silver, oil, US stocks and ETFs) and **Binance TradFi**
  (gold, silver, oil, US, Hong Kong and Korean stocks). Both are perpetual futures that follow
  the real market; they trade around the clock, so there are weekend candles. Live updates,
  older history as you scroll, and search by name ("gold", "apple").
- Symbol search shows a plain name next to the code (XAUUSDT · Gold).
- The watchlist can hold symbols from several sources at once. New symbols come from the
  chart's source; symbols from another source show its name under them.
- The style bar and the replay bar can be moved: drag the grip on their left. They stay where
  you put them; double-click the grip to put them back.
- Dates and numbers are always in English, like the rest of the app, whatever the computer's
  language (a Turkish Mac showed "25 Kas 2026" in the replay bar).
- Bar replay: the replay button in the top bar lets you pick a bar; everything after it
  disappears, and you play the chart forward from there (0.5× to 10× bars per second, Space to
  play or pause, ⇧→ for one bar). Switching timeframe or symbol keeps the replay's date and
  shows only bars that had closed by then, so nothing from the future shows. Drawings work as
  usual; alerts keep watching the live price. The × button goes back to real time.
- Show a drawing only on some timeframes (clock button in the style bar): presets such as
  "4H and above" or "Only 15m", or any set of timeframes. The drawings list shows which
  drawings are not on the current timeframe.
- Drawings are now stored in the browser's database (IndexedDB) instead of localStorage, which
  held only about 5 MB (roughly 20,000 drawings) for the whole app. Existing drawings move over
  on their own the first time.
- Faster with many drawings: drawings off screen are skipped, saving waits for a pause in
  quick changes, undo keeps lighter copies, and price labels are only made for lines on screen.
- ChartDesk now runs on the web with nothing to install:
  https://smugliankas.github.io/chartdesk/ (published by GitHub Actions on every push).
- Backup: export your drawings, alerts, watchlist and settings to one file from ⚙ Settings,
  and restore them from it (also to move to another computer or browser).
- Chart image: the camera button downloads the chart as a PNG (⌥⌘S / Ctrl+Alt+S) or copies
  it to paste anywhere (⇧⌘S / Ctrl+Shift+S). The image has a header with the symbol,
  timeframe and last bar, and leaves out the selection handles.
- Icon for the browser tab, and a description for link previews.
- Full screen: button in the top bar or ⇧F (Shift+F). Esc first cancels what is going on (a
  tool, a selection, a menu) and leaves full screen only when there is nothing left to cancel
  (Chrome and Edge; holding Esc always exits. In Safari and Firefox the browser keeps Esc for
  leaving full screen).
- ⇧A (Shift+A) turns auto-fit of the price scale on and off.
- New drawing tools: horizontal ray (⌥J), cross line (⌥C), arrow, parallel channel (three
  clicks: two for the base line, one for the width), price range, date range (bars, time and
  volume) and brush. Horizontal rays, cross lines and arrows can carry alerts.
- The left toolbar groups tools like TradingView: each button shows the tool used last from its
  group. The thin strip next to the button opens the others (so do a right-click and a long
  press on the button).
- Drawings list: the layers button in the top bar lists every drawing on the symbol. Click one
  to select it; hide, lock or delete it from its row. Hidden drawings stay saved.
- The watchlist and the drawings list share the right panel; it remembers which one was open
  and its width.
- Watchlist: a panel on the right (list button in the top bar) with live price and 24h change
  for your symbols. Click a row to open it on the chart; add symbols with the search box,
  remove them with ×. Prices use each market's own decimals and flash green or red when they
  change; the 24h change is always green or red, whatever the candle colors are. Drag the
  panel's left edge to resize it (double-click to reset). Saved between visits.
- Red and green in the app (24h change, errors, delete buttons) no longer follow the candle
  colors, so they stay readable with black-and-white candles.
- Right-click menu: on a drawing (duplicate, copy, lock, bring to front, send to back, alert,
  delete) and on the empty chart (alert at that price, paste, hide drawings, reset the view,
  remove all drawings).
- Copy, paste and duplicate drawings with ⌘/Ctrl + C, V and D.
- Lock a drawing (style bar or right-click) so it can't be moved or changed by accident.
- Hide all drawings with the eye button in the sidebar; picking a drawing tool shows them again.
- Arrow keys move the selected drawing by one bar (left/right) or one pixel (up/down); with
  Shift, by ten. A series of presses is undone in one step.
- Hold Shift while drawing a trend line, ray or extended line, or while dragging one of its
  ends, to keep it horizontal, vertical or at 45°.
- Automated tests (Vitest) for the CSV reader, drawing geometry, Fibonacci levels, bar
  countdown, alert levels and color helpers. GitHub Actions runs type checking, the tests and
  a build on every push and pull request.

- Price alerts: get a sound, a desktop notification and an on-screen message when the price
  crosses a level. Set one from the bell menu, with the bell that follows the cursor next to
  the price scale, with ⌥/Alt + A at the cursor price, or on a selected horizontal line, trend
  line, ray or extended line (the alert follows the line, also when it is moved). Alerts are
  watched for every symbol, not only the one on the chart, while ChartDesk is open. Fired
  alerts can be turned on again or cleared. Hover an alert line to see its price and a ×
  to delete it; drag the line to move the alert. Alerts use the chart's text color.

- Long/short positions: handles work like TradingView's (entry handle: entry price and start
  time; target and stop: price only; right edge: end time only), and target or stop can no
  longer be dragged across the entry. Target and stop zone colors can be changed from the
  style bar.
- Fibonacci: level labels are now to the right of the lines. Turn each level on or off (e.g. only 0, 0.5 and 1 for a range) and hide the dashed
  trend line, from the levels button in the style bar. New Fibonacci drawings start with the
  last choice.
- Style bar: separators only appear between the controls that are shown.
- Hold ⌘ (Mac) or Ctrl (Windows/Linux) for a temporary magnet, like TradingView: while held,
  the crosshair and drawing points snap to the nearest open, high, low or close. If the magnet
  is already on, holding the key turns it off. The crosshair now also snaps while the magnet is on.
- Polish: menus, lists, the style bar and dialogs open with short animations; buttons react
  to hover and clicks; selected buttons use a soft blue gradient; timeframes sit in one outlined group; fast tooltips that show keyboard shortcuts as keys; a thin loading bar
  and a dimmed chart while data loads; matches highlighted in symbol search; Esc closes menus.
  Animations are turned off when the system asks for reduced motion.

## v0.2.0

Customization, chart settings and a few TradingView favorites.

- Drawing styles: select a drawing to change its color (palette or custom), line width,
  line style (solid, dashed, dotted) and, for text, font size. Style changes can be undone.
- Each tool remembers the last style you used, so new drawings start with it.
- Chart settings (⚙): dark and light app themes; separate up/down colors for candle bodies,
  borders and wicks (borders and wicks can be turned off); background color; vertical and
  horizontal grid lines and grid color. Saved between visits. The theme only changes the app;
  the chart's colors are set separately, so a dark app with a light chart works.
- Show or hide volume, from the settings or the "vol" button on the chart.
- Countdown to bar close: the last-price label on the price scale shows the time left until
  the current bar closes on a second line, updated every second. Can be turned off in the settings.
- Monthly timeframe (1M). Timeframes are labeled 1m, 5m, 15m, 30m, 1H, 4H, 1D, 1W, 1M.
- Text settings: color and size of the price/time scale labels and the symbol name.
  If the chosen color is hard to read on the background, a readable one is used instead.
- Dark theme is now neutral black instead of dark blue, and the border lines next to the
  price and time axes are gone for a cleaner look.
- Drawings that would be hard to see on the current background (e.g. white text on the
  light theme) are drawn in the theme's text color.
- Price labels pick dark or white text depending on their background color.
- The "auto" button now turns auto-fit on and off.

## v0.1.0

First public release of ChartDesk: free, open-source charting with unlimited drawings.

**Highlights**

- Candlestick chart with volume, 1m to 1w timeframes
- Drawing tools: trend line, ray, extended line, horizontal/vertical lines, rectangle, Fibonacci,
  long/short position, text
- No limit on drawings; saved per symbol, kept across timeframes
- Measure tool, magnet mode, undo/redo, keyboard shortcuts
- Older history loads as you scroll left
- Data: Binance (live, with symbol search) and CSV files (including MetaTrader 5 exports)
- Log scale, auto-fit and scroll-to-latest controls

**Getting started**

```bash
npm install
npm run dev
```
