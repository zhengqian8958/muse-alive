// The voice of one reply, sentence by sentence.
//
// The agent makes each sentence's voice with irodori-cpu and leaves it as
// shared/voice/turn-<id>-<n>.wav; readVoice gives it once it is there. When a
// sentence's voice is late, or the voice server is starting or has failed,
// chibi-tts reads that sentence and the rest of the reply, so that one reply
// never goes back and forth between two voices.
import { api } from "../api";
import { voiceFileName, type Segment } from "../../../server/src/talk";
import { decodePcm, decodeWav } from "./audio";
import { LruCache, pollDelayMs } from "./voice-cache";

export type VoiceSource = "irodori" | "chibi" | "text";
/** A sentence ready to be said; without a buffer it is only shown. */
export type Voice = { buffer: AudioBuffer | null; source: VoiceSource };

const SILENT: Voice = { buffer: null, source: "text" };
const VOICE_CACHE_LIMIT = 24;
const voiceCache = new LruCache<string, { buffer: AudioBuffer; source: VoiceSource }>(VOICE_CACHE_LIMIT);

export function clearVoiceCache(): void {
  voiceCache.clear();
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Whether the voice server cannot speak soon, from speak-reply.py's status.json. */
function serverIsAway(status: string | null): boolean {
  if (!status) return false;
  try {
    const { state } = JSON.parse(status) as { state?: string };
    return state === "starting" || state === "error";
  } catch {
    return false;
  }
}

/**
 * The agent's voice for a sentence, or null if it does not come within `wait` ms.
 * When `wait <= 0` (e.g. replaying an older turn), performs a single check with
 * no polling loop so missing/expired files fall back immediately.
 */
async function agentVoice(name: string, wait: number, live: () => boolean): Promise<AudioBuffer | null> {
  const deadline = Date.now() + Math.max(0, wait);
  let attempt = 0;
  while (live()) {
    try {
      const file = await api.readVoice({ name });
      if (file.found) return await decodeWav(file.audio);
      if (serverIsAway(file.status)) return null;
    } catch {
      // asked again until the deadline
    }
    if (wait <= 0 || Date.now() >= deadline) return null;
    const remaining = deadline - Date.now();
    await sleep(Math.min(pollDelayMs(attempt), remaining));
    attempt += 1;
  }
  return null;
}

async function spareVoice(text: string): Promise<Voice> {
  try {
    const speech = await api.chibiSpeak({ text });
    if (speech.ok) return { buffer: decodePcm(speech.audio, speech.sampleRate), source: "chibi" };
  } catch {
    // shown without a voice
  }
  return SILENT;
}

/** Gets a reply's sentences one at a time. `live` says whether they are still wanted. */
export function replyVoice(turnId: number, segments: Segment[], live: () => boolean) {
  let spare = false;
  return async (index: number, wait: number): Promise<Voice> => {
    const segment = segments[index];
    if (!segment) return SILENT;

    const cacheKey = `${turnId}:${index}`;
    const cached = voiceCache.get(cacheKey);
    if (cached) return cached;

    if (!spare) {
      const buffer = await agentVoice(voiceFileName(turnId, index), wait, live);
      if (buffer) {
        const result = { buffer, source: "irodori" as const };
        voiceCache.set(cacheKey, result);
        return result;
      }
      spare = true;
    }
    if (!live()) return SILENT;
    const result = await spareVoice(segment.text);
    if (result.buffer) {
      voiceCache.set(cacheKey, { buffer: result.buffer, source: result.source });
    }
    return result;
  };
}
