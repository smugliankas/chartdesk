import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendTelegram, validChat, validToken } from '../src/alerts/telegram';

// Built at run time so no token-shaped string sits in the repo (GitHub's secret scanning flags them).
const TOKEN = `${'1'.repeat(9)}:${'test_'.repeat(7)}`;

describe('Telegram', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('takes only real-looking tokens and chat ids', () => {
    expect(validToken(TOKEN)).toBe(true);
    expect(validToken(`${TOKEN}/../getMe`)).toBe(false);
    expect(validToken('abc:def')).toBe(false);
    expect(validChat('123456')).toBe(true);
    expect(validChat('-1001234567890')).toBe(true);
    expect(validChat('@my_channel')).toBe(true);
    expect(validChat('12a')).toBe(false);
    expect(validChat('@bad name')).toBe(false);
  });

  it('sends from the page straight to Telegram, and never shows the token in an error', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ ok: true, result: {} })));
    vi.stubGlobal('fetch', fetch);
    await sendTelegram(TOKEN, '42', 'hello');
    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
    expect(JSON.parse(String(init.body))).toMatchObject({ chat_id: '42', text: 'hello' });

    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: false, description: `Unauthorized for ${TOKEN}` }), { status: 401 })));
    await expect(sendTelegram(TOKEN, '42', 'hello')).rejects.toThrow('Telegram: Unauthorized for <token>');
  });

  it('refuses a bad token or chat before sending anything', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    await expect(sendTelegram('nope', '42', 'x')).rejects.toThrow(/bot token/);
    await expect(sendTelegram(TOKEN, 'x y', 'x')).rejects.toThrow(/chat id/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
