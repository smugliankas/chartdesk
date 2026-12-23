// @ts-expect-error: Node's own module; the app's type check leaves out Node's types
import { execFileSync } from 'node:child_process';
// @ts-expect-error: as above
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { attachMarket, candles, NOW } from './market';
import { addIndicator, dayLevelsOnly, goldSetup, outcome, replayTime, seed, settings, sslLine } from './setup';

// The README's short animations, as animated WebP: a third of a GIF's size at better quality,
// and shown by GitHub and every current browser. Run with `npm run showcase`; they go to
// docs/showcase/. Everything on them is made up (showcase/market.ts).
//
// Frames are taken with the page's clock paused (Playwright's fake clock drives
// requestAnimationFrame, timers and performance.now), so every frame is exactly FRAME_MS after
// the one before, whatever the machine's speed, and each run gives the same pictures. They are
// put together by `img2webp` from libwebp (BSD-3-Clause; `brew install webp`): nothing is added
// to the project's dependencies. Without it the animations are skipped.

const OUT = 'docs/showcase';
const FRAMES = 'test-results/showcase-frames';
const FRAME_MS = 40;

// Smaller than the screenshots: GitHub shows a README picture about 900 px wide, and every
// pixel of every frame counts in the file's size. 1152 is the narrowest the top bar fits in.
test.use({ viewport: { width: 1152, height: 720 }, deviceScaleFactor: 1 });

function hasImg2webp(): boolean {
  try {
    execFileSync('img2webp', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

test.skip(!hasImg2webp(), 'img2webp (libwebp) is not installed: brew install webp');
// Taking a few hundred frames and encoding them takes a minute or two each.
test.describe.configure({ timeout: 300_000 });

/**
 * A pointer drawn in the page, since a screenshot leaves out the system's: the chart's own cross
 * picture where the page shows it (the chart), elsewhere an arrow.
 */
async function showPointer(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const ARROW =
      'data:image/svg+xml,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="22" viewBox="0 0 16 22"><path d="M1 1v17l4.5-4.2 3.1 7 3-1.3-3-6.9H15z" fill="#fff" stroke="#000" stroke-width="1.2" stroke-linejoin="round"/></svg>',
      );
    const img = document.createElement('img');
    img.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;display:none';
    let shown = '';
    window.addEventListener(
      'pointermove',
      (e) => {
        if (!img.isConnected) document.body.append(img);
        const cursor = getComputedStyle(e.target as Element).cursor;
        const url = /url\("?([^")]+)"?\)/.exec(cursor);
        const hotspot = /\)\s+([\d.]+)\s+([\d.]+)/.exec(cursor);
        const src = url ? url[1] : ARROW;
        if (src !== shown) img.src = shown = src;
        const [hx, hy] = url && hotspot ? [+hotspot[1], +hotspot[2]] : [1, 1];
        img.style.display = 'block';
        img.style.transform = `translate(${e.clientX - hx}px, ${e.clientY - hy}px)`;
      },
      true,
    );
  });
}

/** Opens the app with the clock at NOW, waits for the chart, then stops the clock. */
async function open(page: Page, legend: string, setup?: () => Promise<void>): Promise<void> {
  await showPointer(page);
  await page.clock.install({ time: NOW });
  await attachMarket(page);
  await page.goto('./');
  await expect(page.locator('.chart-panel.active .legend')).toContainText(legend);
  if (setup) await setup();
  // Hold the clock: from here on time moves only by FRAME_MS per frame.
  const t = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(t + 500);
  await settle(page);
}

/** Runs the paused clock for a while, frame by frame (pauseAt jumps without drawing in between). */
async function settle(page: Page, ms = 2000): Promise<void> {
  await page.clock.runFor(ms);
}

/**
 * Where a price and a bar are on the page, read from the app itself: the bell beside the price
 * scale names the price at the mouse, and the legend shows the bar under it. The chart must not
 * move or rescale afterwards.
 */
async function axes(page: Page, symbol: string, tf: string) {
  const box = (await page.locator('.chart-panel.active .chart').boundingBox())!;
  const bars = candles(symbol, tf);
  const priceAt = async (x: number, y: number) => {
    await page.mouse.move(x, y);
    const label = (await page.locator('.chart-panel.active .price-alert').getAttribute('aria-label')) ?? '';
    return Number(/([\d.,]+)\s*$/.exec(label)![1].replace(/,/g, ''));
  };
  const barAt = async (x: number, y: number) => {
    await page.mouse.move(x, y);
    const text = (await page.locator('.chart-panel.active .legend').textContent()) ?? '';
    const m = /O\s*([\d.,]+)\s*H\s*[\d.,]+\s*L\s*[\d.,]+\s*C\s*([\d.,]+)/.exec(text)!;
    const [o, c] = [m[1], m[2]].map((v) => v.replace(/,/g, ''));
    const decimals = o.split('.')[1]?.length ?? 0;
    const i = bars.findIndex((b) => b.open.toFixed(decimals) === o && b.close.toFixed(decimals) === c);
    expect(i, `the bar under x ${x}`).toBeGreaterThanOrEqual(0);
    return i;
  };
  const midX = box.x + (box.width - 90) / 2;
  const [y1, y2] = [box.y + box.height * 0.25, box.y + box.height * 0.6];
  const [p1, p2] = [await priceAt(midX, y1), await priceAt(midX, y2)];
  const [x1, x2] = [box.x + (box.width - 90) * 0.2, box.x + (box.width - 90) * 0.8];
  const [i1, i2] = [await barAt(x1, y1), await barAt(x2, y1)];
  const index = (time: number) => bars.findIndex((b) => b.time >= time);
  return {
    y: (price: number) => y1 + ((price - p1) * (y2 - y1)) / (p2 - p1),
    x: (time: number) => x1 + ((index(time) - i1) * (x2 - x1)) / (i2 - i1),
  };
}

type Point = { x: number; y: number };

/** Takes frames and puts them together into docs/showcase/<name>.webp. */
class Recorder {
  private n = 0;
  private readonly dir: string;
  /** Where the mouse is (Playwright doesn't say). */
  at: Point = { x: 0, y: 0 };

  constructor(
    private readonly page: Page,
    private readonly name: string,
  ) {
    this.dir = `${FRAMES}/${name}`;
    rmSync(this.dir, { recursive: true, force: true });
    mkdirSync(this.dir, { recursive: true });
  }

  /** Moves the clock on by one frame and takes it. */
  async frame(): Promise<void> {
    await this.page.clock.runFor(FRAME_MS);
    await this.page.screenshot({ path: `${this.dir}/${String(this.n++).padStart(4, '0')}.png` });
  }

  async frames(count: number, each?: (i: number) => Promise<void>): Promise<void> {
    for (let i = 0; i < count; i++) {
      if (each) await each(i);
      await this.frame();
    }
  }

  /** Holds still for `ms`. */
  async hold(ms: number): Promise<void> {
    await this.frames(Math.round(ms / FRAME_MS));
  }

  async moveTo(p: Point): Promise<void> {
    await this.page.mouse.move(p.x, p.y);
    this.at = p;
  }

  /** Moves the mouse to `to` over `ms`, eased, a frame at each step. */
  async glide(to: Point, ms: number): Promise<void> {
    const from = this.at;
    const steps = Math.max(1, Math.round(ms / FRAME_MS));
    await this.frames(steps, async (i) => {
      const f = (i + 1) / steps;
      const e = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
      await this.moveTo({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
    });
  }

  /** A click where the mouse is, with a frame between press and release. */
  async click(): Promise<void> {
    await this.page.mouse.down();
    await this.frame();
    await this.page.mouse.up();
    await this.frame();
  }

  /** Presses at `from`, drags to `to` over `ms`, lets go. */
  async drag(from: Point, to: Point, ms: number): Promise<void> {
    await this.glide(from, 350);
    await this.page.mouse.down();
    await this.hold(120);
    await this.glide(to, ms);
    await this.hold(120);
    await this.page.mouse.up();
    await this.frame();
  }

  /** Writes the animation: lossy frames (identical ones merged by the encoder), looping. */
  save(quality = 50): void {
    const files = Array.from({ length: this.n }, (_, i) => `${this.dir}/${String(i).padStart(4, '0')}.png`);
    const out = `${OUT}/${this.name}.webp`;
    execFileSync('img2webp', ['-loop', '0', '-lossy', '-q', String(quality), '-m', '6', '-d', String(FRAME_MS), ...files, '-o', out]);
    console.log(`${out}: ${this.n} frames, ${(statSync(out).size / 1024).toFixed(0)} kB`);
  }
}

/** The center of an element on the page. */
async function centerOf(page: Page, selector: string): Promise<Point> {
  const b = (await page.locator(selector).first().boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/**
 * The selected drawing's handle closest to `guess` straight above or below it: where the chart
 * shows a handle's cursor. The mouse goes back where it was (no frame is taken meanwhile).
 */
async function handleNear(page: Page, rec: Recorder, guess: Point): Promise<Point> {
  const back = rec.at;
  try {
    for (let d = 0; d <= 16; d++) {
      for (const dy of d === 0 ? [0] : [-d, d]) {
        await page.mouse.move(guess.x, guess.y + dy);
        if ((await page.locator('.chart-panel.active .chart').evaluate((el) => el.style.cursor)) === 'pointer') return { x: guess.x, y: guess.y + dy };
      }
    }
    throw new Error(`no handle near ${guess.x}, ${guess.y}`);
  } finally {
    await page.mouse.move(back.x, back.y);
  }
}

test('smooth scrolling and zooming', async ({ page }) => {
  await seed(page, {
    // The price scale follows what is shown (auto), easing along with the scrolling.
    settings: settings('XAUUSD', '15m', true),
    tabs: { tabs: [{ id: 'a', provider: 'hyperliquid', symbol: 'XAUUSD', timeframe: '15m' }], active: 'a' },
    panel: { open: false, view: 'watchlist', width: 280 },
  });
  await open(page, 'XAUUSD', async () => {
    await addIndicator(page, 'ICT Killzones');
    await addIndicator(page, 'Previous Day');
    await dayLevelsOnly(page);
    await expect(page.getByText(/^PDH \d/)).toBeVisible();
  });
  const box = (await page.locator('.chart-panel.active .chart').boundingBox())!;
  const at = { x: box.x + (box.width - 90) * 0.72, y: box.y + box.height * 0.45 };
  const rec = new Recorder(page, 'smooth-zoom');
  await rec.moveTo(at);
  await settle(page, 500);
  await rec.hold(600);
  // Zoom out with three clicks of a mouse wheel, look back with a trackpad swipe and come back,
  // then zoom in again: it ends where it began, so the loop has no jump.
  for (let k = 0; k < 3; k++) {
    await page.mouse.wheel(0, 100);
    await rec.frames(3);
  }
  await rec.hold(700);
  // A trackpad sends small sideways deltas about every 16 ms, fast in the middle of the swipe
  // and slow at both ends. Playwright's mouse.wheel can't be used for it: its events carry a
  // mouse wheel's click steps (wheelDeltaX in 120s), so the app takes each one for a click.
  const swipe = async (peak: number, ms: number) => {
    const n = Math.round(ms / FRAME_MS);
    await rec.frames(n, async (i) => {
      const deltas = [0, 1].map((k) => peak * Math.sin((Math.PI * (i + (k + 0.5) / 2)) / n));
      await page.evaluate(
        ({ deltas, x, y }) => {
          const target = document.elementFromPoint(x, y)!;
          for (const deltaX of deltas)
            target.dispatchEvent(new WheelEvent('wheel', { deltaX, deltaY: 0, clientX: x, clientY: y, bubbles: true, cancelable: true }));
        },
        { deltas, x: at.x, y: at.y },
      );
    });
  };
  await swipe(-14, 800);
  await rec.hold(500);
  await swipe(14, 800);
  await rec.hold(500);
  for (let k = 0; k < 3; k++) {
    await page.mouse.wheel(0, -100);
    await rec.frames(3);
  }
  await rec.hold(900);
  rec.save();
});

test('marking up an ICT setup', async ({ page }) => {
  await seed(page, {
    settings: settings('XAUUSD', '15m'),
    tabs: { tabs: [{ id: 'a', provider: 'hyperliquid', symbol: 'XAUUSD', timeframe: '15m' }], active: 'a' },
    panel: { open: false, view: 'watchlist', width: 280 },
    'drawings:hyperliquid:XAUUSD': [sslLine()],
  });
  await open(page, 'XAUUSD', async () => {
    await addIndicator(page, 'ICT Killzones');
    await addIndicator(page, 'Previous Day');
    await dayLevelsOnly(page);
    await expect(page.getByText(/^PDH \d/)).toBeVisible();
  });
  const { gap, dip, pdh, stop } = goldSetup();
  const { x, y } = await axes(page, 'XAUUSD', '15m');
  const rec = new Recorder(page, 'drawing');
  const box = (await page.locator('.chart-panel.active .chart').boundingBox())!;
  const rest = { x: box.x + box.width * 0.45, y: box.y + box.height * 0.3 };
  await rec.moveTo(rest);
  await settle(page, 300);
  await rec.hold(700);

  // The fair value gap: the rectangle tool, then its two corners.
  await rec.glide(await centerOf(page, '#sidebar [data-tip^="Rectangle"]'), 600);
  await rec.click();
  await rec.glide({ x: x(gap.time), y: y(gap.top) }, 700);
  await rec.click();
  await rec.glide({ x: x(dip.time), y: y(gap.bottom) }, 700);
  await rec.click();
  await rec.hold(500);

  // A long from the top of the gap: placed with one click, then its target dragged to the
  // previous day's high and its stop under London's sweep.
  await rec.glide(await centerOf(page, '#sidebar [data-tip^="Long position"]'), 700);
  await rec.click();
  const entry = { x: x(dip.time), y: y(gap.top) };
  await rec.glide(entry, 800);
  await rec.click();
  await rec.hold(400);
  // makePosition's default: the stop 8% of the pane's height away, the target twice that.
  const risk = (box.height - 30) * 0.08;
  await rec.drag(await handleNear(page, rec, { x: entry.x, y: entry.y - 2 * risk }), { x: entry.x, y: y(pdh) }, 600);
  await rec.drag(await handleNear(page, rec, { x: entry.x, y: entry.y + risk }), { x: entry.x, y: y(stop) }, 500);
  // A click on an empty part of the chart lets go of the position; the loop starts from there.
  await rec.glide(rest, 700);
  await rec.click();
  await rec.hold(1800);
  rec.save();
});

test('trading in bar replay', async ({ page }) => {
  await seed(page, {
    settings: settings('NAS100', '15m', true),
    tabs: { tabs: [{ id: 'a', provider: 'hyperliquid', symbol: 'NAS100', timeframe: '15m' }], active: 'a' },
    panel: { open: false, view: 'trades', width: 300 },
  });
  const bars = candles('NAS100', '15m');
  let trade: { long: boolean; close: number; risk: number; bars: number } | null = null;
  // Set up while the clock runs: the replay steps on timers and draws in frames.
  await open(page, 'NAS100', async () => {
    const { x } = await axes(page, 'NAS100', '15m');
    const box = (await page.locator('.chart-panel.active .chart').boundingBox())!;
    // Into replay, a day and a half back, at 10 bars a second.
    await page.locator('#replay').click();
    await page.mouse.click(x(bars[bars.length - 150].time), box.y + box.height * 0.5);
    await page.locator('#replayBar select.rp-speed').evaluate((el: HTMLSelectElement) => {
      el.value = String([...el.options].findIndex((o) => o.text === '10×'));
      el.dispatchEvent(new Event('change'));
    });
    const ticket = page.locator('#orderTicket');
    await ticket.click();
    // The next bar from which a 1:2 trade with $200 at risk reaches its target soon, but not at once.
    for (let tries = 0; tries < 200 && !trade; tries++) {
      const time = await replayTime(page);
      const bar = bars.find((b) => b.time === time)!;
      const risk = Math.round(bar.close * 0.0025);
      for (const long of [true, false]) {
        const end = outcome('NAS100', '15m', time, long, bar.close, risk);
        if (!trade && end?.result === 'win' && end.bars >= 8 && end.bars <= 45) trade = { long, close: bar.close, risk, bars: end.bars };
      }
      if (!trade) {
        await page.keyboard.press('Shift+ArrowRight');
        await expect.poll(() => replayTime(page)).toBeGreaterThan(time);
      }
    }
    expect(trade, 'a trade that wins after 8 to 45 bars').not.toBeNull();
    const { long, close, risk } = trade!;
    await ticket.locator('input[data-field="sl"]').fill(String(long ? close - risk : close + risk));
    await ticket.locator('input[data-field="tp"]').fill(String(long ? close + 2 * risk : close - 2 * risk));
    await ticket.locator('input[data-field="risk"]').fill('200');
    // Closer in, so the trade is a good size on the chart: four wheel clicks by the last bar.
    for (let k = 0; k < 4; k++) {
      await page.mouse.move(box.x + (box.width - 90) * 0.85, box.y + box.height * 0.5);
      await page.mouse.wheel(0, -100);
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(800);
  });
  const { long } = trade!;
  const box = (await page.locator('.chart-panel.active .chart').boundingBox())!;

  const rec = new Recorder(page, 'replay');
  const rest = { x: box.x + box.width * 0.55, y: box.y + box.height * 0.3 };
  await rec.moveTo(rest);
  await settle(page, 300);
  await rec.hold(600);
  await rec.glide(await centerOf(page, long ? '#orderTicket .ot-buy' : '#orderTicket .ot-sell'), 700);
  await rec.click();
  await rec.hold(300);
  const play = await centerOf(page, '#replayBar [data-tip^="Play"]');
  await rec.glide(play, 800);
  await rec.click();
  // Off the button (its tooltip would come up), while the bars come in until the target is hit.
  await rec.glide({ x: play.x + 40, y: play.y - 120 }, 400);
  await rec.hold(trade!.bars * 100 + 200 - 400);
  await rec.glide(play, 300);
  await rec.click();
  await rec.glide(rest, 700);
  await rec.hold(2000);
  rec.save();
});
