# Muse Alive — Full-Body Animated AI Companion Space (with Free Mio Sample Pack)

**English** | [中文](./README.zh-CN.md) | [日本語](./README.ja.md)

[![Code License: Apache-2.0](https://img.shields.io/badge/Code%20License-Apache%202.0-blue.svg)](./LICENSE)
[![Assets License: CC BY-NC-ND 4.0](https://img.shields.io/badge/Mio%20Assets-CC%20BY--NC--ND%204.0-orange.svg)](./ASSETS_LICENSE.md)

> An open-source **Muse Space** template built on [`nyosegawa/muse-talk`](https://github.com/nyosegawa/muse-talk) — upgrading static portrait chat rooms into an **always-on transparent full-body WebM stage** with **AI-directed autonomous outfit switching**, a seamless action state machine, and a 16-emotion voice-reactive expression badge.

<!-- TODO: Replace with a 10–15s demo GIF showing chat -> voice + expression badge -> autonomous outfit change -->
<!-- ![Muse Alive Demo](./docs/demo.gif) -->

---

## Highlights

- **Always-On Full-Body Transparent Stage**: Plays VP9-Alpha WebM full-body loops through idle, thinking, and speaking states with an **A/B double-buffered `<video>` engine**, idle clip preloading, and optional Safari HEVC-Alpha dual-source fallback for zero flicker and zero black frames.
- **Autonomous Outfit Switching & Time Awareness**: Injects her live wardrobe, playable actions, and **local time-of-day, room lighting, and elapsed gap since the last chat** into the Muse agent so she can naturally choreograph outfit changes (`trans_exit` → swap → `trans_enter` → action) and context-aware replies.
- **4-Zone Touch Interaction & Anime Sticker Bursts**: Tapping her head, upper torso, waist, or legs triggers zone- and streak-aware reactions (hearts on headpats, blushing on sensitive touches, playful angry `💢` reactions when poking her legs repeatedly) with crisp 2D vector stickers, subtle recoil, expression badge sync, and instant micro-lines.
- **16-Emotion Expression Badge + Flexible Subtitles & Composer**: Natural spoken Japanese replies paired with a voice-reactive 16-emotion portrait badge, switchable **Bilingual / Chinese-only / Japanese-only** subtitles, quick-start prompt chips, an auto-growing multi-line composer, and auto-send vs. fill-draft voice input modes.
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
Please set up a standalone Muse Space for me using https://github.com/zhengqian8958/muse-alive (follow its SKILL.md). Use the bundled Mio character, 16 expressions, 2 outfits, and room backgrounds as-is, configure voice synthesis (chibi-tts via fetch-chibi.py, plus irodori-cpu if available), optionally localize the UI and subtitles into English, and build and publish the Space.
```

Once the Space is live:
- Click the top-right **Settings** icon to set **how she calls you**, **rename her**, or switch **subtitle display modes** and **voice input behavior** at any time.
- Click the **Wardrobe** icon to manually switch outfits or preview any full-body action — or tap different parts of her on stage for anime sticker reactions, and chat to let her change outfits on her own.
- **Want to swap in your own character, voice, or outfits?** Simply attach your reference images or WebM clips in Muse and ask Muse to replace them for you. *(For Muse setup details and custom pack specs, see [`SKILL.md`](./SKILL.md), [`actions/README.md`](./client/src/character/actions/README.md), and [`se/README.md`](./client/src/character/se/README.md).)*

---

## Recent Updates

- **Stability Fixes & Engineering Optimizations**
  - Fixed memory injection ordering beyond 40 memories, added a cancel-waiting exit with reload deadlock protection, eliminated cold-start outfit flashing via cached startup state, wired up the home-screen `Widget` entry, fixed A/B `<video>` stale-frame promotion and background visibility lifecycle, and preloaded SE repeat slices before scheduling.
  - Optimized voice & media pipelines: added a client `AudioBuffer` LRU cache for instant replays, stepped voice polling backoff, native 24 kHz WAV output in `speak-reply.py` (halving RPC payload size) with parameterized IR caching, idle-time video preloading, Safari HEVC-Alpha dual-source support, custom `order` sorting in `outfit.json`, and an automated unit test suite (`bun test` / `npm run test:node`).
- **Interactive Experience Upgrades**
  - Added real-time local time-of-day, room lighting, and elapsed-time context injection to the agent prompt for natural time-aware dialogue and outfit choices.
  - Upgraded touch interaction to a 4-zone system with streak escalation and floating 2D anime vector stickers (hearts, blush marks, anger vein `💢`, sparkles, etc.), synced with the 16-emotion badge, tactile recoil, and zero-latency micro-lines.
  - Upgraded the composer with quick-start prompt chips, an auto-growing multi-line textarea, switchable Bilingual / Chinese-only / Japanese-only subtitles, and a fill-draft voice input mode with stop-to-flush support.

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
