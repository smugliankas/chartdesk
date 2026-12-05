import { describe, expect, it } from 'vitest';
import { tabKeyAction } from '../src/ui/tabKeys';

const key = (code: string, key: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) => ({
  code,
  key,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe('tab shortcuts', () => {
  it('⌘ on a Mac', () => {
    expect(tabKeyAction(key('Digit1', '1', { metaKey: true }), true)).toEqual({ kind: 'go', index: 0 });
    expect(tabKeyAction(key('Digit8', '8', { metaKey: true }), true)).toEqual({ kind: 'go', index: 7 });
    expect(tabKeyAction(key('Digit9', '9', { metaKey: true }), true)).toEqual({ kind: 'last' });
    expect(tabKeyAction(key('KeyT', 't', { metaKey: true }), true)).toEqual({ kind: 'new' });
    expect(tabKeyAction(key('KeyW', 'w', { metaKey: true }), true)).toEqual({ kind: 'close' });
    // Ctrl+digit is not it on a Mac.
    expect(tabKeyAction(key('Digit1', '1', { ctrlKey: true }), true)).toBeNull();
  });

  it('Ctrl on Windows', () => {
    expect(tabKeyAction(key('Digit3', '3', { ctrlKey: true }), false)).toEqual({ kind: 'go', index: 2 });
    expect(tabKeyAction(key('KeyW', 'w', { ctrlKey: true }), false)).toEqual({ kind: 'close' });
    expect(tabKeyAction(key('Digit1', '1', { metaKey: true }), false)).toBeNull();
  });

  it('Ctrl+Tab on both', () => {
    for (const mac of [true, false]) {
      expect(tabKeyAction(key('Tab', 'Tab', { ctrlKey: true }), mac)).toEqual({ kind: 'next' });
      expect(tabKeyAction(key('Tab', 'Tab', { ctrlKey: true, shiftKey: true }), mac)).toEqual({ kind: 'previous' });
    }
  });

  it('leaves bare digits, Shift+digit, Alt and other letters alone', () => {
    expect(tabKeyAction(key('Digit5', '5'), true)).toBeNull();
    expect(tabKeyAction(key('Digit5', '%', { shiftKey: true }), true)).toBeNull();
    expect(tabKeyAction(key('Digit1', '!', { metaKey: true, shiftKey: true }), true)).toBeNull();
    expect(tabKeyAction(key('KeyW', '∑', { metaKey: true, altKey: true }), true)).toBeNull();
    expect(tabKeyAction(key('KeyA', 'a', { metaKey: true }), true)).toBeNull();
  });

  it('letters by what the layout types; digits by their place on the number row', () => {
    // A layout with "t" on another key (Turkish F): the key that types "t".
    expect(tabKeyAction(key('KeyJ', 't', { metaKey: true }), true)).toEqual({ kind: 'new' });
    // A key that types a letter outside a–z (Cyrillic "е" on Latin T's place): by its place.
    expect(tabKeyAction(key('KeyT', 'е', { metaKey: true }), true)).toEqual({ kind: 'new' });
    // A layout whose number row types other characters (French: "&" on 1).
    expect(tabKeyAction(key('Digit1', '&', { metaKey: true }), true)).toEqual({ kind: 'go', index: 0 });
  });
});
