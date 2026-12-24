import { describe, expect, it } from 'vitest';
import { createFavorites, normalizeFavorites, withFavorite } from '../src/ui/favoriteTools';
import { settings } from '../src/app/settings';

describe('favorite drawing tools', () => {
  it('keeps the toolbar’s order, whatever order they were starred in', () => {
    expect(withFavorite(['rect'], 'trend', true)).toEqual(['trend', 'rect']);
    expect(withFavorite(['trend', 'rect'], 'fib', true)).toEqual(['trend', 'fib', 'rect']);
    expect(withFavorite(['trend', 'fib', 'rect'], 'fib', false)).toEqual(['trend', 'rect']);
  });

  it('drops the cursor, unknown tools, doubles and anything that is not a list', () => {
    expect(normalizeFavorites(['long', 'cursor', 'gann', 'long', 42, 'hline'])).toEqual(['hline', 'long']);
    expect(normalizeFavorites(undefined)).toEqual([]);
    expect(normalizeFavorites({ trend: true })).toEqual([]);
    expect(withFavorite([], 'cursor', true)).toEqual([]);
  });

  it('starring a tool shows the bar again; the list and the bar go into the settings', () => {
    settings.favoriteTools = [];
    settings.favoritesBar = false;
    const favorites = createFavorites();
    let calls = 0;
    favorites.onChange(() => calls++);
    favorites.set('hline', true);
    expect(favorites.list).toEqual(['hline']);
    expect(favorites.shown).toBe(true);
    expect(settings.favoriteTools).toEqual(['hline']);
    favorites.set('hline', true); // already on: nothing happens
    expect(calls).toBe(1);
    favorites.setShown(false);
    expect(settings.favoritesBar).toBe(false);
    // Taking one off leaves the bar hidden as it was.
    favorites.set('hline', false);
    expect(favorites.list).toEqual([]);
    expect(favorites.shown).toBe(false);
    expect(calls).toBe(3);
  });
});
