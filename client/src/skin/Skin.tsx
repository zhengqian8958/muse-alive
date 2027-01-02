// The default skin, 窓辺 (by the window): a room whose light follows the time
// of day, the character's full-body animated presence driven by StageDirector,
// a speech bubble with an expression badge, a wardrobe & action studio, and a
// text/voice composer.
import { useCallback, useEffect, useState } from "react";
import { character, greetingFor } from "../../../server/src/talk";
import { getOutfit } from "../../../server/src/wardrobe";
import { getOutfitAssets, useDirector } from "../core/director";
import { faceOf } from "../core/faces";
import { talk, useTalk, type Mood } from "../core/talk";
import { Composer } from "./Composer";
import { ICONS } from "./icons";
import { LogPanel, MemoryPanel, SettingsPanel, WardrobePanel } from "./panels";
import { Room, useScene } from "./scene";
import { Stage } from "./Stage";
import { CSS } from "./style";

const PANELS = [
  { name: "wardrobe", label: "衣柜与动作" },
  { name: "log", label: "之前的对话" },
  { name: "memory", label: "她记住的事" },
  { name: "settings", label: "设置" },
] as const;

type PanelName = (typeof PANELS)[number]["name"];

const STATUS: Record<Mood, string> = { idle: "可以聊天了", waiting: "思考中", speaking: "说话中" };

export function Skin() {
  const state = useTalk();
  const dir = useDirector();
  const { scene, choice, choose } = useScene();
  const [panel, setPanel] = useState<PanelName | null>(null);
  const close = useCallback(() => setPanel(null), []);

  const currentOutfit = getOutfit(dir.pendingOutfitId ?? dir.outfitId);
  const currentAssets = getOutfitAssets(dir.outfitId);
  const avatarSrc = currentAssets?.avatarIcon ?? faceOf("neutral");
  const shortOutfitName = currentOutfit?.name.split("·")[0]?.trim();

  useEffect(() => {
    document.title = character.title;
    void talk.load();
  }, []);

  useEffect(() => {
    talk.setScene(scene);
  }, [scene]);

  return (
    <div className={`mt scene-${scene} ${panel ? "has-panel" : ""}`} lang="zh-CN">
      <style>{CSS}</style>
      <Room scene={scene} />

      <header className="topbar">
        <div className="who">
          <img src={avatarSrc} alt="" />
          <div>
            <h1>{state.characterName}</h1>
            <p className={`is-${state.mood}`}>
              {STATUS[state.mood]}
              {shortOutfitName ? <span className="who-outfit">{` · ${shortOutfitName}`}</span> : ""}
            </p>
          </div>
        </div>
        <nav>
          {PANELS.map(({ name, label }) => (
            <button
              key={name}
              className="round glass"
              aria-label={label}
              aria-expanded={panel === name}
              onClick={() => setPanel(panel === name ? null : name)}
            >
              {ICONS[name]}
            </button>
          ))}
        </nav>
      </header>

      <Stage
        mood={state.mood}
        emotion={state.emotion}
        line={state.line}
        subtitle={state.subtitle}
        pokeLine={state.pokeLine}
        pokeSubtitle={state.pokeSubtitle}
        characterName={state.characterName}
        greeting={greetingFor(state.loaded ? state.userCallName : null)}
      />
      <Composer state={state} />

      {panel === "wardrobe" && <WardrobePanel onClose={close} />}
      {panel === "log" && <LogPanel state={state} onClose={close} />}
      {panel === "memory" && <MemoryPanel onClose={close} />}
      {panel === "settings" && (
        <SettingsPanel voiceOn={state.voiceOn} scene={choice} onScene={choose} onClose={close} />
      )}
    </div>
  );
}
