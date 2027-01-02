// Pure client-side animation & outfit performance state machine.
// Kept decoupled from React, @hatch/space-sdk, and bundled media imports so
// unit tests can exercise every transition deterministically.
import {
  DEFAULT_OUTFIT_ID,
  getOutfit,
  listFidgetActions,
  pickActionForEmotion,
  pickDirectEmotionAction,
  resolveActionForOutfit,
  resolveOutfitId,
} from "../../../server/src/wardrobe";

export type DirectorPhase = "idle" | "fidget" | "reacting" | "exiting" | "entering";

export type DirectorState = {
  outfitId: string;
  pendingOutfitId: string | null;
  actionName: string;
  loop: boolean;
  phase: DirectorPhase;
  /** Monotonic counter incremented when a clip should restart from t=0. */
  playSeq: number;
};

export type DirectorStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type StageDirectorDeps = {
  hasOutfit: (outfitId: string) => boolean;
  hasAsset: (outfitId: string, actionName: string) => boolean;
  firstActionFor: (outfitId: string) => string | undefined;
  fallbackOutfitId: () => string;
  persistOutfit?: (outfitId: string) => void;
  storage?: DirectorStorage | null;
  random?: () => number;
};

export const OUTFIT_STORAGE_KEY = "muse-alive:outfit";
export const FIDGET_MIN_MS = 9_500;
export const FIDGET_MAX_MS = 16_500;
export const CLIP_LOAD_SAFETY_MS = 12_000;
export const CLIP_END_SAFETY_MS = 8_000;

export class StageDirector {
  private readonly deps: StageDirectorDeps;
  private state: DirectorState;
  private listeners = new Set<() => void>();
  private speaking = false;
  private pageVisible = true;
  private lastFidget: string | null = null;
  private queuedAfterEnterAction: string | null = null;
  private outfitSwitchInitiated = false;
  private turnPlayedActions = new Set<string>();
  private turnHasExplicitAction = false;
  private fidgetTimer: ReturnType<typeof setTimeout> | undefined;
  private safetyTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(deps: StageDirectorDeps) {
    this.deps = deps;
    const outfitId = this.initialOutfitId();
    // Page-open entrance: if the starting outfit ships an intro_peek_enter
    // clip, peek in once, then onClipEnded -> finishEnter settles to idle.
    const intro = this.hasAsset(outfitId, "intro_peek_enter");
    this.state = {
      outfitId,
      pendingOutfitId: null,
      actionName: intro ? "intro_peek_enter" : this.defaultActionFor(outfitId),
      loop: !intro,
      phase: intro ? "entering" : "idle",
      playSeq: 1,
    };
    if (intro) {
      this.armSafetyTimer(1, CLIP_LOAD_SAFETY_MS);
    } else {
      this.scheduleFidget();
    }
  }

  private rand(): number {
    return this.deps.random ? this.deps.random() : Math.random();
  }

  private hasAsset(outfitId: string, actionName: string): boolean {
    return this.deps.hasAsset(outfitId, actionName);
  }

  private defaultActionFor(outfitId: string): string {
    const meta = getOutfit(outfitId);
    const preferred = meta?.defaultAction || "idle_01_blink";
    if (this.hasAsset(outfitId, preferred)) return preferred;
    return this.deps.firstActionFor(outfitId) ?? "idle_01_blink";
  }

  private readCachedOutfitId(): string | null {
    try {
      const saved = this.deps.storage?.getItem(OUTFIT_STORAGE_KEY);
      const resolved = resolveOutfitId(saved);
      if (resolved && this.deps.hasOutfit(resolved)) return resolved;
    } catch {
      // storage may be restricted in embedded views
    }
    return null;
  }

  private cacheOutfitId(outfitId: string): void {
    if (!outfitId) return;
    try {
      this.deps.storage?.setItem(OUTFIT_STORAGE_KEY, outfitId);
    } catch {
      // ignore storage errors
    }
  }

  private initialOutfitId(): string {
    const cached = this.readCachedOutfitId();
    if (cached) return cached;
    const def = getOutfit(DEFAULT_OUTFIT_ID)?.id;
    if (def && this.deps.hasOutfit(def)) return def;
    return this.deps.fallbackOutfitId();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  get = () => this.state;

  private set(patch: Partial<DirectorState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }

  private clearFidgetTimer() {
    clearTimeout(this.fidgetTimer);
    this.fidgetTimer = undefined;
  }

  private clearSafetyTimer() {
    clearTimeout(this.safetyTimer);
    this.safetyTimer = undefined;
  }

  private armSafetyTimer(expectedSeq: number, ms = CLIP_LOAD_SAFETY_MS) {
    this.clearSafetyTimer();
    if (!this.pageVisible) return;
    this.safetyTimer = setTimeout(() => {
      if (this.state.playSeq === expectedSeq) {
        this.onClipEnded(expectedSeq);
      }
    }, ms);
  }

  private scheduleFidget() {
    this.clearFidgetTimer();
    if (!this.pageVisible || this.speaking || this.state.phase !== "idle") return;
    const candidates = listFidgetActions(this.state.outfitId).filter((name) =>
      this.hasAsset(this.state.outfitId, name),
    );
    if (candidates.length === 0) return;

    const delay = FIDGET_MIN_MS + Math.floor(this.rand() * (FIDGET_MAX_MS - FIDGET_MIN_MS));
    this.fidgetTimer = setTimeout(() => {
      if (!this.pageVisible || this.speaking || this.state.phase !== "idle") return;
      const pool = candidates.length > 1 ? candidates.filter((c) => c !== this.lastFidget) : candidates;
      const picked = pool[Math.floor(this.rand() * pool.length)] ?? candidates[0];
      if (!picked) return;
      this.lastFidget = picked;
      const nextSeq = this.state.playSeq + 1;
      this.set({
        actionName: picked,
        loop: false,
        phase: "fidget",
        playSeq: nextSeq,
      });
      this.armSafetyTimer(nextSeq, CLIP_LOAD_SAFETY_MS);
    }, delay);
  }

  private settleToIdle() {
    this.clearSafetyTimer();
    const base = this.defaultActionFor(this.state.outfitId);
    const needSeqBump = this.state.actionName !== base || !this.state.loop;
    this.set({
      actionName: base,
      loop: true,
      phase: "idle",
      playSeq: needSeqBump ? this.state.playSeq + 1 : this.state.playSeq,
    });
    this.scheduleFidget();
  }

  private playReaction(actionName: string, loop: boolean, opts?: { forceRestart?: boolean }) {
    this.clearFidgetTimer();
    this.clearSafetyTimer();
    const base = this.defaultActionFor(this.state.outfitId);
    const target = this.hasAsset(this.state.outfitId, actionName) ? actionName : base;
    if (target === base) {
      this.settleToIdle();
      return;
    }

    const sameClip = this.state.actionName === target && this.state.phase === "reacting";
    if (sameClip && !opts?.forceRestart) {
      if (this.state.loop === loop) return;
      this.set({ loop });
      if (!loop) {
        this.armSafetyTimer(this.state.playSeq, CLIP_END_SAFETY_MS);
      }
      return;
    }

    const nextSeq = this.state.playSeq + 1;
    this.set({
      actionName: target,
      loop,
      phase: "reacting",
      playSeq: nextSeq,
    });
    if (!loop) {
      this.armSafetyTimer(nextSeq, CLIP_LOAD_SAFETY_MS);
    }
  }

  private enterOutfit(targetOutfitId: string, afterAction: string | null) {
    this.clearFidgetTimer();
    this.clearSafetyTimer();
    this.lastFidget = null;
    this.queuedAfterEnterAction = afterAction;
    this.cacheOutfitId(targetOutfitId);

    if (this.hasAsset(targetOutfitId, "trans_enter")) {
      const nextSeq = this.state.playSeq + 1;
      this.set({
        outfitId: targetOutfitId,
        pendingOutfitId: null,
        actionName: "trans_enter",
        loop: false,
        phase: "entering",
        playSeq: nextSeq,
      });
      this.armSafetyTimer(nextSeq, CLIP_LOAD_SAFETY_MS);
      return;
    }

    const nextSeq = this.state.playSeq + 1;
    const base = this.defaultActionFor(targetOutfitId);
    this.set({
      outfitId: targetOutfitId,
      pendingOutfitId: null,
      actionName: base,
      loop: true,
      phase: "idle",
      playSeq: nextSeq,
    });
    this.finishEnter();
  }

  private finishEnter() {
    const queued = this.queuedAfterEnterAction;
    this.queuedAfterEnterAction = null;
    if (queued) {
      const validated = resolveActionForOutfit(this.state.outfitId, queued);
      const base = this.defaultActionFor(this.state.outfitId);
      if (validated && validated !== base && this.hasAsset(this.state.outfitId, validated)) {
        this.turnPlayedActions.add(validated);
        this.playReaction(validated, false);
        return;
      }
    }
    this.settleToIdle();
  }

  // ----- lifecycle & external triggers -----

  /** Called once when api.getState() finishes on page open. */
  syncInitialOutfit(outfitId: string | null | undefined) {
    // Never clobber an outfit switch that started before getState() resolved.
    if (this.outfitSwitchInitiated || this.state.pendingOutfitId || this.state.phase === "exiting") {
      return;
    }
    const resolved = resolveOutfitId(outfitId) ?? this.initialOutfitId();
    if (!resolved || !this.deps.hasOutfit(resolved)) return;
    this.cacheOutfitId(resolved);

    if (resolved === this.state.outfitId) {
      // Same outfit: never interrupt the page-open intro entrance.
      if (this.state.phase !== "entering") this.scheduleFidget();
      return;
    }

    const wasOpeningIntro = this.state.phase === "entering" && this.state.actionName === "intro_peek_enter";
    this.clearFidgetTimer();
    this.clearSafetyTimer();
    this.queuedAfterEnterAction = null;

    if (wasOpeningIntro && this.hasAsset(resolved, "intro_peek_enter")) {
      const nextSeq = this.state.playSeq + 1;
      this.set({
        outfitId: resolved,
        pendingOutfitId: null,
        actionName: "intro_peek_enter",
        loop: false,
        phase: "entering",
        playSeq: nextSeq,
      });
      this.armSafetyTimer(nextSeq, CLIP_LOAD_SAFETY_MS);
      return;
    }

    this.set({
      outfitId: resolved,
      pendingOutfitId: null,
      actionName: this.defaultActionFor(resolved),
      loop: true,
      phase: "idle",
      playSeq: this.state.playSeq + 1,
    });
    this.scheduleFidget();
  }

  /** Pause timers when hidden; resume fidgets & safety guard when returning to foreground. */
  setPageVisible(visible: boolean) {
    if (this.pageVisible === visible) return;
    this.pageVisible = visible;
    if (!visible) {
      this.clearFidgetTimer();
      this.clearSafetyTimer();
      return;
    }
    if (this.state.phase === "idle") {
      this.scheduleFidget();
    } else if (!this.state.loop) {
      this.armSafetyTimer(this.state.playSeq, CLIP_END_SAFETY_MS);
    }
  }

  /** Switch to another outfit with trans_exit -> swap -> trans_enter choreography. */
  switchOutfit(
    targetOutfitId: string,
    opts?: { afterAction?: string | null; persist?: boolean },
  ) {
    const resolved = resolveOutfitId(targetOutfitId);
    if (!resolved || !this.deps.hasOutfit(resolved)) return;
    this.outfitSwitchInitiated = true;
    this.cacheOutfitId(resolved);

    if (opts?.persist) {
      this.deps.persistOutfit?.(resolved);
    }

    const activeOrPending = this.state.pendingOutfitId ?? this.state.outfitId;
    if (resolved === activeOrPending) {
      if (opts?.afterAction) {
        if (this.state.phase === "exiting" || this.state.phase === "entering") {
          this.queuedAfterEnterAction = opts.afterAction;
        } else {
          const valid = resolveActionForOutfit(resolved, opts.afterAction);
          if (valid) this.playReaction(valid, false);
        }
      }
      return;
    }

    this.clearFidgetTimer();
    this.clearSafetyTimer();
    this.queuedAfterEnterAction = opts?.afterAction ?? null;

    // If we're already mid-exit to some other outfit, just redirect pending target.
    if (this.state.phase === "exiting") {
      this.set({ pendingOutfitId: resolved });
      return;
    }

    if (this.hasAsset(this.state.outfitId, "trans_exit")) {
      const nextSeq = this.state.playSeq + 1;
      this.set({
        pendingOutfitId: resolved,
        actionName: "trans_exit",
        loop: false,
        phase: "exiting",
        playSeq: nextSeq,
      });
      this.armSafetyTimer(nextSeq, CLIP_LOAD_SAFETY_MS);
      return;
    }

    this.enterOutfit(resolved, opts?.afterAction ?? null);
  }

  /** User manually previews an action from the Wardrobe panel (plays one clean cycle). */
  previewAction(actionName: string) {
    if (this.state.phase === "exiting" || this.state.phase === "entering") {
      this.queuedAfterEnterAction = actionName;
      return;
    }
    const valid = resolveActionForOutfit(this.state.outfitId, actionName);
    if (!valid || !this.hasAsset(this.state.outfitId, valid)) return;
    this.playReaction(valid, false, { forceRestart: true });
  }

  // ----- conversation hooks (called by TalkStore) -----

  onWaiting() {
    this.speaking = false;
    this.turnPlayedActions.clear();
    this.turnHasExplicitAction = false;
    if (this.state.phase === "exiting" || this.state.phase === "entering") {
      this.queuedAfterEnterAction = null;
      return;
    }
    // Outfits with a dedicated `thinking` action animate thoughtfully while waiting for Muse's reply.
    const thinkingAction = pickDirectEmotionAction(this.state.outfitId, "thinking");
    if (thinkingAction && this.hasAsset(this.state.outfitId, thinkingAction)) {
      this.playReaction(thinkingAction, true);
      return;
    }
    this.settleToIdle();
  }

  onReplyStart(args: {
    outfitId: string | null | undefined;
    action: string | null | undefined;
    turnAction?: string | null | undefined;
    emotion: string;
  }) {
    this.speaking = true;
    this.clearFidgetTimer();
    this.turnPlayedActions.clear();

    const targetOutfit = resolveOutfitId(args.outfitId);
    const activeOrPending = this.state.pendingOutfitId ?? this.state.outfitId;
    const effectiveOutfit = targetOutfit ?? activeOrPending;
    const explicitTurnAction = resolveActionForOutfit(effectiveOutfit, args.turnAction);
    const explicitAction = resolveActionForOutfit(effectiveOutfit, args.action) ?? explicitTurnAction;
    this.turnHasExplicitAction = Boolean(explicitTurnAction);

    // Kick off outfit transition immediately upon reply arrival (while voice is fetched).
    // Without an outfit switch, wait for the first spoken segment to start the reaction
    // so it plays once in sync with speech instead of restarting during voice wait.
    if (targetOutfit && targetOutfit !== activeOrPending) {
      const chosenAction = explicitAction ?? pickActionForEmotion(effectiveOutfit, args.emotion);
      this.switchOutfit(targetOutfit, { afterAction: chosenAction, persist: false });
      return;
    }

    if (this.state.phase === "exiting" || this.state.phase === "entering") {
      const chosenAction = explicitAction ?? pickActionForEmotion(effectiveOutfit, args.emotion);
      this.queuedAfterEnterAction = chosenAction;
    }
  }

  onSegment(args: {
    index: number;
    emotion: string;
    action: string | null | undefined;
    turnAction?: string | null | undefined;
  }) {
    this.speaking = true;
    this.clearFidgetTimer();

    const effectiveOutfit = this.state.pendingOutfitId ?? this.state.outfitId;
    const base = this.defaultActionFor(effectiveOutfit);
    const explicitSegmentAction = resolveActionForOutfit(effectiveOutfit, args.action);
    const explicitTurnAction =
      args.index === 0 ? resolveActionForOutfit(effectiveOutfit, args.turnAction) : null;

    let chosenAction: string | null = null;
    if (explicitSegmentAction) {
      chosenAction = explicitSegmentAction;
    } else if (explicitTurnAction) {
      chosenAction = explicitTurnAction;
    } else if (args.index === 0 || !this.turnHasExplicitAction) {
      chosenAction = pickActionForEmotion(effectiveOutfit, args.emotion);
    }

    if (!chosenAction) return;

    if (this.state.phase === "exiting" || this.state.phase === "entering") {
      // Preserve an already-queued action unless a later segment explicitly requests a new one.
      if (explicitSegmentAction || !this.queuedAfterEnterAction) {
        this.queuedAfterEnterAction = chosenAction;
      }
      return;
    }

    if (chosenAction === base) {
      // Let an in-flight one-shot reaction finish its cycle cleanly instead of cutting it off.
      if (this.state.phase === "reacting" && !this.state.loop && this.state.actionName !== base) {
        return;
      }
      this.settleToIdle();
      return;
    }

    // Play each distinct reaction at most once per turn (one clean cycle -> settle to idle).
    if (this.turnPlayedActions.has(chosenAction)) return;
    this.turnPlayedActions.add(chosenAction);
    this.playReaction(chosenAction, false);
  }

  onSpeechEnd() {
    this.speaking = false;
    if (this.state.phase === "exiting" || this.state.phase === "entering") {
      return;
    }
    const base = this.defaultActionFor(this.state.outfitId);
    if (this.state.phase === "reacting" && this.state.actionName !== base) {
      if (this.state.loop) {
        // Let any looping reaction finish its current cycle cleanly back to the anchor pose.
        this.set({ loop: false });
        this.armSafetyTimer(this.state.playSeq, 4_200);
      }
      return;
    }
    this.settleToIdle();
  }

  /**
   * Invoked by Stage once a non-looping clip actually starts presenting frames.
   * Re-arms the safety guard from actual playback start using the video's
   * duration so slow network loads never truncate an animation mid-cycle.
   */
  onClipPlaying(seq: number, durationSec?: number) {
    if (seq !== this.state.playSeq || this.state.loop || !this.pageVisible) return;
    const ms =
      typeof durationSec === "number" && Number.isFinite(durationSec) && durationSec > 0
        ? Math.max(3_500, Math.min(20_000, Math.ceil(durationSec * 1000) + 1_500))
        : CLIP_END_SAFETY_MS;
    this.armSafetyTimer(seq, ms);
  }

  /** Invoked by Stage when the active non-looping video clip fires `ended`. */
  onClipEnded(seq: number) {
    if (seq !== this.state.playSeq) return;
    this.clearSafetyTimer();

    if (this.state.phase === "exiting") {
      const nextOutfit = this.state.pendingOutfitId ?? this.state.outfitId;
      this.enterOutfit(nextOutfit, this.queuedAfterEnterAction);
      return;
    }
    if (this.state.phase === "entering") {
      this.finishEnter();
      return;
    }
    if (this.state.phase === "fidget" || this.state.phase === "reacting") {
      this.settleToIdle();
    }
  }

  /** Clean up internal timers (used in tests or teardown). */
  dispose() {
    this.clearFidgetTimer();
    this.clearSafetyTimer();
    this.listeners.clear();
  }
}
