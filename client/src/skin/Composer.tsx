// Where the user talks: an auto-growing multi-line composer, quick-start prompt
// chips on a fresh conversation, the microphone (auto-send or fill-draft mode),
// and one round button that sends, cancels a wait, or stops speech.
//
// Messages float above the field, over the stage, so that none of them moves
// the face or the bubble.
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import type { Actions } from "../../../server/src/actions";
import { ears, useEars, type EarsState } from "../core/ears";
import { micSupport } from "../core/input";
import { usePrefs } from "../core/prefs";
import { talk, type TalkState } from "../core/talk";
import { ICONS } from "./icons";

const FIELDS = actionFields<typeof Actions>();
const MIC = micSupport();

const QUICK_PROMPTS = ["换身衣服看看", "今天有点累，夸夸我", "先打个招呼吧"] as const;

/** The one message worth showing now, the most pressing first. */
function message(state: TalkState, hearing: EarsState): ReactNode {
  if (state.needsTap) {
    return (
      <button className="button primary" onClick={() => void talk.unlock()}>
        {ICONS.play}
        点这里听声音
      </button>
    );
  }
  if (hearing.partial) return <p className="said">{hearing.partial}</p>;
  if (state.mood === "waiting") {
    const asked = state.turns.at(-1);
    return asked && !asked.segments ? <p className="said">{asked.userText}</p> : null;
  }
  if (state.notice) return <p className="note">{state.notice}</p>;
  if (hearing.status === "error") return <p className="note">{hearing.error}</p>;
  if (hearing.status === "loading") {
    const percent = Math.round(hearing.progress * 100);
    return <p className="note">正在准备听写{percent > 0 && percent < 100 ? ` ${percent}%` : ""}</p>;
  }
  if (state.voiceSource === "chibi") return <p className="note">现在用备用声音说话</p>;
  return null;
}

export function Composer({ state }: { state: TalkState }) {
  const [draft, setDraft] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hearing = useEars();
  const { micMode } = usePrefs();
  const micOn = hearing.status === "listening" || hearing.status === "loading";
  const hasDraft = draft.trim() !== "";
  const canCancel = state.mood === "waiting";
  const canStop = state.mood === "speaking" && !hasDraft;
  const statusNode = message(state, hearing);
  const showQuickPrompts =
    state.loaded &&
    state.turns.length === 0 &&
    state.mood === "idle" &&
    !hasDraft &&
    !statusNode &&
    hearing.status === "off";

  useEffect(() => {
    return ears.onDraft((spoken) => {
      setDraft((prev) => (prev.trim() ? `${prev.trimEnd()} ${spoken}` : spoken));
    });
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  }, [draft]);

  function sendDraft() {
    if (!hasDraft || state.mood === "waiting") return;
    void talk.send(draft);
    setDraft("");
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    sendDraft();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    // The Enter that settles a CJK IME conversion does not send.
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    sendDraft();
  }

  const placeholder =
    hearing.status === "listening"
      ? micMode === "draft"
        ? "正在听（说完填入输入框）…"
        : "正在听…"
      : `和${state.characterName}说点什么`;

  return (
    <footer className="composer">
      <div className="messages" role="status">
        {statusNode}
      </div>
      {showQuickPrompts && (
        <div className="quick-prompts" role="group" aria-label="快捷话题">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              className="quick-chip glass"
              onClick={() => void talk.send(prompt)}
            >
              {prompt}
            </button>
          ))}
        </div>
      )}
      <form onSubmit={submit}>
        <textarea
          ref={textareaRef}
          rows={1}
          maxLength={FIELDS.talk.text.maxLength}
          minLength={FIELDS.talk.text.minLength}
          required={FIELDS.talk.text.required}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          aria-label={`和${state.characterName}说点什么`}
          enterKeyHint="send"
          autoComplete="off"
        />
        {MIC.usable && (
          <button
            type="button"
            className={`round mic is-${hearing.status}`}
            aria-label={micOn ? "停止语音输入" : "用语音说话"}
            aria-pressed={micOn}
            onClick={() => (micOn ? ears.stop() : void ears.start())}
          >
            {ICONS.mic}
          </button>
        )}
        {canCancel ? (
          <button
            key="cancel"
            type="button"
            className="round act"
            aria-label="取消等待"
            title="取消等待"
            onClick={() => talk.cancelWaiting()}
          >
            {ICONS.stop}
          </button>
        ) : canStop ? (
          <button key="stop" type="button" className="round act" aria-label="停止说话" onClick={() => talk.stop()}>
            {ICONS.stop}
          </button>
        ) : (
          <button key="send" type="submit" className="round act" aria-label="发送" disabled={!hasDraft || state.mood === "waiting"}>
            {ICONS.send}
          </button>
        )}
      </form>
    </footer>
  );
}
