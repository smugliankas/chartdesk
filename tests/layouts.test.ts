import { describe, expect, it } from 'vitest';
import { addTab, loadTabs, saveTabs, tabLayout, updateActive, updateActiveLayout } from '../src/app/tabs';
import { gridTemplate, readLayout, shownPanels, withActive, withChart, withKind, withLink, withSizes, type PanelChart } from '../src/layout/layouts';

const btc: PanelChart = { provider: 'binance', symbol: 'BTCUSDT', timeframe: '1h' };
const eth: PanelChart = { provider: 'binance', symbol: 'ETHUSDT', timeframe: '4h' };
const gold: PanelChart = { provider: 'hyperliquid', symbol: 'XAUUSD', timeframe: '15m' };

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

describe('layouts', () => {
  it('reads a tab from before layouts as one chart, its own', () => {
    expect(readLayout(undefined, btc)).toEqual({ kind: '1', links: { crosshair: true, time: false, symbol: false, interval: false }, sizes: { col: 0.5, row: 0.5 }, active: 0, panels: [btc] });
  });

  it("takes the tab's chart for the active panel and fills missing panels with it", () => {
    const l = readLayout({ kind: '4', active: 1, panels: [eth] }, gold);
    expect(l.panels).toEqual([eth, gold, gold, gold]);
    expect(l.active).toBe(1);
  });

  it('leaves out damaged panels and kinds, and an active panel the layout does not show', () => {
    const l = readLayout({ kind: '9', active: 3, panels: [{ provider: 'x' }, eth, eth, eth, eth, eth] }, btc);
    expect(l.kind).toBe('1');
    expect(l.active).toBe(0);
    expect(l.panels[0]).toEqual(btc);
    expect(l.panels).toHaveLength(4);
  });

  it('shows the first one, two or four panels', () => {
    const one = readLayout(undefined, btc);
    expect(shownPanels(one)).toEqual([0]);
    expect(shownPanels(withKind(one, '2h'))).toEqual([0, 1]);
    expect(shownPanels(withKind(one, '4'))).toEqual([0, 1, 2, 3]);
  });

  it('fills new panels with the active chart, and keeps the others for later', () => {
    const one = readLayout(undefined, btc);
    const four = withKind(withChart(withKind(one, '2v'), 1, eth), '4');
    expect(four.panels).toEqual([btc, eth, btc, btc]);
    const two = withKind(withActive(withChart(four, 3, gold), 3), '2v');
    // The fourth was active: the first is now; the fourth comes back with four.
    expect(two.active).toBe(0);
    expect(withKind(two, '4').panels[3]).toEqual(gold);
  });

  it('keeps its links, the crosshair on by default, through other layouts and a save', () => {
    const l = withLink(withKind(readLayout(undefined, btc), '4'), 'symbol', true);
    expect(withKind(l, '2h').links).toEqual({ crosshair: true, time: false, symbol: true, interval: false });
    expect(readLayout(JSON.parse(JSON.stringify(l)), btc).links).toEqual(l.links);
    expect(readLayout({ kind: '2v', links: { crosshair: 'yes', interval: true } }, btc).links).toEqual({ crosshair: true, time: false, symbol: false, interval: true });
  });

  it('keeps where the splitters are, within bounds, through other layouts and a save', () => {
    const l = withSizes(withKind(readLayout(undefined, btc), '4'), { col: 0.62 });
    expect(l.sizes).toEqual({ col: 0.62, row: 0.5 });
    expect(withKind(l, '2v').sizes).toEqual(l.sizes);
    expect(readLayout(JSON.parse(JSON.stringify(l)), btc).sizes).toEqual(l.sizes);
    expect(withSizes(l, { row: 0.01 }).sizes.row).toBe(0.15);
    expect(readLayout({ kind: '2h', sizes: { col: 'x', row: 2 } }, btc).sizes).toEqual({ col: 0.5, row: 0.85 });
  });

  it('makes the grid from the splitters', () => {
    expect(gridTemplate('1', { col: 0.3, row: 0.7 })).toBe('minmax(0, 1fr) / minmax(0, 1fr)');
    expect(gridTemplate('2v', { col: 0.3, row: 0.7 })).toBe('minmax(0, 1fr) / minmax(0, 0.3fr) minmax(0, 0.7fr)');
    expect(gridTemplate('2h', { col: 0.3, row: 0.7 })).toBe('minmax(0, 0.7fr) minmax(0, 0.3fr) / minmax(0, 1fr)');
    expect(gridTemplate('4', { col: 0.5, row: 0.5 })).toBe('minmax(0, 0.5fr) minmax(0, 0.5fr) / minmax(0, 0.5fr) minmax(0, 0.5fr)');
  });

  it('only makes a shown panel active', () => {
    const two = withKind(readLayout(undefined, btc), '2v');
    expect(withActive(two, 1).active).toBe(1);
    expect(withActive(two, 3).active).toBe(0);
  });
});

describe('tabs with layouts', () => {
  it('keeps a tab\'s layout, with its chart as the active panel\'s, and copies it into a new tab', () => {
    const storage = memoryStorage();
    let tabs = loadTabs(btc, storage);
    tabs = updateActiveLayout(tabs, withActive(withChart(withKind(tabLayout(tabs.tabs[0]), '2v'), 1, eth), 1));
    expect(tabs.tabs[0]).toMatchObject(eth);
    tabs = updateActive(tabs, gold);
    expect(tabLayout(tabs.tabs[0]).panels).toEqual([btc, gold]);
    saveTabs(tabs, storage);

    const again = loadTabs(btc, storage);
    expect(tabLayout(again.tabs[0])).toEqual({ kind: '2v', links: { crosshair: true, time: false, symbol: false, interval: false }, sizes: { col: 0.5, row: 0.5 }, active: 1, panels: [btc, gold] });

    const copied = addTab(again, again.tabs[0]);
    expect(copied.tabs).toHaveLength(2);
    expect(copied.tabs[1].id).not.toBe(copied.tabs[0].id);
    expect(tabLayout(copied.tabs[1])).toEqual(tabLayout(again.tabs[0]));
  });

  it('saves one lone chart as no layout, as before layouts', () => {
    let tabs = loadTabs(btc, memoryStorage());
    tabs = updateActiveLayout(tabs, withKind(withKind(tabLayout(tabs.tabs[0]), '2v'), '1'));
    // Two panels are kept (the second comes back with two); only a single lone panel is no layout.
    expect(tabs.tabs[0].layout?.kind).toBe('1');
    tabs = updateActiveLayout(tabs, readLayout(undefined, eth));
    expect(tabs.tabs[0].layout).toBeUndefined();
    expect(tabs.tabs[0]).toMatchObject(eth);
  });
});
