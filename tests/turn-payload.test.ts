import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseTurnPayload } from "../server/src/turn-payload";

describe("parseTurnPayload", () => {
  it("handles null and malformed JSON gracefully", () => {
    assert.deepEqual(parseTurnPayload(null), { segments: null, outfitId: null, action: null, se: null });
    assert.deepEqual(parseTurnPayload("{bad json"), { segments: null, outfitId: null, action: null, se: null });
  });

  it("supports legacy Segment[] array format", () => {
    const legacy = JSON.stringify([{ emotion: "happy", text: "こんにちは。", subtitle: "你好。" }]);
    const parsed = parseTurnPayload(legacy);
    assert.equal(parsed.segments?.length, 1);
    assert.equal(parsed.segments?.[0]?.emotion, "happy");
    assert.equal(parsed.outfitId, null);
    assert.equal(parsed.action, null);
    assert.equal(parsed.se, null);
  });

  it("parses structured payload and whitelists SE cues", () => {
    const payload = JSON.stringify({
      segments: [{ emotion: "shy", text: "えへへ。", subtitle: "嘿嘿。" }],
      outfitId: "steam_hom_0087",
      action: "react_shy",
      se: { cue: "giggle", intensity: "playful" },
    });
    const parsed = parseTurnPayload(payload);
    assert.equal(parsed.outfitId, "steam_hom_0087");
    assert.equal(parsed.action, "react_shy");
    assert.deepEqual(parsed.se, { cue: "giggle", intensity: "playful" });

    const withBadSe = JSON.stringify({
      segments: [{ emotion: "neutral", text: "うん。", subtitle: "嗯。" }],
      outfitId: "",
      action: "",
      se: { cue: "invented_cue" },
    });
    const parsedBad = parseTurnPayload(withBadSe);
    assert.equal(parsedBad.outfitId, null);
    assert.equal(parsedBad.action, null);
    assert.equal(parsedBad.se, null);
  });
});
