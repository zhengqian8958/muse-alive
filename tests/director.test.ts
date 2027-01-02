import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { OUTFITS } from "../server/src/wardrobe";
import {
  OUTFIT_STORAGE_KEY,
  StageDirector,
  type DirectorStorage,
} from "../client/src/core/director-core";

function createMemoryStorage(initial: Record<string, string> = {}): DirectorStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem(key) {
      return key in data ? (data[key] ?? null) : null;
    },
    setItem(key, value) {
      data[key] = value;
    },
  };
}

function createDirector(opts?: {
  cachedOutfit?: string;
  persisted?: string[];
  extraActions?: Record<string, string[]>;
}) {
  const assetMap = new Map<string, Set<string>>();
  for (const outfit of OUTFITS) {
    const names = new Set(outfit.allActions.map((a) => a.name));
    for (const extra of opts?.extraActions?.[outfit.id] ?? []) names.add(extra);
    assetMap.set(outfit.id, names);
  }
  const storage = createMemoryStorage(
    opts?.cachedOutfit ? { [OUTFIT_STORAGE_KEY]: opts.cachedOutfit } : {},
  );
  const director = new StageDirector({
    hasOutfit: (id) => assetMap.has(id),
    hasAsset: (id, action) => assetMap.get(id)?.has(action) ?? false,
    firstActionFor: (id) => assetMap.get(id)?.values().next().value,
    fallbackOutfitId: () => OUTFITS[0]?.id ?? "",
    persistOutfit: (id) => opts?.persisted?.push(id),
    storage,
    random: () => 0.5,
  });
  return { director, storage };
}

describe("StageDirector state machine", () => {
  it("boots directly into cached outfit to prevent cold-start outfit flash", () => {
    const { director } = createDirector({ cachedOutfit: "steam_hom_0087" });
    try {
      const state = director.get();
      assert.equal(state.outfitId, "steam_hom_0087");
      assert.equal(state.phase, "idle");
      assert.equal(state.actionName, "idle_01_blink");
      assert.equal(state.loop, true);
    } finally {
      director.dispose();
    }
  });

  it("plays intro_peek_enter on default outfit and settles to idle on clip end", () => {
    const { director } = createDirector();
    try {
      assert.equal(director.get().outfitId, "steam_lng_0034");
      assert.equal(director.get().phase, "entering");
      assert.equal(director.get().actionName, "intro_peek_enter");
      assert.equal(director.get().loop, false);

      director.onClipEnded(director.get().playSeq);
      assert.equal(director.get().phase, "idle");
      assert.equal(director.get().actionName, "idle_01_blink");
      assert.equal(director.get().loop, true);
    } finally {
      director.dispose();
    }
  });

  it("orchestrates trans_exit -> swap -> trans_enter -> queued reaction -> idle", () => {
    const persisted: string[] = [];
    const { director, storage } = createDirector({ persisted });
    try {
      director.onClipEnded(director.get().playSeq); // finish intro
      director.switchOutfit("steam_hom_0087", { afterAction: "react_happy", persist: true });

      assert.deepEqual(persisted, ["steam_hom_0087"]);
      assert.equal(storage.data[OUTFIT_STORAGE_KEY], "steam_hom_0087");
      assert.equal(director.get().phase, "exiting");
      assert.equal(director.get().actionName, "trans_exit");
      assert.equal(director.get().pendingOutfitId, "steam_hom_0087");

      // Finish exit -> swap outfit & enter
      director.onClipEnded(director.get().playSeq);
      assert.equal(director.get().outfitId, "steam_hom_0087");
      assert.equal(director.get().pendingOutfitId, null);
      assert.equal(director.get().phase, "entering");
      assert.equal(director.get().actionName, "trans_enter");

      // Finish enter -> perform queued reaction
      director.onClipEnded(director.get().playSeq);
      assert.equal(director.get().phase, "reacting");
      assert.equal(director.get().actionName, "react_happy");
      assert.equal(director.get().loop, false);

      // Finish reaction -> settle back to idle
      director.onClipEnded(director.get().playSeq);
      assert.equal(director.get().phase, "idle");
      assert.equal(director.get().actionName, "idle_01_blink");
      assert.equal(director.get().loop, true);
    } finally {
      director.dispose();
    }
  });

  it("does not clobber an in-flight switch when syncInitialOutfit resolves late", () => {
    const { director } = createDirector();
    try {
      director.switchOutfit("steam_hom_0087", { persist: true });
      director.syncInitialOutfit("steam_lng_0034");
      assert.equal(director.get().phase, "exiting");
      assert.equal(director.get().pendingOutfitId, "steam_hom_0087");
    } finally {
      director.dispose();
    }
  });

  it("deduplicates repeated reaction clips within the same conversation turn", () => {
    const { director } = createDirector({ cachedOutfit: "steam_hom_0087" });
    try {
      director.onWaiting();
      director.onReplyStart({ outfitId: null, action: "react_happy", turnAction: "react_happy", emotion: "happy" });
      director.onSegment({ index: 0, emotion: "happy", action: undefined, turnAction: "react_happy" });

      const firstSeq = director.get().playSeq;
      assert.equal(director.get().actionName, "react_happy");
      assert.equal(director.get().phase, "reacting");

      // Second segment requesting the exact same reaction should not restart playSeq
      director.onSegment({ index: 1, emotion: "happy", action: "react_happy", turnAction: "react_happy" });
      assert.equal(director.get().playSeq, firstSeq);

      // Distinct reaction on a later segment DOES play
      director.onSegment({ index: 2, emotion: "shy", action: "react_shy", turnAction: "react_happy" });
      assert.equal(director.get().actionName, "react_shy");
      assert.ok(director.get().playSeq > firstSeq);

      // Speech end lets one-shot reaction complete naturally
      director.onSpeechEnd();
      assert.equal(director.get().phase, "reacting");
      director.onClipEnded(director.get().playSeq);
      assert.equal(director.get().phase, "idle");
    } finally {
      director.dispose();
    }
  });

  it("handles visibility transitions and onClipPlaying without throwing or losing state", () => {
    const { director } = createDirector({ cachedOutfit: "steam_hom_0087" });
    try {
      director.previewAction("react_love");
      const seq = director.get().playSeq;
      director.onClipPlaying(seq, 3.2);
      director.setPageVisible(false);
      assert.equal(director.get().phase, "reacting");
      director.setPageVisible(true);
      director.onClipEnded(seq);
      assert.equal(director.get().phase, "idle");
    } finally {
      director.dispose();
    }
  });
});
