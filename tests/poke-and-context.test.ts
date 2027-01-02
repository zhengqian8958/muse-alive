import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatElapsedHint,
  formatTimeContextBlock,
  periodLabelForHour,
  replyPrompt,
} from "../server/src/talk";
import {
  POKE_COOLDOWN_MS,
  POKE_STREAK_WINDOW_MS,
  PokeTracker,
  resolvePokeZone,
} from "../client/src/core/poke";
import { formatDisplayedLine } from "../client/src/core/prefs-core";

describe("time & scene prompt awareness", () => {
  it("maps hours to natural Chinese period labels", () => {
    assert.equal(periodLabelForHour(2), "凌晨深夜");
    assert.equal(periodLabelForHour(7), "清晨");
    assert.equal(periodLabelForHour(10), "上午");
    assert.equal(periodLabelForHour(15), "午后");
    assert.equal(periodLabelForHour(18), "傍晚");
    assert.equal(periodLabelForHour(20), "晚上");
    assert.equal(periodLabelForHour(23), "深夜");
  });

  it("formats elapsed-time hints across minutes, hours, days, and first turn", () => {
    assert.ok(formatElapsedHint(null).includes("第一句"));
    assert.ok(formatElapsedHint(3 * 60_000).includes("不到 10 分钟"));
    assert.ok(formatElapsedHint(35 * 60_000).includes("35 分钟"));
    assert.ok(formatElapsedHint(5 * 3600_000).includes("5 小时"));
    assert.ok(formatElapsedHint(3 * 24 * 3600_000).includes("3 天"));
  });

  it("injects night-time context and avoids daytime outfit suggestions late at night", () => {
    const block = formatTimeContextBlock({
      localTime: "2027-01-02 23:40 (周六)",
      hour: 23,
      scene: "night",
      elapsedSinceLastTurnMs: 48 * 3600_000,
    });
    assert.ok(block.includes("2027-01-02 23:40"));
    assert.ok(block.includes("深夜"));
    assert.ok(block.includes("夜晚"));
    assert.ok(block.includes("2 天"));
    assert.ok(block.includes("早点休息"));

    const prompt = replyPrompt({
      turnId: 7,
      userText: "还没睡呢",
      history: [],
      memories: [],
      currentOutfitId: "steam_lng_0034",
      timeContext: { localTime: "2027-01-02 23:40 (周六)", hour: 23, scene: "night" },
    });
    assert.ok(prompt.includes("## 当前时间与房间氛围"));
    assert.ok(prompt.includes("深夜"));
  });
});

describe("DesktopDoll-style 4-zone poke engine", () => {
  it("resolves body zones accurately and ignores outer transparent margins", () => {
    assert.equal(resolvePokeZone(0.05, 0.5), null);
    assert.equal(resolvePokeZone(0.95, 0.5), null);
    assert.equal(resolvePokeZone(0.5, 0.01), null);
    assert.equal(resolvePokeZone(0.5, 0.14), "head");
    assert.equal(resolvePokeZone(0.5, 0.30), "chest");
    assert.equal(resolvePokeZone(0.5, 0.45), "waist");
    assert.equal(resolvePokeZone(0.5, 0.72), "legs");
  });

  it("spawns hearts on headpats and escalates chest/leg streaks into flushed & angry reactions", () => {
    const tracker = new PokeTracker();
    let now = 10_000;

    // Headpat -> hearts + happy -> bliss on streak 2
    const head1 = tracker.poke(0.5, 0.12, now);
    assert.equal(head1?.zone, "head");
    assert.equal(head1?.emotion, "happy");
    assert.ok(head1?.stickers.includes("heart"));

    // Cooldown suppresses accidental double-fire
    assert.equal(tracker.poke(0.5, 0.12, now + POKE_COOLDOWN_MS - 50), null);

    now += 500;
    const head2 = tracker.poke(0.5, 0.12, now);
    assert.equal(head2?.streak, 2);
    assert.equal(head2?.emotion, "bliss");

    // Sensitive chest zone -> flushed + blush stickers
    now += 500;
    const chest1 = tracker.poke(0.5, 0.28, now);
    assert.equal(chest1?.zone, "chest");
    assert.equal(chest1?.emotion, "flushed");
    assert.ok(chest1?.stickers.includes("blush"));

    // Repeated leg pokes -> streak 1 teasing -> streak 2 troubled -> streak 3 angry + anger (💢) stickers!
    now += 500;
    const leg1 = tracker.poke(0.5, 0.72, now);
    assert.equal(leg1?.zone, "legs");
    assert.equal(leg1?.emotion, "teasing");

    now += 500;
    const leg2 = tracker.poke(0.5, 0.72, now);
    assert.equal(leg2?.streak, 2);
    assert.equal(leg2?.emotion, "troubled");

    now += 500;
    const leg3 = tracker.poke(0.5, 0.72, now);
    assert.equal(leg3?.streak, 3);
    assert.equal(leg3?.emotion, "angry");
    assert.ok(leg3?.stickers.includes("anger"));

    // Streak resets after the window expires
    now += POKE_STREAK_WINDOW_MS + 500;
    const legReset = tracker.poke(0.5, 0.72, now);
    assert.equal(legReset?.streak, 1);
    assert.equal(legReset?.emotion, "teasing");
  });
});

describe("subtitle display modes", () => {
  it("formats bilingual, Chinese-only, and Japanese-only lines with graceful fallback", () => {
    assert.deepEqual(formatDisplayedLine("おはよう！", "早上好！", "both"), {
      primary: "おはよう！",
      primaryLang: "ja",
      secondary: "早上好！",
      secondaryLang: "zh-CN",
    });
    assert.deepEqual(formatDisplayedLine("おはよう！", "早上好！", "zh"), {
      primary: "早上好！",
      primaryLang: "zh-CN",
      secondary: null,
      secondaryLang: null,
    });
    assert.deepEqual(formatDisplayedLine("おはよう！", "", "zh"), {
      primary: "おはよう！",
      primaryLang: "ja",
      secondary: null,
      secondaryLang: null,
    });
    assert.deepEqual(formatDisplayedLine("おはよう！", "早上好！", "ja"), {
      primary: "おはよう！",
      primaryLang: "ja",
      secondary: null,
      secondaryLang: null,
    });
  });
});
