import { $, isTyping } from '../app/dom';
import { REPLAY_STEP_KEYS } from '../replay';
import { AUTO_SCALE_KEYS, FULLSCREEN_KEYS } from './fullscreen';
import { SNAPSHOT_COPY_KEYS, SNAPSHOT_DOWNLOAD_KEYS } from './snapshotMenu';
import { IS_DESKTOP } from '../desktop';
import { tabShortcuts } from './tabKeys';
import { ALT, HOLD, ICONS, MOD, TOOLS } from './tools';

/** The keyboard shortcuts list ("?"), by group: [keys, what they do]. */
function shortcutGroups(): [string, [string, string][]][] {
  return [
    ['Drawing tools', TOOLS.filter((t) => t.key).map((t) => [`${ALT}${t.key!.replace('Key', '')}`, t.title] as [string, string])],
    [
      'Drawings',
      [
        ['Shift + click', 'Measure'],
        [`Hold ${HOLD}`, 'Magnet while drawing (snap to open/high/low/close)'],
        ['Shift while drawing', 'Keep a line horizontal, vertical or at 45°'],
        [`${HOLD} + click`, 'Add a drawing to the selection, or take it out'],
        [`${HOLD} + drag`, 'Select the drawings in an area'],
        [`${MOD}A`, 'Select all drawings'],
        [`${MOD}C / ${MOD}V / ${MOD}D`, 'Copy, paste, duplicate'],
        ['Arrow keys', 'Move the selected drawings (Shift: faster)'],
        ['Del', 'Delete the selected drawings'],
        ['Double-click text', 'Edit text'],
        ['Right-click', 'Drawing and chart menu'],
      ],
    ],
    [
      'Chart',
      [
        ['Type a letter', 'Search for a symbol'],
        ['/', 'Indicators'],
        [`${ALT}A`, 'Alert at the cursor price'],
        [AUTO_SCALE_KEYS, 'Auto-fit the price scale on / off'],
        [FULLSCREEN_KEYS, 'Full screen'],
        [SNAPSHOT_DOWNLOAD_KEYS, 'Download chart image'],
        [SNAPSHOT_COPY_KEYS, 'Copy chart image'],
        ['Esc', 'Cursor / cancel; in full screen, exits when there is nothing to cancel'],
        ['?', 'This list'],
      ],
    ],
    // Desktop app only: in a browser these keys are the browser's own.
    ...(IS_DESKTOP ? [['Tabs', tabShortcuts()] as [string, [string, string][]]] : []),
    [
      'Replay',
      [
        [REPLAY_STEP_KEYS, 'Next bar'],
        ['Space', 'Play / pause'],
      ],
    ],
    [
      'Edit',
      [
        [`${MOD}Z`, 'Undo'],
        [`${MOD}⇧Z`, 'Redo'],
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
        licensesText.textContent = 'The list could not be opened. It is also in the source code: public/THIRD_PARTY_LICENSES.txt.';
      });
  });
  closeOnBackdrop(licensesDialog);
}
