import { CURRENCY_FLAGS, symbolParts, type IconParts } from './parts';

// Our own simplified flags (src/symbols/flags/<cc>.svg, 24×24) and the coins named here go into
// the build as files next to the page (vite.config.ts keeps them out of the script; no other host
// is ever asked). tests/symbolParts.test.ts checks that every flag and coin parts.ts can name is here.
const FLAG_FILES = import.meta.glob<string>('./flags/*.svg', { query: '?url', import: 'default', eager: true });
const COIN_FILES = import.meta.glob<string>(
  '../../node_modules/cryptocurrency-icons/svg/color/{btc,eth,bnb,sol,xrp,doge,ada,trx,avax,link,dot,matic,ltc,bch,atom,xlm,etc,fil,uni,aave,icp,usdt,usdc,dai,xmr,zec,dash,eos,xtz,algo,vet,sand,mana,grt,crv,mkr,comp,snx,sushi,yfi,zil,ksm,bat,enj,chz,stx,theta,neo,waves,one,tusd,paxg,wbtc}.svg',
  { query: '?url', import: 'default', eager: true },
);

const byName = (files: Record<string, string>) => new Map(Object.entries(files).map(([path, url]) => [path.replace(/^.*\/|\.svg$/g, ''), url]));
const FLAGS = byName(FLAG_FILES);
const COIN_ICONS = byName(COIN_FILES);

/** For the tests: the flags and coins in the build. */
export const BUNDLED = { flags: [...FLAGS.keys()], coins: [...COIN_ICONS.keys()] };

// Our own tile pictures (24×24, drawn in currentColor).
const GLYPHS = {
  oil: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.2c-.3 0-.6.2-.8.5C9.6 6.2 6.5 10.6 6.5 14a5.5 5.5 0 0 0 11 0c0-3.4-3.1-7.8-4.7-10.3a1 1 0 0 0-.8-.5z"/></svg>',
  gas: '<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M13.2 2.5c.5 3-1.2 4.6-2.8 6.3C8.9 10.4 7 12.2 7 15a5 5 0 0 0 10 0c0-2.1-.9-3.8-2.1-5.1-.1 1.3-.7 2.3-1.6 2.9.5-3.7-.1-7.3-.1-10.3zM12 13.6c-.9 1-1.9 1.9-1.9 3.2a1.9 1.9 0 0 0 3.8 0c0-1.3-1-2.2-1.9-3.2z"/></svg>',
};

/** The longest ticker written on a stock's tile once it is large enough (28 px); longer ones keep the letter. */
const TICKER_MAX = 5;

function img(url: string | undefined, cls: string): HTMLImageElement | null {
  if (!url) return null;
  const el = document.createElement('img');
  el.className = cls;
  el.src = url;
  el.alt = '';
  el.draggable = false;
  return el;
}

function fill(el: HTMLElement, p: IconParts): void {
  switch (p.kind) {
    case 'pair': {
      const base = img(FLAGS.get(CURRENCY_FLAGS[p.base]), 'flag base');
      const quote = img(FLAGS.get(CURRENCY_FLAGS[p.quote]), 'flag quote');
      if (base && quote) {
        el.classList.add('flag', 'pair');
        el.append(base, quote);
      } else letterTile(el, p.base[0]);
      return;
    }
    case 'index': {
      const flag = img(FLAGS.get(p.country), 'flag');
      if (flag) {
        el.classList.add('flag', 'index');
        el.append(flag);
      } else letterTile(el, p.country[0].toUpperCase());
      return;
    }
    case 'coin': {
      const icon = img(COIN_ICONS.get(p.coin.toLowerCase()), 'coin');
      if (icon) {
        el.classList.add('coin');
        el.append(icon);
      } else letterTile(el, p.coin[0]);
      return;
    }
    case 'metal':
      el.classList.add('metal', p.metal);
      el.append(text(p.text));
      return;
    case 'oil':
    case 'gas':
      el.classList.add(p.kind);
      el.insertAdjacentHTML('beforeend', GLYPHS[p.kind]);
      return;
    case 'stock': {
      el.classList.add('stock');
      const small = text(p.text);
      el.append(small);
      // The whole ticker where there is room for it (CSS shows one or the other by the tile's size).
      if (p.ticker.length > 1 && p.ticker.length <= TICKER_MAX) {
        small.classList.add('small');
        const big = text(p.ticker);
        big.classList.add('big');
        el.append(big);
      }
      return;
    }
    case 'commodity':
      el.classList.add('commodity');
      el.append(text(p.text));
      return;
    case 'letter':
      letterTile(el, p.text);
      return;
  }
}

function letterTile(el: HTMLElement, letter: string): void {
  el.classList.add('letter');
  el.append(text(letter));
}

function text(value: string): HTMLSpanElement {
  const t = document.createElement('span');
  t.textContent = value;
  t.dataset.len = String(Math.min(value.length, TICKER_MAX));
  return t;
}

/**
 * A small rounded-square icon for a symbol (sized by CSS: `.sym-icon`'s `--size`; corners and
 * letters scale with it). Decorative: the symbol's name is always written next to it.
 */
export function symbolIcon(symbol: string, providerId?: string): HTMLElement {
  const el = document.createElement('span');
  el.className = 'sym-icon';
  el.setAttribute('aria-hidden', 'true');
  fill(el, symbolParts(symbol, providerId));
  return el;
}
