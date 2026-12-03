import { findChats, loadTelegram, saveTelegram, sendTelegram, validChat, validToken } from '../alerts/telegram';
import { IS_DESKTOP } from '../desktop';

/** Settings → Telegram: the bot's token, the chat, on/off, and a test message. */
export function setupTelegramSettings(): HTMLElement {
  const section = document.createElement('section');
  section.innerHTML = `
    <h3>Telegram</h3>
    <p class="hint">Fired alerts also come to Telegram, through a bot of your own. They are sent while ChartDesk is open${
      IS_DESKTOP ? ' (the desktop app can stay in the background)' : ''
    }.</p>
    <ol class="tg-steps hint">
      <li>In Telegram, open <b>@BotFather</b>, send <code>/newbot</code> and follow it. Copy the token it gives you.</li>
      <li>Paste the token below, then send any message to your new bot.</li>
      <li>Press <b>Find my chat</b>, then <b>Send a test</b>.</li>
    </ol>
    <label class="tg-field">Bot token
      <input type="password" class="tg-token" spellcheck="false" autocomplete="off" placeholder="123456789:AA…" />
    </label>
    <div class="tg-row">
      <label class="tg-field">Chat id
        <input type="text" class="tg-chat" spellcheck="false" autocomplete="off" placeholder="Found for you, or type it" />
      </label>
      <button type="button" class="tg-find">Find my chat</button>
    </div>
    <div class="settings-row">
      <label><input type="checkbox" class="tg-enabled" /> Send alerts to Telegram</label>
    </div>
    <div class="settings-row">
      <button type="button" class="tg-test">Send a test</button>
      <button type="button" class="tg-forget">Remove</button>
    </div>
    <p class="hint tg-status" role="status"></p>
    <p class="hint">The token stays on this computer: it is not in backups, and goes only to Telegram.</p>`;

  const token = section.querySelector<HTMLInputElement>('.tg-token')!;
  const chat = section.querySelector<HTMLInputElement>('.tg-chat')!;
  const enabled = section.querySelector<HTMLInputElement>('.tg-enabled')!;
  const status = section.querySelector<HTMLElement>('.tg-status')!;
  const say = (text: string, bad = false) => {
    status.textContent = text;
    status.classList.toggle('bad', bad);
  };

  const fill = () => {
    const s = loadTelegram();
    token.value = s.token;
    chat.value = s.chatId;
    enabled.checked = s.enabled;
  };
  const store = () => saveTelegram({ token: token.value.trim(), chatId: chat.value.trim(), enabled: enabled.checked });
  fill();

  token.addEventListener('change', () => {
    store();
    say(token.value.trim() && !validToken(token.value.trim()) ? "That doesn't look like a bot token (a number, a colon, then a long code)." : '', true);
  });
  chat.addEventListener('change', () => {
    store();
    say(chat.value.trim() && !validChat(chat.value.trim()) ? "That doesn't look like a chat id (a number, or @name for a channel)." : '', true);
  });
  enabled.addEventListener('change', () => {
    if (enabled.checked && (!validToken(token.value.trim()) || !validChat(chat.value.trim()))) {
      enabled.checked = false;
      say('Add the bot token and the chat id first.', true);
      return;
    }
    store();
    say(enabled.checked ? 'Alerts will come to Telegram.' : 'Alerts will not be sent to Telegram.');
  });

  section.querySelector('.tg-find')!.addEventListener('click', async () => {
    say('Looking…');
    try {
      const chats = await findChats(token.value.trim());
      if (chats.length === 0) {
        say('No messages yet: send any message to your bot in Telegram, then press Find my chat again.', true);
        return;
      }
      chat.value = chats[0].id;
      store();
      say(chats.length === 1 ? `Found: ${chats[0].name}.` : `Found ${chats.length} chats; using the latest, ${chats[0].name}.`);
    } catch (e) {
      say(e instanceof Error ? e.message : String(e), true);
    }
  });

  section.querySelector('.tg-test')!.addEventListener('click', async () => {
    store();
    say('Sending…');
    try {
      await sendTelegram(token.value.trim(), chat.value.trim(), 'ChartDesk: test message. Alerts will arrive here.');
      say('Sent. Check Telegram.');
    } catch (e) {
      say(e instanceof Error ? e.message : String(e), true);
    }
  });

  section.querySelector('.tg-forget')!.addEventListener('click', () => {
    saveTelegram({ token: '', chatId: '', enabled: false });
    fill();
    say('Removed from this computer.');
  });

  return section;
}
