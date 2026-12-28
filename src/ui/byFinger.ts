import { BY_FINGER } from '../build/hoverOnly';

/**
 * `html.by-finger` while the last press was a finger's (or a pen's), until a mouse or trackpad
 * moves again. Hover looks ask for its absence (build/hoverOnly.ts): an iPad with a trackpad
 * reports a hovering pointer, yet iOS keeps `:hover` on whatever a finger tapped last
 * (maintainer, 2026-12-28; seen in the iOS Simulator, whose iPad reports hover too).
 */
export function setupByFinger(root: HTMLElement = document.documentElement): void {
  window.addEventListener('pointerdown', (e) => root.classList.toggle(BY_FINGER, e.pointerType === 'touch' || e.pointerType === 'pen'), true);
  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'mouse') root.classList.remove(BY_FINGER);
    },
    true,
  );
}
