import type { IndicatorManager } from '../indicators/IndicatorManager';
import { SOURCES, type Source } from '../indicators/math';
import { INDICATOR_KINDS, INDICATORS, indicatorTitle, type IndicatorConfig } from '../indicators/model';
import { enhanceSelect } from './selectMenu';
import { ICONS } from './tools';

const WIDTHS = [1, 2, 3, 4];

/**
 * The indicators' controls: the "Indicators" button and its list to add one, and the legend
 * rows (name and values, with hide, settings and remove buttons) at the top left of the chart,
 * or of the indicator's own pane. Returns showValues(time): the values at a bar, or the last.
 */
export function setupIndicatorsUi(opts: {
  button: HTMLButtonElement;
  /** The chart's wrapper: the legend rows and the settings panel are placed in it. */
  host: HTMLElement;
  /** The main legend (symbol and OHLC): the rows for the main chart go under it. */
  legend: HTMLElement;
  chart: HTMLElement;
  manager: IndicatorManager;
}): { showValues: (time?: number) => void } {
  const { button, host, legend, chart, manager } = opts;

  // --- the "Indicators" button and its list ---------------------------------------------
  button.innerHTML = `${ICONS.indicators}<span>Indicators</span>`;
  const menu = document.createElement('div');
  menu.className = 'indicator-menu hidden';
  menu.innerHTML = `<div class="indicator-menu-title">Add an indicator</div>`;
  // The list stays open, so several can be added in a row (EMA 20, then MA 20, MA 50…); each
  // item says how many of its kind are on the chart.
  const counts = new Map<string, HTMLElement>();
  for (const kind of INDICATOR_KINDS) {
    const info = INDICATORS[kind];
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'indicator-item';
    item.innerHTML = `<span class="indicator-item-head"><span class="indicator-item-name"></span><span class="indicator-item-count"></span></span><span class="indicator-item-text"></span>`;
    item.querySelector('.indicator-item-name')!.textContent = info.name;
    item.querySelector('.indicator-item-text')!.textContent = info.description;
    item.addEventListener('click', () => manager.add(kind));
    counts.set(kind, item.querySelector('.indicator-item-count')!);
    menu.append(item);
  }
  const syncCounts = () => {
    for (const [kind, el] of counts) {
      const n = manager.list.filter((c) => c.kind === kind).length;
      el.textContent = n ? `${n} on chart` : '';
    }
  };
  document.body.append(menu);

  const closeMenu = () => {
    menu.classList.add('hidden');
    button.classList.remove('active');
  };
  button.addEventListener('click', () => {
    if (!menu.classList.contains('hidden')) return closeMenu();
    const r = button.getBoundingClientRect();
    menu.style.left = `${r.left}px`;
    menu.style.top = `${r.bottom + 6}px`;
    menu.classList.remove('hidden');
    button.classList.add('active');
  });

  // --- legend rows ------------------------------------------------------------------------
  const mainRows = document.createElement('div');
  mainRows.className = 'indicator-legend';
  host.append(mainRows);
  /** Rows of indicators in their own pane, each placed at the top of that pane. */
  const paneRows = new Map<string, HTMLElement>();
  const rows = new Map<string, { row: HTMLElement; values: HTMLElement }>();
  let shownTime: number | undefined;

  function render(): void {
    mainRows.replaceChildren();
    for (const el of paneRows.values()) el.remove();
    paneRows.clear();
    rows.clear();
    for (const config of manager.list) {
      const row = document.createElement('div');
      row.className = 'indicator-row' + (config.hidden ? ' off' : '');
      row.innerHTML = `
        <span class="indicator-title"></span>
        <span class="indicator-values"></span>
        <span class="indicator-actions">
          <button type="button" class="ind-eye">${config.hidden ? ICONS.eyeOff : ICONS.eye}</button>
          <button type="button" class="ind-settings">${ICONS.settings}</button>
          <button type="button" class="ind-remove">${ICONS.close}</button>
        </span>`;
      row.querySelector('.indicator-title')!.textContent = indicatorTitle(config);
      const eye = row.querySelector<HTMLButtonElement>('.ind-eye')!;
      eye.title = config.hidden ? 'Show' : 'Hide';
      eye.addEventListener('click', () => manager.update(config.id, { hidden: !config.hidden }));
      const gear = row.querySelector<HTMLButtonElement>('.ind-settings')!;
      gear.title = 'Settings';
      gear.addEventListener('click', () => openSettings(config.id));
      const remove = row.querySelector<HTMLButtonElement>('.ind-remove')!;
      remove.title = 'Remove';
      remove.addEventListener('click', () => {
        if (settingsFor === config.id) closeSettings();
        manager.remove(config.id);
      });
      // Clicks on a row are the row's own, not the chart's (no drawing, no panning).
      row.addEventListener('mousedown', (e) => e.stopPropagation());
      row.addEventListener('dblclick', () => openSettings(config.id));
      rows.set(config.id, { row, values: row.querySelector('.indicator-values')! });
      if (INDICATORS[config.kind].pane === 'own') {
        const box = document.createElement('div');
        box.className = 'indicator-legend in-pane';
        box.append(row);
        host.append(box);
        paneRows.set(config.id, box);
      } else mainRows.append(row);
    }
    layout();
    showValues(shownTime);
    if (settingsFor) placeSettings();
  }

  /** Puts the rows in place: under the main legend, and at the top of each indicator pane. */
  function layout(): void {
    const hostTop = host.getBoundingClientRect().top;
    mainRows.style.top = `${legend.offsetTop + legend.offsetHeight + 4}px`;
    for (const config of manager.list) {
      const box = paneRows.get(config.id);
      if (!box) continue;
      const el = manager.paneElement(config.id);
      if (el) box.style.top = `${el.getBoundingClientRect().top - hostTop + 4}px`;
    }
  }

  function showValues(time?: number): void {
    shownTime = time;
    const values = manager.valuesAt(time);
    for (const config of manager.list) {
      const r = rows.get(config.id);
      if (!r) continue;
      const v = values.get(config.id) ?? [];
      r.values.replaceChildren(
        ...v.map((x) => {
          const span = document.createElement('span');
          span.style.color = config.color;
          span.textContent = x === null ? '–' : manager.format(config, x);
          return span;
        }),
      );
    }
  }

  manager.onChange(render);
  manager.onChange(syncCounts);
  syncCounts();
  new ResizeObserver(() => layout()).observe(chart);
  // Dragging the border between panes changes their sizes without resizing the chart.
  window.addEventListener('pointerup', () => requestAnimationFrame(layout));

  // --- settings panel -------------------------------------------------------------------
  const panel = document.createElement('div');
  panel.className = 'indicator-settings hidden';
  panel.addEventListener('mousedown', (e) => e.stopPropagation());
  host.append(panel);
  let settingsFor: string | null = null;

  function closeSettings(): void {
    settingsFor = null;
    panel.classList.add('hidden');
  }

  function placeSettings(): void {
    const r = settingsFor ? rows.get(settingsFor) : undefined;
    if (!r) return closeSettings();
    const hostRect = host.getBoundingClientRect();
    const rowRect = r.row.getBoundingClientRect();
    panel.style.left = `${rowRect.left - hostRect.left}px`;
    panel.style.top = `${rowRect.bottom - hostRect.top + 6}px`;
  }

  function openSettings(id: string): void {
    const config = manager.list.find((c) => c.id === id);
    if (!config) return;
    if (settingsFor === id) return closeSettings();
    settingsFor = id;
    const info = INDICATORS[config.kind];
    panel.replaceChildren();

    const title = document.createElement('div');
    title.className = 'indicator-settings-title';
    title.textContent = info.name;
    panel.append(title);

    const field = (label: string, control: HTMLElement) => {
      const row = document.createElement('div');
      row.className = 'indicator-field';
      const text = document.createElement('span');
      text.textContent = label;
      row.append(text, control);
      panel.append(row);
    };
    const current = () => manager.list.find((c) => c.id === id)!;
    const set = (patch: Partial<IndicatorConfig>) => manager.update(id, patch);

    if (info.fields.includes('length')) {
      const input = numberInput(config.length, 1, 500, 1);
      input.addEventListener('change', () => {
        const n = Math.round(Number(input.value));
        if (n >= 1 && n <= 500) set({ length: n });
        else input.value = String(current().length);
      });
      field('Length', input);
    }
    if (info.fields.includes('mult')) {
      const input = numberInput(config.mult, 0.1, 10, 0.1);
      input.addEventListener('change', () => {
        const m = Number(input.value);
        if (m > 0 && m <= 10) set({ mult: m });
        else input.value = String(current().mult);
      });
      field('Std. deviations', input);
    }
    if (info.fields.includes('source')) {
      const select = document.createElement('select');
      for (const s of SOURCES) select.append(new Option(s, s));
      select.value = config.source;
      select.addEventListener('change', () => set({ source: select.value as Source }));
      field('Source', select);
      enhanceSelect(select);
    }
    const color = document.createElement('input');
    color.type = 'color';
    color.value = config.color;
    color.addEventListener('input', () => set({ color: color.value }));
    field('Color', color);

    const widths = document.createElement('div');
    widths.className = 'indicator-widths';
    for (const w of WIDTHS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.title = `${w}px`;
      b.innerHTML = `<span style="height:${w}px"></span>`;
      b.classList.toggle('active', config.width === w);
      b.addEventListener('click', () => {
        set({ width: w });
        for (const other of widths.children) other.classList.toggle('active', other === b);
      });
      widths.append(b);
    }
    field('Line width', widths);

    panel.classList.remove('hidden');
    placeSettings();
  }

  // --- closing ----------------------------------------------------------------------------
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as Node;
    if (!menu.contains(t) && !button.contains(t)) closeMenu();
    // The select's own list is outside the panel, in the page.
    if (settingsFor && !panel.contains(t) && !(t as Element).closest?.('.select-menu, .indicator-row')) closeSettings();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    closeMenu();
    closeSettings();
  });

  render();
  return { showValues };
}

function numberInput(value: number, min: number, max: number, step: number): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'number';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  return input;
}
