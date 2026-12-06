import type { SymbolInfo } from '../providers';
import { attachSymbolSearch } from './symbolSearch';
import { t } from '../i18n';

interface Options {
  search: (query: string, partial: (items: SymbolInfo[]) => void) => Promise<SymbolInfo[]> | null;
  onPick: (symbol: string, item?: SymbolInfo) => void;
  /** Whether a typed letter may open the search now (no dialog or menu open, etc.). */
  canOpen: () => boolean;
  watchlist?: Parameters<typeof attachSymbolSearch>[1]['watchlist'];
}

/**
 * TradingView's "just start typing": a letter or digit typed on the chart (no text box focused,
 * no modifier key) opens a symbol search in the middle of the screen with that character in it.
 * Enter or a click opens the symbol; Esc or a click elsewhere closes it.
 */
export function setupQuickSearch({ search, onPick, canOpen, watchlist }: Options): void {
  const overlay = document.createElement('div');
  overlay.className = 'quick-search hidden';
  overlay.innerHTML = `
    <div class="quick-search-box" role="dialog" aria-label="${t('watchlist.symbolSearch')}">
      <div class="quick-search-title">${t('watchlist.symbolSearch')}</div>
      <div class="symbol-box"><input type="text" spellcheck="false" autocomplete="off" placeholder="${t('watchlist.symbol')}" /></div>
    </div>`;
  document.body.append(overlay);
  const input = overlay.querySelector<HTMLInputElement>('input')!;

  const close = () => overlay.classList.add('hidden');

  attachSymbolSearch(input, {
    search,
    highlightFirst: true,
    watchlist,
    onPick: (symbol, item) => {
      close();
      onPick(symbol, item);
    },
  });
  // Esc and clicks elsewhere take the focus away (the search closes its list on Esc by blurring).
  input.addEventListener('blur', () => setTimeout(close, 0));
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay) {
      e.preventDefault();
      input.blur();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (e.key.length !== 1 || !/[a-z0-9]/i.test(e.key)) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable)) return;
    if (!overlay.classList.contains('hidden') || !canOpen()) return;
    e.preventDefault();
    overlay.classList.remove('hidden');
    input.value = '';
    input.focus(); // shows the list for an empty box…
    input.value = e.key.toUpperCase(); // …then the typed letter, with the caret after it
    input.setSelectionRange(1, 1);
    input.dispatchEvent(new Event('input'));
  });
}
