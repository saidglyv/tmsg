// Desktop-only modules (`tray-icon`, `global-shortcut`, `autostart`, `window-state`)
// are isolated behind target cfg guards so Android builds compile without desktop symbols.
#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod desktop {
    use serde::{Deserialize, Serialize};
    use std::{fs, path::PathBuf, sync::Mutex};
    use tauri::{
        menu::{Menu, MenuItem},
        tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
        App, AppHandle, Emitter, Manager, Window, WindowEvent,
    };
    use tauri_plugin_autostart::{MacosLauncher, ManagerExt as AutostartExt};
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
    use tauri_plugin_window_state::{AppHandleExt as WindowStateExt, StateFlags};

    pub const QUICK_ADD_EVENT: &str = "tmsg://quick-add";
    const DEFAULT_SHORTCUT: &str = "Alt+Shift+T";

    pub fn tracked_window_state_flags() -> StateFlags {
        // Exclude VISIBLE so closing to the system tray never persists a hidden window across restarts.
        StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED | StateFlags::FULLSCREEN
    }

    #[derive(Debug, Clone, Serialize, Deserialize)]
    #[serde(default)]
    pub struct DesktopPrefs {
        pub close_to_tray: bool,
        pub start_minimized: bool,
        pub global_shortcut: String,
        pub always_on_top: bool,
    }

    impl Default for DesktopPrefs {
        fn default() -> Self {
            Self {
                close_to_tray: true,
                start_minimized: false,
                global_shortcut: DEFAULT_SHORTCUT.to_string(),
                always_on_top: false,
            }
        }
    }

    #[derive(Debug, Clone, Serialize)]
    pub struct DesktopStatusResponse {
        pub autostart_enabled: bool,
        pub close_to_tray: bool,
        pub start_minimized: bool,
        pub global_shortcut: String,
        pub always_on_top: bool,
    }

    pub struct DesktopState {
        pub prefs: Mutex<DesktopPrefs>,
    }

    fn prefs_file_path(app: &AppHandle) -> Option<PathBuf> {
        let dir = app.path().app_config_dir().ok()?;
        let _ = fs::create_dir_all(&dir);
        Some(dir.join("desktop-prefs.json"))
    }

    fn load_prefs(app: &AppHandle) -> DesktopPrefs {
        if let Some(path) = prefs_file_path(app) {
            if let Ok(raw) = fs::read_to_string(path) {
                if let Ok(parsed) = serde_json::from_str::<DesktopPrefs>(&raw) {
                    return parsed;
                }
            }
        }
        DesktopPrefs::default()
    }

    fn save_prefs(app: &AppHandle, prefs: &DesktopPrefs) {
        if let Some(path) = prefs_file_path(app) {
            if let Ok(json) = serde_json::to_string_pretty(prefs) {
                let _ = fs::write(path, json);
            }
        }
    }

    pub fn show_and_focus_main_window(app: &AppHandle) {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }

    pub fn setup_desktop(app: &mut App) -> tauri::Result<()> {
        app.handle()
            .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, None))?;

        let initial_prefs = load_prefs(app.handle());

        let open_item = MenuItem::with_id(app, "open", "Open tmsg", true, None::<&str>)?;
        let quick_add_item =
            MenuItem::with_id(app, "quick_add", "Quick Add Task", true, None::<&str>)?;
        let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
        let tray_menu = Menu::with_items(app, &[&open_item, &quick_add_item, &quit_item])?;

        let mut tray_builder = TrayIconBuilder::with_id("main-tray")
            .tooltip("tmsg")
            .menu(&tray_menu)
            .show_menu_on_left_click(false)
            .on_menu_event(|app_handle, event| match event.id.as_ref() {
                "open" => show_and_focus_main_window(app_handle),
                "quick_add" => {
                    show_and_focus_main_window(app_handle);
                    let _ = app_handle.emit(QUICK_ADD_EVENT, ());
                }
                "quit" => {
                    let _ = app_handle.save_window_state(tracked_window_state_flags());
                    app_handle.exit(0);
                }
                _ => {}
            })
            .on_tray_icon_event(|tray, event| {
                if let TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } = event
                {
                    show_and_focus_main_window(tray.app_handle());
                }
            });

        if let Some(icon) = app.default_window_icon() {
            tray_builder = tray_builder.icon(icon.clone());
        }
        tray_builder.build(app)?;

        app.handle().plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app_handle, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        show_and_focus_main_window(app_handle);
                        let _ = app_handle.emit(QUICK_ADD_EVENT, ());
                    }
                })
                .build(),
        )?;

        let shortcut_str = initial_prefs.global_shortcut.trim().to_string();
        if !shortcut_str.is_empty() {
            if let Err(err) = app.global_shortcut().register(shortcut_str.as_str()) {
                eprintln!("Warning: failed to register global shortcut {shortcut_str}: {err}");
            }
        }

        if let Some(window) = app.get_webview_window("main") {
            if initial_prefs.always_on_top {
                let _ = window.set_always_on_top(true);
            }
            if initial_prefs.start_minimized {
                let _ = window.hide();
            }
        }

        app.manage(DesktopState {
            prefs: Mutex::new(initial_prefs),
        });

        Ok(())
    }

    pub fn handle_window_event(window: &Window, event: &WindowEvent) {
        if window.label() == "main" {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let close_to_tray = window
                    .app_handle()
                    .try_state::<DesktopState>()
                    .and_then(|st| st.prefs.lock().ok().map(|p| p.close_to_tray))
                    .unwrap_or(true);

                if close_to_tray {
                    let _ = window.app_handle().save_window_state(tracked_window_state_flags());
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        }
    }

    #[tauri::command]
    pub fn desktop_get_status(
        app: AppHandle,
        state: tauri::State<'_, DesktopState>,
    ) -> Result<DesktopStatusResponse, String> {
        let autostart_enabled = app.autolaunch().is_enabled().unwrap_or(false);
        let prefs = state
            .prefs
            .lock()
            .map_err(|_| "Failed to lock desktop state".to_string())?
            .clone();

        Ok(DesktopStatusResponse {
            autostart_enabled,
            close_to_tray: prefs.close_to_tray,
            start_minimized: prefs.start_minimized,
            global_shortcut: prefs.global_shortcut,
            always_on_top: prefs.always_on_top,
        })
    }

    #[tauri::command]
    pub fn desktop_set_autostart(app: AppHandle, enabled: bool) -> Result<bool, String> {
        let manager = app.autolaunch();
        if enabled {
            manager.enable().map_err(|e| e.to_string())?;
        } else {
            manager.disable().map_err(|e| e.to_string())?;
        }
        manager.is_enabled().map_err(|e| e.to_string())
    }

    #[tauri::command]
    pub fn desktop_set_close_to_tray(
        app: AppHandle,
        state: tauri::State<'_, DesktopState>,
        enabled: bool,
    ) -> Result<(), String> {
        let mut prefs = state
            .prefs
            .lock()
            .map_err(|_| "Failed to lock desktop state".to_string())?;
        prefs.close_to_tray = enabled;
        save_prefs(&app, &prefs);
        Ok(())
    }

    #[tauri::command]
    pub fn desktop_set_start_minimized(
        app: AppHandle,
        state: tauri::State<'_, DesktopState>,
        enabled: bool,
    ) -> Result<(), String> {
        let mut prefs = state
            .prefs
            .lock()
            .map_err(|_| "Failed to lock desktop state".to_string())?;
        prefs.start_minimized = enabled;
        save_prefs(&app, &prefs);
        Ok(())
    }

    #[tauri::command]
    pub fn desktop_set_always_on_top(
        app: AppHandle,
        state: tauri::State<'_, DesktopState>,
        enabled: bool,
    ) -> Result<(), String> {
        if let Some(window) = app.get_webview_window("main") {
            window
                .set_always_on_top(enabled)
                .map_err(|e| e.to_string())?;
        }
        let mut prefs = state
            .prefs
            .lock()
            .map_err(|_| "Failed to lock desktop state".to_string())?;
        prefs.always_on_top = enabled;
        save_prefs(&app, &prefs);
        Ok(())
    }

    #[tauri::command]
    pub fn desktop_set_global_shortcut(
        app: AppHandle,
        state: tauri::State<'_, DesktopState>,
        shortcut: String,
    ) -> Result<String, String> {
        let normalized = shortcut.trim().to_string();
        let previous = state
            .prefs
            .lock()
            .map_err(|_| "Failed to lock desktop state".to_string())?
            .global_shortcut
            .clone();

        let _ = app.global_shortcut().unregister_all();

        if !normalized.is_empty() {
            if let Err(err) = app.global_shortcut().register(normalized.as_str()) {
                if !previous.is_empty() {
                    let _ = app.global_shortcut().register(previous.as_str());
                }
                return Err(format!("Failed to register shortcut '{normalized}': {err}"));
            }
        }

        let mut prefs = state
            .prefs
            .lock()
            .map_err(|_| "Failed to lock desktop state".to_string())?;
        prefs.global_shortcut = normalized.clone();
        save_prefs(&app, &prefs);
        Ok(normalized)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_notification::init())
        .setup(|app| {
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            {
                desktop::setup_desktop(app)?;
            }
            let _ = app;
            Ok(())
        });

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(desktop::tracked_window_state_flags())
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            desktop::desktop_get_status,
            desktop::desktop_set_autostart,
            desktop::desktop_set_close_to_tray,
            desktop::desktop_set_start_minimized,
            desktop::desktop_set_always_on_top,
            desktop::desktop_set_global_shortcut,
        ])
        .on_window_event(|window, event| {
            desktop::handle_window_event(window, event);
        });

    builder
        .run(tauri::generate_context!())
        .expect("error while running tmsg application");
}
