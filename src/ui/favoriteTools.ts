import { saveSettings, settings } from '../app/settings';
import type { ToolId } from '../drawings/model';
import { TOOLS } from './tools';

/**
 * The drawing tools starred in the toolbar's menus, like TradingView's favorites. They show in
 * the favorites bar (favoritesBar.ts) in the toolbar's own order, whatever order they were
 * starred in. The cursor is never one: it is always a click (or Esc) away.
 */
export function normalizeFavorites(raw: unknown): ToolId[] {
  if (!Array.isArray(raw)) return [];
  const wanted = new Set(raw);
  return TOOLS.map((def) => def.id).filter((id) => id !== 'cursor' && wanted.has(id));
}

/** The list with `id` starred (`on`) or not, in the toolbar's order. */
export function withFavorite(list: readonly ToolId[], id: ToolId, on: boolean): ToolId[] {
  return normalizeFavorites(on ? [...list, id] : list.filter((x) => x !== id));
}

export interface Favorites {
  readonly list: readonly ToolId[];
  has(id: ToolId): boolean;
  set(id: ToolId, on: boolean): void;
  /** Whether the bar is shown (when there is something on it). */
  readonly shown: boolean;
  setShown(on: boolean): void;
  onChange(fn: () => void): void;
}

/** The starred tools and whether their bar shows, kept in the settings (so backups carry them). */
export function createFavorites(): Favorites {
  let list = normalizeFavorites(settings.favoriteTools);
  const listeners: (() => void)[] = [];
  const changed = () => {
    settings.favoriteTools = list;
    saveSettings();
    for (const fn of listeners) fn();
  };
  return {
    get list() {
      return list;
    },
    has: (id) => list.includes(id),
    set(id, on) {
      if (list.includes(id) === on) return;
      list = withFavorite(list, id, on);
      // Starring a tool shows the bar, so the star is seen to do something.
      if (on) settings.favoritesBar = true;
      changed();
    },
    get shown() {
      return settings.favoritesBar;
    },
    setShown(on) {
      if (settings.favoritesBar === on) return;
      settings.favoritesBar = on;
      changed();
    },
    onChange: (fn) => void listeners.push(fn),
  };
}
