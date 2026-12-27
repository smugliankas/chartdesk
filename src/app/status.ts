/** The status line under the top bar. */
import { t } from '../i18n';
export interface StatusLine {
  /** Shows a message; `isError` shows it as an error. */
  set(text: string, isError?: boolean): void;
  /** Shows what went wrong. */
  error(err: unknown): void;
  /** The usual line once a chart is on screen (see `readyText`). */
  ready(): void;
  /** What the line says now. */
  readonly text: string;
}

/** A failure as a sentence for the status line. */
export function errorMessage(err: unknown): string {
  if (err instanceof TypeError) return t('app.networkError');
  return err instanceof Error ? err.message : String(err);
}

/**
 * `readyText` is what the line says once a chart has loaded: usually nothing (the legend already
 * names the symbol and timeframe); the line speaks up for loading, errors and messages.
 */
export function createStatusLine(el: HTMLElement, readyText: () => string): StatusLine {
  const set = (text: string, isError = false, resting = false): void => {
    el.textContent = text;
    el.classList.toggle('error', isError);
    // The resting line ("Replay" through a replay): the phone shell's bar says it already.
    el.classList.toggle('resting', resting && text !== '');
  };
  return {
    set,
    error: (err) => set(errorMessage(err), true),
    ready: () => set(readyText(), false, true),
    get text() {
      return el.textContent ?? '';
    },
  };
}
