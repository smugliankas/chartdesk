/** One button of the compact layout's tab bar. */
export interface BottomTab {
  id: string;
  icon: string;
  label: string;
  press(button: HTMLButtonElement): void;
  /** Whether what it opens is showing (or what it starts is running): drawn as selected. */
  on(): boolean;
  /** Marks the button as opening a panel that closes on a press outside it (the alerts'): it toggles that panel itself. */
  opens?: string;
}

/** Three dots: "more". */
export const DOTS_ICON =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';

/**
 * The compact layout's tab bar at the bottom (phones, narrow windows; ui/compact.ts): Draw,
 * Watchlist, Alerts, Replay, More, each an icon over a short name, within the thumb's reach.
 * Returns a function that marks the tabs whose panel shows; it also runs after every press.
 */
export function createBottomBar(nav: HTMLElement, tabs: BottomTab[]): () => void {
  const buttons = tabs.map((tab) => {
    const b = document.createElement('button');
    b.className = 'bottom-tab';
    b.dataset.tab = tab.id;
    if (tab.opens) b.dataset.opens = tab.opens;
    b.innerHTML = `${tab.icon}<span class="bottom-tab-label"></span>`;
    b.querySelector('.bottom-tab-label')!.textContent = tab.label;
    b.addEventListener('click', () => {
      tab.press(b);
      requestAnimationFrame(sync);
    });
    nav.append(b);
    return b;
  });
  const sync = (): void => {
    tabs.forEach((tab, i) => {
      const on = tab.on();
      buttons[i].classList.toggle('active', on);
      buttons[i].setAttribute('aria-pressed', String(on));
    });
  };
  sync();
  return sync;
}
