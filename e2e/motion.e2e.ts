import { expect, plotArea, test as base } from './market';
import type { Page } from '@playwright/test';

// The app's motion (ui/motion.ts, mobile.css "motion"): what leaves animates out as a picture
// while the page has changed at once; what comes in rises or slides in. The other click-through
// tests of the phone run without motion (touch.e2e.ts); these with it, as most people see it.

const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => localStorage.setItem('chartdesk:mobileWelcome', '1'));
    await use(page);
  },
});

const PHONE = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' as const };
const tab = (app: Page, id: string) => app.locator(`#mobileTabs .m-tab[data-tab="${id}"]`);

/** Does `act` (run in the page), then the names of the pictures leaving in the frames after it. */
async function leaving(app: Page, act: () => Promise<void>): Promise<string[]> {
  await app.evaluate(() => {
    const w = window as unknown as { __leaving: Set<string>; __watch: number };
    w.__leaving = new Set();
    const look = () => {
      for (const a of document.getAnimations()) {
        const pseudo = (a.effect as KeyframeEffect | null)?.pseudoElement ?? '';
        const m = /view-transition-old\((leave-[a-z]+)\)/.exec(pseudo);
        if (m) w.__leaving.add(m[1]);
      }
      w.__watch = requestAnimationFrame(look);
    };
    look();
  });
  await act();
  await app.waitForTimeout(150);
  return app.evaluate(() => {
    const w = window as unknown as { __leaving: Set<string>; __watch: number };
    cancelAnimationFrame(w.__watch);
    return [...w.__leaving].sort();
  });
}

/** The CSS animations running on the elements `selector` matches now. */
const animationsOf = (app: Page, selector: string) =>
  app.evaluate((sel) => [...document.querySelectorAll(sel)].flatMap((el) => el.getAnimations().map((a) => (a as CSSAnimation).animationName ?? '')), selector);

test.describe('on a phone, with motion', () => {
  test.use(PHONE);

  test('a sheet slides down and its picture fades while the page has it gone at once; a menu’s card too', async ({ app }) => {
    await tab(app, 'alerts').tap();
    await expect(app.locator('.m-sheet.dock')).toBeVisible();
    expect(await animationsOf(app, '.m-sheet')).toContain('sheet-up');
    await app.waitForTimeout(400);
    const names = await leaving(app, async () => {
      await app.locator('.m-sheet-close').tap();
      // Gone from the page at once (within the frame the browser takes its picture).
      await expect(app.locator('.m-sheet')).toHaveCount(0, { timeout: 100 });
    });
    expect(names).toEqual(['leave-sheet']);

    await app.locator('#mobileHeader .m-timeframe').tap();
    await expect(app.locator('.context-menu')).toBeVisible();
    await app.waitForTimeout(300);
    expect(await leaving(app, () => app.keyboard.press('Escape'))).toEqual(['leave-card']);
    await expect(app.locator('.context-menu')).toHaveCount(0);
  });

  test('Draw’s tray rises with its tools one after the other, and slides down when closed', async ({ app }) => {
    await tab(app, 'draw').tap();
    expect(await animationsOf(app, '#mobileTools')).toContain('m-rise');
    const delays = await app.locator('#mobileTools .m-tool').evaluateAll((els) => els.slice(0, 4).map((el) => getComputedStyle(el).animationDelay));
    expect(delays).toEqual(['0s', '0.022s', '0.044s', '0.066s']);
    // Another group: its tools slide in.
    await app.locator('#mobileTools .m-chip').nth(1).tap();
    expect(await animationsOf(app, '#mobileTools .m-tool')).toContain('m-tool-in');
    await app.waitForTimeout(500);
    expect(await leaving(app, () => tab(app, 'draw').tap())).toEqual(['leave-tray']);
    await expect(app.locator('#mobileTools')).toBeHidden();
  });

  test('More closes Draw’s tray for good: a tap outside More brings no tray back', async ({ app }) => {
    await tab(app, 'draw').tap();
    await expect(app.locator('#mobileTools')).toBeVisible();
    await tab(app, 'more').tap();
    await expect(app.locator('.m-sheet .m-more')).toBeVisible();
    await expect(app.locator('#mobileTools')).toBeHidden();
    const area = await plotArea(app);
    await app.touchscreen.tap(area.x + 150, area.y + 150);
    await expect(app.locator('.m-sheet')).toHaveCount(0);
    await app.waitForTimeout(500);
    await expect(app.locator('#mobileTools')).toBeHidden();
    await expect(tab(app, 'draw')).not.toHaveClass(/\bon\b/);
  });

  test('the tab bar’s fill slides from the tab on to the next one', async ({ app }) => {
    const thumb = app.locator('#mobileTabs .m-tab-thumb');
    const x = () => thumb.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41);
    await tab(app, 'draw').tap();
    await app.waitForTimeout(400);
    const from = await x();
    await tab(app, 'alerts').tap();
    expect(await thumb.evaluate((el) => el.getAnimations().map((a) => (a as CSSTransition).transitionProperty))).toContain('transform');
    const to = await tab(app, 'alerts').evaluate((el) => (el as HTMLElement).offsetLeft);
    await expect.poll(x).toBe(to);
    expect(to).toBeGreaterThan(from);
  });

  test('the header’s timeframe fill slides to the one picked', async ({ app }) => {
    const thumb = app.locator('#mobileHeader .m-tf-thumb');
    const at = (sel: string) => app.locator(sel).evaluate((el) => (el as HTMLElement).offsetLeft);
    await expect.poll(() => thumb.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)).toBe(await at('#mobileHeader .m-tf[data-tf="1h"]'));
    await app.locator('#mobileHeader .m-tf[data-tf="4h"]').tap();
    // On its way (a transition), then there.
    expect(await thumb.evaluate((el) => el.getAnimations().length)).toBeGreaterThan(0);
    await expect.poll(() => thumb.evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m41)).toBe(await at('#mobileHeader .m-tf[data-tf="4h"]'));
    await expect(app.locator('#mobileHeader .m-tf.on')).toHaveText('4H');
  });

  test('while a picture leaves, the chart under it takes a tap', async ({ app }) => {
    await tab(app, 'alerts').tap();
    await app.waitForTimeout(400);
    const area = await plotArea(app);
    await app.locator('.m-sheet-close').tap();
    await app.waitForTimeout(60);
    // The picture is still on its way; under it the chart.
    const under = await app.evaluate(([x, y]) => {
      const el = document.elementFromPoint(x, y);
      return el?.closest('.chart') ? 'chart' : el?.tagName;
    }, [area.x + area.width / 2, area.y + area.height - 80]);
    expect(under).toBe('chart');
  });

  test('a leaving card is pictured without its blur, and no picture stays longer than 0.4 s', async ({ app }) => {
    // Safari took a card with a backdrop filter as a picture of the blurred chart behind it, as
    // large as its shadow, and on a busy phone it hung there a second or two (maintainer,
    // 2026-12-28). The blur is off for the picture; a transition running long is cut short.
    await tab(app, 'alerts').tap();
    await app.waitForTimeout(400);
    await app.addStyleTag({ content: '::view-transition-old(leave-sheet) { animation-duration: 5s !important; }' });
    await app.evaluate(() => {
      const doc = document as Document & { startViewTransition: (cb: () => void) => unknown };
      const start = doc.startViewTransition.bind(doc);
      const w = window as unknown as { __blurs: string[] };
      w.__blurs = [];
      doc.startViewTransition = (cb) => {
        for (const el of document.querySelectorAll<HTMLElement>('.m-leaving, .m-leaving *')) {
          const style = getComputedStyle(el) as CSSStyleDeclaration & { webkitBackdropFilter?: string };
          w.__blurs.push(style.backdropFilter || 'none', style.webkitBackdropFilter || 'none');
        }
        return start(cb);
      };
    });
    const begun = Date.now();
    await app.locator('.m-sheet-close').tap();
    await app.waitForFunction(() => (window as unknown as { __blurs: string[] }).__blurs.length > 0);
    expect(new Set(await app.evaluate(() => (window as unknown as { __blurs: string[] }).__blurs))).toEqual(new Set(['none']));
    await app.waitForFunction(
      () => !document.getAnimations().some((a) => /view-transition/.test((a.effect as KeyframeEffect | null)?.pseudoElement ?? '')),
      undefined,
      { timeout: 3000 },
    );
    expect(Date.now() - begun).toBeLessThan(1500);
  });
});

test.describe('on a phone, asking for less motion', () => {
  test.use({ ...PHONE, reducedMotion: 'reduce' });

  test('nothing animates in or out', async ({ app }) => {
    await tab(app, 'draw').tap();
    expect(await animationsOf(app, '#mobileTools, #mobileTools .m-tool')).toEqual([]);
    expect(await leaving(app, () => tab(app, 'alerts').tap())).toEqual([]);
  });
});

test('on the desktop a closing menu goes at once, as in TradingView', async ({ app }) => {
  const area = await plotArea(app);
  await app.mouse.click(area.x + 300, area.y + 200, { button: 'right' });
  await expect(app.locator('.context-menu')).toBeVisible();
  await app.waitForTimeout(300);
  expect(await leaving(app, () => app.keyboard.press('Escape'))).toEqual([]);
  await expect(app.locator('.context-menu')).toHaveCount(0);
});
