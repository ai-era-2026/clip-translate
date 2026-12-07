export type Engine = "deepseek" | "claude" | "deepl";

export interface Settings {
  engine: Engine;
  deepseek_api_key: string;
  deepseek_model: string;
  deepseek_base_url: string;
  claude_api_key: string;
  claude_model: string;
  deepl_api_key: string;
  fallback_to_deepl: boolean;
  auto_translate: boolean;
  hotkey: string;
  auto_speak: boolean;
  speech_rate: number;
  voice: string;
}

export interface TranslateResult {
  source: string;
  direction: "zh-en" | "en-zh";
  engine: string;
  translation: string;
  is_word: boolean;
  phonetic: string;
  definitions: { pos: string; meaning: string }[];
  examples: { en: string; zh: string }[];
  collocations: string[];
  alternatives: { en: string; note: string }[];
  notes: string;
  warning: string | null;
}
