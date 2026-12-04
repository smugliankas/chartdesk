import { describe, expect, it } from 'vitest';
import { activeTab, addTab, closeTab, loadTabs, moveTab, saveTabs, updateActive, type TabsState } from '../src/app/tabs';

function memoryStorage(): Storage {
  const store = new Map<string, string>();
  return { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } as Storage;
}

const btc = { provider: 'binance', symbol: 'BTCUSDT', timeframe: '1h' as const };
const three: TabsState = {
  tabs: [
    { id: 'a', ...btc },
    { id: 'b', provider: 'bybit', symbol: 'EURUSD', timeframe: '15m' },
    { id: 'c', provider: 'ctrader', symbol: 'XAUUSD', timeframe: '4h' },
  ],
  active: 'b',
};

describe('chart tabs', () => {
  it('start as one tab with the chart that was open before tabs existed', () => {
    const s = loadTabs(btc, memoryStorage());
    expect(s.tabs).toHaveLength(1);
    expect(activeTab(s)).toMatchObject(btc);
  });

  it('come back as they were saved, leaving out damaged ones', () => {
    const storage = memoryStorage();
    saveTabs(three, storage);
    expect(loadTabs(btc, storage)).toEqual(three);
    storage.setItem('chartdesk:tabs', JSON.stringify({ tabs: [three.tabs[0], { id: 'x', symbol: 1 }, { ...three.tabs[1], timeframe: '2h' }], active: 'gone' }));
    expect(loadTabs(btc, storage)).toEqual({ tabs: [three.tabs[0]], active: 'a' });
    storage.setItem('chartdesk:tabs', '{oops');
    expect(loadTabs(btc, storage).tabs).toHaveLength(1);
  });

  it('a new tab copies a chart, right after it, and becomes active', () => {
    const s = addTab(three, three.tabs[0]);
    expect(s.tabs.map((t) => t.symbol)).toEqual(['BTCUSDT', 'BTCUSDT', 'EURUSD', 'XAUUSD']);
    expect(s.active).toBe(s.tabs[1].id);
    expect(s.tabs[1].id).not.toBe('a');
  });

  it('closing the active tab moves to its right neighbour, or its left at the end; the last stays', () => {
    expect(closeTab(three, 'b')).toEqual({ tabs: [three.tabs[0], three.tabs[2]], active: 'c' });
    expect(closeTab({ ...three, active: 'c' }, 'c').active).toBe('b');
    expect(closeTab(three, 'a').active).toBe('b');
    const one = { tabs: [three.tabs[0]], active: 'a' };
    expect(closeTab(one, 'a')).toBe(one);
  });

  it('move to another place in the row', () => {
    expect(moveTab(three, 'a', 2).tabs.map((t) => t.id)).toEqual(['b', 'c', 'a']);
    expect(moveTab(three, 'c', 0).tabs.map((t) => t.id)).toEqual(['c', 'a', 'b']);
    expect(moveTab(three, 'c', 99).tabs.map((t) => t.id)).toEqual(['a', 'b', 'c']);
  });

  it('the active tab takes a new symbol or timeframe; the others keep theirs', () => {
    const s = updateActive(three, { provider: 'bybit', symbol: 'GBPUSD', timeframe: '1h' });
    expect(s.tabs.map((t) => `${t.symbol} ${t.timeframe}`)).toEqual(['BTCUSDT 1h', 'GBPUSD 1h', 'XAUUSD 4h']);
  });
});
