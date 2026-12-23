import { expect, plotArea, test } from './market';

// Trading in bar replay: the order ticket, positions closing on their stop, the Trades view.

test('trades in a replay: an order, its stop, and the session kept afterwards', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('#replay').click();
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  const ticket = app.locator('#orderTicket');
  // Folded at first: a click opens it.
  await expect(ticket).toHaveClass(/folded/);
  await expect(ticket.locator('.ot-buy')).toBeHidden();
  await ticket.click();
  await expect(ticket.locator('.ot-buy')).toBeVisible();

  // The market price: the last close (with the mouse off the chart, the legend shows it).
  await app.mouse.move(area.x + area.width / 2, area.y + area.height + 200);
  const price = Number(await app.locator('.chart-panel.active .legend span').last().textContent());
  expect(price).toBeGreaterThan(0);

  // A stop on the wrong side is refused with a reason.
  await ticket.locator('input[data-field="sl"]').fill((price + 50).toFixed(2));
  await ticket.locator('.ot-buy').click();
  await expect(ticket.locator('.ot-note')).toHaveText('The stop loss must be below the entry.');

  // A long with a close stop and a far target: 1R = $250.
  await ticket.locator('input[data-field="sl"]').fill((price - 30).toFixed(2));
  await ticket.locator('input[data-field="tp"]').fill((price + 90).toFixed(2));
  await ticket.locator('input[data-field="risk"]').fill('250');
  await expect(ticket.locator('.ot-note')).toHaveText('target 3.00R · 1R = $250');
  await ticket.locator('.ot-buy').click();

  if (!(await app.locator('#tradesPanel').isVisible())) await app.locator('#tradesToggle').click();
  const panel = app.locator('#tradesPanel');
  await expect(panel.locator('.tp-row.live')).toHaveCount(1);
  await expect(panel.locator('.tp-row.live')).toContainText('Long');

  // Step until the stop or the target closes it.
  for (let i = 0; i < 60 && (await panel.locator('.tp-row.live').count()) > 0; i++) await app.keyboard.press('Shift+ArrowRight');
  await expect(panel.locator('.tp-row.live')).toHaveCount(0);
  const closed = panel.locator('.tp-row:not(.live)');
  await expect(closed).toHaveCount(1);
  await expect(closed).toContainText(/−1R · −\$250|\+3R · \+\$750/);
  // Its result is also on the chart (drawn on the canvas, so not checked here).

  // The ticket folds away again.
  await ticket.locator('.ot-fold').click();
  await expect(ticket).toHaveClass(/folded/);

  // Leaving the replay keeps the session.
  await app.locator('#replayBar .rp-exit').click();
  await expect(ticket).toBeHidden();
  await expect(panel.locator('.tp-session')).toHaveCount(1);
  await expect(panel.locator('.tp-session-name')).toHaveText('BTCUSDT · 1H');
  await app.reload();
  await expect(app.locator('.chart-panel.active .legend')).toContainText('BTCUSDT');
  if (!(await app.locator('#tradesPanel').isVisible())) await app.locator('#tradesToggle').click();
  await expect(app.locator('#tradesPanel .tp-session')).toHaveCount(1);
});

test('a long position drawing becomes an order from the right-click menu', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('#replay').click();
  await app.mouse.click(area.x + area.width * 0.6, area.y + area.height * 0.5);
  await expect(app.locator('#orderTicket')).toBeVisible();

  // Long position tool: one click places entry, stop and target around it.
  await app.locator('.chart-panel.active .chart').click({ position: { x: 300, y: 300 } });
  await app.keyboard.press('Alt+L');
  const x = area.x + area.width * 0.45;
  const y = area.y + area.height * 0.55;
  await app.mouse.click(x, y);
  await app.mouse.click(x, y, { button: 'right' });
  const menu = app.locator('.context-menu');
  await expect(menu).toContainText('Buy now at market');
  await menu.locator('.context-item', { hasText: /^Buy (limit|stop) at/ }).click();

  const panel = app.locator('#tradesPanel');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.tp-row.live')).toHaveCount(1);
  await expect(panel.locator('.tp-row.live')).toContainText(/Waiting|R ·/);
  // Cancel it.
  await panel.locator('.tp-row.live .tp-close').click();
  await expect(panel.locator('.tp-row.live')).toHaveCount(0);
});

test('the stop and target lines of a trade can be dragged on the chart', async ({ app }) => {
  const area = await plotArea(app);
  await app.locator('#replay').click();
  await app.mouse.click(area.x + area.width * 0.5, area.y + area.height * 0.5);
  const ticket = app.locator('#orderTicket');
  await ticket.click();
  await app.mouse.move(area.x + area.width / 2, area.y + area.height + 200);
  const price = Number(await app.locator('.chart-panel.active .legend span').last().textContent());

  // A long with its stop and target well inside the chart.
  await ticket.locator('input[data-field="sl"]').fill((price - 500).toFixed(2));
  await ticket.locator('input[data-field="tp"]').fill((price + 500).toFixed(2));
  await ticket.locator('.ot-buy').click();
  if (!(await app.locator('#tradesPanel').isVisible())) await app.locator('#tradesToggle').click();
  const row = app.locator('#tradesPanel .tp-row.live');
  await expect(row).toHaveCount(1);
  const slInput = row.locator('.tp-level input').first();
  await expect(slInput).toHaveValue((price - 500).toFixed(2));

  // Where the draggable lines are: the heights at which the cursor turns to ns-resize.
  const lineYs = () =>
    app.evaluate(() => {
      const chart = document.querySelector<HTMLElement>('.chart-panel.active .chart')!;
      const r = chart.getBoundingClientRect();
      const found: number[] = [];
      for (let y = 2; y < r.height - 30; y++) {
        chart.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: r.left + r.width / 3, clientY: r.top + y }));
        if (chart.style.cursor === 'ns-resize' && (found.length === 0 || y - found[found.length - 1] > 12)) found.push(y + 5);
      }
      return found; // the middle of each line's band, top to bottom
    });
  const [tpY, slY] = await lineYs();
  // lineYs counts from the chart's own top (the chart runs under the glass top bar).
  const chartTop = (await app.locator('.chart-panel.active .chart').boundingBox())!.y;
  expect(slY).toBeGreaterThan(tpY);

  // Drag the stop up, closer to the entry: the trade takes the new stop.
  const x = area.x + area.width / 3;
  await app.mouse.move(x, chartTop + slY + 40);
  await expect(app.locator('.chart-panel.active .price-alert')).toBeVisible();
  // On the line, the alert bell keeps away (a press there drags the line, not the bell's menu).
  await app.mouse.move(x, chartTop + slY, { steps: 4 });
  await expect(app.locator('.chart-panel.active .price-alert')).toBeHidden();
  await app.mouse.down();
  await app.mouse.move(x, chartTop + slY - 30, { steps: 5 });
  await app.mouse.up();
  const newSl = Number(await slInput.inputValue());
  expect(newSl).toBeGreaterThan(price - 500);
  expect(newSl).toBeLessThan(price);

  // Dragged past the current price: refused with the reason, and the stop stays.
  const [, slNow] = await lineYs();
  await app.mouse.move(x, chartTop + slNow);
  await app.mouse.down();
  await app.mouse.move(x, chartTop + tpY, { steps: 8 });
  await app.mouse.up();
  await expect(app.locator('.trade-note')).toHaveText('The stop loss must be below the current price.');
  await expect(app.locator('.trade-note')).toBeVisible();
  await expect(slInput).toHaveValue(newSl.toFixed(2));
});
