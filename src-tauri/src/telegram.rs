//! Telegram alerts through the person's own bot. The app sends them (a browser page may be
//! stopped by cross-origin rules). The bot's token stays on this computer: it comes with each
//! call from the app's own storage, goes only to api.telegram.org, and never appears in an
//! error message.

use serde::{Deserialize, Serialize};
use serde_json::json;
use std::time::Duration;

const API: &str = "https://api.telegram.org";
/// Telegram's limit for one message.
const MAX_TEXT: usize = 4096;

/// A bot token as @BotFather gives it: the bot's number, a colon, then letters, digits, - and _.
fn check_token(token: &str) -> Result<(), String> {
    let ok = match token.split_once(':') {
        Some((id, secret)) => {
            !id.is_empty()
                && id.len() <= 20
                && id.bytes().all(|b| b.is_ascii_digit())
                && (30..=100).contains(&secret.len())
                && secret.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
        }
        None => false,
    };
    if ok {
        Ok(())
    } else {
        Err("That doesn't look like a bot token (it is a number, a colon, then a long code).".into())
    }
}

/// A chat id (a number, negative for groups) or a public channel's @name.
fn check_chat(chat: &str) -> Result<(), String> {
    let digits = chat.strip_prefix('-').unwrap_or(chat);
    let number = !digits.is_empty() && digits.len() <= 20 && digits.bytes().all(|b| b.is_ascii_digit());
    let channel = chat.len() > 1
        && chat.len() <= 33
        && chat.starts_with('@')
        && chat[1..].bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_');
    if number || channel {
        Ok(())
    } else {
        Err("That doesn't look like a chat id (a number, or @name for a channel).".into())
    }
}

#[derive(Deserialize)]
struct Reply<T> {
    ok: bool,
    result: Option<T>,
    description: Option<String>,
}

/// Calls one Bot API method. Errors never carry the token.
fn call<T: for<'de> Deserialize<'de>>(token: &str, method: &str, body: serde_json::Value) -> Result<T, String> {
    let hide = |text: String| text.replace(token, "<token>");
    let response = ureq::post(&format!("{API}/bot{token}/{method}"))
        .timeout(Duration::from_secs(15))
        .send_json(body);
    let reply: Reply<T> = match response {
        Ok(r) => r.into_json().map_err(|e| hide(format!("Unexpected answer from Telegram: {e}")))?,
        // Telegram answers mistakes (wrong token, unknown chat) with an error status and a reason.
        Err(ureq::Error::Status(code, r)) => r.into_json().unwrap_or(Reply { ok: false, result: None, description: Some(format!("error {code}")) }),
        Err(ureq::Error::Transport(t)) => return Err(hide(format!("Couldn't reach Telegram: {}", t.kind()))),
    };
    match (reply.ok, reply.result) {
        (true, Some(result)) => Ok(result),
        _ => Err(hide(format!("Telegram: {}", reply.description.unwrap_or_else(|| "no answer".into())))),
    }
}

/// Sends a message to a chat.
#[tauri::command]
pub async fn telegram_send(token: String, chat_id: String, text: String) -> Result<(), String> {
    check_token(&token)?;
    check_chat(&chat_id)?;
    let text: String = text.chars().take(MAX_TEXT).collect();
    tauri::async_runtime::spawn_blocking(move || {
        call::<serde_json::Value>(&token, "sendMessage", json!({ "chat_id": chat_id, "text": text, "disable_web_page_preview": true })).map(|_| ())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[derive(Serialize)]
pub struct Chat {
    id: String,
    name: String,
}

#[derive(Deserialize)]
struct Update {
    message: Option<Message>,
    channel_post: Option<Message>,
}

#[derive(Deserialize)]
struct Message {
    chat: TgChat,
}

#[derive(Deserialize)]
struct TgChat {
    id: i64,
    title: Option<String>,
    first_name: Option<String>,
    username: Option<String>,
}

/// The chats that wrote to the bot lately (newest first), to find one's own chat id without
/// looking it up: message the bot, then ask here.
#[tauri::command]
pub async fn telegram_chats(token: String) -> Result<Vec<Chat>, String> {
    check_token(&token)?;
    tauri::async_runtime::spawn_blocking(move || {
        let updates: Vec<Update> = call(&token, "getUpdates", json!({ "limit": 100, "allowed_updates": ["message", "channel_post"] }))?;
        let mut chats: Vec<Chat> = Vec::new();
        for m in updates.into_iter().rev().filter_map(|u| u.message.or(u.channel_post)) {
            let id = m.chat.id.to_string();
            if chats.iter().any(|c| c.id == id) {
                continue;
            }
            let name = m.chat.title.or(m.chat.first_name).or(m.chat.username.map(|u| format!("@{u}"))).unwrap_or_else(|| id.clone());
            chats.push(Chat { id, name });
        }
        Ok(chats)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tokens() {
        // Built at run time so no token-shaped string sits in the repo (GitHub's secret scanning flags them).
        let secret = "test_".repeat(7);
        let token = format!("{}:{}", "1".repeat(9), secret);
        assert!(check_token(&token).is_ok());
        assert!(check_token(&format!("{token}/../x")).is_err());
        assert!(check_token(&format!("abc:{secret}")).is_err());
        assert!(check_token("123456789").is_err());
        assert!(check_token("123:short").is_err());
    }

    #[test]
    fn chats() {
        assert!(check_chat("123456").is_ok());
        assert!(check_chat("-1001234567890").is_ok());
        assert!(check_chat("@my_channel").is_ok());
        assert!(check_chat("12a").is_err());
        assert!(check_chat("@bad name").is_err());
        assert!(check_chat("").is_err());
        assert!(check_chat("-").is_err());
    }
}
