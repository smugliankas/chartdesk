import { t } from '../i18n';
import { symbolIcon } from '../symbols/icon';
import { ICONS } from '../ui/tools';

/** What More shows: the tabs, the price scale's modes and the rest of the app, as the shell's host gives them. */
export interface MoreModel {
  tabs: readonly { id: string; providerId: string; symbol: string; timeframe: string; active: boolean }[];
  selectTab(id: string): void;
  closeTab(id: string): void;
  newTab(): void;
  /** vol, log, auto: the desktop top bar's segmented control. */
  scales: readonly { id: 'volume' | 'log' | 'auto'; label: string; title: string; on: boolean; toggle(): void }[];
  /** The icon grid: source, layout, drawings, trades, image, full screen, settings, about. */
  tiles: readonly { id: string; icon: string; label: string; title?: string; action(): void }[];
}

/**
 * More, as a sheet (maintainer, 2026-12-27: a crowded app that doesn't feel crowded): the tabs
 * as a sideways row of cards, each with its ×, and a "+" card at the end; vol / log / auto in one
 * segmented row; the rest as an icon grid. `get` gives the model afresh after each change;
 * `done` closes the sheet (a tab picked, a tile that opens something else).
 */
export function moreContent(get: () => MoreModel, done: () => void): HTMLElement {
  const el = document.createElement('div');
  el.className = 'm-more';
  const cards = document.createElement('div');
  cards.className = 'm-cards';
  cards.setAttribute('role', 'list');
  cards.setAttribute('aria-label', t('page.tabs'));
  const scales = document.createElement('div');
  scales.className = 'm-scales';
  scales.setAttribute('role', 'group');
  scales.setAttribute('aria-label', t('page.priceScale'));
  const grid = document.createElement('div');
  grid.className = 'm-grid';
  el.append(cards, scales, grid);

  const button = (className: string): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    return b;
  };

  const render = (): void => {
    const m = get();
    cards.replaceChildren(
      ...m.tabs.map((tab) => {
        const card = document.createElement('div');
        card.className = 'm-card' + (tab.active ? ' on' : '');
        card.setAttribute('role', 'listitem');
        card.dataset.tab = tab.id;
        const pick = button('m-card-pick');
        pick.setAttribute('aria-current', String(tab.active));
        const text = document.createElement('span');
        text.className = 'm-card-text';
        const name = document.createElement('b');
        name.textContent = tab.symbol || t('watchlist.newChart');
        const tf = document.createElement('small');
        tf.textContent = tab.timeframe;
        text.append(name, tf);
        pick.append(...(tab.symbol ? [symbolIcon(tab.symbol, tab.providerId)] : []), text);
        pick.addEventListener('click', () => {
          if (!tab.active) m.selectTab(tab.id);
          done();
        });
        card.append(pick);
        if (m.tabs.length > 1) {
          const x = button('m-card-close');
          x.innerHTML = ICONS.close;
          x.setAttribute('aria-label', t('watchlist.closeTab'));
          x.addEventListener('click', () => {
            m.closeTab(tab.id);
            render();
          });
          card.append(x);
        }
        return card;
      }),
      (() => {
        const add = button('m-card-add');
        add.innerHTML = ICONS.add;
        add.setAttribute('aria-label', t('watchlist.newTab'));
        add.addEventListener('click', () => {
          done();
          m.newTab();
        });
        return add;
      })(),
    );
    cards.querySelector('.m-card.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });

    scales.replaceChildren(
      ...m.scales.map((s) => {
        const b = button('m-scale');
        b.dataset.scale = s.id;
        b.textContent = s.label;
        b.setAttribute('aria-label', s.title);
        b.setAttribute('aria-pressed', String(s.on));
        b.classList.toggle('on', s.on);
        b.addEventListener('click', () => {
          s.toggle();
          render();
        });
        return b;
      }),
    );

    grid.replaceChildren(
      ...m.tiles.map((tile) => {
        const b = button('m-tile');
        b.dataset.tile = tile.id;
        b.innerHTML = tile.icon;
        const label = document.createElement('span');
        label.textContent = tile.label;
        b.append(label);
        if (tile.title) b.setAttribute('aria-label', tile.title);
        b.addEventListener('click', () => {
          done();
          tile.action();
        });
        return b;
      }),
    );
  };
  render();
  return el;
}
