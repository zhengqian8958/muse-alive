// Pure scheduling & randomization helpers for the action sound-effect engine.
// Kept free of Web Audio and bundled asset imports so unit tests run directly.

/** Shuffle bag: random order, never the same slice twice in a row. */
export class ShuffleBag {
  private readonly items: readonly string[];
  private bag: string[] = [];
  private last: string | null = null;
  constructor(items: readonly string[]) {
    this.items = items;
  }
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

export type RepeatSpec = {
  times: number;
  intervalMs: readonly [number, number];
  gainDecay: number;
};

/** Compute beat onset offsets (ms) and per-beat decay gains before any async buffer loads. */
export function planRepeatBeats(
  repeat: RepeatSpec,
  rand: () => number = Math.random,
): { offsetMs: number; decay: number }[] {
  const count = Math.max(1, Math.floor(repeat.times));
  const out: { offsetMs: number; decay: number }[] = [];
  let atMs = 0;
  for (let i = 0; i < count; i++) {
    if (i > 0) {
      const interval = repeatInterval(repeat.intervalMs[0], repeat.intervalMs[1], i - 1, count - 1);
      atMs += interval * (0.9 + rand() * 0.2); // 间隔微变，不固定循环
    }
    out.push({ offsetMs: atMs, decay: repeat.gainDecay ** i });
  }
  return out;
}
