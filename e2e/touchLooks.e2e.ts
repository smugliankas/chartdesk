import { expect, test as base } from './market';
import type { Page } from '@playwright/test';

// What the maintainer found on a real iPad and iPhone (2026-12-28): the page itself zoomed, a
// tapped button kept its hover look, the About dialog's Close had a grey ring, the status bar
// over a home-screen app was darker than the header, and the chart's text stayed phone-sized on a
// tablet. (touch.e2e.ts has the shell itself.)

/** A phone's first visit (Markets with its tips, the welcome card): left out unless a test asks for it. */
const test = base.extend<{ welcome: boolean }>({
  welcome: [false, { option: true }],
  page: async ({ page, welcome }, use) => {
    if (!welcome) await page.addInitScript(() => localStorage.setItem('chartdesk:mobileWelcome', '1'));
    await use(page);
  },
});
test.use({ reducedMotion: 'reduce' });

const PHONE = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const TABLET_UPRIGHT = { viewport: { width: 834, height: 1194 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
/** A touch screen wider than a tablet (a touch monitor): the desktop layout, used by finger. */
const TOUCH_SCREEN = { viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };

/** Two fingers pressed at `from`, spread or pinched to `to`, lifted (the touch events a pinch sends). */
async function pinch(app: Page, from: [[number, number], [number, number]], to: [[number, number], [number, number]], steps = 6): Promise<void> {
  await app.evaluate(
    async ({ from, to, steps }) => {
      const target = document.elementFromPoint(...from[0])!;
      const send = (type: string, at: [number, number][], changed: number[]) => {
        const fields = at.map(([x, y], i) => ({ identifier: i + 1, target, clientX: x, clientY: y, pageX: x, pageY: y, screenX: x, screenY: y }));
        let event: Event;
        try {
          const fingers = fields.map((f) => new Touch(f));
          const down = type === 'touchend' ? [] : fingers;
          event = new TouchEvent(type, { touches: down, targetTouches: down, changedTouches: changed.map((i) => fingers[i]), bubbles: true, cancelable: true, composed: true });
        } catch {
          // Desktop WebKit (Playwright's) has no Touch to make: the same fields on a plain event (as e2e/touch.ts).
          event = new Event(type, { bubbles: true, cancelable: true, composed: true });
          const down = type === 'touchend' ? [] : fields;
          Object.defineProperties(event, { touches: { value: down }, targetTouches: { value: down }, changedTouches: { value: changed.map((i) => fields[i]) } });
        }
        target.dispatchEvent(event);
      };
      send('touchstart', [from[0]], [0]);
      send('touchstart', from, [1]);
      for (let s = 1; s <= steps; s++) {
        const k = s / steps;
        const at = from.map(([x, y], i) => [x + (to[i][0] - x) * k, y + (to[i][1] - y) * k] as [number, number]);
        send('touchmove', at, [0, 1]);
        await new Promise((r) => requestAnimationFrame(r));
      }
      send('touchend', to, [0, 1]);
    },
    { from, to, steps },
  );
}

test.describe('the page never zooms, a chart does', () => {
  test.use(TABLET_UPRIGHT);

  test('a pinch zooms the chart under it, in either panel of a split layout; the page’s own zoom is stopped', async ({ app }) => {
    await app.evaluate(() => {
      const panels = [
        { provider: 'binance', symbol: 'BTCUSDT', timeframe: '1h' },
        { provider: 'binance', symbol: 'ETHUSDT', timeframe: '1h' },
      ];
      localStorage.setItem('chartdesk:tabs', JSON.stringify({ tabs: [{ id: 'a', provider: 'binance', symbol: 'BTCUSDT', timeframe: '1h', layout: { kind: '2h', active: 0, panels } }], active: 'a' }));
    });
    await app.reload();
    const shown = app.locator('#chartWrap .chart-panel:not(.hidden)');
    await expect(shown).toHaveCount(2);
    await expect(shown.nth(1).locator('.legend')).toContainText('ETHUSDT');
    // Which bar is under a point near each chart's left edge (the legend shows the bar under the
    // mouse): a zoom brings another bar there; live prices only move the last bar.
    const boxes = [(await shown.nth(0).locator('.chart').boundingBox())!, (await shown.nth(1).locator('.chart').boundingBox())!];
    const barAt = async (i: number) => {
      const b = boxes[i];
      await app.mouse.move(b.x + 60, b.y + b.height / 2);
      await app.waitForTimeout(100);
      const text = await shown.nth(i).locator('.legend').innerText();
      await app.mouse.move(b.x + b.width / 2, b.y - 30);
      return text.replace(/\s+/g, ' ');
    };
    const spread = (i: number) => {
      const b = boxes[i];
      const y = b.y + b.height / 2;
      return pinch(app, [[b.x + 300, y], [b.x + 400, y]], [[b.x + 150, y], [b.x + 550, y]]);
    };
    await app.waitForTimeout(800);
    const [top, bottom] = [await barAt(0), await barAt(1)];
    expect(top).toMatch(/BTCUSDT/);
    // The second panel: two fingers spread zoom its bars in; the first panel stays.
    await spread(1);
    await expect.poll(() => barAt(1)).not.toBe(bottom);
    expect(await barAt(0)).toBe(top);
    // And the first panel zooms the same way.
    await spread(0);
    await expect.poll(() => barAt(0)).not.toBe(top);

    // The page's own zoom: iOS's gesture events off the charts (on a chart they are left alone:
    // stopping them stops the touches of the chart's own pinch on iOS), ⌘/Ctrl + wheel outside a
    // chart, double taps and other browsers' pinch (touch-action), the viewport meta.
    const stopped = await app.evaluate(() =>
      ['#mobileHeader', '#mobileTabs', '#chartWrap', '.chart-panel .chart canvas'].map((sel) => {
        const e = new Event('gesturestart', { bubbles: true, cancelable: true });
        document.querySelector(sel)!.dispatchEvent(e);
        return e.defaultPrevented;
      }),
    );
    expect(stopped).toEqual([true, true, true, false]);
    expect(
      await app.evaluate(() => {
        const w = new WheelEvent('wheel', { ctrlKey: true, deltaY: -10, bubbles: true, cancelable: true });
        document.querySelector('#mobileHeader')!.dispatchEvent(w);
        return w.defaultPrevented;
      }),
    ).toBe(true);
    expect(await app.evaluate(() => getComputedStyle(document.body).touchAction)).toBe('pan-x pan-y');
    expect(await app.locator('meta[name="viewport"]').getAttribute('content')).toMatch(/user-scalable=no/);
    expect(await app.evaluate(() => visualViewport!.scale)).toBe(1);
  });
});

test.describe('a tapped button keeps no hover look', () => {
  test.use(TOUCH_SCREEN);

  test('the desktop layout by finger: a toolbar button tapped to open and to close its menu looks as before', async ({ app }) => {
    const button = app.locator('#chartTypeButton');
    const look = () => button.evaluate((el) => getComputedStyle(el).backgroundColor);
    const before = await look();
    const box = (await button.boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await app.touchscreen.tap(x, y);
    await expect(app.locator('.context-menu')).toBeVisible();
    // The second tap lands on the layer that closes the menu on touch (ui/pressLayer.ts); the
    // finger's "mouse" stays on the button once the layer is gone.
    await app.touchscreen.tap(x, y);
    await expect(app.locator('.context-menu')).toHaveCount(0);
    await app.waitForTimeout(600);
    expect(await look()).toBe(before);
  });
});

test.describe('a touch screen with a trackpad (an iPad with one reports a hovering pointer)', () => {
  test.use(TOUCH_SCREEN);

  test('hover looks ask that the last press was not a finger’s: a tap sets it, the trackpad’s move clears it', async ({ app }) => {
    // Playwright's touch devices report no hover, so the rule itself is read from the page.
    const guarded = await app.evaluate(() => {
      const found: string[] = [];
      const walk = (rules: CSSRuleList, hover: boolean) => {
        for (const rule of rules) {
          if (rule instanceof CSSMediaRule) walk(rule.cssRules, hover || /any-hover:\s*hover/.test(rule.conditionText));
          else if (rule instanceof CSSStyleRule && hover && rule.selectorText.startsWith('button:hover')) found.push(rule.selectorText);
        }
      };
      for (const sheet of document.styleSheets) walk(sheet.cssRules, false);
      return found;
    });
    expect(guarded.join()).toContain('button:hover:where(:not(html.by-finger *)):not(:disabled)');
    const html = app.locator('html');
    const box = (await app.locator('#chartTypeButton').boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await app.touchscreen.tap(x, y);
    await expect(html).toHaveClass(/\bby-finger\b/);
    await app.touchscreen.tap(x, y);
    await expect(app.locator('.context-menu')).toHaveCount(0);
    await app.mouse.move(x + 1, y);
    await expect(html).not.toHaveClass(/\bby-finger\b/);
  });
});

test.describe('a mouse still sees hover looks', () => {
  test('the toolbar button lights under the mouse', async ({ app }) => {
    const button = app.locator('#chartTypeButton');
    const before = await button.evaluate((el) => getComputedStyle(el).backgroundColor);
    await button.hover();
    await expect.poll(() => button.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(before);
  });
});

test.describe('focus rings', () => {
  test.use(PHONE);

  test('the About dialog opened by a finger: its blue Close shows no grey ring', async ({ app, browserName }) => {
    // Chromium takes a tapped dialog's autofocus for no keyboard focus anyway; WebKit (iOS) did.
    test.skip(browserName !== 'webkit', 'WebKit only');
    await app.locator('#mobileTabs .m-tab[data-tab="more"]').tap();
    await app.locator('.m-tile', { hasText: 'About' }).tap();
    const close = app.locator('#aboutDialog .primary');
    await expect(close).toBeVisible();
    await expect(close).toBeFocused();
    expect(await close.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
  });
});

test.describe('focus rings with a keyboard', () => {
  test('Tab shows the ring; a click takes it away', async ({ app, browserName }) => {
    test.skip(browserName === 'webkit', 'Safari’s Tab skips buttons');
    const button = app.locator('#chartTypeButton');
    await button.focus();
    await app.keyboard.press('Tab');
    await app.keyboard.press('Shift+Tab');
    await expect(button).toBeFocused();
    expect(await button.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
    await app.mouse.click(700, 500);
    expect(await app.evaluate(() => document.documentElement.classList.contains('key-focus'))).toBe(false);
  });
});

test.describe('opened from the home screen, the status bar', () => {
  test.use(TABLET_UPRIGHT);

  test('takes the header’s color at launch, before any script', async ({ page }) => {
    // iOS takes the status bar's color once, at launch, from what a tap would hit along the page's
    // top edge (it passes over fixed elements and canvases). With no script yet, the plain
    // element in the header's color must be what is hit there.
    await page.route(/\.js(\?|$)/, (route) => route.abort());
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const top = () =>
      page.evaluate(() => {
        const hit = document.elementFromPoint(400, 1) as HTMLElement | null;
        return { id: hit?.id, color: hit ? getComputedStyle(hit).backgroundColor : '', position: hit ? getComputedStyle(hit).position : '' };
      });
    expect(await top()).toEqual({ id: 'launchTop', color: 'rgb(23, 23, 23)', position: 'absolute' });
  });

  test('the launch band is gone once the shell’s header is in, and a mouse never sees it', async ({ app, browser }) => {
    await expect(app.locator('#mobileHeader')).toBeVisible();
    await expect(app.locator('#launchTop')).toBeHidden();
    const desk = await browser.newPage({ viewport: { width: 800, height: 900 }, hasTouch: false, isMobile: false });
    await desk.route(/\.js(\?|$)/, (route) => route.abort());
    await desk.goto(app.url(), { waitUntil: 'domcontentloaded' });
    await expect(desk.locator('#launchTop')).toBeHidden();
    await desk.close();
  });
});

test.describe('the chart’s text on a tablet', () => {
  test.use(TABLET_UPRIGHT);

  test('is drawn a size larger with the bars: the scales’ numbers and the legend', async ({ app }) => {
    const panel = app.locator('.chart-panel.active');
    const scaleWidth = () => panel.locator('.chart').evaluate((el) => el.querySelector('table td:last-child')?.getBoundingClientRect().width ?? 0);
    const legendSize = () => panel.locator('.legend').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(await app.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--ui-s').trim())).toBe('1.18');
    await expect.poll(legendSize).toBeCloseTo(13 * 1.18, 1);
    const large = await scaleWidth();
    // The same page at the phone's scale: everything back to the phone's sizes.
    await app.evaluate(() => {
      document.documentElement.style.setProperty('--ui-s', '1');
      window.dispatchEvent(new Event('resize'));
    });
    await expect.poll(legendSize).toBe(13);
    await expect.poll(scaleWidth).toBeLessThan(large - 4);
  });
});

test.describe('the welcome card on a phone', () => {
  test.use({ ...PHONE, welcome: true });

  test('says under the start charts, as a note, what they open on', async ({ app }) => {
    await app.locator('.m-markets-sheet .m-mk-tips-more').tap();
    const note = app.locator('.m-welcome-sheet .m-welcome-note');
    await expect(note).toHaveText('Opens on a 15-minute chart, with the killzones');
    await expect(note.locator('svg')).toHaveCount(1);
  });
});
