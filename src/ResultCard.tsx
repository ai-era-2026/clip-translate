import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import type { TranslateResult } from "./types";

interface Props {
  result: TranslateResult;
  onSpeak: (text: string) => void;
}

const ENGINE_NAMES: Record<string, string> = { deepseek: "DeepSeek", claude: "Claude", deepl: "DeepL" };

function SpeakButton({ text, onSpeak }: { text: string; onSpeak: (t: string) => void }) {
  return (
    <button className="icon-btn" title="朗读" onClick={() => onSpeak(text)}>
      🔊
    </button>
  );
}

export default function ResultCard({ result: r, onSpeak }: Props) {
  const [copied, setCopied] = useState(false);
  const english = r.direction === "en-zh" ? r.source : r.translation;

  const copy = async () => {
    await invoke("copy_text", { text: r.translation });
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <article className="card">
      <div className="meta">
        <span className="badge">{r.direction === "en-zh" ? "英 → 中" : "中 → 英"}</span>
        <span className="engine">{ENGINE_NAMES[r.engine] ?? r.engine}</span>
      </div>
      {r.warning && <div className="warning">{r.warning}</div>}

      {r.is_word && (
        <div className="headword">
          <span className="word">{english}</span>
          {r.phonetic && <span className="phonetic">{r.phonetic}</span>}
          <SpeakButton text={english} onSpeak={onSpeak} />
        </div>
      )}

      <section className="translation">
        <p>{r.translation}</p>
        <div className="actions">
          {r.direction === "zh-en" && <SpeakButton text={r.translation} onSpeak={onSpeak} />}
          {r.direction === "en-zh" && !r.is_word && <SpeakButton text={r.source} onSpeak={onSpeak} />}
          <button className="icon-btn" title="复制译文" onClick={copy}>
            {copied ? "✓" : "⧉"}
          </button>
        </div>
      </section>

      {r.definitions.length > 0 && (
        <section>
          <h3>释义</h3>
          <ul className="defs">
            {r.definitions.map((d, i) => (
              <li key={i}>
                <span className="pos">{d.pos}</span> {d.meaning}
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.alternatives.length > 0 && (
        <section>
          <h3>更地道的说法</h3>
          <ul className="alts">
            {r.alternatives.map((a, i) => (
              <li key={i}>
                <div className="en-line">
                  <span>{a.en}</span>
                  <SpeakButton text={a.en} onSpeak={onSpeak} />
                </div>
                <div className="zh-note">{a.note}</div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.examples.length > 0 && (
        <section>
          <h3>例句</h3>
          <ul className="examples">
            {r.examples.map((e, i) => (
              <li key={i}>
                <div className="en-line">
                  <span>{e.en}</span>
                  <SpeakButton text={e.en} onSpeak={onSpeak} />
                </div>
                <div className="zh-note">{e.zh}</div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.collocations.length > 0 && (
        <section>
          <h3>常见搭配</h3>
          <div className="chips">
            {r.collocations.map((c, i) => (
              <button key={i} className="chip" onClick={() => onSpeak(c)} title="朗读">
                {c}
              </button>
            ))}
          </div>
        </section>
      )}

      {r.notes && (
        <section>
          <h3>学习提示</h3>
          <p className="notes">{r.notes}</p>
        </section>
      )}
    </article>
  );
}
