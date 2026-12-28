import { t, type Key } from '../i18n';
import { symbolIcon } from '../symbols/icon';
import { ICONS } from '../ui/tools';
import type { MobileHost } from './host';
import { openSheet } from './sheet';

/** Kept once the card was closed: it shows on a phone's first visit only. */
export const WELCOME_KEY = 'chartdesk:mobileWelcome';

/** A finger pressing: "press and hold". */
const HOLD_ICON =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="2.2"/></svg>';
const PEN_ICON =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M13.5 6.5l4 4"/></svg>';
/** A square with an arrow up: the browser's "share", where "Add to Home Screen" is. */
/** A circled "i": the line under the start charts is a note on what they open. */
const NOTE_ICON =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.6" r="0.6" fill="currentColor"/></svg>';
const HOME_ICON =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v11M8 7l4-4 4 4"/><path d="M6 11H5v9h14v-9h-1"/></svg>';

/** The charts a visitor can start from: ICT traders' markets, on 15 minutes with the killzones. */
export const START_CHARTS: readonly { id: string; name: Key; providerId: string; symbol: string }[] = [
  { id: 'btc', name: 'page.welcomeBitcoin', providerId: 'binance', symbol: 'BTCUSDT' },
  { id: 'gold', name: 'page.welcomeGold', providerId: 'hyperliquid', symbol: 'XAUUSD' },
  { id: 'nasdaq', name: 'page.welcomeNasdaq', providerId: 'hyperliquid', symbol: 'NAS100' },
];

/** Whether the page runs from the home screen (no browser bars): no need to say how to add it. */
function standalone(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Whether the welcome card was seen. */
export function welcomeSeen(): boolean {
  try {
    return localStorage.getItem(WELCOME_KEY) === '1';
  } catch {
    return true;
  }
}

/** The first visit is over (its Markets card closed, or the welcome card): they open no more by themselves. */
export function markWelcomeSeen(): void {
  try {
    localStorage.setItem(WELCOME_KEY, '1');
  } catch {
    /* ignore */
  }
}

/**
 * The card on a phone's first visit (traders arriving from "Open in browser"): the three
 * gestures that are not obvious (press and hold, drawing above the finger, replay), how to add
 * the page to the home screen, and a market to start from. Closed however, it is not shown again.
 */
export function showWelcome(host: MobileHost): void {
  const el = document.createElement('div');
  el.className = 'm-welcome';
  const tips = document.createElement('ul');
  tips.className = 'm-welcome-tips';
  const tip = (icon: string, title: Key, text: Key): HTMLLIElement => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="m-welcome-icon">${icon}</span><span><b></b><span></span></span>`;
    li.querySelector('b')!.textContent = t(title);
    li.querySelector('b + span')!.textContent = t(text);
    return li;
  };
  tips.append(
    tip(HOLD_ICON, 'page.welcomePressTitle', 'page.welcomePress'),
    tip(PEN_ICON, 'page.welcomeDrawTitle', 'page.welcomeDraw'),
    tip(ICONS.replay, 'page.welcomeReplayTitle', 'page.welcomeReplay'),
    ...(standalone() ? [] : [tip(HOME_ICON, 'page.welcomeHomeTitle', 'page.welcomeHome')]),
  );
  // They come in one after the other (mobile.css).
  [...tips.children].forEach((li, i) => (li as HTMLElement).style.setProperty('--i', String(i)));

  const start = document.createElement('div');
  start.className = 'm-welcome-start';
  const heading = document.createElement('h3');
  heading.textContent = t('page.welcomeStart');
  const chips = document.createElement('div');
  chips.className = 'm-welcome-charts';
  chips.setAttribute('role', 'radiogroup');
  chips.setAttribute('aria-label', t('page.welcomeStart'));
  // A note, not a label: what a start chart opens on (maintainer, 2026-12-28: the bare line read oddly).
  const note = document.createElement('small');
  note.className = 'm-welcome-note';
  note.innerHTML = NOTE_ICON;
  note.append(t('page.welcomeStartNote'));
  let picked: (typeof START_CHARTS)[number] | null = null;
  const chipButtons = START_CHARTS.map((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'm-welcome-chart';
    b.dataset.chart = c.id;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', 'false');
    const text = document.createElement('span');
    text.innerHTML = '<b></b><small></small>';
    text.querySelector('b')!.textContent = t(c.name);
    text.querySelector('small')!.textContent = c.symbol;
    b.append(symbolIcon(c.symbol, c.providerId), text);
    b.addEventListener('click', () => {
      picked = picked === c ? null : c;
      for (const [i, other] of chipButtons.entries()) {
        const on = START_CHARTS[i] === picked;
        other.classList.toggle('on', on);
        other.setAttribute('aria-checked', String(on));
      }
    });
    return b;
  });
  chips.append(...chipButtons);
  start.append(heading, chips, note);

  const go = document.createElement('button');
  go.type = 'button';
  go.className = 'primary m-welcome-go';
  go.textContent = t('page.welcomeGo');
  el.append(tips, start, go);

  const sheet = openSheet({
    title: t('page.welcomeTitle'),
    content: el,
    size: 'fit',
    className: 'm-welcome-sheet',
    onClose: markWelcomeSeen,
  });
  go.addEventListener('click', () => {
    const c = picked;
    sheet.close();
    if (c) host.startChart(c.providerId, c.symbol, '15m', 'killzones');
  });
}
