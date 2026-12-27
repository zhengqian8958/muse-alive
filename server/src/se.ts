// Action & ambient sound-effect cues (动作与环境音效), shared by server and client.
//
// Detailed layer definitions, mix gains, slice files, and cooldowns live in
// client/src/character/se/se-manifest.json. This file mirrors just the cue IDs,
// labels, and default intensity so saveReply can whitelist what the agent asks for.
//
// No audio slices ship in the open-source template by default: cues with empty
// `files` degrade silently on the client without blocking dialogue or voice.

export const SE_INTENSITIES = ["daily", "playful", "sweet"] as const;
export type SeIntensity = (typeof SE_INTENSITIES)[number];

/** What the director may attach to a reply or a single sentence. */
export type SeCue = {
  cue: string;
  intensity?: SeIntensity;
};

export const SE_CUES: readonly { id: string; label: string; intensity: SeIntensity; use: string }[] = [
  { id: "pat", label: "轻抚摸头", intensity: "daily", use: "摸头、安慰、轻柔安抚的贴近互动" },
  { id: "cloth", label: "衣物摩挲", intensity: "daily", use: "整理衣领、换装、轻理裙摆等布料动作" },
  { id: "footstep", label: "轻快脚步", intensity: "daily", use: "走近桌边、换装入场或小跑过来" },
  { id: "tea", label: "茶杯轻放", intensity: "daily", use: "午后泡茶、端水、提醒休息的居家时刻" },
  { id: "giggle", label: "轻笑气息", intensity: "playful", use: "俏皮轻笑、掩唇笑或轻松打趣" },
  { id: "sigh", label: "放松轻叹", intensity: "daily", use: "伸懒腰、犯困或松一口气" },
  { id: "clap", label: "开心拍手", intensity: "playful", use: "开心庆祝、鼓励打气" },
  { id: "heart_pop", label: "心动轻响", intensity: "sweet", use: "比心、脸红、温柔晚安等心动时刻" },
];

const BY_ID = new Map(SE_CUES.map((c) => [c.id, c]));

export function isSeIntensity(value: unknown): value is SeIntensity {
  return typeof value === "string" && (SE_INTENSITIES as readonly string[]).includes(value);
}

export function seCueLabel(id: string): string {
  return BY_ID.get(id)?.label ?? id;
}

/**
 * Validate a director-supplied se field. Anything not on the whitelist is
 * dropped (returns null) rather than failing the reply.
 */
export function resolveSe(input: unknown): SeCue | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as { cue?: unknown; intensity?: unknown };
  if (typeof raw.cue !== "string") return null;
  const known = BY_ID.get(raw.cue.trim());
  if (!known) return null;
  const se: SeCue = { cue: known.id };
  if (isSeIntensity(raw.intensity)) se.intensity = raw.intensity;
  return se;
}

/** The reply-prompt block that teaches the agent when (not) to ask for a cue. */
export function formatSePromptBlock(): string {
  const list = SE_CUES.map((c) => `${c.id}（${c.label}，默认${intensityLabel(c.intensity)}：${c.use}）`).join("、");
  return `## 动作与氛围音效（se，可选，克制使用）
- 可用 cue：${list}。
- 只在对话语境明确匹配某个动作或生活氛围时才加 se；拿不准就不加，日常普通聊天大多数时候省略即可。
- intensity 三档：daily（日常轻）/ playful（轻快中）/ sweet（贴近暖），省略则使用该 cue 默认档。
- 防重复：同一轮最多一到两个，不要每句堆叠；客户端引擎自带冷却与重复衰减。
- se 可填在整轮回复顶层（本轮开始时触发）或单个 segment 内（说到该句时触发）。缺切片素材时会自动静默降级，因此台词本身应完整自然。`;
}

function intensityLabel(intensity: SeIntensity): string {
  return intensity === "daily" ? "日常轻" : intensity === "playful" ? "轻快中" : "贴近暖";
}
