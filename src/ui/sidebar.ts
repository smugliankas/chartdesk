import { saveSettings, settings } from '../app/settings';
import type { DrawingManager } from '../drawings/DrawingManager';
import type { ToolId } from '../drawings/model';
import { confirmDialog } from './confirmDialog';
import { menuJustClosedBy, showContextMenu, starIcon, type MenuItem } from './contextMenu';
import type { Favorites } from './favoriteTools';
import { ALT, HOLD, ICONS, MOD, TOOL_GROUPS, toolDef, toolTitle } from './tools';
import { t, plural } from '../i18n';

/** One toolbar button per group of tools; it shows the group's last-used tool. */
interface ToolGroupButton {
  tools: readonly ToolId[];
  current: ToolId;
  button: HTMLButtonElement;
}

export interface Sidebar {
  /** Asks in the app's own dialog, then removes every drawing on this symbol (undo brings them back). */
  confirmClearAll(): Promise<void>;
  /** Picks a tool as its group's menu does: the group's button shows it from then on. */
  pickTool(id: ToolId): void;
}

/**
 * The drawing toolbar on the left: a button per group of tools (with a menu of the group's
 * other tools), then the magnet, hide-all and remove-all buttons.
 */
export function setupSidebar(sidebar: HTMLElement, drawings: DrawingManager, symbol: () => string, favorites: Favorites): Sidebar {
  const sidebarButton = (icon: string, title: string, onClick: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.className = 'tool';
    b.innerHTML = icon;
    b.title = title;
    b.addEventListener('click', onClick);
    sidebar.append(b);
    return b;
  };
  const separator = () => sidebar.append(Object.assign(document.createElement('div'), { className: 'sep' }));

  const groups: ToolGroupButton[] = [];

  const showGroupTool = (g: ToolGroupButton): void => {
    const def = toolDef(g.current);
    g.button.innerHTML = ICONS[def.id];
    g.button.dataset.tip = toolTitle(def);
    g.button.removeAttribute('title');
  };

  /** Makes `id` the tool its group's button shows (and remembers it). */
  const showInGroup = (id: ToolId): void => {
    const g = groups.find((x) => x.tools.includes(id));
    if (!g || g.current === id) return;
    g.current = id;
    showGroupTool(g);
    settings.toolGroups[g.tools[0]] = id;
    saveSettings();
  };

  const pickTool = (id: ToolId): void => {
    showInGroup(id);
    drawings.setTool(id);
  };

  /** A group's tools as menu items, each with its favorites star. */
  const menuItems = (tools: readonly ToolId[]): MenuItem[] =>
    tools.map((id) => {
      const def = toolDef(id);
      const keys = [def.key && `${ALT}${def.key.replace('Key', '')}`, def.keyLabel].filter(Boolean).join(', ');
      return {
        label: def.title,
        icon: ICONS[id],
        shortcut: keys || undefined,
        checked: id === drawings.currentTool,
        action: () => pickTool(id),
        star: id === 'cursor' ? undefined : { on: favorites.has(id), labels: { add: t('drawings.addFavorite'), remove: t('drawings.removeFavorite') }, toggle: (on) => favorites.set(id, on) },
      };
    });

  for (const [i, tools] of TOOL_GROUPS.entries()) {
    const saved = settings.toolGroups[tools[0]];
    const g: ToolGroupButton = { tools, current: saved && tools.includes(saved) ? saved : tools[0], button: document.createElement('button') };
    const wrap = document.createElement('div');
    wrap.className = 'tool-group' + (tools.length > 1 ? '' : ' single');
    g.button.className = 'tool';
    let suppressClick = false;
    // Set for a group with a menu (below).
    let openMenu: (() => void) | null = null;
    g.button.addEventListener('click', () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      // The tablet's rail (the phone shell, mobile.css): a finger has no strip to aim at, so a tap
      // on a group opens its tools, as the Draw tray's groups do; a second tap closes them.
      if (openMenu && document.documentElement.classList.contains('mobile')) {
        if (!menuJustClosedBy(g.button)) openMenu();
        return;
      }
      drawings.setTool(drawings.currentTool === g.current && g.current !== 'cursor' ? 'cursor' : g.current);
    });
    wrap.append(g.button);

    if (tools.length > 1) {
      // A strip beside the button opens the group's other tools; so do a right-click and a long press.
      const more = document.createElement('button');
      more.className = 'tool-more';
      more.innerHTML = ICONS.more;
      more.dataset.tip = t('drawings.moreTools');
      openMenu = () => {
        // Beside the whole group; on the rail (its strip only a mark in the corner), beside the rail.
        const r = wrap.getBoundingClientRect();
        more.classList.add('open');
        const rail = document.documentElement.classList.contains('mobile');
        const x = rail ? sidebar.getBoundingClientRect().right : r.right;
        showContextMenu(x + 6, r.top, menuItems(tools), () => more.classList.remove('open'), { opener: rail ? g.button : more });
      };
      const open = openMenu;
      // A second click on the strip closes the menu (its press already did) instead of opening it again.
      more.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!menuJustClosedBy(more)) open();
      });
      wrap.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        open();
      });
      let pressTimer: ReturnType<typeof setTimeout> | undefined;
      g.button.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        pressTimer = setTimeout(() => {
          suppressClick = true;
          open();
        }, 450);
      });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel'] as const) g.button.addEventListener(ev, () => clearTimeout(pressTimer));
      wrap.append(more);
    } else if (tools[0] !== 'cursor') {
      // A tool alone in its group (the rectangle) has no menu strip: a right-click shows it with its star.
      wrap.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const r = g.button.getBoundingClientRect();
        showContextMenu(r.right + 6, r.top, menuItems(tools));
      });
    }
    sidebar.append(wrap);
    showGroupTool(g);
    groups.push(g);
    if (i === 0) separator();
  }
  separator();

  const confirmClearAll = async (): Promise<void> => {
    const n = drawings.drawings.length;
    if (n === 0) return;
    const ok = await confirmDialog({
      title: t('drawings.removeAllTitle', { symbol: symbol() }),
      message: plural(n, 'drawings.removeAllOne', 'drawings.removeAllOther', { key: `${MOD}Z` }),
      confirmLabel: t('drawings.removeAll'),
      danger: true,
    });
    if (ok) drawings.clearAll();
  };

  const favoritesButton = sidebarButton(starIcon(false, 20), t('drawings.noFavorites'), () => {
    if (favorites.list.length > 0) favorites.setShown(!favorites.shown);
  });
  favoritesButton.classList.add('favorites-toggle');
  const showFavoritesButton = (): void => {
    const any = favorites.list.length > 0;
    const on = any && favorites.shown;
    favoritesButton.innerHTML = starIcon(on, 20);
    favoritesButton.classList.toggle('active', on);
    // Not disabled with nothing starred: its tip still says how to star a tool.
    favoritesButton.classList.toggle('empty', !any);
    favoritesButton.dataset.tip = !any ? t('drawings.noFavorites') : t(on ? 'drawings.hideFavorites' : 'drawings.showFavorites');
    favoritesButton.setAttribute('aria-label', favoritesButton.dataset.tip);
    favoritesButton.removeAttribute('title');
  };
  favorites.onChange(showFavoritesButton);
  showFavoritesButton();

  const magnetButton = sidebarButton(ICONS.magnet, t('drawings.magnet', { key: HOLD }), () => {
    drawings.setMagnet(!drawings.magnetOn);
    settings.magnet = drawings.magnetOn;
    saveSettings();
  });
  const hideButton = sidebarButton(ICONS.eye, t('drawings.hideAll'), () => drawings.setHidden(!drawings.hidden));
  // (Deleting the selected drawings is on the style bar, in the right-click menu and on Del, so
  // the toolbar keeps a single bin: remove all, like TradingView's.)
  const clearButton = sidebarButton(ICONS.trashAll, t('drawings.removeAllOnSymbol'), () => void confirmClearAll());
  clearButton.classList.add('danger');

  drawings.onToolChange((tool) => {
    // A tool picked by shortcut becomes its group's tool, like picking it from the menu.
    showInGroup(tool);
    for (const x of groups) x.button.classList.toggle('active', x.current === tool);
  });

  drawings.onChange(() => {
    hideButton.innerHTML = drawings.hidden ? ICONS.eyeOff : ICONS.eye;
    hideButton.classList.toggle('active', drawings.hidden);
    hideButton.dataset.tip = t(drawings.hidden ? 'drawings.showAll' : 'drawings.hideAll');
    hideButton.removeAttribute('title');
    if (settings.drawingsHidden !== drawings.hidden) {
      settings.drawingsHidden = drawings.hidden;
      saveSettings();
    }
    clearButton.disabled = drawings.drawings.length === 0;
    magnetButton.classList.toggle('active', drawings.magnetOn);
  });

  return { confirmClearAll, pickTool };
}
