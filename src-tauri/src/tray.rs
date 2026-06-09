//! Tray icon setup for the desktop build.
//!
//! Simplified design:
//! - Left-click tray icon: shows and focuses the main window.
//! - Right-click tray icon: shows a minimal menu with only Exit.

#![cfg(desktop)]

use tauri::{menu::MenuBuilder, tray::TrayIconBuilder, AppHandle, Manager};

pub const TRAY_ID: &str = "main-tray";
pub const MENU_ID_EXIT: &str = "tray-exit";

/// Tray icon bytes — cropped to remove excess transparent margins so the
/// icon appears larger in the macOS menu bar.
const TRAY_ICON_BYTES: &[u8] = include_bytes!("../icons/tray-icon.png");

/// Creates the tray icon. No menu is attached for left-click;
/// a minimal menu is built for right-click.
pub fn init_tray(app: &AppHandle) -> tauri::Result<()> {
    let handle = app.clone();

    // Minimal right-click menu: only Exit.
    let menu = MenuBuilder::new(&handle)
        .text(MENU_ID_EXIT, "Exit")
        .build()?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .menu(&menu)
        .show_menu_on_left_click(false) // left-click shows window, not menu
        .tooltip("AiLex");

    // Use the dedicated tray icon (cropped, larger content ratio).
    match tauri::image::Image::from_bytes(TRAY_ICON_BYTES) {
        Ok(tray_icon) => {
            builder = builder.icon(tray_icon);
        }
        Err(err) => {
            eprintln!("Failed to load tray icon: {}. Falling back to default.", err);
            if let Some(icon) = app.default_window_icon() {
                builder = builder.icon(icon.clone());
            }
        }
    }

    let tray = builder.build(&handle)?;

    // Handle left-click: show/focus main window.
    tray.on_tray_icon_event(|tray, event| {
        use tauri::tray::TrayIconEvent;
        if let TrayIconEvent::Click { .. } = event {
            if let Some(window) = tray.app_handle().get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }
    });

    Ok(())
}

/// Registers a global menu event handler for the right-click tray menu.
pub fn register_menu_handler(app: &AppHandle) {
    app.on_menu_event(|app_handle, event| {
        if event.id() == MENU_ID_EXIT {
            app_handle.exit(0);
        }
    });
}
