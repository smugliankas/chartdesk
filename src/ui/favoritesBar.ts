import type { DrawingManager } from '../drawings/DrawingManager';
import type { ToolId } from '../drawings/model';
import { t } from '../i18n';
import { showContextMenu } from './contextMenu';
import { makeDraggable } from './draggable';
import type { Favorites } from './favoriteTools';
import { ICONS, toolDef, toolTitle } from './tools';

/**
 * The favorite tools as a small floating bar over the charts, like TradingView's: a click picks
 * the tool (a second click goes back to the cursor, as on the toolbar), the grip moves the bar
 * (remembered), a right-click takes a tool off. It works on the active chart panel's drawings.
 */
export function createFavoritesBar(
  wrap: HTMLElement,
  drawings: DrawingManager,
  favorites: Favorites,
  pick: (id: ToolId) => void,
): HTMLElement {
  const bar = document.createElement('div');
  bar.id = 'favoritesBar';
  bar.className = 'hidden';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', t('drawings.favoritesBar'));
  const tools = document.createElement('div');
  tools.className = 'fav-tools';
  bar.append(tools);
  wrap.append(bar);
  makeDraggable(bar, wrap, 'chartdesk:favoritesBarPos');

  const buttons = new Map<ToolId, HTMLButtonElement>();
  const showActive = () => {
    for (const [id, b] of buttons) b.classList.toggle('active', id === drawings.currentTool);
  };

  const render = () => {
    tools.replaceChildren();
    buttons.clear();
    for (const id of favorites.list) {
      const b = document.createElement('button');
      b.className = 'fav-tool';
      b.dataset.tool = id;
      b.innerHTML = ICONS[id];
      b.dataset.tip = toolTitle(toolDef(id));
      b.setAttribute('aria-label', toolDef(id).title);
      b.addEventListener('click', () => {
        if (drawings.currentTool === id) drawings.setTool('cursor');
        else pick(id);
      });
      b.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        showContextMenu(e.clientX, e.clientY, [
          { label: t('drawings.removeFavorite'), action: () => favorites.set(id, false) },
          { label: t('drawings.hideFavorites'), action: () => favorites.setShown(false) },
        ]);
      });
      tools.append(b);
      buttons.set(id, b);
    }
    bar.classList.toggle('hidden', !favorites.shown || favorites.list.length === 0);
    showActive();
  };

  favorites.onChange(render);
  drawings.onToolChange(showActive);
  render();
  return bar;
}
