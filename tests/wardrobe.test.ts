import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_OUTFIT_ID,
  OUTFITS,
  formatWardrobePromptBlock,
  listFidgetActions,
  pickActionForEmotion,
  resolveActionForOutfit,
  resolveOutfitId,
} from "../server/src/wardrobe";
import { sortOutfitCandidates } from "../scripts/sync-outfits.mjs";

describe("wardrobe resolution", () => {
  it("resolves exact, case-insensitive, Chinese/Japanese, and tag-synonym outfit hints", () => {
    assert.equal(resolveOutfitId("steam_lng_0034"), "steam_lng_0034");
    assert.equal(resolveOutfitId("STEAM_HOM_0087"), "steam_hom_0087");
    assert.equal(resolveOutfitId("学院网球装"), "steam_hom_0087");
    assert.equal(resolveOutfitId("居家针织"), "steam_lng_0034");
    assert.equal(resolveOutfitId("打球运动风"), "steam_hom_0087");
    assert.equal(resolveOutfitId("完全不存在的太空服"), null);
    assert.equal(resolveOutfitId(""), null);
  });

  it("validates playable actions and rejects engine-only transition clips", () => {
    assert.equal(resolveActionForOutfit("steam_lng_0034", "react_happy"), "react_happy");
    assert.equal(resolveActionForOutfit("steam_lng_0034", "happy"), "react_happy");
    assert.equal(resolveActionForOutfit("steam_lng_0034", "love"), "react_love");
    assert.equal(resolveActionForOutfit("steam_lng_0034", "trans_enter"), null);
    assert.equal(resolveActionForOutfit("steam_lng_0034", "trans_exit"), null);
    assert.equal(resolveActionForOutfit("steam_lng_0034", "intro_peek_enter"), null);
  });

  it("maps all fine-grained emotions to playable outfit actions and respects exclude", () => {
    assert.equal(pickActionForEmotion("steam_lng_0034", "sleepy"), "idle_04_sleepy");
    assert.equal(pickActionForEmotion("steam_lng_0034", "kiss"), "react_love");
    assert.equal(pickActionForEmotion("steam_lng_0034", "happy", "react_happy"), "idle_02_relaxed");
  });

  it("lists ambient fidget actions excluding default idle_01_blink", () => {
    const fidgets = listFidgetActions(DEFAULT_OUTFIT_ID);
    assert.ok(fidgets.length > 0);
    assert.equal(fidgets.includes("idle_01_blink"), false);
    assert.ok(fidgets.every((name) => name.startsWith("idle_")));
  });

  it("formats prompt wardrobe block with active outfit marker", () => {
    const block = formatWardrobePromptBlock("steam_hom_0087");
    assert.ok(block.includes("steam_hom_0087"));
    assert.ok(block.includes("（当前穿着）"));
    assert.ok(OUTFITS.length >= 2);
  });
});

describe("sync-outfits ordering", () => {
  it("prioritizes explicit numeric order in outfit.json before default preferred order", () => {
    const sorted = sortOutfitCandidates([
      { id: "steam_lng_0034", meta: {} },
      { id: "steam_hom_0087", meta: {} },
      { id: "custom_first", meta: { order: 0 } },
      { id: "custom_second", meta: { order: 2 } },
      { id: "z_alpha", meta: {} },
    ]);
    assert.deepEqual(
      sorted.map((o) => o.id),
      ["custom_first", "custom_second", "steam_lng_0034", "steam_hom_0087", "z_alpha"],
    );
  });
});
