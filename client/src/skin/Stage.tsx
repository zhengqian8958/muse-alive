// The character stage (Scheme A: always-on full-body dynamic WebM animations).
//
// Idle, waiting, and speaking all keep the full-body transparent animation on
// stage, driven by StageDirector (outfit transitions, reactions, and ambient
// fidgets). A double-buffered A/B <video> pair eliminates black/transparent
// flashes when switching clips. The 16 handcrafted emotion faces live as a
// compact voice-reactive Expression Badge beside the dialogue bubble.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { getOutfit, pickActionForEmotion, resolveActionForOutfit } from "../../../server/src/wardrobe";
import { director, getOutfitAssets, OUTFITS, useDirector } from "../core/director";
import { faceOf } from "../core/faces";
import { PokeTracker, type AnimeStickerKind, type PokeRecoil } from "../core/poke";
import { formatDisplayedLine, usePrefs } from "../core/prefs";
import { audioLevel, EMOTIONS, talk, type Emotion, type Mood } from "../core/talk";
import { AnimeSticker } from "./stickers";

type FloatingSticker = {
  id: number;
  kind: AnimeStickerKind;
  xPct: number;
  yPct: number;
  dxPx: number;
  dyPx: number;
  rotDeg: number;
  scale: number;
  delayMs: number;
};

const STICKER_TTL_MS = 1_150;
const RECOIL_TTL_MS = 280;
const MAX_ACTIVE_STICKERS = 18;

type SlotClip = {
  key: string;
  src: string;
  safariSrc: string | null;
  loop: boolean;
  seq: number;
};

const preloadedClipUrls = new Set<string>();

function safariMimeType(url: string): string {
  return /\.mov(?:$|[?#])/i.test(url) ? "video/quicktime" : 'video/mp4; codecs="hvc1"';
}

function isSafariAlphaBrowser(): boolean {
  if (typeof navigator === "undefined" || typeof document === "undefined") return false;
  const ua = navigator.userAgent;
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|Edg|OPR|Android/i.test(ua);
  if (!isSafari) return false;
  const v = document.createElement("video");
  return v.canPlayType('video/mp4; codecs="hvc1"') !== "" || v.canPlayType("video/quicktime") !== "";
}

function canPreloadUrl(url: string | null | undefined): url is string {
  return (
    typeof url === "string" &&
    url.length > 0 &&
    !url.startsWith("data:") &&
    !url.startsWith("blob:") &&
    !preloadedClipUrls.has(url)
  );
}

/** Writes the voice's loudness to --level on the element, every frame. */
function useVoiceLevel(active: boolean) {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!active || !element) return;
    let level = 0;
    let frame = requestAnimationFrame(function tick() {
      level = level * 0.7 + audioLevel() * 0.3;
      element.style.setProperty("--level", level.toFixed(3));
      frame = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(frame);
      element.style.setProperty("--level", "0");
    };
  }, [active]);
  return ref;
}

export function Stage({
  mood,
  emotion,
  line,
  subtitle,
  pokeLine,
  pokeSubtitle,
  characterName,
  greeting,
}: {
  mood: Mood;
  emotion: Emotion;
  line: string | null;
  subtitle: string | null;
  pokeLine: string | null;
  pokeSubtitle: string | null;
  characterName: string;
  greeting: { greeting: string; greetingSubtitle: string };
}) {
  const dir = useDirector();
  const { subtitleMode } = usePrefs();
  const stageVoiceRef = useVoiceLevel(mood === "speaking");
  const badgeVoiceRef = useVoiceLevel(mood === "speaking");

  const assets = getOutfitAssets(dir.outfitId);
  const currentClip = assets?.actions[dir.actionName] ?? (assets ? Object.values(assets.actions)[0] : undefined);
  const targetSrc = currentClip?.file ?? null;
  const targetSafariSrc = currentClip?.safariFile ?? null;
  const targetKey = `${dir.outfitId}:${dir.actionName}`;
  const anchorSrc = assets?.anchor ?? null;

  const [reducedMotion] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [preferSafari] = useState(isSafariAlphaBrowser);
  const effectiveSafariSrc = preferSafari ? targetSafariSrc : null;
  const activeMediaUrl = effectiveSafariSrc ?? targetSrc;
  const [slots, setSlots] = useState<[SlotClip | null, SlotClip | null]>([null, null]);
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
  const [hasFirstFrame, setHasFirstFrame] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [stickers, setStickers] = useState<FloatingSticker[]>([]);
  const [recoil, setRecoil] = useState<PokeRecoil | null>(null);

  const pokeTrackerRef = useRef<PokeTracker | null>(null);
  const stickerSeqRef = useRef(0);
  const recoilTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const stickerTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const videoRefs = useRef<[HTMLVideoElement | null, HTMLVideoElement | null]>([null, null]);
  const activeSlotRef = useRef<0 | 1>(0);
  const slotsRef = useRef<[SlotClip | null, SlotClip | null]>([null, null]);
  const latestSeqRef = useRef<number>(dir.playSeq);
  const promotedSeqRef = useRef<number>(0);
  const pendingPromoteSeqRef = useRef<number>(0);
  const pendingPromoteCleanupRef = useRef<(() => void) | null>(null);

  activeSlotRef.current = activeSlot;
  slotsRef.current = slots;
  latestSeqRef.current = dir.playSeq;

  useEffect(() => {
    const timers = stickerTimersRef.current;
    return () => {
      pendingPromoteCleanupRef.current?.();
      pendingPromoteCleanupRef.current = null;
      clearTimeout(recoilTimerRef.current);
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  // Pause video decoders & idle timers while the tab is hidden; resume cleanly on return.
  useEffect(() => {
    const onVisibility = () => {
      const visible = document.visibilityState === "visible";
      director.setPageVisible(visible);
      if (reducedMotion) return;
      if (!visible) {
        for (const el of videoRefs.current) el?.pause();
        return;
      }
      const activeEl = videoRefs.current[activeSlotRef.current];
      if (activeEl && !activeEl.ended) {
        void activeEl.play().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [reducedMotion]);

  // Schedule clip updates into the A/B double buffer without flickering.
  useEffect(() => {
    if (!targetSrc || reducedMotion) return;
    setVideoFailed(false);

    const curIdx = activeSlotRef.current;
    const curClip = slotsRef.current[curIdx];

    // Case 1: Same clip already active.
    if (curClip && curClip.key === targetKey && curClip.src === targetSrc) {
      const el = videoRefs.current[curIdx];
      if (curClip.seq === dir.playSeq) {
        // Only `loop` changed (e.g. speech ended -> finish current cycle).
        if (curClip.loop !== dir.loop) {
          if (el) el.loop = dir.loop;
          setSlots((prev) => {
            const next: [SlotClip | null, SlotClip | null] = [prev[0], prev[1]];
            const item = next[curIdx];
            if (item) next[curIdx] = { ...item, loop: dir.loop };
            return next;
          });
        }
        return;
      }
      // Same clip explicitly re-triggered (bumped playSeq): restart cleanly in place.
      promotedSeqRef.current = dir.playSeq;
      if (el) {
        el.muted = true;
        el.loop = dir.loop;
        try {
          el.currentTime = 0;
        } catch {
          // Ignore seek error if stream is not yet seekable.
        }
        void el.play().catch(() => {});
        if (el.readyState >= 2) {
          setHasFirstFrame(true);
        }
      }
      setSlots((prev) => {
        const next: [SlotClip | null, SlotClip | null] = [prev[0], prev[1]];
        next[curIdx] = {
          key: targetKey,
          src: targetSrc,
          safariSrc: effectiveSafariSrc,
          loop: dir.loop,
          seq: dir.playSeq,
        };
        return next;
      });
      return;
    }

    // Case 2: Cold mount — load directly into slot 0.
    if (!curClip) {
      activeSlotRef.current = 0;
      setSlots([
        { key: targetKey, src: targetSrc, safariSrc: effectiveSafariSrc, loop: dir.loop, seq: dir.playSeq },
        null,
      ]);
      setActiveSlot(0);
      return;
    }

    // Case 3: New clip — load into the standby buffer, then swap once its own frames are ready.
    const nextIdx: 0 | 1 = curIdx === 0 ? 1 : 0;
    setSlots((prev) => {
      const next: [SlotClip | null, SlotClip | null] = [prev[0], prev[1]];
      next[nextIdx] = {
        key: targetKey,
        src: targetSrc,
        safariSrc: effectiveSafariSrc,
        loop: dir.loop,
        seq: dir.playSeq,
      };
      return next;
    });
  }, [targetKey, targetSrc, effectiveSafariSrc, dir.loop, dir.playSeq, reducedMotion]);

  const handleSlotReady = useCallback((idx: 0 | 1, clip: SlotClip, targetEl?: HTMLVideoElement | null) => {
    const el = targetEl ?? videoRefs.current[idx];
    if (!el) return;
    // Ignore stale loads from superseded clips.
    if (clip.seq !== latestSeqRef.current) return;
    // A seeked-gated promotion is already pending for this clip.
    if (pendingPromoteSeqRef.current === clip.seq) return;
    // Promote / seek each playSeq at most once so onLoadedData + onCanPlay never re-seek to 0.
    if (promotedSeqRef.current === clip.seq) {
      setHasFirstFrame(true);
      setVideoFailed(false);
      if (el.paused && !el.ended) {
        void el.play().catch(() => {});
      }
      return;
    }

    const prevIdx = activeSlotRef.current;
    const isPromoting = idx !== prevIdx;
    promotedSeqRef.current = clip.seq;

    el.muted = true;
    el.loop = clip.loop;

    const commit = () => {
      if (clip.seq !== latestSeqRef.current) return;
      void el.play().catch(() => {});
      setHasFirstFrame(true);
      setVideoFailed(false);
      if (isPromoting) {
        activeSlotRef.current = idx;
        setActiveSlot(idx);
        const prevEl = videoRefs.current[prevIdx];
        if (prevEl && prevEl !== el) {
          prevEl.pause();
        }
      }
    };

    pendingPromoteCleanupRef.current?.();
    pendingPromoteCleanupRef.current = null;

    // When reusing a cached standby slot paused mid/end-clip, wait for `seeked`
    // (bounded by a short fallback timer) so frame 0 is ready before flipping activeSlot.
    if (isPromoting && el.currentTime > 0.05) {
      let settled = false;
      let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
      const cleanup = () => {
        el.removeEventListener("seeked", finish);
        clearTimeout(fallbackTimer);
        if (pendingPromoteSeqRef.current === clip.seq) {
          pendingPromoteSeqRef.current = 0;
        }
      };
      const finish = () => {
        if (settled) return;
        settled = true;
        cleanup();
        if (pendingPromoteCleanupRef.current === cleanup) {
          pendingPromoteCleanupRef.current = null;
        }
        commit();
      };
      pendingPromoteSeqRef.current = clip.seq;
      pendingPromoteCleanupRef.current = cleanup;
      el.addEventListener("seeked", finish, { once: true });
      fallbackTimer = setTimeout(finish, 150);
      try {
        el.currentTime = 0;
      } catch {
        finish();
      }
      return;
    }

    commit();
  }, []);

  const handleSlotPlaying = useCallback((idx: 0 | 1, clip: SlotClip, targetEl?: HTMLVideoElement | null) => {
    const el = targetEl ?? videoRefs.current[idx];
    if (!el || clip.seq !== latestSeqRef.current || clip.loop) return;
    director.onClipPlaying(clip.seq, el.duration);
  }, []);

  // Warm the HTTP cache with reaction & transition clips while idle so outfit
  // switches and chat reactions start without network stalls.
  useEffect(() => {
    if (reducedMotion || !hasFirstFrame || dir.phase !== "idle" || mood !== "idle") return;
    if (typeof document === "undefined" || document.visibilityState !== "visible") return;

    const pickUrl = (clip: { file: string; safariFile?: string | null } | undefined) =>
      clip ? (preferSafari && clip.safariFile ? clip.safariFile : clip.file) : null;

    const queue: string[] = [];
    const enqueue = (url: string | null | undefined) => {
      if (canPreloadUrl(url) && url !== activeMediaUrl && !queue.includes(url)) {
        queue.push(url);
      }
    };

    const currentAssets = getOutfitAssets(dir.outfitId);
    if (currentAssets) {
      for (const [name, clip] of Object.entries(currentAssets.actions)) {
        if (name.startsWith("react_") || name === "trans_exit") enqueue(pickUrl(clip));
      }
      for (const [name, clip] of Object.entries(currentAssets.actions)) {
        if (name.startsWith("idle_")) enqueue(pickUrl(clip));
      }
    }
    for (const outfit of OUTFITS) {
      if (outfit.id === dir.outfitId) continue;
      const otherAssets = getOutfitAssets(outfit.id);
      if (!otherAssets) continue;
      enqueue(pickUrl(otherAssets.actions.trans_enter));
      enqueue(pickUrl(otherAssets.actions[outfit.defaultAction]));
    }

    if (queue.length === 0) return;

    let cancelled = false;
    const controller = new AbortController();
    let idleHandle: number | undefined;
    let delayTimer: ReturnType<typeof setTimeout> | undefined;

    const run = async () => {
      for (const url of queue) {
        if (cancelled || document.visibilityState !== "visible") return;
        try {
          const response = await fetch(url, { signal: controller.signal });
          if (response.ok) {
            await response.arrayBuffer();
            preloadedClipUrls.add(url);
          }
        } catch {
          if (cancelled) return;
        }
        await new Promise<void>((resolve) => {
          delayTimer = setTimeout(resolve, 250);
        });
      }
    };

    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      idleHandle = window.requestIdleCallback(() => void run(), { timeout: 2500 });
    } else {
      delayTimer = setTimeout(() => void run(), 700);
    }

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(delayTimer);
      if (idleHandle !== undefined && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleHandle);
      }
    };
  }, [dir.outfitId, dir.phase, hasFirstFrame, mood, preferSafari, reducedMotion, activeMediaUrl]);

  // Whenever a slot receives a clip, ensure playback starts — and if the standby
  // <video> already holds the exact same cached clip (same key, so React kept the
  // element mounted with readyState >= 2), promote it immediately.
  // Different clips get a fresh <video> element via `key`, starting at readyState 0.
  useEffect(() => {
    if (reducedMotion) return;
    for (const idx of [0, 1] as const) {
      const clip = slots[idx];
      const el = videoRefs.current[idx];
      if (!clip || !el) continue;
      el.muted = true;
      if (clip.seq === latestSeqRef.current) {
        el.loop = clip.loop;
      }
      if (idx === activeSlot) {
        if (clip.seq === latestSeqRef.current && promotedSeqRef.current !== clip.seq && el.readyState >= 2) {
          handleSlotReady(idx, clip, el);
        } else if (clip.seq === latestSeqRef.current && !el.ended) {
          void el.play().catch(() => {
            // Autoplay promise may reject before user gesture; muted videos normally succeed.
          });
        }
      } else if (clip.seq === latestSeqRef.current && promotedSeqRef.current !== clip.seq && el.readyState >= 2) {
        handleSlotReady(idx, clip, el);
      }
    }
  }, [slots, activeSlot, reducedMotion, handleSlotReady]);

  const handleSlotEnded = useCallback((idx: 0 | 1, clip: SlotClip) => {
    if (idx !== activeSlotRef.current) return;
    if (clip.seq !== latestSeqRef.current) return;
    if (clip.loop) return;
    director.onClipEnded(clip.seq);
  }, []);

  const handleSlotError = useCallback((idx: 0 | 1, clip: SlotClip) => {
    if (clip.seq !== latestSeqRef.current) return;
    pendingPromoteCleanupRef.current?.();
    pendingPromoteCleanupRef.current = null;
    if (promotedSeqRef.current === clip.seq) {
      promotedSeqRef.current = 0;
    }
    setVideoFailed(true);
    if (!clip.loop) {
      director.onClipEnded(clip.seq);
    }
    if (idx === activeSlotRef.current) {
      setHasFirstFrame(false);
    }
  }, []);

  const switchingTarget = dir.pendingOutfitId
    ? getOutfit(dir.pendingOutfitId)
    : dir.phase === "entering"
      ? getOutfit(dir.outfitId)
      : null;

  const showAnchorFallback = Boolean(anchorSrc) && (reducedMotion || videoFailed || !hasFirstFrame);

  // DesktopDoll-style 4-zone touch interaction: floating 2D anime stickers,
  // streak escalation (headpats -> hearts, chest -> flushed, repeated legs -> angry),
  // expression badge sync, micro-line bubble, and full-body reaction animation.
  function poke(event: MouseEvent<HTMLDivElement>) {
    if (mood === "speaking" || mood === "waiting") return;
    void talk.unlock();

    const box = event.currentTarget.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return;
    const xRatio = (event.clientX - box.left) / box.width;
    const yRatio = (event.clientY - box.top) / box.height;

    if (!pokeTrackerRef.current) pokeTrackerRef.current = new PokeTracker();
    const outcome = pokeTrackerRef.current.poke(xRatio, yRatio);
    if (!outcome) return;

    // 1. Update expression badge + zero-latency micro-line bubble.
    talk.reactPoke({ emotion: outcome.emotion, line: outcome.line, subtitle: outcome.subtitle });

    // 2. Drive full-body animation (respect reducedMotion).
    if (!reducedMotion) {
      const preferred = outcome.preferredAction
        ? resolveActionForOutfit(dir.outfitId, outcome.preferredAction)
        : null;
      const action = preferred ?? pickActionForEmotion(dir.outfitId, outcome.actionEmotion, dir.actionName);
      director.previewAction(action);

      // 3. Subtle tactile figure recoil.
      clearTimeout(recoilTimerRef.current);
      setRecoil(null);
      requestAnimationFrame(() => setRecoil(outcome.recoil));
      recoilTimerRef.current = setTimeout(() => setRecoil(null), RECOIL_TTL_MS);

      // 4. Spawn 2D anime sticker burst at the exact click point.
      const xPct = Math.min(88, Math.max(12, xRatio * 100));
      const yPct = Math.min(90, Math.max(8, yRatio * 100));
      const batch: FloatingSticker[] = outcome.stickers.map((kind, i) => {
        const count = outcome.stickers.length;
        const spread = count > 1 ? (i / (count - 1) - 0.5) * 68 : 0;
        const jitterX = (Math.random() - 0.5) * 20;
        const id = ++stickerSeqRef.current;
        return {
          id,
          kind,
          xPct,
          yPct,
          dxPx: Math.round(spread + jitterX),
          dyPx: Math.round(-62 - Math.random() * 44),
          rotDeg: Math.round((Math.random() - 0.5) * 32),
          scale: Number((0.88 + Math.random() * 0.3).toFixed(2)),
          delayMs: i * 75,
        };
      });
      const ids = new Set(batch.map((s) => s.id));
      setStickers((prev) => [...prev, ...batch].slice(-MAX_ACTIVE_STICKERS));
      const timer = setTimeout(() => {
        stickerTimersRef.current.delete(timer);
        setStickers((prev) => prev.filter((s) => !ids.has(s.id)));
      }, STICKER_TTL_MS + batch.length * 80);
      stickerTimersRef.current.add(timer);
    }
  }

  const shownRawLine = pokeLine ?? line;
  const shownRawSubtitle = pokeLine ? pokeSubtitle : subtitle;
  const shownSpeech = shownRawLine
    ? formatDisplayedLine(shownRawLine, shownRawSubtitle, subtitleMode)
    : formatDisplayedLine(greeting.greeting, greeting.greetingSubtitle, subtitleMode);

  return (
    <main className="stage">
      <div
        className={`figure is-${mood} phase-${dir.phase}${recoil ? ` recoil-${recoil}` : ""}`}
        role="img"
        aria-label={characterName}
        onClick={poke}
      >
        <div className="stage-glow" ref={stageVoiceRef} aria-hidden="true" />
        <div className="ground" />
        <div className="idle-layer" aria-hidden="true">
          {showAnchorFallback && anchorSrc && <img className="idle-poster" src={anchorSrc} alt="" />}
          {!reducedMotion &&
            ([0, 1] as const).map((idx) => {
              const clip = slots[idx];
              if (!clip) return null;
              const isActive = idx === activeSlot && hasFirstFrame && !videoFailed;
              return (
                <video
                  key={`slot-${idx}-${clip.key}`}
                  data-clip-key={clip.key}
                  className={`idle-anim ${isActive ? "is-active" : "is-standby"}`}
                  src={clip.safariSrc ? undefined : clip.src}
                  autoPlay
                  muted
                  loop={clip.loop}
                  playsInline
                  preload="auto"
                  ref={(el) => {
                    if (el) {
                      el.muted = true;
                      videoRefs.current[idx] = el;
                    } else if (videoRefs.current[idx]?.dataset.clipKey === clip.key) {
                      videoRefs.current[idx] = null;
                    }
                  }}
                  onLoadedData={(e) => handleSlotReady(idx, clip, e.currentTarget)}
                  onCanPlay={(e) => handleSlotReady(idx, clip, e.currentTarget)}
                  onPlaying={(e) => handleSlotPlaying(idx, clip, e.currentTarget)}
                  onEnded={() => handleSlotEnded(idx, clip)}
                  onError={() => handleSlotError(idx, clip)}
                >
                  {clip.safariSrc && (
                    <>
                      <source src={clip.safariSrc} type={safariMimeType(clip.safariSrc)} />
                      <source src={clip.src} type="video/webm" />
                    </>
                  )}
                </video>
              );
            })}
        </div>
        {stickers.length > 0 && (
          <div className="poke-layer" aria-hidden="true">
            {stickers.map((s) => (
              <span
                key={s.id}
                className={`poke-sticker is-${s.kind}`}
                style={
                  {
                    left: `${s.xPct}%`,
                    top: `${s.yPct}%`,
                    "--dx": `${s.dxPx}px`,
                    "--dy": `${s.dyPx}px`,
                    "--rot": `${s.rotDeg}deg`,
                    "--sc": s.scale,
                    animationDelay: `${s.delayMs}ms`,
                  } as CSSProperties
                }
              >
                <AnimeSticker kind={s.kind} />
              </span>
            ))}
          </div>
        )}
      </div>

      {switchingTarget && (
        <div className="outfit-toast glass" role="status" aria-live="polite">
          {dir.phase === "exiting" ? "正在换装" : "换上了"} · {switchingTarget.name}
        </div>
      )}

      <div className="speech">
        <div className={`bubble ${mood === "speaking" ? "is-speaking" : ""}`} aria-live="polite">
          <div className="bubble-row">
            <div className="face-badge" ref={badgeVoiceRef} aria-hidden="true">
              <div className="face-badge-halo" />
              <div className="faces">
                {EMOTIONS.map((e) => (
                  <img key={e} className={e === emotion ? "shown" : ""} src={faceOf(e)} alt="" />
                ))}
              </div>
            </div>
            <div className="bubble-text">
              {mood === "waiting" ? (
                <span className="dots" role="img" aria-label="思考中">
                  <i />
                  <i />
                  <i />
                </span>
              ) : (
                <div key={`${shownSpeech.primary}:${shownSpeech.secondary ?? ""}`}>
                  <p lang={shownSpeech.primaryLang}>{shownSpeech.primary}</p>
                  {shownSpeech.secondary && (
                    <p className="subtitle" lang={shownSpeech.secondaryLang ?? undefined}>
                      {shownSpeech.secondary}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
