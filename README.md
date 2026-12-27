# Muse Alive — Full-Body Animated AI Companion Space (with Free Mio Sample Pack)

**English** | [中文](./README.zh-CN.md) | [日本語](./README.ja.md)

[![Code License: Apache-2.0](https://img.shields.io/badge/Code%20License-Apache%202.0-blue.svg)](./LICENSE)
[![Assets License: CC BY-NC-ND 4.0](https://img.shields.io/badge/Mio%20Assets-CC%20BY--NC--ND%204.0-orange.svg)](./ASSETS_LICENSE.md)

> An open-source **Muse Space** template built on [`nyosegawa/muse-talk`](https://github.com/nyosegawa/muse-talk) — upgrading static portrait chat rooms into an **always-on transparent full-body WebM stage** with **AI-directed autonomous outfit switching**, a seamless action state machine, and a 16-emotion voice-reactive expression badge.

<!-- TODO: Replace with a 10–15s demo GIF showing chat -> voice + expression badge -> autonomous outfit change -->
<!-- ![Muse Alive Demo](./docs/demo.gif) -->

---

## Highlights

- **Always-On Full-Body Transparent Stage**: Plays VP9-Alpha WebM full-body loops through idle, thinking, and speaking states with an **A/B double-buffered `<video>` engine** for zero flicker and zero black frames.
- **Autonomous Outfit Switching & Action Director**: Injects her live wardrobe and playable actions into the Muse agent so she can switch outfits and perform reactions naturally in a single reply (`trans_exit` → swap → `trans_enter` → action), complete with a peek-in entrance and 80/20 ambient idle fidgets.
- **16-Emotion Expression Badge + Subtitles**: Natural spoken Japanese replies paired with clean subtitles and a voice-reactive 16-emotion portrait badge.
- **Built-In Voice Tuning & Ducking SE Mixer**: Includes an optional `ffmpeg` voice post-processing chain (warm EQ, de-esser, light compression, small-room reverb, −17.5 LUFS loudness normalization) and a Web Audio sound-effect engine that automatically ducks under speech.

---

## Bundled Free Sample Pack: Mio

To let you experience full-body actions and outfit switching out of the box, this repository ships with a free non-commercial sample pack of **Mio**:

| Included Asset | Details | Preview |
|---|---|---|
| **16 Facial Expressions** | `512×512` WebP × 16 (10 everyday + 6 playful/sweet expressions) | <img src="./client/src/character/faces/happy.webp" width="96" alt="Mio Happy" /> |
| **Outfit 1: Cloud Knit Lounge** (`steam_lng_0034`) | 8 full-body idle/reaction loops + peek-in intro + enter/exit transitions | <img src="./client/src/character/actions/steam_lng_0034/ui/card_portrait.webp" width="96" alt="Cloud Knit Lounge" /> |
| **Outfit 2: Sunny Preppy Tennis** (`steam_hom_0087`) | 8 full-body idle/reaction loops + enter/exit transitions | <img src="./client/src/character/actions/steam_hom_0087/ui/card_portrait.webp" width="96" alt="Sunny Preppy Tennis" /> |

> **License Note**: All **source code** is licensed under **Apache-2.0** (free for personal or commercial use with your own character assets). The bundled **Mio character assets** are free for **personal, non-commercial use and showcase only** — see [`ASSETS_LICENSE.md`](./ASSETS_LICENSE.md).

---

## Quick Start (Just Ask Muse)

Everything runs inside **Muse (`muse.ai`)** — you don't need to manually place files or run build commands yourself. Just send this prompt to Muse and let it follow [`SKILL.md`](./SKILL.md) to set up the Space for you:

```text
Please set up a Muse Space for me using https://github.com/zhengqian8958/muse-alive (follow its SKILL.md) together with the nyosegawa/muse-talk environment and room backgrounds. Use the bundled Mio character, 16 expressions, and 2 outfits as-is, configure voice synthesis (irodori-cpu if available, or chibi-tts as fallback), optionally localize the UI and subtitles into English, and build and publish the Space.
```

Once the Space is live:
- Click the top-right **Settings** icon to set **how she calls you** or **rename her** at any time.
- Click the **Wardrobe** icon to manually switch outfits or preview any full-body action — or just chat and let her change outfits on her own.
- **Want to swap in your own character, voice, or outfits?** Simply attach your reference images or WebM clips in Muse and ask Muse to replace them for you. *(For Muse setup details and custom pack specs, see [`SKILL.md`](./SKILL.md), [`actions/README.md`](./client/src/character/actions/README.md), and [`se/README.md`](./client/src/character/se/README.md).)*

---

## Related Projects & Custom Services

**Muse Alive** is both a ready-to-play open-source Space and the live showcase for our companion projects:

| Edition | Focus | Key Experience | Link |
|---|---|---|---|
| **Muse Alive** *(this repo)* | Open-Source Muse Space Template | Browser/Muse chat room, transparent full-body stage, AI outfit switching, 2 free Mio sample outfits | **Free & Open Source (here)** |
| **Desktop Edition** *(Steam — In Development)* | Zero-Setup Windows Desktop Companion | Double-click install, **pixel-accurate desktop mouse passthrough**, <30 MB VRAM, **6 curated HD outfits & affinity unlocks**, 4-zone touch, Pomodoro focus, multilingual voice packs & Steam Workshop | [**Follow @zaynxsh for Steam Updates**](https://x.com/zaynxsh) |
| **Custom Character Animation** *(「立绘成精」)* | Bespoke OC / VTuber / Illustration Animation | Turn **your own character illustration or OC** into a locked-face, clean-alpha full-body WebM pack with seamless idle, reaction, and outfit-transition animations — **ready to drop straight into Muse Alive or desktop** | [**X (@zaynxsh) — Showcase & DM**](https://x.com/zaynxsh) |

---

## License & Credits

- **Source Code**: [Apache License 2.0](./LICENSE)
- **Bundled Mio Assets** (`client/src/character/`): [CC BY-NC-ND 4.0 — Non-Commercial Showcase](./ASSETS_LICENSE.md)
- **Attribution**: See [`NOTICE`](./NOTICE). Built on [`nyosegawa/muse-talk`](https://github.com/nyosegawa/muse-talk) (Apache-2.0), with voice support via `irodori-cpu` and `chibi-tts`.
