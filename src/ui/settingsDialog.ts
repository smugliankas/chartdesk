import { enhanceSelect } from './selectMenu';
import { defaultAppearance, FONT_SIZES, withTheme, type Appearance, type Theme } from '../chart/appearance';
import { t, language, LANGUAGES, saveLanguage, type Language } from '../i18n';

/**
 * The chart settings dialog. Every change is applied right away through `onChange`.
 * Returns `open()` and `sync()` (call `sync` when the appearance changes elsewhere, e.g. the vol button).
 */
export function createSettingsDialog(
  get: () => Appearance,
  onChange: (a: Appearance) => void,
  backup: { onExport: () => void; onImport: () => void },
  /** More sections, each on a page of its own named by its heading (e.g. Updates in the desktop app). */
  extra: (HTMLElement | null)[] = [],
): { open: () => void; sync: () => void } {
  const dialog = document.createElement('dialog');
  dialog.id = 'settingsDialog';
  dialog.innerHTML = `
    <form method="dialog">
      <h2>${t('settings.title')}</h2>
      <div class="settings-body">
        <nav class="settings-tabs" role="tablist"></nav>
        <div class="settings-pages">
          <section class="settings-page" data-title="${t('settings.appearance')}">
            <h3>${t('settings.language')}</h3>
            <div class="settings-row">
              <select data-language>${LANGUAGES.map((l) => `<option value="${l.code}"${l.code === language() ? ' selected' : ''}>${l.name}</option>`).join('')}</select>
              <button type="button" class="hidden" data-restart>${t('settings.restartNow')}</button>
            </div>
            <p class="hint hidden" data-language-hint>${t('settings.languageHint')}</p>

            <h3>${t('settings.theme')}</h3>
            <div class="segmented" data-field="theme">
              <button type="button" value="dark">${t('settings.dark')}</button>
              <button type="button" value="light">${t('settings.light')}</button>
            </div>
            <p class="hint">${t('settings.themeHint')}</p>

            <h3>${t('settings.text')}</h3>
            <div class="settings-row">
              <label>${t('settings.color')} <input type="color" data-field="textColor" /></label>
              <label>${t('settings.size')} <select data-field="fontSize">${FONT_SIZES.map((s) => `<option value="${s}">${s}px</option>`).join('')}</select></label>
            </div>
            <p class="hint">${t('settings.textHint')}</p>
          </section>

          <section class="settings-page" data-title="${t('settings.chart')}">
            <h3>${t('settings.candles')}</h3>
            <div class="candle-grid">
              <span></span><span class="col-head">${t('settings.up')}</span><span class="col-head">${t('settings.down')}</span>
              <span class="row-head">${t('settings.body')}</span>
              <input type="color" data-field="upColor" title="${t('settings.bodyUp')}" />
              <input type="color" data-field="downColor" title="${t('settings.bodyDown')}" />
              <label class="row-head"><input type="checkbox" data-field="borders" /> ${t('settings.borders')}</label>
              <input type="color" data-field="borderUpColor" title="${t('settings.borderUp')}" />
              <input type="color" data-field="borderDownColor" title="${t('settings.borderDown')}" />
              <label class="row-head"><input type="checkbox" data-field="wicks" /> ${t('settings.wicks')}</label>
              <input type="color" data-field="wickUpColor" title="${t('settings.wickUp')}" />
              <input type="color" data-field="wickDownColor" title="${t('settings.wickDown')}" />
            </div>

            <h3>${t('settings.background')}</h3>
            <div class="settings-row">
              <label>${t('settings.color')} <input type="color" data-field="background" /></label>
            </div>

            <h3>${t('settings.grid')}</h3>
            <div class="settings-row">
              <label><input type="checkbox" data-field="gridVert" /> ${t('settings.gridVert')}</label>
              <label><input type="checkbox" data-field="gridHorz" /> ${t('settings.gridHorz')}</label>
              <label>${t('settings.color')} <input type="color" data-field="gridColor" /></label>
            </div>

            <h3>${t('settings.priceScale')}</h3>
            <div class="settings-row">
              <label><input type="checkbox" data-field="countdown" /> ${t('settings.countdown')}</label>
              <label><input type="checkbox" data-field="indicatorLabels" /> ${t('settings.indicatorValues')}</label>
            </div>

            <h3>${t('settings.volume')}</h3>
            <div class="settings-row">
              <label><input type="checkbox" data-field="showVolume" /> ${t('settings.showVolume')}</label>
            </div>

            <h3>${t('settings.motion')}</h3>
            <div class="settings-row">
              <label><input type="checkbox" data-field="smoothScroll" /> ${t('settings.smoothScroll')}</label>
            </div>
            <p class="hint">${t('settings.smoothScrollHint')}</p>
          </section>

          <section class="settings-page" data-title="${t('settings.backup')}">
            <h3>${t('settings.backup')}</h3>
            <div class="settings-row">
              <button type="button" id="backupExport">${t('settings.exportBackup')}</button>
              <button type="button" id="backupImport">${t('settings.restoreBackup')}</button>
            </div>
            <p class="hint">${t('settings.backupHint')}</p>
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
  function showPage(i: number): void {
    current = i;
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
    };
    input.addEventListener(input.type === 'color' ? 'input' : 'change', apply);
  }
  for (const b of themeButtons) {
    b.addEventListener('click', () => {
      onChange(withTheme(get(), b.value as Theme));
      sync();
    });
  }
  dialog.querySelector('#settingsReset')!.addEventListener('click', () => {
    onChange(defaultAppearance(get().theme));
    sync();
  });
  // The language: saved at once, applied after a restart (the UI is built once).
  const languageSelect = dialog.querySelector<HTMLSelectElement>('[data-language]')!;
  const restart = dialog.querySelector<HTMLButtonElement>('[data-restart]')!;
  languageSelect.addEventListener('change', () => {
    saveLanguage(languageSelect.value as Language);
    const changed = languageSelect.value !== language();
    restart.classList.toggle('hidden', !changed);
    dialog.querySelector('[data-language-hint]')!.classList.toggle('hidden', !changed);
  });
  restart.addEventListener('click', () => location.reload());
  dialog.querySelector('#backupExport')!.addEventListener('click', () => backup.onExport());
  dialog.querySelector('#backupImport')!.addEventListener('click', () => backup.onImport());
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close(); // click on the backdrop
  });

  return {
    open: () => {
      sync();
      dialog.showModal();
    },
    sync,
  };
}
