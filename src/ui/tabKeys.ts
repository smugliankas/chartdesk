import { IS_MAC } from '../platform';
import { t } from '../i18n';

/**
 * Keyboard shortcuts for the chart tabs, as in a browser: ⌘1…⌘8 a tab, ⌘9 the last one,
 * Ctrl+Tab / Ctrl+Shift+Tab the next and previous, ⌘T a new tab, ⌘W closes the tab (never
 * the window). Ctrl instead of ⌘ on Windows. Desktop app only: in a browser these keys are
 * the browser's own. Bare digits stay free (later: typing "5" to change the timeframe).
 */
export type TabKeyAction =
  | { kind: 'go'; index: number }
  | { kind: 'last' }
  | { kind: 'next' }
  | { kind: 'previous' }
  | { kind: 'new' }
  | { kind: 'close' };

type Keys = Pick<KeyboardEvent, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>;

/** The tab action for a key press, or null. `mac`: ⌘ is the modifier (else Ctrl). */
export function tabKeyAction(e: Keys, mac = IS_MAC): TabKeyAction | null {
  if (e.altKey) return null;
  // Ctrl+Tab on every platform (⌘Tab is the Mac's app switcher).
  if (e.key === 'Tab' && e.ctrlKey && !e.metaKey) return { kind: e.shiftKey ? 'previous' : 'next' };

  const mod = mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (!mod || e.shiftKey) return null;
  // Digits by their key on the number row, whatever the layout prints on it.
  const digit = /^Digit([1-9])$/.exec(e.code);
  if (digit) return digit[1] === '9' ? { kind: 'last' } : { kind: 'go', index: Number(digit[1]) - 1 };
  // Letters by what the layout types (Turkish F has T and W elsewhere); by the key's place
  // when the layout isn't Latin.
  const letter = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : /^Key([A-Z])$/.exec(e.code)?.[1].toLowerCase();
  if (letter === 't') return { kind: 'new' };
  if (letter === 'w') return { kind: 'close' };
  return null;
}

/** Shortcuts for the "?" list: [keys, what they do]. */
export function tabShortcuts(mac = IS_MAC): [string, string][] {
  const mod = mac ? '⌘' : 'Ctrl+';
  return [
    [`${mod}1 … ${mod}8`, t('about.goToTab')],
    [`${mod}9`, t('about.lastTab')],
    ['Ctrl+Tab / Ctrl+⇧Tab', t('about.nextTab')],
    [`${mod}T`, t('about.newTab')],
    [`${mod}W`, t('about.closeTab')],
  ];
}

interface Handlers {
  count: () => number;
  activeIndex: () => number;
  select: (index: number) => void;
  add: () => void;
  close: () => void;
}

/**
 * Listens for the tab shortcuts. They work while typing in a box too (as in a browser), but
 * not while a dialog is open.
 */
export function installTabKeys(h: Handlers): void {
  window.addEventListener(
    'keydown',
    (e) => {
      const action = tabKeyAction(e);
      if (!action) return;
      // Always taken, so the key does nothing else (the webview has no tabs of its own).
      e.preventDefault();
      if (e.repeat && (action.kind === 'new' || action.kind === 'close')) return;
      if (document.querySelector('dialog[open]')) return;
      const n = h.count();
      const i = h.activeIndex();
      switch (action.kind) {
        case 'go':
          if (action.index < n) h.select(action.index);
          return;
        case 'last':
          h.select(n - 1);
          return;
        case 'next':
          h.select((i + 1) % n);
          return;
        case 'previous':
          h.select((i - 1 + n) % n);
          return;
        case 'new':
          h.add();
          return;
        case 'close':
          // The last tab stays (there is always a chart), and the window never closes from here.
          if (n > 1) h.close();
          return;
      }
    },
    true,
  );
}
