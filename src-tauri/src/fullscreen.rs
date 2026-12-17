//! macOS: tells the page the moment full screen starts to begin or to end.
//!
//! The tab row leaves room for the traffic lights except in full screen, where they are gone.
//! Leaving full screen brings the lights back as soon as the animation starts, while the window
//! still reports full screen (and sends its resize) only once the animation has ended, about a
//! second later. AppKit's "will enter" and "will exit" notifications come at the start, so the
//! page can make room before the lights appear (windowFrame.ts).

use std::ptr::NonNull;

use block2::RcBlock;
use objc2_app_kit::{NSWindow, NSWindowWillEnterFullScreenNotification, NSWindowWillExitFullScreenNotification};
use objc2_foundation::{NSNotification, NSNotificationCenter};
use tauri::{Emitter, WebviewWindow};

/// The event the page listens for; its payload is true when entering, false when leaving.
pub const EVENT: &str = "fullscreen-will-change";

pub fn watch(window: &WebviewWindow) {
    let Ok(ptr) = window.ns_window() else { return };
    // SAFETY: Tauri hands out the window's own NSWindow, alive as long as the window.
    let ns_window: &NSWindow = unsafe { &*(ptr as *const NSWindow) };
    let center = NSNotificationCenter::defaultCenter();
    // SAFETY: AppKit's notification names are constant strings.
    let names = unsafe { [(NSWindowWillEnterFullScreenNotification, true), (NSWindowWillExitFullScreenNotification, false)] };
    for (name, entering) in names {
        let target = window.clone();
        let block = RcBlock::new(move |_: NonNull<NSNotification>| {
            let _ = target.emit(EVENT, entering);
        });
        // SAFETY: the object is the NSWindow itself; with no queue the block runs on the
        // thread that posts, AppKit's main thread.
        let observer = unsafe {
            center.addObserverForName_object_queue_usingBlock(Some(name), Some(ns_window.as_ref()), None, &block)
        };
        // Kept for the app's lifetime: there is one main window and it is never destroyed.
        std::mem::forget(observer);
    }
}
