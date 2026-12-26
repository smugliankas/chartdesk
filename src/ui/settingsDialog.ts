import { enhanceSelect } from './selectMenu';
import { group, row, stackRow, toggle } from './settingsRows';
import { createSettingsPreview } from './settingsPreview';
import { defaultAppearance, FONT_SIZES, withTheme, type Appearance, type Theme } from '../chart/appearance';
import { t, plural, language, LANGUAGES, saveLanguage, type Language } from '../i18n';
import { formatAmount } from '../format';
import { MAX_BYTES } from '../providers/candleCache';

/**
 * The chart settings dialog. Every change is applied right away through `onChange`.
 * Returns `open()` and `sync()` (call `sync` when the appearance changes elsewhere, e.g. the vol button).
 */
export function createSettingsDialog(
  get: () => Appearance,
  onChange: (a: Appearance) => void,
  backup: {
    onExport: () => void;
    onImport: () => void;
    /** The candle cache (src/providers/candleCache.ts): its size, and clearing it. */
    chartData: { usage(): Promise<{ bytes: number; charts: number }>; clear(): Promise<void> };
  },
  /** More sections, each on a page of its own named by its heading (e.g. Updates in the desktop app). */
  extra: (HTMLElement | null)[] = [],
): { open: () => void; sync: () => void } {
  const dialog = document.createElement('dialog');
  dialog.id = 'settingsDialog';
  dialog.tabIndex = -1;
  dialog.innerHTML = `
    <form method="dialog">
      <h2>${t('settings.title')}</h2>
      <div class="settings-body">
        <nav class="settings-tabs" role="tablist"></nav>
        <div class="settings-pages">
          <section class="settings-page" data-preview data-title="${t('settings.appearance')}">
            ${group(
              t('settings.general'),
              row(
                t('settings.language'),
                `<button type="button" class="hidden" data-restart>${t('settings.restartNow')}</button>
                 <select data-language>${LANGUAGES.map((l) => `<option value="${l.code}"${l.code === language() ? ' selected' : ''}>${l.name}</option>`).join('')}</select>`,
                { hint: t('settings.languageHint') },
              ) +
                row(
                  t('settings.theme'),
                  `<span class="segmented" data-field="theme">
                    <button type="button" value="dark">${t('settings.dark')}</button>
                    <button type="button" value="light">${t('settings.light')}</button>
                  </span>`,
                  { hint: t('settings.themeHint') },
                ),
            )}
            ${group(
              t('settings.text'),
              row(t('settings.color'), '<input type="color" data-field="textColor" />', { label: true }) +
                row(t('settings.size'), `<select data-field="fontSize">${FONT_SIZES.map((s) => `<option value="${s}">${s}px</option>`).join('')}</select>`),
              t('settings.textHint'),
            )}
          </section>

          <section class="settings-page" data-preview data-title="${t('settings.chart')}">
            ${group(
              t('settings.candles'),
              row('', `<span class="col-head">${t('settings.up')}</span><span class="col-head">${t('settings.down')}</span><span class="switch-space"></span>`, { cls: 'candle candle-head' }) +
                row(
                  t('settings.body'),
                  `<input type="color" data-field="upColor" title="${t('settings.bodyUp')}" />
                   <input type="color" data-field="downColor" title="${t('settings.bodyDown')}" />
                   <span class="switch-space"></span>`,
                  { cls: 'candle' },
                ) +
                row(
                  t('settings.borders'),
                  `<input type="color" data-field="borderUpColor" title="${t('settings.borderUp')}" />
                   <input type="color" data-field="borderDownColor" title="${t('settings.borderDown')}" />
                   ${toggle(`data-field="borders" aria-label="${t('settings.borders')}"`)}`,
                  { cls: 'candle' },
                ) +
                row(
                  t('settings.wicks'),
                  `<input type="color" data-field="wickUpColor" title="${t('settings.wickUp')}" />
                   <input type="color" data-field="wickDownColor" title="${t('settings.wickDown')}" />
                   ${toggle(`data-field="wicks" aria-label="${t('settings.wicks')}"`)}`,
                  { cls: 'candle' },
                ),
            )}
            ${group(
              t('settings.lineAndArea'),
              row(t('settings.color'), '<input type="color" data-field="lineColor" />', { label: true }),
              t('settings.lineAndAreaHint'),
            )}
            ${group(
              t('settings.background'),
              row(t('settings.color'), '<input type="color" data-field="background" />', { label: true }),
            )}
            ${group(
              t('settings.grid'),
              row(t('settings.gridVert'), toggle('data-field="gridVert"'), { label: true }) +
                row(t('settings.gridHorz'), toggle('data-field="gridHorz"'), { label: true }) +
                row(t('settings.color'), '<input type="color" data-field="gridColor" />', { label: true }),
            )}
            ${group(
              t('settings.priceScale'),
              row(t('settings.countdown'), toggle('data-field="countdown"'), { label: true }) +
                row(t('settings.indicatorValues'), toggle('data-field="indicatorLabels"'), { label: true }),
            )}
            ${group(t('settings.volume'), row(t('settings.showVolume'), toggle('data-field="showVolume"'), { label: true }))}
            ${group(
              t('settings.motion'),
              row(t('settings.smoothScroll'), toggle('data-field="smoothScroll"'), { label: true, hint: t('settings.smoothScrollHint') }),
            )}
          </section>

          <section class="settings-page" data-title="${t('settings.backup')}">
            ${group(
              t('settings.backup'),
              stackRow(`
                <span class="setting-hint">${t('settings.backupHint')}</span>
                <span class="setting-buttons">
                  <button type="button" id="backupExport">${t('settings.exportBackup')}</button>
                  <button type="button" id="backupImport">${t('settings.restoreBackup')}</button>
                </span>`),
            )}
            ${group(
              t('settings.chartData'),
              row(t('settings.chartDataLabel'), `<button type="button" id="chartDataClear">${t('settings.clearChartData')}</button>`, { hint: ' ' }),
            )}
          </section>
        </div>
      </div>

      <div class="dialog-actions spread">
        <button type="button" id="settingsReset">${t('settings.reset')}</button>
        <button value="close" class="primary">${t('settings.done')}</button>
      </div>
    </form>`;
  document.body.append(dialog);
  // More sections (e.g. Updates) get a page of their own, named by their heading.
  const pagesEl = dialog.querySelector<HTMLElement>('.settings-pages')!;
  for (const section of extra) {
    if (!section) continue;
    const page = document.createElement('section');
    page.className = 'settings-page';
    page.dataset.title = section.querySelector('h3')?.textContent ?? t('settings.more');
    page.append(...section.childNodes);
    pagesEl.append(page);
  }

  // Tabs on the left, one page at a time; the dialog keeps the last page it showed.
  const tabsEl = dialog.querySelector<HTMLElement>('.settings-tabs')!;
  const pages = [...dialog.querySelectorAll<HTMLElement>('.settings-page')];
  let current = 0;
  const tabs = pages.map((page, i) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'settings-tab';
    tab.setAttribute('role', 'tab');
    tab.textContent = page.dataset.title ?? '';
    tab.addEventListener('click', () => showPage(i));
    tabsEl.append(tab);
    return tab;
  });
  // The chart's preview, in a column of its own beside the pages that change the chart's look.
  const preview = createSettingsPreview(get, t('settings.previewLabel'));
  const bodyEl = dialog.querySelector<HTMLElement>('.settings-body')!;
  const stage = document.createElement('div');
  stage.className = 'settings-stage';
  const caption = document.createElement('span');
  caption.className = 'settings-preview-caption';
  caption.textContent = t('settings.previewCaption');
  stage.append(preview.el, caption);
  bodyEl.insertBefore(stage, pagesEl);
  function showPage(i: number): void {
    current = i;
    const staged = pages[i].dataset.preview !== undefined;
    bodyEl.classList.toggle('staged', staged);
    if (staged) preview.draw();
    pages.forEach((p, k) => p.classList.toggle('hidden', k !== i));
    tabs.forEach((t, k) => {
      t.classList.toggle('current', k === i);
      t.setAttribute('aria-selected', String(k === i));
    });
  }
  showPage(current);
  for (const select of dialog.querySelectorAll('select')) enhanceSelect(select);

  const inputs = [...dialog.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input[data-field], select[data-field]')];
  const themeButtons = [...dialog.querySelectorAll<HTMLButtonElement>('[data-field="theme"] button')];

  const sync = () => {
    const a = get();
    preview.draw();
    for (const input of inputs) {
      const value = a[input.dataset.field as keyof Appearance];
      if (input instanceof HTMLInputElement && input.type === 'checkbox') input.checked = Boolean(value);
      else input.value = String(value);
    }
    for (const b of themeButtons) b.classList.toggle('active', b.value === a.theme);
    // Border/wick colors only matter while borders/wicks are shown.
    for (const input of inputs) {
      const f = input.dataset.field;
      if (f === 'borderUpColor' || f === 'borderDownColor') input.disabled = !a.borders;
      if (f === 'wickUpColor' || f === 'wickDownColor') input.disabled = !a.wicks;
    }
  };

  for (const input of inputs) {
    const apply = () => {
      const field = input.dataset.field as keyof Appearance;
      const value =
        input instanceof HTMLInputElement && input.type === 'checkbox'
          ? input.checked
          : input instanceof HTMLSelectElement
            ? Number(input.value)
            : input.value;
      onChange({ ...get(), [field]: value });
      if (typeof value === 'boolean') sync();
      preview.draw();
    };
    input.addEventListener(input.type === 'color' ? 'input' : 'change', apply);
  }
  for (const b of themeButtons) {
    b.addEventListener('click', () => {
      onChange(withTheme(get(), b.value as Theme));
      sync();
      preview.draw();
    });
  }
  dialog.querySelector('#settingsReset')!.addEventListener('click', () => {
    onChange(defaultAppearance(get().theme));
    sync();
    preview.draw();
  });
  // The line color's row shows the line chart type in the preview while the mouse or focus is on it.
  const lineInput = dialog.querySelector<HTMLInputElement>('[data-field="lineColor"]')!;
  const lineRow = lineInput.closest<HTMLElement>('.setting')!;
  let lineHover = false;
  const lineMode = () => preview.setMode(lineHover || document.activeElement === lineInput ? 'line' : 'candles');
  lineRow.addEventListener('pointerenter', () => ((lineHover = true), lineMode()));
  lineRow.addEventListener('pointerleave', () => ((lineHover = false), lineMode()));
  lineInput.addEventListener('focus', lineMode);
  lineInput.addEventListener('blur', lineMode);
  // The language: saved at once, applied after a restart (the UI is built once).
  const languageSelect = dialog.querySelector<HTMLSelectElement>('[data-language]')!;
  const restart = dialog.querySelector<HTMLButtonElement>('[data-restart]')!;
  // "Applies after a restart", under the language, only once it was changed.
  const languageHint = languageSelect.closest('.setting')!.querySelector('.setting-hint')!;
  languageHint.classList.add('hidden');
  languageSelect.addEventListener('change', () => {
    saveLanguage(languageSelect.value as Language);
    const changed = languageSelect.value !== language();
    restart.classList.toggle('hidden', !changed);
    languageHint.classList.toggle('hidden', !changed);
  });
  restart.addEventListener('click', () => location.reload());
  dialog.querySelector('#backupExport')!.addEventListener('click', () => backup.onExport());
  dialog.querySelector('#backupImport')!.addEventListener('click', () => backup.onImport());
  // The candle cache: how much it holds, and a button to empty it.
  const chartDataClear = dialog.querySelector<HTMLButtonElement>('#chartDataClear')!;
  const chartDataHint = chartDataClear.closest('.setting')!.querySelector('.setting-hint')!;
  const sizeText = (bytes: number) =>
    bytes < 1048576
      ? t('settings.sizeKb', { n: formatAmount(Math.ceil(bytes / 1024)) })
      : t('settings.sizeMb', { n: formatAmount(Math.round((bytes / 1048576) * 10) / 10) });
  const syncChartData = async () => {
    const { bytes, charts } = await backup.chartData.usage().catch(() => ({ bytes: 0, charts: 0 }));
    chartDataHint.textContent = t('settings.chartDataHint', {
      size: sizeText(bytes),
      charts: plural(charts, 'settings.chartsOne', 'settings.chartsOther'),
      max: sizeText(MAX_BYTES),
    });
    chartDataClear.disabled = charts === 0;
  };
  chartDataClear.addEventListener('click', () => void backup.chartData.clear().finally(() => void syncChartData()));
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close(); // click on the backdrop
  });

  return {
    open: () => {
      sync();
      void syncChartData();
      dialog.showModal();
      preview.draw();
      // The dialog itself takes the focus: showModal gives it to the first tab, and WebKit
      // draws a focus ring around it though it was opened with the mouse. Tab still goes in.
      dialog.focus();
    },
    sync,
  };
}
