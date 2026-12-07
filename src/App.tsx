import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { Settings, TranslateResult } from "./types";
import { speak, stopSpeaking } from "./tts";
import ResultCard from "./ResultCard";
import SettingsPanel from "./SettingsPanel";

type View = "translate" | "settings";

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [view, setView] = useState<View>("translate");
  const [input, setInput] = useState("");
  const [result, setResult] = useState<TranslateResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Latest settings for event callbacks registered once.
  const settingsRef = useRef<Settings | null>(null);
  settingsRef.current = settings;
  // Ignore results of a translation that was superseded by a newer one.
  const requestId = useRef(0);

  const runTranslate = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const id = ++requestId.current;
    setView("translate");
    setInput(trimmed);
    setLoading(true);
    setError(null);
    stopSpeaking();
    try {
      const r = await invoke<TranslateResult>("translate", { text: trimmed });
      if (id !== requestId.current) return;
      setResult(r);
      const s = settingsRef.current;
      if (s?.auto_speak) {
        speak(r.direction === "en-zh" ? r.source : r.translation, { rate: s.speech_rate, voice: s.voice });
      }
    } catch (e) {
      if (id !== requestId.current) return;
      setResult(null);
      setError(String(e));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    invoke<Settings>("get_settings").then((s) => {
      setSettings(s);
      if (!s.deepseek_api_key && !s.claude_api_key && !s.deepl_api_key) setView("settings");
    });
    const unlisteners = [
      listen<{ text: string }>("translate-request", (e) => runTranslate(e.payload.text)),
      listen("open-settings", () => setView("settings")),
      listen<Settings>("settings-changed", (e) => setSettings(e.payload)),
    ];
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopSpeaking();
        getCurrentWindow().hide();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      unlisteners.forEach((p) => p.then((off) => off()));
      window.removeEventListener("keydown", onKey);
    };
  }, [runTranslate]);

  const say = (text: string) => speak(text, { rate: settings?.speech_rate, voice: settings?.voice });

  const toggleAuto = async () => {
    if (!settings) return;
    const next = { ...settings, auto_translate: !settings.auto_translate };
    await invoke("save_settings", { newSettings: next });
    setSettings(next);
  };

  if (!settings) return <div className="app loading-screen">加载中…</div>;

  return (
    <div className="app">
      <header className="topbar">
        <div className="tabs">
          <button className={view === "translate" ? "active" : ""} onClick={() => setView("translate")}>
            翻译
          </button>
          <button className={view === "settings" ? "active" : ""} onClick={() => setView("settings")}>
            设置
          </button>
        </div>
        <label className="switch" title="复制文本后自动翻译">
          <input type="checkbox" checked={settings.auto_translate} onChange={toggleAuto} />
          <span>自动翻译</span>
        </label>
      </header>

      {view === "settings" ? (
        <SettingsPanel
          settings={settings}
          onSaved={(s) => {
            setSettings(s);
            setView("translate");
          }}
        />
      ) : (
        <main className="content">
          <form
            className="input-row"
            onSubmit={(e) => {
              e.preventDefault();
              runTranslate(input);
            }}
          >
            <textarea
              value={input}
              placeholder={`复制任意中文或英文，或在这里输入后按 Enter。快捷键 ${prettyHotkey(settings.hotkey)} 翻译剪贴板。`}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  runTranslate(input);
                }
              }}
              rows={3}
            />
          </form>

          {loading && <div className="status">翻译中…</div>}
          {error && <div className="error">{error}</div>}
          {result && !loading && <ResultCard result={result} onSpeak={say} />}
          {!result && !loading && !error && (
            <div className="empty">
              <p>复制一段英文，自动翻译成中文；复制中文，自动翻译成英文。</p>
              <p>按 Esc 隐藏窗口，程序会继续在托盘里运行。</p>
            </div>
          )}
        </main>
      )}
    </div>
  );
}

function prettyHotkey(h: string): string {
  const mac = navigator.userAgent.includes("Mac");
  return h.replace("CommandOrControl", mac ? "⌘" : "Ctrl").replace("Shift", mac ? "⇧" : "Shift");
}
