import { leave } from '../ui/motion';
import { t } from '../i18n';
import { REPLAY_SPEEDS } from '../replay';
import { menuJustClosedBy, showContextMenu } from '../ui/contextMenu';
import { ICONS } from '../ui/tools';
import type { MobileHost } from './host';

/**
 * The bar replay's controls in the phone shell, above the tab bar (the desktop's floating bar is
 * away): while the start bar is picked, a line saying to tap it; then back to real time, a new
 * start bar, the clock with the speed, play/pause and the next bar, all finger-sized.
 */
export function createReplayBar(host: MobileHost): { el: HTMLElement; sync: () => void } {
  const { replay } = host;
  const el = document.createElement('div');
  el.id = 'mobileReplay';
  el.className = 'm-replay';

  const button = (cls: string, icon: string, label: string, act: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.innerHTML = icon;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', act);
    return b;
  };

  const exit = button('m-icon m-replay-exit', ICONS.close, t('trading.backToRealTime'), () => replay.exit());
  const pick = button('m-icon m-replay-pick', ICONS.replaySelect, t('trading.pickStart'), () => replay.startSelecting());
  const clock = document.createElement('span');
  clock.className = 'm-replay-clock';
  const date = document.createElement('b');
  const speed = document.createElement('button');
  speed.type = 'button';
  speed.className = 'm-replay-speed';
  speed.setAttribute('aria-label', t('page.replaySpeed'));
  speed.addEventListener('click', () => {
    if (menuJustClosedBy(speed)) return;
    const r = speed.getBoundingClientRect();
    showContextMenu(
      r.left,
      r.top,
      [{ heading: t('page.replaySpeed') }, ...REPLAY_SPEEDS.map((s, i) => ({ label: `${s}×`, checked: i === replay.speed, action: () => (replay.speed = i) }))],
      undefined,
      { opener: speed, className: 'grid-menu' },
    );
  });
  clock.append(date, speed);
  const play = button('m-replay-play', ICONS.play, t('page.replayPlay'), () => replay.togglePlay());
  const step = button('m-icon m-replay-step', ICONS.stepForward, t('page.replayNext'), () => {
    replay.pause();
    replay.step();
  });
  const controls = document.createElement('div');
  controls.className = 'm-replay-controls';
  controls.append(exit, pick, clock, play, step);

  // Picking the start bar: what to do, and a way out.
  const picking = document.createElement('div');
  picking.className = 'm-replay-picking';
  const hint = document.createElement('span');
  hint.textContent = t('page.replayTapBar');
  const cancel = button('m-icon', ICONS.close, t('page.closeSheet'), () => replay.cancelSelecting());
  picking.append(hint, cancel);
  el.append(controls, picking);

  const sync = (): void => {
    const shown = replay.active || replay.isSelecting;
    // Leaving the replay, its controls slide down (ui/motion.ts).
    if (!shown && !el.classList.contains('hidden')) leave([[el, 'leave-replay']], () => el.classList.toggle('hidden', !(replay.active || replay.isSelecting)));
    else el.classList.toggle('hidden', !shown);
    el.classList.toggle('picking', replay.isSelecting);
    if (!shown) return;
    date.textContent = replay.clockText;
    speed.textContent = `${REPLAY_SPEEDS[replay.speed]}×`;
    play.innerHTML = replay.playing ? ICONS.pause : ICONS.play;
    play.setAttribute('aria-label', t(replay.playing ? 'page.replayPause' : 'page.replayPlay'));
    play.disabled = replay.atEnd;
    step.disabled = replay.atEnd;
  };
  sync();
  return { el, sync };
}
