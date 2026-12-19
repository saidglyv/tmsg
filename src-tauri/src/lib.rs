// Desktop-only modules (`tray-icon`, `global-shortcut`, `autostart`, `window-state`)
// are isolated behind target cfg guards so Android builds compile without desktop symbols.
#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod desktop {
    use serde::{Deserialize, Serialize};
    use std::{fs, io::Write, path::Path, sync::Mutex};
    use tauri::{
        menu::{Menu, MenuItem},
        tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
        App, AppHandle, Emitter, Manager, Window, WindowEvent,
    };
    use tauri_plugin_autostart::{MacosLauncher, ManagerExt as AutostartExt};
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};
    use tauri_plugin_window_state::{AppHandleExt as WindowStateExt, StateFlags};
    use tempfile::NamedTempFile;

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

    const PREFS_FILE: &str = "desktop-prefs.json";

    fn load_prefs(app: &AppHandle) -> DesktopPrefs {
        app.path()
            .app_config_dir()
            .ok()
            .and_then(|dir| fs::read(dir.join(PREFS_FILE)).ok())
            .and_then(|raw| serde_json::from_slice(&raw).ok())
            .unwrap_or_default()
    }

    fn write_prefs(dir: &Path, prefs: &DesktopPrefs) -> std::io::Result<()> {
        fs::create_dir_all(dir)?;
        let mut temp = NamedTempFile::new_in(dir)?;
        temp.write_all(&serde_json::to_vec_pretty(prefs).map_err(std::io::Error::other)?)?;
        temp.as_file().sync_all()?;
        // Same-directory persist atomically replaces an existing file on Windows too.
        temp.persist(dir.join(PREFS_FILE)).map_err(|e| e.error)?;
        Ok(())
    }

    fn save_prefs(app: &AppHandle, prefs: &DesktopPrefs) -> Result<(), String> {
        let dir = app.path().app_config_dir().map_err(|e| e.to_string())?;
        write_prefs(&dir, prefs).map_err(|e| format!("Failed to save desktop preferences: {e}"))
    }

    fn parse_shortcut(value: &str) -> Result<Shortcut, String> {
        let shortcut = value.trim().parse::<Shortcut>().map_err(|e| e.to_string())?;
        // Match the recorder in DesktopSettings. Shift alone still allows ordinary typing.
        if shortcut.mods.difference(Modifiers::SHIFT).is_empty() {
            return Err("Global shortcuts require Ctrl, Alt or Meta".into());
        }
        Ok(shortcut)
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

        let mut initial_prefs = load_prefs(app.handle());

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

        if parse_shortcut(&initial_prefs.global_shortcut).is_err() {
            initial_prefs.global_shortcut = DEFAULT_SHORTCUT.into();
        }
        let shortcut = initial_prefs.global_shortcut.trim();
        if let Err(err) = app.global_shortcut().register(shortcut) {
            eprintln!("Warning: failed to register global shortcut {shortcut}: {err}");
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
        let next = DesktopPrefs {
            close_to_tray: enabled,
            ..prefs.clone()
        };
        save_prefs(&app, &next)?;
        *prefs = next;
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
        let next = DesktopPrefs {
            start_minimized: enabled,
            ..prefs.clone()
        };
        save_prefs(&app, &next)?;
        *prefs = next;
        Ok(())
    }

    #[tauri::command]
    pub fn desktop_set_always_on_top(
        app: AppHandle,
        state: tauri::State<'_, DesktopState>,
        enabled: bool,
    ) -> Result<(), String> {
        let mut prefs = state
            .prefs
            .lock()
            .map_err(|_| "Failed to lock desktop state".to_string())?;
        let window = app
            .get_webview_window("main")
            .ok_or("Main window unavailable")?;
        let next = DesktopPrefs {
            always_on_top: enabled,
            ..prefs.clone()
        };
        window.set_always_on_top(enabled).map_err(|e| e.to_string())?;
        if let Err(err) = save_prefs(&app, &next) {
            window
                .set_always_on_top(prefs.always_on_top)
                .map_err(|rollback| format!("{err}. Rollback failed: {rollback}"))?;
            return Err(err);
        }
        *prefs = next;
        Ok(())
    }

    #[tauri::command]
    pub fn desktop_set_global_shortcut(
        app: AppHandle,
        state: tauri::State<'_, DesktopState>,
        shortcut: String,
    ) -> Result<String, String> {
        let normalized = shortcut.trim().to_string();
        let key = parse_shortcut(&normalized)?;
        let mut prefs = state
            .prefs
            .lock()
            .map_err(|_| "Failed to lock desktop state".to_string())?;
        let next = DesktopPrefs {
            global_shortcut: normalized.clone(),
            ..prefs.clone()
        };
        let manager = app.global_shortcut();
        let previous = parse_shortcut(&prefs.global_shortcut)?;
        let was_active = manager.is_registered(previous);
        if was_active && previous.id() == key.id() {
            save_prefs(&app, &next)?;
        } else {
            // Keep the previous binding until the OS accepts the new one.
            manager.register(key).map_err(|e| e.to_string())?;
            let undo_registration = |err: String| match manager.unregister(key) {
                Ok(()) => err,
                Err(rollback) => format!("{err}. Rollback failed: {rollback}"),
            };
            if was_active {
                manager
                    .unregister(previous)
                    .map_err(|e| undo_registration(e.to_string()))?;
            }
            if let Err(err) = save_prefs(&app, &next) {
                let err = undo_registration(err);
                if was_active {
                    manager.register(previous).map_err(|rollback| {
                        format!("{err}. Failed to restore shortcut: {rollback}")
                    })?;
                }
                return Err(err);
            }
        }
        *prefs = next;
        Ok(normalized)
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn shortcut_requires_a_modifier_and_a_key() {
            for invalid in ["", "T", "Shift+T", "Ctrl+", "Alt+Shift", "Alt+X+Y"] {
                assert!(parse_shortcut(invalid).is_err(), "{invalid}");
            }
            for valid in [DEFAULT_SHORTCUT, " Ctrl+K ", "Alt+F2"] {
                assert!(parse_shortcut(valid).is_ok(), "{valid}");
            }
        }

        #[test]
        fn preferences_replace_the_file_and_report_io_errors() {
            let dir = tempfile::tempdir().unwrap();
            let mut prefs = DesktopPrefs::default();
            write_prefs(dir.path(), &prefs).unwrap();
            prefs.start_minimized = true;
            write_prefs(dir.path(), &prefs).unwrap();
            let path = dir.path().join(PREFS_FILE);
            assert!(write_prefs(&path, &prefs).is_err());
            let saved: DesktopPrefs = serde_json::from_slice(&fs::read(path).unwrap()).unwrap();
            assert!(saved.start_minimized);
            assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
        }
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
