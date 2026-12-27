// Shared wardrobe & action resolver.
// Imported by both server (prompt injection & action validation) and client (director & UI).
import { DEFAULT_OUTFIT_ID, OUTFITS, type OutfitActionMeta, type OutfitMeta } from "./outfits.generated";

export { DEFAULT_OUTFIT_ID, OUTFITS };
export type { OutfitActionMeta, OutfitMeta };

const OUTFIT_BY_ID: ReadonlyMap<string, OutfitMeta> = new Map(OUTFITS.map((o) => [o.id, o]));

/**
 * Fallback bridge: maps Muse Alive's 16 fine-grained facial emotions to
 * a 7-slot moodMap for outfits that don't declare direct per-emotion slots.
 * Outfits with direct emotion keys in `moodMap` (e.g. `sad`, `angry`,
 * `thinking`, `seductive`, `teasing`, `flushed`, `kiss`, `bliss`,
 * `finger_lips`) are matched directly first in `pickActionForEmotion`.
 */
const EMOTION_TO_MOODS: Readonly<Record<string, readonly string[]>> = {
  neutral: ["idle"],
  happy: ["happy", "talking", "idle"],
  laugh: ["happy", "talking", "idle"],
  shy: ["shy", "idle"],
  surprised: ["surprised", "happy", "idle"],
  sad: ["shy", "sleepy", "idle"],
  angry: ["surprised", "shy", "idle"],
  thinking: ["idle"],
  troubled: ["shy", "idle"],
  sleepy: ["sleepy", "idle"],
  seductive: ["love", "shy", "idle"],
  teasing: ["happy", "love", "idle"],
  flushed: ["shy", "love", "idle"],
  kiss: ["love", "shy", "idle"],
  bliss: ["love", "happy", "idle"],
  finger_lips: ["shy", "love", "idle"],
};

/** Short human-friendly Chinese labels for action buttons & prompts. */
export const ACTION_SHORT_LABELS: Readonly<Record<string, string>> = {
  idle_01_blink: "待机呼吸",
  idle_02_relaxed: "放松小动作",
  idle_03_showcase: "展示动作",
  idle_04_sleepy: "犯困打哈欠",
  react_happy: "开心回应",
  react_love: "比心心动",
  react_shy: "害羞脸红",
  react_surprised: "惊讶反应",
  react_thinking: "托腮思索",
  react_sad: "委屈抱臂",
  react_angry: "鼓腮轻嗔",
  react_finger_lips: "低语嘘声",
  react_teasing: "俏皮眨眼",
  react_flushed: "羞赧捂颊",
  react_bliss: "幸福微笑",
};

const TAG_SYNONYMS: Readonly<Record<string, readonly string[]>> = {
  tennis: ["网球", "网球装", "运动", "打球", "球场"],
  preppy: ["学院", "学院风", "百褶裙", "马甲", "polo", "高马尾"],
  sporty: ["运动", "运动风", "活力", "元气", "出门"],
  lounge: ["居家", "家居", "居家服", "放松", "宅家"],
  knitwear: ["针织", "毛衣", "针织装", "开衫", "连帽"],
  cozy: ["慵懒", "云朵", "软糯", "奶白", "舒服"],
  home: ["在家", "居家", "晚安", "休息"],
  white: ["白色", "奶白", "纯白"],
  energetic: ["元气", "活泼", "晴朗", "清爽"],
};

export function isOutfitId(id: string | null | undefined): boolean {
  if (!id) return false;
  return OUTFIT_BY_ID.has(id);
}

export function getOutfit(id: string | null | undefined): OutfitMeta | null {
  if (id) {
    const exact = OUTFIT_BY_ID.get(id);
    if (exact) return exact;
  }
  return OUTFIT_BY_ID.get(DEFAULT_OUTFIT_ID) ?? OUTFITS[0] ?? null;
}

/**
 * Resolve an outfit identifier or natural-language outfit hint (e.g. "steam_hom_0087" or "学院网球装")
 * to a canonical outfit ID in OUTFITS.
 */
export function resolveOutfitId(raw: string | null | undefined): string | null {
  const cleaned = (raw ?? "").trim();
  if (!cleaned) return null;
  if (OUTFIT_BY_ID.has(cleaned)) return cleaned;

  const low = cleaned.toLowerCase();
  for (const o of OUTFITS) {
    if (o.id.toLowerCase() === low) return o.id;
  }

  // Fuzzy match against Chinese/Japanese display name and tags
  let bestId: string | null = null;
  let bestScore = 0;
  for (const o of OUTFITS) {
    let score = 0;
    const nameLow = o.name.toLowerCase();
    const nameJaLow = o.nameJa.toLowerCase();
    if (nameLow === low || nameJaLow === low) score += 100;
    else if (nameLow.includes(low) || low.includes(nameLow)) score += 60;
    else if (nameJaLow.includes(low) || low.includes(nameJaLow)) score += 50;

    for (const part of o.name.split(/[·\s/、]+/)) {
      const p = part.trim().toLowerCase();
      if (p.length >= 2 && low.includes(p)) score += 25;
    }
    for (const tag of o.tags) {
      const t = tag.toLowerCase();
      if (low.includes(t)) score += 15;
      const syns = TAG_SYNONYMS[t];
      if (syns) {
        for (const syn of syns) {
          if (low.includes(syn.toLowerCase())) score += 15;
        }
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = o.id;
    }
  }
  return bestScore >= 15 ? bestId : null;
}

/**
 * Validate and normalize an AI-requested playable action name against a specific outfit.
 * Rejects engine-only transition clips (trans_enter / trans_exit / intro_*).
 */
export function resolveActionForOutfit(
  outfitId: string | null | undefined,
  rawAction: string | null | undefined,
): string | null {
  const outfit = getOutfit(outfitId);
  if (!outfit) return null;
  const cleaned = (rawAction ?? "").trim();
  if (!cleaned) return null;
  const low = cleaned.toLowerCase();

  for (const act of outfit.playableActions) {
    if (act.name === cleaned || act.name.toLowerCase() === low) {
      return act.name;
    }
  }
  // Common emotion-shorthand fallback (e.g. LLM sends "happy" -> "react_happy")
  const prefixed = `react_${low}`;
  for (const act of outfit.playableActions) {
    if (act.name.toLowerCase() === prefixed) {
      return act.name;
    }
  }
  // Direct moodMap fallback for emotion/mood aliases (e.g. "react_love" -> moodMap.love[0])
  const playableNames = new Set(outfit.playableActions.map((a) => a.name));
  const aliasKey = low.startsWith("react_") ? low.slice("react_".length) : low;
  const moodCandidates = outfit.moodMap[low] ?? outfit.moodMap[aliasKey];
  if (moodCandidates && moodCandidates.length > 0) {
    const valid = moodCandidates.find((c) => playableNames.has(c));
    if (valid) return valid;
  }
  return null;
}

/**
 * Pick an action ONLY if the outfit declares a direct slot for `emotion` in its `moodMap`
 * (e.g. `thinking`, `sad`, `angry`, `seductive`, `teasing`, `flushed`, `kiss`, `bliss`, `finger_lips`).
 * Returns null for legacy outfits that rely on coarse fallback buckets.
 */
export function pickDirectEmotionAction(
  outfitId: string | null | undefined,
  emotion: string,
  exclude?: string | null,
): string | null {
  const outfit = getOutfit(outfitId);
  if (!outfit) return null;
  const key = (emotion ?? "").trim().toLowerCase();
  if (!key) return null;
  const direct = outfit.moodMap[key];
  if (!direct || direct.length === 0) return null;
  const preferred = exclude ? direct.find((c) => c !== exclude) : direct[0];
  return preferred ?? direct[0] ?? null;
}

/**
 * Pick the best full-body animation for any of muse-alive's 16 emotions:
 * 1. Direct 1:1 lookup in `outfit.moodMap[emotion]` (for outfits with per-emotion slots).
 * 2. Coarse-bucket fallback via `EMOTION_TO_MOODS[emotion]` (for 7-slot outfits like `steam_lng_0034`).
 */
export function pickActionForEmotion(
  outfitId: string | null | undefined,
  emotion: string,
  exclude?: string | null,
): string {
  const outfit = getOutfit(outfitId);
  if (!outfit) return "idle_01_blink";

  const key = (emotion ?? "").trim().toLowerCase();
  const direct = pickDirectEmotionAction(outfit.id, key, exclude);
  if (direct) return direct;

  const moods = EMOTION_TO_MOODS[key] ?? ["idle"];
  for (const mood of moods) {
    const candidates = outfit.moodMap[mood];
    if (!candidates || candidates.length === 0) continue;
    const preferred = exclude ? candidates.find((c) => c !== exclude) : candidates[0];
    const picked = preferred ?? candidates[0];
    if (picked) return picked;
  }
  return outfit.defaultAction || "idle_01_blink";
}

/**
 * List ambient fidget actions (idle_* other than idle_01_blink and special requested idle_req_* clips)
 * for 80/20 idle scheduling.
 */
export function listFidgetActions(outfitId: string | null | undefined): string[] {
  const outfit = getOutfit(outfitId);
  if (!outfit) return [];
  return outfit.playableActions
    .map((a) => a.name)
    .filter(
      (name) =>
        name.startsWith("idle_") &&
        !name.startsWith("idle_req_") &&
        name !== outfit.defaultAction &&
        name !== "idle_01_blink",
    );
}

export function actionShortLabel(actionName: string): string {
  return ACTION_SHORT_LABELS[actionName] ?? actionName;
}

/**
 * Format the dynamic wardrobe & action state block injected into Muse's agent prompt.
 */
export function formatWardrobePromptBlock(currentOutfitId: string | null | undefined): string {
  const current = getOutfit(currentOutfitId);
  if (!current || OUTFITS.length === 0) {
    return "- 当前无可用服装清单。";
  }

  const wardrobeLines = OUTFITS.map((o) => {
    const marker = o.id === current.id ? "（当前穿着）" : "";
    const tagStr = o.tags.length > 0 ? ` [标签: ${o.tags.join(", ")}]` : "";
    return `  * ${o.id} : ${o.name}${marker}${tagStr} — ${o.scenePersona}`;
  }).join("\n");

  const actionLines = current.playableActions
    .map((a) => `  * ${a.name} : ${a.use}`)
    .join("\n");

  return `- 当前穿着的服装：${current.name} (${current.id})
- 当前穿搭氛围：${current.scenePersona}
- 衣柜里所有可切换的服装：
${wardrobeLines}
- 当前服装可表演的全身动作（动作ID : 动作说明）：
${actionLines}`;
}
