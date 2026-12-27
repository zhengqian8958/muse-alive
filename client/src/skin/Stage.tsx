// The character stage (Scheme A: always-on full-body dynamic WebM animations).
//
// Idle, waiting, and speaking all keep the full-body transparent animation on
// stage, driven by StageDirector (outfit transitions, reactions, and ambient
// fidgets). A double-buffered A/B <video> pair eliminates black/transparent
// flashes when switching clips. The 16 handcrafted emotion faces live as a
// compact voice-reactive Expression Badge beside the dialogue bubble.
import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { getOutfit, pickActionForEmotion } from "../../../server/src/wardrobe";
import { director, getOutfitAssets, useDirector } from "../core/director";
import { faceOf } from "../core/faces";
import { audioLevel, EMOTIONS, type Emotion, type Mood } from "../core/talk";

type SlotClip = {
  src: string;
  loop: boolean;
  seq: number;
};

function normalizeMediaUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("data:") || url.startsWith("blob:")) return url;
  try {
    const base = typeof document !== "undefined" ? document.baseURI : window.location.href;
    return new URL(url, base).href;
  } catch {
    return url;
  }
}

function isClipReadyInElement(el: HTMLVideoElement, clipSrc: string): boolean {
  if (el.readyState < 2 || !el.currentSrc) return false;
  return normalizeMediaUrl(el.currentSrc) === normalizeMediaUrl(clipSrc);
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
  characterName,
  greeting,
}: {
  mood: Mood;
  emotion: Emotion;
  line: string | null;
  subtitle: string | null;
  characterName: string;
  greeting: { greeting: string; greetingSubtitle: string };
}) {
  const dir = useDirector();
  const stageVoiceRef = useVoiceLevel(mood === "speaking");
  const badgeVoiceRef = useVoiceLevel(mood === "speaking");

  const assets = getOutfitAssets(dir.outfitId);
  const currentClip = assets?.actions[dir.actionName] ?? (assets ? Object.values(assets.actions)[0] : undefined);
  const targetSrc = currentClip?.file ?? null;
  const anchorSrc = assets?.anchor ?? null;

  const [reducedMotion] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [slots, setSlots] = useState<[SlotClip | null, SlotClip | null]>([null, null]);
  const [activeSlot, setActiveSlot] = useState<0 | 1>(0);
  const [hasFirstFrame, setHasFirstFrame] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);

  const videoRefs = useRef<[HTMLVideoElement | null, HTMLVideoElement | null]>([null, null]);
  const activeSlotRef = useRef<0 | 1>(0);
  const slotsRef = useRef<[SlotClip | null, SlotClip | null]>([null, null]);
  const latestSeqRef = useRef<number>(dir.playSeq);
  const promotedSeqRef = useRef<number>(0);

  activeSlotRef.current = activeSlot;
  slotsRef.current = slots;
  latestSeqRef.current = dir.playSeq;

  // Schedule clip updates into the A/B double buffer without flickering.
  useEffect(() => {
    if (!targetSrc || reducedMotion) return;
    setVideoFailed(false);

    const curIdx = activeSlotRef.current;
    const curClip = slotsRef.current[curIdx];

    // Case 1: Same clip already active.
    if (curClip && curClip.src === targetSrc) {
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
      // Same URL explicitly re-triggered (bumped playSeq): restart cleanly in place.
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
      }
      setSlots((prev) => {
        const next: [SlotClip | null, SlotClip | null] = [prev[0], prev[1]];
        next[curIdx] = { src: targetSrc, loop: dir.loop, seq: dir.playSeq };
        return next;
      });
      return;
    }

    // Case 2: Cold mount — load directly into slot 0.
    if (!curClip) {
      activeSlotRef.current = 0;
      setSlots([{ src: targetSrc, loop: dir.loop, seq: dir.playSeq }, null]);
      setActiveSlot(0);
      return;
    }

    // Case 3: New clip — load into the standby buffer, then swap once its own frames are ready.
    const nextIdx: 0 | 1 = curIdx === 0 ? 1 : 0;
    setSlots((prev) => {
      const next: [SlotClip | null, SlotClip | null] = [prev[0], prev[1]];
      next[nextIdx] = { src: targetSrc, loop: dir.loop, seq: dir.playSeq };
      return next;
    });
  }, [targetSrc, dir.loop, dir.playSeq, reducedMotion]);

  const handleSlotReady = useCallback((idx: 0 | 1, clip: SlotClip) => {
    const el = videoRefs.current[idx];
    if (!el) return;
    // Ignore stale loads from superseded clips or a previous src still clearing out.
    if (clip.seq !== latestSeqRef.current) return;
    if (!isClipReadyInElement(el, clip.src)) return;
    // Promote / start each playSeq at most once so onLoadedData + onCanPlay never re-seek to 0.
    if (promotedSeqRef.current === clip.seq) return;

    const prevIdx = activeSlotRef.current;
    const isPromoting = idx !== prevIdx;
    promotedSeqRef.current = clip.seq;

    el.muted = true;
    el.loop = clip.loop;
    if (isPromoting && el.currentTime > 0.05) {
      try {
        el.currentTime = 0;
      } catch {
        // Ignore seek error if stream is not yet seekable.
      }
    }
    void el.play().catch(() => {});

    setHasFirstFrame(true);
    setVideoFailed(false);

    if (isPromoting) {
      activeSlotRef.current = idx;
      setActiveSlot(idx);
      const prevEl = videoRefs.current[prevIdx];
      if (prevEl) {
        prevEl.pause();
      }
    }
  }, []);

  // Whenever a slot receives a clip, ensure playback starts — and if the standby
  // <video> already holds the exact same cached URL (e.g. returning to idle_01_blink),
  // browser won't re-fire onLoadedData, so promote it immediately once its own
  // currentSrc matches and readyState >= 2.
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
        if (
          clip.seq === latestSeqRef.current &&
          promotedSeqRef.current !== clip.seq &&
          isClipReadyInElement(el, clip.src)
        ) {
          handleSlotReady(idx, clip);
        } else if (clip.seq === latestSeqRef.current && !el.ended) {
          void el.play().catch(() => {
            // Autoplay promise may reject before user gesture; muted videos normally succeed.
          });
        }
      } else if (
        clip.seq === latestSeqRef.current &&
        promotedSeqRef.current !== clip.seq &&
        isClipReadyInElement(el, clip.src)
      ) {
        handleSlotReady(idx, clip);
      }
    }
  }, [slots, activeSlot, reducedMotion, handleSlotReady]);

  const handleSlotEnded = useCallback((idx: 0 | 1, clip: SlotClip) => {
    if (idx !== activeSlotRef.current) return;
    if (clip.seq !== latestSeqRef.current) return;
    if (clip.loop) return;
    const el = videoRefs.current[idx];
    if (el && el.currentSrc && normalizeMediaUrl(el.currentSrc) !== normalizeMediaUrl(clip.src)) return;
    director.onClipEnded(clip.seq);
  }, []);

  const handleSlotError = useCallback((idx: 0 | 1, clip: SlotClip) => {
    if (clip.seq !== latestSeqRef.current) return;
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

  // Poking her: upper body -> shy, middle -> bliss/love, lower -> happy. Speaking is
  // never interrupted; during an outfit transition previewAction queues the
  // reaction to play right after she enters.
  function poke(event: MouseEvent<HTMLDivElement>) {
    if (reducedMotion || mood === "speaking") return;
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = box.height > 0 ? (event.clientY - box.top) / box.height : 0.8;
    const emotion = ratio < 0.35 ? "shy" : ratio < 0.65 ? "bliss" : "happy";
    const action = pickActionForEmotion(dir.outfitId, emotion, dir.actionName);
    director.previewAction(action);
  }

  return (
    <main className="stage">
      <div className={`figure is-${mood} phase-${dir.phase}`} role="img" aria-label={characterName} onClick={poke}>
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
                  key={`slot-${idx}-${clip.src}`}
                  className={`idle-anim ${isActive ? "is-active" : "is-standby"}`}
                  src={clip.src}
                  autoPlay
                  muted
                  loop={clip.loop}
                  playsInline
                  preload="auto"
                  ref={(el) => {
                    videoRefs.current[idx] = el;
                    if (el) el.muted = true;
                  }}
                  onLoadedData={() => handleSlotReady(idx, clip)}
                  onCanPlay={() => handleSlotReady(idx, clip)}
                  onEnded={() => handleSlotEnded(idx, clip)}
                  onError={() => handleSlotError(idx, clip)}
                />
              );
            })}
        </div>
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
              ) : line ? (
                <div key={line}>
                  <p lang="ja">{line}</p>
                  {subtitle && (
                    <p className="subtitle" lang="zh-CN">
                      {subtitle}
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <p lang="ja">{greeting.greeting}</p>
                  <p className="subtitle" lang="zh-CN">
                    {greeting.greetingSubtitle}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
