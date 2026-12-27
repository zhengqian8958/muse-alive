// Where the user talks: the text field, the microphone where there is one, and
// one round button that sends, or stops the character while she speaks.
//
// Messages float above the field, over the stage, so that none of them moves
// the face or the bubble.
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import { useState, type FormEvent, type ReactNode } from "react";
import type { Actions } from "../../../server/src/actions";
import { ears, useEars, type EarsState } from "../core/ears";
import { micSupport } from "../core/input";
import { talk, type TalkState } from "../core/talk";
import { ICONS } from "./icons";

const FIELDS = actionFields<typeof Actions>();
const MIC = micSupport();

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
  const hearing = useEars();
  const micOn = hearing.status === "listening" || hearing.status === "loading";
  const hasDraft = draft.trim() !== "";
  const canStop = state.mood === "speaking" && !hasDraft;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!hasDraft || state.mood === "waiting") return;
    void talk.send(draft);
    setDraft("");
  }

  return (
    <footer className="composer">
      <div className="messages" role="status">
        {message(state, hearing)}
      </div>
      <form onSubmit={submit}>
        <input
          {...FIELDS.talk.text}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // The Enter that settles a Japanese conversion does not send.
            if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault();
          }}
          placeholder={hearing.status === "listening" ? "正在听…" : `和${state.characterName}说点什么`}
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
        {canStop ? (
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
