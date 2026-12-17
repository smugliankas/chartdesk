/**
 * What changes when ChartDesk runs as the desktop app (Tauri) instead of in a browser.
 *
 * The Tauri code is loaded only in the desktop app (dynamic import), so the web version
 * doesn't carry it.
 */

/** True inside the desktop app. */
export const IS_DESKTOP = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/**
 * Saves a file: a "Save as" dialog in the desktop app, a download in the browser.
 * Resolves false when the person cancels the dialog.
 */
export async function saveFile(blob: Blob, filename: string): Promise<boolean> {
  if (IS_DESKTOP) {
    const { invoke } = await import('@tauri-apps/api/core');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Header values must be plain ASCII.
    const name = filename.replace(/[^\x20-\x7e]/g, '_');
    return invoke<boolean>('save_file', bytes, { headers: { 'x-file-name': name } });
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

/** After the window's last resize, when to look at its state again (see onResized). */
const SETTLE_MS = [250, 800, 1500];

/** The desktop window's own full screen (the web page's full screen doesn't apply there). */
export const desktopWindow = {
  /** Shows the window, hidden until the page has its look (lib.rs window_ready). */
  async ready(): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('window_ready');
  },
  async isFullscreen(): Promise<boolean> {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    return getCurrentWindow().isFullscreen();
  },
  async setFullscreen(on: boolean): Promise<void> {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().setFullscreen(on);
  },
  /**
   * Calls `fn` when the window changes size, and again once it has settled: on the Mac the
   * last resize of leaving full screen comes before the window has left it (isFullscreen is
   * still true then), so the state read at that moment would stay wrong.
   */
  async onResized(fn: () => void): Promise<void> {
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    let timers: ReturnType<typeof setTimeout>[] = [];
    await getCurrentWindow().onResized(() => {
      fn();
      timers.forEach(clearTimeout);
      timers = SETTLE_MS.map((ms) => setTimeout(fn, ms));
    });
  },
};

/**
 * Links that would open a new browser tab (target="_blank") open in the person's own browser
 * instead: the desktop window has no tabs.
 */
export function openLinksInBrowser(): void {
  if (!IS_DESKTOP) return;
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[target="_blank"]') as HTMLAnchorElement | null;
    if (!a || !/^https?:/.test(a.href)) return;
    e.preventDefault();
    void import('@tauri-apps/plugin-opener').then(({ openUrl }) => openUrl(a.href));
  });
}

/** What the cTrader source needs from the desktop app: the app credentials and the browser sign-in. */
export const desktopCTrader = {
  async app(): Promise<{ clientId: string; clientSecret: string } | null> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke('ctrader_app');
  },
  async login(): Promise<{ accessToken: string; refreshToken: string; expiresIn: number }> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke('ctrader_login');
  },
};

/** A newer version found on GitHub. */
export interface AvailableUpdate {
  version: string;
  current: string;
  notes?: string | null;
}

/** The desktop app's updates (see src-tauri/src/updater.rs). */
export const desktopUpdater = {
  /** The newer version, or null when this one is the newest. */
  async check(): Promise<AvailableUpdate | null> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<AvailableUpdate | null>('update_check');
  },
  /** Downloads and installs the update found by check(), then the app starts again. */
  async install(onProgress: (percent: number) => void): Promise<void> {
    const { invoke, Channel } = await import('@tauri-apps/api/core');
    const progress = new Channel<number>();
    progress.onmessage = onProgress;
    await invoke('update_install', { progress });
  },
  async version(): Promise<string> {
    const { getVersion } = await import('@tauri-apps/api/app');
    return getVersion();
  },
};

/** Telegram from the desktop app: sent by the app itself (see src-tauri/src/telegram.rs). */
export const desktopTelegram = {
  async send(token: string, chatId: string, text: string): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('telegram_send', { token, chatId, text });
  },
  async chats(token: string): Promise<{ id: string; name: string }[]> {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke('telegram_chats', { token });
  },
};
