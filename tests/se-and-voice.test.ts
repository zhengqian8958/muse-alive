import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ShuffleBag,
  planRepeatBeats,
  repeatGainScale,
  repeatInterval,
} from "../client/src/core/se-helpers";
import { LruCache, pollDelayMs } from "../client/src/core/voice-cache";

describe("SE math helpers", () => {
  it("ShuffleBag avoids consecutive repeats across bag refills", () => {
    const bag = new ShuffleBag(["a", "b", "c"]);
    let prev: string | null = null;
    for (let i = 0; i < 60; i++) {
      const next = bag.next(() => ((i * 37) % 100) / 100);
      assert.ok(next !== null);
      assert.notEqual(next, prev);
      prev = next;
    }
    assert.equal(new ShuffleBag([]).next(), null);
    assert.equal(new ShuffleBag(["only"]).next(), "only");
  });

  it("repeatGainScale decays monotonically and floors at 0.4", () => {
    assert.equal(repeatGainScale(0), 1);
    assert.ok(repeatGainScale(1) < 1);
    assert.ok(repeatGainScale(2) < repeatGainScale(1));
    assert.equal(repeatGainScale(20), 0.4);
  });

  it("repeatInterval eases smoothly between startMs and endMs", () => {
    assert.equal(repeatInterval(500, 300, 0, 1), 500);
    assert.equal(repeatInterval(500, 300, 0, 3), 500);
    assert.equal(repeatInterval(500, 300, 1, 3), 400);
    assert.equal(repeatInterval(500, 300, 2, 3), 300);
  });

  it("planRepeatBeats builds monotonic offsets and decaying gains upfront", () => {
    const beats = planRepeatBeats({ times: 3, intervalMs: [460, 380], gainDecay: 0.9 }, () => 0.5);
    assert.equal(beats.length, 3);
    assert.equal(beats[0]?.offsetMs, 0);
    assert.equal(beats[0]?.decay, 1);
    assert.equal(beats[1]?.offsetMs, 460);
    assert.equal(beats[2]?.offsetMs, 840);
    assert.ok((beats[2]?.decay ?? 0) < (beats[1]?.decay ?? 0));
  });
});

describe("voice polling & LRU cache", () => {
  it("pollDelayMs backs off monotonically and caps at 1250ms", () => {
    const d0 = pollDelayMs(0);
    const d1 = pollDelayMs(1);
    const d2 = pollDelayMs(2);
    const d9 = pollDelayMs(9);
    assert.ok(d0 < d1 && d1 < d2 && d2 <= d9);
    assert.equal(d9, 1250);
  });

  it("LruCache evicts least-recently-used item and refreshes recency on get", () => {
    const cache = new LruCache<string, number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    assert.equal(cache.get("a"), 1); // "a" becomes MRU, "b" becomes LRU
    cache.set("c", 3); // evicts "b"
    assert.equal(cache.get("b"), undefined);
    assert.equal(cache.get("a"), 1);
    assert.equal(cache.get("c"), 3);
    assert.equal(cache.size, 2);
    cache.clear();
    assert.equal(cache.size, 0);
  });
});
