import { $, isTyping } from '../app/dom';
import { REPLAY_STEP_KEYS } from '../replay';
import { AUTO_SCALE_KEYS, FULLSCREEN_KEYS } from './fullscreen';
import { SNAPSHOT_COPY_KEYS, SNAPSHOT_DOWNLOAD_KEYS } from './snapshotMenu';
import { MAXIMIZE_KEYS } from '../layout/splitters';
import { IS_DESKTOP } from '../desktop';
import { tabShortcuts } from './tabKeys';
import { ALT, HOLD, ICONS, MOD, TOOLS } from './tools';
import { t } from '../i18n';

/** The keyboard shortcuts list ("?"), by group: [keys, what they do]. */
function shortcutGroups(): [string, [string, string][]][] {
  return [
    [t('about.groupTools'), TOOLS.filter((t) => t.key).map((t) => [`${ALT}${t.key!.replace('Key', '')}`, t.title] as [string, string])],
    [
      t('about.groupDrawings'),
      [
        [t('about.shiftClick'), t('about.measure')],
        [t('about.hold', { key: HOLD }), t('about.magnet')],
        [t('about.shiftDrawing'), t('about.keepStraight')],
        [t('about.click', { key: HOLD }), t('about.toggleSelection')],
        [t('about.drag', { key: HOLD }), t('about.selectArea')],
        [`${MOD}A`, t('about.selectAll')],
        [`${MOD}C / ${MOD}V / ${MOD}D`, t('about.copyPaste')],
        [t('about.arrowKeys'), t('about.moveSelected')],
        ['Del', t('about.deleteSelected')],
        [t('about.doubleClickText'), t('about.editText')],
        [t('about.rightClick'), t('about.contextMenu')],
      ],
    ],
    [
      t('about.groupChart'),
      [
        [t('about.typeLetter'), t('about.searchSymbol')],
        ['/', t('about.indicators')],
        [`${ALT}A`, t('about.alertAtCursor')],
        [AUTO_SCALE_KEYS, t('about.autoScale')],
        [FULLSCREEN_KEYS, t('about.fullScreen')],
        [MAXIMIZE_KEYS, t('about.maximize')],
        [SNAPSHOT_DOWNLOAD_KEYS, t('about.downloadImage')],
        [SNAPSHOT_COPY_KEYS, t('about.copyImage')],
        ['Esc', t('about.escape')],
        ['?', t('about.thisList')],
      ],
    ],
    // Desktop app only: in a browser these keys are the browser's own.
    ...(IS_DESKTOP ? [[t('about.groupTabs'), tabShortcuts()] as [string, [string, string][]]] : []),
    [
      t('about.groupReplay'),
      [
        [REPLAY_STEP_KEYS, t('about.nextBar')],
        ['Space', t('about.playPause')],
      ],
    ],
    [
      t('about.groupEdit'),
      [
        [`${MOD}Z`, t('about.undo')],
        [`${MOD}⇧Z`, t('about.redo')],
      ],
    ],
  ];
}

/** A click on the dark backdrop around a dialog closes it. */
function closeOnBackdrop(dialog: HTMLDialogElement): void {
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
}

/**
 * The About dialog (the ⓘ button), the keyboard shortcuts list (from About, or "?") and the
 * third-party licenses (from About).
 */
export function setupAboutDialogs(): void {
  const aboutDialog = $<HTMLDialogElement>('aboutDialog');
  const aboutButton = $<HTMLButtonElement>('about');
  aboutButton.innerHTML = ICONS.info;
  aboutButton.addEventListener('click', () => aboutDialog.showModal());
  closeOnBackdrop(aboutDialog);

  // --- shortcuts ---
  const shortcutsDialog = $<HTMLDialogElement>('shortcutsDialog');
  const groupsEl = $<HTMLDivElement>('shortcutGroups');
  for (const [title, rows] of shortcutGroups()) {
    const section = document.createElement('section');
    const h = document.createElement('h3');
    h.textContent = title;
    const table = document.createElement('table');
    table.className = 'shortcuts';
    for (const [key, what] of rows) {
      const row = table.insertRow();
      row.insertCell().append(Object.assign(document.createElement('kbd'), { textContent: key }));
      row.insertCell().textContent = what;
    }
    section.append(h, table);
    groupsEl.append(section);
  }
  const openShortcuts = () => {
    if (aboutDialog.open) aboutDialog.close();
    shortcutsDialog.showModal();
  };
  $('openShortcuts').addEventListener('click', openShortcuts);
  closeOnBackdrop(shortcutsDialog);
  // "?" opens the list, like on many sites.
  window.addEventListener('keydown', (e) => {
    if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (isTyping(e.target) || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    openShortcuts();
  });

  // --- licenses ---
  // The licenses of the software ChartDesk is built with (public/THIRD_PARTY_LICENSES.txt, made by
  // scripts/third-party-licenses.mjs), read when first opened.
  const licensesDialog = $<HTMLDialogElement>('licensesDialog');
  const licensesText = $<HTMLPreElement>('licensesText');
  let licensesLoaded = false;
  $('openLicenses').addEventListener('click', () => {
    aboutDialog.close();
    licensesDialog.showModal();
    if (licensesLoaded) return;
    fetch('./THIRD_PARTY_LICENSES.txt')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then((text) => {
        licensesText.textContent = text;
        licensesLoaded = true;
      })
      .catch(() => {
        licensesText.textContent = t('about.licensesFailed');
      });
  });
  closeOnBackdrop(licensesDialog);
}
