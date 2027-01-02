// DesktopDoll-style 4-zone touch interaction ("戳一戳") state machine.
//
// Calibrated to Mio's full-body 544x970 stage silhouette:
// - head  (y 0.04..0.21): headpats -> hearts, bliss -> shy if ruffled repeatedly
// - chest (y 0.21..0.38): sensitive zone -> flushed blush -> playful scolding
// - waist (y 0.38..0.54): ticklish -> laugh/teasing -> flushed
// - legs  (y 0.54..0.97): curious -> ticklish -> small angry puff (💢) on streaks
//
// Pure TypeScript with zero browser/React imports so unit tests run directly.
import type { Emotion } from "../../../server/src/talk";

export type PokeZone = "head" | "chest" | "waist" | "legs";

export type AnimeStickerKind =
  | "heart"
  | "sparkle"
  | "blush"
  | "anger"
  | "sweat"
  | "exclaim"
  | "question"
  | "note";

export type PokeRecoil = "bounce" | "shy" | "jolt";

export type PokeOutcome = {
  zone: PokeZone;
  streak: number;
  emotion: Emotion;
  actionEmotion: Emotion;
  preferredAction?: string;
  stickers: readonly AnimeStickerKind[];
  line: string;
  subtitle: string;
  recoil: PokeRecoil;
};

type MicroLine = { readonly line: string; readonly subtitle: string };

type ZoneTier = {
  readonly emotion: Emotion;
  readonly actionEmotion: Emotion;
  readonly preferredAction?: string;
  readonly stickers: readonly AnimeStickerKind[];
  readonly recoil: PokeRecoil;
  readonly lines: readonly MicroLine[];
};

const ZONE_TIERS: Readonly<Record<PokeZone, readonly ZoneTier[]>> = {
  head: [
    {
      emotion: "happy",
      actionEmotion: "happy",
      stickers: ["heart", "sparkle"],
      recoil: "bounce",
      lines: [
        { line: "えへへ、なでなで嬉しいな。", subtitle: "嘿嘿，被摸头好开心呀。" },
        { line: "うん、あったかいね。", subtitle: "嗯，手暖暖的呢。" },
      ],
    },
    {
      emotion: "bliss",
      actionEmotion: "bliss",
      preferredAction: "react_love",
      stickers: ["heart", "heart", "note"],
      recoil: "bounce",
      lines: [
        { line: "もう、甘えたくなっちゃうよ…？", subtitle: "真是的，会让人想撒娇的哦…？" },
        { line: "ふふっ、もっと撫でてくれてもいいよ。", subtitle: "呼呼，再多摸一会儿也可以哦。" },
      ],
    },
    {
      emotion: "shy",
      actionEmotion: "shy",
      stickers: ["heart", "blush", "sparkle"],
      recoil: "shy",
      lines: [
        { line: "髪、くしゃくしゃになっちゃうよ〜。", subtitle: "头发要被揉乱啦～" },
        { line: "もう、子どもじゃないんだからっ。", subtitle: "真是的，人家又不是小孩子啦。" },
      ],
    },
  ],
  chest: [
    {
      emotion: "flushed",
      actionEmotion: "surprised",
      stickers: ["blush", "exclaim", "heart"],
      recoil: "jolt",
      lines: [
        { line: "ひゃっ…！どこ触ってるの？", subtitle: "呀…！你在戳哪里呀？" },
        { line: "ちょっと…びっくりしたじゃない！", subtitle: "喂…吓我一跳啦！" },
      ],
    },
    {
      emotion: "flushed",
      actionEmotion: "shy",
      stickers: ["blush", "sweat", "heart"],
      recoil: "shy",
      lines: [
        { line: "も、もう…恥ずかしいからやめてよ…", subtitle: "真、真是的…好害羞啦快住手…" },
        { line: "そんなにじっとされたら照れちゃうよ…", subtitle: "一直这样人家会不好意思的…" },
      ],
    },
    {
      emotion: "shy",
      actionEmotion: "shy",
      stickers: ["anger", "blush"],
      recoil: "jolt",
      lines: [
        { line: "こらっ、いじわるばっかりしないの！", subtitle: "喂，不许老是欺负人啦！" },
        { line: "もー…今度やったらお仕置きだからね？", subtitle: "真是的…再这样就要罚你了哦？" },
      ],
    },
  ],
  waist: [
    {
      emotion: "laugh",
      actionEmotion: "happy",
      stickers: ["note", "sparkle", "heart"],
      recoil: "bounce",
      lines: [
        { line: "くすぐったいよ〜！", subtitle: "好痒呀～！" },
        { line: "ふふっ、かまってほしいの？", subtitle: "呼呼，是想让我陪你玩吗？" },
      ],
    },
    {
      emotion: "flushed",
      actionEmotion: "shy",
      stickers: ["blush", "heart", "exclaim"],
      recoil: "shy",
      lines: [
        { line: "わき腹は反則だよ…！", subtitle: "戳腰也太犯规了吧…！" },
        { line: "やだ、くすぐったいってば〜！", subtitle: "讨厌，说了好痒啦～！" },
      ],
    },
  ],
  legs: [
    {
      emotion: "teasing",
      actionEmotion: "surprised",
      preferredAction: "idle_03_showcase",
      stickers: ["question", "sparkle"],
      recoil: "bounce",
      lines: [
        { line: "ん？そっちが気になるの？", subtitle: "嗯？你在看哪儿呀？" },
        { line: "こら、どこつついてるの〜？", subtitle: "喂，你在戳哪里呀～？" },
      ],
    },
    {
      emotion: "troubled",
      actionEmotion: "shy",
      stickers: ["sweat", "exclaim"],
      recoil: "shy",
      lines: [
        { line: "ねえ、ちょっとくすぐったいんだけど…", subtitle: "喂，有点痒哎…" },
        { line: "もう、いたずらっ子なんだから。", subtitle: "真是的，就知道恶作剧。" },
      ],
    },
    {
      emotion: "angry",
      actionEmotion: "angry",
      stickers: ["anger", "anger", "exclaim"],
      recoil: "jolt",
      lines: [
        { line: "もー！何回つつくの？おこるよっ！", subtitle: "真是的！戳几次了呀？要生气了哦！" },
        { line: "プンプン！もう知らないんだからっ！", subtitle: "哼！再戳就不理你了哦！" },
      ],
    },
  ],
};

export const POKE_COOLDOWN_MS = 280;
export const POKE_STREAK_WINDOW_MS = 4_800;

/** Map normalized click coordinates (0..1) inside the character frame to a body hit zone. */
export function resolvePokeZone(xRatio: number, yRatio: number): PokeZone | null {
  if (!Number.isFinite(xRatio) || !Number.isFinite(yRatio)) return null;
  if (xRatio < 0.14 || xRatio > 0.86 || yRatio < 0.04 || yRatio > 0.97) return null;
  if (yRatio < 0.21) return "head";
  if (yRatio < 0.38) return "chest";
  if (yRatio < 0.54) return "waist";
  return "legs";
}

/** Tracks per-zone touch streaks and rotates zero-latency micro-lines. */
export class PokeTracker {
  private lastPokeAt = -Infinity;
  private readonly zoneState = new Map<PokeZone, { count: number; updatedAt: number }>();
  private readonly lineCursors = new Map<string, number>();

  poke(xRatio: number, yRatio: number, now: number = Date.now()): PokeOutcome | null {
    const zone = resolvePokeZone(xRatio, yRatio);
    if (!zone) return null;
    if (now - this.lastPokeAt < POKE_COOLDOWN_MS) return null;
    this.lastPokeAt = now;

    const prev = this.zoneState.get(zone);
    const streak = prev && now - prev.updatedAt <= POKE_STREAK_WINDOW_MS ? prev.count + 1 : 1;
    this.zoneState.set(zone, { count: streak, updatedAt: now });

    const tiers = ZONE_TIERS[zone];
    const tierIndex = Math.min(streak - 1, tiers.length - 1);
    const tier = tiers[tierIndex] ?? tiers[0];
    if (!tier) return null;

    const cursorKey = `${zone}:${tierIndex}`;
    const cursor = this.lineCursors.get(cursorKey) ?? 0;
    this.lineCursors.set(cursorKey, cursor + 1);
    const chosen = tier.lines[cursor % tier.lines.length] ?? tier.lines[0];
    if (!chosen) return null;

    return {
      zone,
      streak,
      emotion: tier.emotion,
      actionEmotion: tier.actionEmotion,
      preferredAction: tier.preferredAction,
      stickers: tier.stickers,
      line: chosen.line,
      subtitle: chosen.subtitle,
      recoil: tier.recoil,
    };
  }

  reset(): void {
    this.lastPokeAt = -Infinity;
    this.zoneState.clear();
    this.lineCursors.clear();
  }
}
