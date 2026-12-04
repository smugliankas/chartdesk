//! Keeping alerts working after the window is closed.
//!
//! Alerts are checked by the app itself, on the live prices it receives, so they only work
//! while it runs. When the window is closed while alerts are waiting (and the person has not
//! turned this off in Settings), the app hides the window instead of quitting and stays in the
//! menu bar (macOS) or the notification area (Windows), with an icon to open it again or quit.
//! With no alert waiting, closing the window quits as usual.

use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, State, WebviewWindow, Wry};

/// What the page last said: how many alerts are waiting, and whether to keep running for them.
#[derive(Default)]
pub struct Background {
    state: Mutex<(usize, bool)>,
    tray: Mutex<Option<TrayIcon<Wry>>>,
}

/// Whether closing the window should leave the app running in the background.
pub fn keep_running(alerts: usize, enabled: bool) -> bool {
    enabled && alerts > 0
}

/// The tray icon's tooltip.
pub fn tooltip(alerts: usize) -> String {
    match alerts {
        0 => "ChartDesk".into(),
        1 => "ChartDesk: watching 1 alert".into(),
        n => format!("ChartDesk: watching {n} alerts"),
    }
}

/// The page tells how many alerts are waiting and whether background running is on.
#[tauri::command]
pub fn background_state(state: State<'_, Background>, alerts: usize, enabled: bool) {
    *state.state.lock().unwrap() = (alerts, enabled);
    if let Some(tray) = state.tray.lock().unwrap().as_ref() {
        let _ = tray.set_tooltip(Some(tooltip(alerts)));
    }
}

/// Makes the (hidden) tray icon: click it, or "Open ChartDesk", to bring the window back.
pub fn create_tray(app: &AppHandle) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "Open ChartDesk", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit ChartDesk", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;

    let builder = TrayIconBuilder::with_id("main")
        .menu(&menu)
        .tooltip("ChartDesk")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            // Windows: a click on the icon opens the window (the menu is on a right-click).
            // macOS: a click opens the menu, as menu bar icons do.
            if cfg!(not(target_os = "macos")) {
                if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                    show_window(tray.app_handle());
                }
            }
        });

    // macOS draws menu bar icons in one color from the icon's shape (a "template"): the sun
    // alone, 44×44 raw RGBA pixels (icons/tray.rgba, from icons/tray.png) so no image decoder
    // is needed. Windows shows the app icon as it is.
    #[cfg(target_os = "macos")]
    let builder = builder
        .icon(tauri::image::Image::new(include_bytes!("../icons/tray.rgba"), 44, 44))
        .icon_as_template(true)
        .show_menu_on_left_click(true);
    #[cfg(not(target_os = "macos"))]
    let builder = match app.default_window_icon() {
        Some(icon) => builder.icon(icon.clone()),
        None => builder,
    }
    .show_menu_on_left_click(false);

    let tray = builder.build(app)?;
    tray.set_visible(false)?;
    *app.state::<Background>().tray.lock().unwrap() = Some(tray);
    Ok(())
}

/// The window was asked to close: hide it and stay in the tray if alerts are waiting.
/// Returns true when it was hidden (the close must not go on).
pub fn hide_on_close(window: &WebviewWindow) -> bool {
    let app = window.app_handle();
    let state = app.state::<Background>();
    let (alerts, enabled) = *state.state.lock().unwrap();
    if !keep_running(alerts, enabled) {
        return false;
    }
    let _ = window.hide();
    if let Some(tray) = state.tray.lock().unwrap().as_ref() {
        let _ = tray.set_tooltip(Some(tooltip(alerts)));
        let _ = tray.set_visible(true);
    }
    true
}

/// Brings the window back (from the tray, or the Dock on macOS).
pub fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    if let Some(tray) = app.state::<Background>().tray.lock().unwrap().as_ref() {
        let _ = tray.set_visible(false);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_running_only_for_waiting_alerts_and_when_allowed() {
        assert!(keep_running(2, true));
        assert!(!keep_running(0, true));
        assert!(!keep_running(3, false));
    }

    #[test]
    fn tooltip_counts_alerts() {
        assert_eq!(tooltip(0), "ChartDesk");
        assert_eq!(tooltip(1), "ChartDesk: watching 1 alert");
        assert_eq!(tooltip(4), "ChartDesk: watching 4 alerts");
    }
}
