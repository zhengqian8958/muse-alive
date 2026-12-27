// What the server and the page share about a conversation, and the prompt the
// agent gets for each reply.
//
// spawnTask's task is taken by another agent, not by the conversation the user
// has with Muse: it knows neither the character nor what was said before. So
// the prompt carries the character, her live wardrobe/actions state, the latest
// turns and what the character remembers, and says exactly what to do.
import character from "./character.json";
import { formatSePromptBlock, seCueLabel, type SeCue } from "./se";
import { DEFAULT_OUTFIT_ID, formatWardrobePromptBlock, getOutfit } from "./wardrobe";

export const EMOTIONS = [
  "neutral",
  "happy",
  "laugh",
  "shy",
  "surprised",
  "sad",
  "angry",
  "thinking",
  "troubled",
  "sleepy",
  "seductive",
  "teasing",
  "flushed",
  "kiss",
  "bliss",
  "finger_lips",
] as const;

export type Emotion = (typeof EMOTIONS)[number];

/**
 * One spoken sentence: Japanese `text` (read aloud) with its Chinese
 * `subtitle`, optional full-body `action`, and optional action sound effect
 * `se` (whitelisted in ./se; missing slices degrade silently on the page).
 */
export type Segment = {
  emotion: Emotion;
  text: string;
  subtitle: string;
  action?: string;
  se?: SeCue;
};

export type { SeCue };

export type Character = typeof character;

export { character };

export function isEmotion(value: string): value is Emotion {
  return (EMOTIONS as readonly string[]).includes(value);
}

/**
 * The names in play right now, from the settings table (keys `characterName`
 * and `userCallName`), falling back to character.json.
 *
 * - `characterName`: her name; unset or cleared means the default (小澪).
 * - `userCallName`: what she calls the user; empty/unset means she uses no
 *   name at all and leaves the address out naturally.
 */
export type Names = {
  characterName: string;
  userCallName: string | null;
};

/** A name as stored/shown: one line, trimmed, short enough to say. */
export function normalizeName(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, 30);
}

export function resolveNames(settings: Readonly<Record<string, string>>): Names {
  const own = settings.characterName === undefined ? "" : normalizeName(settings.characterName);
  const call =
    settings.userCallName === undefined ? character.userName : normalizeName(settings.userCallName);
  return {
    characterName: own || character.name,
    userCallName: call || null,
  };
}

/** The opening line, with the current call name (or none) in place of the template placeholder. */
export function greetingFor(userCallName: string | null): { greeting: string; greetingSubtitle: string } {
  if (userCallName) {
    return {
      greeting: character.greetingWithName.replaceAll("{user}", userCallName),
      greetingSubtitle: character.greetingSubtitleWithName.replaceAll("{user}", userCallName),
    };
  }
  return {
    greeting: character.greeting,
    greetingSubtitle: character.greetingSubtitle,
  };
}

/** The WAVE file the agent writes for a sentence, under <space>/shared/voice/. */
export function voiceFileName(turnId: number, index: number): string {
  return `turn-${turnId}-${index + 1}.wav`;
}

/** The task that gets the voice ready before the user speaks (warmVoice). */
export function warmPrompt(characterName: string = character.name): string {
  const c = character;
  return `Muse 空间「${c.title}」已经打开。为了让${characterName}能马上用语音回复，只做下面两件事，不需要向用户汇报。

1. 只执行一次下面的命令。
   python3 ${c.install.spaceDir}/scripts/speak-reply.py --config ${c.install.spaceDir}/server/src/character.json --setup
2. 用 { "ok": true } 调用这个空间的 voiceReady 动作；命令失败时用 { "ok": false } 调用。`;
}

type PastTurn = {
  userText: string;
  segments: Segment[] | null;
  outfitId?: string | null;
  action?: string | null;
  se?: SeCue | null;
};

function quote(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function replyPrompt(args: {
  turnId: number;
  userText: string;
  history: PastTurn[];
  memories: string[];
  currentOutfitId?: string | null;
  names?: Names;
}): string {
  const c = character;
  const names = args.names ?? resolveNames({});
  const herName = names.characterName;
  const callName = names.userCallName;
  // How the prompt itself refers to the user; the lines she speaks follow the
  // call-name rule below, which is stricter (no name at all when cleared).
  const userRef = callName ?? "用户";
  const persona = c.persona.replaceAll("{user}", callName ?? "对方");
  const activeOutfit = getOutfit(args.currentOutfitId ?? DEFAULT_OUTFIT_ID);
  const speak = `python3 ${c.install.spaceDir}/scripts/speak-reply.py --config ${c.install.spaceDir}/server/src/character.json --turn ${args.turnId}`;
  const history = args.history
    .map((t) => {
      const reply = t.segments ? t.segments.map((s) => (s.subtitle ? `${s.text}(${s.subtitle})` : s.text)).join("") : "(还没有回复)";
      const metaParts: string[] = [];
      if (t.outfitId) {
        const switched = getOutfit(t.outfitId);
        metaParts.push(`换装:${switched ? switched.name : t.outfitId}`);
      }
      if (t.action) metaParts.push(`动作:${t.action}`);
      const seCues = [t.se?.cue, ...(t.segments ?? []).map((s) => s.se?.cue)].filter(Boolean);
      if (seCues.length) metaParts.push(`音效:${[...new Set(seCues)].map((id) => seCueLabel(id as string)).join("、")}`);
      const metaPrefix = metaParts.length ? `[${metaParts.join(" / ")}] ` : "";
      return `${userRef}: ${quote(t.userText)}\n${herName}: ${metaPrefix}${quote(reply)}`;
    })
    .join("\n");
  const memories = args.memories.length ? args.memories.map((m) => `- ${quote(m)}`).join("\n") : "(暂无)";
  const wardrobeBlock = formatWardrobePromptBlock(activeOutfit?.id);

  const bakedUser = c.userName.trim();
  const avoidBakedHint =
    bakedUser && bakedUser !== callName
      ? `不要再叫他「${bakedUser}」，最近的对话里旧回复出现的「${bakedUser}」是以前的称呼，不要沿用。`
      : "";
  const callRule = callName
    ? `- 对用户的称呼：${callName}。日语台词和中文字幕里称呼他时都用「${callName}」：中文字幕原样写「${callName}」；日语台词也用这个称呼，若是中文亲属称呼可按日语习惯自然说（如「哥哥」说成「お兄ちゃん」），但不要换成别的名字。${avoidBakedHint}`
    : `- 对用户的称呼：不称呼名字。日语台词和中文字幕里都不要用任何名字或称呼叫他，自然省略称呼（日语省略主语很自然）。${avoidBakedHint}`;
  const ownNameRule =
    herName === c.name
      ? `- 名字：${herName}`
      : `- 名字：${herName}（自称、被问到名字时都用「${herName}」，不要自称「${c.name}」）`;

  return `你要在 Muse 空间「${c.title}」里以角色「${herName}」的身份，给用户写一条回复，并同时决定她当前的全身动作与穿搭。用户正在等回复和语音，所以只按顺序、不间断地做下面三件事，不要查资料，也不要做其他工作。

## 角色
${ownNameRule}
- 第一人称：${c.firstPerson}
${callRule}
- 人物设定：${persona}
- 说话方式：${c.speakingStyle}

## 当前外观、衣柜与可表演动作（实时状态）
${wardrobeBlock}

## ${herName}记住的事
${memories}

## 最近的对话
${history || "(暂无)"}

## 这次用户说的话
${userRef}: ${quote(args.userText)}

## 动作与换装决策规则（主动氛围模式）
- **全身动作（action）**：每一轮回复都尽量从上方「当前服装可表演的全身动作」里选一个最贴合语境的动作 ID，让她的全身肢体动画与台词同步演出；也可以在 segments 里给不同句子分别指定 action，未指定时会自动按该句的 16 种 emotion 直接匹配对应全身动作。
- **换装（outfitId）**：
  1) 当${userRef}明确要求换衣服、提到某套穿搭的关键词/风格，或说“换一身看看”时，必须把目标服装 ID 填入 outfitId。
  2) **主动氛围换装**：即使${userRef}没有明说换装，只要当前聊天话题或情绪氛围明显更契合衣柜里的另一套穿搭（例如聊到运动、打球、出门、提神打气时换上活力学院网球装；聊到下班累了、在家放松、午后小憩或睡前闲聊时换上柔软居家针织装），你可以主动把目标服装 ID 填入 outfitId，并在台词里自然带出一句换装的小互动。
  3) 若当前服装已经很贴合氛围，就不要频繁来回换装（省略 outfitId 即可）。绝不编造衣柜清单之外的服装 ID，也不要把 trans_enter / trans_exit 当作 action 填入（换装过渡动画由前端自动播放）。

${formatSePromptBlock()}

## 要做的事
1. 理解${userRef}说的话（无论使用中文、英文、日语或其他语言），以${herName}的身份用自然的日语写 1～3 句回复，并调用这个空间的 saveReply 动作，格式如下：
   { "turnId": ${args.turnId}, "outfitId": "仅在需要换装时填写目标服装ID，否则省略", "action": "本轮最贴合的全身动作ID", "se": { "cue": "可选：本轮动作音效cue", "intensity": "daily|playful|sweet，可省略" }, "segments": [{ "emotion": "happy", "action": "可选：本句单独动作ID", "se": { "cue": "可选：本句动作音效cue" }, "text": "1文目。", "subtitle": "第一句的字幕翻译。" }, ...] }
   一句一个元素：text 是要读出声的日语台词，subtitle 是这句的字幕翻译（默认中文；若用户用英文等其他语言对话，也可对应输出自然易读的字幕；若用户直接用日语对话可留空）。emotion 从这些里选最贴合这句心情的：${EMOTIONS.join(", ")}。seductive、teasing、flushed、kiss、bliss、finger_lips 只在浪漫、甜蜜或微微撒娇的氛围里用，日常聊天不用。text 里不要放表情符号、颜文字、符号、网址或括号里的说明。
   台词写法（让声音自然生动、不干巴巴）：text 用短句和口语，适当用「……」停顿和语气词（如「ねえ……」「うん、」「あのね」），像跟亲近的朋友面对面自然聊天；偶尔可以在句首或句间放一个 irodori 的语气标签如 [笑い]，一轮回复最多用一次，克制使用，不要每句都加。停顿别太密，一句最多一处「……」，免得拖沓。subtitle 保持干净可读：不要把 [笑い] 这类标签、省略号堆叠或语气词逐字搬进字幕，正常翻译意思即可。
2. 把同样的句子做成语音。只读日语 text，不读 subtitle。每一句用 --seg 'emotion:日语句子' 按顺序用单引号并排，只执行一次下面的命令（句子里有 ' 就去掉）。失败也不要重跑，页面会用备用声音读。
   ${speak} --seg 'happy:1文目。' --seg 'neutral:2文目。'
3. 如果这次用户说的话里有今后值得记住的事（${userRef}的喜好、安排、心情变化等），用中文写一句，调用 remember 动作 { "text": "要记住的事" }；没有就不调用。

如果用户让你查资料或办事，不要在这里接下，在日语回复里告诉他「Muse のチャットで頼んでね」。`;
}
