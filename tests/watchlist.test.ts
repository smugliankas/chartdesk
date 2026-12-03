import { describe, expect, it } from 'vitest';
import { addTo, blockEnd, cleanEntries, moveBlock, removeSection, sectionOf, sectionSlot, type WatchEntry, type WatchItem } from '../src/ui/watchlistModel';

const item = (symbol: string): WatchItem => ({ providerId: 'binance', symbol });
const sec = (name: string): WatchEntry => ({ section: name, id: name });
const names = (list: WatchEntry[]) => list.map((e) => ('section' in e ? `[${e.section}]` : e.symbol));

// A, [Crypto] B C, [Forex] D
const list: WatchEntry[] = [item('A'), sec('Crypto'), item('B'), item('C'), sec('Forex'), item('D')];

describe('watchlist sections', () => {
  it('a section owns the symbols up to the next one', () => {
    expect(blockEnd(list, 1)).toBe(4);
    expect(blockEnd(list, 4)).toBe(6);
    expect(blockEnd(list, 0)).toBe(1);
    expect(sectionOf(list, 3)).toEqual(sec('Crypto'));
    expect(sectionOf(list, 0)).toBeNull();
  });

  it('moves a symbol into another section', () => {
    expect(names(moveBlock(list, 0, 6))).toEqual(['[Crypto]', 'B', 'C', '[Forex]', 'D', 'A']);
    expect(names(moveBlock(list, 5, 2))).toEqual(['A', '[Crypto]', 'D', 'B', 'C', '[Forex]']);
  });

  it('moves a section with its symbols, only to where a section starts', () => {
    expect(sectionSlot(list, 4, 2)).toBe(1);
    expect(names(moveBlock(list, 4, sectionSlot(list, 4, 2)))).toEqual(['A', '[Forex]', 'D', '[Crypto]', 'B', 'C']);
    // Dropped among its own symbols: stays.
    expect(sectionSlot(list, 1, 3)).toBe(1);
    // Dropped among the next section's symbols: goes to the end.
    expect(sectionSlot(list, 1, 5)).toBe(6);
    expect(names(moveBlock(list, 1, 6))).toEqual(['A', '[Forex]', 'D', '[Crypto]', 'B', 'C']);
  });

  it('removing a section keeps its symbols', () => {
    expect(names(removeSection(list, 'Crypto'))).toEqual(['A', 'B', 'C', '[Forex]', 'D']);
  });

  it('reads old lists and drops broken entries', () => {
    const cleaned = cleanEntries([{ providerId: 'binance', symbol: 'X' }, { section: 'S', id: 's1', collapsed: true }, null, { foo: 1 }]);
    expect(cleaned).toEqual([{ providerId: 'binance', symbol: 'X' }, { section: 'S', id: 's1', collapsed: true }]);
    expect(cleanEntries('nope')).toBeNull();
  });

  it('adds a symbol to Default (no section) or to the end of a section', () => {
    expect(names(addTo(list, item('X'), null))).toEqual(['A', 'X', '[Crypto]', 'B', 'C', '[Forex]', 'D']);
    expect(names(addTo(list, item('X'), 'Crypto'))).toEqual(['A', '[Crypto]', 'B', 'C', 'X', '[Forex]', 'D']);
    expect(names(addTo(list, item('X'), 'Forex'))).toEqual(['A', '[Crypto]', 'B', 'C', '[Forex]', 'D', 'X']);
    expect(names(addTo([item('A')], item('X'), null))).toEqual(['A', 'X']);
  });
});
