// React hook wrapper for UI display & voice-input preferences.
import { useSyncExternalStore } from "react";
import {
  formatDisplayedLine,
  getMicMode,
  getPrefs,
  MIC_MODES,
  setMicMode,
  setSubtitleMode,
  SUBTITLE_MODES,
  subscribePrefs,
  type DisplayedLine,
  type MicMode,
  type PrefsState,
  type SubtitleMode,
} from "./prefs-core";

export {
  formatDisplayedLine,
  getMicMode,
  getPrefs,
  MIC_MODES,
  setMicMode,
  setSubtitleMode,
  SUBTITLE_MODES,
};
export type { DisplayedLine, MicMode, PrefsState, SubtitleMode };

export function usePrefs(): PrefsState {
  return useSyncExternalStore(subscribePrefs, getPrefs, getPrefs);
}
