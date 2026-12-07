// English text-to-speech through the system voices (Web Speech API).
// macOS uses the AVSpeechSynthesizer voices, Windows uses the SAPI/OneCore voices.

export function ttsAvailable(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function englishVoices(): SpeechSynthesisVoice[] {
  if (!ttsAvailable()) return [];
  return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
}

/** Calls back whenever the voice list loads or changes. Returns an unsubscribe function. */
export function onVoicesChanged(cb: () => void): () => void {
  if (!ttsAvailable()) return () => {};
  window.speechSynthesis.addEventListener("voiceschanged", cb);
  return () => window.speechSynthesis.removeEventListener("voiceschanged", cb);
}

export function speak(text: string, opts: { rate?: number; voice?: string } = {}) {
  if (!ttsAvailable() || !text.trim()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = opts.rate ?? 0.9;
  const voices = englishVoices();
  const chosen =
    voices.find((v) => v.name === opts.voice) ??
    voices.find((v) => v.lang === "en-US" && v.localService) ??
    voices[0];
  if (chosen) {
    u.voice = chosen;
    u.lang = chosen.lang;
  }
  synth.speak(u);
}

export function stopSpeaking() {
  if (ttsAvailable()) window.speechSynthesis.cancel();
}
