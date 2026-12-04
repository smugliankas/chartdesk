import { describe, expect, it } from 'vitest';
// @ts-expect-error: Node's own module; the app's type check leaves out Node's types
import { readdirSync, readFileSync } from 'node:fs';

// The Content Security Policy (src-tauri/tauri.conf.json) must let the app reach every data
// source it talks to. A source like "wss://live.ctraderapi.com" allows only the standard port,
// so an address with its own port (cTrader's :5036) has to be listed with it: v0.7.0 shipped
// without it and cTrader got no data in the desktop app. `npm run desktop` doesn't show this
// (it loads the page from Vite, without the policy), so this test does.

const root = new URL('../', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, root), 'utf8');

const conf = JSON.parse(read('src-tauri/tauri.conf.json'));
/** The web build adds Telegram, which the browser version calls itself (vite.config.ts). */
const WEB_ONLY = ['https://api.telegram.org'];

/** The addresses in the code: quoted https:// and wss:// strings in the data sources and alerts. */
function addressesInCode(): string[] {
  const files = [...(readdirSync(new URL('src/providers/', root)) as string[]).map((f) => `src/providers/${f}`), 'src/alerts/telegram.ts'];
  const out = new Set<string>();
  for (const file of files.filter((f) => f.endsWith('.ts'))) {
    for (const m of read(file).matchAll(/['"`]((?:https|wss):\/\/[^'"`\s]+)['"`]/g)) out.add(m[1]);
  }
  return [...out];
}

const DEFAULT_PORT: Record<string, string> = { 'https:': '443', 'wss:': '443', 'http:': '80', 'ws:': '80' };

/** Whether a CSP host source ("wss://host:port") allows a URL: same scheme, host and port. */
function allows(source: string, url: string): boolean {
  if (!/^[a-z]+:\/\//.test(source)) return false; // 'self', ipc: and the like
  const s = new URL(source);
  const u = new URL(url);
  return s.protocol === u.protocol && s.hostname === u.hostname && (s.port || DEFAULT_PORT[s.protocol]) === (u.port || DEFAULT_PORT[u.protocol]);
}

describe('Content Security Policy', () => {
  for (const [name, csp] of [
    ['desktop', conf.app.security.csp],
    ['desktop (development)', conf.app.security.devCsp],
  ] as const) {
    it(`lets the ${name} app reach every data source`, () => {
      const sources: string[] = [...csp['connect-src'].split(' '), ...WEB_ONLY];
      const addresses = addressesInCode();
      expect(addresses.length).toBeGreaterThan(5);
      const blocked = addresses.filter((url) => !sources.some((s) => allows(s, url)));
      expect(blocked).toEqual([]);
    });
  }

  it('knows a port has to match', () => {
    expect(allows('wss://live.ctraderapi.com', 'wss://live.ctraderapi.com:5036')).toBe(false);
    expect(allows('wss://live.ctraderapi.com:5036', 'wss://live.ctraderapi.com:5036/')).toBe(true);
    expect(allows('https://api.bybit.com', 'https://api.bybit.com/v5/market')).toBe(true);
  });
});
