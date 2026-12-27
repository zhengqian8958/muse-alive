// Playing the character's voice, and the mixer the action sound effects
// （动作音效， core/se.ts) share with it.
//
// One AudioContext for the page, made on the first tap: a browser lets a
// context made during a tap keep playing later, when a reply arrives while
// nobody touches the page.
//
// Graph: voice -> voiceGain -> analyser -> master -> destination
//        se    -> duckGain  ------------> master -> destination
// The analyser sees only the voice, so the skin's level meter follows her
// speech, not the effects. Ducking lowers duckGain while she speaks
// （台词优先：音效自动压低，说完恢复）; master is the one-tap mute.

let context: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let voiceGain: GainNode | null = null;
let duckGain: GainNode | null = null;
let masterGain: GainNode | null = null;
let current: AudioBufferSourceNode | null = null;
const samples = new Float32Array(1024);

// Levels chosen before the context exists (settings load first, first tap
// later) are remembered and applied when the graph is built.
let voiceVolume = 1;
let muted = false;
let ducked = false;

/** How far effects drop under her voice. */
export const DUCK_LEVEL = 0.22;
const DUCK_DOWN_S = 0.12;
const DUCK_UP_S = 0.45;

function graph(): { ctx: AudioContext; out: AnalyserNode } {
  if (!context || !analyser || !voiceGain || !duckGain || !masterGain) {
    context = new AudioContext();
    analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    voiceGain = context.createGain();
    voiceGain.gain.value = voiceVolume;
    duckGain = context.createGain();
    duckGain.gain.value = ducked ? DUCK_LEVEL : 1;
    masterGain = context.createGain();
    masterGain.gain.value = muted ? 0 : 1;
    voiceGain.connect(analyser);
    analyser.connect(masterGain);
    duckGain.connect(masterGain);
    masterGain.connect(context.destination);
  }
  return { ctx: context, out: analyser };
}

/** Call from a tap. Returns whether sound can play now. */
export async function unlockAudio(): Promise<boolean> {
  const { ctx } = graph();
  if (ctx.state !== "running") {
    try {
      await ctx.resume();
    } catch {
      // stays suspended until a tap
    }
  }
  return ctx.state === "running";
}

export function audioReady(): boolean {
  return context?.state === "running";
}

/** The shared context, for the SE engine. Creates it if needed. */
export function audioContext(): AudioContext {
  return graph().ctx;
}

/** Where sound effects plug in: through the ducking gain, past the analyser. */
export function seInput(): GainNode {
  graph();
  if (!duckGain) throw new Error("audio graph not ready");
  return duckGain;
}

function ramp(param: AudioParam, value: number, seconds: number) {
  if (!context) return;
  const now = context.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + seconds);
}

/** Voice volume, 0..1. Independent of the SE volume. */
export function setVoiceVolume(value: number): void {
  voiceVolume = Math.min(1, Math.max(0, value));
  if (voiceGain) ramp(voiceGain.gain, voiceVolume, 0.05);
}

/** One-tap mute for voice and effects together. */
export function setMuted(value: boolean): void {
  muted = value;
  if (masterGain) ramp(masterGain.gain, muted ? 0 : 1, 0.08);
}

export function isMuted(): boolean {
  return muted;
}

/**
 * 台词优先： while she speaks, effects duck under the voice; when she stops
 * they come back up. Safe to call before the context exists.
 */
export function setDucking(on: boolean): void {
  ducked = on;
  if (duckGain) ramp(duckGain.gain, on ? DUCK_LEVEL : 1, on ? DUCK_DOWN_S : DUCK_UP_S);
}

export function isDucked(): boolean {
  return ducked;
}

function bytesOf(base64: string): Uint8Array {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** A WAVE file (base64) as an AudioBuffer. */
export async function decodeWav(base64: string): Promise<AudioBuffer> {
  const bytes = bytesOf(base64);
  return graph().ctx.decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
}

/** Little-endian 16-bit mono PCM (base64) as an AudioBuffer. */
export function decodePcm(base64: string, sampleRate: number): AudioBuffer {
  const bytes = bytesOf(base64);
  const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const buffer = graph().ctx.createBuffer(1, Math.max(1, pcm.length), sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < pcm.length; i++) data[i] = (pcm[i] ?? 0) / 32768;
  return buffer;
}

/** Play a voice buffer to its end, or until stopAudio(). */
export function playBuffer(buffer: AudioBuffer): Promise<void> {
  const { ctx } = graph();
  stopAudio();
  return new Promise((resolve) => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (voiceGain) source.connect(voiceGain);
    source.onended = () => {
      if (current === source) current = null;
      resolve();
    };
    current = source;
    source.start();
  });
}

export function stopAudio(): void {
  if (current) {
    const source = current;
    current = null;
    try {
      source.stop();
    } catch {
      // already ended
    }
  }
}

/** How loud the voice is right now, from 0 to about 1. */
export function audioLevel(): number {
  if (!analyser || !current) return 0;
  analyser.getFloatTimeDomainData(samples);
  let sum = 0;
  for (const v of samples) sum += v * v;
  return Math.min(1, Math.sqrt(sum / samples.length) * 4);
}
