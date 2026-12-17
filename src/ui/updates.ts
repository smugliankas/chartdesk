import { desktopUpdater, IS_DESKTOP, type AvailableUpdate } from '../desktop';
import { t } from '../i18n';
import { group, row } from './settingsRows';

/** How long after a look the desktop app looks again while it stays open. */
const CHECK_EVERY_MS = 3600_000;
/**
 * How often it asks whether that time has passed. Counted by the clock, not by one long timer:
 * a timer does not run while the Mac sleeps (and a hidden window's timers are slowed), so a
 * 6-hour timer could fire a day or more after a release.
 */
const TICK_MS = 5 * 60_000;
/** The first look waits a little, so it doesn't slow the start. */
const FIRST_CHECK_MS = 4000;

/**
 * Updates in the desktop app: a quiet look on GitHub at start and every few hours; when there
 * is a newer version, a small card offers to install it ("Update and restart") or wait
 * ("Later", until the next start). The settings dialog gets a section with the version, a
 * "Check for updates" button and, once an update is found, its own "Update and restart".
 * Does nothing in the browser.
 *
 * Returns that settings section, or null in the browser.
 */
export function setupUpdates(): HTMLElement | null {
  if (!IS_DESKTOP) return null;

  let found: AvailableUpdate | null = null;
  let dismissed: string | null = null;
  let installing = false;

  // --- the card ----------------------------------------------------------------------
  const card = document.createElement('div');
  card.className = 'update-card hidden';
  card.setAttribute('role', 'status');
  card.innerHTML = `
    <div class="update-text">
      <strong class="update-title"></strong>
      <span class="update-detail"></span>
    </div>
    <div class="update-bar hidden"><span></span></div>
    <div class="update-actions">
      <button type="button" class="update-later">${t('settings.later')}</button>
      <button type="button" class="update-now confirm-primary">${t('settings.updateNow')}</button>
    </div>`;
  document.body.append(card);
  const title = card.querySelector<HTMLElement>('.update-title')!;
  const detail = card.querySelector<HTMLElement>('.update-detail')!;
  const bar = card.querySelector<HTMLElement>('.update-bar')!;
  const fill = bar.querySelector<HTMLElement>('span')!;
  const later = card.querySelector<HTMLButtonElement>('.update-later')!;
  const now = card.querySelector<HTMLButtonElement>('.update-now')!;

  const showCard = (u: AvailableUpdate) => {
    title.textContent = t('settings.available', { version: u.version });
    detail.textContent = t('settings.youHave', { current: u.current });
    bar.classList.add('hidden');
    later.disabled = false;
    now.disabled = false;
    now.textContent = t('settings.updateNow');
    card.classList.remove('hidden');
  };

  later.addEventListener('click', () => {
    dismissed = found?.version ?? null;
    card.classList.add('hidden');
  });

  now.addEventListener('click', () => void install());

  /** Installs the found update; the card and the settings section both show how it goes. */
  async function install(): Promise<void> {
    if (!found || installing) return;
    installing = true;
    later.disabled = true;
    for (const b of [now, sectionInstall]) {
      b.disabled = true;
      b.textContent = t('settings.updating');
    }
    const say = (text: string, error = false) => {
      detail.textContent = text;
      setSectionStatus(text, error);
    };
    say(t('settings.downloading'));
    bar.classList.remove('hidden');
    fill.style.width = '0%';
    try {
      await desktopUpdater.install((percent) => {
        fill.style.width = `${percent}%`;
        say(percent >= 100 ? t('settings.installing') : t('settings.downloadingPercent', { percent }));
      });
    } catch (e) {
      // The check that found it may be stale (e.g. after a long sleep): look again, then offer a retry.
      installing = false;
      say(e instanceof Error ? e.message : String(e), true);
      bar.classList.add('hidden');
      later.disabled = false;
      for (const b of [now, sectionInstall]) {
        b.disabled = false;
        b.textContent = t('settings.tryAgain');
      }
      found = await desktopUpdater.check().catch(() => found);
    }
  }

  // --- checking ----------------------------------------------------------------------
  /** Looks for an update. `manual`: the person asked, so say what came of it. */
  let lastCheck = 0;
  async function check(manual: boolean): Promise<void> {
    if (installing) return;
    lastCheck = Date.now();
    if (manual) setSectionStatus(t('settings.checking'));
    try {
      found = await desktopUpdater.check();
    } catch (e) {
      // A quiet check that fails (offline, GitHub down) just waits for the next one.
      if (manual) setSectionStatus(e instanceof Error ? e.message : String(e), true);
      return;
    }
    showInSection(found);
    if (!found) {
      if (manual) setSectionStatus(t('settings.upToDate'));
      return;
    }
    // Asked from Settings: the section has its own button, so no card behind the dialog.
    if (!manual && dismissed !== found.version) showCard(found);
  }

  setTimeout(() => void check(false), FIRST_CHECK_MS);
  const due = () => {
    if (lastCheck && Date.now() - lastCheck >= CHECK_EVERY_MS) void check(false);
  };
  setInterval(due, TICK_MS);
  // Coming back to the window (or waking the Mac) looks at once if a look is due.
  window.addEventListener('focus', due);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) due();
  });

  // --- the settings section ------------------------------------------------------------
  const section = document.createElement('div');
  section.innerHTML = group(
    t('settings.updates'),
    row(
      '<span class="update-version">ChartDesk</span>',
      `<button type="button" class="update-check">${t('settings.checkForUpdates')}</button>
       <button type="button" class="update-install confirm-primary hidden">${t('settings.updateNow')}</button>`,
      { hint: `<span class="update-status">${t('settings.updatesHint')}</span>` },
    ),
  );
  const version = section.querySelector<HTMLElement>('.update-version')!;
  const status = section.querySelector<HTMLElement>('.update-status')!;
  const sectionInstall = section.querySelector<HTMLButtonElement>('.update-install')!;
  section.querySelector('.update-check')!.addEventListener('click', () => void check(true));
  sectionInstall.addEventListener('click', () => void install());
  void desktopUpdater.version().then((v) => (version.textContent = `ChartDesk ${v}`));

  /** The section's own install button, shown while an update is waiting. */
  function showInSection(u: AvailableUpdate | null): void {
    sectionInstall.classList.toggle('hidden', !u);
    if (!u) return;
    sectionInstall.disabled = false;
    sectionInstall.textContent = t('settings.updateNow');
    setSectionStatus(t('settings.versionAvailable', { version: u.version, current: u.current }));
  }

  function setSectionStatus(text: string, error = false): void {
    status.textContent = text;
    status.classList.toggle('error', error);
  }

  return section;
}
