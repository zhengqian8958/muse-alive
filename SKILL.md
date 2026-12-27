---
name: muse-alive
description: Standalone guide to deploy and customize the Muse Alive full-body animated AI companion Space (bundled Mio sample character, 16 expressions, 2 outfits, room backgrounds, autonomous outfit switching, and voice synthesis).
---

# Muse Alive — Standalone Setup & Customization Guide for Muse

Use this guide when a user asks to install, deploy, or customize **Muse Alive** (`https://github.com/zhengqian8958/muse-alive`) as a Muse TypeScript Space.

This repository is **100% self-contained**: all frontend/backend code, 6 day/evening/night room backgrounds (`client/src/skin/assets/`), Mio sample character assets (16 expressions + 2 full-body WebM outfits), and voice helper scripts (`scripts/speak-reply.py`, `scripts/fetch-chibi.py`) are bundled directly in this repo. No separate upstream repository clone is required.

## 1. Installing into a Muse Space

1. Create (or select) a Muse TypeScript Space (recommended slug: `muse-alive`). Keep the Space's platform-managed scaffold files (`AGENTS.md`, `bunfig.toml`, `@hatch/space-sdk` dependency, and Drizzle database setup).
2. Copy this repository's `client/`, `server/`, `drizzle/`, `scripts/`, and `space.json` metadata into the Space directory, and merge dependencies from `package.json` (`chibi-runtime`, `@tanstack/react-query`, `drizzle-orm`, `react`, `react-dom`, `recharts`, `zod`).
3. **Set up voice synthesis**:
   - **Recommended fallback (`chibi-tts`, zero extra setup)**: Run `python3 <space>/scripts/fetch-chibi.py <space>` at build time so local `chibi-tts` models are cached in `<space>/voice/chibi/` for fast replies (if skipped, `chibi-runtime` fetches them automatically on demand).
   - **Optional high-quality Japanese voice (`irodori-cpu`)**: If `irodori-cpu` and a `.voice.gguf` voice file are available in the VM, point `voice.irodori.voiceFile` in `<space>/server/src/character.json` to that file. If `irodori-cpu` is not installed, the Space gracefully falls back to `chibi-tts` (or subtitle-only mode) without errors.
4. Update `<space>/server/src/character.json`:
   - Set `install.spaceDir` to the Space's actual directory (e.g., `~/workspace/ts-spaces/muse-alive`).
   - Leave `userName` empty (`""`) unless the user specifies how they want to be called (users can also change both names anytime in **Settings → 名字与称呼**).
5. **Optional localization**:
   - The bundled Mio preset defaults to spoken Japanese + Chinese UI/subtitles.
   - If the user requests English, Japanese, or another interface/subtitle language, localize the UI strings in `client/src/skin/` (`Skin.tsx`, `Stage.tsx`, `Composer.tsx`, `panels.tsx`, `scene.tsx`), `client/index.html`, `server/src/character.json`, and the subtitle language instruction in `server/src/talk.ts`.
6. Run `bun scripts/sync-outfits.mjs` (also invoked automatically during `client/build.mjs`), typecheck (`bun run typecheck`), build, and publish the Space using the Space builder workflow.

## 2. Customizing Character, Outfits & Sound Effects

- **Replace 16 expressions**: Overwrite the 16 `512×512` `.webp` files under `client/src/character/faces/` (`neutral`, `happy`, `laugh`, `shy`, `surprised`, `sad`, `angry`, `thinking`, `troubled`, `sleepy`, `seductive`, `teasing`, `flushed`, `kiss`, `bliss`, `finger_lips`).
- **Add or replace full-body outfits**: Place each outfit folder under `client/src/character/actions/<outfit_id>/` following [`client/src/character/actions/README.md`](./client/src/character/actions/README.md), then run `bun scripts/sync-outfits.mjs` and rebuild.
- **Replace room backgrounds**: Overwrite the 6 `.webp` files under `client/src/skin/assets/` (`{day,evening,night}-{landscape,portrait}.webp`).
- **Add action/ambient sound effects (optional)**: Drop audio slices into `client/src/character/se/`, register filenames in `se-manifest.json` (see [`client/src/character/se/README.md`](./client/src/character/se/README.md)), and rebuild.

## 3. Asset Licensing Reminder

- Source code and bundled room backgrounds are licensed under **Apache-2.0** ([`LICENSE`](./LICENSE), [`NOTICE`](./NOTICE)).
- Bundled Mio sample character assets under `client/src/character/` are licensed for **personal, non-commercial use only** ([`ASSETS_LICENSE.md`](./ASSETS_LICENSE.md)). Do not publish Mio's sample assets in commercial products without separate written authorization.
