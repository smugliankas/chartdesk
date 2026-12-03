/**
 * Alerts to Telegram, through the person's own bot (made with @BotFather). Messages go from
 * this computer straight to Telegram: in the desktop app the app sends them, in a browser the
 * page does (if Telegram lets it). The token is kept only here, and is left out of backups.
 */

import { desktopTelegram, IS_DESKTOP } from '../desktop';

export interface TelegramSettings {
  token: string;
  chatId: string;
  /** Fired alerts are sent. */
  enabled: boolean;
}

export const TELEGRAM_KEY = 'chartdesk:telegram';
const API = 'https://api.telegram.org';
/** Telegram takes about one message a second per chat: alerts that fire together are queued. */
const GAP_MS = 1100;
/** More than this many waiting and the oldest are dropped (a burst of alerts on a fast move). */
const MAX_QUEUE = 20;

export function loadTelegram(): TelegramSettings {
  try {
    const s = JSON.parse(localStorage.getItem(TELEGRAM_KEY) ?? '{}') as Partial<TelegramSettings>;
    return { token: typeof s.token === 'string' ? s.token : '', chatId: typeof s.chatId === 'string' ? s.chatId : '', enabled: s.enabled === true };
  } catch {
    return { token: '', chatId: '', enabled: false };
  }
}

export function saveTelegram(s: TelegramSettings): void {
  try {
    if (!s.token && !s.chatId && !s.enabled) localStorage.removeItem(TELEGRAM_KEY);
    else localStorage.setItem(TELEGRAM_KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked */
  }
}

/** Same rules as the desktop app's check (telegram.rs): a token is "digits:code". */
export function validToken(token: string): boolean {
  return /^\d{1,20}:[A-Za-z0-9_-]{30,100}$/.test(token);
}

/** A chat id: a number (negative for groups), or @name for a public channel. */
export function validChat(chat: string): boolean {
  return /^-?\d{1,20}$/.test(chat) || /^@[A-Za-z0-9_]{1,32}$/.test(chat);
}

/** One Bot API call from the page. A token never shows in an error. */
async function callFromPage<T>(token: string, method: string, body: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Telegram couldn't be reached from this browser. The desktop app sends to Telegram directly.");
  }
  const reply = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string };
  if (!reply.ok || reply.result === undefined) throw new Error(`Telegram: ${reply.description ?? `error ${res.status}`}`.replaceAll(token, '<token>'));
  return reply.result;
}

export async function sendTelegram(token: string, chatId: string, text: string): Promise<void> {
  if (!validToken(token)) throw new Error("That doesn't look like a bot token (it is a number, a colon, then a long code).");
  if (!validChat(chatId)) throw new Error("That doesn't look like a chat id (a number, or @name for a channel).");
  if (IS_DESKTOP) return desktopTelegram.send(token, chatId, text);
  await callFromPage(token, 'sendMessage', { chat_id: chatId, text: text.slice(0, 4096), disable_web_page_preview: true });
}

/** The chats that wrote to the bot lately, newest first. */
export async function findChats(token: string): Promise<{ id: string; name: string }[]> {
  if (!validToken(token)) throw new Error("That doesn't look like a bot token (it is a number, a colon, then a long code).");
  if (IS_DESKTOP) return desktopTelegram.chats(token);
  type Chat = { id: number; title?: string; first_name?: string; username?: string };
  const updates = await callFromPage<{ message?: { chat: Chat }; channel_post?: { chat: Chat } }[]>(token, 'getUpdates', { limit: 100 });
  const out: { id: string; name: string }[] = [];
  for (const u of [...updates].reverse()) {
    const chat = (u.message ?? u.channel_post)?.chat;
    if (!chat || out.some((c) => c.id === String(chat.id))) continue;
    out.push({ id: String(chat.id), name: chat.title ?? chat.first_name ?? (chat.username ? `@${chat.username}` : String(chat.id)) });
  }
  return out;
}

const queue: string[] = [];
let sending = false;

/** Sends a fired alert, if Telegram is set up and on. Failures go to `onError` (once per burst). */
export function notifyTelegram(text: string, onError: (message: string) => void): void {
  const s = loadTelegram();
  if (!s.enabled || !s.token || !s.chatId) return;
  queue.push(text);
  if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
  if (sending) return;
  sending = true;
  void (async () => {
    let failed = false;
    while (queue.length) {
      const next = queue.shift()!;
      try {
        await sendTelegram(s.token, s.chatId, next);
      } catch (e) {
        if (!failed) onError(e instanceof Error ? e.message : String(e));
        failed = true;
      }
      if (queue.length) await new Promise((r) => setTimeout(r, GAP_MS));
    }
    sending = false;
  })();
}
