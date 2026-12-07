import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import type { Engine, Settings } from "./types";
import { englishVoices, onVoicesChanged, speak, ttsAvailable } from "./tts";

interface Props {
  settings: Settings;
  onSaved: (s: Settings) => void;
}

export default function SettingsPanel({ settings, onSaved }: Props) {
  const [draft, setDraft] = useState<Settings>(settings);
  const [voices, setVoices] = useState(englishVoices());
  const [autostart, setAutostart] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => setDraft(settings), [settings]);
  useEffect(() => onVoicesChanged(() => setVoices(englishVoices())), []);
  useEffect(() => {
    isEnabled().then(setAutostart).catch(() => setAutostart(false));
  }, []);

  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const save = async () => {
    setMessage(null);
    try {
      await invoke("save_settings", { newSettings: draft });
      try {
        const current = await isEnabled();
        if (autostart && !current) await enable();
        if (!autostart && current) await disable();
      } catch (e) {
        setMessage(`开机自启设置失败：${e}`);
        return;
      }
      onSaved(draft);
    } catch (e) {
      setMessage(String(e));
    }
  };

  return (
    <main className="content settings">
      <section>
        <h3>翻译引擎</h3>
        <label className="field">
          <span>主引擎</span>
          <select value={draft.engine} onChange={(e) => set("engine", e.target.value as Engine)}>
            <option value="deepseek">DeepSeek（推荐，国内直连）</option>
            <option value="claude">Claude</option>
            <option value="deepl">DeepL（只有译文）</option>
          </select>
        </label>

        {draft.engine === "deepseek" && (
          <>
            <label className="field">
              <span>DeepSeek API Key</span>
              <input
                type="password"
                value={draft.deepseek_api_key}
                placeholder="sk-..."
                onChange={(e) => set("deepseek_api_key", e.target.value)}
              />
            </label>
            <label className="field">
              <span>模型</span>
              <input value={draft.deepseek_model} onChange={(e) => set("deepseek_model", e.target.value)} />
            </label>
            <label className="field">
              <span>接口地址</span>
              <input value={draft.deepseek_base_url} onChange={(e) => set("deepseek_base_url", e.target.value)} />
            </label>
            <p className="hint">在 platform.deepseek.com 创建 API Key。接口兼容 OpenAI 格式，也可以改成其他兼容服务的地址。</p>
          </>
        )}

        {draft.engine === "claude" && (
          <>
            <label className="field">
              <span>Claude API Key</span>
              <input
                type="password"
                value={draft.claude_api_key}
                placeholder="sk-ant-..."
                onChange={(e) => set("claude_api_key", e.target.value)}
              />
            </label>
            <label className="field">
              <span>模型</span>
              <input value={draft.claude_model} onChange={(e) => set("claude_model", e.target.value)} />
            </label>
            <p className="hint">在 platform.claude.com 创建 API Key。</p>
          </>
        )}

        <label className="field">
          <span>DeepL API Key{draft.engine === "deepl" ? "" : "（备用）"}</span>
          <input
            type="password"
            value={draft.deepl_api_key}
            placeholder="xxxx:fx"
            onChange={(e) => set("deepl_api_key", e.target.value)}
          />
        </label>
        {draft.engine !== "deepl" && (
          <label className="check">
            <input
              type="checkbox"
              checked={draft.fallback_to_deepl}
              onChange={(e) => set("fallback_to_deepl", e.target.checked)}
            />
            主引擎出错时自动改用 DeepL
          </label>
        )}
      </section>

      <section>
        <h3>剪贴板</h3>
        <label className="check">
          <input
            type="checkbox"
            checked={draft.auto_translate}
            onChange={(e) => set("auto_translate", e.target.checked)}
          />
          复制后自动翻译（关闭后只在按快捷键时翻译）
        </label>
        <label className="field">
          <span>快捷键</span>
          <input value={draft.hotkey} onChange={(e) => set("hotkey", e.target.value)} />
        </label>
        <p className="hint">格式例如 CommandOrControl+Shift+T、Alt+Q。网址、文件路径、密码样式的文本不会自动翻译。</p>
      </section>

      <section>
        <h3>英文朗读</h3>
        {!ttsAvailable() && <p className="hint">当前系统不支持语音朗读。</p>}
        <label className="check">
          <input type="checkbox" checked={draft.auto_speak} onChange={(e) => set("auto_speak", e.target.checked)} />
          翻译后自动朗读英文
        </label>
        <label className="field">
          <span>声音</span>
          <select value={draft.voice} onChange={(e) => set("voice", e.target.value)}>
            <option value="">系统默认</option>
            {voices.map((v) => (
              <option key={v.name} value={v.name}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>语速 {draft.speech_rate.toFixed(1)}</span>
          <input
            type="range"
            min={0.5}
            max={1.5}
            step={0.1}
            value={draft.speech_rate}
            onChange={(e) => set("speech_rate", Number(e.target.value))}
          />
        </label>
        <button
          className="secondary"
          onClick={() => speak("Practice makes perfect.", { rate: draft.speech_rate, voice: draft.voice })}
        >
          试听
        </button>
      </section>

      <section>
        <h3>系统</h3>
        <label className="check">
          <input type="checkbox" checked={autostart} onChange={(e) => setAutostart(e.target.checked)} />
          开机自动启动
        </label>
      </section>

      {message && <div className="error">{message}</div>}
      <div className="save-row">
        <button className="primary" onClick={save}>
          保存
        </button>
      </div>
    </main>
  );
}
