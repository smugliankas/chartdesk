export type Theme = 'dark' | 'light';

/** Everything about how the chart looks. Saved between visits. */
export interface Appearance {
  theme: Theme;
  /** Candle body colors. */
  upColor: string;
  downColor: string;
  borders: boolean;
  borderUpColor: string;
  borderDownColor: string;
  wicks: boolean;
  wickUpColor: string;
  wickDownColor: string;
  /** The line and area chart types' color. */
  lineColor: string;
  background: string;
  gridVert: boolean;
  gridHorz: boolean;
  gridColor: string;
  showVolume: boolean;
  /** Color of the price/time scale labels and the symbol name in the legend. */
  textColor: string;
  /** Font size of the price/time scale labels. */
  fontSize: number;
  /** Show the time left until the current bar closes, under the last price. */
  countdown: boolean;
  /** Indicators' last values as labels on the price scale. */
  indicatorLabels: boolean;
  /** Wheel, trackpad and pinch glide to where they point instead of jumping; drags keep going a moment; the price scale's auto-fit eases. */
  smoothScroll: boolean;
}

/** How strongly the volume bars show their candle's color. */
export const VOLUME_ALPHA = 0.24;

export const FONT_SIZES: readonly number[] = [10, 11, 12, 13, 14, 16];

/** Colors that come with a theme (not user-editable on their own). */
export interface ThemeColors {
  background: string;
  grid: string;
  text: string;
  border: string;
}

export const THEMES: Record<Theme, ThemeColors> = {
  dark: { background: '#0a0a0a', grid: '#1a1a1a', text: '#d4d4d4', border: '#262626' },
  light: { background: '#ffffff', grid: '#f0f0f0', text: '#262626', border: '#e5e5e5' },
};

/** The app's font, also used for text drawn on the chart. Roboto is bundled with the app. */
export const APP_FONT = "Roboto, system-ui, -apple-system, 'Segoe UI', sans-serif";

/** Chart colors earlier versions used as theme defaults: still counted as "not changed by the person". */
const OLD_DEFAULTS: Record<Theme, ThemeColors[]> = {
  dark: [{ background: '#0c0c0c', grid: '#1b1b1b', text: '#d6d6d6', border: '' }],
  light: [{ background: '#ffffff', grid: '#eef1f6', text: '#131722', border: '' }],
};

function isDefault(theme: Theme, key: 'background' | 'grid' | 'text', value: string): boolean {
  const v = value.toLowerCase();
  return [THEMES[theme], ...OLD_DEFAULTS[theme]].some((t) => t[key].toLowerCase() === v);
}

export function defaultAppearance(theme: Theme = 'dark'): Appearance {
  return {
    theme,
    upColor: '#26a69a',
    downColor: '#ef5350',
    borders: true,
    borderUpColor: '#26a69a',
    borderDownColor: '#ef5350',
    wicks: true,
    wickUpColor: '#26a69a',
    wickDownColor: '#ef5350',
    lineColor: '#2962ff',
    background: THEMES[theme].background,
    gridVert: true,
    gridHorz: true,
    gridColor: THEMES[theme].grid,
    showVolume: true,
    textColor: THEMES[theme].text,
    fontSize: 12,
    countdown: true,
    indicatorLabels: true,
    smoothScroll: true,
  };
}

/**
 * Switches the theme. The chart's background, grid and text follow it, unless the person
 * picked their own color for them; candle colors always stay as set.
 */
export function withTheme(a: Appearance, theme: Theme): Appearance {
  const from = a.theme;
  return {
    ...a,
    theme,
    background: isDefault(from, 'background', a.background) ? THEMES[theme].background : a.background,
    gridColor: isDefault(from, 'grid', a.gridColor) ? THEMES[theme].grid : a.gridColor,
    textColor: isDefault(from, 'text', a.textColor) ? THEMES[theme].text : a.textColor,
  };
}

/** Moves colors that were an older version's theme defaults to the current defaults. */
function upgradeDefaults(a: Appearance): Appearance {
  const t = THEMES[a.theme];
  return {
    ...a,
    background: isDefault(a.theme, 'background', a.background) ? t.background : a.background,
    gridColor: isDefault(a.theme, 'grid', a.gridColor) ? t.grid : a.gridColor,
    textColor: isDefault(a.theme, 'text', a.textColor) ? t.text : a.textColor,
  };
}

const KEY = 'chartdesk:appearance';

export function loadAppearance(): Appearance {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<Appearance>) : {};
    const theme: Theme = saved.theme === 'light' ? 'light' : 'dark';
    // The first dark theme was dark blue; move its default colors to the new black theme.
    if (saved.background === '#0f1117') saved.background = THEMES.dark.background;
    if (saved.gridColor === '#1c2030') saved.gridColor = THEMES.dark.grid;
    // Settings saved before borders and wicks had their own colors: they used the body colors.
    if (saved.upColor) {
      saved.borderUpColor ??= saved.upColor;
      saved.wickUpColor ??= saved.upColor;
    }
    if (saved.downColor) {
      saved.borderDownColor ??= saved.downColor;
      saved.wickDownColor ??= saved.downColor;
    }
    return upgradeDefaults({ ...defaultAppearance(theme), ...saved, theme });
  } catch {
    return defaultAppearance();
  }
}

export function saveAppearance(a: Appearance): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* ignore */
  }
}

/** "#rrggbb" + alpha → "rgba(...)". Falls back to the color itself for other formats. */
export function withAlpha(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${alpha})`;
}

// Called for every drawing on every frame, so results are kept (there are only a few colors).
const luminanceCache = new Map<string, number | null>();

function luminance(hex: string): number | null {
  let l = luminanceCache.get(hex);
  if (l === undefined) {
    l = computeLuminance(hex);
    if (luminanceCache.size > 500) luminanceCache.clear();
    luminanceCache.set(hex, l);
  }
  return l;
}

function computeLuminance(hex: string): number | null {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Returns `color`, or `fallback` when `color` would be nearly invisible on `background`
 * (e.g. a white text note after switching to the light theme).
 */
export function readable(color: string, background: string, fallback: string): string {
  const a = luminance(color);
  const b = luminance(background);
  if (a === null || b === null) return color;
  const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  return contrast < 1.6 ? fallback : color;
}

/** Dark or light text, whichever reads better on `background`. */
export function contrastText(background: string): string {
  const l = luminance(background);
  return l !== null && l > 0.4 ? THEMES.light.text : THEMES.dark.text;
}

/** The text color actually used: the chosen one, unless it would be unreadable on the background. */
export function effectiveTextColor(a: Appearance): string {
  return readable(a.textColor, a.background, contrastText(a.background));
}

/** Text color for a label with this background: dark on light labels, white on dark ones. */
export function labelTextColor(background: string): string {
  const l = luminance(background);
  return l !== null && l > 0.32 ? THEMES.light.text : '#ffffff';
}
