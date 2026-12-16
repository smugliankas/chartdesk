import { describe, expect, it } from 'vitest';
import { en } from '../src/i18n/en';
import { tr } from '../src/i18n/tr';
import { fill, pickLanguage, plural, searchFold, t } from '../src/i18n';

// Every language has the same keys as English (the type check sees to that); here, every text
// also has the same {placeholders}, so no value goes missing in a translation.

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('translations', () => {
  for (const [code, dict] of Object.entries({ tr })) {
    it(`${code} has the same placeholders as English`, () => {
      const wrong: string[] = [];
      for (const [area, texts] of Object.entries(en)) {
        for (const [key, text] of Object.entries(texts as Record<string, string>)) {
          const other = (dict as Record<string, Record<string, string>>)[area]?.[key];
          if (other === undefined || other.trim() === '') wrong.push(`${area}.${key}: missing`);
          else if (placeholders(other).join() !== placeholders(text).join()) wrong.push(`${area}.${key}: ${other}`);
        }
      }
      expect(wrong).toEqual([]);
    });
  }

  it('the month and weekday lists have 12 and 7 names', () => {
    for (const dict of [en, tr]) {
      expect(dict.format.months.split(' ')).toHaveLength(12);
      expect(dict.format.weekdays.split(' ')).toHaveLength(7);
    }
  });
});

describe('t', () => {
  it('fills placeholders and leaves unknown ones', () => {
    expect(fill('{a} and {b}', { a: 1 })).toBe('1 and {b}');
    expect(t('settings.tgFoundOne', { name: 'Ann' })).toBe('Found: Ann.');
  });

  it('picks one or other by count', () => {
    expect(plural(1, 'settings.alertsOne', 'settings.alertsOther')).toBe('1 alert');
    expect(plural(3, 'settings.alertsOne', 'settings.alertsOther')).toBe('3 alerts');
    expect(plural(0, 'settings.alertsOne', 'settings.alertsOther')).toBe('0 alerts');
  });
});

describe('pickLanguage', () => {
  it('keeps the saved choice', () => expect(pickLanguage('tr', ['en-US'])).toBe('tr'));
  it('follows the system language when it is one the app has', () => {
    expect(pickLanguage(null, ['tr-TR', 'en-US'])).toBe('tr');
    expect(pickLanguage(null, ['de-DE', 'tr'])).toBe('tr');
  });
  it('falls back to English', () => {
    expect(pickLanguage(null, ['de-DE'])).toBe('en');
    expect(pickLanguage('xx', [])).toBe('en');
  });
});

describe('searchFold', () => {
  it('finds "RSI" by "rsi" in Turkish, and Turkish words typed either way', () => {
    expect(searchFold('RSI', 'tr-TR')).toBe(searchFold('rsi', 'tr-TR'));
    expect(searchFold('Göreceli Güç Endeksi (RSI)', 'tr-TR')).toContain(searchFold('rsi', 'tr-TR'));
    expect(searchFold('İndikatörler', 'tr-TR')).toBe(searchFold('indikatörler', 'tr-TR'));
    expect(searchFold('IŞIK', 'tr-TR')).toBe(searchFold('ışık', 'tr-TR'));
    expect(searchFold('İstanbul', 'en-US')).toBe('istanbul');
    expect(searchFold('MACD', 'en-US')).toBe('macd');
  });
});
