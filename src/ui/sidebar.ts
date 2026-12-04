import { saveSettings, settings } from '../app/settings';
import type { DrawingManager } from '../drawings/DrawingManager';
import type { ToolId } from '../drawings/model';
import { confirmDialog } from './confirmDialog';
import { showContextMenu } from './contextMenu';
import { ALT, HOLD, ICONS, MOD, TOOL_GROUPS, toolDef, toolTitle } from './tools';

/** One toolbar button per group of tools; it shows the group's last-used tool. */
interface ToolGroupButton {
  tools: readonly ToolId[];
  current: ToolId;
  button: HTMLButtonElement;
}

export interface Sidebar {
  /** Asks in the app's own dialog, then removes every drawing on this symbol (undo brings them back). */
  confirmClearAll(): Promise<void>;
}

/**
 * The drawing toolbar on the left: a button per group of tools (with a menu of the group's
 * other tools), then the magnet, hide-all and remove-all buttons.
 */
export function setupSidebar(sidebar: HTMLElement, drawings: DrawingManager, symbol: () => string): Sidebar {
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

  for (const [i, tools] of TOOL_GROUPS.entries()) {
    const saved = settings.toolGroups[tools[0]];
    const g: ToolGroupButton = { tools, current: saved && tools.includes(saved) ? saved : tools[0], button: document.createElement('button') };
    const wrap = document.createElement('div');
    wrap.className = 'tool-group' + (tools.length > 1 ? '' : ' single');
    g.button.className = 'tool';
    let suppressClick = false;
    g.button.addEventListener('click', () => {
      if (suppressClick) {
        suppressClick = false;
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
      more.dataset.tip = 'More tools';
      const openMenu = () => {
        const r = more.getBoundingClientRect();
        more.classList.add('open');
        showContextMenu(
          r.right + 6,
          r.top,
          tools.map((id) => {
            const def = toolDef(id);
            const keys = [def.key && `${ALT}${def.key.replace('Key', '')}`, def.keyLabel].filter(Boolean).join(', ');
            return { label: def.title, icon: ICONS[id], shortcut: keys || undefined, checked: id === drawings.currentTool, action: () => pickTool(id) };
          }),
          () => more.classList.remove('open'),
        );
      };
      // A second click on the strip closes the menu instead of opening it again.
      let wasOpen = false;
      more.addEventListener('mousedown', () => (wasOpen = more.classList.contains('open')));
      more.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!wasOpen) openMenu();
      });
      wrap.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        openMenu();
      });
      let pressTimer: ReturnType<typeof setTimeout> | undefined;
      g.button.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        pressTimer = setTimeout(() => {
          suppressClick = true;
          openMenu();
        }, 450);
      });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel'] as const) g.button.addEventListener(ev, () => clearTimeout(pressTimer));
      wrap.append(more);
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
      title: `Remove all drawings on ${symbol()}?`,
      message: `${n} drawing${n === 1 ? '' : 's'} will be removed from this symbol on every timeframe. Undo (${MOD}Z) brings them back.`,
      confirmLabel: 'Remove all',
      danger: true,
    });
    if (ok) drawings.clearAll();
  };

  const magnetButton = sidebarButton(ICONS.magnet, `Magnet: drawings snap to open/high/low/close (hold ${HOLD})`, () => {
    drawings.setMagnet(!drawings.magnetOn);
    settings.magnet = drawings.magnetOn;
    saveSettings();
  });
  const hideButton = sidebarButton(ICONS.eye, 'Hide all drawings', () => drawings.setHidden(!drawings.hidden));
  // (Deleting the selected drawings is on the style bar, in the right-click menu and on Del, so
  // the toolbar keeps a single bin: remove all, like TradingView's.)
  const clearButton = sidebarButton(ICONS.trashAll, 'Remove all drawings on this symbol', () => void confirmClearAll());
  clearButton.classList.add('danger');

  drawings.onToolChange((tool) => {
    // A tool picked by shortcut becomes its group's tool, like picking it from the menu.
    showInGroup(tool);
    for (const x of groups) x.button.classList.toggle('active', x.current === tool);
  });

  drawings.onChange(() => {
    hideButton.innerHTML = drawings.hidden ? ICONS.eyeOff : ICONS.eye;
    hideButton.classList.toggle('active', drawings.hidden);
    hideButton.dataset.tip = drawings.hidden ? 'Show drawings' : 'Hide all drawings';
    hideButton.removeAttribute('title');
    if (settings.drawingsHidden !== drawings.hidden) {
      settings.drawingsHidden = drawings.hidden;
      saveSettings();
    }
    clearButton.disabled = drawings.drawings.length === 0;
    magnetButton.classList.toggle('active', drawings.magnetOn);
  });

  return { confirmClearAll };
}
