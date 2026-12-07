//! User settings, stored as JSON in the app config directory.

use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    /// "deepseek" | "claude" | "deepl"
    pub engine: String,
    pub deepseek_api_key: String,
    pub deepseek_model: String,
    pub deepseek_base_url: String,
    pub claude_api_key: String,
    pub claude_model: String,
    pub deepl_api_key: String,
    /// When the LLM call fails, retry with DeepL (needs a DeepL key).
    pub fallback_to_deepl: bool,
    /// Translate automatically whenever the clipboard changes.
    pub auto_translate: bool,
    /// Global hotkey that translates the current clipboard.
    pub hotkey: String,
    /// Read English text aloud automatically after translating.
    pub auto_speak: bool,
    pub speech_rate: f32,
    /// Name of the system voice to use; empty means the default English voice.
    pub voice: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            engine: "deepseek".into(),
            deepseek_api_key: String::new(),
            deepseek_model: "deepseek-chat".into(),
            deepseek_base_url: "https://api.deepseek.com".into(),
            claude_api_key: String::new(),
            claude_model: "claude-haiku-5-5".into(),
            deepl_api_key: String::new(),
            fallback_to_deepl: true,
            auto_translate: true,
            hotkey: "CommandOrControl+Shift+T".into(),
            auto_speak: false,
            speech_rate: 0.9,
            voice: String::new(),
        }
    }
}

fn settings_path(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_config_dir().ok().map(|d| d.join("settings.json"))
}

pub fn load(app: &AppHandle) -> Settings {
    settings_path(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn save(app: &AppHandle, settings: &Settings) -> Result<(), String> {
    let path = settings_path(app).ok_or("无法定位配置目录")?;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    std::fs::write(path, json).map_err(|e| e.to_string())
}
