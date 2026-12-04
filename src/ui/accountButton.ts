import type { StatusLine } from '../app/status';
import { shortSourceName } from '../alerts/chartAlerts';
import { PROVIDERS, type DataProvider } from '../providers';
import { confirmDialog } from './confirmDialog';

/**
 * The button next to the symbol for sources that need signing in (cTrader): "Connect cTrader",
 * or the account's name once signed in (click to disconnect).
 * `changed` runs after signing in or out of the chart's source, to load (or clear) the chart.
 * Returns a function that shows the right button for the current source.
 */
export function setupAccountButton(
  button: HTMLButtonElement,
  provider: () => DataProvider,
  status: StatusLine,
  changed: () => void,
): () => void {
  const sync = (): void => {
    const p = provider();
    const account = p.account;
    button.classList.toggle('hidden', !account);
    if (!account) return;
    const name = shortSourceName(p.id);
    const connected = account.isConnected();
    button.textContent = connected ? (account.label() ?? name) : `Connect ${name}`;
    button.classList.toggle('account-chip', connected);
    button.classList.toggle('account-connect', !connected);
    button.dataset.tip = connected ? `Signed in to ${name}. Click to disconnect.` : `Sign in with your ${name} ID in your browser`;
    button.removeAttribute('title');
  };

  const connect = async (): Promise<void> => {
    const p = provider();
    const account = p.account;
    if (!account) return;
    const name = shortSourceName(p.id);
    button.disabled = true;
    status.set(`Sign in to ${name} in your browser, then come back here…`);
    try {
      await account.connect();
      sync();
      status.set(`Connected: ${account.label() ?? name}`);
      changed();
    } catch (err) {
      status.error(err);
    } finally {
      button.disabled = false;
    }
  };

  button.addEventListener('click', () => {
    const p = provider();
    const account = p.account;
    if (!account) return;
    if (!account.isConnected()) return void connect();
    void confirmDialog({
      title: `Disconnect ${account.label() ?? shortSourceName(p.id)}?`,
      message: `ChartDesk will forget this sign-in. Your drawings stay; connect again any time to see these charts.`,
      confirmLabel: 'Disconnect',
    }).then((ok) => {
      if (ok) account.disconnect();
    });
  });

  for (const p of PROVIDERS) {
    p.account?.onChange(() => {
      if (p !== provider()) return;
      sync();
      if (!p.account!.isConnected()) changed(); // shows the "connect" message
    });
  }

  return sync;
}
