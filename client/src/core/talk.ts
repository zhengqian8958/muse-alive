// The conversation, as the skin sees it: one store that sends what the user
// says, waits for the character's reply, drives the full-body StageDirector
// (outfit switching + reaction animations), and says each sentence with the
// face badge following each sentence's emotion.
//
// The skin reads the state with useTalk() and calls the methods of `talk`.
import { useSyncExternalStore } from "react";
import { api } from "../api";
import { character, EMOTIONS, normalizeName, type Emotion, type RoomScene, type Segment } from "../../../server/src/talk";
import type { SeCue } from "../../../server/src/se";
import { audioLevel, audioReady, playBuffer, setDucking, stopAudio, unlockAudio } from "./audio";
import { director } from "./director";
import { loadAudioSettings, playCue, preloadSe, stopAllSe, watchVisibilityForSe } from "./se";
import { clearVoiceCache, replyVoice, sleep, type VoiceSource } from "./voice";

export { audioLevel, EMOTIONS };
export type { Emotion, Segment, VoiceSource };

export type Turn = {
  id: number;
  userText: string;
  createdAt: string;
  dispatched: boolean;
  segments: Segment[] | null;
  outfitId: string | null;
  action: string | null;
  /** Turn-level action sound effect, triggered as the reply starts. */
  se: SeCue | null;
  repliedAt: string | null;
  error: string | null;
};

export type Mood = "idle" | "waiting" | "speaking";

export type TalkState = {
  loaded: boolean;
  turns: Turn[];
  mood: Mood;
  emotion: Emotion;
  /** The sentence being said, or the last one said (Japanese). */
  line: string | null;
  /** Its Chinese subtitle, shown under the line. */
  subtitle: string | null;
  /** Ephemeral zero-latency reaction line from poking the character. */
  pokeLine: string | null;
  pokeSubtitle: string | null;
  /** The turn being said. */
  speakingTurn: number | null;
  /** The voice saying it: the character's own, the spare one, or none. */
  voiceSource: VoiceSource | null;
  /** What went wrong, for the user to read. */
  notice: string | null;
  /** A reply is ready, but the browser allows sound only after a tap. */
  needsTap: boolean;
  voiceOn: boolean;
  /** Her name (settings.characterName, default 小澪). */
  characterName: string;
  /** What she calls the user; null = she uses no name (settings.userCallName cleared). */
  userCallName: string | null;
};

const FIRST_WAIT = 10_000; // ms for the first sentence's voice, from the reply's arrival
const NEXT_WAIT = 8_000; // ms for each later sentence's
const REPLAY_WAIT = 0; // single-shot check on replay: old WAV files are either already on disk or expired
const POLL_REPLY = 1_000;
const REPLY_TIMEOUT = 120_000;
const RESUME_WITHIN = 3 * 60_000; // a reply still due when the page opens is waited for if this recent
const REST_AFTER = 5_000; // ms after a reply until the face is neutral again
const POKE_REST_AFTER = 3_800; // ms after a poke reaction until the bubble settles back
const DISMISSED_TURN_KEY = "muse-alive:dismissed-turn";

function readDismissedTurn(): number | null {
  try {
    const raw = sessionStorage.getItem(DISMISSED_TURN_KEY) ?? localStorage.getItem(DISMISSED_TURN_KEY);
    if (!raw) return null;
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
  } catch {
    return null;
  }
}

function markTurnDismissed(turnId: number): void {
  const value = String(turnId);
  try {
    sessionStorage.setItem(DISMISSED_TURN_KEY, value);
  } catch {
    // storage may be unavailable in restricted embeds
  }
  try {
    localStorage.setItem(DISMISSED_TURN_KEY, value);
  } catch {
    // storage may be unavailable in restricted embeds
  }
}

function clearDismissedTurn(): void {
  try {
    sessionStorage.removeItem(DISMISSED_TURN_KEY);
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(DISMISSED_TURN_KEY);
  } catch {
    // ignore
  }
}

const WEEKDAYS_ZH = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const;

function buildClientContext(scene: RoomScene | null): { localTime: string; hour: number; scene: RoomScene } {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const hour = now.getHours();
  const weekday = WEEKDAYS_ZH[now.getDay()] ?? "";
  const localTime = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(hour)}:${pad(now.getMinutes())}${weekday ? ` (${weekday})` : ""}`;
  const inferredScene: RoomScene = hour >= 6 && hour < 16 ? "day" : hour >= 16 && hour < 19 ? "evening" : "night";
  return { localTime, hour, scene: scene ?? inferredScene };
}

/** How long to show a sentence that has no voice. */
function readingTime(text: string): number {
  return 600 + text.length * 110;
}

class TalkStore {
  private state: TalkState = {
    loaded: false,
    turns: [],
    mood: "idle",
    emotion: "neutral",
    line: null,
    subtitle: null,
    pokeLine: null,
    pokeSubtitle: null,
    speakingTurn: null,
    voiceSource: null,
    notice: null,
    needsTap: false,
    voiceOn: true,
    characterName: character.name,
    userCallName: character.userName || null,
  };
  private listeners = new Set<() => void>();
  private opened = false;
  /** Counts what the character is asked to do; only the latest run goes on. */
  private run = 0;
  private waitingTurnId: number | null = null;
  private currentScene: RoomScene | null = null;
  private onTap: (() => void) | null = null;
  private restTimer: ReturnType<typeof setTimeout> | undefined;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  get = () => this.state;

  private set(patch: Partial<TalkState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  private putTurn(turn: Turn) {
    const { turns } = this.state;
    const known = turns.some((t) => t.id === turn.id);
    this.set({ turns: known ? turns.map((t) => (t.id === turn.id ? turn : t)) : [...turns, turn] });
  }

  /** End whatever is going on, and start a new run. Returns whether it is still the latest. */
  private begin(): () => boolean {
    const run = ++this.run;
    clearTimeout(this.restTimer);
    if (this.state.pokeLine || this.state.pokeSubtitle) {
      this.set({ pokeLine: null, pokeSubtitle: null });
    }
    stopAudio();
    // User stops / sends anew / clears: effects fade out, never hard-cut.
    stopAllSe();
    setDucking(false);
    this.onTap?.();
    return () => run === this.run;
  }

  private fail(notice: string) {
    director.onSpeechEnd();
    this.set({ mood: "idle", emotion: "troubled", notice });
  }

  // ----- opening -----

  /** Call once, when the skin mounts. */
  async load() {
    if (this.opened) return;
    this.opened = true;
    watchVisibilityForSe();
    this.warm();
    document.addEventListener("visibilitychange", this.warm);
    try {
      const { turns, settings, currentOutfit, characterName, userCallName } = await api.getState({});
      loadAudioSettings(settings);
      director.syncInitialOutfit(currentOutfit);
      this.set({
        loaded: true,
        turns: turns as Turn[],
        voiceOn: settings.voice !== "off",
        characterName,
        userCallName,
      });
    } catch {
      this.fail("对话加载失败，刷新页面再试试。");
      return;
    }
    const last = this.state.turns.at(-1);
    const dismissedId = readDismissedTurn();
    const due = last && last.dispatched && !last.segments && !last.error && last.id !== dismissedId;
    if (due && this.state.mood === "idle" && Date.now() - Date.parse(last.createdAt) < RESUME_WITHIN) {
      const live = this.begin();
      director.onWaiting();
      this.set({ mood: "waiting", emotion: "thinking" });
      await this.waitForReply(last.id, live);
    }
  }

  /** Ask for the voice to be made ready; the server decides whether it is due. */
  private warm = () => {
    if (document.visibilityState !== "visible") return;
    api.warmVoice({}).catch(() => {
      // Only a head start: without it, the first reply uses the spare voice.
    });
  };

  /** Keep the server informed of the currently visible room time-of-day scene. */
  setScene(scene: RoomScene) {
    this.currentScene = scene;
  }

  // ----- talking -----

  /** Call from a tap or a key press, so that sound is unlocked too. */
  async send(text: string) {
    const userText = text.trim();
    if (!userText || this.state.mood === "waiting") return;
    void this.unlock();
    const live = this.begin();
    director.onWaiting();
    this.set({ mood: "waiting", emotion: "thinking", line: null, subtitle: null, speakingTurn: null, notice: null });
    try {
      const turn = (await api.talk({ text: userText, clientContext: buildClientContext(this.currentScene) })).turn as Turn;
      if (!live()) {
        // User cancelled while the send request was still in flight; don't resume waiting on reload.
        markTurnDismissed(turn.id);
        return;
      }
      this.putTurn(turn);
      if (turn.dispatched) await this.waitForReply(turn.id, live);
      else this.fail("没有送达，请再说一次。");
    } catch {
      if (live()) this.fail("发送失败，请再说一次。");
    }
  }

  private async waitForReply(turnId: number, live: () => boolean) {
    this.waitingTurnId = turnId;
    const deadline = Date.now() + REPLY_TIMEOUT;
    while (Date.now() < deadline) {
      await sleep(POLL_REPLY);
      const reply = await api.getTurn({ turnId }).catch(() => null); // a missed poll is asked again
      if (!live()) {
        if (this.waitingTurnId === turnId) this.waitingTurnId = null;
        return;
      }
      if (!reply) continue;
      const turn = reply.turn as Turn | null;
      if (!turn) break;
      if (turn.segments) {
        this.waitingTurnId = null;
        this.putTurn(turn);
        await this.say(turn, FIRST_WAIT, false);
        return;
      }
      if (turn.error) {
        this.waitingTurnId = null;
        markTurnDismissed(turnId);
        this.putTurn(turn);
        this.fail(turn.error);
        return;
      }
    }
    if (!live()) return;
    this.waitingTurnId = null;
    markTurnDismissed(turnId);
    this.fail("没有收到回复，再说一次试试。");
  }

  /** Say an old reply again. */
  replay(turnId: number) {
    const turn = this.state.turns.find((t) => t.id === turnId);
    if (!turn?.segments || this.state.mood === "waiting") return;
    void this.unlock();
    void this.say(turn, REPLAY_WAIT, true);
  }

  /** Ephemeral expression + micro-line feedback when the user pokes the character. */
  reactPoke(args: { emotion: Emotion; line: string; subtitle: string }) {
    if (this.state.mood !== "idle") return;
    clearTimeout(this.restTimer);
    this.set({
      emotion: args.emotion,
      pokeLine: args.line,
      pokeSubtitle: args.subtitle,
    });
    this.restTimer = setTimeout(() => {
      if (this.state.mood === "idle") {
        this.set({ emotion: "neutral", pokeLine: null, pokeSubtitle: null });
      }
    }, POKE_REST_AFTER);
  }

  /** Cancel an in-flight wait so the user is never locked out by a stalled task. */
  cancelWaiting() {
    if (this.state.mood !== "waiting") return;
    if (this.waitingTurnId !== null) {
      markTurnDismissed(this.waitingTurnId);
      this.waitingTurnId = null;
    }
    this.begin();
    director.onSpeechEnd();
    this.set({ mood: "idle", emotion: "neutral", notice: "已取消等待，可以重新发送。" });
  }

  /** Stop saying the reply. */
  stop() {
    if (this.state.mood !== "speaking") return;
    this.begin();
    this.rest();
  }

  /** Call from a tap: allows sound, and lets a reply that waits for it go on. */
  async unlock() {
    if (await unlockAudio()) {
      this.onTap?.();
      // First tap unlocked audio: preload the common cues' slices.
      void preloadSe();
    }
  }

  async setVoice(on: boolean) {
    this.set({ voiceOn: on });
    if (!on) stopAudio();
    await api.setSetting({ key: "voice", value: on ? "on" : "off" });
  }

  /**
   * Save the names from settings. An empty call name means she uses no name;
   * an empty character name restores the default. Throws if saving fails,
   * leaving the previous names in place.
   */
  async setNames(args: { userCallName: string; characterName: string }) {
    const previous = { characterName: this.state.characterName, userCallName: this.state.userCallName };
    const call = normalizeName(args.userCallName);
    const own = normalizeName(args.characterName);
    this.set({ characterName: own || character.name, userCallName: call || null });
    try {
      await api.setSetting({ key: "userCallName", value: call });
      await api.setSetting({ key: "characterName", value: own });
    } catch (error) {
      this.set(previous);
      throw error;
    }
  }

  async clearHistory() {
    this.waitingTurnId = null;
    clearDismissedTurn();
    clearVoiceCache();
    this.begin();
    this.rest();
    this.set({ line: null, subtitle: null, pokeLine: null, pokeSubtitle: null, emotion: "neutral", notice: null });
    await api.clearHistory({});
    this.set({ turns: [] });
  }

  // ----- saying a reply -----

  private async say(turn: Turn, firstWait: number, isReplay: boolean) {
    const segments = turn.segments ?? [];
    const live = this.begin();
    const voiceOf = replyVoice(turn.id, segments, live);
    const fetch = (index: number, wait: number) => (this.state.voiceOn ? voiceOf(index, wait) : null);

    // Kick off outfit transition immediately upon reply arrival; reaction actions
    // begin when the first spoken segment actually starts.
    const firstEmotion = segments[0]?.emotion ?? "neutral";
    director.onReplyStart({
      outfitId: isReplay ? null : turn.outfitId,
      action: segments[0]?.action ?? turn.action,
      turnAction: turn.action,
      emotion: firstEmotion,
    });

    // Turn-level cue fires as the reply starts; per-sentence cues below.
    if (turn.se) void playCue(turn.se);
    let next = fetch(0, firstWait);
    for (const [index, segment] of segments.entries()) {
      const voice = await next;
      if (!live()) return;
      // The next sentence's voice is fetched while this one plays.
      next = index + 1 < segments.length ? fetch(index + 1, NEXT_WAIT) : null;
      if (voice?.buffer && !audioReady()) await this.tap();
      if (!live()) return;
      const buffer = this.state.voiceOn ? (voice?.buffer ?? null) : null;
      director.onSegment({
        index,
        emotion: segment.emotion,
        action: segment.action,
        turnAction: turn.action,
      });
      this.set({
        mood: "speaking",
        emotion: segment.emotion,
        line: segment.text,
        subtitle: segment.subtitle || null,
        speakingTurn: turn.id,
        voiceSource: buffer ? (voice?.source ?? null) : "text",
        notice: null,
      });
      if (segment.se) void playCue(segment.se);
      if (buffer) {
        // 台词优先： effects duck under her voice, then come back up.
        setDucking(true);
        try {
          await playBuffer(buffer);
        } finally {
          setDucking(false);
        }
      } else {
        await sleep(readingTime(segment.text));
      }
      if (!live()) return;
    }
    this.rest();
  }

  /** Wait until the user taps, or something else begins. */
  private async tap() {
    this.set({ needsTap: true });
    await new Promise<void>((resolve) => {
      this.onTap = resolve;
    });
    this.onTap = null;
    this.set({ needsTap: false });
  }

  private rest() {
    director.onSpeechEnd();
    this.set({ mood: "idle", speakingTurn: null, voiceSource: null });
    this.restTimer = setTimeout(() => this.set({ emotion: "neutral" }), REST_AFTER);
  }
}

export const talk = new TalkStore();

export function useTalk(): TalkState {
  return useSyncExternalStore(talk.subscribe, talk.get, talk.get);
}
