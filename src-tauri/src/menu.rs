//! The macOS menu bar. Tauri's default menu gives ⌘W to "Close Window", and a menu's key
//! wins over the page, so ⌘W would close the app instead of a chart tab. This is the same
//! menu with "Close Window" on ⇧⌘W, as in browsers and other apps with tabs; ⌘W, ⌘T, ⌘1…⌘9
//! and Ctrl+Tab reach the page, which handles them (src/ui/tabKeys.ts). Windows has no menu
//! bar, so nothing there takes these keys.

use tauri::menu::{AboutMetadata, Menu, MenuItem, PredefinedMenuItem, Submenu, HELP_SUBMENU_ID, WINDOW_SUBMENU_ID};
use tauri::{AppHandle, Manager, Runtime};

/// The menu item that closes the window (the red button does the same).
pub const CLOSE_WINDOW: &str = "close-window";
/// Its key: not ⌘W, which closes a chart tab.
pub const CLOSE_WINDOW_KEY: &str = "Shift+CmdOrCtrl+W";

pub fn app_menu<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let pkg = app.package_info();
    let config = app.config();
    let about = AboutMetadata {
        name: Some(pkg.name.clone()),
        version: Some(pkg.version.to_string()),
        copyright: config.bundle.copyright.clone(),
        authors: config.bundle.publisher.clone().map(|p| vec![p]),
        ..Default::default()
    };
    // In File with its key, and in Window as macOS apps have it.
    let close_window = |key: Option<&str>| MenuItem::with_id(app, CLOSE_WINDOW, "Close Window", true, key);

    Menu::with_items(
        app,
        &[
            &Submenu::with_items(
                app,
                pkg.name.clone(),
                true,
                &[
                    &PredefinedMenuItem::about(app, None, Some(about))?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::services(app, None)?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::hide(app, None)?,
                    &PredefinedMenuItem::hide_others(app, None)?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::quit(app, None)?,
                ],
            )?,
            &Submenu::with_items(app, "File", true, &[&close_window(Some(CLOSE_WINDOW_KEY))?])?,
            &Submenu::with_items(
                app,
                "Edit",
                true,
                &[
                    &PredefinedMenuItem::undo(app, None)?,
                    &PredefinedMenuItem::redo(app, None)?,
                    &PredefinedMenuItem::separator(app)?,
                    &PredefinedMenuItem::cut(app, None)?,
                    &PredefinedMenuItem::copy(app, None)?,
                    &PredefinedMenuItem::paste(app, None)?,
                    &PredefinedMenuItem::select_all(app, None)?,
                ],
            )?,
            &Submenu::with_items(app, "View", true, &[&PredefinedMenuItem::fullscreen(app, None)?])?,
            &Submenu::with_id_and_items(
                app,
                WINDOW_SUBMENU_ID,
                "Window",
                true,
                &[
                    &PredefinedMenuItem::minimize(app, None)?,
                    &PredefinedMenuItem::maximize(app, None)?,
                    &PredefinedMenuItem::separator(app)?,
                    &close_window(None)?,
                ],
            )?,
            &Submenu::with_id_and_items(app, HELP_SUBMENU_ID, "Help", true, &[])?,
        ],
    )
}

/// "Close Window" from the menu: as the red button, so alerts waiting keep the app in the
/// background (background.rs).
pub fn on_menu_event<R: Runtime>(app: &AppHandle<R>, id: &str) {
    if id == CLOSE_WINDOW {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.close();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::CLOSE_WINDOW_KEY;

    #[test]
    fn close_window_leaves_cmd_w_to_the_tabs() {
        assert_ne!(CLOSE_WINDOW_KEY, "CmdOrCtrl+W");
        assert!(CLOSE_WINDOW_KEY.contains("Shift"));
    }
}
