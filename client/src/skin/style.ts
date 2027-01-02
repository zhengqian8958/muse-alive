// The default skin's stylesheet, as a string the skin puts in a <style>.
// The colors are tokens on .mt, set per scene, so that the first blocks alone
// can change the whole look.
export const CSS = `
.mt {
  --text: #f4f5fb;
  --muted: rgba(236, 239, 250, 0.72);
  --glass: rgba(14, 19, 38, 0.55);
  --solid: #12172c;
  --fill: rgba(255, 255, 255, 0.09);
  --line: rgba(255, 255, 255, 0.14);
  --accent: #ffd38f;
  --on-accent: #2a1d08;
  --rim: conic-gradient(from 210deg, #c9d6ff, #6f86c9, #ffd38f, #c9d6ff);
  --halo: rgba(255, 214, 150, 0.6);
  --bubble: #f3f4f9;
  --on-bubble: #1c2233;
  --shade: linear-gradient(rgba(6, 9, 22, 0.5), transparent 26%, transparent 52%, rgba(6, 9, 22, 0.82));
  --base: #0b1024;

  /* Fixed to the screen: the host adds its own insets around the page, so a
     page as tall as the viewport would slide under its header. */
  position: fixed;
  inset: 0;
  display: grid;
  grid-template: auto minmax(0, 1fr) auto / minmax(0, 1fr);
  overflow: hidden;
  background: var(--base);
  color: var(--text);
  font: 15px/1.6 "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}
.mt.scene-evening {
  --glass: rgba(48, 24, 52, 0.5);
  --solid: #2f1b35;
  --accent: #ffb990;
  --on-accent: #3a1606;
  --rim: conic-gradient(from 210deg, #ffe0cf, #b07ab8, #ffb48a, #ffe0cf);
  --halo: rgba(255, 180, 140, 0.6);
  --bubble: #fbf4f3;
  --shade: linear-gradient(rgba(40, 18, 40, 0.35), transparent 26%, transparent 52%, rgba(28, 12, 34, 0.78));
  --base: #3a2140;
}
.mt.scene-day {
  --text: #1b2234;
  --muted: #56607a;
  --glass: rgba(255, 255, 255, 0.72);
  --solid: #fcfdff;
  --fill: rgba(47, 79, 143, 0.07);
  --line: rgba(20, 32, 70, 0.12);
  --accent: #2f4f8f;
  --on-accent: #ffffff;
  --rim: conic-gradient(from 210deg, #ffffff, #9fb6e8, #2f4f8f, #ffffff);
  --halo: rgba(120, 160, 255, 0.5);
  --bubble: #ffffff;
  --shade: linear-gradient(rgba(255, 255, 255, 0.15), transparent 26%, transparent 52%, rgba(240, 244, 252, 0.7));
  --base: #eef2fa;
}

/* ---------- basics ---------- */
.mt *, .mt *::before, .mt *::after { box-sizing: border-box; }
/* :where keeps the resets weaker than every rule below. */
:where(.mt) :where(h1, h2, h3, p, ul) { margin: 0; padding: 0; font: inherit; list-style: none; }
:where(.mt) :where(button) { min-height: 0; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
.mt button:disabled { cursor: default; opacity: 0.45; }
.mt :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.mt svg { width: 22px; height: 22px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.mt svg.solid { fill: currentColor; stroke: none; }

.round { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 50%; transition: background 0.2s, color 0.2s, opacity 0.2s, transform 0.15s; }
.button {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; padding: 8px 18px;
  border-radius: 999px; background: var(--fill); font-size: 14px; line-height: 1.4; white-space: nowrap; transition: background 0.2s, transform 0.15s;
}
.mt .button svg { width: 18px; height: 18px; }
.button.small { min-height: 32px; padding: 5px 12px; font-size: 12px; color: var(--muted); }
.mt .button.small svg { width: 14px; height: 14px; }
.button.primary { background: var(--accent); color: var(--on-accent); font-weight: 700; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3); }
.button.danger { background: #c9403c; color: #fff; font-weight: 700; }
.round:not(:disabled):active, .button:not(:disabled):active { transform: scale(0.95); }
.glass, .who, .note { background: var(--glass); border: 1px solid var(--line); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
.said {
  width: fit-content; max-width: 84%; margin-left: auto; padding: 9px 15px; border-radius: 18px 18px 5px 18px;
  background: var(--accent); color: var(--on-accent); font-size: 14px; overflow-wrap: anywhere;
}

/* ---------- the room ---------- */
.room, .room picture, .room .shade { position: absolute; inset: 0; }
.room picture { opacity: 0; transition: opacity 1.6s; }
.room picture.shown { opacity: 1; }
.room img { display: block; width: 100%; height: 100%; object-fit: cover; }
.room .shade { background: var(--shade); }

/* ---------- top bar ---------- */
.topbar { position: relative; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: calc(12px + env(safe-area-inset-top)) 16px 8px; }
.who { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 5px 18px 5px 5px; border-radius: 999px; }
.who img { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; }
.who > div { min-width: 0; }
.who h1 { overflow: hidden; font-size: 15px; font-weight: 700; line-height: 1.35; text-overflow: ellipsis; white-space: nowrap; }
.who p { display: flex; align-items: center; gap: 6px; min-width: 8.5em; color: var(--muted); font-size: 11px; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.who p::before { content: ""; flex: none; width: 7px; height: 7px; border-radius: 50%; background: #45c486; transition: background 0.3s; }
.who p.is-waiting::before { background: var(--accent); animation: blink 1.2s ease-in-out infinite; }
.who p.is-speaking::before { background: #6ea8ff; }
@keyframes blink { 50% { opacity: 0.3; } }
.topbar nav { display: flex; gap: 8px; }
.topbar .round[aria-expanded="true"] { background: var(--accent); color: var(--on-accent); }

/* ---------- the stage (Scheme A: always-on full-body animations) ---------- */
.stage {
  --fig-h: min(94dvh, 940px);
  /* 72px (not 64): verified locally — at 64 the top bar clips her hair on phones. */
  --fig-top: calc(72px + env(safe-area-inset-top));
  position: absolute; inset: 0; isolation: isolate; display: grid; align-content: start; justify-items: center; padding: 0 12px; transition: padding 0.3s;
}
.figure {
  position: relative;
  height: var(--fig-h);
  max-width: min(96vw, 560px);
  margin-top: var(--fig-top);
  aspect-ratio: 544 / 970;
  cursor: pointer;
  transform-origin: center 88%;
}
.figure.recoil-bounce { animation: poke-bounce 0.28s cubic-bezier(0.22, 1.28, 0.36, 1); }
.figure.recoil-shy { animation: poke-shy 0.28s ease-out; }
.figure.recoil-jolt { animation: poke-jolt 0.26s ease-out; }
@keyframes poke-bounce {
  0% { transform: scale(1); }
  40% { transform: scale(1.018, 0.986); }
  100% { transform: scale(1); }
}
@keyframes poke-shy {
  0% { transform: translateX(0); }
  30% { transform: translateX(-4px) rotate(-0.6deg); }
  65% { transform: translateX(3px) rotate(0.4deg); }
  100% { transform: translateX(0); }
}
@keyframes poke-jolt {
  0% { transform: translateY(0) scale(1); }
  35% { transform: translateY(-5px) scale(1.014); }
  100% { transform: translateY(0) scale(1); }
}
.poke-layer { position: absolute; inset: 0; z-index: 4; pointer-events: none; overflow: visible; }
.poke-sticker {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%) scale(0.3);
  opacity: 0;
  will-change: transform, opacity;
  animation: poke-float 1.08s cubic-bezier(0.2, 0.85, 0.3, 1) forwards;
}
.mt svg.poke-sticker-svg {
  width: 34px;
  height: 34px;
  display: block;
  fill: initial;
  stroke: none;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.24));
}
.poke-sticker.is-blush .poke-sticker-svg { width: 42px; height: 28px; }
.poke-sticker.is-anger .poke-sticker-svg { width: 32px; height: 32px; }
@keyframes poke-float {
  0% {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.35) rotate(0deg);
  }
  18% {
    opacity: 1;
    transform: translate(calc(-50% + var(--dx) * 0.28), calc(-50% + var(--dy) * 0.28)) scale(calc(var(--sc, 1) * 1.15)) rotate(calc(var(--rot, 0deg) * 0.5));
  }
  72% {
    opacity: 1;
    transform: translate(calc(-50% + var(--dx) * 0.88), calc(-50% + var(--dy) * 0.88)) scale(var(--sc, 1)) rotate(var(--rot, 0deg));
  }
  100% {
    opacity: 0;
    transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy) - 10px)) scale(calc(var(--sc, 1) * 0.86)) rotate(var(--rot, 0deg));
  }
}
.stage-glow {
  position: absolute;
  top: 28%;
  left: 50%;
  width: 78%;
  height: 52%;
  border-radius: 50%;
  background: radial-gradient(circle, var(--halo) 0%, transparent 72%);
  filter: blur(26px);
  opacity: calc(0.08 + var(--level, 0) * 0.42);
  transform: translate(-50%, -20%) scale(calc(0.95 + var(--level, 0) * 0.14));
  transition: opacity 0.25s;
  pointer-events: none;
}
.ground {
  position: absolute; bottom: 2.5%; left: 50%; width: 76%; height: 24px; border-radius: 50%;
  background: radial-gradient(ellipse, rgba(0, 0, 0, 0.38), transparent 70%);
  filter: blur(5px); transform: translateX(-50%); transition: opacity 0.3s;
}
.figure.phase-exiting .ground, .figure.phase-entering .ground { opacity: 0.35; }
.idle-layer { position: absolute; inset: 0; }
.idle-poster, .idle-anim {
  position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; pointer-events: none;
}
.idle-anim.is-active { opacity: 1; z-index: 2; }
.idle-anim.is-standby { opacity: 0; z-index: 1; }

.outfit-toast {
  position: absolute;
  top: calc(74px + env(safe-area-inset-top));
  left: 50%;
  z-index: 3;
  transform: translateX(-50%);
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  pointer-events: none;
  animation: appear 0.25s ease-out;
}

/* Dialogue bubble with compact voice-reactive 16-emotion Expression Badge */
.speech {
  position: absolute; z-index: 2; right: 12px; bottom: calc(82px + env(safe-area-inset-bottom)); left: 12px;
  display: flex; justify-content: center; pointer-events: none; transition: bottom 0.22s ease;
}
.mt:has(.quick-prompts) .speech { bottom: calc(124px + env(safe-area-inset-bottom)); }
.bubble {
  position: relative; display: grid; align-items: center; width: min(100%, 580px); min-height: 66px; max-height: 25dvh;
  padding: 11px 18px 11px 12px; border-radius: 24px;
  background: color-mix(in srgb, var(--bubble) 86%, transparent); color: var(--on-bubble);
  box-shadow: 0 14px 40px rgba(0, 0, 0, 0.22); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px);
  pointer-events: auto;
}
.bubble::before { content: none; }
.bubble-row { display: flex; align-items: center; gap: 12px; min-width: 0; width: 100%; }
.bubble-text { flex: 1; min-width: 0; text-align: left; }
.bubble .subtitle { font-size: 13.5px; line-height: 1.55; opacity: 0.74; margin-top: 2px; }
.bubble p { max-height: 100%; overflow-y: auto; font-size: 16.5px; line-height: 1.65; overflow-wrap: anywhere; word-break: auto-phrase; animation: appear 0.25s ease-out; }
@keyframes appear { from { opacity: 0; } }

.face-badge {
  position: relative;
  flex: none;
  width: 50px;
  height: 50px;
  padding: 2.5px;
  border-radius: 50%;
  background: var(--rim);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
}
.face-badge-halo {
  position: absolute;
  inset: -6px;
  z-index: -1;
  border-radius: 50%;
  background: radial-gradient(circle, var(--halo) 35%, transparent 72%);
  opacity: calc(0.12 + var(--level, 0) * 0.85);
  transform: scale(calc(0.95 + var(--level, 0) * 0.18));
}
.faces { position: relative; width: 100%; height: 100%; overflow: hidden; border-radius: 50%; isolation: isolate; }
/* The new face fades in over the old one, which leaves only once it is covered. */
.faces img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity 0s 0.22s; }
.faces img.shown { z-index: 1; opacity: 1; transition: opacity 0.22s; }

.dots { display: flex; gap: 7px; padding: 6px 4px; }
.dots i { width: 9px; height: 9px; border-radius: 50%; background: #8a93ab; animation: hop 1.2s ease-in-out infinite; }
.dots i:nth-child(2) { animation-delay: 0.15s; }
.dots i:nth-child(3) { animation-delay: 0.3s; }
@keyframes hop { 0%, 60%, 100% { opacity: 0.45; } 30% { opacity: 1; transform: translateY(-5px); } }

/* ---------- the composer ---------- */
.composer { position: relative; z-index: 3; grid-row: 3; width: 100%; max-width: 668px; margin: 0 auto; padding: 0 14px calc(14px + env(safe-area-inset-bottom)); }
.messages { position: absolute; right: 14px; bottom: 100%; left: 14px; display: flex; justify-content: center; padding-bottom: 10px; pointer-events: none; }
.messages > * { pointer-events: auto; animation: appear 0.25s ease-out; }
.messages .said { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.note { padding: 5px 14px; border-radius: 999px; font-size: 12px; text-align: center; }
.quick-prompts { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin-bottom: 8px; animation: appear 0.25s ease-out; }
.quick-chip {
  min-height: 32px; padding: 5px 13px; border-radius: 999px; font-size: 12.5px; color: var(--text);
  transition: transform 0.15s, border-color 0.2s, background 0.2s;
}
.quick-chip:hover { border-color: var(--accent); }
.quick-chip:active { transform: scale(0.95); }
.composer form { display: flex; align-items: flex-end; gap: 4px; padding: 5px; border: 1px solid var(--line); border-radius: 28px; background: var(--solid); box-shadow: 0 10px 30px rgba(0, 0, 0, 0.22); transition: border-color 0.2s, box-shadow 0.2s; }
.composer form:focus-within { border-color: var(--accent); box-shadow: 0 10px 30px rgba(0, 0, 0, 0.22), 0 0 0 3px color-mix(in srgb, var(--accent) 24%, transparent); }
.composer textarea, .composer textarea:focus, .composer textarea:focus-visible {
  flex: 1; min-width: 0; min-height: 44px; max-height: 112px; margin: 0; padding: 10px 8px 10px 16px; border: 0 !important; border-radius: 22px; outline: 0 !important; box-shadow: none !important;
  background: transparent !important; color: var(--text); font: inherit; font-size: 16px; line-height: 1.5; resize: none; overflow-y: auto; -webkit-appearance: none; appearance: none;
}
.composer textarea::placeholder { color: var(--muted); opacity: 1; }
.act { background: var(--accent); color: var(--on-accent); }
.act:disabled { background: var(--fill); color: var(--muted); }
.mic { color: var(--muted); }
.mic.is-loading { color: var(--accent); animation: blink 1.2s ease-in-out infinite; }
.mic.is-listening { background: color-mix(in srgb, var(--accent) 20%, transparent); color: var(--accent); animation: listen 1.8s ease-in-out infinite; }
@keyframes listen { 50% { box-shadow: 0 0 0 5px color-mix(in srgb, var(--accent) 16%, transparent); } }

/* ---------- panels ---------- */
.scrim { position: absolute; inset: 0; z-index: 1; }
.panel {
  position: absolute; right: 0; bottom: 0; left: 0; z-index: 2; display: flex; flex-direction: column; max-height: 70%;
  padding: 12px 16px calc(84px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line); border-radius: 26px 26px 0 0;
  background: var(--solid); box-shadow: 0 -16px 50px rgba(0, 0, 0, 0.28); animation: rise 0.28s cubic-bezier(0.2, 0.8, 0.2, 1);
}
@keyframes rise { from { opacity: 0; transform: translateY(24px); } }
.panel header { display: flex; align-items: center; justify-content: space-between; padding-left: 4px; }
.panel h2 { font-size: 16px; font-weight: 700; }
.panel-body { overflow-y: auto; overscroll-behavior: contain; padding: 4px; }
.hint { padding: 8px 0; color: var(--muted); font-size: 13.5px; }
.panel article { display: grid; gap: 10px; padding: 10px 0 14px; }
.reply { display: flex; align-items: flex-start; gap: 10px; max-width: 94%; }
.reply img { width: 36px; height: 36px; flex: none; border-radius: 50%; object-fit: cover; }
.reply-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 5px; }
.reply-tag {
  display: inline-flex; align-items: center; padding: 2px 9px; border-radius: 999px;
  background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent);
  font-size: 11px; font-weight: 600;
}
.reply p.subtitle { background: transparent; padding: 0 15px; font-size: 12.5px; color: var(--muted); }
.reply p { margin-bottom: 6px; padding: 9px 15px; border-radius: 5px 18px 18px 18px; background: var(--fill); font-size: 14px; overflow-wrap: anywhere; }
.panel li { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.panel li:last-child { border-bottom: 0; }
.panel li span { min-width: 0; overflow-wrap: anywhere; }
.setting { display: grid; justify-items: start; padding: 14px 0; border-bottom: 1px solid var(--line); }
.setting:last-child { border-bottom: 0; }
.setting.inline { grid-template-columns: 1fr auto; align-items: center; gap: 16px; }
.setting h3 { font-weight: 700; }
.setting p { color: var(--muted); font-size: 13px; }
.setting > .button, .setting > .choices, .segments { margin-top: 10px; }
.choices { display: flex; gap: 8px; }
.segments { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; width: 100%; padding: 4px; border-radius: 14px; background: var(--fill); }
.segments.cols-2 { grid-template-columns: repeat(2, 1fr); }
.segments.cols-3 { grid-template-columns: repeat(3, 1fr); }
.segments button { min-height: 38px; border-radius: 10px; font-size: 14px; transition: background 0.2s; }
.segments button[aria-pressed="true"] { background: var(--accent); color: var(--on-accent); font-weight: 700; }
.switch { position: relative; width: 52px; height: 32px; border-radius: 999px; background: color-mix(in srgb, var(--muted) 40%, transparent); transition: background 0.2s; }
.switch::after { content: ""; position: absolute; top: 4px; left: 4px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 2px 6px rgba(0, 0, 0, 0.25); transition: transform 0.2s; }
.switch[aria-checked="true"] { background: var(--accent); }
.switch[aria-checked="true"]::after { transform: translateX(20px); }
.name-settings { justify-items: stretch; }
.name-field { display: grid; gap: 6px; margin-top: 12px; font-size: 14px; font-weight: 600; }
.name-field input {
  width: 100%; height: 44px; padding: 0 14px; border: 1px solid var(--line); border-radius: 12px;
  background: var(--fill); color: var(--text); font: inherit; font-size: 16px; font-weight: 400;
  -webkit-appearance: none; appearance: none;
}
.name-field input::placeholder { color: var(--muted); opacity: 1; }
.name-settings > p { margin-top: 6px; }
.name-settings .choices { align-items: center; flex-wrap: wrap; margin-top: 12px; }
.name-status { color: var(--muted); font-size: 13px; }

/* ---------- volume, mute & SE audition ---------- */
.audio-settings { justify-items: stretch; }
.volume-row { display: grid; grid-template-columns: 4.5em 1fr 3em; align-items: center; gap: 12px; margin-top: 12px; font-size: 14px; font-weight: 600; }
.volume-row input[type="range"] { width: 100%; min-height: 32px; accent-color: var(--accent); cursor: pointer; }
.volume-row .switch { justify-self: start; }
.volume-value { color: var(--muted); font-size: 13px; font-weight: 400; text-align: right; }
.se-preview-title { margin-top: 18px; }
.se-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
.se-chip { color: var(--text) !important; border: 1px solid var(--line); gap: 5px; }
.se-chip.is-missing { color: var(--muted) !important; border-style: dashed; }
.se-missing { font-size: 10px; opacity: 0.75; }
.audio-settings .name-status { margin-top: 10px; }

/* ---------- wardrobe panel ---------- */
.wardrobe-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; padding: 6px 0 12px; }
.outfit-card {
  display: flex; flex-direction: column; overflow: hidden; text-align: left;
  border-radius: 16px; border: 1.5px solid var(--line); background: var(--fill);
  transition: border-color 0.2s, transform 0.15s, background 0.2s;
}
.outfit-card:active { transform: scale(0.98); }
.outfit-card.is-active { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--fill)); }
.outfit-thumb { position: relative; width: 100%; aspect-ratio: 3 / 4; overflow: hidden; background: rgba(0, 0, 0, 0.14); }
.outfit-thumb img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top center; }
.outfit-badge {
  position: absolute; top: 8px; right: 8px; padding: 2px 8px; border-radius: 999px;
  background: var(--accent); color: var(--on-accent); font-size: 11px; font-weight: 700;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
}
.outfit-info { padding: 8px 10px 10px; }
.outfit-info h3 { font-size: 13px; font-weight: 700; line-height: 1.35; margin-bottom: 3px; }
.outfit-info p {
  font-size: 11.5px; line-height: 1.45; color: var(--muted);
  display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2;
}
.action-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; width: 100%; }
.action-chip { color: var(--text) !important; border: 1px solid var(--line); }
.action-chip.is-playing { background: var(--accent); color: var(--on-accent) !important; border-color: transparent; font-weight: 700; }

/* Phones: four round buttons leave no room for the outfit name in the status
   pill — it truncated under the buttons. The wardrobe panel shows it. */
@media (max-width: 560px) {
  .who-outfit { display: none; }
  .who p { min-width: 0; }
}

@media (min-width: 960px) {
  .scrim { display: none; }
  .panel { top: calc(72px + env(safe-area-inset-top)); right: 20px; bottom: 88px; left: auto; width: 380px; max-height: none; padding-bottom: 12px; border: 1px solid var(--line); border-radius: 24px; }
  .has-panel .stage { padding-right: 420px; }
  .has-panel .speech { right: 432px; }
}

/* Short screens (a phone on its side): the bubble shrinks a little so it
   leaves room for the character and composer. */
@media (max-height: 520px) {
  .bubble { min-height: 50px; padding: 8px 14px 8px 10px; }
  .bubble p { font-size: 15px; line-height: 1.5; }
  .face-badge { width: 40px; height: 40px; }
}

@media (prefers-reduced-motion: reduce) {
  .mt *, .mt *::before { animation: none !important; transition: none !important; }
}
`;
