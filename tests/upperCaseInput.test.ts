import { describe, expect, it } from 'vitest';
import { symbolCase } from '../src/ui/upperCaseInput';

describe('symbolCase', () => {
  it('writes symbols and names in capitals, whatever the language', () => {
    expect(symbolCase('xauusd')).toBe('XAUUSD');
    expect(symbolCase('Nas100')).toBe('NAS100');
    // Turkish: ı and a dotted capital İ (a Turkish keyboard's i with Caps Lock) both become I.
    expect(symbolCase('altın')).toBe('ALTIN');
    expect(symbolCase('SİLVER')).toBe('SILVER');
    expect(symbolCase('silver')).toBe('SILVER');
  });
});
