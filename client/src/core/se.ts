// The action sound-effect engine （动作音效）.
//
// Cue definitions live in character/se/se-manifest.json (layers, mix ratios,
// slice files, cooldowns); slice files sit beside it and are imported through
// the generated se-assets.generated.ts. Only real recorded slices belong
// there — never synthesized water or scene noise. A cue whose slices are
// missing is silent: the voice's breath and onomatopoeia carry the moment.
//
// Rules implemented here:
// - 台词优先：effects duck under her voice (audio.setDucking, driven by
//   core/talk.ts while a sentence plays) and come back up after.
// - 防重复：every trigger re-picks slices (shuffle bag, no immediate repeat),
//   jitters interval / volume / playback rate; a cue repeated soon after is
//   shorter and lighter; each cue has a trigger cooldown.
// - 节奏与收尾：rhythmic cues repeat with smoothstep interval easing;
//   everything fades in and out, and stopAllSe() fades out on stop / outfit
//   change / page hidden.
// - 强度三档：daily 日常轻 / playful 轻快中 / sweet 贴近暖，from the
//   director's se field, defaulting to the cue's own tier.
// - 移动端：common cues preload after the first tap unlocks audio; voice and
//   SE volumes are separate sliders plus a one-tap mute, all persisted in
//   server settings (voiceVolume / seVolume / seMuted).
import { useSyncExternalStore } from "react";
import type { SeCue, SeIntensity } from "../../../server/src/se";
import { api } from "../api";
import manifestJson from "../character/se/se-manifest.json";
import { audioContext, audioReady, seInput, setMuted as setMasterMuted, setVoiceVolume } from "./audio";
import { SE_ASSETS } from "./se-assets.generated";

export type { SeCue, SeIntensity };

type SeLayer = { role: string; label: string; gain: number; files: string[] };
type SeCueDef = {
  id: string;
  label: string;
  note: string;
  intensity: SeIntensity;
  cooldownMs: number;
  repeat?: { times: number; intervalMs: [number, number]; gainDecay: number };
  layers: SeLayer[];
};

const manifest = manifestJson as unknown as {
  intensityGain: Record<SeIntensity, number>;
  cues: SeCueDef[];
};

export const SE_CUE_DEFS: readonly SeCueDef[] = manifest.cues;
const BY_ID = new Map(SE_CUE_DEFS.map((c) => [c.id, c]));

/** Slices of a layer that actually shipped (registered AND file present). */
function layerFiles(layer: SeLayer): string[] {
  return layer.files.filter((name) => name in SE_ASSETS);
}

/** Whether a cue has any usable slice at all. */
export function cueHasAssets(cueId: string): boolean {
  const def = BY_ID.get(cueId);
  return !!def && def.layers.some((layer) => layerFiles(layer).length > 0);
}

// ---------- settings: voice volume, SE volume, mute ----------

export type AudioSettings = { voiceVolume: number; seVolume: number; muted: boolean };

const DEFAULTS: AudioSettings = { voiceVolume: 1, seVolume: 0.8, muted: false };
let settings: AudioSettings = { ...DEFAULTS };
const listeners = new Set<() => void>();
let persistTimer: ReturnType<typeof setTimeout> | undefined;
const pendingPersist = new Map<string, string>();

function emit() {
  for (const listener of listeners) listener();
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function applySettings() {
  setVoiceVolume(settings.voiceVolume);
  setMasterMuted(settings.muted);
  if (seGain) rampGain(seGain, settings.seVolume, 0.05);
}

/** From getState's settings record, once the page loads. */
export function loadAudioSettings(saved: Readonly<Record<string, string>>): void {
  const num = (key: string, fallback: number) => {
    const value = Number(saved[key]);
    return Number.isFinite(value) && saved[key] !== undefined ? clamp01(value) : fallback;
  };
  settings = {
    voiceVolume: num("voiceVolume", DEFAULTS.voiceVolume),
    seVolume: num("seVolume", DEFAULTS.seVolume),
    muted: saved.seMuted === "on",
  };
  applySettings();
  emit();
}

function persist(key: string, value: string) {
  pendingPersist.set(key, value);
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    const entries = [...pendingPersist.entries()];
    pendingPersist.clear();
    for (const [k, v] of entries) {
      api.setSetting({ key: k as "voiceVolume" | "seVolume" | "seMuted", value: v }).catch(() => {
        // The slider already took effect locally; a failed save only loses
        // persistence, and the next change retries.
      });
    }
  }, 350);
}

export function setAudioSettings(patch: Partial<AudioSettings>): void {
  settings = {
    voiceVolume: clamp01(patch.voiceVolume ?? settings.voiceVolume),
    seVolume: clamp01(patch.seVolume ?? settings.seVolume),
    muted: patch.muted ?? settings.muted,
  };
  applySettings();
  emit();
  if (patch.voiceVolume !== undefined) persist("voiceVolume", settings.voiceVolume.toFixed(2));
  if (patch.seVolume !== undefined) persist("seVolume", settings.seVolume.toFixed(2));
  if (patch.muted !== undefined) persist("seMuted", settings.muted ? "on" : "off");
}

export function getAudioSettings(): AudioSettings {
  return settings;
}

export function useAudioSettings(): AudioSettings {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => settings,
    () => settings,
  );
}

// ---------- pure helpers (unit-tested) ----------

/** Shuffle bag: random order, never the same slice twice in a row. */
export class ShuffleBag {
  private bag: string[] = [];
  private last: string | null = null;
  constructor(private readonly items: readonly string[]) {}
  next(rand: () => number = Math.random): string | null {
    if (this.items.length === 0) return null;
    if (this.items.length === 1) return this.items[0] ?? null;
    if (this.bag.length === 0) {
      this.bag = [...this.items];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j] as string, this.bag[i] as string];
      }
      // Don't open a fresh bag with the slice that just played.
      if (this.bag[0] === this.last) [this.bag[0], this.bag[1]] = [this.bag[1] as string, this.bag[0] as string];
    }
    const picked = this.bag.shift() ?? null;
    this.last = picked;
    return picked;
  }
}

/** Repeat softening: the same cue again soon after plays lighter. */
export function repeatGainScale(recentCount: number): number {
  return Math.max(0.4, 0.72 ** Math.max(0, recentCount));
}

/** Interval for repeat i of n, easing from start to end （慢-中-快渐进，不突变）. */
export function repeatInterval(startMs: number, endMs: number, index: number, times: number): number {
  if (times <= 1) return startMs;
  const t = index / (times - 1);
  const eased = t * t * (3 - 2 * t); // smoothstep
  return startMs + (endMs - startMs) * eased;
}

export function intensityGain(intensity: SeIntensity): number {
  return manifest.intensityGain[intensity] ?? 0.35;
}

// ---------- playback ----------

let seGain: GainNode | null = null;
const buffers = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<AudioBuffer | null>>();
const bags = new Map<string, ShuffleBag>();
const lastTriggeredAt = new Map<string, number>();
const recentTriggers = new Map<string, number[]>();
const active = new Set<{ source: AudioBufferSourceNode; gain: GainNode }>();
let timers: ReturnType<typeof setTimeout>[] = [];
let generation = 0;

function rampGain(node: GainNode, value: number, seconds: number) {
  const ctx = audioContext();
  const now = ctx.currentTime;
  node.gain.cancelScheduledValues(now);
  node.gain.setValueAtTime(node.gain.value, now);
  node.gain.linearRampToValueAtTime(value, now + seconds);
}

function seBus(): GainNode {
  if (!seGain) {
    const ctx = audioContext();
    seGain = ctx.createGain();
    seGain.gain.value = settings.seVolume;
    seGain.connect(seInput());
  }
  return seGain;
}

async function loadBuffer(name: string): Promise<AudioBuffer | null> {
  const cached = buffers.get(name);
  if (cached) return cached;
  const url = SE_ASSETS[name];
  if (!url) return null;
  let pending = loading.get(name);
  if (!pending) {
    pending = (async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) return null;
        const buffer = await audioContext().decodeAudioData(await response.arrayBuffer());
        buffers.set(name, buffer);
        return buffer;
      } catch {
        return null; // a broken slice degrades to silence, never an error
      } finally {
        loading.delete(name);
      }
    })();
    loading.set(name, pending);
  }
  return pending;
}

/**
 * Preload the common cues' slices so the first trigger doesn't wait on the
 * network. Call after the first tap unlocks audio. Daily/playful cues first,
 * then sweet; caps the work so a big library doesn't flood a phone.
 */
export async function preloadSe(): Promise<void> {
  const order: SeIntensity[] = ["daily", "playful", "sweet"];
  const names: string[] = [];
  for (const tier of order) {
    for (const def of SE_CUE_DEFS) {
      if (def.intensity !== tier) continue;
      for (const layer of def.layers) names.push(...layerFiles(layer).slice(0, 2));
    }
  }
  for (const name of names.slice(0, 40)) void loadBuffer(name);
}

function bagFor(cueId: string, layer: SeLayer): ShuffleBag {
  const key = `${cueId}:${layer.role}`;
  let bag = bags.get(key);
  if (!bag) {
    bag = new ShuffleBag(layerFiles(layer));
    bags.set(key, bag);
  }
  return bag;
}

export type PlaySeResult = "played" | "no-assets" | "cooldown" | "muted" | "unknown" | "locked";

function playSlice(
  buffer: AudioBuffer,
  gainValue: number,
  delayMs: number,
  shorten: number,
  gen: number,
): void {
  const ctx = audioContext();
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = 0.97 + Math.random() * 0.06; // 变体：音高/速度微变
  const gain = ctx.createGain();
  const startAt = ctx.currentTime + delayMs / 1000;
  const duration = Math.min(buffer.duration / source.playbackRate.value, shorten > 0 ? shorten : Infinity);
  const fadeIn = Math.min(0.06, duration / 4);
  const fadeOut = Math.min(0.14, duration / 3);
  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(gainValue, startAt + fadeIn);
  gain.gain.setValueAtTime(gainValue, Math.max(startAt + fadeIn, startAt + duration - fadeOut));
  gain.gain.linearRampToValueAtTime(0, startAt + duration);
  source.connect(gain);
  gain.connect(seBus());
  const entry = { source, gain };
  active.add(entry);
  source.onended = () => active.delete(entry);
  if (gen !== generation) return;
  source.start(startAt);
  source.stop(startAt + duration + 0.05);
}

/**
 * Trigger a cue. Missing slices, cooldown and mute all degrade silently;
 * the result says which, for the settings 试听 row. `preview` (settings
 * audition) bypasses cooldown and repeat-softening so each cue can be judged
 * on its own — one dimension at a time.
 */
export async function playCue(
  cue: SeCue,
  opts: { preview?: boolean } = {},
): Promise<PlaySeResult> {
  const def = BY_ID.get(cue.cue);
  if (!def) return "unknown";
  if (!cueHasAssets(def.id)) return "no-assets";
  if (settings.muted && !opts.preview) return "muted";
  if (!audioReady()) return "locked";

  const now = Date.now();
  const last = lastTriggeredAt.get(def.id) ?? 0;
  if (!opts.preview && now - last < def.cooldownMs) return "cooldown";
  lastTriggeredAt.set(def.id, now);

  // 第二次起缩短放轻： count triggers of this cue in the last 25s.
  const recent = (recentTriggers.get(def.id) ?? []).filter((t) => now - t < 25_000);
  const softening = opts.preview ? 1 : repeatGainScale(recent.length);
  recent.push(now);
  recentTriggers.set(def.id, recent);

  const intensity = cue.intensity ?? def.intensity;
  const base = intensityGain(intensity) * softening;
  const repeat = def.repeat ?? { times: 1, intervalMs: [0, 0] as [number, number], gainDecay: 1 };
  const gen = generation;

  let played = false;
  let atMs = 0;
  for (let i = 0; i < repeat.times; i++) {
    if (i > 0) {
      const interval = repeatInterval(repeat.intervalMs[0], repeat.intervalMs[1], i - 1, repeat.times - 1);
      atMs += interval * (0.9 + Math.random() * 0.2); // 间隔微变，不固定循环
    }
    const decay = repeat.gainDecay ** i;
    for (const layer of def.layers) {
      const name = bagFor(def.id, layer).next();
      if (!name) continue;
      const buffer = await loadBuffer(name);
      if (!buffer || gen !== generation) continue;
      const jitter = 0.88 + Math.random() * 0.24; // 音量微变
      const layerDelay = Math.random() * 180; // layers don't land mechanically together
      // A repeat soon after the last trigger is also shorter, not just lighter.
      const shorten = softening < 1 ? Math.max(0.5, buffer.duration * (0.55 + softening * 0.45)) : 0;
      playSlice(buffer, layer.gain * base * decay * jitter, atMs + layerDelay, shorten, gen);
      played = true;
    }
  }
  return played ? "played" : "no-assets";
}

/**
 * Fade everything out and stop: user stops, scene/outfit changes, page goes
 * to background. Never a hard cut.
 */
export function stopAllSe(fadeMs = 350): void {
  generation++;
  for (const timer of timers) clearTimeout(timer);
  timers = [];
  if (!seGain) return;
  const ctx = audioContext();
  const now = ctx.currentTime;
  for (const { source, gain } of [...active]) {
    try {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + fadeMs / 1000);
      source.stop(now + fadeMs / 1000 + 0.05);
    } catch {
      // already ended
    }
  }
  active.clear();
}

/** 切后台淡出停掉. Call once when the skin mounts. */
export function watchVisibilityForSe(): void {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") stopAllSe(250);
  });
}
