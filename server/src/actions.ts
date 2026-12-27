// muse-talk: server actions.
//
// The page sends what the user said (talk). Muse's agent answers in a task:
// it sends the sentences with emotion / optional full-body action / optional
// outfit switch (saveReply), speaks them with irodori-cpu in its own VM into
// <space>/shared/voice/turn-<id>-<n>.wav, and keeps what is worth remembering
// (remember). The page polls the turn, drives the full-body StageDirector
// (outfit transitions + reaction animations), reads each sentence's voice
// through readVoice as it lands, and falls back to chibi-tts (chibiSpeak).
//
// Actions the agent calls (saveReply, remember, voiceReady, setOutfit) must
// not call ctx.invalidateQueries(): the host would reload the page as each
// reply lands. The page polls instead.
import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { asc, desc, eq } from "drizzle-orm";
import { contracts } from "@space/privileged";
import * as schema from "./schema";
import {
  character,
  EMOTIONS,
  isEmotion,
  normalizeName,
  replyPrompt,
  resolveNames,
  warmPrompt,
  type Segment,
} from "./talk";
import { resolveSe, SE_CUES, type SeCue } from "./se";
import {
  DEFAULT_OUTFIT_ID,
  OUTFITS,
  getOutfit,
  resolveActionForOutfit,
  resolveOutfitId,
} from "./wardrobe";

const HISTORY_TURNS = 10;
const MEMORY_LIMIT = 40;
// Muse's VM restarts now and then (twice in an hour, once), and irodori-cpu serve with it.
const WARM_AFTER_MS = 10 * 60_000;

const seSchema = z.object({
  cue: z.string(),
  intensity: z.string().optional(),
});

const segmentSchema = z.object({
  emotion: z.string(),
  text: z.string(),
  subtitle: z.string().default(""),
  action: z.string().optional(),
  se: seSchema.optional(),
});

const turnSchema = z.object({
  id: z.number(),
  userText: z.string(),
  createdAt: z.string(),
  dispatched: z.boolean(),
  segments: z.array(segmentSchema).nullable(),
  outfitId: z.string().nullable(),
  action: z.string().nullable(),
  se: seSchema.nullable(),
  repliedAt: z.string().nullable(),
  error: z.string().nullable(),
});

type TurnRow = typeof schema.turns.$inferSelect;

type StoredTurnPayload = {
  segments: Segment[];
  outfitId?: string | null;
  action?: string | null;
  se?: SeCue | null;
};

type ParsedTurnPayload = {
  segments: Segment[] | null;
  outfitId: string | null;
  action: string | null;
  se: SeCue | null;
};

/**
 * Backward-compatible parser for turns.segments JSON column:
 * - Legacy rows store a plain Segment[] array.
 * - New rows store { segments, outfitId, action } so no SQLite schema migration is needed.
 */
function parseTurnPayload(json: string | null): ParsedTurnPayload {
  if (!json) return { segments: null, outfitId: null, action: null, se: null };
  try {
    const parsed: unknown = JSON.parse(json);
    if (Array.isArray(parsed)) {
      return { segments: parsed as Segment[], outfitId: null, action: null, se: null };
    }
    if (parsed && typeof parsed === "object" && "segments" in parsed) {
      const obj = parsed as StoredTurnPayload;
      return {
        segments: Array.isArray(obj.segments) ? obj.segments : null,
        outfitId: typeof obj.outfitId === "string" && obj.outfitId ? obj.outfitId : null,
        action: typeof obj.action === "string" && obj.action ? obj.action : null,
        se: resolveSe(obj.se),
      };
    }
    return { segments: null, outfitId: null, action: null, se: null };
  } catch {
    return { segments: null, outfitId: null, action: null, se: null };
  }
}

function toTurn(row: TurnRow) {
  const payload = parseTurnPayload(row.segments);
  return {
    id: row.id,
    userText: row.userText,
    createdAt: row.createdAt.toISOString(),
    dispatched: row.dispatched === 1,
    segments: payload.segments,
    outfitId: payload.outfitId,
    action: payload.action,
    se: payload.se,
    repliedAt: row.repliedAt ? row.repliedAt.toISOString() : null,
    error: row.error,
  };
}

/** Sentences as the page will show and speak them: known emotions, validated optional actions, no empty text. */
function normalizeSegments(
  segments: {
    emotion: string;
    text: string;
    subtitle: string;
    action?: string;
    se?: { cue: string; intensity?: string };
  }[],
  activeOutfitId: string,
): Segment[] {
  const out: Segment[] = [];
  for (const s of segments) {
    const text = s.text.trim();
    if (text.length === 0) continue;
    const action = resolveActionForOutfit(activeOutfitId, s.action);
    const seg: Segment = {
      emotion: isEmotion(s.emotion) ? s.emotion : "neutral",
      text,
      subtitle: s.subtitle.trim(),
    };
    if (action) seg.action = action;
    // Whitelist: an invented cue is dropped, never an error.
    const se = resolveSe(s.se);
    if (se) seg.se = se;
    out.push(seg);
  }
  return out;
}

function resolveSavedOutfit(settingsMap: Readonly<Record<string, string>>): string {
  // "outfit" is the pre-director settings key; keep honoring it so the outfit
  // she was last wearing survives the merge.
  const saved = settingsMap.currentOutfit ?? settingsMap.outfit;
  const resolved = resolveOutfitId(saved);
  return resolved ?? getOutfit(DEFAULT_OUTFIT_ID)?.id ?? DEFAULT_OUTFIT_ID;
}

const OUTFIT_IDS_HINT = OUTFITS.map((o) => `${o.id}(${o.name})`).join("、");
const SE_IDS_HINT = SE_CUES.map((c) => `${c.id}(${c.label})`).join("、");

export const Actions = {
  getState: defineAction({
    description: "返回角色、当前服装、最近的对话和设置。",
    request: z.object({}),
    response: z.object({
      turns: z.array(turnSchema),
      settings: z.record(z.string(), z.string()),
      currentOutfit: z.string(),
      // Her name, and what she calls the user (null = she uses no name).
      characterName: z.string(),
      userCallName: z.string().nullable(),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.turns).orderBy(desc(schema.turns.id)).limit(40);
      const settingsRows = await db.select().from(schema.settings);
      const settings = Object.fromEntries(settingsRows.map((s) => [s.key, s.value]));
      const names = resolveNames(settings);
      return {
        turns: rows.reverse().map(toTurn),
        settings,
        currentOutfit: resolveSavedOutfit(settings),
        characterName: names.characterName,
        userCallName: names.userCallName,
      };
    },
  }),

  talk: defineAction({
    description: "保存用户说的话，并请 Muse 的智能体回复；回复通过 saveReply 送达。",
    request: z.object({ text: z.string().trim().min(1).max(500) }),
    response: z.object({ turn: turnSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const history = await db.select().from(schema.turns).orderBy(desc(schema.turns.id)).limit(HISTORY_TURNS);
      const memories = await db.select().from(schema.memories).orderBy(asc(schema.memories.id)).limit(MEMORY_LIMIT);
      const settingsRows = await db.select().from(schema.settings);
      const settings = Object.fromEntries(settingsRows.map((s) => [s.key, s.value]));
      const currentOutfitId = resolveSavedOutfit(settings);

      const [row] = await db
        .insert(schema.turns)
        .values({ userText: args.text, createdAt: new Date() })
        .returning();
      if (!row) throw new Error("消息保存失败");
      const prompt = replyPrompt({
        turnId: row.id,
        userText: args.text,
        history: history.reverse().map((t) => {
          const parsed = parseTurnPayload(t.segments);
          return {
            userText: t.userText,
            segments: parsed.segments,
            outfitId: parsed.outfitId,
            action: parsed.action,
            se: parsed.se,
          };
        }),
        memories: memories.map((m) => m.text),
        currentOutfitId,
        names: resolveNames(settings),
      });
      let dispatched = false;
      let error: string | null = null;
      try {
        const result = await ctx.agent.spawnTask(prompt, { expectsAction: "saveReply", allowParallel: true });
        dispatched = result.ok;
        if (!result.ok) error = "没有送达，请再说一次。";
      } catch {
        error = "没有送达，请再说一次。";
      }
      const [updated] = await db
        .update(schema.turns)
        .set({ dispatched: dispatched ? 1 : 0, error })
        .where(eq(schema.turns.id, row.id))
        .returning();
      return { turn: toTurn(updated ?? row) };
    },
  }),

  warmVoice: defineAction({
    description: "打开页面时，如果有一阵没聊天了，请 Muse 准备好语音（speak-reply.py --setup）。",
    request: z.object({}),
    response: z.object({ started: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.settings);
      const saved = new Map<string, string>(rows.map((r) => [r.key, r.value]));
      if (saved.get("voice") === "off") return { started: false };
      const [last] = await db.select().from(schema.turns).orderBy(desc(schema.turns.id)).limit(1);
      const usedAt = Math.max(last ? last.createdAt.getTime() : 0, Number(saved.get("warmedAt") ?? 0));
      if (Date.now() - usedAt < WARM_AFTER_MS) return { started: false };
      // Written before the task starts, so that opening the page twice asks once.
      const value = String(Date.now());
      await db
        .insert(schema.settings)
        .values({ key: "warmedAt", value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
      const names = resolveNames(Object.fromEntries(rows.map((r) => [r.key, r.value])));
      const result = await ctx.agent.spawnTask(warmPrompt(names.characterName), {
        expectsAction: "voiceReady",
        allowParallel: true,
      });
      return { started: result.ok };
    },
  }),

  voiceReady: defineAction({
    description: "Muse 的智能体通知语音已经准备好。",
    request: z.object({ ok: z.boolean() }),
    response: z.object({ ok: z.boolean() }),
    async handler() {
      // The page reads the voice's state from shared/voice/status.json; this
      // only gives the task an action to end with.
      return { ok: true };
    },
  }),

  saveReply: defineAction({
    description: `Muse 的智能体用这个动作送达${character.name}的回复，并可附带换装、全身动作与动作音效指令。outfitId 可选（可用：${OUTFIT_IDS_HINT || "无"}）；action 可选（当前服装的可表演全身动作 ID）；se 可选（动作音效 { cue, intensity? }，cue 可用：${SE_IDS_HINT}，intensity 为 daily/playful/sweet，语境不明确就不要加）；segments 是逐句的 { emotion, text, subtitle, action?, se? }，emotion 必须是 ${EMOTIONS.join(", ")} 之一。`,
    request: z.object({
      turnId: z.number().int(),
      outfitId: z.string().optional(),
      action: z.string().optional(),
      se: seSchema.optional(),
      segments: z.array(segmentSchema).min(1).max(8),
    }),
    response: z.object({
      ok: z.boolean(),
      segments: z.number(),
      outfitId: z.string().nullable(),
      action: z.string().nullable(),
      se: seSchema.nullable(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const settingsRows = await db.select().from(schema.settings);
      const settings = Object.fromEntries(settingsRows.map((s) => [s.key, s.value]));
      const previousOutfit = resolveSavedOutfit(settings);
      const requestedOutfit = resolveOutfitId(args.outfitId);
      const effectiveOutfit = requestedOutfit ?? previousOutfit;

      const segments = normalizeSegments(args.segments, effectiveOutfit);
      if (segments.length === 0) throw new Error("回复里没有句子");

      const validatedAction = resolveActionForOutfit(effectiveOutfit, args.action);
      const validatedSe = resolveSe(args.se);
      const switchedOutfit = requestedOutfit && requestedOutfit !== previousOutfit ? requestedOutfit : null;

      if (switchedOutfit) {
        await db
          .insert(schema.settings)
          .values({ key: "currentOutfit", value: switchedOutfit })
          .onConflictDoUpdate({ target: schema.settings.key, set: { value: switchedOutfit } });
      }

      const stored: StoredTurnPayload = {
        segments,
        outfitId: switchedOutfit,
        action: validatedAction,
        se: validatedSe,
      };
      await db
        .update(schema.turns)
        .set({ segments: JSON.stringify(stored), repliedAt: new Date(), error: null })
        .where(eq(schema.turns.id, args.turnId));

      return {
        ok: true,
        segments: segments.length,
        outfitId: switchedOutfit,
        action: validatedAction,
        se: validatedSe,
      };
    },
  }),

  setOutfit: defineAction({
    description: `切换${character.name}当前穿着的服装（可用：${OUTFIT_IDS_HINT || "无"}）。`,
    request: z.object({ outfitId: z.string().trim().min(1).max(80) }),
    response: z.object({ ok: z.boolean(), outfitId: z.string() }),
    async handler(ctx, args) {
      const resolved = resolveOutfitId(args.outfitId);
      if (!resolved) {
        throw new Error(`未找到服装：${args.outfitId}`);
      }
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.settings)
        .values({ key: "currentOutfit", value: resolved })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value: resolved } });
      return { ok: true, outfitId: resolved };
    },
  }),

  getTurn: defineAction({
    description: "返回一轮对话的当前状态（页面等回复时调用）。",
    request: z.object({ turnId: z.number().int() }),
    response: z.object({ turn: turnSchema.nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.turns).where(eq(schema.turns.id, args.turnId)).limit(1);
      return { turn: row ? toTurn(row) : null };
    },
  }),

  remember: defineAction({
    description: `为${character.name}新增一条关于用户的记忆，由 Muse 的智能体调用；记忆用中文写。`,
    request: z.object({ text: z.string().trim().min(1).max(300) }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db.insert(schema.memories).values({ text: args.text, createdAt: new Date() }).returning();
      return { id: row?.id ?? 0 };
    },
  }),

  listMemories: defineAction({
    description: `列出${character.name}记住的事。`,
    request: z.object({}),
    response: z.object({ memories: z.array(z.object({ id: z.number(), text: z.string(), createdAt: z.string() })) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.memories).orderBy(desc(schema.memories.id));
      return { memories: rows.map((r) => ({ id: r.id, text: r.text, createdAt: r.createdAt.toISOString() })) };
    },
  }),

  forget: defineAction({
    description: "删掉一条她记住的事。",
    request: z.object({ id: z.number().int() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.memories).where(eq(schema.memories.id, args.id));
      return { ok: true };
    },
  }),

  clearHistory: defineAction({
    description: "清除对话记录（她记住的事会保留）。",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.turns);
      return { ok: true };
    },
  }),

  setSetting: defineAction({
    description:
      "保存一项设置。userCallName 是她对用户的称呼（空字符串 = 不称呼名字），characterName 是她的名字（空字符串 = 恢复默认）；voiceVolume/seVolume 是语音/音效音量（0..1 的数字字符串），seMuted 是一键静音（on/off）。",
    request: z.object({
      key: z.enum(["voice", "currentOutfit", "userCallName", "characterName", "voiceVolume", "seVolume", "seMuted"]),
      value: z.string().max(80),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const clampVolume = (raw: string) => {
        const n = Number(raw);
        return Number.isFinite(n) ? String(Math.min(1, Math.max(0, n))) : "1";
      };
      const value =
        args.key === "currentOutfit"
          ? (resolveOutfitId(args.value) ?? DEFAULT_OUTFIT_ID)
          : args.key === "userCallName" || args.key === "characterName"
            ? normalizeName(args.value)
            : args.key === "voiceVolume" || args.key === "seVolume"
              ? clampVolume(args.value)
              : args.key === "seMuted"
                ? args.value === "on"
                  ? "on"
                  : "off"
                : args.value;
      await db
        .insert(schema.settings)
        .values({ key: args.key, value })
        .onConflictDoUpdate({ target: schema.settings.key, set: { value } });
      return { ok: true };
    },
  }),

  readVoice: defineAction({
    description: "读取智能体生成的一句语音（WAVE）；还没生成好时返回 found=false 和语音准备状态。",
    request: z.object({ name: z.string().regex(/^turn-\d+-\d+\.wav$/) }),
    response: z.object({ found: z.boolean(), audio: z.string(), status: z.string().nullable() }),
    privileged: [contracts.readVoice],
    async handler(ctx, args) {
      return ctx.executePrivileged(contracts.readVoice, { name: args.name });
    },
  }),

  chibiSpeak: defineAction({
    description: "用备用声音（chibi-tts）读一句话。",
    request: z.object({ text: z.string().trim().min(1).max(400) }),
    response: z.object({
      ok: z.boolean(),
      audio: z.string(),
      sampleRate: z.number(),
      error: z.string().nullable(),
      ms: z.number(),
    }),
    privileged: [contracts.chibiSpeak],
    async handler(ctx, args) {
      return ctx.executePrivileged(contracts.chibiSpeak, { text: args.text, voice: character.voice.chibi.voice });
    },
  }),
} satisfies ActionsModule;
