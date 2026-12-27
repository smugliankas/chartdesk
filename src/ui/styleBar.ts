import { TOOL_STYLE_ID, type DrawingManager } from '../drawings/DrawingManager';
import { readable, withAlpha } from '../chart/appearance';
import { enhanceSelect } from './selectMenu';
import {
  DEFAULT_FONT_SIZE,
  DEFAULT_LABEL_POS,
  DEFAULT_LABEL_SIZE,
  DEFAULT_LOSS_COLOR,
  DEFAULT_PROFIT_COLOR,
  DEFAULT_WIDTH,
  FIB_EXT_LEVELS,
  FIB_LEVELS,
  fibChoices,
  fibLevelsOf,
  hasLevels,
  hasTrendLineOption,
  fibShowsTrendLine,
  FIB_CHANNEL_LEVELS,
  FIB_TIME_LEVELS,
  FIB_TIME_EXT_LEVELS,
  PITCHFORK_LEVELS,
  PITCHFORK_VARIANTS,
  type PitchforkVariant,
  FONT_SIZES,
  hasInfoOption,
  HIGHLIGHTER_WIDTH,
  HIGHLIGHTER_WIDTHS,
  isProfile,
  VWAP_BANDS,
  LABEL_POSITIONS,
  LINE_STYLES,
  LINE_WIDTHS,
  PALETTE,
  PROFILE_DEFAULTS,
  PROFILE_RANGES,
  styleSupport,
  type Drawing,
  type DrawingStyle,
  type LabelPos,
  type LineStyle,
} from '../drawings/model';
import { shownOn } from '../drawings/model';
import { TF_LABELS, TIMEFRAMES, type Timeframe } from '../types';
import { menuJustClosedBy, showContextMenu, type MenuEntry } from './contextMenu';
import { ICONS } from './tools';
import { t } from '../i18n';

const lineIcon = (width: number, dash = '') =>
  `<svg viewBox="0 0 24 24" width="20" height="20"><line x1="3" y1="12" x2="21" y2="12" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" ${dash ? `stroke-dasharray="${dash}"` : ''}/></svg>`;

const STYLE_ICONS: Record<LineStyle, string> = {
  solid: lineIcon(2),
  dashed: lineIcon(2, '5 3'),
  dotted: lineIcon(2, '0.1 4'),
};

const STYLE_NAMES: Record<LineStyle, string> = { solid: t('drawings.solid'), dashed: t('drawings.dashed'), dotted: t('drawings.dotted') };

const LEVELS_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 6h16M4 12h10M4 18h16"/><path d="M17 10l2 2-2 2"/></svg>';

const LABEL_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19h18"/><path d="M7 15l5-11 5 11M8.8 11h6.4"/></svg>';

const MID_LINE_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="4" y="5" width="16" height="14" rx="1"/><path d="M7 12h2M11 12h2M15 12h2"/></svg>';

const INFO_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19h16M4 19L18 7"/><path d="M11 19a7 7 0 00-2-4.9"/></svg>';

const ARROW_END_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18l6-7 4 4 7-8"/><path d="M15.5 6.8 20 7l-.2 4.5"/></svg>';

const BANDS_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 13c4-1 5-5 9-5s5 3 9 1"/><path d="M3 8c4-1 5-5 9-5s5 3 9 1M3 18c4-1 5-5 9-5s5 3 9 1" stroke-dasharray="1.6 2.4"/></svg>';

const TEMPLATE_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 4h10a1 1 0 011 1v15l-6-4-6 4V5a1 1 0 011-1z"/></svg>';

const LABEL_POS_NAMES: Record<LabelPos, string> = {
  'top-left': t('drawings.posTopLeft'),
  'top-center': t('drawings.posTopCenter'),
  'top-right': t('drawings.posTopRight'),
  'middle-left': t('drawings.posMiddleLeft'),
  'middle-center': t('drawings.posMiddleCenter'),
  'middle-right': t('drawings.posMiddleRight'),
  'bottom-left': t('drawings.posBottomLeft'),
  'bottom-center': t('drawings.posBottomCenter'),
  'bottom-right': t('drawings.posBottomRight'),
};

/** The same places inside a box (rectangle). */
const BOX_POS_NAMES: Record<LabelPos, string> = {
  'top-left': t('drawings.boxTopLeft'),
  'top-center': t('drawings.boxTopCenter'),
  'top-right': t('drawings.boxTopRight'),
  'middle-left': t('drawings.boxMiddleLeft'),
  'middle-center': t('drawings.boxMiddleCenter'),
  'middle-right': t('drawings.boxMiddleRight'),
  'bottom-left': t('drawings.boxBottomLeft'),
  'bottom-center': t('drawings.boxBottomCenter'),
  'bottom-right': t('drawings.boxBottomRight'),
};

const LABEL_SIZES: readonly number[] = [10, 11, 12, 13, 14, 16, 18, 20, 24];

const TIMEFRAMES_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/></svg>';

/** Which color the palette is currently picking. */
type ColorTarget = 'color' | 'fillColor' | 'profitColor' | 'lossColor' | 'upColor' | 'downColor';

export interface LineAlertHooks {
  /** Whether alerts can be set on this kind of drawing. */
  supports: (d: Drawing) => boolean;
  /** Whether this drawing already has an active alert. */
  has: (drawingId: string) => boolean;
  /** Adds or removes the alert on this drawing. */
  toggle: (d: Drawing) => void;
}

/**
 * Floating bar shown above the chart while a drawing is selected. It shows only the
 * controls that apply: color, line width and style, font size, target/stop colors for
 * positions, levels for Fibonacci, an alert toggle for lines, and delete.
 * Returns a function that refreshes it; call it whenever the drawings change.
 */
export interface StyleBarOptions {
  /**
   * The phone's ⋯ (mobile.css shows a short bar there): the drawing's own menu, with `first` at
   * its top (the bar's other settings), at a point of the page.
   */
  drawingMenu?: (d: Drawing, clientX: number, clientY: number, first: MenuEntry[]) => void;
}

/** The phone's width button: three lines, thin to thick. */
const WIDTHS_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-linecap="round"><path d="M4 6h16" stroke-width="1"/><path d="M4 12h16" stroke-width="2"/><path d="M4 18.5h16" stroke-width="3.2"/></svg>';
/** The phone's line style button: solid, dashed and dotted rows. */
const STYLES_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h16"/><path d="M4 12h16" stroke-dasharray="4 3"/><path d="M4 18h16" stroke-dasharray="0.1 3.4"/></svg>';

const DOTS_ICON =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';

export function createStyleBar(host: HTMLElement, drawings: DrawingManager, alerts?: LineAlertHooks, options: StyleBarOptions = {}): () => void {
  const bar = document.createElement('div');
  bar.id = 'styleBar';
  bar.className = 'hidden';
  host.append(bar);

  const group = () => {
    const g = document.createElement('div');
    g.className = 'sb-group';
    bar.append(g);
    return g;
  };
  const button = (parent: HTMLElement, html: string, title: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.className = 'sb-button';
    b.innerHTML = html;
    b.title = title;
    b.addEventListener('click', onClick);
    parent.append(b);
    return b;
  };
  const swatchButton = (parent: HTMLElement, title: string, target: ColorTarget) => {
    const b = button(parent, '<span class="swatch"></span>', title, () => openPalette(b, target));
    return { button: b, swatch: b.querySelector<HTMLSpanElement>('.swatch')! };
  };

  // --- shared color palette ----------------------------------------------------
  const palette = document.createElement('div');
  palette.className = 'palette hidden';
  bar.append(palette);
  let paletteTarget: ColorTarget = 'color';

  // (A box whose inside still follows its border keeps that inside: DrawingManager sees to it.)
  const setColor = (color: string, live = false) => drawings.setStyle({ [paletteTarget]: color } as DrawingStyle, live);

  /** The first selected drawing that has this kind of setting: its value is the one shown. */
  const withSupport = (key: keyof ReturnType<typeof styleSupport>): Drawing | null =>
    drawings.styleTargets.find((t) => styleSupport(t.type)[key]) ?? null;

  for (const c of PALETTE) {
    const s = document.createElement('button');
    s.className = 'palette-swatch';
    s.style.background = c;
    s.setAttribute('aria-label', c);
    s.addEventListener('click', () => {
      setColor(c);
      palette.classList.add('hidden');
    });
    palette.append(s);
  }
  const custom = document.createElement('label');
  custom.className = 'palette-custom';
  custom.textContent = t('drawings.custom');
  const picker = document.createElement('input');
  picker.type = 'color';
  picker.addEventListener('input', () => setColor(picker.value, true));
  picker.addEventListener('change', () => setColor(picker.value));
  custom.append(picker);
  palette.append(custom);

  const currentColor = (target: ColorTarget): string => {
    const kind = target === 'color' ? 'color' : target === 'fillColor' ? 'fill' : target === 'upColor' || target === 'downColor' ? 'profile' : 'zones';
    const d = withSupport(kind) ?? drawings.styleTarget;
    if (!d) return '#000000';
    if (target === 'color') return d.color;
    if (target === 'upColor' || target === 'downColor') {
      return isProfile(d) ? (d[target] ?? PROFILE_DEFAULTS[target]) : d.color;
    }
    if (target === 'fillColor') return fillOf(d) ?? d.color;
    if (d.type !== 'long' && d.type !== 'short') return d.color;
    return target === 'profitColor' ? (d.profitColor ?? DEFAULT_PROFIT_COLOR) : (d.lossColor ?? DEFAULT_LOSS_COLOR);
  };

  function openPalette(anchor: HTMLElement, target: ColorTarget): void {
    const wasOpenHere = !palette.classList.contains('hidden') && paletteTarget === target;
    closePopovers();
    if (wasOpenHere) return;
    paletteTarget = target;
    const color = currentColor(target);
    if (/^#[0-9a-f]{6}$/i.test(color)) picker.value = color;
    palette.style.left = `${anchor.offsetLeft + anchor.parentElement!.offsetLeft}px`;
    palette.classList.remove('hidden');
  }

  // --- color --------------------------------------------------------------
  const colorGroup = group();
  colorGroup.classList.add('sb-keep');
  const lineColor = swatchButton(colorGroup, t('drawings.color'), 'color');
  const fillColor = swatchButton(colorGroup, t('drawings.fillColor'), 'fillColor');
  fillColor.swatch.classList.add('fill');

  // --- position zones ---------------------------------------------------------
  const zoneGroup = group();
  zoneGroup.classList.add('sb-keep');
  const profitColor = swatchButton(zoneGroup, t('drawings.profitColor'), 'profitColor');
  const lossColor = swatchButton(zoneGroup, t('drawings.lossColor'), 'lossColor');

  // --- volume profile: up and down colors, and its settings ------------------------
  const profileGroup = group();
  const upColor = swatchButton(profileGroup, t('drawings.upVolume'), 'upColor');
  const downColor = swatchButton(profileGroup, t('drawings.downVolume'), 'downColor');
  const profileButton = button(profileGroup, ICONS.settings, t('drawings.profileSettings'), () => {
    const open = !profileMenu.classList.contains('hidden');
    closePopovers();
    if (!open) {
      profileMenu.style.left = `${profileGroup.offsetLeft}px`;
      profileMenu.classList.remove('hidden');
    }
    syncMenuButtons();
  });
  const profileMenu = document.createElement('div');
  profileMenu.className = 'levels-menu profile-menu hidden';
  bar.append(profileMenu);
  const PROFILE_FIELDS = [
    { key: 'rows', label: t('drawings.rows') },
    { key: 'valueArea', label: t('drawings.valueArea') },
    { key: 'widthPct', label: t('drawings.widthPct') },
  ] as const;
  const profileInputs = new Map<(typeof PROFILE_FIELDS)[number]['key'], HTMLInputElement>();
  for (const { key, label: text } of PROFILE_FIELDS) {
    const row = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'number';
    const [min, max] = PROFILE_RANGES[key];
    input.min = String(min);
    input.max = String(max);
    input.step = '1';
    input.name = key;
    // Shown as it changes (arrows, typing); one undo step when the box is left or Enter pressed.
    const apply = (live: boolean) => {
      const v = Number(input.value);
      if (input.value === '' || !Number.isFinite(v)) return;
      const clamped = Math.min(max, Math.max(min, key === 'rows' ? Math.round(v) : v));
      if (!live) input.value = String(clamped);
      drawings.setStyle({ [key]: clamped }, live);
    };
    input.addEventListener('input', () => apply(true));
    input.addEventListener('change', () => apply(false));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        apply(false);
        closePopovers();
      }
    });
    row.append(text, input);
    profileMenu.append(row);
    profileInputs.set(key, input);
  }

  // --- line width & style ---------------------------------------------------
  const widthGroup = group();
  const widthButtons = new Map<number, HTMLButtonElement>();
  for (const w of LINE_WIDTHS) {
    widthButtons.set(w, button(widthGroup, lineIcon(w), `${w}px`, () => drawings.setStyle({ width: w })));
  }

  // A highlighter's broad widths, in place of the line widths and styles.
  const thickGroup = group();
  thickGroup.classList.add('sb-keep');
  const thickButtons = new Map<number, HTMLButtonElement>();
  for (const w of HIGHLIGHTER_WIDTHS) {
    thickButtons.set(w, button(thickGroup, lineIcon(Math.round(w / 2.5)), `${w}px`, () => drawings.setStyle({ width: w })));
  }

  const lineStyleGroup = group();
  const styleButtons = new Map<LineStyle, HTMLButtonElement>();
  for (const s of LINE_STYLES) {
    styleButtons.set(s, button(lineStyleGroup, STYLE_ICONS[s], STYLE_NAMES[s], () => drawings.setStyle({ lineStyle: s })));
  }

  // --- rectangle: the middle line ----------------------------------------------------
  const midGroup = group();
  const midButton = button(midGroup, MID_LINE_ICON, t('drawings.middleLine'), () => {
    const rects = drawings.styleTargets.filter((t) => t.type === 'rect');
    drawings.setStyle({ midLine: !rects.every((t) => t.type === 'rect' && t.midLine) });
  });

  // --- lines: their figures (info line); a path: its arrowhead ----------------------------
  const infoGroup = group();
  const infoButton = button(infoGroup, INFO_ICON, t('drawings.infoLine'), () => {
    const lines = drawings.styleTargets.filter((x) => hasInfoOption(x.type));
    drawings.setStyle({ info: !lines.every((x) => 'info' in x && x.info) });
  });
  const arrowEndGroup = group();
  const arrowEndButton = button(arrowEndGroup, ARROW_END_ICON, t('drawings.arrowEnd'), () => {
    const paths = drawings.styleTargets.filter((x) => x.type === 'path');
    drawings.setStyle({ arrowEnd: !paths.every((x) => x.type === 'path' && x.arrowEnd !== false) });
  });

  // --- anchored VWAP: its bands --------------------------------------------------------
  const bandsGroup = group();
  const bandsButton = button(bandsGroup, BANDS_ICON, t('drawings.vwapBands'), () => {
    const open = !bandsMenu.classList.contains('hidden');
    closePopovers();
    if (!open) {
      bandsMenu.style.left = `${bandsGroup.offsetLeft}px`;
      bandsMenu.classList.remove('hidden');
    }
    syncMenuButtons();
  });
  const bandsMenu = document.createElement('div');
  bandsMenu.className = 'levels-menu bands-menu hidden';
  bar.append(bandsMenu);
  const bandsTitle = document.createElement('div');
  bandsTitle.className = 'tf-title';
  bandsTitle.textContent = t('drawings.vwapBands');
  bandsMenu.append(bandsTitle);
  const bandChecks = new Map<number, HTMLInputElement>();
  for (const k of VWAP_BANDS) {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.name = `band${k}`;
    box.addEventListener('change', () => {
      const d = drawings.styleTarget;
      if (!d || d.type !== 'avwap') return;
      const set = new Set(d.bands ?? []);
      if (box.checked) set.add(k);
      else set.delete(k);
      drawings.setStyle({ bands: [...set] });
    });
    label.append(box, t('drawings.bandTimes', { n: k }));
    bandsMenu.append(label);
    bandChecks.set(k, box);
  }

  // --- Fibonacci levels ---------------------------------------------------------
  const fibGroup = group();
  const levelsButton = button(fibGroup, LEVELS_ICON, t('drawings.levels'), () => {
    const open = !levelsMenu.classList.contains('hidden');
    closePopovers();
    if (!open) {
      levelsMenu.style.left = `${fibGroup.offsetLeft}px`;
      levelsMenu.classList.remove('hidden');
    }
    syncMenuButtons();
  });
  const levelsMenu = document.createElement('div');
  levelsMenu.className = 'levels-menu hidden';
  bar.append(levelsMenu);

  // Every level any kind offers; only the drawing's own kind's show (an extension has more).
  const levelChecks = new Map<number, { label: HTMLLabelElement; box: HTMLInputElement }>();
  const allLevels = [...FIB_LEVELS, ...FIB_EXT_LEVELS, ...FIB_CHANNEL_LEVELS, ...FIB_TIME_LEVELS, ...FIB_TIME_EXT_LEVELS, ...PITCHFORK_LEVELS];
  for (const level of [...new Set(allLevels)].sort((x, y) => x - y)) {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => {
      const d = drawings.styleTarget;
      if (!d || !hasLevels(d)) return;
      const set = new Set(fibLevelsOf(d));
      if (box.checked) set.add(level);
      else set.delete(level);
      drawings.setStyle({ levels: [...set] });
    });
    label.append(box, String(level));
    levelsMenu.append(label);
    levelChecks.set(level, { label, box });
  }
  const trendLabel = document.createElement('label');
  trendLabel.className = 'levels-trend';
  const trendBox = document.createElement('input');
  trendBox.type = 'checkbox';
  // On or off (the levels above are a list of picks, so they stay check boxes).
  trendBox.className = 'switch';
  trendBox.setAttribute('role', 'switch');
  trendBox.addEventListener('change', () => drawings.setStyle({ trendLine: trendBox.checked }));
  trendLabel.append(trendBox, t('drawings.trendLine'));
  levelsMenu.append(trendLabel);

  // --- text on the drawing, and where it sits ---------------------------------------
  const labelGroup = group();
  const labelButton = button(labelGroup, LABEL_ICON, t('drawings.labelText'), () => {
    const open = !labelMenu.classList.contains('hidden');
    closePopovers();
    if (!open) {
      labelMenu.style.left = `${labelGroup.offsetLeft}px`;
      labelMenu.classList.remove('hidden');
      labelInput.focus();
      labelInput.select();
    }
    syncMenuButtons();
  });
  const labelMenu = document.createElement('div');
  labelMenu.className = 'levels-menu label-menu hidden';
  bar.append(labelMenu);

  const labelInput = document.createElement('input');
  labelInput.type = 'text';
  labelInput.placeholder = t('drawings.labelPlaceholder');
  labelInput.spellcheck = false;
  // Shown as you type; one undo step when you leave the box or press Enter.
  labelInput.addEventListener('input', () => drawings.setStyle({ label: labelInput.value }, true));
  labelInput.addEventListener('change', () => drawings.setStyle({ label: labelInput.value }));
  labelInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      drawings.setStyle({ label: labelInput.value });
      closePopovers();
    }
  });

  const posTitle = document.createElement('div');
  posTitle.className = 'tf-title';
  posTitle.textContent = t('drawings.position');
  const posGrid = document.createElement('div');
  posGrid.className = 'label-grid';
  const posButtons = new Map<LabelPos, HTMLButtonElement>();
  for (const pos of LABEL_POSITIONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `label-pos ${pos}`;
    b.title = LABEL_POS_NAMES[pos];
    b.innerHTML = '<span></span>';
    b.addEventListener('click', () => drawings.setStyle({ labelPos: pos }));
    posGrid.append(b);
    posButtons.set(pos, b);
  }

  const sizeRow = document.createElement('label');
  sizeRow.className = 'label-size';
  const sizeSelect = document.createElement('select');
  for (const size of LABEL_SIZES) sizeSelect.append(new Option(`${size}px`, String(size)));
  sizeSelect.addEventListener('change', () => drawings.setStyle({ labelSize: Number(sizeSelect.value) }));
  sizeRow.append(t('drawings.size'), sizeSelect);
  labelMenu.append(labelInput, posTitle, posGrid, sizeRow);
  enhanceSelect(sizeSelect);

  // --- templates: named styles for this kind of drawing ----------------------------------
  const templateGroup = group();
  const templateButton = button(templateGroup, TEMPLATE_ICON, t('drawings.templates'), () => {
    const open = !templateMenu.classList.contains('hidden');
    closePopovers();
    if (!open) {
      templateMenu.style.left = `${templateGroup.offsetLeft}px`;
      renderTemplates();
      templateMenu.classList.remove('hidden');
    }
    syncMenuButtons();
  });
  const templateMenu = document.createElement('div');
  templateMenu.className = 'levels-menu template-menu hidden';
  bar.append(templateMenu);

  const templateList = document.createElement('div');
  templateList.className = 'template-list';
  const saveRow = document.createElement('form');
  saveRow.className = 'template-save';
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.placeholder = t('drawings.templateName');
  nameInput.spellcheck = false;
  const saveButton = document.createElement('button');
  saveButton.type = 'submit';
  saveButton.textContent = t('drawings.save');
  saveRow.append(nameInput, saveButton);
  saveRow.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!nameInput.value.trim()) return nameInput.focus();
    drawings.saveTemplate(nameInput.value);
    nameInput.value = '';
    renderTemplates();
  });
  const saveTitle = document.createElement('div');
  saveTitle.className = 'tf-title';
  saveTitle.textContent = t('drawings.saveTemplate');
  templateMenu.append(templateList, saveTitle, saveRow);

  function renderTemplates(): void {
    const d = drawings.styleTarget;
    if (!d) return;
    const list = drawings.templatesFor(d.type);
    templateList.replaceChildren();
    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'template-empty';
      empty.textContent = t('drawings.noTemplates');
      templateList.append(empty);
    }
    for (const tpl of list) {
      const row = document.createElement('div');
      row.className = 'template-row';
      const apply = document.createElement('button');
      apply.type = 'button';
      apply.className = 'template-apply';
      // A small picture of the template: a box for boxes, a line for the rest, in its color
      // (or the text color when that color would vanish on the menu, e.g. black on dark).
      const sample = document.createElement('span');
      const isBox = fillOf(d) !== undefined || styleSupport(d.type).fill;
      sample.className = 'template-sample' + (isBox ? ' box' : '');
      const css = getComputedStyle(document.body);
      const color = readable(tpl.style.color ?? d.color, css.getPropertyValue('--panel').trim(), css.getPropertyValue('--text').trim());
      sample.style.borderColor = color;
      sample.style.borderStyle = tpl.style.lineStyle ?? 'solid';
      sample.style.borderWidth = `${Math.max(isBox ? 1.5 : 2, tpl.style.width ?? DEFAULT_WIDTH)}px`;
      if (isBox) sample.style.background = withAlpha(tpl.style.fillColor ?? color, 0.18);
      const name = document.createElement('span');
      name.textContent = tpl.name;
      apply.append(sample, name);
      apply.title = t('drawings.applyTemplate', { name: tpl.name });
      apply.addEventListener('click', () => {
        drawings.applyTemplate(tpl.name);
        closePopovers();
      });
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'template-remove';
      remove.textContent = '×';
      remove.title = t('drawings.deleteTemplate', { name: tpl.name });
      remove.addEventListener('click', () => {
        drawings.deleteTemplate(d.type, tpl.name);
        renderTemplates();
      });
      row.append(apply, remove);
      templateList.append(row);
    }
  }

  // --- timeframes the drawing shows on -----------------------------------------
  const tfGroup = group();
  const tfButton = button(tfGroup, TIMEFRAMES_ICON, t('drawings.showOnTimeframes'), () => {
    const open = !tfMenu.classList.contains('hidden');
    closePopovers();
    if (!open) {
      tfMenu.style.left = `${tfGroup.offsetLeft}px`;
      tfMenu.classList.remove('hidden');
    }
    syncMenuButtons();
  });
  const tfMenu = document.createElement('div');
  tfMenu.className = 'levels-menu tf-menu hidden';
  bar.append(tfMenu);

  const tfTitle = document.createElement('div');
  tfTitle.className = 'tf-title';
  tfTitle.textContent = t('drawings.showOnTimeframes');
  const presets = document.createElement('div');
  presets.className = 'tf-presets';
  tfMenu.append(tfTitle, presets);

  const setTimeframes = (list: Timeframe[] | undefined) => drawings.setTimeframes(list);
  const current = (): Timeframe | null => drawings.timeframe;
  const preset = (label: () => string, pick: (i: number) => Timeframe[] | undefined) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.addEventListener('click', () => {
      const tf = current();
      setTimeframes(tf ? pick(TIMEFRAMES.indexOf(tf)) : undefined);
    });
    presets.append(b);
    return { button: b, label, pick };
  };
  const presetButtons = [
    preset(() => t('drawings.all'), () => undefined),
    preset(() => t('drawings.only', { timeframe: TF_LABELS[current() ?? '1h'] }), (i) => [TIMEFRAMES[i]]),
    preset(() => t('drawings.andAbove', { timeframe: TF_LABELS[current() ?? '1h'] }), (i) => TIMEFRAMES.slice(i)),
    preset(() => t('drawings.andBelow', { timeframe: TF_LABELS[current() ?? '1h'] }), (i) => TIMEFRAMES.slice(0, i + 1)),
  ];

  const tfGrid = document.createElement('div');
  tfGrid.className = 'tf-grid';
  tfMenu.append(tfGrid);
  const tfChecks = new Map<Timeframe, HTMLInputElement>();
  for (const tf of TIMEFRAMES) {
    const label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.addEventListener('change', () => {
      const d = drawings.styleTarget;
      if (!d) return;
      const set = new Set(d.timeframes ?? TIMEFRAMES);
      if (box.checked) set.add(tf);
      else set.delete(tf);
      if (set.size === 0) {
        box.checked = true; // a drawing has to show somewhere
        return;
      }
      setTimeframes(set.size === TIMEFRAMES.length ? undefined : TIMEFRAMES.filter((t) => set.has(t)));
    });
    label.append(box, TF_LABELS[tf]);
    tfGrid.append(label);
    tfChecks.set(tf, box);
  }

  // --- font size ------------------------------------------------------------
  const fontGroup = group();
  const fontSelect = document.createElement('select');
  fontSelect.title = t('drawings.fontSize');
  for (const size of FONT_SIZES) fontSelect.append(new Option(`${size}px`, String(size)));
  fontSelect.addEventListener('change', () => drawings.setStyle({ fontSize: Number(fontSelect.value) }));
  fontGroup.append(fontSelect);
  enhanceSelect(fontSelect);

  // --- pitchfork: where its median line starts ---------------------------------
  const VARIANT_NAMES: Record<PitchforkVariant, string> = {
    original: t('drawings.variantOriginal'),
    schiff: t('drawings.variantSchiff'),
    modified: t('drawings.variantModified'),
  };
  const variantGroup = group();
  const variantSelect = document.createElement('select');
  variantSelect.title = t('drawings.pitchforkStyle');
  variantSelect.name = 'variant';
  for (const v of PITCHFORK_VARIANTS) variantSelect.append(new Option(VARIANT_NAMES[v], v));
  variantSelect.addEventListener('change', () => drawings.setStyle({ variant: variantSelect.value as PitchforkVariant }));
  variantGroup.append(variantSelect);
  enhanceSelect(variantSelect);

  // --- alert (horizontal and sloped lines) --------------------------------------
  const alertGroup = group();
  const alertButton = button(alertGroup, ICONS.bell, t('drawings.alertOnLine'), () => {
    const d = drawings.styleTarget;
    if (d && alerts) alerts.toggle(d);
  });

  // --- lock -------------------------------------------------------------------
  const lockGroup = group();
  const lockButton = button(lockGroup, ICONS.unlock, t('drawings.lock'), () => drawings.toggleLock());

  // --- the phone's short bar (mobile.css): width and line style as one button each ------
  // The bar shows only color, these, delete and ⋯ there; ⋯ "All style options" shows the rest.
  const pickGroup = group();
  pickGroup.classList.add('sb-phone');
  const pickMenu = (b: HTMLElement, entries: MenuEntry[]) => {
    const r = b.getBoundingClientRect();
    showContextMenu(r.left, r.bottom + 4, entries, undefined, { opener: b });
  };
  const widthPick = button(pickGroup, WIDTHS_ICON, t('drawings.lineWidth'), () => {
    if (menuJustClosedBy(widthPick)) return;
    const now = (withSupport('line') ?? drawings.styleTarget)?.width ?? DEFAULT_WIDTH;
    pickMenu(widthPick, [{ heading: t('drawings.lineWidth') }, ...LINE_WIDTHS.map((w) => ({ label: `${w}px`, icon: lineIcon(w), checked: w === now, action: () => drawings.setStyle({ width: w }) }))]);
  });
  widthPick.classList.add('sb-pick');
  const stylePick = button(pickGroup, STYLES_ICON, t('drawings.lineStyle'), () => {
    if (menuJustClosedBy(stylePick)) return;
    const now = (withSupport('line') ?? drawings.styleTarget)?.lineStyle ?? 'solid';
    pickMenu(stylePick, [{ heading: t('drawings.lineStyle') }, ...LINE_STYLES.map((st) => ({ label: STYLE_NAMES[st], icon: STYLE_ICONS[st], checked: st === now, action: () => drawings.setStyle({ lineStyle: st }) }))]);
  });
  stylePick.classList.add('sb-pick');

  // --- delete -----------------------------------------------------------------
  const deleteGroup = group();
  deleteGroup.classList.add('sb-keep');
  // With the brush on, nothing is selected: the trash deletes the stroke just drawn.
  const deleteButton = button(deleteGroup, ICONS.trash, t('drawings.deleteKey'), () =>
    drawings.styleTarget?.id === TOOL_STYLE_ID ? drawings.deleteLastStroke() : drawings.deleteSelected(),
  );
  deleteButton.classList.add('danger');

  // --- ⋯ (phone): the rest of the bar and the drawing's own menu ----------------------------
  const moreGroup = group();
  moreGroup.classList.add('sb-phone');
  const moreButton = button(moreGroup, DOTS_ICON, t('drawings.more'), () => {
    const d = drawings.styleTarget;
    if (!d || d.id === TOOL_STYLE_ID || menuJustClosedBy(moreButton)) return;
    const r = moreButton.getBoundingClientRect();
    const expanded = bar.classList.contains('expanded');
    options.drawingMenu?.(d, r.left, r.bottom + 4, [
      {
        label: t(expanded ? 'drawings.fewerStyleOptions' : 'drawings.allStyleOptions'),
        icon: ICONS.settings,
        action: () => {
          bar.classList.toggle('expanded', !expanded);
          bar.scrollLeft = 0;
        },
      },
    ]);
  });
  moreButton.classList.add('sb-more');

  // --- closing popovers ---------------------------------------------------------
  function closePopovers(): void {
    palette.classList.add('hidden');
    levelsMenu.classList.add('hidden');
    tfMenu.classList.add('hidden');
    labelMenu.classList.add('hidden');
    templateMenu.classList.add('hidden');
    profileMenu.classList.add('hidden');
    bandsMenu.classList.add('hidden');
    syncMenuButtons();
  }

  /** A button that opens a menu is lit only while its menu is open (the timeframe one also while the drawing is limited). */
  function syncMenuButtons(): void {
    const open = (menu: HTMLElement) => !menu.classList.contains('hidden');
    labelButton.classList.toggle('active', open(labelMenu));
    templateButton.classList.toggle('active', open(templateMenu));
    levelsButton.classList.toggle('active', open(levelsMenu));
    profileButton.classList.toggle('active', open(profileMenu));
    bandsButton.classList.toggle('active', open(bandsMenu));
    tfButton.classList.toggle('active', !!drawings.styleTarget?.timeframes || open(tfMenu));
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePopovers();
  });
  document.addEventListener('mousedown', (e) => {
    if (!bar.contains(e.target as Node)) closePopovers();
  });

  let shownFor = '';
  return () => {
    const targets = drawings.styleTargets;
    const d = targets[0] ?? null;
    bar.classList.toggle('hidden', !d);
    // Another drawing (or none): the phone's bar is short again.
    const key = targets.map((x) => x.id).join();
    if (key !== shownFor) bar.classList.remove('expanded');
    shownFor = key;
    if (!d) {
      closePopovers();
      return;
    }
    // The brush's own look (no drawing selected): only what shapes the next strokes.
    const toolMode = d.id === TOOL_STYLE_ID;
    for (const g of [tfGroup, alertGroup, lockGroup]) g.classList.toggle('tool-hidden', toolMode);
    deleteGroup.classList.toggle('tool-hidden', toolMode && !drawings.lastStrokeId);
    deleteButton.dataset.tip = t(toolMode ? 'drawings.deleteStroke' : 'drawings.deleteKey');
    deleteButton.removeAttribute('title');
    // Several drawings: every setting any of them has, each change going to those it fits.
    // What only makes sense for one drawing (its text, alert, Fibonacci levels, templates)
    // shows only when all are the same kind, or not at all.
    const many = targets.length > 1;
    const sameKind = targets.every((t) => t.type === d.type);
    const supports = targets.map((t) => styleSupport(t.type));
    const any = (key: keyof ReturnType<typeof styleSupport>) => supports.some((x) => x[key]);
    const support = {
      color: any('color'),
      fill: any('fill'),
      line: any('line'),
      zones: any('zones'),
      font: any('font'),
      fib: any('fib') && sameKind,
      label: any('label') && !many,
      profile: any('profile'),
      thick: any('thick'),
    };
    const allLocked = targets.every((t) => t.locked);
    templateGroup.classList.toggle('hidden', many && !sameKind);
    if (many && !sameKind) templateMenu.classList.add('hidden');
    colorGroup.classList.toggle('hidden', !support.color);
    zoneGroup.classList.toggle('hidden', !support.zones);
    widthGroup.classList.toggle('hidden', !support.line);
    thickGroup.classList.toggle('hidden', !support.thick);
    const infoLines = targets.filter((x) => hasInfoOption(x.type));
    infoGroup.classList.toggle('hidden', infoLines.length === 0);
    infoButton.classList.toggle('active', infoLines.length > 0 && infoLines.every((x) => 'info' in x && x.info));
    const paths = targets.filter((x) => x.type === 'path');
    arrowEndGroup.classList.toggle('hidden', paths.length === 0);
    arrowEndButton.classList.toggle('active', paths.length > 0 && paths.every((x) => x.type === 'path' && x.arrowEnd !== false));
    const vwap = !many && d.type === 'avwap' ? d : null;
    bandsGroup.classList.toggle('hidden', !vwap);
    if (!vwap) bandsMenu.classList.add('hidden');
    else for (const [k, box] of bandChecks) box.checked = (vwap.bands ?? []).includes(k);
    lineStyleGroup.classList.toggle('hidden', !support.line);
    pickGroup.classList.toggle('hidden', !support.line);
    moreGroup.classList.toggle('hidden', toolMode || !options.drawingMenu);
    fibGroup.classList.toggle('hidden', !support.fib);
    const rects = targets.filter((t) => t.type === 'rect');
    midGroup.classList.toggle('hidden', rects.length === 0);
    midButton.classList.toggle('active', rects.length > 0 && rects.every((t) => t.type === 'rect' && t.midLine));
    profileGroup.classList.toggle('hidden', !support.profile);
    if (!support.profile) profileMenu.classList.add('hidden');
    const forks = targets.filter((x) => x.type === 'pitchfork');
    variantGroup.classList.toggle('hidden', forks.length === 0);
    const fork = forks[0];
    if (fork && fork.type === 'pitchfork') variantSelect.value = fork.variant ?? 'original';
    fontGroup.classList.toggle('hidden', !support.font);
    labelGroup.classList.toggle('hidden', !support.label);
    if (!support.label) labelMenu.classList.add('hidden');
    alertGroup.classList.toggle('hidden', many || !alerts?.supports(d));
    alertButton.classList.toggle('active', !!alerts?.has(d.id));
    alertButton.dataset.tip = t(d.type === 'rect' ? 'drawings.alertOnZone' : 'drawings.alertOnLine');
    alertButton.removeAttribute('title');
    lockButton.innerHTML = allLocked ? ICONS.lock : ICONS.unlock;
    lockButton.classList.toggle('active', allLocked);
    lockButton.dataset.tip = t(allLocked ? 'drawings.unlock' : many ? 'drawings.lockMany' : 'drawings.lockOne');
    lockButton.removeAttribute('title');
    for (const g of [colorGroup, zoneGroup, profileGroup, widthGroup, thickGroup, lineStyleGroup, midGroup, infoGroup, arrowEndGroup, bandsGroup, fibGroup, variantGroup, tfGroup, fontGroup, labelGroup, templateGroup]) g.classList.toggle('locked', allLocked);
    if (!support.fib) levelsMenu.classList.add('hidden');

    const limited = !!d.timeframes;
    tfButton.dataset.tip = limited ? t('drawings.shownOn', { list: d.timeframes!.map((tf) => TF_LABELS[tf]).join(', ') }) : t('drawings.showOnAll');
    tfButton.removeAttribute('title');
    for (const [tf, box] of tfChecks) box.checked = shownOn(d, tf);
    const tfNow = current();
    for (const p of presetButtons) {
      p.button.textContent = p.label();
      // Light up the preset that matches the drawing's current choice.
      const list = tfNow ? p.pick(TIMEFRAMES.indexOf(tfNow)) : undefined;
      const same = list === undefined ? !d.timeframes : !!d.timeframes && list.join() === d.timeframes.join();
      p.button.classList.toggle('active', same);
    }

    // Boxes: a border swatch (a hollow square) and a fill swatch beside it.
    const colorOf = currentColor('color');
    lineColor.swatch.classList.toggle('ring', support.fill);
    lineColor.swatch.style.background = support.fill ? 'transparent' : colorOf;
    lineColor.swatch.style.borderColor = support.fill ? colorOf : '';
    lineColor.button.dataset.tip = support.fill ? t('drawings.borderColor') : isProfile(d) && targets.every((x) => isProfile(x)) ? t('drawings.pocColor') : t('drawings.color');
    lineColor.button.removeAttribute('title');
    fillColor.button.classList.toggle('hidden', !support.fill);
    fillColor.swatch.style.background = withAlpha(currentColor('fillColor'), 0.55);
    fillColor.swatch.style.borderColor = currentColor('fillColor');
    profitColor.swatch.style.background = currentColor('profitColor');
    lossColor.swatch.style.background = currentColor('lossColor');
    upColor.swatch.style.background = currentColor('upColor');
    downColor.swatch.style.background = currentColor('downColor');
    const profile = targets.find((t) => isProfile(t));
    if (profile && isProfile(profile)) {
      for (const [key, input] of profileInputs) {
        // Don't overwrite what is being typed.
        if (document.activeElement !== input) input.value = String(profile[key] ?? PROFILE_DEFAULTS[key]);
      }
    }
    const line = withSupport('line') ?? d;
    // With several drawings, a width or style is lit only when they all share it.
    const lines = targets.filter((t) => styleSupport(t.type).line);
    const width = line.width ?? DEFAULT_WIDTH;
    const sameWidth = lines.every((t) => (t.width ?? DEFAULT_WIDTH) === width);
    for (const [w, b] of widthButtons) b.classList.toggle('active', sameWidth && w === width);
    const lineStyle = line.lineStyle ?? 'solid';
    const sameStyle = lines.every((t) => (t.lineStyle ?? 'solid') === lineStyle);
    for (const [s, b] of styleButtons) b.classList.toggle('active', sameStyle && s === lineStyle);
    const thick = targets.filter((x) => styleSupport(x.type).thick);
    const thickWidth = thick[0]?.width ?? HIGHLIGHTER_WIDTH;
    const sameThick = thick.every((x) => (x.width ?? HIGHLIGHTER_WIDTH) === thickWidth);
    for (const [w, b] of thickButtons) b.classList.toggle('active', sameThick && w === thickWidth);
    const text = targets.find((t) => styleSupport(t.type).font);
    if (text && 'fontSize' in text) fontSelect.value = String(text.fontSize ?? DEFAULT_FONT_SIZE);
    else if (text) fontSelect.value = String(DEFAULT_FONT_SIZE);
    if (support.label) {
      // Don't overwrite what is being typed.
      if (document.activeElement !== labelInput) labelInput.value = d.label ?? '';
      const pos = d.labelPos ?? DEFAULT_LABEL_POS;
      for (const [p, b] of posButtons) b.classList.toggle('active', p === pos);
      sizeSelect.value = String(d.labelSize ?? DEFAULT_LABEL_SIZE);
      const isBox = d.type === 'rect';
      for (const [p, b] of posButtons) b.title = (isBox ? BOX_POS_NAMES : LABEL_POS_NAMES)[p];
      // Arrow marks write their text at the tail: nothing to place.
      const fixed = !!styleSupport(d.type).fixedLabel;
      posTitle.classList.toggle('hidden', fixed);
      posGrid.classList.toggle('hidden', fixed);
    }
    syncMenuButtons();
    if (!templateMenu.classList.contains('hidden')) renderTemplates();
    if (hasLevels(d)) {
      const shown = new Set(fibLevelsOf(d));
      const choices = new Set(fibChoices(d.type));
      for (const [level, { label, box }] of levelChecks) {
        label.classList.toggle('hidden', !choices.has(level));
        box.checked = shown.has(level);
      }
      // A channel or a pitchfork has no trend line to turn off.
      const trend = hasTrendLineOption(d.type);
      trendLabel.classList.toggle('hidden', !trend);
      if (trend && d.type !== 'fibchannel' && d.type !== 'pitchfork') trendBox.checked = fibShowsTrendLine(d);
      levelsButton.dataset.tip = t(trend ? 'drawings.levels' : 'drawings.levelsOnly');
      levelsButton.removeAttribute('title');
    }
  };
}

/** The inside color a box has of its own, if any. */
function fillOf(d: Drawing): string | undefined {
  return styleSupport(d.type).fill && 'fillColor' in d ? d.fillColor : undefined;
}
