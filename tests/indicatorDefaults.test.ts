import { describe, expect, it } from 'vitest';
import {
  forgetSettings,
  loadIndicatorDefaults,
  newIndicator,
  rememberedSettings,
  saveIndicatorDefaults,
  type IndicatorConfig,
} from '../src/indicators/model';
import { collectBackup } from '../src/backup';

/** A minimal in-memory Storage. */
function memoryStorage(entries: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

describe('remembered indicator settings', () => {
  it('brings Sessions back exactly as they were set, with a new id', () => {
    const before = newIndicator('sessions', [], 'old');
    const mine: IndicatorConfig = {
      ...before,
      hidden: true,
      nameSize: 14,
      namePlace: 'top',
      sessions: before.sessions!.map((s, k) => ({ ...s, border: k === 0 ? '#123456' : s.border, fill: '#abcdef', opacity: 35 })),
    };
    const remembered = rememberedSettings(mine);
    expect(remembered).not.toHaveProperty('id');
    expect(remembered).not.toHaveProperty('hidden');
    const again = newIndicator('sessions', [], 'new', remembered);
    expect(again.id).toBe('new');
    expect(again.kind).toBe('sessions');
    expect(again.hidden).toBeUndefined();
    const { id: _a, hidden: _h, ...expected } = mine;
    const { id: _b, ...got } = again;
    expect(got).toEqual(expected);
    // A copy: changing the new one's sessions leaves the remembered ones alone.
    again.sessions![0].border = '#000000';
    expect(remembered.sessions![0].border).toBe('#123456');
  });

  it('keeps the built-in default for a setting saved before it existed', () => {
    const saved = rememberedSettings({ ...newIndicator('svp', [], 'a'), color: '#111111' });
    delete saved.widthPct;
    const svp = newIndicator('svp', [], 'b', saved);
    expect(svp.color).toBe('#111111');
    expect(svp.widthPct).toBe(50);
  });

  it('gives a second one of a kind a free length, and the rest from the remembered settings', () => {
    const remembered = rememberedSettings({ ...newIndicator('rsi', [], 'a'), length: 21, color: '#222222', source: 'hl2' });
    const first = newIndicator('rsi', [], 'a', remembered);
    expect(first.length).toBe(21);
    const second = newIndicator('rsi', [first], 'b', remembered);
    expect(second.length).not.toBe(21);
    expect(second.color).toBe('#222222');
    expect(second.source).toBe('hl2');
  });

  it('reset forgets only that kind, and a new one has the built-in defaults again', () => {
    const storage = memoryStorage();
    const sessions = rememberedSettings({ ...newIndicator('sessions', [], 'a'), nameSize: 16 });
    const bb = rememberedSettings({ ...newIndicator('bb', [], 'b'), mult: 3 });
    saveIndicatorDefaults({ sessions, bb }, storage);
    const loaded = loadIndicatorDefaults(storage);
    expect(loaded.sessions?.nameSize).toBe(16);
    const left = forgetSettings(loaded, 'sessions');
    expect(Object.keys(left)).toEqual(['bb']);
    expect(newIndicator('sessions', [], 'c', left.sessions)).toEqual(newIndicator('sessions', [], 'c'));
    expect(newIndicator('bb', [], 'd', left.bb).mult).toBe(3);
  });

  it('reads nothing odd from storage', () => {
    expect(loadIndicatorDefaults(memoryStorage({ 'chartdesk:indicatorDefaults': 'not json' }))).toEqual({});
    expect(loadIndicatorDefaults(memoryStorage({ 'chartdesk:indicatorDefaults': '[1]' }))).toEqual({});
    const odd = JSON.stringify({ nope: { color: '#fff' }, rsi: 5, atr: { length: 7 } });
    expect(loadIndicatorDefaults(memoryStorage({ 'chartdesk:indicatorDefaults': odd }))).toEqual({ atr: { length: 7 } });
  });

  it('goes into backups', () => {
    const storage = memoryStorage();
    saveIndicatorDefaults({ atr: rememberedSettings(newIndicator('atr', [], 'a')) }, storage);
    expect(Object.keys(collectBackup(storage).data)).toEqual(['chartdesk:indicatorDefaults']);
  });
});
