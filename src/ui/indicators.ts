import { leave } from './motion';
import { ALERT_KINDS } from '../alerts/indicatorAlerts';
import type { IndicatorManager } from '../indicators/IndicatorManager';
import { SOURCES, type Source } from '../indicators/math';
import { PERIOD_NAMES, type LevelDef, type LevelLineStyle } from '../indicators/levels';
import { convertTime, sessionZones, type SessionDef } from '../indicators/sessions';
import type { SessionLabelAlign, SessionLabelPlace } from '../indicators/model';
import { groupName, INDICATOR_COLORS, INDICATOR_GROUPS, INDICATOR_KINDS, INDICATORS, type IndicatorGroup, type IndicatorKind, indicatorTitle, macdBarColor, maLineName, NUMBER_DEFAULTS, NUMBER_RANGES, type IndicatorConfig, type MaLine } from '../indicators/model';
import { outsideTapOnlyCloses, pressLayer, shieldRestOfPress, type PressLayer } from './pressLayer';
import { enhanceSelect } from './selectMenu';
import { ICONS } from './tools';
import { searchFold, t } from '../i18n';

const WIDTHS = [1, 2, 3, 4];

/**
 * The "Indicators" button and its list to add one, to the active chart panel's indicators.
 * `manager` is that panel's; `openSettings`/`closeSettings` its settings panel (see
 * setupIndicatorLegend).
 */
export function setupIndicatorsDialog(opts: {
  button: HTMLButtonElement;
  manager: () => IndicatorManager;
  openSettings: (id: string) => void;
  closeSettings: () => void;
}): { open: () => void } {
  const { button, openSettings, closeSettings } = opts;

  // --- the "Indicators" button and its dialog ---------------------------------------------
  button.innerHTML = `${ICONS.indicators}<span>${t('indicators.indicators')}</span>`;
  button.title = t('indicators.indicatorsKey');
  const dialog = document.createElement('div');
  dialog.className = 'indicator-dialog hidden';
  dialog.innerHTML = `
    <div class="indicator-dialog-box" role="dialog" aria-label="${t('indicators.indicators')}">
      <div class="indicator-dialog-head">
        <span class="indicator-dialog-title">${t('indicators.indicators')}</span>
        <button type="button" class="indicator-dialog-close" aria-label="${t('indicators.close')}">${ICONS.close}</button>
      </div>
      <input class="indicator-search" type="text" spellcheck="false" autocomplete="off" placeholder="${t('indicators.search')}" />
      <div class="indicator-dialog-body">
        <nav class="indicator-groups"></nav>
        <div class="indicator-list"></div>
      </div>
    </div>`;
  document.body.append(dialog);
  const search = dialog.querySelector<HTMLInputElement>('.indicator-search')!;
  const groupsNav = dialog.querySelector<HTMLElement>('.indicator-groups')!;
  const list = dialog.querySelector<HTMLElement>('.indicator-list')!;
  dialog.querySelector('.indicator-dialog-close')!.addEventListener('click', () => closeMenu());

  /** The group shown; "All" also while searching. */
  let group: IndicatorGroup | 'All' = 'All';
  /** The row Enter would pick (moved with the arrow keys); -1: none (browsing a group). */
  let highlighted = -1;
  const counts = new Map<IndicatorKind, HTMLElement>();
  const items: { kind: IndicatorKind; el: HTMLButtonElement }[] = [];

  for (const g of ['All', ...INDICATOR_GROUPS] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'indicator-group';
    b.textContent = groupName(g);
    b.dataset.group = g;
    b.addEventListener('click', () => {
      group = g;
      search.value = '';
      filter();
      if (!document.documentElement.classList.contains('touch')) search.focus();
    });
    groupsNav.append(b);
  }

  // The dialog stays open, so several can be added in a row; one already on the chart says so.
  for (const kind of INDICATOR_KINDS) {
    const info = INDICATORS[kind];
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'indicator-item';
    item.innerHTML = `<span class="indicator-item-head"><span class="indicator-item-name"></span><span class="indicator-item-count"></span></span><span class="indicator-item-text"></span>`;
    item.querySelector('.indicator-item-name')!.textContent = info.name;
    item.querySelector('.indicator-item-text')!.textContent = info.description;
    item.addEventListener('click', () => pick(kind));
    counts.set(kind, item.querySelector('.indicator-item-count')!);
    items.push({ kind, el: item });
    list.append(item);
  }
  const empty = document.createElement('div');
  empty.className = 'indicator-empty hidden';
  empty.textContent = t('indicators.noneFound');
  list.append(empty);

  /** One of each: picking one that is already on the chart opens its settings instead. */
  function pick(kind: IndicatorKind): void {
    const existing = opts.manager().list.find((c) => c.kind === kind);
    if (existing) {
      closeMenu();
      openSettings(existing.id);
    } else {
      opts.manager().add(kind);
      syncCounts();
    }
  }

  /** Shows the indicators of the group, or those whose name or short name has the search's words. */
  function filter(): void {
    const words = searchFold(search.value).split(/\s+/).filter(Boolean);
    const shown = words.length ? 'All' : group;
    for (const b of groupsNav.querySelectorAll<HTMLElement>('.indicator-group')) b.classList.toggle('selected', b.dataset.group === shown);
    let n = 0;
    for (const { kind, el } of items) {
      const info = INDICATORS[kind];
      const text = searchFold(`${info.name} ${info.short} ${groupName(info.group)}`);
      el.hidden = words.length ? !words.every((w) => text.includes(w)) : group !== 'All' && info.group !== group;
      if (!el.hidden) n++;
    }
    empty.classList.toggle('hidden', n > 0);
    // While searching, the first match is the one Enter picks; browsing a group marks none.
    highlight(words.length ? 0 : -1);
  }

  function highlight(i: number): void {
    const visible = items.filter((x) => !x.el.hidden);
    highlighted = i < 0 ? -1 : Math.min(i, visible.length - 1);
    visible.forEach((x, k) => x.el.classList.toggle('highlight', k === highlighted));
    visible[highlighted]?.el.scrollIntoView({ block: 'nearest' });
  }

  search.addEventListener('input', filter);
  search.addEventListener('keydown', (e) => {
    const visible = items.filter((x) => !x.el.hidden);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      highlight(Math.max(0, highlighted + (e.key === 'ArrowDown' ? 1 : -1)));
    } else if (e.key === 'Enter' && visible[highlighted]) {
      e.preventDefault();
      pick(visible[highlighted].kind);
    }
  });
  dialog.addEventListener('mousedown', (e) => {
    if (e.target === dialog) closeMenu();
  });
  // A tap beside it only closes it (pressLayer.ts).
  dialog.addEventListener('pointerdown', (e) => {
    if (e.target !== dialog || !outsideTapOnlyCloses()) return;
    closeMenu();
    shieldRestOfPress();
  });

  const syncCounts = () => {
    for (const [kind, el] of counts) {
      const n = opts.manager().list.filter((c) => c.kind === kind).length;
      el.textContent = n ? t('indicators.onChart') : '';
    }
  };

  // Open from openMenu() to closeMenu(); the dialog itself may still be on its way out (ui/motion.ts).
  let opened = false;
  const isOpen = () => opened;
  const closeMenu = () => {
    if (!isOpen()) return;
    opened = false;
    leave(
      [
        [dialog.querySelector<HTMLElement>('.indicator-dialog-box'), 'leave-dialog'],
        [dialog, 'leave-shade'],
      ],
      () => {
        if (!opened) dialog.classList.add('hidden');
      },
    );
    button.classList.remove('active');
    search.blur();
  };
  const openMenu = () => {
    closeSettings();
    syncCounts();
    group = 'All';
    search.value = '';
    filter();
    opened = true;
    dialog.classList.remove('hidden');
    button.classList.add('active');
    // A finger came to browse the list: the keyboard would cover half of it.
    if (!document.documentElement.classList.contains('touch')) search.focus();
  };
  button.addEventListener('click', () => (isOpen() ? closeMenu() : openMenu()));
  // "/" opens it, as in TradingView (not while typing somewhere, or with another dialog open).
  window.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isOpen()) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
    if (document.querySelector('.symbol-sheet-overlay:not(.hidden), .modal:not(.hidden), dialog[open]')) return;
    e.preventDefault();
    openMenu();
  });
  // Esc closes it.
  document.addEventListener('keydown', (e) => e.key === 'Escape' && closeMenu());
  return { open: openMenu };
}

/**
 * A chart panel's indicator rows (name and values, with hide, settings and remove buttons) at
 * the top left of its chart, or of the indicator's own pane, and the settings panel they open.
 * Returns showValues(time): the values at a bar, or the last; and the settings panel's controls
 * for the Indicators dialog.
 */
export function setupIndicatorLegend(opts: {
  /** The panel: the legend rows and the settings panel are placed in it. */
  host: HTMLElement;
  /** The main legend (symbol and OHLC): the rows for the main chart go under it. */
  legend: HTMLElement;
  chart: HTMLElement;
  manager: IndicatorManager;
  /** The bell on an indicator's row: an alert on it. */
  onAlert: (config: IndicatorConfig) => void;
}): { showValues: (time?: number) => void; openSettings: (id: string) => void; closeSettings: () => void } {
  const { host, legend, chart, manager } = opts;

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
          ${ALERT_KINDS.includes(config.kind) ? `<button type="button" class="ind-alert">${ICONS.bell}</button>` : ''}
          <button type="button" class="ind-settings">${ICONS.settings}</button>
          <button type="button" class="ind-remove">${ICONS.close}</button>
        </span>`;
      row.querySelector('.indicator-title')!.textContent = indicatorTitle(config);
      const eye = row.querySelector<HTMLButtonElement>('.ind-eye')!;
      eye.title = t(config.hidden ? 'indicators.show' : 'indicators.hide');
      eye.addEventListener('click', () => manager.update(config.id, { hidden: !config.hidden }));
      const bell = row.querySelector<HTMLButtonElement>('.ind-alert');
      if (bell) {
        bell.title = t('indicators.addAlert');
        bell.addEventListener('click', () => opts.onAlert(config));
      }
      const gear = row.querySelector<HTMLButtonElement>('.ind-settings')!;
      gear.title = t('indicators.settings');
      gear.addEventListener('click', () => openSettings(config.id));
      const remove = row.querySelector<HTMLButtonElement>('.ind-remove')!;
      remove.title = t('indicators.remove');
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

  /**
   * Puts the rows in place: under the main legend, and at the top of each indicator pane, from
   * the pane heights the chart keeps (not from measuring the page, which can lag a frame behind
   * while the chart lays its panes out).
   */
  function layout(): void {
    mainRows.style.top = `${legend.offsetTop + legend.offsetHeight + 4}px`;
    const chartTop = chart.getBoundingClientRect().top - host.getBoundingClientRect().top;
    for (const config of manager.list) {
      const box = paneRows.get(config.id);
      const top = manager.paneTop(config.id);
      if (box && top !== null) box.style.top = `${chartTop + top + 4}px`;
    }
  }

  function showValues(time?: number): void {
    shownTime = time;
    const values = manager.valuesAt(time);
    for (const config of manager.list) {
      const r = rows.get(config.id);
      if (!r) continue;
      const v = values.get(config.id) ?? [];
      const spans: HTMLElement[] = [];
      // Previous highs and lows: each value with its name, in its period's color. The volume
      // profile: its POC, VAH and VAL (of the bars on screen, whatever the crosshair is on); the
      // session profile: those of the session under the crosshair.
      if (config.kind === 'levels' || config.kind === 'vp' || config.kind === 'svp') {
        const list =
          config.kind === 'vp'
            ? manager.profileValues(config.id)
            : config.kind === 'svp'
              ? manager.sessionProfileValues(config.id, time)
              : manager.levelValuesAt(config.id, time);
        for (const l of list) {
          const span = document.createElement('span');
          span.style.color = l.color;
          span.textContent = `${l.name} ${manager.format(config, l.value)}`;
          spans.push(span);
        }
      }
      v.forEach((x, k) => {
        const line = config.kind === 'ma' ? config.lines?.[k] : undefined;
        if (config.kind === 'ma' && !line?.on) return;
        // Supertrend: only the line of the trend at that bar (the other is empty there).
        if (config.kind === 'supertrend' && x === null && v.some((y) => y !== null)) return;
        const span = document.createElement('span');
        span.style.color = line?.color ?? lineColor(config, k, x);
        const value = x === null ? '–' : manager.format(config, x);
        // Moving Averages has several lines: each value says which one it is.
        span.textContent = line ? `${maLineName(line)} ${value}` : value;
        spans.push(span);
      });
      r.values.replaceChildren(...spans);
    }
  }

  /** The color a value shows in: its line's, or a MACD histogram bar's (green or red by its side of zero). */
  function lineColor(config: IndicatorConfig, k: number, value: number | null): string {
    if (config.kind === 'macd' && k === 0) return value === null ? config.color : macdBarColor(value, null);
    if ((config.kind === 'macd' && k === 2) || ((config.kind === 'stoch' || config.kind === 'supertrend') && k === 1)) return config.color2 ?? config.color;
    return config.color;
  }

  manager.onChange(render);
  manager.onProfiles(() => showValues(shownTime));
  // The chart lays its panes out a frame later: place the rows again then, and whenever the
  // bars change (a new symbol can change the price scale's width and the panes with it).
  manager.onChange(() => requestAnimationFrame(layout));
  new ResizeObserver(() => layout()).observe(chart);
  // Dragging the border between panes changes their sizes without resizing the chart: while a
  // button is held on the chart, the rows are placed again every frame (the chart moves its
  // panes in its own frame, so one look per mouse move would trail behind).
  let holding = false;
  const follow = () => {
    layout();
    if (settingsFor) placeSettings();
    if (holding) requestAnimationFrame(follow);
  };
  chart.addEventListener('pointerdown', () => {
    if (holding || manager.list.every((c) => INDICATORS[c.kind].pane !== 'own')) return;
    holding = true;
    requestAnimationFrame(follow);
  });
  window.addEventListener('pointerup', () => (holding = false));
  window.addEventListener('pointerup', () => requestAnimationFrame(layout));

  // --- settings panel -------------------------------------------------------------------
  const panel = document.createElement('div');
  panel.className = 'indicator-settings hidden';
  panel.addEventListener('mousedown', (e) => e.stopPropagation());
  host.append(panel);
  let settingsFor: string | null = null;
  /** On a touch screen: a layer under the panel, so a tap on the chart only closes it (pressLayer.ts). */
  let shade: PressLayer | null = null;

  function closeSettings(): void {
    settingsFor = null;
    panel.classList.add('hidden');
    shade?.remove();
    shade = null;
  }

  function placeSettings(): void {
    const r = settingsFor ? rows.get(settingsFor) : undefined;
    if (!r) return closeSettings();
    const hostRect = host.getBoundingClientRect();
    const rowRect = r.row.getBoundingClientRect();
    panel.style.left = `${rowRect.left - hostRect.left}px`;
    // Under the row, or above it when there's no room below (RSI's pane is at the bottom).
    const height = panel.offsetHeight;
    const below = rowRect.bottom - hostRect.top + 6;
    const above = rowRect.top - hostRect.top - 6 - height;
    panel.style.top = `${below + height > hostRect.height - 8 && above >= 8 ? above : Math.max(8, Math.min(below, hostRect.height - height - 8))}px`;
  }

  function openSettings(id: string): void {
    const config = manager.list.find((c) => c.id === id);
    if (!config) return;
    if (settingsFor === id) return closeSettings();
    settingsFor = id;
    if (!shade && outsideTapOnlyCloses()) {
      shade = pressLayer('indicator-settings-shade', closeSettings);
      panel.before(shade.el);
    }
    const info = INDICATORS[config.kind];
    panel.replaceChildren();

    const title = document.createElement('div');
    title.className = 'indicator-settings-title';
    title.textContent = info.name;
    panel.append(title);

    // Titled cards of rows, as in Settings: `field` adds a row to the last card made.
    let card: HTMLElement = panel;
    const section = (name: string) => {
      const [head, body] = cardOf(name);
      panel.append(head, body);
      card = body;
    };
    const field = (label: string, control: HTMLElement) => card.append(fieldRow(label, control));
    const current = () => manager.list.find((c) => c.id === id)!;
    const set = (patch: Partial<IndicatorConfig>) => manager.update(id, patch);

    // The settings in the order the indicator lists them (MACD: fast, slow, source, signal).
    if (info.fields.length) section(t('indicators.cardInputs'));
    for (const f of info.fields) {
      if (f === 'source') {
        const select = document.createElement('select');
        for (const x of SOURCES) select.append(new Option(x, x));
        select.value = config.source;
        select.addEventListener('change', () => set({ source: select.value as Source }));
        field(t('indicators.source'), select);
        enhanceSelect(select);
      } else if (f === 'mult') {
        const input = numberInput(config.mult, 0.1, 10, 0.1);
        input.addEventListener('change', () => {
          const m = Number(input.value);
          if (m > 0 && m <= 10) set({ mult: m });
          else input.value = String(current().mult);
        });
        field(info.labels?.mult ?? t('indicators.stdDev'), input);
      } else {
        // Lengths and the other whole numbers: from 1 to 500, or their own range (percentages).
        const value = (c: IndicatorConfig) => (f === 'length' ? c.length : (c[f] ?? NUMBER_DEFAULTS[f]));
        const [min, max] = (f !== 'length' && NUMBER_RANGES[f]) || [1, 500];
        const input = numberInput(value(config), min, max, 1);
        input.addEventListener('change', () => {
          const n = Math.round(Number(input.value));
          if (n >= min && n <= max) set({ [f]: n });
          else input.value = String(value(current()));
        });
        field(info.labels?.[f] ?? t('indicators.length'), input);
      }
    }
    // Last: the built-in defaults back (settings are remembered per kind, so this is the way back).
    const resetButton = () => {
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'indicator-reset';
      reset.textContent = t('indicators.resetDefaults');
      reset.addEventListener('click', () => {
        manager.resetToDefaults(id);
        settingsFor = null;
        openSettings(id);
      });
      return reset;
    };
    if (config.kind === 'sessions' || config.kind === 'killzones') {
      panel.classList.add('wide');
      panel.append(sessionsEditor(id), resetButton());
      panel.classList.remove('hidden');
      placeSettings();
      return;
    }
    panel.classList.remove('wide');
    // The periods first: they are what this one is about.
    if (config.kind === 'levels') panel.append(levelsEditor(id));
    section(t('indicators.cardStyle'));
    if (config.kind !== 'ma' && config.kind !== 'levels') {
      // Two lines (MACD and its signal, %K and %D): a color each.
      const names =
        config.kind === 'macd'
          ? [t('indicators.macdColor'), t('indicators.signalColor')]
          : config.kind === 'stoch'
            ? [t('indicators.kColor'), t('indicators.dColor')]
            : config.kind === 'supertrend'
              ? [t('indicators.uptrendColor'), t('indicators.downtrendColor')]
              : config.kind === 'vp' || config.kind === 'svp'
                ? [t('indicators.upVolume'), t('indicators.downVolume'), t('indicators.pocColor')]
                : [t('indicators.color')];
      const keys = ['color', 'color2', 'color3'] as const;
      names.forEach((name, k) => {
        const color = document.createElement('input');
        color.type = 'color';
        color.value = config[keys[k]] ?? config.color;
        color.addEventListener('input', () => set({ [keys[k]]: color.value }));
        field(name, color);
      });
    }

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
    field(t(config.kind === 'vp' || config.kind === 'svp' ? 'indicators.pocWidth' : 'indicators.lineWidth'), widths);

    if (config.kind === 'ma') panel.append(maLinesEditor(id));
    if (config.kind === 'levels') levelsOptions(id, card);
    // The session profile: which sessions, their hours and time zone (no colors or names).
    if (config.kind === 'svp') panel.append(sessionsEditor(id, true));
    panel.append(resetButton());

    panel.classList.remove('hidden');
    placeSettings();
  }

  /**
   * Sessions and ICT Killzones: the time zone the hours are in, where the names go, and a row
   * per session (on/off, name, start, end, line color, fill color, fill opacity). `hoursOnly`
   * (Session Volume Profile): the time zone and each session's on/off, name, start and end.
   */
  function sessionsEditor(id: string, hoursOnly = false): HTMLElement {
    const outer = document.createElement('div');
    outer.className = 'sessions-editor' + (hoursOnly ? ' hours-only' : '');
    const config = () => manager.list.find((c) => c.id === id)!;
    const set = (patch: Partial<IndicatorConfig>) => manager.update(id, patch);
    const list = (): SessionDef[] => (config().sessions ?? []).map((x) => ({ ...x }));
    const refresh = () => outer.replaceWith(sessionsEditor(id, hoursOnly));
    const killzones = config().kind === 'killzones';
    const [head, box] = cardOf(t(killzones ? 'indicators.cardKillzones' : 'indicators.cardSessions'));
    outer.append(head, box);
    const row = (label: string, ...controls: HTMLElement[]) => {
      const r = fieldRow(label, ...controls);
      box.append(r);
      return r;
    };
    const select = <T extends string>(options: readonly [T, string][], value: T, onChange: (v: T) => void) => {
      const el = document.createElement('select');
      for (const [v, label] of options) el.append(new Option(label, v));
      el.value = value;
      el.addEventListener('change', () => onChange(el.value as T));
      return el;
    };
    const enhanceIn = (r: HTMLElement) => r.querySelectorAll('select').forEach((x) => enhanceSelect(x));

    // Time zone: changing it turns the hours into the new zone, keeping the sessions' real hours.
    const zone = config().zone ?? 'America/New_York';
    enhanceIn(
      row(
        t('indicators.timeZone'),
        select(
          sessionZones().map((z) => [z.id, z.label] as [string, string]),
          zone,
          (next) => {
            const from = config().zone ?? 'America/New_York';
            set({ zone: next, sessions: list().map((x) => ({ ...x, start: convertTime(x.start, from, next), end: convertTime(x.end, from, next) })) });
            refresh();
          },
        ),
      ),
    );

    const names = switchInput(config().showNames !== false);
    names.addEventListener('change', () => set({ showNames: names.checked }));
    const place = select<SessionLabelPlace>(
      [
        ['above', t('indicators.above')],
        ['top', t('indicators.insideTop')],
        ['bottom', t('indicators.insideBottom')],
        ['below', t('indicators.below')],
      ],
      config().namePlace ?? 'above',
      (v) => set({ namePlace: v }),
    );
    const align = select<SessionLabelAlign>(
      [
        ['left', t('indicators.left')],
        ['center', t('indicators.center')],
        ['right', t('indicators.right')],
      ],
      config().nameAlign ?? 'left',
      (v) => set({ nameAlign: v }),
    );
    const size = select(
      ['10', '11', '12', '13', '14', '16'].map((v) => [v, `${v}px`] as [string, string]),
      String(config().nameSize ?? 11),
      (v) => set({ nameSize: Number(v) }),
    );
    if (!hoursOnly) enhanceIn(row(t('indicators.names'), names, place, align, size));

    const tableHead = document.createElement('div');
    tableHead.className = 'session-row session-head';
    tableHead.innerHTML = `<span></span><span>${t(killzones ? 'indicators.killzone' : 'indicators.session')}</span><span>${t('indicators.start')}</span><span>${t('indicators.end')}</span>${hoursOnly ? '' : `<span>${t('indicators.lines')}</span><span>${t('indicators.fill')}</span><span>${t('indicators.opacity')}</span>`}`;
    box.append(tableHead);

    const sessionRow = (s: SessionDef, k: number) => {
      const r = document.createElement('div');
      r.className = 'session-row' + (s.on ? '' : ' off');
      const update = (patch: Partial<SessionDef>) => {
        const next = list();
        next[k] = { ...next[k], ...patch };
        set({ sessions: next });
      };
      const on = switchInput(s.on);
      on.setAttribute('aria-label', s.name);
      on.addEventListener('change', () => {
        update({ on: on.checked });
        r.classList.toggle('off', !on.checked);
      });
      const name = document.createElement('input');
      name.type = 'text';
      name.value = s.name;
      name.addEventListener('change', () => update({ name: name.value.trim() || s.name }));
      // 24-hour "HH:MM" as plain text: a time field would show AM/PM on some computers.
      const time = (value: string, key: 'start' | 'end') => {
        const field = document.createElement('input');
        field.type = 'text';
        field.className = 'session-time';
        field.inputMode = 'numeric';
        field.maxLength = 5;
        field.placeholder = 'HH:MM';
        field.value = value;
        field.addEventListener('change', () => {
          const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(field.value.trim());
          if (m && Number(m[1]) < 24 && Number(m[2]) < 60) {
            field.value = `${m[1].padStart(2, '0')}:${m[2]}`;
            update({ [key]: field.value });
          } else field.value = list()[k][key];
        });
        return field;
      };
      const color = (value: string, key: 'border' | 'fill', title: string) => {
        const c = document.createElement('input');
        c.type = 'color';
        c.value = value;
        c.title = title;
        c.addEventListener('input', () => update({ [key]: c.value }));
        return c;
      };
      const opacity = numberInput(s.opacity, 0, 100, 5);
      opacity.title = t('indicators.fillOpacity');
      opacity.addEventListener('change', () => {
        const v = Math.round(Number(opacity.value));
        if (v >= 0 && v <= 100) update({ opacity: v });
        else opacity.value = String(list()[k].opacity);
      });
      r.append(on, name, time(s.start, 'start'), time(s.end, 'end'));
      if (!hoursOnly) r.append(color(s.border, 'border', t('indicators.topBottomLines')), color(s.fill, 'fill', t('indicators.fill')), opacity);
      return r;
    };

    list().forEach((s, k) => box.append(sessionRow(s, k)));
    return outer;
  }

  /**
   * Previous Day/Week/Month High & Low: each period turned on or off, with its color.
   */
  function levelsEditor(id: string): HTMLElement {
    const outer = document.createElement('div');
    outer.className = 'levels-editor';
    const [head, box] = cardOf(t('indicators.cardPeriods'));
    outer.append(head, box);
    const config = () => manager.list.find((c) => c.id === id)!;
    const set = (patch: Partial<IndicatorConfig>) => manager.update(id, patch);
    const list = (): LevelDef[] => (config().levels ?? []).map((l) => ({ ...l }));
    const check = (checked: boolean, onChange: (on: boolean) => void) => {
      const c = switchInput(checked);
      c.addEventListener('change', () => onChange(c.checked));
      return c;
    };

    list().forEach((l, k) => {
      const r = document.createElement('div');
      r.className = 'level-row' + (l.on ? '' : ' off');
      r.dataset.period = l.period;
      const update = (patch: Partial<LevelDef>) => {
        const next = list();
        next[k] = { ...next[k], ...patch };
        set({ levels: next });
      };
      const on = check(l.on, (v) => {
        update({ on: v });
        r.classList.toggle('off', !v);
      });
      const name = document.createElement('span');
      name.className = 'level-name';
      const names = PERIOD_NAMES[l.period];
      name.textContent = `${names.name}`;
      const short = document.createElement('span');
      short.className = 'level-short';
      short.textContent = `${names.high} · ${names.low}`;
      const color = document.createElement('input');
      color.type = 'color';
      color.value = l.color;
      color.title = t('indicators.color');
      color.addEventListener('input', () => update({ color: color.value }));
      on.setAttribute('aria-label', names.name);
      r.append(on, name, short, color);
      box.append(r);
    });

    return outer;
  }

  /** Previous highs and lows, after the line width: line style, names, past periods. */
  function levelsOptions(id: string, box: HTMLElement): void {
    const config = () => manager.list.find((c) => c.id === id)!;
    const set = (patch: Partial<IndicatorConfig>) => manager.update(id, patch);
    const row = (label: string, control: HTMLElement) => {
      const r = fieldRow(label, control);
      box.append(r);
      return r;
    };
    const check = (checked: boolean, onChange: (on: boolean) => void) => {
      const c = switchInput(checked);
      c.addEventListener('change', () => onChange(c.checked));
      return c;
    };

    const style = document.createElement('select');
    for (const [v, label] of [
      ['solid', t('indicators.solid')],
      ['dashed', t('indicators.dashed')],
      ['dotted', t('indicators.dotted')],
    ] as const)
      style.append(new Option(label, v));
    style.value = config().lineStyle ?? 'dashed';
    style.addEventListener('change', () => set({ lineStyle: style.value as LevelLineStyle }));
    row(t('indicators.lineStyle'), style);
    enhanceSelect(style);

    row(t('indicators.names'), check(config().showNames !== false, (v) => set({ showNames: v })));
    const past = row(t('indicators.pastPeriods'), check(!!config().history, (v) => set({ history: v })));
    past.title = t('indicators.pastPeriodsTip');
  }

  /**
   * Moving Averages' lines: each one turned on or off with its box, MA or EMA, its length and
   * color; lines can be added and taken out.
   */
  function maLinesEditor(id: string): HTMLElement {
    const outer = document.createElement('div');
    outer.className = 'ma-lines';
    const [head, box] = cardOf(t('indicators.cardLines'));
    outer.append(head, box);
    const lines = (): MaLine[] => (manager.list.find((c) => c.id === id)?.lines ?? []).map((l) => ({ ...l }));
    const save = (next: MaLine[]) => manager.update(id, { lines: next });
    const refresh = () => outer.replaceWith(maLinesEditor(id));

    lines().forEach((line, k) => {
      const row = document.createElement('div');
      row.className = 'ma-line' + (line.on ? '' : ' off');

      const on = switchInput(line.on);
      on.title = t(line.on ? 'indicators.hideLine' : 'indicators.showLine');
      on.addEventListener('change', () => {
        const next = lines();
        next[k].on = on.checked;
        save(next);
        row.classList.toggle('off', !on.checked);
      });

      const type = document.createElement('button');
      type.type = 'button';
      type.className = 'ma-type';
      type.textContent = line.type === 'ema' ? 'EMA' : 'MA';
      type.title = t('indicators.switchMa');
      type.addEventListener('click', () => {
        const next = lines();
        next[k].type = next[k].type === 'ema' ? 'sma' : 'ema';
        type.textContent = next[k].type === 'ema' ? 'EMA' : 'MA';
        save(next);
      });

      const length = numberInput(line.length, 1, 500, 1);
      length.title = t('indicators.length');
      length.addEventListener('change', () => {
        const n = Math.round(Number(length.value));
        const next = lines();
        if (n >= 1 && n <= 500) {
          next[k].length = n;
          save(next);
        } else length.value = String(next[k].length);
      });

      const color = document.createElement('input');
      color.type = 'color';
      color.value = line.color;
      color.title = t('indicators.color');
      color.addEventListener('input', () => {
        const next = lines();
        next[k].color = color.value;
        save(next);
      });

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'ma-remove';
      remove.innerHTML = ICONS.close;
      remove.title = t('indicators.removeLine');
      remove.disabled = lines().length <= 1;
      remove.addEventListener('click', () => {
        save(lines().filter((_, i) => i !== k));
        refresh();
      });

      row.append(on, type, length, color, remove);
      box.append(row);
    });

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'ma-add';
    add.textContent = t('indicators.addLine');
    add.addEventListener('click', () => {
      const current = lines();
      const used = new Set(current.map((l) => l.color.toLowerCase()));
      const lengths = [20, 50, 100, 200, 9, 10, 21, 30, 55, 89, 144];
      const length = lengths.find((n) => !current.some((l) => l.type === 'sma' && l.length === n)) ?? 20;
      const color = INDICATOR_COLORS.find((c) => !used.has(c)) ?? INDICATOR_COLORS[0];
      save([...current, { type: 'sma', length, color, on: true }]);
      refresh();
    });
    const addRow = document.createElement('div');
    addRow.className = 'ma-add-row';
    addRow.append(add);
    box.append(addRow);
    return outer;
  }

  // --- closing ----------------------------------------------------------------------------
  document.addEventListener('pointerdown', (e) => {
    const t = e.target as Node;
    // The select's own list is outside the panel, in the page.
    if (settingsFor && !panel.contains(t) && !(t as Element).closest?.('.select-menu, .indicator-row, .press-layer')) {
      closeSettings();
      // The phone shell's header and tab bar lie outside the chart's layer: the tap ends here too.
      if (outsideTapOnlyCloses()) shieldRestOfPress();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeSettings();
  });

  render();
  requestAnimationFrame(layout);
  // The rows sit under the main legend: when it changes height (its text comes in after the
  // bars, or the font arrives), they move with it.
  new ResizeObserver(() => layout()).observe(legend);

  return {
    showValues: (time?: number) => {
      showValues(time);
      layout();
    },
    openSettings,
    closeSettings,
  };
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

/** A card's title and the card (a `.settings-group`, as in Settings), for the settings panel. */
function cardOf(title: string): [HTMLElement, HTMLElement] {
  const head = document.createElement('h3');
  head.textContent = title;
  const body = document.createElement('div');
  body.className = 'settings-group';
  return [head, body];
}

/** A row of a card: its name on the left, its controls on the right. */
function fieldRow(label: string, ...controls: HTMLElement[]): HTMLElement {
  const row = document.createElement('div');
  row.className = 'setting indicator-field';
  const text = document.createElement('span');
  text.className = 'setting-label';
  text.textContent = label;
  const right = document.createElement('span');
  right.className = 'setting-control';
  right.append(...controls);
  row.append(text, right);
  return row;
}

/** An on/off switch (a check box drawn as one, see input.switch in style.css). */
function switchInput(checked: boolean): HTMLInputElement {
  const c = document.createElement('input');
  c.type = 'checkbox';
  c.className = 'switch';
  c.setAttribute('role', 'switch');
  c.checked = checked;
  return c;
}
