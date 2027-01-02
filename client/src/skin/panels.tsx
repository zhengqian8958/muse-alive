// The panels: wardrobe & action studio, conversation log, memories, and
// settings. A sheet from the bottom on a phone, a card at the side on a
// wide screen.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { character } from "../../../server/src/talk";
import { seCueLabel } from "../../../server/src/se";
import { actionShortLabel, getOutfit } from "../../../server/src/wardrobe";
import { api } from "../api";
import { director, getOutfitAssets, OUTFITS, useDirector } from "../core/director";
import { faceOf } from "../core/faces";
import { micSupport } from "../core/input";
import {
  formatDisplayedLine,
  MIC_MODES,
  setMicMode,
  setSubtitleMode,
  SUBTITLE_MODES,
  usePrefs,
  type SubtitleMode,
} from "../core/prefs";
import {
  cueHasAssets,
  playCue,
  SE_CUE_DEFS,
  setAudioSettings,
  stopAllSe,
  useAudioSettings,
  type PlaySeResult,
} from "../core/se";
import { talk, useTalk, type TalkState, type Turn } from "../core/talk";
import { ICONS } from "./icons";
import { SCENE_CHOICES, type SceneChoice } from "./scene";

const MIC = micSupport();

function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <section className="panel" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="round" aria-label="关闭" onClick={onClose}>
            {ICONS.close}
          </button>
        </header>
        <div className="panel-body">{children}</div>
      </section>
    </>
  );
}

// ---------- wardrobe & actions ----------

export function WardrobePanel({ onClose }: { onClose: () => void }) {
  const { characterName } = useTalk();
  const dir = useDirector();
  const activeId = dir.pendingOutfitId ?? dir.outfitId;
  const currentOutfit = getOutfit(activeId);
  const playableActions = currentOutfit?.playableActions ?? [];

  return (
    <Panel title="衣柜与动作" onClose={onClose}>
      <p className="hint">
        聊天时{characterName}会根据话题氛围自己换装和做动作，你也可以在这里直接挑选。
      </p>
      <div className="wardrobe-grid">
        {OUTFITS.map((outfit) => {
          const assets = getOutfitAssets(outfit.id);
          const isActive = outfit.id === activeId;
          const isSwitching = dir.pendingOutfitId === outfit.id;
          const thumb = assets?.cardPortrait ?? assets?.avatarIcon ?? assets?.anchor;
          return (
            <button
              key={outfit.id}
              type="button"
              className={`outfit-card ${isActive ? "is-active" : ""}`}
              onClick={() => {
                stopAllSe();
                director.switchOutfit(outfit.id, { persist: true });
              }}
            >
              <div className="outfit-thumb">
                {thumb && <img src={thumb} alt={outfit.name} loading="lazy" />}
                {isActive && <span className="outfit-badge">{isSwitching ? "换装中" : "穿着中"}</span>}
              </div>
              <div className="outfit-info">
                <h3>{outfit.name}</h3>
                <p>{outfit.description}</p>
              </div>
            </button>
          );
        })}
      </div>

      {playableActions.length > 0 && (
        <div className="setting">
          <h3>当前服装动作试播</h3>
          <p>{currentOutfit?.name ?? characterName}的全身动作，点击即可演出一遍。</p>
          <div className="action-chips">
            {playableActions.map((act) => {
              const isPlaying = dir.actionName === act.name && dir.phase !== "exiting" && dir.phase !== "entering";
              return (
                <button
                  key={act.name}
                  type="button"
                  className={`button small action-chip ${isPlaying ? "is-playing" : ""}`}
                  title={act.use}
                  onClick={() => director.previewAction(act.name)}
                >
                  {actionShortLabel(act.name)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
}

// ---------- the conversation ----------

function Reply({
  turn,
  speaking,
  busy,
  subtitleMode,
}: {
  turn: Turn;
  speaking: boolean;
  busy: boolean;
  subtitleMode: SubtitleMode;
}) {
  if (!turn.segments) {
    return <p className="hint">{turn.error ? "没有收到回复，再说一次试试。" : "还没有回复"}</p>;
  }
  const switchedOutfit = turn.outfitId ? getOutfit(turn.outfitId) : null;
  const jaText = turn.segments.map((s) => s.text).join("");
  const zhText = turn.segments.map((s) => s.subtitle).filter(Boolean).join("");
  const displayed = formatDisplayedLine(jaText, zhText, subtitleMode);
  return (
    <div className="reply">
      <img src={faceOf(turn.segments[0]?.emotion ?? "neutral")} alt="" />
      <div>
        {(switchedOutfit || turn.action || turn.se) && (
          <div className="reply-tags">
            {switchedOutfit && <span className="reply-tag">换装 · {switchedOutfit.name}</span>}
            {turn.action && <span className="reply-tag">动作 · {actionShortLabel(turn.action)}</span>}
            {turn.se && <span className="reply-tag">音效 · {seCueLabel(turn.se.cue)}</span>}
          </div>
        )}
        <p lang={displayed.primaryLang}>{displayed.primary}</p>
        {displayed.secondary && (
          <p className="subtitle" lang={displayed.secondaryLang ?? undefined}>
            {displayed.secondary}
          </p>
        )}
        <button className="button small" disabled={busy} onClick={() => (speaking ? talk.stop() : talk.replay(turn.id))}>
          {speaking ? ICONS.stop : ICONS.play}
          {speaking ? "停止" : "再听一遍"}
        </button>
      </div>
    </div>
  );
}

export function LogPanel({ state, onClose }: { state: TalkState; onClose: () => void }) {
  const { subtitleMode } = usePrefs();
  const end = useRef<HTMLDivElement | null>(null);
  const last = state.turns.at(-1);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [last?.id, last?.repliedAt]);
  return (
    <Panel title="之前的对话" onClose={onClose}>
      {state.loaded && state.turns.length === 0 && <p className="hint">还没有聊过天。</p>}
      {state.turns.map((turn) => (
        <article key={turn.id}>
          <p className="said">{turn.userText}</p>
          <Reply
            turn={turn}
            speaking={state.speakingTurn === turn.id}
            busy={state.mood === "waiting"}
            subtitleMode={subtitleMode}
          />
        </article>
      ))}
      <div ref={end} />
    </Panel>
  );
}

// ---------- what she remembers ----------

type Memory = { id: number; text: string };

export function MemoryPanel({ onClose }: { onClose: () => void }) {
  const { characterName } = useTalk();
  const [memories, setMemories] = useState<Memory[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api.listMemories({}).then(
      (r) => setMemories(r.memories),
      () => setFailed(true),
    );
  }, []);
  async function forget(id: number) {
    await api.forget({ id });
    setMemories((old) => old?.filter((m) => m.id !== id) ?? null);
  }
  return (
    <Panel title="她记住的事" onClose={onClose}>
      {failed && <p className="hint">加载失败，关闭后重新打开试试。</p>}
      {memories?.length === 0 && (
        <p className="hint">还没有记住任何事。聊着聊着，{characterName}会记住重要的事。</p>
      )}
      <ul>
        {memories?.map((memory) => (
          <li key={memory.id}>
            <span>{memory.text}</span>
            <button className="button small" onClick={() => void forget(memory.id)}>
              让她忘记
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

// ---------- settings ----------

function ClearHistory() {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button className="button" onClick={() => setAsking(true)}>
        清除记录
      </button>
    );
  }
  return (
    <div className="choices">
      <button className="button danger" onClick={() => void talk.clearHistory().then(() => setAsking(false))}>
        全部清除
      </button>
      <button className="button" onClick={() => setAsking(false)}>
        取消
      </button>
    </div>
  );
}

/** Her name, and what she calls the user. Empty call name = no name; empty her-name = default. */
function NameSettings() {
  const state = useTalk();
  const [callName, setCallName] = useState(state.userCallName ?? "");
  const [herName, setHerName] = useState(state.characterName);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle");

  async function save(event: FormEvent) {
    event.preventDefault();
    setStatus("saving");
    try {
      await talk.setNames({ userCallName: callName, characterName: herName });
      // Show what actually took effect (trimmed; her name back to the default when cleared).
      const next = talk.get();
      setCallName(next.userCallName ?? "");
      setHerName(next.characterName);
      setStatus("saved");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <form className="setting name-settings" onSubmit={(e) => void save(e)}>
      <h3>名字与称呼</h3>
      <label className="name-field">
        <span>她怎么称呼你</span>
        <input
          value={callName}
          onChange={(e) => {
            setCallName(e.target.value);
            setStatus("idle");
          }}
          placeholder="比如：哥哥、主人、阿明"
          aria-label="她怎么称呼你"
          maxLength={30}
          autoComplete="off"
        />
      </label>
      <p>她在日语台词和中文字幕里会这样叫你。清空保存 = 不叫名字，自然省略称呼。</p>
      <label className="name-field">
        <span>她的名字</span>
        <input
          value={herName}
          onChange={(e) => {
            setHerName(e.target.value);
            setStatus("idle");
          }}
          placeholder={character.name}
          aria-label="她的名字"
          maxLength={30}
          autoComplete="off"
        />
      </label>
      <p>默认是{character.name}，清空保存会恢复成{character.name}。</p>
      <div className="choices">
        <button type="submit" className="button primary" disabled={status === "saving"}>
          {status === "saving" ? "保存中…" : "保存称呼"}
        </button>
        {status === "saved" && <span className="name-status">已保存，她下次回复就会这样叫你。</span>}
        {status === "failed" && <span className="name-status">保存失败，再试一次。</span>}
      </div>
    </form>
  );
}


// ---------- volume, mute & action sound effects ----------

const INTENSITY_LABEL = { daily: "日常轻", playful: "轻快中", sweet: "贴近暖" } as const;

function VolumeSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="volume-row">
      <span>{label}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={Math.round(value * 100)}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
      />
      <span className="volume-value">{Math.round(value * 100)}%</span>
    </label>
  );
}

/**
 * Voice / SE volumes, one-tap mute, and per-cue audition （验收：每个动作单独
 * 小样试听）. Cues without recorded slices say so instead of pretending.
 */
function AudioSettings() {
  const audio = useAudioSettings();
  const [audition, setAudition] = useState<string | null>(null);
  const anyAssets = SE_CUE_DEFS.some((def) => cueHasAssets(def.id));

  async function preview(cueId: string, label: string) {
    await talk.unlock();
    const result: PlaySeResult = await playCue({ cue: cueId }, { preview: true });
    setAudition(
      result === "played"
        ? `正在试听「${label}」。`
        : result === "no-assets"
          ? `「${label}」还没有配置切片素材，请先在 client/src/character/se/ 中添加音频文件。`
          : result === "locked"
            ? "先点一下页面解锁声音，再试听。"
            : `「${label}」暂时播不了（${result}）。`,
    );
  }

  return (
    <div className="setting audio-settings">
      <h3>音量与音效</h3>
      <p>语音和动作音效分开调；她说话时音效会自动压低。设置会记住。</p>
      <VolumeSlider
        label="语音音量"
        value={audio.voiceVolume}
        onChange={(voiceVolume) => setAudioSettings({ voiceVolume })}
      />
      <VolumeSlider
        label="音效音量"
        value={audio.seVolume}
        onChange={(seVolume) => setAudioSettings({ seVolume })}
      />
      <div className="volume-row">
        <span>一键静音</span>
        <button
          role="switch"
          className="switch"
          aria-checked={audio.muted}
          aria-label="一键静音"
          onClick={() => setAudioSettings({ muted: !audio.muted })}
        />
        <span className="volume-value">{audio.muted ? "已静音" : ""}</span>
      </div>
      <h3 className="se-preview-title">音效试听</h3>
      <p>
        {anyAssets
          ? "点击下方标签可逐个试听，方便调整音量与听感。"
          : "当前未内置音效切片，所有动作音效默认静默，只保留她的语音。将音频文件放入 client/src/character/se/ 并在 se-manifest.json 登记后，即可在此逐个试听。"}
      </p>
      <div className="se-chips">
        {SE_CUE_DEFS.map((def) => {
          const has = cueHasAssets(def.id);
          return (
            <button
              key={def.id}
              type="button"
              className={`button small se-chip ${has ? "" : "is-missing"}`}
              title={`${def.note}（${INTENSITY_LABEL[def.intensity]}）`}
              aria-label={`试听${def.label}${has ? "" : "（缺素材）"}`}
              onClick={() => void preview(def.id, def.label)}
            >
              {def.label}
              {!has && <span className="se-missing">缺素材</span>}
            </button>
          );
        })}
      </div>
      {audition && <p className="name-status">{audition}</p>}
    </div>
  );
}

export function SettingsPanel({
  voiceOn,
  scene,
  onScene,
  onClose,
}: {
  voiceOn: boolean;
  scene: SceneChoice;
  onScene: (value: SceneChoice) => void;
  onClose: () => void;
}) {
  const { characterName } = useTalk();
  const prefs = usePrefs();
  return (
    <Panel title="设置" onClose={onClose}>
      <NameSettings />
      <div className="setting inline">
        <div>
          <h3>语音回复</h3>
          <p>关闭后只用文字回复。</p>
        </div>
        <button
          role="switch"
          className="switch"
          aria-checked={voiceOn}
          aria-label="语音回复"
          onClick={() => void talk.setVoice(!voiceOn)}
        />
      </div>
      <div className="setting">
        <h3>字幕显示</h3>
        <p>可切换日中双语、仅看中文或仅看日语台词。</p>
        <div className="segments cols-3" role="group" aria-label="字幕显示">
          {SUBTITLE_MODES.map(({ value, label }) => (
            <button key={value} aria-pressed={prefs.subtitleMode === value} onClick={() => setSubtitleMode(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {MIC.usable && (
        <div className="setting">
          <h3>语音输入方式</h3>
          <p>选「先填输入框」可在说完后先检查再发送，不怕停顿被截断。</p>
          <div className="segments cols-2" role="group" aria-label="语音输入方式">
            {MIC_MODES.map(({ value, label }) => (
              <button key={value} aria-pressed={prefs.micMode === value} onClick={() => setMicMode(value)}>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <AudioSettings />
      <div className="setting">
        <h3>房间时间</h3>
        <p>选「自动」会随时间变化。</p>
        <div className="segments" role="group" aria-label="房间时间">
          {SCENE_CHOICES.map(({ value, label }) => (
            <button key={value} aria-pressed={scene === value} onClick={() => onScene(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="setting">
        <h3>对话记录</h3>
        <p>清除后，{characterName}记住的事还会保留。</p>
        <ClearHistory />
      </div>
    </Panel>
  );
}
