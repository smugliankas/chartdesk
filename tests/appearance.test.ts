import { describe, expect, it } from 'vitest';
import { THEMES, contrastText, defaultAppearance, labelTextColor, readable, withAlpha, withTheme } from '../src/chart/appearance';

describe('colour helpers', () => {
  it('turns a hex colour into rgba', () => {
    expect(withAlpha('#ff8000', 0.5)).toBe('rgba(255, 128, 0, 0.5)');
    expect(withAlpha('red', 0.5)).toBe('red');
  });

  it('replaces a colour that would be invisible on the background', () => {
    expect(readable('#ffffff', '#ffffff', '#000000')).toBe('#000000');
    expect(readable('#ffffff', '#000000', '#000000')).toBe('#ffffff');
  });

  it('picks dark text on light backgrounds and light text on dark ones', () => {
    expect(contrastText('#ffffff')).toBe(THEMES.light.text);
    expect(contrastText('#0c0c0c')).toBe(THEMES.dark.text);
  });

  it('uses white text on price labels unless the label is light', () => {
    expect(labelTextColor('#26a69a')).toBe('#ffffff');
    expect(labelTextColor('#ef5350')).toBe('#ffffff');
    expect(labelTextColor('#ffeb3b')).toBe(THEMES.light.text);
  });
});

describe('switching the theme', () => {
  it('moves the chart background, grid and text along when they are the defaults', () => {
    const light = withTheme(defaultAppearance('dark'), 'light');
    expect(light.background).toBe(THEMES.light.background);
    expect(light.gridColor).toBe(THEMES.light.grid);
    expect(light.textColor).toBe(THEMES.light.text);
  });

  it('keeps colors the person picked', () => {
    const own = { ...defaultAppearance('dark'), background: '#101820', upColor: '#00ff00' };
    const light = withTheme(own, 'light');
    expect(light.background).toBe('#101820');
    expect(light.upColor).toBe('#00ff00');
    expect(light.gridColor).toBe(THEMES.light.grid);
  });

  it('treats the old dark defaults as defaults', () => {
    const old = { ...defaultAppearance('dark'), background: '#0c0c0c', gridColor: '#1b1b1b', textColor: '#d6d6d6' };
    const light = withTheme(old, 'light');
    expect(light.background).toBe(THEMES.light.background);
    expect(light.textColor).toBe(THEMES.light.text);
  });
});
