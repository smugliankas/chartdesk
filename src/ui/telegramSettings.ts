import { findChats, loadTelegram, saveTelegram, sendTelegram, validChat, validToken } from '../alerts/telegram';
import { IS_DESKTOP } from '../desktop';
import { t } from '../i18n';

/** Settings → Telegram: the bot's token, the chat, on/off, and a test message. */
export function setupTelegramSettings(): HTMLElement {
  const section = document.createElement('section');
  section.innerHTML = `
    <h3>Telegram</h3>
    <p class="hint">${t(IS_DESKTOP ? 'settings.tgHintDesktop' : 'settings.tgHint')}</p>
    <ol class="tg-steps hint">
      <li>${t('settings.tgStep1', { bot: '<b>@BotFather</b>', command: '<code>/newbot</code>' })}</li>
      <li>${t('settings.tgStep2')}</li>
      <li>${t('settings.tgStep3', { find: `<b>${t('settings.tgFind')}</b>`, test: `<b>${t('settings.tgTest')}</b>` })}</li>
    </ol>
    <label class="tg-field">${t('settings.tgToken')}
      <input type="password" class="tg-token" spellcheck="false" autocomplete="off" placeholder="123456789:AA…" />
    </label>
    <div class="tg-row">
      <label class="tg-field">${t('settings.tgChat')}
        <input type="text" class="tg-chat" spellcheck="false" autocomplete="off" placeholder="${t('settings.tgChatPlaceholder')}" />
      </label>
      <button type="button" class="tg-find">${t('settings.tgFind')}</button>
    </div>
    <div class="settings-row">
      <label><input type="checkbox" class="tg-enabled" /> ${t('settings.tgEnabled')}</label>
    </div>
    <div class="settings-row">
      <button type="button" class="tg-test">${t('settings.tgTest')}</button>
      <button type="button" class="tg-forget">${t('settings.tgRemove')}</button>
    </div>
    <p class="hint tg-status" role="status"></p>
    <p class="hint">${t('settings.tgTokenStays')}</p>`;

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
    say(token.value.trim() && !validToken(token.value.trim()) ? t('settings.tgBadToken') : '', true);
  });
  chat.addEventListener('change', () => {
    store();
    say(chat.value.trim() && !validChat(chat.value.trim()) ? t('settings.tgBadChat') : '', true);
  });
  enabled.addEventListener('change', () => {
    if (enabled.checked && (!validToken(token.value.trim()) || !validChat(chat.value.trim()))) {
      enabled.checked = false;
      say(t('settings.tgNeedBoth'), true);
      return;
    }
    store();
    say(enabled.checked ? t('settings.tgOn') : t('settings.tgOff'));
  });

  section.querySelector('.tg-find')!.addEventListener('click', async () => {
    say(t('settings.tgLooking'));
    try {
      const chats = await findChats(token.value.trim());
      if (chats.length === 0) {
        say(t('settings.tgNoMessages'), true);
        return;
      }
      chat.value = chats[0].id;
      store();
      say(chats.length === 1 ? t('settings.tgFoundOne', { name: chats[0].name }) : t('settings.tgFoundMany', { n: chats.length, name: chats[0].name }));
    } catch (e) {
      say(e instanceof Error ? e.message : String(e), true);
    }
  });

  section.querySelector('.tg-test')!.addEventListener('click', async () => {
    store();
    say(t('settings.tgSending'));
    try {
      await sendTelegram(token.value.trim(), chat.value.trim(), t('settings.tgTestMessage'));
      say(t('settings.tgSent'));
    } catch (e) {
      say(e instanceof Error ? e.message : String(e), true);
    }
  });

  section.querySelector('.tg-forget')!.addEventListener('click', () => {
    saveTelegram({ token: '', chatId: '', enabled: false });
    fill();
    say(t('settings.tgRemoved'));
  });

  return section;
}
