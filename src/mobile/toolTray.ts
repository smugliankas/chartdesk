import { saveSettings, settings } from '../app/settings';
import type { ToolId } from '../drawings/model';
import { t, type Key } from '../i18n';
import { ICONS, TOOL_GROUPS, TOOLS } from '../ui/tools';
import type { MobileHost } from './host';

/** The toolbar's groups (TOOL_GROUPS) but the cursor's, each with its name. */
export const TRAY_GROUPS: readonly { name: Key; tools: readonly ToolId[] }[] = [
  { name: 'page.toolGroupLines', tools: TOOL_GROUPS[1] },
  { name: 'page.toolGroupFib', tools: TOOL_GROUPS[2] },
  { name: 'page.toolGroupPatterns', tools: TOOL_GROUPS[3] },
  { name: 'page.toolGroupShapes', tools: TOOL_GROUPS[4] },
  { name: 'page.toolGroupBrushes', tools: TOOL_GROUPS[5] },
  { name: 'page.toolGroupMeasure', tools: TOOL_GROUPS[6] },
  { name: 'page.toolGroupText', tools: TOOL_GROUPS[7] },
];

/** The group a tool is in (the first, Lines, for the cursor). */
export function trayGroupOf(tool: ToolId): number {
  return Math.max(0, TRAY_GROUPS.findIndex((g) => g.tools.includes(tool)));
}

/**
 * The drawing tools of the phone shell, in a tray above the tab bar (Draw opens it): the groups
 * as chips, the group's tools by icon and name; a tap picks a tool, a tap on the one on goes back
 * to the cursor. While it shows, the magnet, undo and redo float at the chart's top.
 */
export function createToolTray(host: MobileHost): { el: HTMLElement; actions: HTMLElement; sync: () => void } {
  const { drawings } = host;
  const el = document.createElement('div');
  el.id = 'mobileTools';
  el.className = 'm-tray';
  const chips = document.createElement('div');
  chips.className = 'm-chips';
  chips.setAttribute('role', 'tablist');
  chips.setAttribute('aria-label', t('page.toolGroups'));
  const row = document.createElement('div');
  row.className = 'm-tools';
  el.append(chips, row);

  let group = trayGroupOf(drawings.currentTool);
  const chipButtons = TRAY_GROUPS.map((g, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'm-chip';
    b.setAttribute('role', 'tab');
    b.textContent = t(g.name);
    b.addEventListener('click', () => {
      group = i;
      render();
    });
    chips.append(b);
    return b;
  });

  const render = (): void => {
    chipButtons.forEach((b, i) => {
      b.classList.toggle('on', i === group);
      b.setAttribute('aria-selected', String(i === group));
    });
    row.replaceChildren(
      ...TRAY_GROUPS[group].tools.map((id, i) => {
        const def = TOOLS.find((d) => d.id === id)!;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'm-tool';
        // A group's tools come in one after the other (mobile.css).
        b.style.setProperty('--i', String(i));
        b.dataset.tool = id;
        b.innerHTML = ICONS[id as keyof typeof ICONS] ?? '';
        const label = document.createElement('span');
        label.textContent = def.title;
        b.append(label);
        b.addEventListener('click', () => drawings.setTool(drawings.currentTool === id ? 'cursor' : id));
        return b;
      }),
    );
    syncTools();
    chipButtons[group].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  const syncTools = (): void => {
    for (const b of row.querySelectorAll<HTMLButtonElement>('.m-tool')) {
      const on = b.dataset.tool === drawings.currentTool;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    }
  };

  // The magnet, undo and redo, at the chart's top while the tray shows.
  const actions = document.createElement('div');
  actions.id = 'mobileToolActions';
  actions.className = 'm-float';
  // Icons only: a small pill that keeps out of the chart's way (maintainer, 2026-12-27).
  const action = (cls: string, icon: string, label: string, act: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.innerHTML = icon;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', act);
    actions.append(b);
    return b;
  };
  const magnet = action('m-magnet', ICONS.magnet, t('page.magnetShort'), () => {
    drawings.setMagnet(!drawings.magnetOn);
    settings.magnet = drawings.magnetOn;
    saveSettings();
    sync();
  });
  const undo = action('m-undo', ICONS.undo, t('page.undoShort'), () => drawings.undo());
  const redo = action('m-redo', ICONS.redo, t('page.redoShort'), () => drawings.redo());

  const sync = (): void => {
    syncTools();
    magnet.classList.toggle('on', drawings.magnetOn);
    magnet.setAttribute('aria-pressed', String(drawings.magnetOn));
    undo.disabled = !drawings.canUndo;
    redo.disabled = !drawings.canRedo;
  };
  drawings.onToolChange(sync);
  drawings.onChange(sync);
  render();
  sync();
  return { el, actions, sync };
}
