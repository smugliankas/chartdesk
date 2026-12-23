import { bar, expect, plotArea, test } from './market';

// Previous day/week/month high and low, from the source's daily, weekly and monthly bars.

const DAY = 86_400;
const WEEK = 604_800;
/** A made-up daily or weekly bar's high and low, as the legend shows them. */
const hl = (start: number, step: number) => {
  const b = bar('BTCUSDT', start, step);
  return { high: b[2], low: b[3] };
};

test('shows the previous day and week high and low, and keeps to the past in a replay', async ({ app, market }) => {
  await app.locator('#indicatorsButton').click();
  await app.locator('.indicator-item', { hasText: 'Previous Day/Week/Month' }).click();
  await app.keyboard.press('Escape');
  const row = app.locator('.indicator-row', { hasText: 'PDH/PDL' });
  await expect(row).toHaveCount(1);
  // Off the chart, the legend shows the levels at the last bar (on it, at the bar under the mouse).
  await app.mouse.move(700, 895);

  // Yesterday's and last week's bars, from the source's own 1d and 1w bars (the month is off).
  const now = Date.now() / 1000;
  const today = Math.floor(now / DAY) * DAY;
  const thisWeek = Math.floor(now / WEEK) * WEEK;
  const day = hl(today - DAY, DAY);
  const week = hl(thisWeek - WEEK, WEEK);
  const values = row.locator('.indicator-values');
  await expect(values).toHaveText(`PDH ${day.high}PDL ${day.low}PWH ${week.high}PWL ${week.low}`);
  expect(market.klineRequests).toContain('BTCUSDT 1d');
  expect(market.klineRequests).toContain('BTCUSDT 1w');
  expect(market.klineRequests).not.toContain('BTCUSDT 1M');

  // The month, turned on in the settings.
  await row.dblclick();
  const panel = app.locator('.chart-panel.active .indicator-settings');
  await panel.locator('.level-row[data-period="month"] input[type="checkbox"]').check();
  await expect(values).toContainText('PMH');
  expect(market.klineRequests).toContain('BTCUSDT 1M');
  await app.keyboard.press('Escape');

  // In a replay: the levels of the day before the replay's day, not today's.
  const area = await plotArea(app);
  await app.locator('#replay').click();
  await app.mouse.click(area.x + area.width * 0.4, area.y + area.height * 0.5);
  await app.mouse.move(area.x + area.width / 2, area.y + area.height + 200);
  const date = await app.locator('#replayBar .rp-date').textContent();
  const at = Date.parse(date!) / 1000;
  expect(at).toBeGreaterThan(0);
  const replayDay = Math.floor(at / DAY) * DAY;
  const past = hl(replayDay - DAY, DAY);
  await expect(values).toContainText(`PDH ${past.high}PDL ${past.low}`);

  // On the daily chart the day's own levels say nothing: only the week and month stay.
  await app.locator('#replayBar .rp-exit').click();
  await app.locator('#timeframes button', { hasText: '1D' }).click();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT · 1D');
  await expect(values).not.toContainText('PDH');
  await expect(values).toContainText('PWH');
});
