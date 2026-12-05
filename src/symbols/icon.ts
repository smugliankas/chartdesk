import { CURRENCY_FLAGS, symbolParts, type IconParts } from './parts';

// Only the flags and coins named here go into the build (small ones inlined, the rest as files
// next to the page: no other host is ever asked). Keep these lists in step with parts.ts:
// tests/symbolParts.test.ts checks that every flag and coin it can name is here.
const FLAG_FILES = import.meta.glob<string>(
  '../../node_modules/flag-icons/flags/1x1/{us,eu,gb,jp,ch,au,nz,ca,cn,hk,sg,se,no,dk,pl,hu,cz,tr,za,mx,br,kr,in,il,th,cl,co,id,tw,ph,my,sa,ae,ru,de,fr,es,it,nl}.svg',
  { query: '?url', import: 'default', eager: true },
);
const COIN_FILES = import.meta.glob<string>(
  '../../node_modules/cryptocurrency-icons/svg/color/{btc,eth,bnb,sol,xrp,doge,ada,trx,avax,link,dot,matic,ltc,bch,atom,xlm,etc,fil,uni,aave,icp,usdt,usdc,dai,xmr,zec,dash,eos,xtz,algo,vet,sand,mana,grt,crv,mkr,comp,snx,sushi,yfi,zil,ksm,bat,enj,chz,stx,theta,neo,waves,one,tusd,paxg,wbtc}.svg',
  { query: '?url', import: 'default', eager: true },
);

const byName = (files: Record<string, string>) => new Map(Object.entries(files).map(([path, url]) => [path.replace(/^.*\/|\.svg$/g, ''), url]));
const FLAGS = byName(FLAG_FILES);
const COIN_ICONS = byName(COIN_FILES);

/** For the tests: the flags and coins in the build. */
export const BUNDLED = { flags: [...FLAGS.keys()], coins: [...COIN_ICONS.keys()] };

// Our own badge pictures (24×24, drawn in currentColor).
const GLYPHS = {
  index: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17l5-5 3.5 3L20 7.5"/><path d="M15 7.5h5v5"/></svg>',
  oil: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.2c-.3 0-.6.2-.8.5C9.6 6.2 6.5 10.6 6.5 14a5.5 5.5 0 0 0 11 0c0-3.4-3.1-7.8-4.7-10.3a1 1 0 0 0-.8-.5z"/></svg>',
  gas: '<svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd"><path d="M13.2 2.5c.5 3-1.2 4.6-2.8 6.3C8.9 10.4 7 12.2 7 15a5 5 0 0 0 10 0c0-2.1-.9-3.8-2.1-5.1-.1 1.3-.7 2.3-1.6 2.9.5-3.7-.1-7.3-.1-10.3zM12 13.6c-.9 1-1.9 1.9-1.9 3.2a1.9 1.9 0 0 0 3.8 0c0-1.3-1-2.2-1.9-3.2z"/></svg>',
};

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
      el.classList.add('pair');
      const base = img(FLAGS.get(CURRENCY_FLAGS[p.base]), 'flag base');
      const quote = img(FLAGS.get(CURRENCY_FLAGS[p.quote]), 'flag quote');
      if (base && quote) el.append(base, quote);
      else fillText(el, p.base[0]);
      return;
    }
    case 'coin': {
      const icon = img(COIN_ICONS.get(p.coin.toLowerCase()), 'coin');
      if (icon) {
        el.classList.add('coin');
        el.append(icon);
      } else fillText(el, p.coin[0]);
      return;
    }
    case 'metal':
      el.classList.add('metal', p.metal);
      fillText(el, p.text);
      return;
    case 'index': {
      el.classList.add('index');
      el.insertAdjacentHTML('beforeend', GLYPHS.index);
      const corner = p.country ? img(FLAGS.get(p.country), 'corner') : null;
      if (corner) el.append(corner);
      return;
    }
    case 'oil':
    case 'gas':
      el.classList.add(p.kind);
      el.insertAdjacentHTML('beforeend', GLYPHS[p.kind]);
      return;
    case 'commodity':
    case 'stock':
    case 'letter':
      el.classList.add(p.kind);
      fillText(el, p.text);
      return;
  }
}

function fillText(el: HTMLElement, text: string): void {
  const t = document.createElement('span');
  t.textContent = text;
  if (text.length > 1) el.classList.add('two');
  el.append(t);
}

/**
 * A small rounded-square icon for a symbol (sized by CSS: `.sym-icon`, its font size sets the
 * size). Decorative: the symbol's name is always written next to it.
 */
export function symbolIcon(symbol: string, providerId?: string): HTMLElement {
  const el = document.createElement('span');
  el.className = 'sym-icon';
  el.setAttribute('aria-hidden', 'true');
  fill(el, symbolParts(symbol, providerId));
  return el;
}
