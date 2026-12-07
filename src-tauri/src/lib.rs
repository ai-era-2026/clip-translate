mod clip_filter;
mod detect;
mod settings;
mod translate;

use settings::Settings;
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, Manager, WindowEvent, Wry};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

const POLL_INTERVAL: Duration = Duration::from_millis(500);

#[derive(Default)]
struct AppState {
    settings: Mutex<Settings>,
    /// Last clipboard text we have seen, so only changes trigger a translation.
    last_clip: Mutex<String>,
    auto_item: Mutex<Option<CheckMenuItem<Wry>>>,
}

#[derive(Clone, serde::Serialize)]
struct TranslateRequest {
    text: String,
}

fn show_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// Ask the UI to translate `text` and bring the window to the front.
fn request_translation(app: &AppHandle, text: String) {
    show_window(app);
    let _ = app.emit("translate-request", TranslateRequest { text });
}

fn translate_clipboard_now(app: &AppHandle) {
    match app.clipboard().read_text() {
        Ok(text) if !text.trim().is_empty() => {
            *app.state::<AppState>().last_clip.lock().unwrap() = text.clone();
            request_translation(app, text);
        }
        _ => show_window(app),
    }
}

fn register_hotkey(app: &AppHandle, hotkey: &str) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();
    if hotkey.trim().is_empty() {
        return Ok(());
    }
    gs.register(hotkey.trim()).map_err(|e| format!("快捷键 {hotkey} 注册失败：{e}"))
}

fn set_auto_translate(app: &AppHandle, on: bool) {
    let state = app.state::<AppState>();
    let snapshot = {
        let mut s = state.settings.lock().unwrap();
        s.auto_translate = on;
        s.clone()
    };
    let _ = settings::save(app, &snapshot);
    if let Some(item) = state.auto_item.lock().unwrap().as_ref() {
        let _ = item.set_checked(on);
    }
    let _ = app.emit("settings-changed", snapshot);
}

/// Background thread: poll the clipboard and translate new text.
fn spawn_clipboard_watcher(app: AppHandle) {
    // Do not translate whatever was already on the clipboard at startup.
    if let Ok(text) = app.clipboard().read_text() {
        *app.state::<AppState>().last_clip.lock().unwrap() = text;
    }
    std::thread::spawn(move || loop {
        std::thread::sleep(POLL_INTERVAL);
        let Ok(text) = app.clipboard().read_text() else { continue };
        let state = app.state::<AppState>();
        {
            let mut last = state.last_clip.lock().unwrap();
            if *last == text {
                continue;
            }
            *last = text.clone();
        }
        let auto = state.settings.lock().unwrap().auto_translate;
        if auto && clip_filter::should_translate(&text) {
            request_translation(&app, text);
        }
    });
}

#[tauri::command]
fn get_settings(state: tauri::State<AppState>) -> Settings {
    state.settings.lock().unwrap().clone()
}

#[tauri::command]
fn save_settings(app: AppHandle, state: tauri::State<AppState>, new_settings: Settings) -> Result<(), String> {
    let old_hotkey = state.settings.lock().unwrap().hotkey.clone();
    settings::save(&app, &new_settings)?;
    *state.settings.lock().unwrap() = new_settings.clone();
    if let Some(item) = state.auto_item.lock().unwrap().as_ref() {
        let _ = item.set_checked(new_settings.auto_translate);
    }
    if old_hotkey != new_settings.hotkey {
        register_hotkey(&app, &new_settings.hotkey)?;
    }
    Ok(())
}

#[tauri::command]
async fn translate(state: tauri::State<'_, AppState>, text: String) -> Result<translate::TranslateResult, String> {
    let settings = state.settings.lock().unwrap().clone();
    translate::translate(&settings, &text).await
}

/// Copy text from inside the app without it being translated again.
#[tauri::command]
fn copy_text(app: AppHandle, state: tauri::State<AppState>, text: String) -> Result<(), String> {
    *state.last_clip.lock().unwrap() = text.clone();
    app.clipboard().write_text(text).map_err(|e| e.to_string())
}

fn build_tray(app: &AppHandle, auto_on: bool) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "显示窗口", true, None::<&str>)?;
    let translate_now = MenuItem::with_id(app, "translate_now", "翻译当前剪贴板", true, None::<&str>)?;
    let auto = CheckMenuItem::with_id(app, "auto", "自动翻译剪贴板", true, auto_on, None::<&str>)?;
    let settings_item = MenuItem::with_id(app, "settings", "设置…", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;
    let sep = PredefinedMenuItem::separator(app)?;
    let menu = Menu::with_items(app, &[&show, &translate_now, &auto, &settings_item, &sep, &quit])?;
    *app.state::<AppState>().auto_item.lock().unwrap() = Some(auto.clone());

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .tooltip("ClipTranslate")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => show_window(app),
            "translate_now" => translate_clipboard_now(app),
            "auto" => {
                let on = !app.state::<AppState>().settings.lock().unwrap().auto_translate;
                set_auto_translate(app, on);
            }
            "settings" => {
                show_window(app);
                let _ = app.emit("open-settings", ());
            }
            "quit" => app.exit(0),
            _ => {}
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_window(app)))
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        translate_clipboard_now(app);
                    }
                })
                .build(),
        )
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![get_settings, save_settings, translate, copy_text])
        .setup(|app| {
            // Tray-only app on macOS: no Dock icon.
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let handle = app.handle().clone();
            let loaded = settings::load(&handle);
            *app.state::<AppState>().settings.lock().unwrap() = loaded.clone();

            build_tray(&handle, loaded.auto_translate)?;
            if let Err(e) = register_hotkey(&handle, &loaded.hotkey) {
                eprintln!("{e}");
            }
            spawn_clipboard_watcher(handle.clone());

            // First run without an API key: open the window so the user sees settings.
            let needs_setup = loaded.deepseek_api_key.is_empty()
                && loaded.claude_api_key.is_empty()
                && loaded.deepl_api_key.is_empty();
            if needs_setup {
                show_window(&handle);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window only hides it; the app keeps running in the tray.
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = window.hide();
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running ClipTranslate");
}
