//! ChartDesk desktop app: the same web app in a native window, plus what a browser page
//! can't do on its own: saving files through a real "Save as" dialog, opening links in the
//! person's own browser, signing in to cTrader (see ctrader.rs), updating itself
//! (see updater.rs), sending alerts to Telegram (see telegram.rs) and keeping alerts working
//! in the background after the window is closed (see background.rs).

mod background;
mod ctrader;
#[cfg(target_os = "macos")]
mod fullscreen;
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
mod menu;
mod telegram;
mod updater;

use tauri::ipc::{InvokeBody, Request};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{Manager, PhysicalPosition, PhysicalSize};
use tauri_plugin_dialog::DialogExt;

/// Asks where to save, then writes the bytes there. The bytes come as the raw request body
/// (no JSON round trip), the suggested file name in the `x-file-name` header.
/// Returns false when the person cancels.
#[tauri::command]
async fn save_file(app: tauri::AppHandle, request: Request<'_>) -> Result<bool, String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("save_file expects raw bytes".into());
    };
    let name = request
        .headers()
        .get("x-file-name")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("chartdesk");
    let mut dialog = app.dialog().file().set_file_name(name);
    if let Some((_, ext)) = name.rsplit_once('.') {
        let label = match ext {
            "png" => "PNG image",
            "json" => "ChartDesk backup",
            _ => "File",
        };
        dialog = dialog.add_filter(label, &[ext]);
    }
    // An async command runs off the main thread, so waiting for the dialog here is fine.
    let Some(path) = dialog.blocking_save_file() else {
        return Ok(false);
    };
    let path = path.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, bytes).map_err(|e| format!("Could not save {}: {e}", path.display()))?;
    Ok(true)
}

/// Room left around the window when it has to shrink to fit the screen, in points.
const SCREEN_MARGIN: f64 = 16.0;

/// The window stays hidden until the page has its look (window_ready), so a start never shows
/// a white window with the page's bare text. If the page never says so, it shows anyway.
const SHOW_ANYWAY_AFTER: Duration = Duration::from_secs(4);

/// Whether the window has been shown once (by the page or by the fallback).
#[derive(Default)]
struct Shown(AtomicBool);

fn show_first_time(app: &tauri::AppHandle) {
    if app.state::<Shown>().0.swap(true, Ordering::SeqCst) {
        return;
    }
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    }
}

/// The page calls this once its theme, texts and layout are in place (main.ts).
#[tauri::command]
fn window_ready(app: tauri::AppHandle) {
    show_first_time(&app);
}

/// Where a window of `outer` size goes in a screen's work area (the screen minus the taskbar
/// or Dock and menu bar), all in pixels: shrunk to fit with `margin` around it if it is too
/// big, and centered. Returns the top-left corner and the outer size.
fn fit_in(area_pos: (i32, i32), area_size: (u32, u32), outer: (u32, u32), margin: u32) -> ((i32, i32), (u32, u32)) {
    let w = outer.0.min(area_size.0.saturating_sub(2 * margin)).max(1);
    let h = outer.1.min(area_size.1.saturating_sub(2 * margin)).max(1);
    let x = area_pos.0 + (area_size.0 as i32 - w as i32) / 2;
    let y = area_pos.1 + (area_size.1 as i32 - h as i32) / 2;
    ((x, y), (w, h))
}

/// The window is made 1440×900 points, hidden. On a smaller screen that is taller than the
/// space above the Windows taskbar (a laptop at 125% scaling has about 820 points), so it
/// would open running under the taskbar. Shrink it to the work area and center it there,
/// then show it.
fn fit_to_screen(window: &tauri::WebviewWindow) {
    let (Ok(Some(monitor)), Ok(outer), Ok(inner)) = (window.current_monitor(), window.outer_size(), window.inner_size()) else {
        return;
    };
    let area = monitor.work_area();
    let margin = (SCREEN_MARGIN * monitor.scale_factor()).round() as u32;
    let ((x, y), (w, h)) = fit_in(
        (area.position.x, area.position.y),
        (area.size.width, area.size.height),
        (outer.width, outer.height),
        margin,
    );
    if (w, h) != (outer.width, outer.height) {
        // set_size sets the inner size: take off the title bar and borders.
        let frame = (outer.width.saturating_sub(inner.width), outer.height.saturating_sub(inner.height));
        let _ = window.set_size(PhysicalSize::new(w.saturating_sub(frame.0), h.saturating_sub(frame.1)));
    }
    let _ = window.set_position(PhysicalPosition::new(x, y));
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // macOS: our own menu bar, so ⌘W closes a chart tab, not the window (menu.rs).
    #[cfg(target_os = "macos")]
    let builder = builder.menu(menu::app_menu).on_menu_event(|app, event| menu::on_menu_event(app, event.id.as_ref()));
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(updater::Pending::default())
        .manage(background::Background::default())
        .manage(Shown::default())
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                // The tab row is the title bar. macOS keeps its traffic lights over it
                // (titleBarStyle Overlay in tauri.conf.json); Windows and Linux lose the frame's
                // title bar, and the page draws minimize, maximize and close (windowControls.ts).
                // Before fit_to_screen, so it measures the window without a frame.
                #[cfg(not(target_os = "macos"))]
                let _ = window.set_decorations(false);
                fit_to_screen(&window);
                #[cfg(target_os = "macos")]
                fullscreen::watch(&window);
                // Shown by the page (window_ready), or after SHOW_ANYWAY_AFTER if it never says so.
                let app = app.handle().clone();
                std::thread::spawn(move || {
                    std::thread::sleep(SHOW_ANYWAY_AFTER);
                    show_first_time(&app);
                });
            }
            background::create_tray(app.handle())?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if let Some(webview) = window.app_handle().get_webview_window(window.label()) {
                    if background::hide_on_close(&webview) {
                        api.prevent_close();
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            save_file,
            window_ready,
            ctrader::ctrader_app,
            ctrader::ctrader_login,
            telegram::telegram_send,
            telegram::telegram_chats,
            updater::update_check,
            updater::update_install,
            background::background_state
        ])
        .build(tauri::generate_context!())
        .expect("error while running ChartDesk")
        .run(|app, event| {
            // macOS: clicking the Dock icon brings back a window hidden in the background.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                background::show_window(app);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app, event);
        });
}

#[cfg(test)]
mod tests {
    use super::fit_in;

    #[test]
    fn window_that_fits_is_only_centered() {
        // 1440x900 on a 1920x1040 work area (1080p, 100%, taskbar at the bottom).
        assert_eq!(fit_in((0, 0), (1920, 1040), (1440, 930), 16), ((240, 55), (1440, 930)));
    }

    #[test]
    fn window_taller_than_the_screen_shrinks_above_the_taskbar() {
        // 1080p at 125%: 1800x1162 pixels (with the title bar) on a 1920x1020 work area.
        let ((x, y), (w, h)) = fit_in((0, 0), (1920, 1020), (1800, 1162), 20);
        assert_eq!((w, h), (1800, 980));
        assert_eq!((x, y), (60, 20));
        assert!(y as u32 + h <= 1020);
    }

    #[test]
    fn work_area_offset_is_kept() {
        // A second screen to the right, or a taskbar at the top.
        assert_eq!(fit_in((1920, 40), (1280, 760), (1440, 930), 16), ((1936, 56), (1248, 728)));
    }
}
