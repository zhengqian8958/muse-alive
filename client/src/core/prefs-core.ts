// Pure UI display & voice-input preferences (persisted in browser localStorage).
// Kept free of React so unit tests can import and verify directly.

export type SubtitleMode = "both" | "zh" | "ja";
export type MicMode = "auto" | "draft";

export const SUBTITLE_MODES: readonly { value: SubtitleMode; label: string }[] = [
  { value: "both", label: "双语" },
  { value: "zh", label: "仅中文" },
  { value: "ja", label: "仅日语" },
];

export const MIC_MODES: readonly { value: MicMode; label: string }[] = [
  { value: "auto", label: "自动发送" },
  { value: "draft", label: "先填输入框" },
];

export type DisplayedLine = {
  primary: string;
  primaryLang: "ja" | "zh-CN";
  secondary: string | null;
  secondaryLang: "zh-CN" | null;
};

/** Resolve which primary/secondary text to render under the user's subtitle mode. */
export function formatDisplayedLine(
  line: string,
  subtitle: string | null | undefined,
  mode: SubtitleMode,
): DisplayedLine {
  const cleanSub = (subtitle ?? "").trim();
  if (mode === "ja") {
    return { primary: line, primaryLang: "ja", secondary: null, secondaryLang: null };
  }
  if (mode === "zh") {
    if (cleanSub) {
      return { primary: cleanSub, primaryLang: "zh-CN", secondary: null, secondaryLang: null };
    }
    return { primary: line, primaryLang: "ja", secondary: null, secondaryLang: null };
  }
  return {
    primary: line,
    primaryLang: "ja",
    secondary: cleanSub || null,
    secondaryLang: cleanSub ? "zh-CN" : null,
  };
}

export type PrefsState = {
  subtitleMode: SubtitleMode;
  micMode: MicMode;
};

const SUBTITLE_KEY = "muse-alive:subtitle-mode";
const MIC_KEY = "muse-alive:mic-mode";

function readStorage(key: string): string | null {
  try {
    return typeof window !== "undefined" ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof window !== "undefined") window.localStorage.setItem(key, value);
  } catch {
    // storage may be disabled in embedded views
  }
}

function parseSubtitleMode(raw: string | null): SubtitleMode {
  return raw === "zh" || raw === "ja" || raw === "both" ? raw : "both";
}

function parseMicMode(raw: string | null): MicMode {
  return raw === "draft" || raw === "auto" ? raw : "auto";
}

let state: PrefsState = {
  subtitleMode: parseSubtitleMode(readStorage(SUBTITLE_KEY)),
  micMode: parseMicMode(readStorage(MIC_KEY)),
};

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribePrefs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPrefs(): PrefsState {
  return state;
}

export function getMicMode(): MicMode {
  return state.micMode;
}

export function setSubtitleMode(mode: SubtitleMode): void {
  if (state.subtitleMode === mode) return;
  state = { ...state, subtitleMode: mode };
  writeStorage(SUBTITLE_KEY, mode);
  emit();
}

export function setMicMode(mode: MicMode): void {
  if (state.micMode === mode) return;
  state = { ...state, micMode: mode };
  writeStorage(MIC_KEY, mode);
  emit();
}
